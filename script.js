// DOM Elements
const themeToggle = document.querySelector('.theme-toggle');
const filterButtons = document.querySelectorAll('.filter-btn');
const gameCards = document.querySelectorAll('.game-card');
const languageSelector = document.getElementById('language-selector'); // Get language selector
const shareButton = document.querySelector('.share-btn');
const shareStatus = document.getElementById('share-status');

// Make each game card a generous, keyboard-accessible launch surface while
// keeping its explicit CTA as the primary semantic link.
document.querySelectorAll('.games-grid .game-card').forEach(card => {
    const link = card.querySelector('.play-btn');
    if (!link) return;
    const href = link.getAttribute('href');
    card.dataset.gameLink = href;
    card.setAttribute('role', 'link');
    card.setAttribute('tabindex', '0');
    const open = () => { window.location.href = href; };
    card.addEventListener('click', event => {
        if (!event.target.closest('a,button,input,select')) open();
    });
    card.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open();
        }
    });
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

if (shareButton) {
    shareButton.addEventListener('click', async () => {
        const lang = getCurrentLanguage();
        const messages = getTranslationsForLang(lang);
        const url = 'https://kaid666666.github.io/gameverse-mini-hub/';
        try {
            if (navigator.share) {
                await navigator.share({ title: 'GameVerse', text: messages.shareDescription, url });
                if (shareStatus) shareStatus.textContent = '';
            } else {
                await navigator.clipboard.writeText(url);
                if (shareStatus) shareStatus.textContent = messages.linkCopied;
            }
        } catch (error) {
            if (error && error.name === 'AbortError') return;
            if (shareStatus) shareStatus.textContent = messages.shareFailed;
        }
    });
}

function updateThemeControl(isDark) {
    if (!themeToggle) return;
    const icon = themeToggle.querySelector('i');
    if (icon) icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
    const isZh = document.documentElement.lang === 'zh';
    themeToggle.setAttribute('aria-label', isDark
        ? (isZh ? '切换到浅色模式' : 'Switch to light theme')
        : (isZh ? '切换到深色模式' : 'Switch to dark theme'));
    themeToggle.setAttribute('aria-pressed', String(isDark));
}

// --- Theme Toggle Logic ---
if (themeToggle) {
    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('dark-theme');
        const isDark = document.body.classList.contains('dark-theme');
        updateThemeControl(isDark);
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
    });
}

// Apply saved theme on load
window.addEventListener('DOMContentLoaded', () => {
    if (localStorage.getItem('theme') === 'dark') {
        document.body.classList.add('dark-theme');
    }
    updateThemeControl(document.body.classList.contains('dark-theme'));
});

// --- Category Filter Logic ---
filterButtons.forEach(button => {
    button.addEventListener('click', () => {
        filterButtons.forEach(btn => {
            btn.classList.remove('active');
            btn.setAttribute('aria-pressed', 'false');
        });
        button.classList.add('active');
        button.setAttribute('aria-pressed', 'true');
        const filterValue = button.getAttribute('data-filter');

        gameCards.forEach(card => {
            const matches = filterValue === 'all' || card.getAttribute('data-category') === filterValue;
            card.toggleAttribute('hidden', !matches);
        });
    });
});

// --- Smooth Scrolling Logic ---
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        const targetId = this.getAttribute('href');
        if (targetId && targetId !== '#') {
            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                e.preventDefault();
                const top = targetElement.getBoundingClientRect().top + window.scrollY - 80; // 相对文档绝对位置，避免 offsetParent 偏差导致定位错误
                window.scrollTo({
                    top,
                    behavior: 'smooth'
                });
            }
        }
    });
});

// --- Animate on Scroll Logic ---
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.games-grid .game-card').forEach((card, index) => {
        card.style.setProperty('--card-index', index);
    });

    const elements = document.querySelectorAll('.section-header, .game-card, .featured-game-card');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
        elements.forEach(element => element.classList.add('animate'));
        return;
    }

    elements.forEach(element => element.classList.add('reveal-pending'));
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('animate');
            observer.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -12% 0px' });
    elements.forEach(element => observer.observe(element));
});

