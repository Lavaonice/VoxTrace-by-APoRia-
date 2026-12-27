from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Any

import azure.cognitiveservices.speech as speechsdk

from backend.config import Settings


class AzureSpeechError(RuntimeError):
    pass


class AzureSpeechAdapter:
    """Wrapper around Azure AI Speech scripted Pronunciation Assessment."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def assess_wav_bytes(
        self,
        *,
        audio_bytes: bytes,
        locale: str,
        reference_text: str,
    ) -> dict[str, Any]:
        if not self.settings.azure_speech_key or not self.settings.azure_speech_region:
            raise AzureSpeechError(
                "Azure Speech credentials are missing. Configure AZURE_SPEECH_KEY and AZURE_SPEECH_REGION."
            )

        if len(audio_bytes) < 44 or audio_bytes[:4] != b"RIFF" or audio_bytes[8:12] != b"WAVE":
            raise AzureSpeechError("Only valid WAV (RIFF/WAVE) audio uploads are supported in MVP.")

        with tempfile.TemporaryDirectory() as tmp_dir:
            wav_path = Path(tmp_dir) / "attempt.wav"
            wav_path.write_bytes(audio_bytes)
            return self.assess_wav_file(
                wav_path=wav_path,
                locale=locale,
                reference_text=reference_text,
            )

    def assess_wav_file(
        self,
        *,
        wav_path: Path,
        locale: str,
        reference_text: str,
    ) -> dict[str, Any]:
        config = speechsdk.SpeechConfig(
            subscription=self.settings.azure_speech_key,
            region=self.settings.azure_speech_region,
        )
        config.speech_recognition_language = locale

        assessment = speechsdk.PronunciationAssessmentConfig(
            reference_text=reference_text,
            grading_system=speechsdk.PronunciationAssessmentGradingSystem.HundredMark,
            granularity=speechsdk.PronunciationAssessmentGranularity.Phoneme,
            enable_miscue=True,
        )

        audio_config = None
        recognizer = None
        try:
            audio_config = speechsdk.audio.AudioConfig(filename=str(wav_path))
            recognizer = speechsdk.SpeechRecognizer(
                speech_config=config,
                audio_config=audio_config,
            )
            assessment.apply_to(recognizer)
            result = recognizer.recognize_once_async().get()

            if result.reason == speechsdk.ResultReason.RecognizedSpeech:
                return {"status": "succeeded", "raw_json": json.loads(result.json)}
            if result.reason == speechsdk.ResultReason.NoMatch:
                return {
                    "status": "no_match",
                    "raw_json": None,
                    "error": str(result.no_match_details),
                }
            if result.reason == speechsdk.ResultReason.Canceled:
                details = speechsdk.CancellationDetails(result)
                return {
                    "status": "canceled",
                    "raw_json": None,
                    "error": f"{details.reason}: {details.error_code} {details.error_details}".strip(),
                }
            return {
                "status": "failed",
                "raw_json": None,
                "error": f"Unexpected recognition result: {result.reason}",
            }
        finally:
            del recognizer
            del audio_config
