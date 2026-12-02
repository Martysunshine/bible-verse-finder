"""Registry of the scripture collections the finder can search.

One entry per collection: where its source text lives under texts/, how to read
it, and which original-language layers it carries next to the English text that
is embedded and searched.

A loader returns one dict per verse with these keys:
    book, chapter, verse   where the verse sits
    ref                    the reference shown to the reader
    text                   the English text (this is what gets embedded)
    title                  optional chapter title
    <layer key>            one entry per original-language layer
"""
from __future__ import annotations

import csv
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parent.parent
TEXTS_DIR = ROOT / "texts"


@dataclass(frozen=True)
class Layer:
    key: str
    label: str
    lang: str
    dir: str = "ltr"


@dataclass(frozen=True)
class Tradition:
    id: str
    name: str
    faith: str
    edition: str
    source: str
    credit: str
    loader: Callable[[Path], list[dict]]
    layers: tuple[Layer, ...] = ()

    @property
    def source_path(self) -> Path:
        return TEXTS_DIR / self.source

    def load(self) -> list[dict]:
        return self.loader(self.source_path)

    def public(self) -> dict:
        """What clients need to know to show this collection."""
        return {
            "id": self.id,
            "name": self.name,
            "faith": self.faith,
            "edition": self.edition,
            "credit": self.credit,
            "layers": [{"key": l.key, "label": l.label, "lang": l.lang, "dir": l.dir} for l in self.layers],
        }


# ── Loaders ──────────────────────────────────────────────────────────────────

