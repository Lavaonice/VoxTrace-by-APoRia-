import json
import statistics
import sys
import tempfile
from pathlib import Path
from xml.sax.saxutils import escape

import azure.cognitiveservices.speech as speechsdk

from pronunciation_helper import build_speech_config, synthesize_to_wav

OUT_DIR = Path(__file__).resolve().parent / "scenario_outputs_12lang"

CASES = [
    {
        "name": "English",
        "code": "en-US",
        "voice": "en-US-AvaNeural",
        "ref": "Artificial intelligence is transforming education.",
        "mispron": "Artificial indulgence is transforming medication.",
        "omit": "Artificial intelligence is education.",
        "insert": "Artificial intelligence is really transforming education.",
        "slow_parts": ["Artificial", "intelligence", "is", "transforming", "education."],
    },
    {
        "name": "Korean",
        "code": "ko-KR",
        "voice": "ko-KR-SunHiNeural",
        "ref": "안녕하세요, 만나서 반갑습니다.",
        "mispron": "안녕하세요, 떠나서 반찬입니다.",
        "omit": "안녕하세요, 반갑습니다.",
        "insert": "안녕하세요, 정말 만나서 반갑습니다.",
        "slow_parts": ["안녕하세요,", "만나서", "반갑습니다."],
    },
    {
        "name": "Chinese (Simplified)",
        "code": "zh-CN",
        "voice": "zh-CN-XiaoxiaoNeural",
        "ref": "你好，很高兴认识你。",
        "mispron": "你好，很担心吃饭你。",
        "omit": "你好，很认识你。",
        "insert": "你好，我真的很高兴认识你。",
        "slow_parts": ["你好，", "很", "高兴", "认识", "你。"],
    },
    {
        "name": "Japanese",
        "code": "ja-JP",
        "voice": "ja-JP-NanamiNeural",
        "ref": "こんにちは、はじめまして。",
        "mispron": "こんにちは、たべました。",
        "omit": "こんにちは、まして。",
        "insert": "こんにちは、きょうははじめまして。",
        "slow_parts": ["こんにちは、", "はじめ", "まして。"],
    },
    {
        "name": "French",
        "code": "fr-FR",
        "voice": "fr-FR-DeniseNeural",
        "ref": "Bonjour, ravi de faire votre connaissance.",
        "mispron": "Bonjour, parti de boire votre naissance.",
        "omit": "Bonjour, ravi de votre connaissance.",
        "insert": "Bonjour, très ravi de faire votre connaissance.",
        "slow_parts": ["Bonjour,", "ravi", "de", "faire", "votre", "connaissance."],
    },
    {
        "name": "German",
        "code": "de-DE",
        "voice": "de-DE-KatjaNeural",
        "ref": "Hallo, freut mich, Sie kennenzulernen.",
        "mispron": "Hallo, sucht mich, Sie wiederzufinden.",
        "omit": "Hallo, mich, Sie kennenzulernen.",
        "insert": "Hallo, es freut mich wirklich, Sie kennenzulernen.",
        "slow_parts": ["Hallo,", "freut", "mich,", "Sie", "kennenzulernen."],
    },
    {
        "name": "Spanish",
        "code": "es-ES",
        "voice": "es-ES-ElviraNeural",
        "ref": "Hola, mucho gusto en conocerte.",
        "mispron": "Hola, poco susto en comerte.",
        "omit": "Hola, mucho en conocerte.",
        "insert": "Hola, de verdad mucho gusto en conocerte.",
        "slow_parts": ["Hola,", "mucho", "gusto", "en", "conocerte."],
    },
    {
        "name": "Russian",
        "code": "ru-RU",
        "voice": "ru-RU-SvetlanaNeural",
        "ref": "Привет, очень приятно познакомиться.",
        "mispron": "Привет, осень понятно подружиться.",
        "omit": "Привет, очень познакомиться.",
        "insert": "Привет, мне очень приятно познакомиться.",
        "slow_parts": ["Привет,", "очень", "приятно", "познакомиться."],
    },
    {
        "name": "Persian",
        "code": "fa-IR",
        "voice": "fa-IR-DilaraNeural",
        "ref": "سلام، از آشنایی با شما خوشوقتم.",
        "mispron": "سلام، از تنهایی با شما ناراحتم.",
        "omit": "سلام، از با شما خوشوقتم.",
        "insert": "سلام، امروز از آشنایی با شما خوشوقتم.",
        "slow_parts": ["سلام،", "از", "آشنایی", "با", "شما", "خوشوقتم."],
    },
    {
        "name": "Arabic (Saudi Arabia)",
        "code": "ar-SA",
        "voice": "ar-SA-ZariyahNeural",
        "ref": "مرحباً، تشرفت بمعرفتك.",
        "mispron": "مرحباً، تعبت بمدرستك.",
        "omit": "مرحباً، بمعرفتك.",
        "insert": "مرحباً، لقد تشرفت جداً بمعرفتك.",
        "slow_parts": ["مرحباً،", "تشرفت", "بمعرفتك."],
    },
    {
        "name": "Pashto",
        "code": "ps-AF",
        "voice": "ps-AF-LatifaNeural",
        "ref": "سلام، ستاسو سره په لیدو خوښ شوم.",
        "mispron": "سلام، ستاسو سره په کتاب غمجن شوم.",
        "omit": "سلام، ستاسو سره په خوښ شوم.",
        "insert": "سلام، ستاسو سره نن په لیدو ډیر خوښ شوم.",
        "slow_parts": ["سلام،", "ستاسو", "سره", "په", "لیدو", "خوښ", "شوم."],
    },
    {
        "name": "Hindi",
        "code": "hi-IN",
        "voice": "hi-IN-SwaraNeural",
        "ref": "नमस्ते, आपसे मिलकर खुशी हुई।",
        "mispron": "नमस्ते, आपसे चलकर दुखी हुई।",
        "omit": "नमस्ते, आपसे खुशी हुई।",
        "insert": "नमस्ते, आपसे मिलकर बहुत खुशी हुई।",
        "slow_parts": ["नमस्ते,", "आपसे", "मिलकर", "खुशी", "हुई।"],
    },
]


