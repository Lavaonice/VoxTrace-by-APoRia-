from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Any


@dataclass(frozen=True)
class LocaleCapability:
    locale: str
    name: str
    experimental: bool
    named_phonemes: bool
    named_syllables: bool
    grapheme_labels: bool
    syllables_key_expected: bool
    insertion_flag_reliable: bool
    notes: str
    default_voice: str


@dataclass(frozen=True)
class Passage:
    passage_id: str
    locale: str
    version: int
    level: str
    text: str
    meaning_en: str
    anchor_group: str


LOCALE_CAPABILITIES: dict[str, LocaleCapability] = {
    "en-US": LocaleCapability(
        locale="en-US",
        name="English (US)",
        experimental=False,
        named_phonemes=True,
        named_syllables=True,
        grapheme_labels=True,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Full word, syllable, grapheme, and phoneme labels observed in synthetic benchmarks.",
        default_voice="en-US-AvaNeural",
    ),
    "en-GB": LocaleCapability(
        locale="en-GB",
        name="English (UK)",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=True,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Word-level labels reliable; partial written grapheme fragments observed in live check; phoneme labels unnamed.",
        default_voice="en-GB-SoniaNeural",
    ),
    "en-IN": LocaleCapability(
        locale="en-IN",
        name="English (India)",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=True,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Word-level labels reliable; partial written grapheme fragments observed in live check; phoneme labels unnamed.",
        default_voice="en-IN-NeerjaNeural",
    ),
    "ko-KR": LocaleCapability(
        locale="ko-KR",
        name="Korean",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=False,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Word-level labels reliable; sub-word slots returned scores/timings without text labels.",
        default_voice="ko-KR-SunHiNeural",
    ),
    "zh-CN": LocaleCapability(
        locale="zh-CN",
        name="Chinese (Simplified)",
        experimental=False,
        named_phonemes=True,
        named_syllables=False,
        grapheme_labels=True,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Keep default alphabet (not IPA) to preserve tone-numbered pinyin labels.",
        default_voice="zh-CN-XiaoxiaoNeural",
    ),
    "ja-JP": LocaleCapability(
        locale="ja-JP",
        name="Japanese",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=False,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Word/token-level only; Azure segmentation splits kana words; unnamed sub-word slots.",
        default_voice="ja-JP-NanamiNeural",
    ),
    "fr-FR": LocaleCapability(
        locale="fr-FR",
        name="French",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=True,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Written grapheme fragments observed; phoneme labels unnamed.",
        default_voice="fr-FR-DeniseNeural",
    ),
    "de-DE": LocaleCapability(
        locale="de-DE",
        name="German",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=True,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Written grapheme fragments observed; phoneme labels unnamed.",
        default_voice="de-DE-KatjaNeural",
    ),
    "es-ES": LocaleCapability(
        locale="es-ES",
        name="Spanish (Spain)",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=True,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Written grapheme fragments observed; phoneme labels unnamed.",
        default_voice="es-ES-ElviraNeural",
    ),
    "ru-RU": LocaleCapability(
        locale="ru-RU",
        name="Russian",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=False,
        syllables_key_expected=False,
        insertion_flag_reliable=False,
        notes="No Syllables key returned; unnamed sub-word phoneme slots.",
        default_voice="ru-RU-SvetlanaNeural",
    ),
    "fa-IR": LocaleCapability(
        locale="fa-IR",
        name="Persian",
        experimental=True,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=False,
        syllables_key_expected=False,
        insertion_flag_reliable=False,
        notes="Experimental locale; baseline TTS test clipped opening word as Omission.",
        default_voice="fa-IR-DilaraNeural",
    ),
    "ar-SA": LocaleCapability(
        locale="ar-SA",
        name="Arabic (Saudi Arabia)",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=False,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Weak mispronunciation flagging in synthetic test; unnamed sub-word slots.",
        default_voice="ar-SA-ZariyahNeural",
    ),
    "ps-AF": LocaleCapability(
        locale="ps-AF",
        name="Pashto",
        experimental=True,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=False,
        syllables_key_expected=False,
        insertion_flag_reliable=False,
        notes="Experimental locale; ASR confidence pinned at 0.592 in synthetic suite — do not gate on confidence.",
        default_voice="ps-AF-LatifaNeural",
    ),
    "hi-IN": LocaleCapability(
        locale="hi-IN",
        name="Hindi",
        experimental=False,
        named_phonemes=False,
        named_syllables=False,
        grapheme_labels=False,
        syllables_key_expected=True,
        insertion_flag_reliable=False,
        notes="Word-level reliable; trailing punctuation may attach to words; unnamed sub-word slots.",
        default_voice="hi-IN-SwaraNeural",
    ),
}

