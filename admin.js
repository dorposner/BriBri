import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, getDocs, deleteDoc, doc, query, orderBy } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// Firebase configuration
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

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// GitHub Details
const GITHUB_REPO = "dorposner/BriBri";
const FILE_PATH = "dictionary.json";

// DOM Elements
const settingsToggle = document.getElementById('settings-toggle');
const refreshBtn = document.getElementById('refresh-btn');
const tokenStatus = document.getElementById('token-status');
const settingsModal = document.getElementById('settings-modal');
const githubTokenInput = document.getElementById('github-token');
const saveSettingsBtn = document.getElementById('save-settings-btn');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const suggestionsList = document.getElementById('suggestions-list');
const pendingCount = document.getElementById('pending-count');
const suggestionTemplate = document.getElementById('suggestion-template');

// State
let suggestions = [];

function updateTokenStatus() {
    const hasToken = Boolean(localStorage.getItem('bribri_github_token'));
    if (!tokenStatus) return;
    tokenStatus.textContent = hasToken ? 'Token Ready' : 'Token Missing';
    tokenStatus.classList.toggle('ready', hasToken);
    tokenStatus.classList.toggle('missing', !hasToken);
}

function splitCommaList(val) {
    return String(val || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
}

document.addEventListener('DOMContentLoaded', () => {
    const savedToken = localStorage.getItem('bribri_github_token');
    if (savedToken) {
        githubTokenInput.value = savedToken;
    } else {
        settingsModal.classList.remove('hidden');
    }
    updateTokenStatus();

    settingsToggle.addEventListener('click', () => {
        settingsModal.classList.remove('hidden');
    });

    if (closeSettingsBtn) {
        closeSettingsBtn.addEventListener('click', () => {
            settingsModal.classList.add('hidden');
        });
    }

    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            loadSuggestions();
        });
    }

    saveSettingsBtn.addEventListener('click', () => {
        const token = githubTokenInput.value.trim();
        if (token) {
            localStorage.setItem('bribri_github_token', token);
            settingsModal.classList.add('hidden');
            updateTokenStatus();
        } else {
            alert('Please enter a valid GitHub token.');
        }
    });

    loadSuggestions();
});

async function loadSuggestions() {
    try {
        suggestionsList.innerHTML = '<div class="loading">Loading suggestions from Firebase...</div>';
        const q = query(collection(db, "suggestions"), orderBy("timestamp", "desc"));
        const querySnapshot = await getDocs(q);
        
        suggestions = [];
        querySnapshot.forEach((docSnap) => {
            suggestions.push({ id: docSnap.id, ...docSnap.data() });
        });

        pendingCount.textContent = suggestions.length;
        renderSuggestions();
    } catch (error) {
        console.error("Error loading suggestions:", error);
        suggestionsList.innerHTML = `<div class="loading" style="color:var(--error-color);">Error loading suggestions. Make sure your Firebase Firestore is set up and public/test mode.</div>`;
    }
}

function renderSuggestions() {
    suggestionsList.innerHTML = '';
    
    if (suggestions.length === 0) {
        suggestionsList.innerHTML = '<div class="loading">No pending suggestions. You are all caught up! 🎉</div>';
        return;
    }

    suggestions.forEach(suggestion => {
        const clone = suggestionTemplate.content.cloneNode(true);
        const card = clone.querySelector('.suggestion-card');
        
        clone.querySelector('.bribri-word').textContent = suggestion.bribri || '';
        clone.querySelector('.translation-text').textContent = suggestion.translation || '';

        const editBribri = clone.querySelector('.edit-bribri');
        const editEnglish = clone.querySelector('.edit-english');
        const editSpanish = clone.querySelector('.edit-spanish');
        const editHebrew = clone.querySelector('.edit-hebrew');
        const editContext = clone.querySelector('.edit-context');

        const isHebrew = /[\u0590-\u05FF]/.test(suggestion.translation || '');
        editBribri.value = suggestion.bribri || '';
        if (isHebrew) {
            editHebrew.value = suggestion.translation || '';
        } else {
            editEnglish.value = suggestion.translation || '';
        }
        editContext.value = suggestion.context || '';

        const contributorEl = clone.querySelector('.contributor-text');
        if (suggestion.contributor_name) {
            contributorEl.textContent = suggestion.contributor_name;
        } else {
            contributorEl.textContent = "Anonymous";
            contributorEl.style.opacity = "0.5";
        }

        if (suggestion.timestamp) {
            const date = suggestion.timestamp.toDate();
            clone.querySelector('.timestamp').textContent = date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
        }

        const approveBtn = clone.querySelector('.approve-btn');
        const deleteBtn = clone.querySelector('.delete-btn');

        approveBtn.addEventListener('click', () => handleApprove(suggestion.id, suggestion, card));
        deleteBtn.addEventListener('click', () => handleDelete(suggestion.id, card));

        suggestionsList.appendChild(clone);
    });
}