def synthesize_ssml(language: str, ssml: str, out_path: Path) -> None:
    config = build_speech_config(language)
    config.set_speech_synthesis_output_format(
        speechsdk.SpeechSynthesisOutputFormat.Riff16Khz16BitMonoPcm
    )
    audio_config = speechsdk.audio.AudioOutputConfig(filename=str(out_path))
    synthesizer = speechsdk.SpeechSynthesizer(
        speech_config=config, audio_config=audio_config
    )
    result = synthesizer.speak_ssml_async(ssml).get()
    if result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
        details = speechsdk.SpeechSynthesisCancellationDetails(result)
        raise RuntimeError(
            f"SSML TTS failed ({result.reason}): {details.reason} - {details.error_details}"
        )


def assess_wav(language: str, reference: str, wav_path: Path) -> dict:
    config = build_speech_config(language)
    assessment = speechsdk.PronunciationAssessmentConfig(
        reference_text=reference,
        grading_system=speechsdk.PronunciationAssessmentGradingSystem.HundredMark,
        granularity=speechsdk.PronunciationAssessmentGranularity.Phoneme,
        enable_miscue=True,
    )
    audio_config = None
    recognizer = None
    try:
        audio_config = speechsdk.audio.AudioConfig(filename=str(wav_path))
        recognizer = speechsdk.SpeechRecognizer(
            speech_config=config, audio_config=audio_config
        )
        assessment.apply_to(recognizer)
        result = recognizer.recognize_once_async().get()
        if result.reason == speechsdk.ResultReason.RecognizedSpeech:
            return json.loads(result.json)
        if result.reason == speechsdk.ResultReason.Canceled:
            details = speechsdk.CancellationDetails(result)
            raise RuntimeError(
                f"Canceled: {details.reason} / {details.error_code} / {details.error_details}"
            )
        raise RuntimeError(f"Failed: {result.reason}")
    finally:
        del recognizer
        del audio_config


def summarize(parsed: dict) -> dict:
    nb = parsed["NBest"][0]
    pa = nb.get("PronunciationAssessment", {})
    words = nb.get("Words", [])
    err_counts: dict[str, int] = {}
    flagged = []
    for w in words:
        wpa = w.get("PronunciationAssessment", {})
        et = wpa.get("ErrorType", "None")
        err_counts[et] = err_counts.get(et, 0) + 1
        if et != "None":
            flagged.append({"word": w.get("Word"), "error_type": et, "accuracy": wpa.get("AccuracyScore")})
    return {
        "scores": pa,
        "duration_ms": round(parsed.get("Duration", 0) / 10000, 1),
        "confidence": round(nb.get("Confidence", 0), 4),
        "error_counts": err_counts,
        "flagged_words": flagged,
    }


