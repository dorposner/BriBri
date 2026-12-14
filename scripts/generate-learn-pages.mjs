import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ORAL_VOWELS,
  NASAL_VOWELS,
  MINIMAL_PAIRS,
  CLASSIFIER_DATA,
  DIALECTS
} from '../learn-data.js';
import { escapeHtml } from '../search-utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const dictionary = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'dictionary.json'), 'utf8')
);
const culture = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'culture.json'), 'utf8')
);

const SITE_URL = 'https://bribri.kesher.me';

const ALL_PAGES_NAV = [
  { href: '/learn/greetings/', label: 'Greetings & Phrases' },
  { href: '/learn/numbers/', label: 'Numbers & Classifiers' },
  { href: '/learn/animals/', label: 'Animals' },
  { href: '/learn/nature/', label: 'Nature & Talamanca' },
  { href: '/learn/pronunciation-tones/', label: 'Pronunciation & Tones' },
  { href: '/culture/', label: 'Culture & Mythology' }
];

function byCategories(cats, limit = 60) {
  return dictionary
    .filter(e => cats.includes(e.category))
    .slice(0, limit);
}

function renderVocabTable(entries) {
  if (!entries || entries.length === 0) return '';
  const rows = entries.map(e => `
      <tr>
        <td class="bribri-cell" lang="bzd"><strong>${escapeHtml(e.bribri)}</strong></td>
        <td>${escapeHtml((e.english || []).join(', '))}</td>
        <td lang="es">${escapeHtml((e.spanish || []).join(', '))}</td>
        <td lang="he" dir="rtl">${escapeHtml((e.hebrew || []).join(', '))}</td>
        <td class="ctx-cell">${escapeHtml(e.context || '')}</td>
      </tr>`).join('');

  return `
    <div class="table-wrap">
      <table class="vocab-table">
        <thead>
          <tr>
            <th>Bribri</th>
            <th>English</th>
            <th>Español</th>
            <th>עברית</th>
            <th>Context</th>
          </tr>
        </thead>
        <tbody>${rows}
        </tbody>
      </table>
    </div>`;
}

