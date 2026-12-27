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
let heroInkController = null;

function initHeroInkCanvas() {
    if (heroInkController) return heroInkController;
    const canvas = document.querySelector('.hero-ink-canvas');
    const wrap = document.querySelector('.hero-title-wrap');
    if (!canvas || !wrap) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let visible = true;
    let rafId = 0;
    let startTs = 0;
    let introOriginT = 0;

    // Synchronized character nodes riding the exact primary ink-ribbon wave
    let heroChars = [];
    let sealEl = null;

    // Gentle interactive pointer wave across the title
    let pointerActive = false;
    let pointerU = 0.5;
    let pointerEnergy = 0;

    // Primary carrier ribbon (index 0) drives the synchronized rhythm of the characters
    const ribbons = [
        { yFrac: 0.55, amp1: 17, amp2: 8.5, freq1: 1.45, freq2: 2.9, speed: 0.92, phase: 0.25, strands: 4, width: 1.2, veil: 8.5, alpha: 0.17, tint: 'ink' },
        { yFrac: 0.46, amp1: 18, amp2: 8, freq1: 1.2, freq2: 2.5, speed: -0.52, phase: 2.1, strands: 4, width: 1.0, veil: 7, alpha: 0.13, tint: 'ink' },
        { yFrac: 0.64, amp1: 13, amp2: 7, freq1: 1.85, freq2: 3.4, speed: 0.68, phase: 4.0, strands: 3, width: 0.9, veil: 6, alpha: 0.11, tint: 'ink' },
        { yFrac: 0.38, amp1: 14, amp2: 6, freq1: 1.35, freq2: 2.8, speed: -0.4, phase: 1.3, strands: 3, width: 0.85, veil: 5, alpha: 0.09, tint: 'ink' },
        { yFrac: 0.52, amp1: 16, amp2: 7.5, freq1: 1.45, freq2: 2.9, speed: 0.92, phase: 0.65, strands: 2, width: 0.95, veil: 5, alpha: 0.14, tint: 'cinnabar' }
    ];

    const specks = Array.from({ length: 18 }, (_, i) => ({
        x: ((i * 0.057 + 0.04) % 0.92) + 0.04,
        y: 0.22 + ((i * 37) % 58) / 100,
        r: 0.8 + (i % 3) * 0.45,
        speedX: 0.015 + (i % 4) * 0.004,
        speedY: -0.02 - (i % 3) * 0.007,
        phase: i * 1.1
    }));

    function syncChars() {
        const titleEl = wrap.querySelector('.ink-hero-title');
        sealEl = wrap.querySelector('.ink-seal');
        const spans = titleEl ? Array.from(titleEl.querySelectorAll('.ink-char')) : [];
        const total = Math.max(1, spans.length);
        heroChars = spans.map((el, i) => ({
            el,
            index: i,
            u: total > 1 ? 0.12 + (i / (total - 1)) * 0.76 : 0.5,
            isPunct: /^[，。、,.!?！？]$/.test((el.textContent || '').trim())
        }));
        introOriginT = startTs ? (performance.now() - startTs) / 1000 : 0;

        if (reducedMotion) {
            heroChars.forEach(c => {
                c.el.style.opacity = '1';
                c.el.style.filter = 'none';
                c.el.style.transform = 'none';
            });
        }
    }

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

    // Shared wave displacement at normalized x (u) and time (t)
    function ribbonWave(r, u, t, strandOffset) {
        const xRad = u * Math.PI * 2;
        const primary = Math.sin(xRad * r.freq1 - t * r.speed + r.phase + strandOffset) * r.amp1;
        const secondary = Math.sin(xRad * r.freq2 - t * r.speed * 1.45 + r.phase * 1.6 - strandOffset * 1.5) * r.amp2;
        const curl = Math.cos(xRad * 0.85 + t * 0.34 + strandOffset * 2.0) * 4.5;
        const env = Math.sin(u * Math.PI);
        // Pointer hover buoyant lift localized smoothly via Gaussian bell
        const dist = u - pointerU;
        const hoverLift = -Math.exp(-(dist * dist) / 0.016) * 14 * pointerEnergy;
        return (primary + secondary + curl) * (0.45 + 0.55 * env) + hoverLift;
    }

    function ribbonY(r, u, t, strandOffset) {
        return height * r.yFrac + ribbonWave(r, u, t, strandOffset);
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

    function updateCharactersWithWave(t) {
        if (!heroChars.length) return;
        const carrier = ribbons[0];
        const elapsed = Math.max(0, t - introOriginT);

        for (const c of heroChars) {
            // 1. Staggered elastic brush-hop entrance (0 -> 1 over 0.85s)
            const localT = Math.max(0, elapsed - c.index * 0.068);
            const introP = Math.min(1, localT / 0.82);
            // Smooth damped spring settle for lively ink-drop arrival
            const spring = introP >= 1 ? 1 : 1 - Math.exp(-6.2 * introP) * Math.cos(6.8 * introP);
            const introY = (1 - spring) * 18;
            const introOpacity = Math.min(1, introP * 1.8);
            const introBlur = introP < 0.7 ? (1 - introP / 0.7) * 3.2 : 0;

            // 2. Continuous wave buoyancy locked to the exact silk ribbon behind this character
            const waveBlend = Math.min(1, Math.max(0, (localT - 0.18) / 0.75));
            const wVal = ribbonWave(carrier, c.u, t, 0);
            const wNext = ribbonWave(carrier, Math.min(0.98, c.u + 0.025), t, 0);
            const slope = (wNext - wVal) / 0.025;

            const ampScale = c.isPunct ? 0.28 : 1;
            // Normalized [-1, 1] wave height -> graceful vertical buoyancy (-5.5px .. +5.5px)
            const norm = wVal / 26;
            const waveY = norm * 5.6 * ampScale * waveBlend;
            // Subtle calligraphic tilt matching the ribbon's tangent angle
            const tiltDeg = Math.max(-3.2, Math.min(3.2, slope * 0.018)) * ampScale * waveBlend;
            // Gentle crest expansion as the ink wave lifts the character
            const crestBoost = Math.max(0, -norm) * 0.048 * ampScale * waveBlend;
            const scale = (0.94 + 0.06 * spring) + crestBoost;

            c.el.style.opacity = introOpacity.toFixed(3);
            c.el.style.filter = introBlur > 0.08 ? `blur(${introBlur.toFixed(2)}px)` : 'none';
            c.el.style.transform = `translate3d(0, ${(introY + waveY).toFixed(2)}px, 0) rotate(${tiltDeg.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        }

        // Sync the vermilion seal delicately with the tail of the ink wave
        if (sealEl && elapsed > 0.95) {
            const sealWave = ribbonWave(carrier, 0.91, t, 0) / 26;
            const sealY = sealWave * 2.4;
            const sealRot = -4 + sealWave * 2.2;
            sealEl.style.transform = `translate3d(0, ${sealY.toFixed(2)}px, 0) rotate(${sealRot.toFixed(2)}deg)`;
        }
    }

    function drawFrame(t) {
        if (!width || !height) return;
        // Smoothly interpolate pointer energy
        const targetEnergy = pointerActive ? 1 : 0;
        pointerEnergy += (targetEnergy - pointerEnergy) * 0.09;

        const isDark = document.body.classList.contains('dark-theme');
        const inkRgb = isDark ? '240, 236, 228' : '22, 26, 33';
        const redRgb = isDark ? '235, 90, 56' : '214, 66, 34';

        ctx.clearRect(0, 0, width, height);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const steps = 40;
        for (const r of ribbons) {
            const rgb = r.tint === 'cinnabar' ? redRgb : inkRgb;

            // Gossamer silk veil
            const centerPts = [];
            for (let i = 0; i <= steps; i++) {
                const u = i / steps;
                centerPts.push({ x: u * width, y: ribbonY(r, u, t, 0) });
            }
            const veilGrad = ctx.createLinearGradient(0, 0, width, 0);
            veilGrad.addColorStop(0, `rgba(${rgb}, 0)`);
            veilGrad.addColorStop(0.2, `rgba(${rgb}, ${(r.alpha * 0.25).toFixed(3)})`);
            veilGrad.addColorStop(0.54, `rgba(${rgb}, ${(r.alpha * 0.32).toFixed(3)})`);
            veilGrad.addColorStop(0.84, `rgba(${rgb}, ${(r.alpha * 0.18).toFixed(3)})`);
            veilGrad.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.strokeStyle = veilGrad;
            ctx.lineWidth = r.veil;
            strokeCurve(centerPts);

            // Weaving silk filaments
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
                grad.addColorStop(0.18, `rgba(${rgb}, ${(strandAlpha * 0.86).toFixed(3)})`);
                grad.addColorStop(0.52, `rgba(${rgb}, ${strandAlpha.toFixed(3)})`);
                grad.addColorStop(0.85, `rgba(${rgb}, ${(strandAlpha * 0.72).toFixed(3)})`);
                grad.addColorStop(1, `rgba(${rgb}, 0)`);
                ctx.strokeStyle = grad;
                ctx.lineWidth = r.width * (s === 0 ? 1.15 : 0.78);
                strokeCurve(pts);
            }
        }

        // Floating Sumi ink specks
        for (const sp of specks) {
            const x = (((sp.x + t * sp.speedX) % 0.92) + 0.92) % 0.92 + 0.04;
            const y = (((sp.y + t * sp.speedY) % 0.76) + 0.76) % 0.76 + 0.12;
            const alpha = (0.08 + 0.14 * Math.abs(Math.sin(t * 0.95 + sp.phase))) * Math.sin(x * Math.PI);
            ctx.fillStyle = `rgba(${inkRgb}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(x * width, y * height, sp.r, 0, Math.PI * 2);
            ctx.fill();
        }

        updateCharactersWithWave(t);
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

    wrap.addEventListener('pointermove', (e) => {
        const rect = wrap.getBoundingClientRect();
        if (!rect.width) return;
        pointerActive = true;
        pointerU = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    }, { passive: true });

    wrap.addEventListener('pointerleave', () => {
        pointerActive = false;
    });

    resize();
    if ('ResizeObserver' in window) {
        new ResizeObserver(resize).observe(canvas);
    } else {
        window.addEventListener('resize', resize);
    }

    heroInkController = { syncChars };
    syncChars();

    if (reducedMotion) {
        drawFrame(2.4);
        return heroInkController;
    }

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(entries => {
            visible = entries[0].isIntersecting;
            if (visible && !rafId) rafId = requestAnimationFrame(tick);
        }, { threshold: 0.05 }).observe(canvas);
    }

    rafId = requestAnimationFrame(tick);
    return heroInkController;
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

    if (el.classList.contains('ink-hero-title')) {
        el.classList.add('ink-live');
        return;
    }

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
    const targets = document.querySelectorAll('.ink-title, .game-shell > h1, .platformer-header h1');
    targets.forEach(el => {
        if (!el.classList.contains('ink-title')) el.classList.add('ink-title');
        const rect = el.getBoundingClientRect();
        const inTopView = rect.top < window.innerHeight * 0.9;
        prepareInkTitle(el, inTopView);
    });
    const ctrl = initHeroInkCanvas();
    if (ctrl) ctrl.syncChars();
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


function initConsoleLevitation3D() {
    const stage = document.querySelector('.console-levitation-stage');
    const rotor = stage ? stage.querySelector('.console-slab-rotor') : null;
    if (!stage || !rotor) return;

    const frontFace = rotor.querySelector('.console-face-front');
    const backFace = rotor.querySelector('.console-face-back');
    const coreShadow = stage.querySelector('.console-shadow-core');
    const ambShadow = stage.querySelector('.console-shadow-ambient');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let visible = true;
    let hovered = false;
    let pointerNx = 0;
    let pointerNy = 0;

    // Start angled gracefully at -22deg so front cards AND 3D right/bottom thickness shine immediately
    let yaw = -22;
    let pitch = 9.5;
    let roll = -1.6;
    let floatY = -8;
    let lastTs = 0;
    let simTime = 0;
    let rafId = 0;

    // Expose front-visibility flag so flip-calendar only animates while front is visible
    stage.dataset.facingFront = 'true';

    function applyPose(yDeg, pDeg, rDeg, yPx) {
        rotor.style.transform = `translate3d(0, ${yPx.toFixed(2)}px, 0) rotateX(${pDeg.toFixed(2)}deg) rotateY(${yDeg.toFixed(2)}deg) rotateZ(${rDeg.toFixed(2)}deg)`;

        const yawRad = (yDeg * Math.PI) / 180;
        const cosY = Math.cos(yawRad);
        const sinY = Math.sin(yawRad);
        const absCos = Math.abs(cosY);
        const facingFront = cosY >= 0;

        stage.dataset.facingFront = facingFront ? 'true' : 'false';
        if (frontFace) {
            frontFace.style.pointerEvents = facingFront ? 'auto' : 'none';
            // Directional specular sweep + natural darkening when angled toward 90deg
            const glarePos = 50 - sinY * 42;
            const glareAlpha = 0.04 + absCos * 0.065;
            const frontShade = Math.max(0, 1 - absCos) * 0.24;
            frontFace.style.setProperty('--glare-pos', `${glarePos.toFixed(1)}%`);
            frontFace.style.setProperty('--glare-alpha', glareAlpha.toFixed(3));
            frontFace.style.setProperty('--front-shade', frontShade.toFixed(3));
        }
        if (backFace) {
            const backGlarePos = 50 + sinY * 42;
            const backGlareAlpha = 0.035 + absCos * 0.06;
            const backShade = Math.max(0, 1 - absCos) * 0.24;
            backFace.style.setProperty('--glare-pos', `${backGlarePos.toFixed(1)}%`);
            backFace.style.setProperty('--glare-alpha', backGlareAlpha.toFixed(3));
            backFace.style.setProperty('--back-shade', backShade.toFixed(3));
        }

        // Dynamic metallic edge lighting synced to upper-left studio key light
        const rightBright = 0.92 - sinY * 0.34;
        const leftBright = 0.92 + sinY * 0.34;
        rotor.style.setProperty('--wall-r-bright', rightBright.toFixed(3));
        rotor.style.setProperty('--wall-l-bright', leftBright.toFixed(3));

        // Normalized levitation height: 0 (lowest dip) -> 1 (highest peak)
        const lift = Math.max(0, Math.min(1, (-yPx - 1.5) / 13.5));

        // Physically coupled dual-layer ground cast shadow
        const skewDeg = (-sinY * 10).toFixed(2);
        if (coreShadow) {
            const coreSx = 0.28 + 0.72 * absCos;
            const coreSy = 0.96 - lift * 0.12 + (1 - absCos) * 0.08;
            const coreTx = 9 + sinY * 14;
            const coreOp = (0.86 - lift * 0.22) * (0.76 + 0.24 * absCos);
            coreShadow.style.transform = `translate3d(${coreTx.toFixed(2)}px, 0, 0) skewX(${skewDeg}deg) scale(${coreSx.toFixed(3)}, ${coreSy.toFixed(3)})`;
            coreShadow.style.opacity = coreOp.toFixed(3);
        }
        if (ambShadow) {
            const ambSx = 0.50 + 0.50 * absCos + lift * 0.08;
            const ambSy = 0.94 + lift * 0.16;
            const ambTx = 12 + sinY * 10;
            const ambOp = (0.86 - lift * 0.16) * (0.78 + 0.22 * absCos);
            ambShadow.style.transform = `translate3d(${ambTx.toFixed(2)}px, 0, 0) skewX(${skewDeg}deg) scale(${ambSx.toFixed(3)}, ${ambSy.toFixed(3)})`;
            ambShadow.style.opacity = ambOp.toFixed(3);
        }
    }

    if (reduced) {
        applyPose(-18, 8.5, -1.2, -7);
        return;
    }

    stage.addEventListener('pointerenter', () => {
        hovered = true;
    });

    stage.addEventListener('pointermove', (e) => {
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointerNx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
        pointerNy = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
    }, { passive: true });

    stage.addEventListener('pointerleave', () => {
        hovered = false;
        pointerNx = 0;
        pointerNy = 0;
    });

    stage.addEventListener('focusin', () => { hovered = true; });
    stage.addEventListener('focusout', (e) => {
        if (!stage.contains(e.relatedTarget)) hovered = false;
    });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(entries => {
            visible = entries[0].isIntersecting;
            if (visible && !rafId) {
                lastTs = 0;
                rafId = requestAnimationFrame(tick);
            }
        }, { threshold: 0.05 }).observe(stage);
    }

    function tick(ts) {
        if (!visible) {
            rafId = 0;
            return;
        }
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
        lastTs = ts;
        simTime += dt;

        // Gentle magnetic vertical levitation bobbing
        const targetFloatY = -8.5 + Math.sin(simTime * 1.18) * 5.8;

        if (hovered) {
            // Smoothly brake and orient front face toward user with tactile cursor tilt
            const nearestFront = Math.round(yaw / 360) * 360;
            const targetYaw = nearestFront + pointerNx * 11;
            const targetPitch = 7.5 - pointerNy * 6;
            const targetRoll = -pointerNx * 1.2;
            const ease = 1 - Math.exp(-7.5 * dt);
            yaw += (targetYaw - yaw) * ease;
            pitch += (targetPitch - pitch) * ease;
            roll += (targetRoll - roll) * ease;
            floatY += (targetFloatY - 2 - floatY) * ease;
        } else {
            // Continuous slow magnetic-levitation spin in place (~22.5s per full 360deg turn)
            yaw += 16 * dt;
            const targetPitch = 9.5 + Math.sin(simTime * 0.72) * 2.6;
            const targetRoll = -1.8 + Math.cos(simTime * 0.56) * 1.3;
            const ease = 1 - Math.exp(-3.8 * dt);
            pitch += (targetPitch - pitch) * ease;
            roll += (targetRoll - roll) * ease;
            floatY += (targetFloatY - floatY) * ease;
        }

        applyPose(yaw, pitch, roll, floatY);
        rafId = requestAnimationFrame(tick);
    }

    // Also allow testing/inspecting exact pose angles cleanly if needed
    applyPose(yaw, pitch, roll, floatY);
    rafId = requestAnimationFrame(tick);
}

function initConsoleFlipCalendar() {
    const slots = Array.from(document.querySelectorAll('.console-flip-slot'));
    if (!slots.length) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let consoleVisible = true;

    const consoleStage = document.querySelector('.console-levitation-stage');
    const consoleEl = consoleStage || document.querySelector('.studio-console');
    if (consoleEl && 'IntersectionObserver' in window) {
        new IntersectionObserver(entries => {
            consoleVisible = entries[0].isIntersecting;
        }, { threshold: 0.1 }).observe(consoleEl);
    }

    slots.forEach((slot, idx) => {
        const faces = Array.from(slot.querySelectorAll('.flip-face'));
        if (faces.length < 2) return;

        let activeIndex = 0;
        let hovered = false;
        let flipping = false;
        const firstDelay = Number(slot.dataset.flipDelay) || (2000 + idx * 1200);
        const period = Number(slot.dataset.flipPeriod) || 5800;

        slot.addEventListener('pointerenter', () => { hovered = true; });
        slot.addEventListener('pointerleave', () => { hovered = false; });
        slot.addEventListener('focusin', () => { hovered = true; });
        slot.addEventListener('focusout', () => { hovered = false; });

        function doFlip() {
            const facingFront = !consoleStage || consoleStage.dataset.facingFront !== 'false';
            if (hovered || flipping || document.hidden || !consoleVisible || !facingFront) return;
            const nextIndex = (activeIndex + 1) % faces.length;
            const currentFace = faces[activeIndex];
            const nextFace = faces[nextIndex];

            if (reduced) {
                currentFace.classList.remove('is-active');
                currentFace.classList.add('is-hidden');
                currentFace.setAttribute('tabindex', '-1');
                nextFace.classList.remove('is-hidden');
                nextFace.classList.add('is-active');
                nextFace.removeAttribute('tabindex');
                activeIndex = nextIndex;
                return;
            }

            flipping = true;
            currentFace.classList.remove('is-active', 'flip-in');
            currentFace.classList.add('flip-out');
            currentFace.setAttribute('tabindex', '-1');

            setTimeout(() => {
                nextFace.classList.remove('is-hidden', 'flip-out');
                nextFace.classList.add('flip-in');
                nextFace.removeAttribute('tabindex');
            }, 170);

            setTimeout(() => {
                currentFace.classList.remove('flip-out');
                currentFace.classList.add('is-hidden');
                nextFace.classList.remove('flip-in');
                nextFace.classList.add('is-active');
                activeIndex = nextIndex;
                flipping = false;
            }, 730);
        }

        setTimeout(() => {
            doFlip();
            setInterval(doFlip, period);
        }, firstDelay);
    });
}

// Initialize language on page load
document.addEventListener('DOMContentLoaded', function() {
    initConsoleLevitation3D();
    initConsoleFlipCalendar();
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
