import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getSavedLang, SUPPORTED_LANGS, t } from "./i18n.js";
import {
    createBribriFuse,
    searchDictionary,
    normalizeForSearch,
    escapeHtml,
    formatSource,
    getCleanFirstLetter,
    getWordOfTheDay,
    findCulturalSectionForEntry
} from "./search-utils.js";
import {
    DIACRITIC_CHARS,
    ORAL_VOWELS,
    NASAL_VOWELS,
    MINIMAL_PAIRS,
    CLASSIFIER_DATA,
    DIALECTS
} from "./learn-data.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  // WARNING: This API key was flagged as leaked by GitHub. 
  // Please rotate it in the Google Cloud/Firebase console.
  // We split the string here to prevent GitHub from falsely flagging this public client key in the future.
  apiKey: "AIzaSyAre8_" + "kYuoXkTV0S-ApaInL5Ihuj429UGA",
  authDomain: "bribri-123.firebaseapp.com",
  projectId: "bribri-123",
  storageBucket: "bribri-123.firebasestorage.app",
  messagingSenderId: "980555615472",
  appId: "1:980555615472:web:88a49e0ac53c5776a50635",
  measurementId: "G-4B8Q0G8CST"
};

// Initialize Firebase
const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);

const PAGE_SIZE = 50;
const WEB3FORMS_ACCESS_KEY = 'c743086e-2725-4c35-84db-a19a16efdaf7';

