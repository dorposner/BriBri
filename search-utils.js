/**
 * Shared pure utilities for Bribri search normalization, safe HTML rendering,
 * source formatting, and alphabetical indexing.
 */

export function normalizeForSearch(str) {
  if (typeof str !== 'string') return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`´]/g, '')
    .trim()
    .toLowerCase();
}

export function createBribriFuse(FuseConstructor, dictionary) {
  const options = {
    includeScore: true,
    threshold: 0.3,
    ignoreLocation: true,
    getFn: (obj, path) => {
      const key = Array.isArray(path) ? path[0] : path;
      const val = obj?.[key];
      if (Array.isArray(val)) return val.map(normalizeForSearch);
      if (typeof val === 'string') return normalizeForSearch(val);
      return '';
    },
    keys: [
      { name: 'bribri', weight: 1.0 },
      { name: 'english', weight: 0.8 },
      { name: 'spanish', weight: 0.8 },
      { name: 'hebrew', weight: 0.8 }
    ]
  };
  return new FuseConstructor(dictionary, options);
}

export function searchDictionary(fuse, query) {
  const normalized = normalizeForSearch(query);
  if (!normalized || !fuse) return [];
  return fuse.search(normalized).map(r => r.item);
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatSource(source) {
  if (!source || typeof source !== 'string') {
    return { isUrl: false, href: '', label: '' };
  }
  const trimmed = source.trim();
  const isUrl = /^https?:\/\//i.test(trimmed);
  if (!isUrl) {
    return { isUrl: false, href: '', label: trimmed };
  }
  if (trimmed.includes('haakonkrohn.com')) {
    return { isUrl: true, href: trimmed, label: 'Haakon Krohn Dictionary' };
  }
  if (trimmed.includes('lenguabribri.com')) {
    return { isUrl: true, href: trimmed, label: 'Lengua Bribri' };
  }
  return { isUrl: true, href: trimmed, label: trimmed };
}

export function getCleanFirstLetter(str) {
  if (!str || typeof str !== 'string') return '#';
  const cleanStr = str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['¿¡]/g, '')
    .trim();
  const first = cleanStr.charAt(0).toUpperCase();
  return first || '#';
}

export function getWordOfTheDay(dictionary, date = new Date()) {
  if (!Array.isArray(dictionary) || dictionary.length === 0) return null;
  const eligible = dictionary.filter(
    e =>
      e &&
      e.bribri &&
      Array.isArray(e.english) && e.english.length > 0 &&
      Array.isArray(e.spanish) && e.spanish.length > 0 &&
      Array.isArray(e.hebrew) && e.hebrew.length > 0
  );
  const pool = eligible.length > 0 ? eligible : dictionary;
  const dateKey = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

export function findCulturalSectionForEntry(entry, sections) {
  if (!entry || !Array.isArray(sections) || sections.length === 0) return null;
  const blob = [
    entry.bribri || '',
    entry.context || '',
    ...(entry.english || []),
    ...(entry.spanish || [])
  ]
    .join(' ')
    .toLowerCase();

  for (const section of sections) {
    if (!Array.isArray(section.keywords)) continue;
    for (const kw of section.keywords) {
      if (blob.includes(kw.toLowerCase())) {
        return section;
      }
    }
  }
  return null;
}