def run_language(case: dict) -> dict:
    code = case["code"]
    voice = case["voice"]
    ref = case["ref"]
    out = {"name": case["name"], "code": code, "voice": voice, "ref": ref, "scenarios": {}}

    lang_dir = OUT_DIR / code
    lang_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)

        # Baseline
        base_wav = tmp_dir / "base.wav"
        try:
            synthesize_to_wav(ref, code, voice, base_wav)
            base_json = assess_wav(code, ref, base_wav)
            (lang_dir / "baseline.json").write_text(json.dumps(base_json, indent=2, ensure_ascii=False), encoding="utf-8")
            base_sum = summarize(base_json)
            out["scenarios"]["baseline"] = base_sum
        except Exception as exc:
            out["scenarios"]["baseline"] = {"error": str(exc)}
            return out

        # Mispronunciation, Omission, Insertion
        for key in ("mispron", "omit", "insert"):
            try:
                wav = tmp_dir / f"{key}.wav"
                synthesize_to_wav(case[key], code, voice, wav)
                j = assess_wav(code, ref, wav)
                (lang_dir / f"{key}.json").write_text(json.dumps(j, indent=2, ensure_ascii=False), encoding="utf-8")
                out["scenarios"][key] = summarize(j)
            except Exception as exc:
                out["scenarios"][key] = {"error": str(exc)}

        # Slow with unusual pauses
        try:
            parts = ' <break time="1200ms"/> '.join(escape(p) for p in case["slow_parts"])
            ssml = (
                f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{code}">'
                f'<voice name="{voice}"><prosody rate="-40%">{parts}</prosody></voice></speak>'
            )
            slow_wav = tmp_dir / "slow.wav"
            synthesize_ssml(code, ssml, slow_wav)
            j = assess_wav(code, ref, slow_wav)
            (lang_dir / "slow.json").write_text(json.dumps(j, indent=2, ensure_ascii=False), encoding="utf-8")
            out["scenarios"]["slow"] = summarize(j)
        except Exception as exc:
            out["scenarios"]["slow"] = {"error": str(exc)}

        # 5x Consistency (run 1 is baseline, plus 4 fresh calls on identical audio)
        runs = [base_sum["scores"]]
        errors = []
        for i in range(4):
            try:
                j = assess_wav(code, ref, base_wav)
                runs.append(summarize(j)["scores"])
            except Exception as exc:
                errors.append(str(exc))

        stats = {}
        if len(runs) >= 2:
            for m in ("AccuracyScore", "FluencyScore", "CompletenessScore", "PronScore"):
                vals = [r[m] for r in runs if m in r]
                if len(vals) >= 2:
                    stats[m] = {
                        "mean": round(statistics.mean(vals), 3),
                        "min": min(vals),
                        "max": max(vals),
                        "stdev": round(statistics.stdev(vals), 3),
                    }
        out["scenarios"]["consistency_5x"] = {"runs": len(runs), "stats": stats, "errors": errors}

    return out


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    targets = CASES
    if len(sys.argv) > 1:
        wanted = set(sys.argv[1:])
        targets = [c for c in CASES if c["code"] in wanted]

    results = []
    for c in targets:
        print(f"=== {c['name']} ({c['code']}) ===", flush=True)
        res = run_language(c)
        results.append(res)
        sc = res["scenarios"]
        b = sc.get("baseline", {})
        if "error" in b:
            print(f"  BASELINE ERROR: {b['error']}", flush=True)
            continue
        print(f"  base   : {b['scores']} dur={b['duration_ms']}ms flags={b['flagged_words']}", flush=True)
        for k in ("mispron", "omit", "insert", "slow"):
            s = sc.get(k, {})
            if "error" in s:
                print(f"  {k:7s}: ERROR {s['error']}", flush=True)
            else:
                print(f"  {k:7s}: {s['scores']} dur={s['duration_ms']}ms flags={s['flagged_words']}", flush=True)
        c5 = sc.get("consistency_5x", {})
        stdevs = {m: v["stdev"] for m, v in c5.get("stats", {}).items()}
        print(f"  5x_std : {stdevs} (runs={c5.get('runs')})", flush=True)

    summary_path = OUT_DIR / "summary.json"
    summary_path.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nSaved summary to {summary_path}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
