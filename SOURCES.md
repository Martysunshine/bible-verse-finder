# Sources of the texts

Verse Finder searches five texts. Each lives in `texts/<collection>/` exactly as it was
received. The loaders in `backend/traditions.py` only fix layout problems when the text is
read (listed below); they never change the words.

The [MIT licence](LICENSE) of this repository covers the **code only**. A scripture text
itself is ancient, but a translation is the work of a translator and a publisher. Where a
translation is still under copyright, the rights stay with them; they are not licensed by
this repository. The texts are included so that the search can show the passages it finds,
with credit to their sources as far as we know them.

**Are you a rights holder?** If you hold rights to a translation used here and want it
credited differently, or replaced with another edition, please
[open an issue](https://github.com/Martysunshine/bible-verse-finder/issues). We will act on it
promptly.

## Bible: King James Version

| | |
|---|---|
| File | `texts/bible/kjv.csv`: `book,chapter,verse,text` |
| Content | 66 books, 31,102 verses, English |
| Edition | King James Version (1611), in the standard text of 1769 |
| Status | Public domain in most of the world. In the United Kingdom the rights in the KJV are vested in the Crown and administered by the King's Printer under letters patent. |

## Quran

| | |
|---|---|
| File | `texts/quran/quran.csv`: `verse_key,surah,ayah,arabic_text,english_text` |
| Content | 114 surahs, 6,236 verses: Arabic (Uthmani script) and an English rendering |
| Edition | Not recorded in the file. The English wording matches *The Clear Quran* by Talal Itani; this is our identification by comparison, not a statement from the file. The source of the Arabic text is not recorded either. |
| Status | The rights in the English translation belong to its translator and publisher. |

## Tanakh (Hebrew Bible)

| | |
|---|---|
| File | `texts/tanakh/tanakh.json`: `{book: {chapter: [Hebrew verse, English verse, ...]}}` |
| Content | 39 books, 23,200 verses: Hebrew with vowel points and an English rendering |
| Edition | Not recorded in the file. The English matches the Jewish Publication Society translation of 1917, which is in the public domain. The Hebrew carries paragraph marks in the style of the Mechon Mamre edition. |
| Fixed when read | The file stores the Psalms under shifted chapter numbers (Psalms 100-150 under 1-51, Psalms 1-99 under 52-150). The loader restores the real numbers; all 150 psalms were checked against the KJV by content and verse count. Paragraph marks (`{P}`, `{S}`, `{N}`, `{פ}`, `{ס}`, `{ר}`, `{ש}`) are removed. |

## Bhagavad Gita

| | |
|---|---|
| File | `texts/gita/bhagavad-gita.csv`: title, chapter, verse, Sanskrit, Hindi, English |
| Content | 18 chapters, 700 verses: Sanskrit (Devanagari), Hindi and English |
| Edition | Not recorded in the file; the translators of the Hindi and English renderings are unknown to us. |
| Fixed when read | Ten Sanskrit verses contain the zero-width non-joiner written out as the six characters `‌`; the loader turns them back into the character. The English column header is misspelt in the source ("Enlgish Translation") and is read as it is. |

## Dhammapada

| | |
|---|---|
| File | `texts/dhammapada/dhammapada.json` |
| Content | 26 chapters, 423 verses: Pali and an English rendering |
| Edition | The file names its translators as "Various translators including Acharya Buddharakkhita, Thanissaro Bhikkhu, and others" and its source as the Khuddaka Nikaya of the Pali Tipitaka. |
| Status | These translations are published by their translators and publishers for free distribution, under their own terms. |

## Search model

The search compares meanings with
[sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)
(Apache-2.0). The browser version uses its ONNX export
[Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) (Apache-2.0). Other
third-party software is listed in [NOTICE](NOTICE).
