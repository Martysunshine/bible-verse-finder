// One passage: reference, original-language text (if any), English text and why it matched.

const HEBREW_BOOKS = {
  Genesis: 'בְּרֵאשִׁית', Exodus: 'שְׁמוֹת', Leviticus: 'וַיִּקְרָא', Numbers: 'בְּמִדְבַּר', Deuteronomy: 'דְּבָרִים',
  Joshua: 'יְהוֹשֻׁעַ', Judges: 'שׁוֹפְטִים', Ruth: 'רוּת', '1 Samuel': 'שְׁמוּאֵל א', '2 Samuel': 'שְׁמוּאֵל ב',
  '1 Kings': 'מְלָכִים א', '2 Kings': 'מְלָכִים ב', '1 Chronicles': 'דִּבְרֵי הַיָּמִים א',
  '2 Chronicles': 'דִּבְרֵי הַיָּמִים ב', Ezra: 'עֶזְרָא', Nehemiah: 'נְחֶמְיָה', Esther: 'אֶסְתֵּר', Job: 'אִיּוֹב',
  Psalms: 'תְּהִלִּים', Proverbs: 'מִשְׁלֵי', Ecclesiastes: 'קֹהֶלֶת', 'Song of Songs': 'שִׁיר הַשִּׁירִים',
  Isaiah: 'יְשַׁעְיָהוּ', Jeremiah: 'יִרְמְיָהוּ', Lamentations: 'אֵיכָה', Ezekiel: 'יְחֶזְקֵאל', Daniel: 'דָּנִיֵּאל',
  Hosea: 'הוֹשֵׁעַ', Joel: 'יוֹאֵל', Amos: 'עָמוֹס', Obadiah: 'עֹבַדְיָה', Jonah: 'יוֹנָה', Micah: 'מִיכָה',
  Nahum: 'נַחוּם', Habakkuk: 'חֲבַקּוּק', Zephaniah: 'צְפַנְיָה', Haggai: 'חַגַּי', Zechariah: 'זְכַרְיָה',
  Malachi: 'מַלְאָכִי',
}

function hebrewBook(ref) {
  const m = /^(.*) \d+:\d+$/.exec(ref)
  return m ? HEBREW_BOOKS[m[1]] : null
}

export default function ResultCard({ result, collection, rank }) {
  const layers = (collection && collection.layers) || []
  const heb = collection && collection.id === 'tanakh' ? hebrewBook(result.ref) : null
  return (
    <article className="card" aria-label={`Passage ${rank}: ${result.ref}`}>
      <header className="card-head">
        <h3>
          <bdi>{result.ref}</bdi>
          {heb && <span className="alt-ref" lang="he" dir="rtl">{heb}</span>}
        </h3>
        {result.title && <p className="card-title">{result.title}</p>}
      </header>
      {layers.map((l) => result.layers && result.layers[l.key] ? (
        <p key={l.key} className={`original ${l.dir === 'rtl' ? 'rtl' : ''}`} lang={l.lang} dir={l.dir}>
          <span className="visually-hidden">{l.label}: </span>{result.layers[l.key]}
        </p>
      ) : null)}
      <p className="english" lang="en">{result.text}</p>
      <p className="card-foot">
        <span>text similarity {result.score.toFixed(2)}</span>
        <span aria-hidden="true"> · </span>
        <span>{result.why}</span>
      </p>
    </article>
  )
}
