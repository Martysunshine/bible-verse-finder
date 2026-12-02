"""Fast tests that need neither the embedding model nor a built index.

    python -m unittest discover -s backend/tests -t .
"""
from __future__ import annotations

import unittest

import numpy as np

from backend import search
from backend.traditions import TRADITIONS, get, true_psalm_number


class WordRules(unittest.TestCase):
    def test_count_words_ignores_digits_and_punctuation(self):
        # I / can't / sleep / nights / in / a / row; the digit and punctuation do not count
        self.assertEqual(search.count_words("I can't sleep, 3 nights in a row!"), 7)

    def test_ten_word_minimum(self):
        self.assertLess(search.count_words("nine words are not quite enough for a search"), search.MIN_WORDS + 1)
        self.assertGreaterEqual(search.count_words("ten words are exactly enough for a search to run"), search.MIN_WORDS)

    def test_keywords_drop_stopwords_and_keep_frequency_order(self):
        self.assertEqual(search.keywords("the peace and peace of the heart", topk=2), ["peace", "heart"])

    def test_explain_mentions_shared_keywords(self):
        self.assertEqual(search.explain(["peace", "heart"], "Peace I leave with you"), "matches themes: peace")
        self.assertEqual(search.explain(["storm"], "Peace I leave with you"), "strong semantic match to your description")


class Retrieval(unittest.TestCase):
    def test_clamp_request(self):
        self.assertEqual(search.clamp_request(1, 1), (3, 3))
        self.assertEqual(search.clamp_request(50, 500), (10, 100))

    def test_top_candidates_are_sorted_by_cosine(self):
        emb = search.l2_normalize(np.array([[1, 0], [0.6, 0.8], [0, 1]], dtype=np.float32))
        got = search.top_candidates(emb, np.array([0, 1], dtype=np.float32), 2)
        self.assertEqual([i for _, i in got], [2, 1])
        self.assertAlmostEqual(got[0][0], 1.0, places=6)


class Sources(unittest.TestCase):
    """The texts/ files load and look the way the indexes expect."""

    EXPECTED = {"bible": 31102, "quran": 6236, "tanakh": 23200, "gita": 700, "dhammapada": 423}

    def test_every_collection_loads_with_the_expected_verse_count(self):
        self.assertEqual(set(TRADITIONS), set(self.EXPECTED))
        for tid, n in self.EXPECTED.items():
            with self.subTest(tid):
                rows = get(tid).load()
                self.assertEqual(len(rows), n)
                for key in ("book", "chapter", "verse", "ref", "text"):
                    self.assertIn(key, rows[0])
                self.assertTrue(all(r["text"] for r in rows))

    def test_psalm_numbering_is_restored(self):
        self.assertEqual([true_psalm_number(k) for k in (1, 51, 52, 74, 150)], [100, 150, 1, 23, 99])
        rows = {r["ref"]: r for r in get("tanakh").load()}
        self.assertIn("The LORD is my shepherd", rows["Psalms 23:1"]["text"])
        self.assertIn("Thy word is a lamp unto my feet", rows["Psalms 119:105"]["text"])
        self.assertEqual(sum(1 for ref in rows if ref.startswith("Psalms 119:")), 176)

    def test_layout_marks_are_removed(self):
        for r in get("tanakh").load():
            self.assertNotIn("{", r["text"] + r["hebrew"])

    def test_no_literal_escape_sequences_reach_the_reader(self):
        for tid in TRADITIONS:
            for r in get(tid).load():
                for value in r.values():
                    if isinstance(value, str):
                        self.assertNotIn("\\u", value, f"{tid} {r['ref']}")


if __name__ == "__main__":
    unittest.main()
