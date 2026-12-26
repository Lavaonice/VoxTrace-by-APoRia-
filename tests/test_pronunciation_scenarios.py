import json
import statistics
import tempfile
from pathlib import Path

import azure.cognitiveservices.speech as speechsdk

from pronunciation_helper import build_speech_config, synthesize_to_wav

LANGUAGE = "en-US"
VOICE = "en-US-AvaNeural"
REFERENCE = "Artificial intelligence is transforming education."
OUT_DIR = Path(__file__).resolve().parent / "scenario_outputs"


def synthesize_ssml_to_wav(ssml: str, out_path: Path) -> None:
    config = build_speech_config(LANGUAGE)
    config.set_speech_synthesis_output_format(
        speechsdk.SpeechSynthesisOutputFormat.Riff16Khz16BitMonoPcm
    )
    audio_config = speechsdk.audio.AudioOutputConfig(filename=str(out_path))
    synthesizer = speechsdk.SpeechSynthesizer(
        speech_config=config,
        audio_config=audio_config,
    )
    result = synthesizer.speak_ssml_async(ssml).get()
    if result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
        details = speechsdk.SpeechSynthesisCancellationDetails(result)
        raise RuntimeError(
            f"SSML TTS failed ({result.reason}): {details.reason} - {details.error_details}"
        )


def assess_wav(wav_path: Path, reference: str = REFERENCE) -> dict:
    config = build_speech_config(LANGUAGE)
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
            speech_config=config,
            audio_config=audio_config,
        )
        assessment.apply_to(recognizer)
        result = recognizer.recognize_once_async().get()
        if result.reason == speechsdk.ResultReason.RecognizedSpeech:
            return json.loads(result.json)
        if result.reason == speechsdk.ResultReason.Canceled:
            details = speechsdk.CancellationDetails(result)
            raise RuntimeError(
                f"Assessment canceled: {details.reason} / {details.error_code} / {details.error_details}"
            )
        raise RuntimeError(f"Assessment failed: {result.reason}")
    finally:
        del recognizer
        del audio_config


def summarize(label: str, parsed: dict) -> dict:
    nb = parsed["NBest"][0]
    pa = nb.get("PronunciationAssessment", {})
    words = [
        {
            "word": w.get("Word"),
            "accuracy": w.get("PronunciationAssessment", {}).get("AccuracyScore"),
            "error_type": w.get("PronunciationAssessment", {}).get("ErrorType"),
        }
        for w in nb.get("Words", [])
    ]
    return {
        "scenario": label,
        "display_text": parsed.get("DisplayText"),
        "duration_ms": round(parsed.get("Duration", 0) / 10000, 1),
        "confidence": round(nb.get("Confidence", 0), 4),
        "scores": pa,
        "words": words,
    }