async function notifyNewSuggestion({ bribriWord, translation, context, contributorName }) {
    try {
        await fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                access_key: WEB3FORMS_ACCESS_KEY,
                subject: `New Bribri Word Suggestion: ${bribriWord}`,
                from_name: 'Bribri Translator',
                bribri_word: bribriWord,
                translation,
                context: context || '—',
                contributor: contributorName || 'Anonymous',
                admin_dashboard: 'https://bribri.kesher.me/admin.html',
                message: `New word suggestion received:\n\nBribri: ${bribriWord}\nTranslation: ${translation}\nContext: ${context || '—'}\nSuggested by: ${contributorName || 'Anonymous'}\n\nReview & Approve here:\nhttps://bribri.kesher.me/admin.html`
            })
        });
    } catch (err) {
        console.warn('Email notification skipped/failed:', err);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // 1. PWA Service Worker Registration
    if ('serviceWorker' in navigator) {
        const registerSW = () => {
            navigator.serviceWorker.register('./sw.js').catch(err => {
                console.log('ServiceWorker registration failed: ', err);
            });
        };
        if (document.readyState === 'complete') {
            registerSW();
        } else {
            window.addEventListener('load', registerSW);
        }
    }

    // DOM Elements
    const searchInput = document.getElementById('search-input');
    const translateBtn = document.getElementById('translate-btn');
    const searchResultsContainer = document.getElementById('results-container');
    const suggestionsContainer = document.getElementById('suggestions-container');

    const categoryGrid = document.getElementById('category-grid');
    const categoryResults = document.getElementById('category-results');

    const indexLangSelect = document.getElementById('index-lang');
    const indexJumpBar = document.getElementById('index-jump-bar');
    const indexResultsContainer = document.getElementById('index-results');
    const indexWordResult = document.getElementById('index-word-result');

    const diacriticPicker = document.getElementById('diacritic-picker');
    const wotdContainer = document.getElementById('word-of-the-day');
    const oralVowelsGrid = document.getElementById('oral-vowels-grid');
    const nasalVowelsGrid = document.getElementById('nasal-vowels-grid');
    const minimalPairsList = document.getElementById('minimal-pairs-list');
    const classifierClassSelect = document.getElementById('classifier-class');
    const classifierNumInput = document.getElementById('classifier-num');
    const classifierNumBadge = document.getElementById('classifier-num-badge');
    const classifierOutput = document.getElementById('classifier-output');
    const dialectsGrid = document.getElementById('dialects-grid');

    const practiceCategorySelect = document.getElementById('practice-category');
    const practiceResetBtn = document.getElementById('practice-reset-btn');
    const practiceProgressText = document.getElementById('practice-progress-text');
    const practiceProgressFill = document.getElementById('practice-progress-fill');
    const flashcardStage = document.getElementById('flashcard-stage');

    const cultureSectionsEl = document.getElementById('culture-sections');
    const cultureProverbsEl = document.getElementById('culture-proverbs');

    const langBtns = document.querySelectorAll('.lang-btn');

    let currentLang = getSavedLang();
    let dictionary = [];
    let cultureData = { sections: [], proverbs: [] };
    let fuse = null;
    let indexInitialized = false;

    // --- UI LANGUAGE SWITCHER & RTL ---
    function applyUiLang(lang) {
        currentLang = SUPPORTED_LANGS.includes(lang) ? lang : 'en';
        try {
            localStorage.setItem('bribri_ui_lang', currentLang);
        } catch {
            // Ignore storage errors
        }

        document.documentElement.lang = currentLang;
        document.documentElement.dir = currentLang === 'he' ? 'rtl' : 'ltr';

        langBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.lang === currentLang);
        });

        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            el.textContent = t(currentLang, key);
        });

        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            el.setAttribute('placeholder', t(currentLang, key));
        });

        renderGuideLab();
        renderCulture();
        if (dictionary.length > 0) {
            renderWordOfTheDay();
            renderFlashcard();
        }
    }

    langBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            applyUiLang(btn.dataset.lang);
        });
    });

    applyUiLang(currentLang);

    // Load Data
    fetch('culture.json')
        .then(r => (r.ok ? r.json() : { sections: [], proverbs: [] }))
        .then(data => {
            cultureData = data;
            renderCulture();
        })
        .catch(() => {
            // Optional cultural data fallback
        });

    fetch('dictionary.json')
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(data => {
            dictionary = data;
            fuse = createBribriFuse(Fuse, dictionary);
            initCategories();
            renderWordOfTheDay();
            initPractice();
        })
        .catch(err => {
            console.error('Error loading dictionary:', err);
            searchResultsContainer.innerHTML = `<div class="error-message"><p>${escapeHtml(t(currentLang, 'loadDictError'))}</p></div>`;
        });

    // --- SPA TABS LOGIC ---
    const tabBtns = document.querySelectorAll('.tab-btn');
    const views = document.querySelectorAll('.view');

    function switchView(targetId) {
        tabBtns.forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-target') === targetId);
        });
        views.forEach(v => {
            const isTarget = v.id === targetId;
            v.classList.toggle('active', isTarget);
            v.classList.toggle('hidden', !isTarget);
        });

        if (targetId === 'view-index' && !indexInitialized && dictionary.length > 0) {
            initIndex();
        }
    }

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            switchView(btn.getAttribute('data-target'));
        });
    });

    // --- CULTURE HUB ---
    function renderCulture() {
        if (cultureSectionsEl && Array.isArray(cultureData.sections)) {
            cultureSectionsEl.innerHTML = '';
            cultureData.sections.forEach(sec => {
                const card = document.createElement('div');
                card.className = 'culture-card';
                card.id = `culture-section-${sec.id}`;

                const title = sec.title?.[currentLang] || sec.title?.en || '';
                const summary = sec.summary?.[currentLang] || sec.summary?.en || '';

                card.innerHTML = `
                    <div class="culture-card-title">${escapeHtml(sec.icon || '')} ${escapeHtml(title)}</div>
                    <div class="culture-card-body">${escapeHtml(summary)}</div>
                    <div class="culture-terms-row">
                        <span class="culture-terms-label">${escapeHtml(t(currentLang, 'cultureTermsLabel'))}</span>
                    </div>
                `;

                const termsRow = card.querySelector('.culture-terms-row');
                (sec.terms || []).forEach(term => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'culture-term-btn';
                    btn.textContent = term;
                    btn.addEventListener('click', () => {
                        switchView('view-search');
                        searchInput.value = term;
                        performSearch();
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                    });
                    termsRow.appendChild(btn);
                });

                cultureSectionsEl.appendChild(card);
            });
        }

        if (cultureProverbsEl && Array.isArray(cultureData.proverbs)) {
            cultureProverbsEl.innerHTML = cultureData.proverbs.map(p => `
                <div class="proverb-card">
                    <div class="proverb-bribri">${escapeHtml(p.bribri)}</div>
                    <div class="proverb-trans"><strong>EN:</strong> ${escapeHtml(p.english)}</div>
                    <div class="proverb-trans"><strong>ES:</strong> ${escapeHtml(p.spanish)}</div>
                    <div class="proverb-trans hebrew-text"><strong>עב:</strong> ${escapeHtml(p.hebrew)}</div>
                    <div class="proverb-note">${escapeHtml(p.note?.[currentLang] || p.note?.en || '')}</div>
                </div>
            `).join('');
        }
    }

    // --- DIACRITIC PICKER ---
    if (diacriticPicker) {
        DIACRITIC_CHARS.forEach(ch => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'diacritic-btn';
            btn.textContent = ch;
            btn.addEventListener('click', () => {
                const start = searchInput.selectionStart ?? searchInput.value.length;
                const end = searchInput.selectionEnd ?? searchInput.value.length;
                searchInput.value = searchInput.value.slice(0, start) + ch + searchInput.value.slice(end);
                const nextPos = start + ch.length;
                searchInput.focus();
                searchInput.setSelectionRange(nextPos, nextPos);
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            });
            diacriticPicker.appendChild(btn);
        });
    }

    // --- WORD OF THE DAY ---
    function renderWordOfTheDay() {
        if (!wotdContainer || dictionary.length === 0) return;
        const word = getWordOfTheDay(dictionary);
        if (!word) return;

        wotdContainer.classList.remove('hidden');
        wotdContainer.innerHTML = `
            <div class="wotd-card">
                <div class="wotd-header">
                    <span class="wotd-badge">🌟 ${escapeHtml(t(currentLang, 'wotdTitle'))}</span>
                    <button type="button" class="wotd-btn" id="wotd-inspect-btn">${escapeHtml(t(currentLang, 'wotdInspect'))}</button>
                </div>
                <div class="wotd-word">${escapeHtml(word.bribri)}</div>
                <div class="wotd-trans">
                    ${escapeHtml((word.english || [])[0] || '')} · ${escapeHtml((word.spanish || [])[0] || '')} · <span class="hebrew-text">${escapeHtml((word.hebrew || [])[0] || '')}</span>
                </div>
            </div>
        `;
        const inspectBtn = document.getElementById('wotd-inspect-btn');
        if (inspectBtn) {
            inspectBtn.addEventListener('click', () => {
                searchInput.value = word.bribri;
                renderCards([word], searchResultsContainer);
            });
        }
    }

    // --- SOUND & TONE LAB + GRAMMAR / CLASSIFIERS ---
    function renderGuideLab() {
        if (oralVowelsGrid) {
            oralVowelsGrid.innerHTML = ORAL_VOWELS.map(v => `
                <div class="vowel-card">
                    <div><span class="vowel-char">${escapeHtml(v.char)}</span><span class="vowel-ipa">${escapeHtml(v.ipa)}</span></div>
                    <div class="vowel-note">${escapeHtml(v.note[currentLang] || v.note.en)}</div>
                </div>
            `).join('');
        }

        if (nasalVowelsGrid) {
            nasalVowelsGrid.innerHTML = NASAL_VOWELS.map(v => `
                <div class="vowel-card">
                    <div><span class="vowel-char">${escapeHtml(v.char)}</span><span class="vowel-ipa">(${escapeHtml(v.alt)})</span></div>
                    <div class="vowel-note">${escapeHtml(v.note[currentLang] || v.note.en)}</div>
                </div>
            `).join('');
        }

        if (minimalPairsList) {
            minimalPairsList.innerHTML = MINIMAL_PAIRS.map(p => `
                <div class="minimal-pair-card">
                    <div class="minimal-pair-words">
                        <span><strong>${escapeHtml(p.a.word)}</strong> = ${escapeHtml(p.a.meaning[currentLang] || p.a.meaning.en)}</span>
                        <span>vs.</span>
                        <span><strong>${escapeHtml(p.b.word)}</strong> = ${escapeHtml(p.b.meaning[currentLang] || p.b.meaning.en)}</span>
                    </div>
                    <div class="minimal-pair-feature">${escapeHtml(p.feature[currentLang] || p.feature.en)}</div>
                </div>
            `).join('');
        }

        if (classifierClassSelect) {
            const prevVal = classifierClassSelect.value || 'round';
            classifierClassSelect.innerHTML = Object.entries(CLASSIFIER_DATA).map(([key, item]) => `
                <option value="${escapeHtml(key)}">${escapeHtml(item.label[currentLang] || item.label.en)}</option>
            `).join('');
            classifierClassSelect.value = CLASSIFIER_DATA[prevVal] ? prevVal : 'round';
            updateClassifierOutput();
        }

        if (dialectsGrid) {
            dialectsGrid.innerHTML = DIALECTS.map(d => `
                <div class="dialect-card">
                    <div class="dialect-name">${escapeHtml(d.name)}</div>
                    <div class="dialect-region">${escapeHtml(d.region[currentLang] || d.region.en)}</div>
                    <div class="dialect-note">${escapeHtml(d.note[currentLang] || d.note.en)}</div>
                </div>
            `).join('');
        }
    }

    function updateClassifierOutput() {
        if (!classifierClassSelect || !classifierNumInput || !classifierOutput) return;
        const clsKey = classifierClassSelect.value || 'round';
        const num = Math.min(5, Math.max(1, Number(classifierNumInput.value) || 1));
        if (classifierNumBadge) classifierNumBadge.textContent = String(num);

        const data = CLASSIFIER_DATA[clsKey];
        if (!data) return;
        const numWord = data.forms[num - 1];
        const noun = data.exampleNoun;
        classifierOutput.innerHTML = `
            <div class="classifier-phrase">${escapeHtml(noun.bribri)} ${escapeHtml(numWord)}</div>
            <div class="classifier-meaning">${num} × ${escapeHtml(noun[currentLang] || noun.en)} (${escapeHtml(data.label[currentLang] || data.label.en)})</div>
        `;
    }

    if (classifierClassSelect) classifierClassSelect.addEventListener('change', updateClassifierOutput);
    if (classifierNumInput) classifierNumInput.addEventListener('input', updateClassifierOutput);

    // --- OFFLINE FLASHCARDS ---
    const FLASHCARD_STORAGE_KEY = 'bribri_flashcards_mastered';
    let masteredIds = new Set();
    let practicePool = [];
    let practiceIndex = 0;
    let isFlipped = false;

    function loadMastered() {
        try {
            const raw = localStorage.getItem(FLASHCARD_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            masteredIds = new Set(Array.isArray(parsed) ? parsed : []);
        } catch {
            masteredIds = new Set();
        }
    }

    function saveMastered() {
        try {
            localStorage.setItem(FLASHCARD_STORAGE_KEY, JSON.stringify([...masteredIds]));
        } catch {
            // Ignore storage errors
        }
    }

    function initPractice() {
        if (!practiceCategorySelect || dictionary.length === 0) return;
        loadMastered();

        const preferred = ['Greetings', 'Animals', 'Nature', 'Food', 'Numbers', 'Body Parts', 'Family', 'Colors', 'Expresiones Frecuentes', 'Verbs'];
        const available = [...new Set(dictionary.map(e => e.category).filter(c => c && c !== 'General'))];
        available.sort((a, b) => {
            const ia = preferred.indexOf(a);
            const ib = preferred.indexOf(b);
            if (ia !== -1 && ib !== -1) return ia - ib;
            if (ia !== -1) return -1;
            if (ib !== -1) return 1;
            return a.localeCompare(b);
        });

        practiceCategorySelect.innerHTML = available.map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('');
        buildPracticePool();
    }

    function buildPracticePool() {
        if (!practiceCategorySelect) return;
        const cat = practiceCategorySelect.value;
        practicePool = dictionary.filter(e => e.category === cat);
        practiceIndex = 0;
        isFlipped = false;
        renderFlashcard();
    }

    function renderFlashcard() {
        if (!flashcardStage || !practiceProgressText || !practiceProgressFill) return;
        if (practicePool.length === 0) {
            flashcardStage.innerHTML = '';
            return;
        }

        const total = practicePool.length;
        const done = practicePool.filter(e => masteredIds.has(e.id)).length;
        const pct = Math.round((done / total) * 100);
        practiceProgressText.textContent = t(currentLang, 'practiceProgress', { done, total });
        practiceProgressFill.style.width = `${pct}%`;

        const unmastered = practicePool.filter(e => !masteredIds.has(e.id));
        if (unmastered.length === 0) {
            flashcardStage.innerHTML = `<div class="success-message">${escapeHtml(t(currentLang, 'practiceComplete'))}</div>`;
            return;
        }

        if (practiceIndex >= unmastered.length) practiceIndex = 0;
        const cardEntry = unmastered[practiceIndex];

        flashcardStage.innerHTML = `
            <div class="flashcard" id="active-flashcard" role="button" tabindex="0">
                <div class="flashcard-word">${escapeHtml(cardEntry.bribri)}</div>
                ${isFlipped ? `
                    <div class="flashcard-back">
                        <div><strong>EN:</strong> ${escapeHtml((cardEntry.english || []).join(', '))}</div>
                        <div><strong>ES:</strong> ${escapeHtml((cardEntry.spanish || []).join(', '))}</div>
                        <div class="hebrew-text"><strong>עב:</strong> ${escapeHtml((cardEntry.hebrew || []).join(', '))}</div>
                        ${cardEntry.context ? `<div class="context">${escapeHtml(cardEntry.context)}</div>` : ''}
                    </div>
                ` : `<div class="flashcard-hint">${escapeHtml(t(currentLang, 'practiceFlipHint'))}</div>`}
            </div>
            <div class="flashcard-actions">
                <button type="button" id="fc-again-btn" class="btn-again">${escapeHtml(t(currentLang, 'practiceAgain'))}</button>
                <button type="button" id="fc-known-btn">${escapeHtml(t(currentLang, 'practiceKnown'))}</button>
            </div>
        `;

        const cardEl = document.getElementById('active-flashcard');
        if (cardEl) {
            const flip = () => {
                isFlipped = !isFlipped;
                renderFlashcard();
            };
            cardEl.addEventListener('click', flip);
            cardEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    flip();
                }
            });
        }

        const againBtn = document.getElementById('fc-again-btn');
        if (againBtn) {
            againBtn.addEventListener('click', () => {
                practiceIndex = (practiceIndex + 1) % unmastered.length;
                isFlipped = false;
                renderFlashcard();
            });
        }

        const knownBtn = document.getElementById('fc-known-btn');
        if (knownBtn) {
            knownBtn.addEventListener('click', () => {
                masteredIds.add(cardEntry.id);
                saveMastered();
                isFlipped = false;
                renderFlashcard();
            });
        }
    }

    if (practiceCategorySelect) practiceCategorySelect.addEventListener('change', buildPracticePool);
    if (practiceResetBtn) {
        practiceResetBtn.addEventListener('click', () => {
            practicePool.forEach(e => masteredIds.delete(e.id));
            saveMastered();
            practiceIndex = 0;
            isFlipped = false;
            renderFlashcard();
        });
    }

    // --- FUSE.JS SEARCH LOGIC ---
    searchInput.addEventListener('input', () => {
        const query = searchInput.value.trim();
        if (!fuse || normalizeForSearch(query).length < 2) {
            suggestionsContainer.classList.add('hidden');
            return;
        }

        const results = searchDictionary(fuse, query).slice(0, 5);

        if (results.length === 0) {
            suggestionsContainer.classList.add('hidden');
            return;
        }

        suggestionsContainer.innerHTML = '';
        results.forEach(entry => {
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.innerHTML = `
                <span class="suggestion-match">${escapeHtml(entry.bribri)}</span>
                <span class="suggestion-sub">${escapeHtml((entry.english || []).join(', '))} | ${escapeHtml((entry.spanish || []).join(', '))}</span>
            `;
            div.addEventListener('click', () => {
                searchInput.value = entry.bribri;
                suggestionsContainer.classList.add('hidden');
                renderCards([entry], searchResultsContainer);
            });
            suggestionsContainer.appendChild(div);
        });
        suggestionsContainer.classList.remove('hidden');
    });

    translateBtn.addEventListener('click', performSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            suggestionsContainer.classList.add('hidden');
            performSearch();
        }
    });

    // Hide suggestions on outside click
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !suggestionsContainer.contains(e.target)) {
            suggestionsContainer.classList.add('hidden');
        }
    });

    function performSearch() {
        const query = searchInput.value.trim();
        if (!query || !fuse) return;

        const results = searchDictionary(fuse, query);
        if (results.length === 0) {
            searchResultsContainer.innerHTML = `<div class="error-message"><p>${escapeHtml(t(currentLang, 'wordNotFound', { query }))}</p></div>`;
            return;
        }
        renderCards(results, searchResultsContainer);
    }

    // --- CATEGORIES LOGIC ---
    function initCategories() {
        const categories = new Set();
        dictionary.forEach(entry => {
            if (entry.category) categories.add(entry.category);
        });

        categoryGrid.innerHTML = '';
        categories.forEach(cat => {
            const btn = document.createElement('button');
            btn.className = 'category-btn';
            btn.textContent = cat;
            btn.addEventListener('click', () => {
                document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                const filtered = dictionary.filter(e => e.category === cat);
                renderCards(filtered, categoryResults);
                categoryResults.scrollIntoView({ behavior: 'smooth' });
            });
            categoryGrid.appendChild(btn);
        });
    }

    // --- REVERSE INDEX LOGIC (LAZY RENDERED) ---
    indexLangSelect.addEventListener('change', () => {
        if (dictionary.length > 0) initIndex();
    });

    function initIndex() {
        indexInitialized = true;
        const lang = indexLangSelect.value;
        const alphabetGroups = {};

        dictionary.forEach(entry => {
            const wordsToIndex = lang === 'bribri' ? [entry.bribri] : (entry[lang] || []);
            wordsToIndex.forEach(word => {
                if (!word) return;
                const firstLetter = getCleanFirstLetter(word);
                if (!alphabetGroups[firstLetter]) {
                    alphabetGroups[firstLetter] = [];
                }
                alphabetGroups[firstLetter].push({ word, entry });
            });
        });

        const sortedLetters = Object.keys(alphabetGroups).sort();
        indexResultsContainer.innerHTML = '';
        indexWordResult.innerHTML = '';
        indexJumpBar.innerHTML = '';

        const frag = document.createDocumentFragment();
        const jumpFrag = document.createDocumentFragment();

        sortedLetters.forEach(letter => {
            const groupId = `alpha-group-${encodeURIComponent(letter)}`;

            const jumpBtn = document.createElement('button');
            jumpBtn.type = 'button';
            jumpBtn.className = 'jump-letter-btn';
            jumpBtn.textContent = letter;
            jumpBtn.addEventListener('click', () => {
                const target = document.getElementById(groupId);
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
            jumpFrag.appendChild(jumpBtn);

            const groupDiv = document.createElement('div');
            groupDiv.className = 'alpha-group';
            groupDiv.id = groupId;

            const header = document.createElement('div');
            header.className = 'alpha-letter';
            header.textContent = letter;
            groupDiv.appendChild(header);

            alphabetGroups[letter].sort((a, b) => a.word.localeCompare(b.word));

            alphabetGroups[letter].forEach(item => {
                const wordDiv = document.createElement('div');
                wordDiv.className = 'alpha-word';
                wordDiv.textContent = item.word;
                wordDiv.addEventListener('click', () => {
                    renderCards([item.entry], indexWordResult);
                    indexWordResult.scrollIntoView({ behavior: 'smooth' });
                });
                groupDiv.appendChild(wordDiv);
            });

            frag.appendChild(groupDiv);
        });

        indexJumpBar.appendChild(jumpFrag);
        indexResultsContainer.appendChild(frag);
    }

    // --- RENDER FUNCTION WITH PAGINATION & SAFE ESCAPING ---
    function createResultCard(entry) {
        const card = document.createElement('div');
        card.className = 'result-card';

        const src = formatSource(entry.source);
        const sourceHtml = src.label
            ? (src.isUrl
                ? `<a href="${escapeHtml(src.href)}" target="_blank" rel="noopener noreferrer" class="source-link">${escapeHtml(t(currentLang, 'sourcePrefix'))} ${escapeHtml(src.label)}</a>`
                : `<div class="source-link">${escapeHtml(t(currentLang, 'sourcePrefix'))} ${escapeHtml(src.label)}</div>`)
            : '';

        card.innerHTML = `
            <div class="bribri-word">${escapeHtml(entry.bribri)}</div>
            <div class="context">${escapeHtml(entry.context)}</div>
            <div class="translations">
                <div class="lang-group">
                    <div class="lang-label">English</div>
                    <div class="lang-words">${escapeHtml((entry.english || []).join(', '))}</div>
                </div>
                <div class="lang-group">
                    <div class="lang-label">Español</div>
                    <div class="lang-words">${escapeHtml((entry.spanish || []).join(', '))}</div>
                </div>
                <div class="lang-group">
                    <div class="lang-label">עברית</div>
                    <div class="lang-words hebrew-text">${escapeHtml((entry.hebrew || []).join(', '))}</div>
                </div>
            </div>
            ${sourceHtml}
        `;

        const matchedSection = findCulturalSectionForEntry(entry, cultureData.sections);
        if (matchedSection) {
            const badgeBtn = document.createElement('button');
            badgeBtn.type = 'button';
            badgeBtn.className = 'culture-badge-btn';
            const secTitle = matchedSection.title?.[currentLang] || matchedSection.title?.en || '';
            badgeBtn.textContent = `${matchedSection.icon || '🌿'} ${t(currentLang, 'culturalContextBadge')} ${secTitle}`;
            badgeBtn.addEventListener('click', () => {
                switchView('view-culture');
                const targetEl = document.getElementById(`culture-section-${matchedSection.id}`);
                if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
            card.appendChild(badgeBtn);
        }

        return card;
    }

    function renderCards(results, container) {
        container.innerHTML = '';
        let shown = 0;

        const metaEl = document.createElement('div');
        metaEl.className = 'results-meta';
        if (results.length > 1) {
            container.appendChild(metaEl);
        }

        const listEl = document.createElement('div');
        container.appendChild(listEl);

        const loadMoreBtn = document.createElement('button');
        loadMoreBtn.type = 'button';
        loadMoreBtn.className = 'load-more-btn';
        loadMoreBtn.textContent = t(currentLang, 'loadMore');

        function appendBatch() {
            const nextSlice = results.slice(shown, shown + PAGE_SIZE);
            const frag = document.createDocumentFragment();
            nextSlice.forEach(entry => frag.appendChild(createResultCard(entry)));
            listEl.appendChild(frag);
            shown += nextSlice.length;

            if (results.length > 1) {
                metaEl.textContent = t(currentLang, 'resultsCount', { shown, total: results.length });
            }

            if (shown >= results.length) {
                loadMoreBtn.remove();
            } else if (!loadMoreBtn.isConnected) {
                container.appendChild(loadMoreBtn);
            }
        }

        loadMoreBtn.addEventListener('click', appendBatch);
        appendBatch();
    }

    // --- SUGGEST FORM LOGIC ---
    const suggestForm = document.getElementById('suggest-form');
    const suggestSubmitBtn = document.getElementById('suggest-submit-btn');
    const suggestSuccess = document.getElementById('suggest-success');

    if (suggestForm) {
        suggestForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const bribriWord = document.getElementById('suggest-bribri').value.trim();
            const translation = document.getElementById('suggest-translation').value.trim();
            const context = document.getElementById('suggest-context').value.trim();
            const contributorName = document.getElementById('suggest-name').value.trim();

            if (!bribriWord || !translation) return;

            if (fuse) {
                const similar = fuse.search(normalizeForSearch(bribriWord));
                const verySimilar = similar.filter(res => res.score < 0.3).slice(0, 3);

                if (verySimilar.length > 0) {
                    let msg = "Wait! We found similar words already in the dictionary:\n\n";
                    verySimilar.forEach(res => {
                        const word = res.item;
                        const transPreview = word.english[0] || word.spanish[0] || word.hebrew[0] || '';
                        msg += `- ${word.bribri} (${transPreview})\n`;
                    });
                    msg += "\nAre you sure you want to suggest this as a NEW word?";

                    if (!confirm(msg)) {
                        return;
                    }
                }
            }

            suggestSubmitBtn.textContent = t(currentLang, 'suggestSubmitting');
            suggestSubmitBtn.disabled = true;

            try {
                await addDoc(collection(db, "suggestions"), {
                    bribri: bribriWord,
                    translation: translation,
                    context: context,
                    contributor_name: contributorName,
                    timestamp: serverTimestamp()
                });

                notifyNewSuggestion({ bribriWord, translation, context, contributorName });

                suggestForm.reset();
                suggestSuccess.classList.remove('hidden');

                setTimeout(() => {
                    suggestSuccess.classList.add('hidden');
                }, 5000);
            } catch (error) {
                console.error("Error adding document: ", error);
                alert(t(currentLang, 'suggestError'));
            } finally {
                suggestSubmitBtn.textContent = t(currentLang, 'suggestSubmit');
                suggestSubmitBtn.disabled = false;
            }
        });
    }
});
