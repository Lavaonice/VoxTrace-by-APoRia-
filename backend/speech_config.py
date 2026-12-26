import os
from pathlib import Path
from dotenv import load_dotenv
import azure.cognitiveservices.speech as speechsdk

# Load .env from the repository root
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def get_speech_config() -> speechsdk.SpeechConfig:
    speech_key = os.getenv("AZURE_SPEECH_KEY")
    speech_region = os.getenv("AZURE_SPEECH_REGION")

    if not speech_key or not speech_region:
        raise ValueError(
            "Missing AZURE_SPEECH_KEY or AZURE_SPEECH_REGION. "
            "Copy .env.example to .env and fill in your credentials."
        )

    return speechsdk.SpeechConfig(
        subscription=speech_key,
        region=speech_region,
    )


if __name__ == "__main__":
    config = get_speech_config()
    print(f"Azure SpeechConfig initialized for region: {config.region}")
