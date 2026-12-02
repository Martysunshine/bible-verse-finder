<p align="center">
  <img src="assets/readme/hero.jpg" alt="Five open books side by side on a wooden table in soft morning light" width="100%">
</p>

<h1 align="center">Verse Finder</h1>

<p align="center">
  Describe what is on your mind in your own words, and find passages that speak to it in the
  <b>Bible</b>, the <b>Quran</b>, the <b>Tanakh</b>, the <b>Bhagavad Gita</b> and the <b>Dhammapada</b>.
  <br>Search by meaning, not by keyword. Runs entirely in your browser.
</p>

<p align="center">
  <a href="https://martysunshine.github.io/bible-verse-finder/"><b>Try it in your browser →</b></a>
</p>

<p align="center">
  <img src="assets/readme/screenshot-desktop.png" alt="Verse Finder showing Psalms 23:1 in Hebrew and English as the top result for a description about the Lord as a shepherd" width="80%">
</p>

## What it does

You write ten or more words about a situation, a feeling or a question, for example
*"I lost someone I love and I am grieving, and I am looking for words of comfort."*
Verse Finder returns the three passages whose meaning is closest to what you wrote, from the
text you choose, with the original language next to the English where the source has it.

- **Five texts, 61,661 verses.** King James Bible, Quran (Arabic and English), Tanakh (Hebrew
  and English), Bhagavad Gita (Sanskrit, Hindi and English) and Dhammapada (Pali and English).
- **Private by design.** The browser version downloads the texts and a small language model
  once, then searches on your device. Your description is never sent anywhere.
- **No AI chat, no paid API, no account.** It is a similarity search: it shows passages as they
  are, without commentary or generated text.
- **Runs locally too.** A FastAPI backend with the same search, for development or self-hosting.

## The five texts

<table>
  <tr>
    <td align="center" width="20%"><img src="assets/readme/tile-gita.jpg" alt="A pink lotus floating in a stone bowl beside a small oil lamp" width="150"><br><b>Bhagavad Gita</b><br><sub>Hinduism · 700 verses<br>Sanskrit, Hindi, English</sub></td>
    <td align="center" width="20%"><img src="assets/readme/tile-bible.jpg" alt="A worn leather-bound book with a ribbon bookmark beside a beeswax candle" width="150"><br><b>Bible</b><br><sub>Christianity · 31,102 verses<br>King James Version</sub></td>
    <td align="center" width="20%"><img src="assets/readme/tile-dhammapada.jpg" alt="A heart-shaped bodhi leaf resting on a river stone" width="150"><br><b>Dhammapada</b><br><sub>Buddhism · 423 verses<br>Pali, English</sub></td>
    <td align="center" width="20%"><img src="assets/readme/tile-quran.jpg" alt="A closed book wrapped in green cloth on a carved wooden book stand" width="150"><br><b>Quran</b><br><sub>Islam · 6,236 verses<br>Arabic, English</sub></td>
    <td align="center" width="20%"><img src="assets/readme/tile-tanakh.jpg" alt="A parchment scroll on wooden rollers beside a pomegranate" width="150"><br><b>Tanakh</b><br><sub>Judaism · 23,200 verses<br>Hebrew, English</sub></td>
  </tr>
</table>

Listed alphabetically; none is the default. Where each edition comes from, and what is known about
its rights, is in [SOURCES.md](SOURCES.md).

<p align="center">
  <img src="assets/readme/screenshot-mobile.png" alt="Verse Finder on a phone in dark mode, showing a Quran verse in Arabic and English" width="32%">
</p>

## How it works

1. Every verse's English text was turned into a 384-number "meaning vector" with the
   [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) sentence model.
2. Your description goes through the same model.
3. The verses whose vectors point in the most similar direction (highest cosine similarity) are
   shown, with a short note on the words they share with your description.

There are two ways to run the same search:

