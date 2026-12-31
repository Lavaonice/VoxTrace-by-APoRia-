from __future__ import annotations

import copy
import json
import tempfile
import unittest
import wave
from pathlib import Path
from types import SimpleNamespace as NS

from fastapi.testclient import TestClient

from backend.agents.fl import generate_feedback
from backend.config import Settings
from backend.llm.adapter import LLMResponse
from backend.main import create_app
from backend.speech.aggregation import CONTINUOUS_SCHEMA
from backend.speech.azure_adapter import AzureSpeechAdapter
from backend.speech.normalizer import normalize_azure_result
from backend.speech.alignment import align_transcript

SECOND = 10_000_000


def segment(id: str, words: list[str], start: int, accuracy: float = 90) -> dict:
    return {
        "Id": id, "RecognitionStatus": "Success", "Offset": start * SECOND,
        "Duration": len(words) * SECOND, "DisplayText": " ".join(words),
        "NBest": [{"Lexical": " ".join(words), "PronunciationAssessment": {"AccuracyScore": accuracy},
                   "Words": [{"Word": w, "Offset": (start + i) * SECOND, "Duration": SECOND,
                              "PronunciationAssessment": {"AccuracyScore": accuracy, "ErrorType": "None"},
                              "Phonemes": [{"Phoneme": "", "PronunciationAssessment": {"AccuracyScore": 0}}]}
                             for i, w in enumerate(words)]}],
    }


def envelope(*segments: dict, completed: bool = True) -> dict:
    return {"schema_version": CONTINUOUS_SCHEMA, "completed": completed,
            "audio_duration_ms": 45000, "no_match_count": 0, "segments": list(segments)}


def norm(raw: dict, ref: str, locale: str = "en-US", status: str | None = None) -> dict:
    return normalize_azure_result(raw_json=raw, assessment_id="a", session_id="s",
                                  locale=locale, passage_id="p", passage_version=1,
                                  reference_text=ref, status_override=status)


class NoLLM:
    def is_provider_configured(self, provider):
        return False


class CapturingLLM:
    def is_provider_configured(self, provider):
        return True

    def complete_json(self, **kwargs):
        self.kwargs = kwargs
        return LLMResponse(provider=kwargs["provider"], model_id=kwargs["model_id"],
                           content=json.dumps({"feedback_text": "Check the recording.",
                                               "limitations": [], "next_suggestion": "Re-read."}))


