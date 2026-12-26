import argparse
import json
import os
import tempfile
from pathlib import Path

from dotenv import load_dotenv
import azure.cognitiveservices.speech as speechsdk

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")


def build_speech_config(language: str) -> speechsdk.SpeechConfig:
    speech_key = os.environ.get("AZURE_SPEECH_KEY")
    speech_region = os.environ.get("AZURE_SPEECH_REGION")
    if not speech_key or not speech_region:
        raise ValueError(
            "Missing AZURE_SPEECH_KEY or AZURE_SPEECH_REGION in .env"
        )

    config = speechsdk.SpeechConfig(
        subscription=speech_key,
        region=speech_region,
    )
    config.speech_recognition_language = language
    return config


def synthesize_to_wav(text: str, language: str, voice_name: str, out_path: Path) -> None:
    config = build_speech_config(language)
    config.speech_synthesis_voice_name = voice_name
    config.set_speech_synthesis_output_format(
        speechsdk.SpeechSynthesisOutputFormat.Riff16Khz16BitMonoPcm
    )

    audio_config = speechsdk.audio.AudioOutputConfig(filename=str(out_path))
    synthesizer = speechsdk.SpeechSynthesizer(
        speech_config=config,
        audio_config=audio_config,
    )
    result = synthesizer.speak_text_async(text).get()
    if result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
        details = speechsdk.SpeechSynthesisCancellationDetails(result)
        raise RuntimeError(
            f"TTS synthesis failed ({result.reason}): {details.reason} - {details.error_details}"
        )


def run_assessment(
    language: str,
    reference: str,
    mode: str = "mic",
    audio_file: str | None = None,
    voice_name: str | None = None,
    save_json: str | None = None,
) -> int:
    config = build_speech_config(language)

    assessment = speechsdk.PronunciationAssessmentConfig(
        reference_text=reference,
        grading_system=speechsdk.PronunciationAssessmentGradingSystem.HundredMark,
        granularity=speechsdk.PronunciationAssessmentGranularity.Phoneme,
        enable_miscue=True,
    )

    tmp_dir_ctx = None
    audio_config = None
    recognizer = None
    try:
        if mode == "synth":
            if not voice_name:
                raise ValueError("voice_name is required for synth mode")
            tmp_dir_ctx = tempfile.TemporaryDirectory()
            wav_path = Path(tmp_dir_ctx.name) / "reference.wav"
            print(f"[{language}] Synthesizing reference audio with {voice_name}...")
            synthesize_to_wav(reference, language, voice_name, wav_path)
            audio_config = speechsdk.audio.AudioConfig(filename=str(wav_path))
        elif mode == "file":
            if not audio_file:
                raise ValueError("--file path is required for file mode")
            audio_config = speechsdk.audio.AudioConfig(filename=audio_file)
        else:
            print(f"[{language}] Read aloud: {reference}")

        recognizer = (
            speechsdk.SpeechRecognizer(speech_config=config, audio_config=audio_config)
            if audio_config is not None
            else speechsdk.SpeechRecognizer(speech_config=config)
        )
        assessment.apply_to(recognizer)

        result = recognizer.recognize_once_async().get()

        if result.reason == speechsdk.ResultReason.RecognizedSpeech:
            parsed = json.loads(result.json)
            pretty = json.dumps(parsed, indent=2, ensure_ascii=False)
            print(f"\n[{language}] Recognized text: {result.text}")

            pa_result = speechsdk.PronunciationAssessmentResult(result)
            print(
                f"[{language}] Scores -> "
                f"Accuracy: {pa_result.accuracy_score}, "
                f"Fluency: {pa_result.fluency_score}, "
                f"Completeness: {pa_result.completeness_score}, "
                f"PronScore: {pa_result.pronunciation_score}"
            )
            print(f"\n[{language}] Full JSON response:")
            print(pretty)

            if save_json:
                out = Path(save_json)
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(pretty, encoding="utf-8")
                print(f"\n[{language}] Saved JSON to {out}")
            return 0

        if result.reason == speechsdk.ResultReason.NoMatch:
            print(f"[{language}] No speech recognized: {result.no_match_details}")
            return 1

        if result.reason == speechsdk.ResultReason.Canceled:
            cancellation = speechsdk.CancellationDetails(result)
            print(f"[{language}] Assessment canceled: {cancellation.reason}")
            if cancellation.reason == speechsdk.CancellationReason.Error:
                print(f"[{language}] Error code: {cancellation.error_code}")
                print(f"[{language}] Error details: {cancellation.error_details}")
            return 1

        print(f"[{language}] Assessment failed: {result.reason}")
        return 1
    finally:
        # Release Windows file handles before removing the temporary WAV directory
        del recognizer
        del audio_config
        if tmp_dir_ctx is not None:
            tmp_dir_ctx.cleanup()


def make_cli(language: str, reference: str, default_voice: str) -> int:
    parser = argparse.ArgumentParser(
        description=f"Azure Speech Pronunciation Assessment test ({language})"
    )
    parser.add_argument(
        "--mode",
        choices=["mic", "synth", "file"],
        default="mic",
        help="mic (default): read aloud; synth: test via Azure TTS; file: pass a WAV file",
    )
    parser.add_argument("--file", dest="audio_file", help="WAV file path for --mode file")
    parser.add_argument("--voice", default=default_voice, help="TTS voice for --mode synth")
    parser.add_argument("--save-json", help="Optional path to save full JSON output")
    args = parser.parse_args()

    return run_assessment(
        language=language,
        reference=reference,
        mode=args.mode,
        audio_file=args.audio_file,
        voice_name=args.voice,
        save_json=args.save_json,
    )
