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
  getCleanFirstLetter
} from '../search-utils.js';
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
    './search-utils.js',
    './dictionary.json',
    './manifest.json',
    './vendor/fuse.min.js',
    './icon.png'
  ];
  for (const asset of requiredAssets) {
    assert.ok(swContent.includes(asset), `sw.js missing asset: ${asset}`);
  }
});