function buildJsonLd({ url, title, description, terms, faqs }) {
  const graph = [
    {
      '@type': 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: title,
      description,
      inLanguage: ['en', 'es', 'bzd', 'he'],
      isPartOf: { '@id': `${SITE_URL}/#app` }
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Bribri Translator', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: title, item: url }
      ]
    }
  ];

  if (terms && terms.length > 0) {
    graph.push({
      '@type': 'DefinedTermSet',
      '@id': `${url}#terms`,
      name: title,
      hasDefinedTerm: terms.slice(0, 25).map(e => ({
        '@type': 'DefinedTerm',
        name: e.bribri,
        description: `${(e.english || []).join(', ')} / ${(e.spanish || []).join(', ')}`
      }))
    });
  }

  if (faqs && faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: faqs.map(f => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
}

function renderPage({
  relPath,
  assetPrefix,
  title,
  description,
  h1,
  subtitleEs,
  introHtml,
  bodyHtml,
  terms = [],
  faqs = []
}) {
  const canonicalUrl = `${SITE_URL}${relPath}`;
  const jsonLd = buildJsonLd({ url: canonicalUrl, title, description, terms, faqs });

  const faqHtml = faqs.length > 0 ? `
    <section class="seo-section">
      <h2>Frequently Asked Questions / Preguntas Frecuentes</h2>
      <div class="faq-list">
        ${faqs.map(f => `
          <details class="faq-item" open>
            <summary><strong>${escapeHtml(f.q)}</strong></summary>
            <p>${escapeHtml(f.a)}</p>
          </details>`).join('')}
      </div>
    </section>` : '';

  const navLinksHtml = ALL_PAGES_NAV.map(item => {
    const isCurrent = item.href === relPath;
    return `<a href="${item.href}" class="seo-nav-link${isCurrent ? ' active' : ''}">${escapeHtml(item.label)}</a>`;
  }).join('\n          ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <link rel="canonical" href="${canonicalUrl}">
  <link rel="icon" href="${assetPrefix}icon.png" type="image/png">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:site_name" content="Bribri Translator — Kesher Ecosystem">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="${SITE_URL}/icon.png">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <link rel="stylesheet" href="${assetPrefix}style.css">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <script type="application/ld+json">
${jsonLd}
  </script>
</head>
<body>
  <div class="app-container seo-page-container">
    <header>
      <a href="${SITE_URL}/" class="seo-brand-link">
        <img src="${assetPrefix}icon.png" alt="Bribri Translator Logo" class="header-logo">
      </a>
      <h1>${escapeHtml(h1)}</h1>
      <p>${escapeHtml(subtitleEs)}</p>
    </header>

    <main class="seo-main">
      <div class="seo-cta-banner">
        <p>Explore 3,800+ quadrilingual entries, interactive flashcards &amp; tone lab:</p>
        <a href="${SITE_URL}/" class="seo-cta-btn">Open Full Interactive Bribri Translator &amp; Audio Lab →</a>
      </div>

      <nav class="seo-subnav" aria-label="Bribri learning guides">
        ${navLinksHtml}
      </nav>

      <section class="seo-section">
        ${introHtml}
      </section>

      ${bodyHtml}
      ${faqHtml}

      <div class="seo-cta-banner bottom-cta">
        <a href="${SITE_URL}/" class="seo-cta-btn">Search the Full Bribri Dictionary →</a>
      </div>
    </main>

    <footer>
      <p>Created for the preservation and study of the Bribri language by <a href="https://kesher.me" target="_blank" rel="noopener noreferrer">Dor Posner (Kesher Ecosystem)</a>.</p>
      <p style="margin-top:0.4rem;"><a href="${SITE_URL}/">Back to Bribri Translator</a> · <a href="${SITE_URL}/llms.txt">llms.txt</a></p>
    </footer>
  </div>
</body>
</html>
`;
}

// --- 1. /learn/greetings/ ---
const greetingsEntries = byCategories(['Greetings', 'Phrases', 'Expresiones Frecuentes'], 50);
const greetingsHtml = renderPage({
  relPath: '/learn/greetings/',
  assetPrefix: '../../',
  title: 'How to Say Hello & Greetings in Bribri | Saludos en Bribri',
  description: 'Learn essential Bribri greetings, how to say hello (Ishà), how are you (Bua\' ye\'?), and everyday conversational phrases in English, Español, and עברית.',
  h1: 'Bribri Greetings & Everyday Phrases',
  subtitleEs: 'Saludos y expresiones cotidianas en lengua bribri (Talamanca, Costa Rica)',
  introHtml: `
    <h2>Common Greetings in Bribri &amp; Spanish</h2>
    <p>Whether you are visiting Talamanca or studying the Chibchan languages, mastering basic greetings shows respect for Bribri elders and community members. Below are verified conversational phrases with English, Spanish (Español), and Hebrew (עברית) translations.</p>`,
  bodyHtml: `<section class="seo-section"><h2>Greetings &amp; Conversational Expressions (${greetingsEntries.length})</h2>${renderVocabTable(greetingsEntries)}</section>`,
  terms: greetingsEntries,
  faqs: [
    { q: 'How do you say hello in Bribri?', a: 'A common Bribri greeting is "Ishà" (hello / hi). You can also ask "Bua\' ye\'?" meaning "How are you? / Are you well?".' },
    { q: 'How do you say thank you in Bribri?', a: 'In Bribri, "thank you" is commonly expressed as "Skë́köl tö bua\'" or phrases expressing gratitude such as "Bua\' të\'".' }
  ]
});

// --- 2. /learn/numbers/ ---
const numbersEntries = byCategories(['Numbers'], 30);
const classifierRows = Object.entries(CLASSIFIER_DATA).map(([, cls]) => `
  <tr>
    <td><strong>${escapeHtml(cls.label.en)}</strong><br><small lang="es">${escapeHtml(cls.label.es)}</small></td>
    <td><code>${escapeHtml(cls.exampleNoun.bribri)}</code> (${escapeHtml(cls.exampleNoun.en)})</td>
    <td>${cls.forms.map(f => `<code>${escapeHtml(f)}</code>`).join(' · ')}</td>
  </tr>`).join('');

const numbersHtml = renderPage({
  relPath: '/learn/numbers/',
  assetPrefix: '../../',
  title: 'Bribri Numbers & Numeral Classifiers | Números en Bribri',
  description: 'Learn how to count in Bribri (1–10) and master Bribri numeral classifiers for round, flat, elongated, and human nouns with English, Spanish & Hebrew translations.',
  h1: 'Bribri Numbers & Numeral Classifiers',
  subtitleEs: 'Sistema numérico bribri y clasificadores según forma y animacidad',
  introHtml: `
    <h2>Counting in Bribri (Clasificadores Numerales)</h2>
    <p>One of the most distinctive grammatical features of Bribri is its <strong>numeral classifier system</strong>: the form of a number changes depending on whether you are counting round objects, flat sheets, elongated sticks/trees, or people.</p>`,
  bodyHtml: `
    <section class="seo-section">
      <h2>Numeral Classifiers (1–5)</h2>
      <div class="table-wrap">
        <table class="vocab-table">
          <thead><tr><th>Object Class</th><th>Example Noun</th><th>Forms (1 · 2 · 3 · 4 · 5)</th></tr></thead>
          <tbody>${classifierRows}</tbody>
        </table>
      </div>
    </section>
    <section class="seo-section">
      <h2>Bribri Numbers 1–10</h2>
      ${renderVocabTable(numbersEntries)}
    </section>`,
  terms: numbersEntries,
  faqs: [
    { q: 'How do numeral classifiers work in Bribri?', a: 'In Bribri, numbers take different suffixes or forms depending on the physical shape or animacy of the counted object—such as round/general (-köl/-l), flat (-t), elongated (-töm), and human.' },
    { q: 'How do you count 1 to 5 in Bribri?', a: 'Using general/round counting: 1 Ekól, 2 Bötöl, 3 Mąñát, 4 Tkël, 5 Skél.' }
  ]
});

// --- 3. /learn/animals/ ---
const animalsEntries = byCategories(['Animals'], 80);
const animalsHtml = renderPage({
  relPath: '/learn/animals/',
  assetPrefix: '../../',
  title: 'Bribri Animal Names Dictionary | Animales en Bribri y Español',
  description: 'Complete Bribri animal vocabulary from Talamanca rainforests (jaguar, tapir, birds, snakes, fish) translated into English, Español, and עברית.',
  h1: 'Bribri Animal Names (Fauna de Talamanca)',
  subtitleEs: 'Vocabulario de animales en lengua bribri, español, inglés y hebreo',
  introHtml: `
    <h2>Rainforest Wildlife in the Bribri Language</h2>
    <p>Animals hold central ecological and mythological roles in Talamanca and Bribri clan traditions. Explore ${animalsEntries.length} verified animal names below.</p>`,
  bodyHtml: `<section class="seo-section"><h2>Animal Vocabulary (${animalsEntries.length})</h2>${renderVocabTable(animalsEntries)}</section>`,
  terms: animalsEntries,
  faqs: [
    { q: 'Why are animal names important in Bribri culture?', a: 'Many matrilineal Bribri clans (wak) are traditionally associated with specific rainforest animals, mountains, or rivers in Talamanca.' }
  ]
});

// --- 4. /learn/nature/ ---
const natureEntries = byCategories(['Nature', 'Space'], 80);
const natureHtml = renderPage({
  relPath: '/learn/nature/',
  assetPrefix: '../../',
  title: 'Bribri Nature, Rivers & Rainforest Words | Naturaleza en Bribri',
  description: 'Explore Bribri words for rivers, mountains, trees, rain, sun, and Talamanca geography with English, Español, and עברית translations.',
  h1: 'Bribri Nature, Plants & Talamanca Geography',
  subtitleEs: 'Palabras de naturaleza, ríos, árboles y geografía en bribri',
  introHtml: `
    <h2>Nature &amp; Ecology in Talamanca, Costa Rica</h2>
    <p>The Bribri homeland spans the Talamanca mountains and river valleys (Lari, Urén, Coén). Below is core vocabulary for natural elements, plants, and space.</p>`,
  bodyHtml: `<section class="seo-section"><h2>Nature &amp; Environment Vocabulary (${natureEntries.length})</h2>${renderVocabTable(natureEntries)}</section>`,
  terms: natureEntries,
  faqs: [
    { q: 'Where is the Bribri language spoken?', a: 'Bribri (ISO 639-3: bzd) is spoken primarily in the Talamanca canton on the Caribbean side and in Salitre/Cabagra on the Pacific slope of Costa Rica.' }
  ]
});

// --- 5. /learn/pronunciation-tones/ ---
const oralRows = ORAL_VOWELS.map(v => `
  <tr><td><strong>${escapeHtml(v.char)}</strong></td><td><code>${escapeHtml(v.ipa)}</code></td><td>${escapeHtml(v.note.en)}</td><td lang="es">${escapeHtml(v.note.es)}</td><td lang="he" dir="rtl">${escapeHtml(v.note.he)}</td></tr>`).join('');
const nasalRows = NASAL_VOWELS.map(v => `
  <tr><td><strong>${escapeHtml(v.char)}</strong> (${escapeHtml(v.alt)})</td><td>${escapeHtml(v.note.en)}</td><td lang="es">${escapeHtml(v.note.es)}</td><td lang="he" dir="rtl">${escapeHtml(v.note.he)}</td></tr>`).join('');
const dialectRows = DIALECTS.map(d => `
  <tr><td><strong>${escapeHtml(d.name)}</strong></td><td>${escapeHtml(d.region.en)} / <span lang="es">${escapeHtml(d.region.es)}</span></td><td>${escapeHtml(d.note.en)}</td></tr>`).join('');

const pronHtml = renderPage({
  relPath: '/learn/pronunciation-tones/',
  assetPrefix: '../../',
  title: 'Bribri Tones, Nasal Vowels & Pronunciation Guide | Fonética Bribri',
  description: 'Master Bribri pronunciation: 7 oral vowels (e/ë, o/ö), 5 nasal vowels, high & falling tones, glottal stop (\'), minimal pairs, and the 4 Bribri dialects.',
  h1: 'Bribri Pronunciation, Tones & Dialects',
  subtitleEs: 'Guía de pronunciación, vocales nasales, tonos y dialectos del bribri',
  introHtml: `
    <h2>How Bribri Tones &amp; Vowels Work</h2>
    <p>Bribri is a tonal Chibchan language with <strong>7 oral vowels</strong> (distinguishing tense <code>e/o</code> from lax <code>ë/ö</code>), <strong>5 nasal vowels</strong>, a glottal stop (<code>'</code>), and tonal contrasts where pitch alone changes word meaning.</p>`,
  bodyHtml: `
    <section class="seo-section">
      <h2>7 Oral Vowels</h2>
      <div class="table-wrap"><table class="vocab-table"><thead><tr><th>Vowel</th><th>IPA</th><th>English</th><th>Español</th><th>עברית</th></tr></thead><tbody>${oralRows}</tbody></table></div>
    </section>
    <section class="seo-section">
      <h2>5 Nasal Vowels</h2>
      <div class="table-wrap"><table class="vocab-table"><thead><tr><th>Nasal</th><th>English</th><th>Español</th><th>עברית</th></tr></thead><tbody>${nasalRows}</tbody></table></div>
    </section>
    <section class="seo-section">
      <h2>Tone Minimal Pairs</h2>
      <ul>
        ${MINIMAL_PAIRS.map(p => `<li><strong>${escapeHtml(p.a.word)}</strong> (${escapeHtml(p.a.meaning.en)}) vs. <strong>${escapeHtml(p.b.word)}</strong> (${escapeHtml(p.b.meaning.en)}) — ${escapeHtml(p.feature.en)}</li>`).join('')}
      </ul>
    </section>
    <section class="seo-section">
      <h2>4 Main Bribri Dialects</h2>
      <div class="table-wrap"><table class="vocab-table"><thead><tr><th>Dialect</th><th>Region</th><th>Notes</th></tr></thead><tbody>${dialectRows}</tbody></table></div>
    </section>`,
  terms: [],
  faqs: [
    { q: 'How many dialects does Bribri have?', a: 'Bribri has four main dialectal varieties: Amubri, Coroma, Katsi (in Talamanca), and Salitre (on the Pacific slope of Costa Rica).' },
    { q: 'Is Bribri a tonal language?', a: 'Yes. High tone (´) and low/falling tone (`) distinguish lexical meanings, such as Tök (to die) versus Tö́k (to stand up).' }
  ]
});

// --- 6. /culture/ ---
const mythEntries = byCategories(['Mythology & Culture'], 35);
const cultureSectionsHtml = culture.sections.map(s => `
  <article class="culture-card">
    <h3>${escapeHtml(s.icon)} ${escapeHtml(s.title.en)} / <span lang="es">${escapeHtml(s.title.es)}</span></h3>
    <p>${escapeHtml(s.summary.en)}</p>
    <p lang="es"><em>${escapeHtml(s.summary.es)}</em></p>
    <p lang="he" dir="rtl">${escapeHtml(s.summary.he)}</p>
  </article>`).join('\n');

const cultureHtml = renderPage({
  relPath: '/culture/',
  assetPrefix: '../',
  title: 'Bribri Culture, Mythology & Talamanca Heritage | Cultura Bribri',
  description: 'Discover Bribri cosmology (Sibö), spiritual healers (Awá), Uséköl, matrilineal clans (wak), sacred cacao (tsirù), and Talamanca heritage.',
  h1: 'Bribri Culture, History & Mythology',
  subtitleEs: 'Cosmología, historia y tradiciones del pueblo Bribri de Talamanca',
  introHtml: `
    <h2>The Bribri People of Talamanca, Costa Rica</h2>
    <p>Preserving the Bribri language is inseparable from understanding its cosmology, matrilineal clan structure, traditional medicine, and sustainable rainforest agroforestry.</p>`,
  bodyHtml: `
    <section class="seo-section">
      <h2>Core Pillars of Bribri Heritage</h2>
      <div class="culture-grid">${cultureSectionsHtml}</div>
    </section>
    <section class="seo-section">
      <h2>Mythology, Clans &amp; Sacred Vocabulary (${mythEntries.length})</h2>
      ${renderVocabTable(mythEntries)}
    </section>`,
  terms: mythEntries,
  faqs: [
    { q: 'Who is Sibö in Bribri mythology?', a: 'Sibö is the supreme creator deity in Bribri cosmology who shaped the world and humanity from sacred corn seeds (ditsö̀).' },
    { q: 'What is an Awá in Bribri culture?', a: 'An Awá is the traditional spiritual healer and guardian of medicinal plants, ritual songs (ku̱lè̱), and sacred healing stones (sĩõ\' / dikúswa).' }
  ]
});

const OUTPUTS = [
  { file: 'learn/greetings/index.html', html: greetingsHtml },
  { file: 'learn/numbers/index.html', html: numbersHtml },
  { file: 'learn/animals/index.html', html: animalsHtml },
  { file: 'learn/nature/index.html', html: natureHtml },
  { file: 'learn/pronunciation-tones/index.html', html: pronHtml },
  { file: 'culture/index.html', html: cultureHtml }
];

for (const out of OUTPUTS) {
  const fullPath = path.join(rootDir, out.file);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, out.html, 'utf8');
  console.log(`Generated ${out.file}`);
}
