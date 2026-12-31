from __future__ import annotations

import importlib
import json
import tempfile
import threading
import wave
from pathlib import Path
from typing import Any

from backend.config import Settings
from backend.speech.aggregation import CONTINUOUS_SCHEMA


class AzureSpeechError(RuntimeError):
    pass


class AzureSpeechAdapter:
    """Collect scripted pronunciation assessments until the file stream ends."""

    def __init__(self, settings: Settings, *, sdk: Any = None) -> None:
        self.settings = settings
        self._sdk = sdk

    def assess_wav_bytes(self, *, audio_bytes: bytes, locale: str,
                         reference_text: str) -> dict[str, Any]:
        if len(audio_bytes) < 44 or audio_bytes[:4] != b"RIFF" or audio_bytes[8:12] != b"WAVE":
            raise AzureSpeechError("Only valid WAV (RIFF/WAVE) audio uploads are supported in MVP.")
        with tempfile.TemporaryDirectory() as tmp_dir:
            wav_path = Path(tmp_dir) / "attempt.wav"
            wav_path.write_bytes(audio_bytes)
            return self.assess_wav_file(wav_path=wav_path, locale=locale, reference_text=reference_text)

    def assess_wav_file(self, *, wav_path: Path, locale: str,
                        reference_text: str) -> dict[str, Any]:
        if not self.settings.azure_speech_key or not self.settings.azure_speech_region:
            raise AzureSpeechError("Azure Speech credentials are missing.")
        try:
            with wave.open(str(wav_path), "rb") as audio:
                duration = audio.getnframes() / audio.getframerate()
                if duration <= 0:
                    raise ValueError("Empty audio.")
                # Verify data exists, not only a declared WAV length.
                if len(audio.readframes(audio.getnframes())) != audio.getnframes() * audio.getnchannels() * audio.getsampwidth():
                    raise ValueError("Truncated WAV.")
        except (wave.Error, EOFError, OSError, ValueError, ZeroDivisionError) as exc:
            raise AzureSpeechError("Invalid or unsupported PCM WAV file.") from exc
        try:
            sdk = self._sdk or importlib.import_module("azure.cognitiveservices.speech")
        except ImportError as exc:
            raise AzureSpeechError("Azure Speech SDK is not installed.") from exc

        config = sdk.SpeechConfig(subscription=self.settings.azure_speech_key,
                                  region=self.settings.azure_speech_region)
        config.speech_recognition_language = locale
        assessment = sdk.PronunciationAssessmentConfig(
            reference_text=reference_text,
            grading_system=sdk.PronunciationAssessmentGradingSystem.HundredMark,
            granularity=sdk.PronunciationAssessmentGranularity.Phoneme,
            # Unsupported in continuous mode. Reconstruct transcript candidates locally.
            enable_miscue=False,
        )
        audio_config = sdk.audio.AudioConfig(filename=str(wav_path))
        recognizer = sdk.SpeechRecognizer(speech_config=config, audio_config=audio_config)
        assessment.apply_to(recognizer)
        done = threading.Event()
        lock = threading.Lock()
        segments: list[dict[str, Any]] = []
        ids: set[str] = set()
        failure: list[tuple[str, str]] = []
        completed = False
        no_match_count = 0

        def recognized(evt: Any) -> None:
            nonlocal no_match_count
            with lock:
                if evt.result.reason == sdk.ResultReason.NoMatch:
                    no_match_count += 1
                elif evt.result.reason == sdk.ResultReason.RecognizedSpeech:
                    try:
                        segment = json.loads(evt.result.json)
                        if not isinstance(segment, dict):
                            raise ValueError("Provider segment was not a JSON object.")
                        rid = segment.get("Id") or getattr(evt.result, "result_id", None)
                        if not rid or rid not in ids:
                            segments.append(segment)
                            if rid:
                                ids.add(rid)
                    except (ValueError, TypeError) as exc:
                        failure.append(("failed", f"Invalid Azure segment JSON: {exc}"))
                        done.set()

        def stopped(evt: Any) -> None:
            nonlocal completed
            with lock:
                completed = True
                done.set()

        def canceled(evt: Any) -> None:
            nonlocal completed
            with lock:
                if evt.reason == sdk.CancellationReason.EndOfStream:
                    completed = True
                else:
                    failure.append(("canceled", f"Azure canceled: {evt.reason} {getattr(evt, 'error_code', '')} {getattr(evt, 'error_details', '')}".strip()))
                done.set()

        recognizer.recognized.connect(recognized)
        recognizer.session_stopped.connect(stopped)
        recognizer.canceled.connect(canceled)
        started = False
        try:
            recognizer.start_continuous_recognition_async().get()
            started = True
            # Allow file duration plus a service/network margin. Bound callback waiting.
            if not done.wait(timeout=max(60.0, min(duration + 60.0, 900.0))):
                with lock:
                    failure.append(("failed", "Azure continuous recognition timed out."))
        except Exception as exc:
            with lock:
                failure.append(("failed", f"Azure recognition failed: {type(exc).__name__}"))
        finally:
            if started:
                try:
                    recognizer.stop_continuous_recognition_async().get()
                except Exception as exc:
                    with lock:
                        failure.append(("failed", f"Azure recognition cleanup failed: {type(exc).__name__}"))
            # Release SDK handles before TemporaryDirectory removes the WAV file on Windows.
            del recognizer
            del audio_config

        with lock:
            raw = {
                "schema_version": CONTINUOUS_SCHEMA,
                "completed": completed and not failure,
                "audio_duration_ms": round(duration * 1000, 1),
                "no_match_count": no_match_count,
                "segments": list(segments),
            }
            if failure:
                status, error = failure[0]
                return {"status": status, "raw_json": raw, "error": error}
            if not completed:
                return {"status": "failed", "raw_json": raw, "error": "Azure stream did not complete."}
            if not segments:
                return {"status": "no_match", "raw_json": raw, "error": "No speech recognized."}
            return {"status": "succeeded", "raw_json": raw}