def save_json(name: str, data: dict | list) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / f"{name}.json").write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def main() -> int:
    results = {}
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)

        # 1. Baseline
        print("1. Baseline...", flush=True)
        base_wav = tmp_dir / "baseline.wav"
        synthesize_to_wav(REFERENCE, LANGUAGE, VOICE, base_wav)
        base_json = assess_wav(base_wav)
        save_json("01_baseline", base_json)
        results["baseline"] = summarize("baseline", base_json)
        print(f"   -> {results['baseline']['scores']} | dur={results['baseline']['duration_ms']}ms", flush=True)

        # 2a. Deliberate mispronunciation via SSML <phoneme>
        print("2a. Deliberate mispronunciation (SSML phoneme)...", flush=True)
        misp_ssml = f"""<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">
  <voice name="{VOICE}">
    Artificial
    <phoneme alphabet="ipa" ph="ˈɪntəlɪɡəns">intelligence</phoneme>
    is transforming
    <phoneme alphabet="ipa" ph="ˌɛdʒəˈkɑːtɪɔn">education</phoneme>.
  </voice>
</speak>"""
        misp_ssml_wav = tmp_dir / "mispron_ssml.wav"
        try:
            synthesize_ssml_to_wav(misp_ssml, misp_ssml_wav)
            misp_ssml_json = assess_wav(misp_ssml_wav)
            save_json("02a_mispronunciation_ssml", misp_ssml_json)
            results["mispronunciation_ssml"] = summarize("mispronunciation_ssml", misp_ssml_json)
            print(f"   -> {results['mispronunciation_ssml']['scores']}", flush=True)
            print(f"   -> words={results['mispronunciation_ssml']['words']}", flush=True)
        except Exception as exc:
            results["mispronunciation_ssml"] = {"error": str(exc)}
            print(f"   -> ERROR: {exc}", flush=True)

        # 2b. Deliberate mispronunciation via wrong spoken words
        print("2b. Deliberate mispronunciation (wrong words)...", flush=True)
        misp_words_wav = tmp_dir / "mispron_words.wav"
        synthesize_to_wav("Artificial indulgence is transforming medication.", LANGUAGE, VOICE, misp_words_wav)
        misp_words_json = assess_wav(misp_words_wav)
        save_json("02b_mispronunciation_words", misp_words_json)
        results["mispronunciation_words"] = summarize("mispronunciation_words", misp_words_json)
        print(f"   -> {results['mispronunciation_words']['scores']}", flush=True)
        print(f"   -> words={results['mispronunciation_words']['words']}", flush=True)

        # 3. Skip a word (Omission)
        print("3. Skip a word (Omission)...", flush=True)
        omit_wav = tmp_dir / "omission.wav"
        synthesize_to_wav("Artificial intelligence is education.", LANGUAGE, VOICE, omit_wav)
        omit_json = assess_wav(omit_wav)
        save_json("03_omission", omit_json)
        results["omission"] = summarize("omission", omit_json)
        print(f"   -> {results['omission']['scores']}", flush=True)
        print(f"   -> words={results['omission']['words']}", flush=True)

        # 4. Add an extra word (Insertion)
        print("4. Add an extra word (Insertion)...", flush=True)
        ins_wav = tmp_dir / "insertion.wav"
        synthesize_to_wav("Artificial intelligence is really transforming education.", LANGUAGE, VOICE, ins_wav)
        ins_json = assess_wav(ins_wav)
        save_json("04_insertion", ins_json)
        results["insertion"] = summarize("insertion", ins_json)
        print(f"   -> {results['insertion']['scores']}", flush=True)
        print(f"   -> words={results['insertion']['words']}", flush=True)

        # 5. Read slowly with unusual pauses (Fluency)
        print("5. Read slowly with unusual pauses (Fluency)...", flush=True)
        slow_ssml = f"""<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">
  <voice name="{VOICE}">
    <prosody rate="-40%">
      Artificial <break time="1200ms"/> intelligence <break time="1500ms"/> is <break time="1200ms"/> transforming <break time="1400ms"/> education.
    </prosody>
  </voice>
</speak>"""
        slow_wav = tmp_dir / "slow_pauses.wav"
        synthesize_ssml_to_wav(slow_ssml, slow_wav)
        slow_json = assess_wav(slow_wav)
        save_json("05_slow_pauses", slow_json)
        results["slow_pauses"] = summarize("slow_pauses", slow_json)
        print(f"   -> {results['slow_pauses']['scores']} | dur={results['slow_pauses']['duration_ms']}ms", flush=True)

        # 6. Repeat same passage 5 times (Consistency)
        print("6. Repeat same passage 5 times (Consistency)...", flush=True)
        runs = []
        for i in range(1, 6):
            j = assess_wav(base_wav)
            s = summarize(f"repeat_{i}", j)
            runs.append(s)
            print(f"   -> Run {i}: {s['scores']}", flush=True)

        save_json("06_consistency_5x", runs)
        stats = {}
        for metric in ("AccuracyScore", "FluencyScore", "CompletenessScore", "PronScore"):
            vals = [r["scores"][metric] for r in runs]
            stats[metric] = {
                "values": vals,
                "mean": round(statistics.mean(vals), 3),
                "min": min(vals),
                "max": max(vals),
                "stdev": round(statistics.stdev(vals), 3),
            }
        results["consistency_5x"] = {"runs": runs, "stats": stats}
        print(f"   -> stats={stats}", flush=True)

    # Not runnable yet (no memory store or multi-model layer in backend/)
    results["switch_ai_models"] = {
        "status": "not_implemented",
        "reason": "No learner memory store or multi-model provider layer exists yet in backend/.",
    }
    results["delete_memory"] = {
        "status": "not_implemented",
        "reason": "No learner memory store exists yet in backend/.",
    }

    save_json("summary", results)
    print(f"\nSaved summary to {OUT_DIR / 'summary.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
