from pronunciation_helper import make_cli

LANGUAGE = "ko-KR"
# Basic Korean sentence: "Hello, nice to meet you."
REFERENCE = "안녕하세요, 만나서 반갑습니다."
DEFAULT_VOICE = "ko-KR-SunHiNeural"

if __name__ == "__main__":
    raise SystemExit(make_cli(LANGUAGE, REFERENCE, DEFAULT_VOICE))