class ContinuousTests(unittest.TestCase):
    def test_multi_segment_tail_and_pauses(self):
        ref = "alpha beta gamma delta"
        raw = envelope(segment("two", ["gamma", "delta"], 35),
                       segment("one", ["alpha", "beta"], 0, 80))
        original = copy.deepcopy(raw)
        result = norm(raw, ref)
        self.assertEqual(raw, original)
        self.assertEqual(result["status"], "succeeded")
        self.assertEqual(result["recognized_text"], ref)
        self.assertEqual(result["segment_count"], 2)
        self.assertEqual(result["duration_ms"], 37000)
        self.assertEqual(result["audio_duration_ms"], 45000)
        self.assertEqual(result["words"][-1]["offset_ms"], 36000)
        self.assertEqual(result["metrics"]["completeness"], 100)
        self.assertEqual(result["metrics"]["accuracy"], 85)
        self.assertAlmostEqual(result["metrics"]["fluency"], 10.8)
        self.assertEqual(result["words"][0]["phonemes"][0]["accuracy"], 0)
        self.assertIsNone(result["words"][0]["phonemes"][0]["label"])
        self.assertEqual(result["metric_sources"]["pronunciation"], "voxtrace_derived")
        self.assertFalse(result["source"]["config"]["miscue"])
        self.assertFalse(result["transcript_alignment_candidates"])

    def test_omission_insertion_no_synthetic_evidence(self):
        result = norm(envelope(segment("one", ["alpha", "extra", "beta", "delta"], 0)),
                      "alpha beta gamma delta")
        candidates = result["transcript_alignment_candidates"]
        self.assertEqual({c["op"] for c in candidates}, {"insert", "delete"})
        self.assertTrue(all(c["memory_eligible"] is False for c in candidates))
        self.assertEqual(result["metrics"]["completeness"], 75)
        self.assertEqual([w["surface"] for w in result["words"]], ["alpha", "extra", "beta", "delta"])
        self.assertFalse(result["words"][1]["memory_eligible"])
        self.assertIsNone(next((w for w in result["words"] if w["surface"] == "gamma"), None))

    def test_substitution_and_no_fabricated_error(self):
        result = norm(envelope(segment("one", ["alpha", "really", "delta"], 0)),
                      "alpha rapidly delta")
        self.assertEqual(result["transcript_alignment_candidates"][0]["op"], "replace")
        self.assertFalse(result["words"][1]["memory_eligible"])
        self.assertEqual(result["words"][1]["error_type"], "None")

    def test_cjk_different_word_segmentation(self):
        for locale, reference, heard in [
            ("zh-CN", "我喜欢学习中文。", ["我", "喜欢", "学习", "中文"]),
            ("ja-JP", "日本語を勉強します。", ["日本語", "を", "勉強", "します"]),
        ]:
            with self.subTest(locale=locale):
                result = norm(envelope(segment("one", heard, 0)), reference, locale)
                self.assertEqual(result["metrics"]["completeness"], 100)
                self.assertEqual(result["alignment_summary"]["unit"], "character")
                self.assertFalse(result["transcript_alignment_candidates"])

    def test_all_fourteen_locale_comparison_smoke(self):
        texts = {"en-US": "Hello world.", "en-GB": "Hello colour.", "en-IN": "Good morning team.",
                 "ko-KR": "안녕하세요 여러분.",
                 "zh-CN": "你好世界。", "ja-JP": "日本語です。", "hi-IN": "नमस्ते दुनिया।",
                 "ar-SA": "مرحبا بالعالم،", "fa-IR": "سلام دنیا", "ps-AF": "سلام نړۍ",
                 "ru-RU": "Привет мир.", "es-ES": "¡Hola mundo!", "fr-FR": "Bonjour monde !",
                 "de-DE": "Hallo Welt!"}
        for locale, text in texts.items():
            with self.subTest(locale=locale):
                self.assertFalse(align_transcript(text, text, locale)["candidates"])

    def test_missing_scores_null_and_failed_results(self):
        raw = envelope(segment("one", ["alpha"], 0))
        del raw["segments"][0]["NBest"][0]["Words"][0]["PronunciationAssessment"]["AccuracyScore"]
        result = norm(raw, "alpha")
        self.assertIsNone(result["metrics"]["accuracy"])
        self.assertIsNone(result["metrics"]["pronunciation"])
        self.assertFalse(result["words"][0]["memory_eligible"])
        failed = norm(envelope(segment("one", ["alpha"], 0), completed=False), "alpha beta")
        self.assertEqual(failed["status"], "malformed")
        self.assertFalse(failed["words"])
        canceled = norm(raw, "alpha beta", status="canceled")
        self.assertEqual(canceled["status"], "canceled")
        self.assertIsNone(canceled["metrics"]["completeness"])
        self.assertFalse(canceled["words"])

    def test_lexical_and_word_data_differ(self):
        s = segment("one", ["alpha", "beta"], 0)
        s["NBest"][0]["Lexical"] = "alpha really"
        result = norm(envelope(s), "alpha beta")
        self.assertEqual(result["metrics"]["completeness"], 50)
        self.assertFalse(result["words"][1]["memory_eligible"])
        self.assertIsNone(result["metrics"]["fluency"])

    def test_feedback_live_and_fallback(self):
        a = norm(envelope(segment("one", ["alpha", "delta"], 0)), "alpha beta delta")
        for llm in (NoLLM(), CapturingLLM()):
            out = generate_feedback(llm=llm, locale="en-US", model_id="test-model",
                                    current_attempts=[a], historical_report=None)
            limitations = " ".join(out["limitations"])
            self.assertIn("VoxTrace estimates", limitations)
            self.assertIn("not confirmed pronunciation weaknesses", limitations)
            if isinstance(llm, CapturingLLM):
                self.assertIn("POSSIBLE omissions", llm.kwargs["system_prompt"])
                self.assertEqual(llm.kwargs["user_payload"]["current_session_attempts"], [a])
            else:
                self.assertIn("Possible omission: 'beta'", out["feedback_text"])

    def test_route_persists_only_eligible_provider_words(self):
        class FakeSpeech:
            def assess_wav_bytes(self, **kwargs):
                return {"status": "succeeded", "raw_json": envelope(
                    segment("one", ["artificial", "extra", "intelligence"], 0))}
        with tempfile.TemporaryDirectory() as tmp:
            app = create_app(Settings(db_path=Path(tmp) / "test.db", azure_speech_key="test"),
                             speech_adapter=FakeSpeech(), llm_adapter=NoLLM())
            try:
                c = TestClient(app)
                h = {"X-User-Id": "test-user"}
                session = c.post("/api/v1/sessions", headers=h, json={"locale": "en-US"}).json()
                # Set a known reference on this isolated fixture only.
                with app.state.db.transaction() as conn:
                    conn.execute("UPDATE sessions SET reference_text=? WHERE session_id=?",
                                 ("artificial intelligence", session["session_id"]))
                response = c.post(f"/api/v1/sessions/{session['session_id']}/attempts?passage_version=1",
                                  headers={**h, "Idempotency-Key": "one"},
                                  files={"audio": ("test.wav", b"fixture", "audio/wav")})
                self.assertEqual(response.status_code, 200, response.text)
                result = response.json()["assessment"]
                self.assertEqual(result["metrics"]["completeness"], 100)
                with app.state.db.read() as conn:
                    rows = conn.execute("SELECT surface FROM evidence_units ORDER BY word_index").fetchall()
                    raw = conn.execute("SELECT raw_snapshot_json FROM assessments").fetchone()[0]
                self.assertEqual([r[0] for r in rows], ["artificial", "intelligence"])
                self.assertEqual(json.loads(raw)["schema_version"], CONTINUOUS_SCHEMA)
                # Create a legacy-style native assessment for the same learner.
                legacy = segment("legacy", ["artificial", "intelligence"], 0, 80)
                legacy["NBest"][0]["PronunciationAssessment"].update(
                    {"FluencyScore": 90, "CompletenessScore": 100, "PronScore": 85})
                class LegacySpeech:
                    def assess_wav_bytes(self, **kwargs):
                        return {"status": "succeeded", "raw_json": legacy}
                app.state.speech = LegacySpeech()
                legacy_resp = c.post(f"/api/v1/sessions/{session['session_id']}/attempts?passage_version=1",
                                     headers={**h, "Idempotency-Key": "legacy"},
                                     files={"audio": ("test.wav", b"fixture", "audio/wav")})
                self.assertEqual(legacy_resp.status_code, 200, legacy_resp.text)
                report = app.state.memory.build_compact_report("test-user", "en-US")
                self.assertEqual(set(report["historical_averages_by_method"]),
                                 {"azure_speech", "voxtrace_derived"})
                self.assertEqual(report["historical_averages_by_method"]["azure_speech"]["metrics"]["accuracy"], 80)
                self.assertEqual(report["historical_averages_by_method"]["voxtrace_derived"]["metrics"]["accuracy"], 90)
            finally:
                app.state.jobs.shutdown()


