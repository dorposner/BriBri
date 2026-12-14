import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  normalizeForSearch,
  createBribriFuse,
  searchDictionary,
  escapeHtml,
  formatSource,
  getCleanFirstLetter,
  getWordOfTheDay,
  findCulturalSectionForEntry
} from '../search-utils.js';
import {
  DIACRITIC_CHARS,
  ORAL_VOWELS,
  NASAL_VOWELS,
  CLASSIFIER_DATA,
  DIALECTS
} from '../learn-data.js';
import { SUPPORTED_LANGS, TRANSLATIONS, t } from '../i18n.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const Fuse = require('../vendor/fuse.min.js');

const dictionary = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'dictionary.json'), 'utf8')
);

test('dictionary.json has valid schema and unique IDs', () => {
  assert.ok(Array.isArray(dictionary));
  assert.ok(dictionary.length >= 3812);

  const seenIds = new Set();
  for (const entry of dictionary) {
    assert.ok(entry.id !== undefined && entry.id !== null, 'Entry missing id');
    assert.ok(!seenIds.has(entry.id), `Duplicate id: ${entry.id}`);
    seenIds.add(entry.id);
    assert.equal(typeof entry.bribri, 'string');
    assert.ok(entry.bribri.length > 0);
    assert.ok(Array.isArray(entry.english));
    assert.ok(Array.isArray(entry.spanish));
    assert.ok(Array.isArray(entry.hebrew));
  }
});

test('normalizeForSearch strips diacritics and glottal marks', () => {
  assert.equal(normalizeForSearch("Bua'"), 'bua');
  assert.equal(normalizeForSearch('Sibö'), 'sibo');
  assert.equal(normalizeForSearch('Tsìri'), 'tsiri');
  assert.equal(normalizeForSearch('  DIÁCRITIC  '), 'diacritic');
});

test('Fuse search finds Bribri entries without diacritics and across 4 languages', () => {
  const fuse = createBribriFuse(Fuse, dictionary);

  const siboResults = searchDictionary(fuse, 'sibo');
  assert.ok(siboResults.length > 0, 'Expected results for "sibo"');
  assert.ok(
    siboResults.some(r => normalizeForSearch(r.bribri).includes('sibo')),
    'Expected a Bribri entry matching sibo/Sibö'
  );

  const buaResults = searchDictionary(fuse, 'bua');
  assert.ok(buaResults.length > 0, 'Expected results for "bua"');

  const heResults = searchDictionary(fuse, 'שלום');
  assert.ok(heResults.length > 0, 'Expected results for Hebrew "שלום"');

  const esResults = searchDictionary(fuse, 'hola');
  assert.ok(esResults.length > 0, 'Expected results for Spanish "hola"');
});

test('escapeHtml escapes dangerous HTML characters', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script>'),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
  );
});

test('formatSource handles URLs and non-URL labels properly', () => {
  const krohn = formatSource('https://www.haakonkrohn.com/bribri/bri-esp.html');
  assert.equal(krohn.isUrl, true);
  assert.equal(krohn.label, 'Haakon Krohn Dictionary');

  const lengua = formatSource('https://www.lenguabribri.com/expresiones-frecuentes');
  assert.equal(lengua.isUrl, true);
  assert.equal(lengua.label, 'Lengua Bribri');

  const base = formatSource('Base Dictionary');
  assert.equal(base.isUrl, false);
  assert.equal(base.label, 'Base Dictionary');
});

test('getCleanFirstLetter normalizes accented initial letters', () => {
  assert.equal(getCleanFirstLetter('Árbol'), 'A');
  assert.equal(getCleanFirstLetter("'Bua"), 'B');
});

test('i18n translations have identical keys across en, es, he', () => {
  const baseKeys = Object.keys(TRANSLATIONS.en).sort();
  for (const lang of SUPPORTED_LANGS) {
    assert.deepEqual(
      Object.keys(TRANSLATIONS[lang]).sort(),
      baseKeys,
      `Missing or extra i18n keys in "${lang}"`
    );
  }
  assert.equal(t('he', 'wordNotFound', { query: 'test' }), 'המילה "test" לא נמצאה.');
});