PASSAGES: dict[str, Passage] = {
    "en-demo-1": Passage(
        passage_id="en-demo-1",
        locale="en-US",
        version=1,
        level="intermediate",
        text="Artificial intelligence is transforming education.",
        meaning_en="Artificial intelligence is transforming education.",
        anchor_group="en-core-1",
    ),
    "en-demo-2": Passage(
        passage_id="en-demo-2",
        locale="en-US",
        version=1,
        level="beginner",
        text="Consistent daily practice builds clear pronunciation and confidence.",
        meaning_en="Consistent daily practice builds clear pronunciation and confidence.",
        anchor_group="en-core-2",
    ),
    "en-gb-demo-1": Passage(
        passage_id="en-gb-demo-1",
        locale="en-GB",
        version=1,
        level="intermediate",
        text="We caught the early train to Oxford on a crisp autumn morning, carrying notebooks to organise our ideas before the lecture began.",
        meaning_en="We caught the early train to Oxford on a crisp autumn morning, carrying notebooks to organise our ideas before the lecture began.",
        anchor_group="en-gb-core-1",
    ),
    "en-in-demo-1": Passage(
        passage_id="en-in-demo-1",
        locale="en-IN",
        version=1,
        level="intermediate",
        text="Every morning our team gathers near the courtyard to discuss the schedule, share updates clearly, and prepare calmly for the afternoon presentation.",
        meaning_en="Every morning our team gathers near the courtyard to discuss the schedule, share updates clearly, and prepare calmly for the afternoon presentation.",
        anchor_group="en-in-core-1",
    ),
    "ko-demo-1": Passage(
        passage_id="ko-demo-1",
        locale="ko-KR",
        version=1,
        level="beginner",
        text="안녕하세요, 만나서 반갑습니다.",
        meaning_en="Hello, nice to meet you.",
        anchor_group="ko-greeting-1",
    ),
    "ko-demo-2": Passage(
        passage_id="ko-demo-2",
        locale="ko-KR",
        version=1,
        level="beginner",
        text="오늘 날씨가 정말 좋습니다.",
        meaning_en="The weather is really nice today.",
        anchor_group="ko-final-consonant-1",
    ),
    "zh-demo-1": Passage(
        passage_id="zh-demo-1",
        locale="zh-CN",
        version=1,
        level="beginner",
        text="你好，很高兴认识你。",
        meaning_en="Hello, nice to meet you.",
        anchor_group="zh-greeting-1",
    ),
    "ja-demo-1": Passage(
        passage_id="ja-demo-1",
        locale="ja-JP",
        version=1,
        level="beginner",
        text="こんにちは、はじめまして。",
        meaning_en="Hello, nice to meet you.",
        anchor_group="ja-greeting-1",
    ),
    "fr-demo-1": Passage(
        passage_id="fr-demo-1",
        locale="fr-FR",
        version=1,
        level="beginner",
        text="Bonjour, ravi de faire votre connaissance.",
        meaning_en="Hello, pleased to meet you.",
        anchor_group="fr-greeting-1",
    ),
    "de-demo-1": Passage(
        passage_id="de-demo-1",
        locale="de-DE",
        version=1,
        level="beginner",
        text="Hallo, freut mich, Sie kennenzulernen.",
        meaning_en="Hello, nice to meet you.",
        anchor_group="de-greeting-1",
    ),
    "es-demo-1": Passage(
        passage_id="es-demo-1",
        locale="es-ES",
        version=1,
        level="beginner",
        text="Hola, mucho gusto en conocerte.",
        meaning_en="Hello, nice to meet you.",
        anchor_group="es-greeting-1",
    ),
    "ru-demo-1": Passage(
        passage_id="ru-demo-1",
        locale="ru-RU",
        version=1,
        level="beginner",
        text="Привет, очень приятно познакомиться.",
        meaning_en="Hello, very nice to meet you.",
        anchor_group="ru-greeting-1",
    ),
    "fa-demo-1": Passage(
        passage_id="fa-demo-1",
        locale="fa-IR",
        version=1,
        level="beginner",
        text="سلام، از آشنایی با شما خوشوقتم.",
        meaning_en="Hello, nice to meet you.",
        anchor_group="fa-greeting-1",
    ),
    "ar-demo-1": Passage(
        passage_id="ar-demo-1",
        locale="ar-SA",
        version=1,
        level="beginner",
        text="مرحباً، تشرفت بمعرفتك.",
        meaning_en="Hello, honored to meet you.",
        anchor_group="ar-greeting-1",
    ),
    "ps-demo-1": Passage(
        passage_id="ps-demo-1",
        locale="ps-AF",
        version=1,
        level="beginner",
        text="سلام، ستاسو سره په لیدو خوښ شوم.",
        meaning_en="Hello, happy to meet you.",
        anchor_group="ps-greeting-1",
    ),
    "hi-demo-1": Passage(
        passage_id="hi-demo-1",
        locale="hi-IN",
        version=1,
        level="beginner",
        text="नमस्ते, आपसे मिलकर खुशी हुई।",
        meaning_en="Hello, nice to meet you.",
        anchor_group="hi-greeting-1",
    ),
}


def list_locales_payload() -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for code, cap in LOCALE_CAPABILITIES.items():
        item = asdict(cap)
        item["passages"] = [
            asdict(p) for p in PASSAGES.values() if p.locale == code
        ]
        result.append(item)
    return result


def resolve_passage(locale: str, exercise_id: str | None = None) -> Passage:
    if locale not in LOCALE_CAPABILITIES:
        raise ValueError(f"Unsupported locale: {locale}")
    if exercise_id:
        passage = PASSAGES.get(exercise_id)
        if not passage:
            raise ValueError(f"Unknown exercise_id: {exercise_id}")
        if passage.locale != locale:
            raise ValueError(
                f"exercise_id {exercise_id!r} belongs to locale {passage.locale}, not {locale}"
            )
        return passage
    for passage in PASSAGES.values():
        if passage.locale == locale:
            return passage
    raise ValueError(f"No default passage configured for locale: {locale}")