class Event:
    def __init__(self):
        self.callbacks = []
    def connect(self, callback):
        self.callbacks.append(callback)
    def emit(self, evt):
        for callback in self.callbacks:
            callback(evt)


class FakeSDK:
    ResultReason = NS(RecognizedSpeech="recognized", NoMatch="no_match")
    CancellationReason = NS(EndOfStream="eof", Error="error")
    PronunciationAssessmentGradingSystem = NS(HundredMark="hundred")
    PronunciationAssessmentGranularity = NS(Phoneme="phoneme")
    SpeechConfig = lambda self, **kw: NS(**kw)
    audio = NS(AudioConfig=lambda **kw: NS(**kw))

    def __init__(self, segments, ending="eof"):
        self.segments = segments
        self.ending = ending
        self.stopped = False
        self.config = None

    def PronunciationAssessmentConfig(self, **kwargs):
        self.config = kwargs
        return NS(apply_to=lambda recognizer: None)

    def SpeechRecognizer(self, **kwargs):
        sdk = self
        class Recognizer:
            recognized = Event()
            canceled = Event()
            session_stopped = Event()
            def start_continuous_recognition_async(self):
                def run():
                    for raw in sdk.segments:
                        self.recognized.emit(NS(result=NS(reason="recognized", json=json.dumps(raw))))
                    if sdk.ending == "eof":
                        self.canceled.emit(NS(reason="eof"))
                    else:
                        self.canceled.emit(NS(reason="error", error_details="test failure"))
                    self.session_stopped.emit(NS())
                return NS(get=run)
            def stop_continuous_recognition_async(self):
                def stop():
                    sdk.stopped = True
                return NS(get=stop)
        return Recognizer()


class AdapterTests(unittest.TestCase):
    def test_eof_and_cancel_after_partial(self):
        for duration in (15, 29, 45, 90):
            for ending in ("eof", "error"):
                with self.subTest(duration=duration, ending=ending), tempfile.TemporaryDirectory() as tmp:
                    path = Path(tmp) / "test.wav"
                    with wave.open(str(path), "wb") as wav:
                        wav.setnchannels(1)
                        wav.setsampwidth(2)
                        wav.setframerate(16000)
                        wav.writeframes(b"\0\0" * 16000 * duration)
                    sdk = FakeSDK([segment("one", ["alpha"], 0),
                                   segment("two", ["beta"], duration - 1),
                                   segment("two", ["beta"], duration - 1)], ending)
                    resp = AzureSpeechAdapter(Settings(azure_speech_key="test"), sdk=sdk).assess_wav_file(
                        wav_path=path, locale="en-US", reference_text="alpha beta")
                    self.assertEqual(resp["status"], "succeeded" if ending == "eof" else "canceled")
                    self.assertEqual(len(resp["raw_json"]["segments"]), 2)
                    self.assertEqual(resp["raw_json"]["completed"], ending == "eof")
                    self.assertEqual(resp["raw_json"]["audio_duration_ms"], duration * 1000)
                    self.assertFalse(sdk.config["enable_miscue"])
                    self.assertTrue(sdk.stopped)

    def test_no_match_no_scores(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "silence.wav"
            with wave.open(str(path), "wb") as wav:
                wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(16000)
                wav.writeframes(b"\0\0" * 16000)
            sdk = FakeSDK([])
            resp = AzureSpeechAdapter(Settings(azure_speech_key="test"), sdk=sdk).assess_wav_file(
                wav_path=path, locale="en-US", reference_text="alpha")
            self.assertEqual(resp["status"], "no_match")
            self.assertIsNone(norm(resp["raw_json"], "alpha", status="no_match")["metrics"]["accuracy"])


if __name__ == "__main__":
    unittest.main()
