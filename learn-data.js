/**
 * Verified linguistic data for Bribri Sound & Tone Lab, Numeral Classifiers,
 * Ergative-Absolutive grammar, and the 4 main dialects.
 */

export const DIACRITIC_CHARS = ['ë', 'ö', 'ã', 'ẽ', 'ĩ', 'õ', 'ũ', "'"];

export const ORAL_VOWELS = [
  { char: 'a', ipa: '[a]', note: { en: 'Open central, like "father"', es: 'Abierta central, como en "casa"', he: 'פתוחה מרכזית, כמו פתח/קמץ' } },
  { char: 'e', ipa: '[e]', note: { en: 'Close-mid front (tense), like Spanish "e"', es: 'Semicerrada anterior, como la "e" española', he: 'קדמית סגורה-למחצה (צירה מתוח)' } },
  { char: 'ë', ipa: '[ɛ ~ ɪ]', note: { en: 'Open-mid / lax "e", softer & lower than e', es: 'Semiabierta / laxa, más abierta que "e"', he: 'רפויה ונמוכה מ-e (סגול פתוח/רפוי)' } },
  { char: 'i', ipa: '[i]', note: { en: 'Close front, like "machine"', es: 'Cerrada anterior, como en "sí"', he: 'חיריק מלא וגבוה' } },
  { char: 'o', ipa: '[o]', note: { en: 'Close-mid back rounded (tense), like Spanish "o"', es: 'Semicerrada posterior, como la "o" española', he: 'חולם מתוח ומעוגל' } },
  { char: 'ö', ipa: '[ɔ ~ ʊ]', note: { en: 'Open-mid / lax "o", softer & lower than o', es: 'Semiabierta / laxa, más abierta que "o"', he: 'רפויה ונמוכה מ-o (קמץ קטן/חולם פתוח)' } },
  { char: 'u', ipa: '[u]', note: { en: 'Close back rounded, like "flute"', es: 'Cerrada posterior, como en "tú"', he: 'שורוק/קובוץ מלא' } }
];

export const NASAL_VOWELS = [
  { char: 'ã', alt: 'a̱', note: { en: 'Nasalized "a" (air through nose)', es: '"a" nasalizada (aire por la nariz)', he: 'תנועת a מאונפפת (אוויר דרך האף)' } },
  { char: 'ẽ', alt: 'e̱', note: { en: 'Nasalized "e"', es: '"e" nasalizada', he: 'תנועת e מאונפפת' } },
  { char: 'ĩ', alt: 'i̱', note: { en: 'Nasalized "i"', es: '"i" nasalizada', he: 'תנועת i מאונפפת' } },
  { char: 'õ', alt: 'o̱', note: { en: 'Nasalized "o"', es: '"o" nasalizada', he: 'תנועת o מאונפפת' } },
  { char: 'ũ', alt: 'u̱', note: { en: 'Nasalized "u"', es: '"u" nasalizada', he: 'תנועת u מאונפפת' } }
];

export const MINIMAL_PAIRS = [
  {
    a: { word: 'Tök', meaning: { en: 'to die', es: 'morir', he: 'למות' } },
    b: { word: 'Tö́k', meaning: { en: 'to stand up', es: 'ponerse de pie', he: 'לקום / לעמוד' } },
    feature: { en: 'High tone (´) vs. Low/neutral tone', es: 'Tono alto (´) vs. tono bajo/neutro', he: 'טון גבוה (´) מול טון נמוך/ניטרלי' }
  },
  {
    a: { word: 'Ù', meaning: { en: 'house', es: 'casa', he: 'בית' } },
    b: { word: 'U', meaning: { en: 'pot / vessel (in compounds)', es: 'olla / vasija', he: 'סיר / כלי' } },
    feature: { en: 'Falling tone (`) changes lexical meaning', es: 'El tono descendente (`) cambia el significado', he: 'טון יורד (`) משנה את משמעות המילה' }
  }
];

export const CLASSIFIER_DATA = {
  round: {
    label: { en: 'Round / General', es: 'Redondo / General', he: 'עגול / כללי' },
    exampleNoun: { bribri: 'kó', en: 'seed / cacao', es: 'semilla / cacao', he: 'זרע / קקאו' },
    forms: ['éköl', 'bötöl', 'mąñát', 'tkël', 'skél']
  },
  flat: {
    label: { en: 'Flat / Sheet-like', es: 'Plano / Delgado', he: 'שטוח / דק' },
    exampleNoun: { bribri: 'ká', en: 'leaf', es: 'hoja', he: 'עלה' },
    forms: ['èt', 'böt', 'mąñát', 'tkë̀t', 'skèt']
  },
  elongated: {
    label: { en: 'Elongated / Long', es: 'Alargado / Largo', he: 'מוארך / גלילי' },
    exampleNoun: { bribri: 'kál', en: 'tree / stick', es: 'árbol / palo', he: 'עץ / מקל' },
    forms: ['ètöm', 'bötöm', 'mąñátöm', 'tkëtöm', 'skëtöm']
  },
  human: {
    label: { en: 'Human / Animate', es: 'Humano / Animado', he: 'אנושי / חי' },
    exampleNoun: { bribri: 'wë́m', en: 'man / person', es: 'hombre / persona', he: 'איש / אדם' },
    forms: ['éköl', 'böl', 'mañal', 'tkël', 'skél']
  }
};

export const DIALECTS = [
  { name: 'Amubri', region: { en: 'Central Talamanca Valley', es: 'Valle Central de Talamanca', he: 'עמק טלמנקה המרכזי' }, note: { en: 'Widely documented standard in dictionaries', es: 'Variedad ampliamente documentada en diccionarios', he: 'הדיאלקט המתועד ביותר במילונים' } },
  { name: 'Coroma', region: { en: 'Lower Talamanca / Coén River', es: 'Baja Talamanca / Río Coén', he: 'טלמנקה התחתונה / נהר קואן' }, note: { en: 'Distinct tone contours and vowel realizations', es: 'Contornos tonales y realizaciones vocálicas propias', he: 'הבדלים בקווי הטון ובהגיית תנועות' } },
  { name: 'Katsi', region: { en: 'Eastern Talamanca (Katsi)', es: 'Talamanca Oriental (Katsi)', he: 'מזרח טלמנקה (Katsi)' }, note: { en: 'Preserves conservative Chibchan lexical items', es: 'Conserva léxico chibcha tradicional', he: 'משמר אוצר מילים שמרני ממשפחת צ׳יבצ׳ה' } },
  { name: 'Salitre', region: { en: 'Pacific Slope (Buenos Aires, Puntarenas)', es: 'Vertiente del Pacífico (Buenos Aires)', he: 'המדרון הפסיפי (סליטרה, פונטרנס)' }, note: { en: 'Western community with distinct phonetic shifts', es: 'Comunidad occidental con rasgos fonéticos propios', he: 'קהילה מערבית עם התפתחויות פונטיות ייחודיות' } }
];