def load_bible(path: Path) -> list[dict]:
    """texts/bible/kjv.csv: book,chapter,verse,text."""
    out: list[dict] = []
    with open(path, "r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        required = {"book", "chapter", "verse", "text"}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError(f"{path.name} must contain the columns {sorted(required)}")
        for row in reader:
            book = str(row["book"]).strip()
            chapter = int(row["chapter"]) if str(row["chapter"]).strip() else 0
            verse = int(row["verse"]) if str(row["verse"]).strip() else 0
            out.append({
                "book": book,
                "chapter": chapter,
                "verse": verse,
                "ref": f"{book} {chapter}:{verse}",
                "text": str(row["text"]).strip(),
            })
    return out


def load_quran(path: Path) -> list[dict]:
    """texts/quran/quran.csv: verse_key,surah,ayah,arabic_text,english_text."""
    out: list[dict] = []
    with open(path, "r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            english = (row.get("english_text") or "").strip()
            if not english:
                continue
            try:
                chapter = int(row["surah"])
                verse = int(row["ayah"])
            except (ValueError, KeyError):
                continue
            out.append({
                "book": "Quran",
                "chapter": chapter,
                "verse": verse,
                "ref": f"Quran {chapter}:{verse}",
                "text": english,
                "arabic": (row.get("arabic_text") or "").strip(),
            })
    return out


# Paragraph marks carried by the Tanakh source: {P} {S} {N} in the English and
# {פ} {ס} {ר} {ש} in the Hebrew. They are layout marks, not part of the verse.
_TANAKH_MARK = re.compile(r"\{[A-Zא-ת]+\}")
_SPACES = re.compile(r"\s{2,}")


def true_psalm_number(key: int) -> int:
    """Undo the chapter-key shift of the Psalms in texts/tanakh/tanakh.json.

    The file stores Psalms 100-150 under the keys 1-51 and Psalms 1-99 under the
    keys 52-150. The verses themselves are intact, so only the number is mapped
    here and the text file stays exactly as received.
    """
    return key + 99 if key <= 51 else key - 51


def load_tanakh(path: Path) -> list[dict]:
    """texts/tanakh/tanakh.json: {book: {chapter: [Hebrew and English verse objects]}}."""
    with open(path, "r", encoding="utf-8") as f:
        tanakh = json.load(f)
    out: list[dict] = []
    for book, chapters in tanakh.items():
        for chapter_key, verse_list in chapters.items():
            hebrew_items = [v for v in verse_list if "verse_he" in v]
            english_items = [v for v in verse_list if "verse_en" in v]
            for he_item, en_item in zip(hebrew_items, english_items):
                # The verse number is stored under the (misnamed) key "chapter_en".
                verse_key = (en_item.get("chapter_en") or "").strip()
                english = _TANAKH_MARK.sub("", (en_item.get("verse_en") or "").strip()).strip()
                if not english or not verse_key:
                    continue
                try:
                    chapter = int(chapter_key)
                    verse = int(verse_key)
                except ValueError:
                    continue
                if book == "Psalms":
                    chapter = true_psalm_number(chapter)
                hebrew = _TANAKH_MARK.sub(" ", (he_item.get("verse_he") or ""))
                out.append({
                    "book": book,
                    "chapter": chapter,
                    "verse": verse,
                    "ref": f"{book} {chapter}:{verse}",
                    "text": english,
                    "hebrew": _SPACES.sub(" ", hebrew).strip(),
                })
    return out


_GITA_VERSE = re.compile(r"(\d+)\.(\d+)")
# A few Sanskrit verses in the source carry the zero-width non-joiner as the literal
# six characters "‌" instead of the character itself.
_LITERAL_ZW = re.compile(r"\\u(200[cd])")


def _fix_zero_width(text: str) -> str:
    return _LITERAL_ZW.sub(lambda m: chr(int(m.group(1), 16)), text)


def load_gita(path: Path) -> list[dict]:
    """texts/gita/bhagavad-gita.csv: Title, Chapter, Verse, Sanskrit, Hindi, English.

    The English column header is misspelt in the source ("Enlgish Translation").
    """
    out: list[dict] = []
    with open(path, "r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            english = (row.get("Enlgish Translation") or "").strip()
            if not english:
                continue
            m = _GITA_VERSE.search(row.get("Verse") or "")
            chapter, verse = (int(m.group(1)), int(m.group(2))) if m else (0, 0)
            out.append({
                "book": "Bhagavad Gita",
                "chapter": chapter,
                "verse": verse,
                "ref": f"Bhagavad Gita {chapter}.{verse}",
                "title": (row.get("Title") or "").strip(),
                "text": english,
                "sanskrit": _fix_zero_width((row.get("Sanskrit Anuvad") or "").strip()),
                "hindi": (row.get("Hindi Anuvad") or "").strip(),
            })
    return out


def load_dhammapada(path: Path) -> list[dict]:
    """texts/dhammapada/dhammapada.json: {chapters: [{number, titles, verses: [...]}]}."""
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    out: list[dict] = []
    for ch in data["chapters"]:
        # Chapters 1-20 use title/title_english, chapters 21-26 pali_title/english_title.
        title_pali = ch.get("title", "") or ch.get("pali_title", "")
        title_english = ch.get("title_english", "") or ch.get("english_title", "")
        title = f"{title_english} ({title_pali})" if title_english and title_pali else (title_english or title_pali)
        for v in ch["verses"]:
            english = (v.get("english") or "").strip()
            if not english:
                continue
            out.append({
                "book": "Dhammapada",
                "chapter": int(ch["number"]),
                "verse": int(v["number"]),
                "ref": f"Dhammapada {int(v['number'])}",
                "title": title,
                "text": english,
                "pali": v.get("pali", "") or "",
            })
    return out


# ── Registry (alphabetical by name; no collection is the default in the UI) ──

TRADITIONS: dict[str, Tradition] = {
    t.id: t
    for t in (
        Tradition(
            id="gita",
            name="Bhagavad Gita",
            faith="Hinduism",
            edition="Sanskrit with Hindi and English renderings",
            source="gita/bhagavad-gita.csv",
            credit="Bhagavad Gita, 700 verses. See SOURCES.md for what is known about this edition.",
            loader=load_gita,
            layers=(Layer("sanskrit", "Sanskrit", "sa"), Layer("hindi", "Hindi", "hi")),
        ),
        Tradition(
            id="bible",
            name="Bible",
            faith="Christianity",
            edition="King James Version",
            source="bible/kjv.csv",
            credit="King James Version (1611, standard text of 1769).",
            loader=load_bible,
        ),
        Tradition(
            id="dhammapada",
            name="Dhammapada",
            faith="Buddhism",
            edition="Pali with an English rendering",
            source="dhammapada/dhammapada.json",
            credit="Dhammapada, 423 verses. See SOURCES.md for what is known about this edition.",
            loader=load_dhammapada,
            layers=(Layer("pali", "Pali", "pi"),),
        ),
        Tradition(
            id="quran",
            name="Quran",
            faith="Islam",
            edition="Arabic with an English rendering",
            source="quran/quran.csv",
            credit="Quran, 6,236 verses. See SOURCES.md for what is known about this edition.",
            loader=load_quran,
            layers=(Layer("arabic", "Arabic", "ar", "rtl"),),
        ),
        Tradition(
            id="tanakh",
            name="Tanakh",
            faith="Judaism",
            edition="Hebrew with an English rendering",
            source="tanakh/tanakh.json",
            credit="Tanakh (Hebrew Bible), 39 books. See SOURCES.md for what is known about this edition.",
            loader=load_tanakh,
            layers=(Layer("hebrew", "Hebrew", "he", "rtl"),),
        ),
    )
}

DEFAULT_TRADITION = "bible"


def get(tradition_id: str) -> Tradition:
    try:
        return TRADITIONS[tradition_id]
    except KeyError:
        raise KeyError(f"Unknown collection '{tradition_id}'. Known: {', '.join(TRADITIONS)}") from None
