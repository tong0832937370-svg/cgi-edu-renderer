#!/usr/bin/env python3
"""
Pure-Python Persian TTS Text Preparation & Quality Gate for CGI Radar.

Adapted from the MIT-licensed Ravan skill (https://github.com/Lockedindev0/ravan)
in `plain` + `casual` mode (zero bracket/SSML tags, zero Node.js dependency),
extended with a specialized CGI / 3D / VFX / AI phonetic glossary.

IMPORTANT:
  - Keep `scene["text"]` clean for on-screen kinetic typography & captions.
  - Feed `prepare_for_tts(scene["text"])` (or `scene["tts_text"]`) ONLY to TTS.
"""
from __future__ import annotations

import re
from typing import Any

# Keep English brand/tech terms in LATIN script so Gemini 3.8 TTS pronounces them natively in English!
# Only expand terms the creator explicitly wants spoken in Persian (`3D` -> `سه‌بعدی`, `2D` -> `دوبعدی`, `SFX` -> `افکت صوتی`).
PHONETIC_GLOSSARY: list[tuple[str, str]] = [
    ("FPS", "فریم بر ثانیه"),
    ("SFX", "افکت صوتی"),
    ("3D", "سه‌بعدی"),
    ("2D", "دوبعدی"),
]

_PERSIAN_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