// --- Language Switching Logic ---

// Function to get the current language setting
function getCurrentLanguage() {
    let currentLang = localStorage.getItem('language') ||
                     (navigator.language || navigator.userLanguage).split('-')[0];
    if (!['zh', 'en'].includes(currentLang)) {
        currentLang = 'en'; // Default to English if unsupported language
    }
    return currentLang;
}

// Function to get the appropriate translation source
function getTranslationSource() {
    // Only use primary translations. If they fail to load, keep the UI in its default language
    // rather than falling back to pinyin.
    if (typeof translations !== 'undefined' && translations && translations.en) {
        return translations;
    }
    console.error("No translation data found!");
    return { en: {}, zh: {} };
}

// Function to get translations for a specific language
function getTranslationsForLang(lang) {
    const source = getTranslationSource();
    return source[lang] || source['en'] || {}; // Fallback to English if lang not found
}

function readStoredNumber(key) {
    const value = Number(localStorage.getItem(key) || '0');
    return Number.isFinite(value) && value > 0 ? value : 0;
}

function updateLocalProgress() {
    const lang = getCurrentLanguage();
    const stats = {
        memory: readStoredNumber('memoryWins'),
        snake: readStoredNumber('snakeHighScore'),
        g2048: readStoredNumber('g2048BestScore'),
        flappy: readStoredNumber('flappyBestScore'),
        ttt: readStoredNumber('tttGamesPlayed'),
        solitaire: readStoredNumber('solitaireWins'),
        gomoku: readStoredNumber('gomokuWins'),
        platformer: readStoredNumber('platformerBestScore')
    };
    const values = {
        snake: String(stats.snake),
        g2048: String(stats.g2048),
        flappy: String(stats.flappy),
        ttt: String(stats.ttt),
        solitaire: String(stats.solitaire),
        gomoku: String(stats.gomoku),
        platformer: String(stats.platformer)
    };
    const memoryMoves = readStoredNumber('memoryBestMoves');
    const memoryTime = readStoredNumber('memoryBestTime');
    values.memory = memoryMoves
        ? (lang === 'zh' ? `${memoryMoves} 步 · ${memoryTime} 秒` : `${memoryMoves} moves · ${memoryTime}s`)
        : '—';

    document.querySelectorAll('[data-stat]').forEach(element => {
        element.textContent = values[element.dataset.stat] ?? '0';
    });

    const goals = { memory: 1, snake: 10, g2048: 2048, flappy: 5, ttt: 5, solitaire: 1, gomoku: 1, platformer: 300 };
    const labels = translations[lang] || translations.en;
    document.querySelectorAll('[data-achievement]').forEach(element => {
        const game = element.dataset.achievement;
        const unlocked = stats[game] >= goals[game];
        element.textContent = unlocked ? `✓ ${labels.achievementUnlocked}` : `${labels.achievementGoal}: ${labels[`goal${game[0].toUpperCase()}${game.slice(1)}`]}`;
        element.classList.toggle('unlocked', unlocked);
    });
}

window.addEventListener('pageshow', updateLocalProgress);
document.addEventListener('gameverseStatsUpdated', updateLocalProgress);

let inkObserver = null;
let heroInkInitialized = false;