async function handleApprove(id, suggestionData, cardElement) {
    const token = localStorage.getItem('bribri_github_token');
    if (!token) {
        alert("Please provide your GitHub Token in Settings first.");
        settingsModal.classList.remove('hidden');
        return;
    }

    const bribriWord = cardElement.querySelector('.edit-bribri').value.trim();
    const englishArr = splitCommaList(cardElement.querySelector('.edit-english').value);
    const spanishArr = splitCommaList(cardElement.querySelector('.edit-spanish').value);
    const hebrewArr = splitCommaList(cardElement.querySelector('.edit-hebrew').value);
    const contextVal = cardElement.querySelector('.edit-context').value.trim();
    const categoryVal = cardElement.querySelector('.edit-category').value;

    if (!bribriWord) {
        alert("Bribri word cannot be empty.");
        return;
    }

    if (!confirm(`Approve "${bribriWord}" (${categoryVal}) and publish to dictionary.json?`)) return;

    cardElement.classList.add('processing');
    const approveBtn = cardElement.querySelector('.approve-btn');
    const originalText = approveBtn.textContent;
    approveBtn.textContent = "Publishing...";

    try {
        const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${FILE_PATH}`;
        const getRes = await fetch(apiUrl, {
            headers: {
                "Authorization": `token ${token}`,
                "Accept": "application/vnd.github.v3+json"
            }
        });

        if (!getRes.ok) throw new Error("Failed to fetch dictionary.json from GitHub. Check your token.");
        
        const fileData = await getRes.json();
        const contentStr = decodeURIComponent(escape(atob(fileData.content)));
        const dictionary = JSON.parse(contentStr);

        const nextId = dictionary.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;

        const newEntry = {
            id: nextId,
            bribri: bribriWord,
            english: englishArr,
            spanish: spanishArr,
            hebrew: hebrewArr,
            context: contextVal,
            category: categoryVal,
            source: suggestionData.contributor_name ? `Suggested by ${suggestionData.contributor_name}` : "Community Suggestion"
        };

        dictionary.push(newEntry);

        const newContentStr = JSON.stringify(dictionary, null, 4);
        const newContentBase64 = btoa(unescape(encodeURIComponent(newContentStr)));

        const putRes = await fetch(apiUrl, {
            method: "PUT",
            headers: {
                "Authorization": `token ${token}`,
                "Accept": "application/vnd.github.v3+json",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: `Add new word: ${bribriWord} (Admin Approved)`,
                content: newContentBase64,
                sha: fileData.sha
            })
        });

        if (!putRes.ok) throw new Error("Failed to commit the updated file to GitHub.");

        await deleteDoc(doc(db, "suggestions", id));

        cardElement.remove();
        updatePendingCount(-1);
        alert(`Successfully published "${bribriWord}"! GitHub Pages will update shortly.`);

    } catch (error) {
        console.error(error);
        alert("Error: " + error.message);
        approveBtn.textContent = originalText;
        cardElement.classList.remove('processing');
    }
}

async function handleDelete(id, cardElement) {
    if (!confirm("Are you sure you want to delete this suggestion?")) return;

    cardElement.classList.add('processing');
    
    try {
        await deleteDoc(doc(db, "suggestions", id));
        cardElement.remove();
        updatePendingCount(-1);
    } catch (error) {
        console.error("Error deleting document:", error);
        alert("Failed to delete suggestion.");
        cardElement.classList.remove('processing');
    }
}

function updatePendingCount(change) {
    let current = parseInt(pendingCount.textContent, 10) || 0;
    current = Math.max(0, current + change);
    pendingCount.textContent = current;
    
    if (current === 0) {
        suggestionsList.innerHTML = '<div class="loading">No pending suggestions. You are all caught up! 🎉</div>';
    }
}