_ONES = ["صفر", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"]
_TEENS = ["ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"]
_TENS = ["", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"]
_HUNDREDS = ["", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"]


def int_to_fa(n: int) -> str:
    """Convert common non-negative integers (0..999,999,999) into natural spoken Persian."""
    if n < 0:
        return f"منفی {int_to_fa(-n)}"
    if n < 10:
        return _ONES[n]
    if n < 20:
        return _TEENS[n - 10]
    if n < 100:
        t, o = divmod(n, 10)
        return _TENS[t] if o == 0 else f"{_TENS[t]} و {_ONES[o]}"
    if n < 1000:
        h, r = divmod(n, 100)
        return _HUNDREDS[h] if r == 0 else f"{_HUNDREDS[h]} و {int_to_fa(r)}"
    if n < 1_000_000:
        th, r = divmod(n, 1000)
        head = "هزار" if th == 1 else f"{int_to_fa(th)} هزار"
        return head if r == 0 else f"{head} و {int_to_fa(r)}"
    if n < 1_000_000_000:
        m, r = divmod(n, 1_000_000)
        head = f"{int_to_fa(m)} میلیون"
        return head if r == 0 else f"{head} و {int_to_fa(r)}"
    return str(n)


def _num_str_to_fa(raw: str) -> str:
    s = raw.translate(_PERSIAN_DIGITS).replace(",", "").strip()
    if "." in s:
        a, b = s.split(".", 1)
        if a.isdigit() and b.isdigit() and len(b) <= 2:
            return f"{int_to_fa(int(a))} ممیز {int_to_fa(int(b))}"
        return raw
    if s.isdigit() and len(s) <= 9:
        return int_to_fa(int(s))
    return raw


def normalize_persian_chars(text: str) -> str:
    """Normalize Arabic glyphs, TTS-breaking heh-hamza (هٔ -> ه‌ی), and ZWNJ verb prefixes."""
    s = str(text or "")
    # Arabic Kaf / Yeh -> Persian
    s = s.replace("ك", "ک").replace("ي", "ی").replace("ى", "ی").replace("ة", "ه")
    # TTS-safe silent-heh Ezafe (Ravan core rule!): هٔ / ۀ -> ه‌ی
    s = re.sub(r"ه\u0654", "ه\u200cی", s)
    s = s.replace("ۀ", "ه\u200cی")
    # Normalize Persian `سه‌دی` slips
    s = re.sub(r"سه‌دی|سه\s+دی|تری‌دی|تری\s+دی", "سه‌بعدی", s)
    # Strip ElevenLabs-only tags / URLs / hashtags that should never be spoken
    s = re.sub(r"https?://\S+", " ", s)
    s = re.sub(r"\[(?:pause|softly|excited|whispers|sighs|laughs?)\]", " ", s, flags=re.I)
    s = re.sub(r"<break[^>]*/>", " ", s, flags=re.I)
    s = re.sub(r"#[\w\u0600-\u06FF]+", " ", s)
    # Preserve ZWNJ in common spoken Persian verb prefixes (`می شه` -> `می‌شه`)
    s = re.sub(r"(?<![\w\u0600-\u06FF])(ن?می)\s+(?=[\u0600-\u06FF]{2,})", "\\1\u200c", s)
    return s


def expand_numbers_and_units(text: str) -> str:
    """Expand currencies, percentages, multipliers, and standalone digits into spoken Persian."""
    s = text.translate(_PERSIAN_DIGITS)
    # $50 -> پنجاه دلار
    s = re.sub(r"\$\s*(\d+(?:[.,]\d+)?)", lambda m: f"{_num_str_to_fa(m.group(1))} دلار", s)
    # 40% or %40 -> چهل درصد
    s = re.sub(r"(\d+(?:[.,]\d+)?)\s*%", lambda m: f"{_num_str_to_fa(m.group(1))} درصد", s)
    s = re.sub(r"%\s*(\d+(?:[.,]\d+)?)", lambda m: f"{_num_str_to_fa(m.group(1))} درصد", s)
    # 100× or 100x -> صد برابر
    s = re.sub(r"(\d+(?:[.,]\d+)?)\s*[×xX](?![a-zA-Z0-9])", lambda m: f"{_num_str_to_fa(m.group(1))} برابر", s)
    # 60 FPS -> شصت فریم بر ثانیه (handled before acronym map)
    s = re.sub(r"(\d+(?:[.,]\d+)?)\s*FPS\b", lambda m: f"{_num_str_to_fa(m.group(1))} فریم بر ثانیه", s, flags=re.I)
    # Standalone integers / simple decimals (skip version-like words attached to letters)
    s = re.sub(r"(?<![a-zA-Z0-9/.\-])(\d+(?:[.,]\d{1,2})?)(?![a-zA-Z0-9])", lambda m: _num_str_to_fa(m.group(1)), s)
    return s


def apply_phonetic_glossary(text: str) -> str:
    """Replace common English CGI/3D/AI acronyms & brands with natural Persian phonetics."""
    s = text
    for term, fa in PHONETIC_GLOSSARY:
        pat = re.compile(rf"(?<![A-Za-z]){re.escape(term)}(?![A-Za-z])")
        s = pat.sub(fa, s)
    return s


def prepare_for_tts(text: str) -> str:
    """
    Convert clean Persian display script into Ravan-style TTS-ready plain narration.
    Zero bracket tags, TTS-safe ه‌ی, ZWNJ preserved, spoken numbers & CGI/AI phonetics.
    """
    s = normalize_persian_chars(text)
    s = apply_phonetic_glossary(s)
    s = expand_numbers_and_units(s)
    # Clean spoken punctuation & spacing
    s = s.replace("؛", "،").replace("—", "، ").replace("–", "، ").replace("/", " ")
    s = s.replace("«", "").replace("»", "").replace('"', "")
    s = re.sub(r"\s+([،.!؟])", r"\1", s)
    s = re.sub(r"([،.!؟])(?=[^\s،.!؟])", r"\1 ", s)
    s = re.sub(r"[ \t]{2,}", " ", s)
    return s.strip()


def check_tts_readiness(text: str) -> dict[str, Any]:
    """Lightweight deterministic Ravan-style readiness scorer (0..100)."""
    issues: list[str] = []
    score = 100
    s = str(text or "")

    # 1. heh + hamza
    heh_hamza = len(re.findall(r"ه\u0654|ۀ", s))
    if heh_hamza:
        issues.append(f"heh_hamza:{heh_hamza}")
        score -= min(20, heh_hamza * 8)

    # 2. Arabic chars
    arabic = len(re.findall(r"[يكىة]", s))
    if arabic:
        issues.append(f"arabic_chars:{arabic}")
        score -= min(15, arabic * 5)

    # 3. Unexpanded numbers / symbols
    nums = len(re.findall(r"[0-9۰-۹$%]", s))
    if nums:
        issues.append(f"unexpanded_numbers:{nums}")
        score -= min(30, nums * 7)

    # 4. Raw Latin tokens are INTENTIONALLY preserved for bilingual Gemini 3.8 TTS pronunciation!
    # 5. Diacritic density check (Ravan warns > 0.35 marks/word)
    fa_words = re.findall(r"[\u0600-\u06FF\u200c]+", s)
    marks = len(re.findall(r"[\u064e\u064f\u0650\u0651\u064b\u064c\u064d]", s))
    density = round(marks / max(1, len(fa_words)), 2)
    if density > 0.35:
        issues.append(f"over_diacritized:{density}")
        score -= 10

    score = max(0, score)
    return {
        "score": score,
        "status": "READY" if score >= 85 else "NEEDS_PREP",
        "diacritic_density": density,
        "issues": issues,
    }


if __name__ == "__main__":
    samples = [
        "هزینهٔ استفاده از API و GPU برای 3DGS تا 40% کمتر شد و به $50 رسید!",
        "توی Blender 5، سرعت تخریب 100× بالاتر رفت و روی 60 FPS بدون لگ اجرا می‌شه.",
    ]
    for raw in samples:
        prepped = prepare_for_tts(raw)
        print("RAW   :", raw, "->", check_tts_readiness(raw))
        print("READY :", prepped, "->", check_tts_readiness(prepped))
        print()