test('sw.js caches all required local PWA assets', () => {
  const swContent = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
  const requiredAssets = [
    './index.html',
    './style.css',
    './app.js',
    './i18n.js',
    './learn-data.js',
    './search-utils.js',
    './dictionary.json',
    './culture.json',
    './manifest.json',
    './vendor/fuse.min.js',
    './icon.png'
  ];
  for (const asset of requiredAssets) {
    assert.ok(swContent.includes(asset), `sw.js missing asset: ${asset}`);
  }
});

test('getWordOfTheDay is deterministic per calendar date', () => {
  const d1 = new Date('2026-12-02T09:00:00');
  const d2 = new Date('2026-12-02T18:00:00');
  const w1 = getWordOfTheDay(dictionary, d1);
  const w2 = getWordOfTheDay(dictionary, d2);
  assert.ok(w1 && w1.bribri);
  assert.equal(w1.id, w2.id);
});

test('learn-data.js contains 7 oral vowels, 5 nasal vowels, 4 classifiers, and 4 dialects', () => {
  assert.equal(ORAL_VOWELS.length, 7);
  assert.equal(NASAL_VOWELS.length, 5);
  assert.equal(DIACRITIC_CHARS.length, 8);
  assert.equal(DIALECTS.length, 4);
  for (const cls of Object.values(CLASSIFIER_DATA)) {
    assert.equal(cls.forms.length, 5);
  }
});

test('dictionary.json has no Hebrew bribery mistranslations and has Mythology & Culture', () => {
  const briberyHits = dictionary.filter(e => (e.hebrew || []).some(h => h.includes('שוחד')));
  assert.equal(briberyHits.length, 0);
  const mythEntries = dictionary.filter(e => e.category === 'Mythology & Culture');
  assert.ok(mythEntries.length >= 200);
});

test('culture.json is valid and findCulturalSectionForEntry links terms accurately', () => {
  const culture = JSON.parse(fs.readFileSync(path.join(rootDir, 'culture.json'), 'utf8'));
  assert.equal(culture.sections.length, 4);
  assert.ok(Array.isArray(culture.proverbs) && culture.proverbs.length >= 2);

  const siboEntry = dictionary.find(e => e.bribri === 'chöbö̀');
  assert.equal(findCulturalSectionForEntry(siboEntry, culture.sections)?.id, 'sibo');

  const awaEntry = dictionary.find(e => e.bribri === 'Awá');
  assert.equal(findCulturalSectionForEntry(awaEntry, culture.sections)?.id, 'awa');

  const cacaoEntry = dictionary.find(e => e.bribri === 'Tsirú');
  assert.equal(findCulturalSectionForEntry(cacaoEntry, culture.sections)?.id, 'cacao');
});

test('app.js integrates Web3Forms notification with admin dashboard link', () => {
  const appCode = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
  assert.ok(appCode.includes('https://api.web3forms.com/submit'));
  assert.ok(appCode.includes('https://bribri.kesher.me/admin.html'));
});

test('static SEO /learn/* and /culture/ pages exist with canonical, JSON-LD, and tables', () => {
  const routes = [
    'learn/greetings/index.html',
    'learn/numbers/index.html',
    'learn/animals/index.html',
    'learn/nature/index.html',
    'learn/pronunciation-tones/index.html',
    'culture/index.html'
  ];
  const sitemap = fs.readFileSync(path.join(rootDir, 'sitemap.xml'), 'utf8');

  for (const rel of routes) {
    const html = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.ok(html.includes('<link rel="canonical" href="https://bribri.kesher.me/'), `Missing canonical in ${rel}`);
    assert.ok(html.includes('application/ld+json'), `Missing JSON-LD in ${rel}`);
    assert.ok(html.includes('<table class="vocab-table">'), `Missing static vocab table in ${rel}`);
    assert.ok(html.includes('https://bribri.kesher.me/'), `Missing CTA link in ${rel}`);
    const urlPath = rel.replace(/index\.html$/, '');
    assert.ok(sitemap.includes(`https://bribri.kesher.me/${urlPath}`), `Missing ${urlPath} in sitemap.xml`);
  }
});

test('custom 404.html exists with root-relative assets and noindex', () => {
  const html = fs.readFileSync(path.join(rootDir, '404.html'), 'utf8');
  assert.ok(html.includes('href="/style.css"'));
  assert.ok(html.includes('src="/icon.png"'));
  assert.ok(html.includes('noindex, follow'));
  assert.ok(html.includes('href="/"'));
});
