import json
import sys
import tempfile
from pathlib import Path

import azure.cognitiveservices.speech as speechsdk

from pronunciation_helper import build_speech_config, synthesize_to_wav

LANGUAGES = [
    {
        "name": "Chinese (Simplified)",
        "code": "zh-CN",
        "voice": "zh-CN-XiaoxiaoNeural",
        "text": "你好，很高兴认识你。",
        "meaning": "Hello, nice to meet you.",
    },
    {
        "name": "Japanese",
        "code": "ja-JP",
        "voice": "ja-JP-NanamiNeural",
        "text": "こんにちは、はじめまして。",
        "meaning": "Hello, nice to meet you.",
    },
    {
        "name": "French",
        "code": "fr-FR",
        "voice": "fr-FR-DeniseNeural",
        "text": "Bonjour, ravi de faire votre connaissance.",
        "meaning": "Hello, pleased to meet you.",
    },
    {
        "name": "German",
        "code": "de-DE",
        "voice": "de-DE-KatjaNeural",
        "text": "Hallo, freut mich, Sie kennenzulernen.",
        "meaning": "Hello, nice to meet you.",
    },
    {
        "name": "Spanish",
        "code": "es-ES",
        "voice": "es-ES-ElviraNeural",
        "text": "Hola, mucho gusto en conocerte.",
        "meaning": "Hello, nice to meet you.",
    },
    {
        "name": "Russian",
        "code": "ru-RU",
        "voice": "ru-RU-SvetlanaNeural",
        "text": "Привет, очень приятно познакомиться.",
        "meaning": "Hello, very nice to meet you.",
    },
    {
        "name": "Persian",
        "code": "fa-IR",
        "voice": "fa-IR-DilaraNeural",
        "text": "سلام، از آشنایی با شما خوشوقتم.",
        "meaning": "Hello, nice to meet you.",
    },
    {
        "name": "Arabic (Saudi Arabia)",
        "code": "ar-SA",
        "voice": "ar-SA-ZariyahNeural",
        "text": "مرحباً، تشرفت بمعرفتك.",
        "meaning": "Hello, honored to meet you.",
    },
    {
        "name": "Pashto",
        "code": "ps-AF",
        "voice": "ps-AF-LatifaNeural",
        "text": "سلام، ستاسو سره په لیدو خوښ شوم.",
        "meaning": "Hello, happy to meet you.",
    },
    {
        "name": "Hindi",
        "code": "hi-IN",
        "voice": "hi-IN-SwaraNeural",
        "text": "नमस्ते, आपसे मिलकर खुशी हुई।",
        "meaning": "Hello, nice to meet you.",
    },
]

OUT_DIR = Path(__file__).resolve().parent / "multilang_outputs"