| | Browser version (GitHub Pages) | Local backend |
|---|---|---|
| Where the search runs | In a Web Worker in your browser ([Transformers.js](https://github.com/huggingface/transformers.js)) | Python, FastAPI, sentence-transformers |
| First load | Model 23 MB (or 90 MB "Exact") + the chosen text, 0.3 to 17 MB | Python packages and model, once |
| Data | Verse vectors stored as int8 (24 MB for all five texts) | float32 |
| Agreement with the backend | Same top passage in 83% of our test searches (95% with "Exact"); same top-3 in 89% (98%) | reference |

The agreement figures come from `npm run parity`, which runs 65 fixed searches through the browser
code and compares them with the backend's answers in `backend/tests/golden.json`.

## Run it on your computer

You need **Node.js 18+** and **Python 3.10+**.

```bash
git clone https://github.com/Martysunshine/bible-verse-finder.git
cd bible-verse-finder
npm run dev
```

The first run creates a Python virtual environment, installs the packages, downloads the model
and builds the search index for all five texts (a few minutes). Then it starts:

- the web UI at http://localhost:5173
- the API at http://localhost:8000

To run the browser-only version locally instead: `npm run dev:web`, then open
http://localhost:5173/bible-verse-finder/.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Set up everything on first run, then start the API and the web UI |
| `npm run dev:web` | Start the browser-only version (no Python server needed after the data is built) |
| `npm test` | Backend tests, including the comparison with the original apps' answers |
| `npm run build:data` | Rebuild the search index and export the browser data |
| `npm run build:pages` | Build the browser version into `frontend/dist` |
| `npm run preview:pages` | Serve that build at http://localhost:4173/bible-verse-finder/ |
| `npm run parity` | Compare the browser engine with the backend (prints the agreement figures) |
| `npm run check:repo` | Pre-push check: no secrets, local paths, large files or generated data in git |

### API

| Endpoint | |
|---|---|
| `GET /health` | `{ ok, verses, collections, reranker }` |
| `GET /traditions` | The five texts with their languages and verse counts |
| `POST /recommend/{id}` | `{ text, k = 3, candidates = 40 }` → `{ tradition, query, results: [{ ref, book, chapter, verse, title, text, layers, score, why }] }`. `id` is `bible`, `quran`, `tanakh`, `gita` or `dhammapada`. |
| `POST /recommend` | Same, for the Bible (kept from the first version) |

Environment variables: `ENABLE_RERANKER=1` re-ranks the candidates with a cross-encoder
(slower, sometimes better for long descriptions); `AUTO_BUILD_EMBEDS=0` stops the API from
building a missing index at startup.

## Project structure

```
backend/
  app.py            FastAPI app
  traditions.py     the five texts: where they are and how to read them
  search.py         word rules, keywords, top-k search
  index.py          builds and loads the search index (backend/data/, generated)
  prepare.py        python -m backend.prepare [--tradition id] [--force] [--web]
  export_web.py     compact int8 data for the browser (frontend/public/data/, generated)
  tests/            unit tests and golden.json
frontend/
  src/App.jsx       the page
  src/engine/       the two engines: backend client and in-browser Web Worker
  src/lib/          search, word rules and model loading shared with the parity test
  scripts/parity.mjs
texts/              the five source texts, exactly as received (see SOURCES.md)
scripts/            setup, publishing and the pre-push check
```

## Publishing the browser version

The demo is served by GitHub Pages from the `gh-pages` branch. There is no CI: the site is built
on your machine and committed to that branch.

```bash
node scripts/publish-pages.mjs          # build and commit to gh-pages (in ../bible-verse-finder-pages)
node scripts/publish-pages.mjs --push   # same, then push
```

Once, in the repository settings: **Settings → Pages → Build and deployment → Deploy from a branch
→ `gh-pages` / `(root)`**.

## Limits

- The search reads the **English** translations, so descriptions in English work best.
- It finds passages with similar **wording and meaning**; it does not understand context, tradition
  or interpretation. The results are a starting point for reading, not religious guidance.
- Scores are only comparable within one text, not between texts.

## Texts and licence

The code is released under the [MIT licence](LICENSE). The scripture texts are not covered by it:
see [SOURCES.md](SOURCES.md) for what is known about each edition and its rights. Third-party
software and models are listed in [NOTICE](NOTICE).

The illustrations in `assets/readme/` were generated for this project with Higgsfield and contain
no text, people or depictions of the divine. `assets/readme/social-preview.jpg` is sized for
GitHub's social preview (Settings → General → Social preview).
