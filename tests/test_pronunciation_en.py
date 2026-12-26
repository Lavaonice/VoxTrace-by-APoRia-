from pronunciation_helper import make_cli

LANGUAGE = "en-US"
REFERENCE = "Artificial intelligence is transforming education."
DEFAULT_VOICE = "en-US-AvaNeural"

if __name__ == "__main__":
    raise SystemExit(make_cli(LANGUAGE, REFERENCE, DEFAULT_VOICE))