function initHeroInkCanvas() {
    if (heroInkInitialized) return;
    const canvas = document.querySelector('.hero-ink-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    heroInkInitialized = true;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let visible = true;
    let rafId = 0;
    let startTs = 0;

    // 6 delicate silk-filament smoke ribbons (bundled hairline strands + gossamer veil)
    const ribbons = [
        { yFrac: 0.56, amp1: 16, amp2: 9, freq1: 1.55, freq2: 3.1, speed: 0.42, phase: 0.2, strands: 4, width: 1.15, veil: 8, alpha: 0.16, tint: 'ink' },
        { yFrac: 0.46, amp1: 18, amp2: 8, freq1: 1.25, freq2: 2.6, speed: -0.34, phase: 2.1, strands: 4, width: 1.0, veil: 7, alpha: 0.13, tint: 'ink' },
        { yFrac: 0.63, amp1: 13, amp2: 7, freq1: 1.9, freq2: 3.6, speed: 0.51, phase: 4.0, strands: 3, width: 0.9, veil: 6, alpha: 0.11, tint: 'ink' },
        { yFrac: 0.39, amp1: 14, amp2: 6, freq1: 1.4, freq2: 2.9, speed: -0.28, phase: 1.3, strands: 3, width: 0.85, veil: 5, alpha: 0.09, tint: 'ink' },
        { yFrac: 0.52, amp1: 15, amp2: 7, freq1: 1.65, freq2: 3.3, speed: 0.36, phase: 5.2, strands: 2, width: 0.9, veil: 5, alpha: 0.13, tint: 'cinnabar' }
    ];

    // Delicate floating Sumi ink specks rising gently along the flow
    const specks = Array.from({ length: 16 }, (_, i) => ({
        x: (i * 0.063 + 0.05) % 0.92 + 0.04,
        y: 0.25 + ((i * 37) % 55) / 100,
        r: 0.8 + (i % 3) * 0.45,
        speedX: 0.012 + (i % 4) * 0.004,
        speedY: -0.018 - (i % 3) * 0.007,
        phase: i * 1.1
    }));

    function resize() {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        width = rect.width;
        height = rect.height;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function ribbonY(r, u, t, strandOffset) {
        const xRad = u * Math.PI * 2;
        const primary = Math.sin(xRad * r.freq1 - t * r.speed + r.phase + strandOffset) * r.amp1;
        const secondary = Math.sin(xRad * r.freq2 - t * r.speed * 1.45 + r.phase * 1.7 - strandOffset * 1.6) * r.amp2;
        const curl = Math.cos(xRad * 0.85 + t * 0.26 + strandOffset * 2.1) * 5;
        // Subtle ribbon envelope so ends narrow gracefully
        const env = Math.sin(u * Math.PI);
        return height * r.yFrac + (primary + secondary + curl) * (0.45 + 0.55 * env);
    }

    function strokeCurve(pts) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i].x + pts[i + 1].x) * 0.5;
            const my = (pts[i].y + pts[i + 1].y) * 0.5;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
    }

    function drawFrame(t) {
        if (!width || !height) return;
        const isDark = document.body.classList.contains('dark-theme');
        const inkRgb = isDark ? '240, 236, 228' : '22, 26, 33';
        const redRgb = isDark ? '235, 90, 56' : '214, 66, 34';

        ctx.clearRect(0, 0, width, height);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const steps = 38;
        for (const r of ribbons) {
            const rgb = r.tint === 'cinnabar' ? redRgb : inkRgb;

            // Gossamer silk veil along the center spline (ultra-sheer, never muddy)
            const centerPts = [];
            for (let i = 0; i <= steps; i++) {
                const u = i / steps;
                centerPts.push({ x: u * width, y: ribbonY(r, u, t, 0) });
            }
            const veilGrad = ctx.createLinearGradient(0, 0, width, 0);
            veilGrad.addColorStop(0, `rgba(${rgb}, 0)`);
            veilGrad.addColorStop(0.22, `rgba(${rgb}, ${(r.alpha * 0.24).toFixed(3)})`);
            veilGrad.addColorStop(0.55, `rgba(${rgb}, ${(r.alpha * 0.30).toFixed(3)})`);
            veilGrad.addColorStop(0.84, `rgba(${rgb}, ${(r.alpha * 0.18).toFixed(3)})`);
            veilGrad.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.strokeStyle = veilGrad;
            ctx.lineWidth = r.veil;
            strokeCurve(centerPts);

            // Crisp weaving silk smoke filaments (creates realistic fluid folds!)
            for (let s = 0; s < r.strands; s++) {
                const offset = (s - (r.strands - 1) * 0.5) * 0.24;
                const pts = [];
                for (let i = 0; i <= steps; i++) {
                    const u = i / steps;
                    pts.push({ x: u * width, y: ribbonY(r, u, t, offset) + offset * 9 });
                }
                const strandAlpha = r.alpha * (1 - Math.abs(offset) * 0.9);
                const grad = ctx.createLinearGradient(0, 0, width, 0);
                grad.addColorStop(0, `rgba(${rgb}, 0)`);
                grad.addColorStop(0.18, `rgba(${rgb}, ${(strandAlpha * 0.85).toFixed(3)})`);
                grad.addColorStop(0.52, `rgba(${rgb}, ${strandAlpha.toFixed(3)})`);
                grad.addColorStop(0.85, `rgba(${rgb}, ${(strandAlpha * 0.7).toFixed(3)})`);
                grad.addColorStop(1, `rgba(${rgb}, 0)`);
                ctx.strokeStyle = grad;
                ctx.lineWidth = r.width * (s === 0 ? 1.1 : 0.78);
                strokeCurve(pts);
            }
        }

        // Crisp floating Sumi ink specks drifting in the curl field
        for (const sp of specks) {
            const x = ((sp.x + t * sp.speedX) % 0.92 + 0.92) % 0.92 + 0.04;
            const y = ((sp.y + t * sp.speedY) % 0.76 + 0.76) % 0.76 + 0.12;
            const alpha = (0.08 + 0.14 * Math.abs(Math.sin(t * 0.9 + sp.phase))) * Math.sin(x * Math.PI);
            ctx.fillStyle = `rgba(${inkRgb}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(x * width, y * height, sp.r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function tick(ts) {
        if (!visible) {
            rafId = 0;
            return;
        }
        if (!startTs) startTs = ts;
        const t = (ts - startTs) / 1000;
        drawFrame(t);
        rafId = requestAnimationFrame(tick);
    }

    resize();
    if ('ResizeObserver' in window) {
        new ResizeObserver(resize).observe(canvas);
    } else {
        window.addEventListener('resize', resize);
    }

    if (reducedMotion) {
        drawFrame(2.4);
        return;
    }

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(entries => {
            visible = entries[0].isIntersecting;
            if (visible && !rafId) rafId = requestAnimationFrame(tick);
        }, { threshold: 0.05 }).observe(canvas);
    }

    rafId = requestAnimationFrame(tick);
}

function prepareInkTitle(el, immediate) {
    if (!el) return;
    const raw = (el.textContent || '').trim();
    if (!raw) return;
    el.setAttribute('aria-label', raw);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.textContent = raw;
        el.classList.add('ink-live');
        return;
    }

    const hasCjk = /[\u4e00-\u9fff]/.test(raw);
    const tokens = hasCjk ? Array.from(raw) : raw.split(/(\s+)/);
    el.textContent = '';
    el.classList.remove('ink-live');

    let idx = 0;
    tokens.forEach(token => {
        if (!token) return;
        if (!hasCjk && /^\s+$/.test(token)) {
            el.appendChild(document.createTextNode(token));
            return;
        }
        const span = document.createElement('span');
        span.className = 'ink-char';
        span.setAttribute('aria-hidden', 'true');
        span.style.setProperty('--ink-i', String(idx++));
        span.textContent = token;
        el.appendChild(span);
    });

    if (immediate || !('IntersectionObserver' in window)) {
        requestAnimationFrame(() => el.classList.add('ink-live'));
        return;
    }

    if (!inkObserver) {
        inkObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('ink-live');
                inkObserver.unobserve(entry.target);
            });
        }, { threshold: 0.2 });
    }
    inkObserver.observe(el);
}

function initInkTitles() {
    initHeroInkCanvas();
    const targets = document.querySelectorAll('.ink-title, .game-shell > h1, .platformer-header h1');
    targets.forEach(el => {
        if (!el.classList.contains('ink-title')) el.classList.add('ink-title');
        const rect = el.getBoundingClientRect();
        const inTopView = rect.top < window.innerHeight * 0.9;
        prepareInkTitle(el, inTopView);
    });
}

function startTypewriterEffect(element, text) {
    element.textContent = text;
}

// Update page language based on selected language
function updatePageLanguage(lang) {
    document.documentElement.lang = lang;
    updateThemeControl(document.body.classList.contains('dark-theme'));

    const translationData = getTranslationsForLang(lang);

    // Select all elements with a data-key attribute
    document.querySelectorAll('[data-key]').forEach(element => {
        const key = element.dataset.key;
        if (translationData[key]) {
            // Special handling for typewriter effect
            if (element.classList.contains('typewriter-text')) {
                startTypewriterEffect(element, translationData[key]);
            } else if (element.tagName === 'OPTION') {
                element.textContent = translationData[key];
            } else if (element.tagName === 'LABEL' && element.classList.contains('sr-only')) {
                element.textContent = translationData[key];
                const select = document.getElementById(element.getAttribute('for'));
                if (select) select.setAttribute('aria-label', translationData[key]);
            } else {
                element.textContent = translationData[key];
            }
        } else {
            console.warn(`Translation key "${key}" not found for language "${lang}".`);
        }
    });

    document.querySelectorAll('[data-key-aria-label]').forEach(element => {
        const label = translationData[element.dataset.keyAriaLabel];
        if (label) element.setAttribute('aria-label', label);
    });

    // --- Specific handling for Game Cards (using data-key-* attributes) ---
    document.querySelectorAll('.game-card').forEach(card => {
        // Translate Title
        const titleElement = card.querySelector('.game-info h3[data-key-title]');
        if (titleElement) {
            const titleKey = titleElement.dataset.keyTitle;
            if (translationData[titleKey]) {
                titleElement.textContent = translationData[titleKey];
            } else {
                 console.warn(`Translation key "${titleKey}" (title) not found for language "${lang}".`);
            }
        }

        // Translate Category
        const categoryElement = card.querySelector('.game-meta .category[data-key-category]');
         if (categoryElement) {
            const categoryKey = categoryElement.dataset.keyCategory;
            if (translationData[categoryKey]) {
                categoryElement.textContent = translationData[categoryKey];
            } else {
                 console.warn(`Translation key "${categoryKey}" (category) not found for language "${lang}".`);
            }
        }

        // Translate Difficulty
        const difficultyElement = card.querySelector('.game-meta .difficulty[data-key-difficulty]');
         if (difficultyElement) {
            const difficultyKey = difficultyElement.dataset.keyDifficulty;
            if (translationData[difficultyKey]) {
                difficultyElement.textContent = translationData[difficultyKey];
            } else {
                 console.warn(`Translation key "${difficultyKey}" (difficulty) not found for language "${lang}".`);
            }
        }
    });


    // --- Specific handling for Copyright ---
    const copyrightElement = document.querySelector('.footer-bottom p');
    if (copyrightElement) {
        const year = new Date().getFullYear();
        const copyrightText = translationData.allRightsReserved || 'All Rights Reserved.'; // Fallback text
        copyrightElement.textContent = `\u00A9 ${year} GameVerse. ${copyrightText}`;
    }

    updateLocalProgress();
    initInkTitles();

    // --- Dispatch event for other scripts (like memory game) ---
    const event = new CustomEvent('languageChanged', { detail: { language: lang } });
    document.dispatchEvent(event);
}


// Initialize language on page load
document.addEventListener('DOMContentLoaded', function() {
    const initialLang = getCurrentLanguage();
    
    // 设置下拉菜单语言
    if (languageSelector) {
        languageSelector.value = initialLang; // Set dropdown to current language
    }
    
    // 应用翻译
    updatePageLanguage(initialLang); // Apply translations

    // Add event listener for language change
    if (languageSelector) {
        languageSelector.addEventListener('change', function() {
            const selectedLang = this.value;
            localStorage.setItem('language', selectedLang); // Save preference
            updatePageLanguage(selectedLang); // Update UI
        });
    }
});