def test_language(entry: dict) -> dict:
    code = entry["code"]
    summary = {
        "name": entry["name"],
        "code": code,
        "voice": entry["voice"],
        "reference": entry["text"],
        "meaning": entry["meaning"],
        "tts_ok": False,
        "pa_status": "unknown",
        "error": None,
    }

    tmp_dir_ctx = tempfile.TemporaryDirectory()
    audio_config = None
    recognizer = None
    try:
        wav_path = Path(tmp_dir_ctx.name) / f"{code}.wav"
        try:
            synthesize_to_wav(entry["text"], code, entry["voice"], wav_path)
            summary["tts_ok"] = True
        except Exception as exc:
            summary["pa_status"] = "tts_failed"
            summary["error"] = str(exc)
            return summary

        config = build_speech_config(code)
        assessment = speechsdk.PronunciationAssessmentConfig(
            reference_text=entry["text"],
            grading_system=speechsdk.PronunciationAssessmentGradingSystem.HundredMark,
            granularity=speechsdk.PronunciationAssessmentGranularity.Phoneme,
            enable_miscue=True,
        )
        audio_config = speechsdk.audio.AudioConfig(filename=str(wav_path))
        recognizer = speechsdk.SpeechRecognizer(
            speech_config=config, audio_config=audio_config
        )
        assessment.apply_to(recognizer)

        result = recognizer.recognize_once_async().get()

        if result.reason == speechsdk.ResultReason.RecognizedSpeech:
            parsed = json.loads(result.json)
            OUT_DIR.mkdir(parents=True, exist_ok=True)
            (OUT_DIR / f"{code}.json").write_text(
                json.dumps(parsed, indent=2, ensure_ascii=False),
                encoding="utf-8",
            )
            nb = parsed.get("NBest", [{}])[0]
            pa = nb.get("PronunciationAssessment", {})
            words = nb.get("Words", [])

            syl_total = 0
            syl_labeled = 0
            syl_samples = []
            ph_total = 0
            ph_labeled = 0
            ph_samples = []
            word_scores = []
            error_types = set()

            for w in words:
                wpa = w.get("PronunciationAssessment", {})
                if "ErrorType" in wpa:
                    error_types.add(wpa["ErrorType"])
                word_scores.append(
                    {
                        "word": w.get("Word"),
                        "accuracy": wpa.get("AccuracyScore"),
                        "error_type": wpa.get("ErrorType"),
                        "has_offset": "Offset" in w,
                        "has_duration": "Duration" in w,
                    }
                )
                for s in w.get("Syllables", []):
                    syl_total += 1
                    lbl = s.get("Syllable", "")
                    if lbl:
                        syl_labeled += 1
                        if len(syl_samples) < 5:
                            syl_samples.append(lbl)
                for p in w.get("Phonemes", []):
                    ph_total += 1
                    lbl = p.get("Phoneme", "")
                    if lbl:
                        ph_labeled += 1
                        if len(ph_samples) < 8:
                            ph_samples.append(lbl)

            summary.update(
                {
                    "pa_status": "ok",
                    "recognition_status": parsed.get("RecognitionStatus"),
                    "display_text": parsed.get("DisplayText"),
                    "confidence": nb.get("Confidence"),
                    "snr": parsed.get("SNR"),
                    "duration_ms": round(parsed.get("Duration", 0) / 10000, 1),
                    "pa_present": bool(pa),
                    "scores": pa,
                    "nbest_keys": list(nb.keys()),
                    "word_count": len(words),
                    "word_scores": word_scores,
                    "error_types": sorted(error_types),
                    "syllable_total": syl_total,
                    "syllable_labeled": syl_labeled,
                    "syllable_samples": syl_samples,
                    "phoneme_total": ph_total,
                    "phoneme_labeled": ph_labeled,
                    "phoneme_samples": ph_samples,
                    "has_syllables_key": any("Syllables" in w for w in words),
                    "has_phonemes_key": any("Phonemes" in w for w in words),
                }
            )
        elif result.reason == speechsdk.ResultReason.NoMatch:
            summary["pa_status"] = "no_match"
            summary["error"] = str(result.no_match_details)
        elif result.reason == speechsdk.ResultReason.Canceled:
            cancellation = speechsdk.CancellationDetails(result)
            summary["pa_status"] = f"canceled:{cancellation.reason}"
            summary["error"] = (
                f"code={cancellation.error_code}, details={cancellation.error_details}"
            )
        else:
            summary["pa_status"] = f"failed:{result.reason}"
    finally:
        del recognizer
        del audio_config
        tmp_dir_ctx.cleanup()

    return summary


def main() -> int:
    results = []
    targets = LANGUAGES
    if len(sys.argv) > 1:
        wanted = set(sys.argv[1:])
        targets = [l for l in LANGUAGES if l["code"] in wanted]

    for entry in targets:
        print(f"Testing {entry['name']} ({entry['code']})...", flush=True)
        res = test_language(entry)
        results.append(res)
        print(
            f"  -> status={res['pa_status']} scores={res.get('scores')} "
            f"words={res.get('word_count')} "
            f"syl={res.get('syllable_labeled')}/{res.get('syllable_total')} "
            f"ph={res.get('phoneme_labeled')}/{res.get('phoneme_total')}",
            flush=True,
        )
        if res.get("error"):
            print(f"  -> error={res['error']}", flush=True)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    summary_path = OUT_DIR / "summary.json"
    summary_path.write_text(
        json.dumps(results, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nSaved detailed summary to {summary_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
