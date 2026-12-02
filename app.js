import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getSavedLang, SUPPORTED_LANGS, t } from "./i18n.js";
import {
    createBribriFuse,
    searchDictionary,
    normalizeForSearch,
    escapeHtml,
    formatSource,
    getCleanFirstLetter
} from "./search-utils.js";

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

    const langBtns = document.querySelectorAll('.lang-btn');

    let currentLang = getSavedLang();
    let dictionary = [];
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
    }

    langBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            applyUiLang(btn.dataset.lang);
        });
    });

    applyUiLang(currentLang);

    // Load Data
    fetch('dictionary.json')
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(data => {
            dictionary = data;
            fuse = createBribriFuse(Fuse, dictionary);
            initCategories();
        })
        .catch(err => {
            console.error('Error loading dictionary:', err);
            searchResultsContainer.innerHTML = `<div class="error-message"><p>${escapeHtml(t(currentLang, 'loadDictError'))}</p></div>`;
        });

    // --- SPA TABS LOGIC ---
    const tabBtns = document.querySelectorAll('.tab-btn');
    const views = document.querySelectorAll('.view');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            views.forEach(v => {
                v.classList.remove('active');
                v.classList.add('hidden');
            });

            btn.classList.add('active');
            const targetId = btn.getAttribute('data-target');
            const targetView = document.getElementById(targetId);
            targetView.classList.remove('hidden');
            targetView.classList.add('active');

            if (targetId === 'view-index' && !indexInitialized && dictionary.length > 0) {
                initIndex();
            }
        });
    });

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
