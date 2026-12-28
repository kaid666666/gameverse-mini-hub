// DOM Elements
const themeToggle = document.querySelector('.theme-toggle');
const filterButtons = document.querySelectorAll('.filter-btn');
const gameCards = document.querySelectorAll('.game-card');
const languageSelector = document.getElementById('language-selector'); // Get language selector
const shareButton = document.querySelector('.share-btn');
const shareStatus = document.getElementById('share-status');

// =========================================================================
// Global Unified Audio Bus (Cross-Page Mute Sync + Tactile Micro-SFX)
// =========================================================================
const GV_MUTE_KEY = 'gameverseMuted';
const GameVerseAudio = (() => {
    let ctx = null;
    let muted = false;
    try {
        const stored = localStorage.getItem(GV_MUTE_KEY);
        if (stored === '1' || stored === '0') {
            muted = stored === '1';
        } else if (localStorage.getItem('platformerMuted') === '1') {
            muted = true;
            localStorage.setItem(GV_MUTE_KEY, '1');
        }
    } catch (_) {}

    function ensureCtx() {
        if (muted) return null;
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            try { ctx = new AC(); } catch (_) { return null; }
        }
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
    }

    function tone(f0, f1, dur, type, vol, delay) {
        const c = ensureCtx();
        if (!c) return;
        const t0 = c.currentTime + (delay || 0);
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(f0, t0);
        if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(vol || 0.08, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
    }

    function broadcast() {
        updateGlobalSoundButtons();
        document.dispatchEvent(new CustomEvent('gameverseMuteChanged', { detail: { muted } }));
    }

    window.addEventListener('storage', (e) => {
        if (e.key === GV_MUTE_KEY) {
            muted = e.newValue === '1';
            broadcast();
        }
    });

    return {
        isMuted: () => muted,
        setMuted(next) {
            const val = Boolean(next);
            if (muted === val) return muted;
            muted = val;
            try {
                localStorage.setItem(GV_MUTE_KEY, muted ? '1' : '0');
                localStorage.setItem('platformerMuted', muted ? '1' : '0');
            } catch (_) {}
            broadcast();
            return muted;
        },
        toggleMute() {
            const next = this.setMuted(!muted);
            if (!next) this.playClick();
            return next;
        },
        playClick() { tone(520, 340, 0.045, 'triangle', 0.055); },
        playStone() {
            // Warm wooden Go/Gomoku clack
            tone(290, 118, 0.065, 'triangle', 0.11);
            tone(920, 420, 0.028, 'sine', 0.045);
        },
        playTile(maxMerged) {
            const lvl = Math.max(0, Math.min(11, Math.log2(Math.max(2, maxMerged || 2)) - 1));
            const freq = 260 * Math.pow(1.09, lvl);
            tone(freq, freq * 1.12, 0.085, 'triangle', 0.065);
        },
        playVictory() {
            [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone(n, n * 1.01, 0.22, 'triangle', 0.08, i * 0.08));
        }
    };
})();

const SOUND_ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
const SOUND_ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

function updateGlobalSoundButtons() {
    const muted = GameVerseAudio.isMuted();
    const lang = typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : (document.documentElement.lang === 'zh' ? 'zh' : 'en');
    const tr = typeof getTranslationsForLang === 'function' ? getTranslationsForLang(lang) : {};
    const label = muted
        ? (tr.globalSoundOff || (lang === 'zh' ? '全站已静音（点击开启音效）' : 'Site muted (click to unmute)'))
        : (tr.globalSoundOn || (lang === 'zh' ? '全站音效已开启（点击静音）' : 'Site audio on (click to mute)'));
    document.querySelectorAll('.sound-toggle').forEach(btn => {
        btn.classList.toggle('is-muted', muted);
        btn.setAttribute('aria-pressed', String(muted));
        btn.setAttribute('aria-label', label);
        btn.setAttribute('title', label);
        btn.innerHTML = muted ? SOUND_ICON_OFF : SOUND_ICON_ON;
    });
}

function ensureGlobalSoundToggle() {
    const navControls = document.querySelector('.nav-controls');
    if (!navControls || navControls.querySelector('.sound-toggle')) {
        updateGlobalSoundButtons();
        return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sound-toggle';
    btn.addEventListener('click', () => GameVerseAudio.toggleMute());
    const themeBtn = navControls.querySelector('.theme-toggle');
    if (themeBtn) navControls.insertBefore(btn, themeBtn);
    else navControls.appendChild(btn);
    updateGlobalSoundButtons();
}

const GameVersePerf = { fluidTier: 2, avgFrameMs: 16.6, hibernating: false };

window.GameVerse = {
    audio: GameVerseAudio,
    perf: GameVersePerf,
    poster: null
};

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
    ensureGlobalSoundToggle();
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

    updateCardRecordBadges(lang, stats, goals);
}

function updateCardRecordBadges(lang, stats, goals) {
    const cards = document.querySelectorAll('.games-grid .game-card');
    if (!cards.length) return;

    const bestStage = readStoredNumber('platformerBestStage');
    const sRanks = readStoredNumber('platformerSRanks');
    const g2048Wins = readStoredNumber('g2048Wins');
    const g2048BestMoves = readStoredNumber('g2048BestWinMoves');
    const memMoves = readStoredNumber('memoryBestMoves');
    const memTime = readStoredNumber('memoryBestTime');

    const mapTitleKeyToStat = {
        platformer: () => {
            if (!stats.platformer && bestStage <= 1 && !sRanks) return null;
            if (sRanks > 0) {
                return {
                    text: lang === 'zh' ? `第 ${Math.max(1, bestStage)} 关 · S评×${sRanks}` : `Stg ${Math.max(1, bestStage)} · S×${sRanks}`,
                    unlocked: true
                };
            }
            if (bestStage > 1) {
                return {
                    text: lang === 'zh' ? `最高第 ${bestStage} 关 · ${stats.platformer}` : `Stg ${bestStage} · ${stats.platformer}`,
                    unlocked: stats.platformer >= goals.platformer
                };
            }
            return {
                text: lang === 'zh' ? `最高 ${stats.platformer} 分` : `Best ${stats.platformer}`,
                unlocked: stats.platformer >= goals.platformer
            };
        },
        gomoku: () => stats.gomoku > 0 ? {
            text: lang === 'zh' ? `胜场 ${stats.gomoku} 局` : `${stats.gomoku} Wins`,
            unlocked: stats.gomoku >= goals.gomoku
        } : null,
        snake: () => stats.snake > 0 ? {
            text: lang === 'zh' ? `最高 ${stats.snake} 分` : `Best ${stats.snake}`,
            unlocked: stats.snake >= goals.snake
        } : null,
        solitaire: () => stats.solitaire > 0 ? {
            text: lang === 'zh' ? `已通关 ${stats.solitaire} 局` : `${stats.solitaire} Clears`,
            unlocked: stats.solitaire >= goals.solitaire
        } : null,
        '2048': () => {
            if (g2048Wins > 0) {
                return {
                    text: g2048BestMoves > 0
                        ? (lang === 'zh' ? `已通关 · ${g2048BestMoves} 步` : `2048 · ${g2048BestMoves}m`)
                        : (lang === 'zh' ? `已通关 · ${stats.g2048}` : `2048 · ${stats.g2048}`),
                    unlocked: true
                };
            }
            return stats.g2048 > 0 ? {
                text: lang === 'zh' ? `最高 ${stats.g2048}` : `Best ${stats.g2048}`,
                unlocked: stats.g2048 >= goals.g2048
            } : null;
        },
        'flappy bird': () => stats.flappy > 0 ? {
            text: lang === 'zh' ? `最高 ${stats.flappy} 分` : `Best ${stats.flappy}`,
            unlocked: stats.flappy >= goals.flappy
        } : null,
        'tic tac toe': () => stats.ttt > 0 ? {
            text: lang === 'zh' ? `已弈 ${stats.ttt} 局` : `${stats.ttt} Rounds`,
            unlocked: stats.ttt >= goals.ttt
        } : null,
        memoryMatch: () => memMoves > 0 ? {
            text: lang === 'zh' ? `${memMoves} 步 · ${memTime}s` : `${memMoves}m · ${memTime}s`,
            unlocked: stats.memory >= goals.memory
        } : null
    };

    cards.forEach(card => {
        const thumb = card.querySelector('.game-thumb');
        const titleEl = card.querySelector('.game-info h3[data-key-title]');
        if (!thumb || !titleEl) return;
        const key = titleEl.dataset.keyTitle;
        const builder = mapTitleKeyToStat[key];
        const info = builder ? builder() : null;

        let badge = thumb.querySelector('.game-card-record');
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'game-card-record';
            thumb.appendChild(badge);
        }
        if (!info) {
            badge.hidden = true;
            badge.textContent = '';
            badge.classList.remove('is-unlocked');
        } else {
            badge.hidden = false;
            badge.textContent = info.text;
            badge.classList.toggle('is-unlocked', Boolean(info.unlocked));
        }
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

            const ashF = c.el._ashFactor || 0;
            const ashDx = c.el._ashDx || 0;
            const ashDy = c.el._ashDy || 0;
            const ashRot = c.el._ashRot || 0;
            const finalOpacity = introOpacity * (1 - ashF);
            const finalBlur = introBlur + ashF * 4.5;
            const finalScale = scale * (1 - ashF * 0.34);

            c.el.style.opacity = finalOpacity.toFixed(3);
            c.el.style.filter = finalBlur > 0.08 ? `blur(${finalBlur.toFixed(2)}px)` : 'none';
            c.el.style.transform = `translate3d(${(ashDx * ashF).toFixed(2)}px, ${(introY + waveY + ashDy * ashF).toFixed(2)}px, 0) rotate(${(tiltDeg + ashRot * ashF).toFixed(2)}deg) scale(${finalScale.toFixed(4)})`;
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
        if (!visible || document.hidden) {
            rafId = 0;
            return;
        }
        if (!startTs) startTs = ts;
        const t = (ts - startTs) / 1000;
        drawFrame(t);
        rafId = requestAnimationFrame(tick);
    }

    document.addEventListener('visibilitychange', () => {
        GameVersePerf.hibernating = document.hidden;
        if (document.hidden && rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        } else if (!document.hidden && visible && !rafId && !reducedMotion) {
            rafId = requestAnimationFrame(tick);
        }
    });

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

let typewriterTimers = new WeakMap();

function startTypewriterEffect(element, text) {
    if (!element) return;
    const prevTimer = typewriterTimers.get(element);
    if (prevTimer) {
        clearTimeout(prevTimer);
        typewriterTimers.delete(element);
    }
    const str = String(text || '');
    element.setAttribute('aria-label', str);
    element.dataset.windText = '1';

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        element.textContent = '';
        for (const ch of Array.from(str)) {
            const sp = document.createElement('span');
            sp.className = 'wind-ch';
            sp.setAttribute('aria-hidden', 'true');
            sp.textContent = ch;
            element.appendChild(sp);
        }
        return;
    }

    element.textContent = '';
    const caret = document.createElement('span');
    caret.className = 'typewriter-caret';
    caret.setAttribute('aria-hidden', 'true');
    element.appendChild(caret);

    const chars = Array.from(str);
    let idx = 0;

    function step() {
        if (idx >= chars.length) {
            caret.classList.add('is-done');
            typewriterTimers.delete(element);
            return;
        }
        const ch = chars[idx++];
        const span = document.createElement('span');
        span.className = 'wind-ch';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = ch;
        element.insertBefore(span, caret);

        const isCjk = /[\u4e00-\u9fff]/.test(ch);
        const isPause = /[，。、,.!?！？—]/.test(ch);
        const delay = (isCjk ? 42 : 24) + (isPause ? 145 : 0);
        typewriterTimers.set(element, setTimeout(step, delay));
    }

    typewriterTimers.set(element, setTimeout(step, 180));
}

// =========================================================================
// Natural Cursor Breath Airflow + Text Ash-Disintegration & Reassembly
// =========================================================================
let cursorBreathController = null;

function prepareWindTextNodes() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Only decorate readable copy elements on pages that have the homepage hero/sections
    const selectors = [
        '.hero-badge span',
        '.hero-spec-value',
        '.hero-spec-label',
        '.section-kicker',
        '.section-header p',
        '.game-info h3',
        '.about-card h3',
        '.about-card p',
        '.progress-card h3',
        '.featured-exhibit-side h3',
        '.featured-exhibit-side p',
        '.console-module-name',
        '.console-module-spec',
        '.nav-links a'
    ];
    const nodes = document.querySelectorAll(selectors.join(','));
    nodes.forEach(el => {
        if (el.classList.contains('typewriter-text') || el.classList.contains('ink-title')) return;
        const raw = (el.textContent || '');
        if (!raw.trim()) return;
        el.dataset.windText = '1';
        el.setAttribute('aria-label', raw.trim());
        el.textContent = '';
        const frag = document.createDocumentFragment();
        for (const ch of Array.from(raw)) {
            if (ch === '\n') continue;
            const span = document.createElement('span');
            span.className = 'wind-ch';
            span.setAttribute('aria-hidden', 'true');
            span.textContent = ch;
            frag.appendChild(span);
        }
        el.appendChild(frag);
    });
}

function initCursorBreathEffect() {
    if (cursorBreathController) return cursorBreathController;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return null;

    const canvas = document.createElement('canvas');
    canvas.className = 'cursor-breath-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
        canvas.remove();
        return null;
    }

    // Offscreen Eulerian fluid grid canvas for seamless volumetric bilinear smoke rendering
    const fluidCanvas = document.createElement('canvas');
    const fluidCtx = fluidCanvas.getContext('2d');
    if (!fluidCtx) {
        canvas.remove();
        return null;
    }

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    // 2D Stable-Fluids Navier-Stokes grid with adaptive performance tier scaling
    const FLUID_TIERS = [
        { gw: 84, iters: 3, blur: false },
        { gw: 124, iters: 4, blur: true },
        { gw: 176, iters: 6, blur: true }
    ];
    const isLowPowerHint = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (window.devicePixelRatio || 1) >= 2.5;
    let fluidTier = isLowPowerHint ? 1 : 2;
    GameVersePerf.fluidTier = fluidTier;
    let avgFrameMs = 16.6;
    let slowFrames = 0;

    let GW = FLUID_TIERS[fluidTier].gw;
    let GH = 108;
    let N = GW * GH;
    let u = new Float32Array(N);
    let v = new Float32Array(N);
    let u0 = new Float32Array(N);
    let v0 = new Float32Array(N);
    let dens = new Float32Array(N);
    let dens0 = new Float32Array(N);
    let curl = new Float32Array(N);
    let div = new Float32Array(N);
    let pres = new Float32Array(N);
    let imgData = null;

    function allocGrid() {
        GW = FLUID_TIERS[fluidTier].gw;
        GH = Math.max(54, Math.min(128, Math.round(GW * (vh / Math.max(1, vw)))));
        N = GW * GH;
        fluidCanvas.width = GW;
        fluidCanvas.height = GH;
        imgData = fluidCtx.createImageData(GW, GH);
        u = new Float32Array(N);
        v = new Float32Array(N);
        u0 = new Float32Array(N);
        v0 = new Float32Array(N);
        dens = new Float32Array(N);
        dens0 = new Float32Array(N);
        curl = new Float32Array(N);
        div = new Float32Array(N);
        pres = new Float32Array(N);
    }

    function resize() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(vw * dpr);
        canvas.height = Math.round(vh * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        allocGrid();
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const embers = [];     // Fine ink-dust motes that coalesce back as characters reform
    const heroAshes = [];  // Smooth ash-factor tweens for .ink-hero-title .ink-char

    let rafId = 0;
    let lastTs = 0;
    let simClock = 0;
    let prevX = null;
    let prevY = null;
    let smoothVx = 1;
    let smoothVy = 0;
    let lastHitTs = 0;

    function ensureLoop() {
        if (!rafId) {
            lastTs = 0;
            rafId = requestAnimationFrame(tick);
        }
    }

    function parseRgb(cssColor) {
        const m = String(cssColor || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
        if (m) return `${m[1]}, ${m[2]}, ${m[3]}`;
        return document.body.classList.contains('dark-theme') ? '242, 238, 230' : '22, 25, 31';
    }

    // Inject organic turbulent smoke & directional velocity into the Eulerian fluid field
    function splatFluid(gx, gy, fx, fy, amount, radius) {
        const rCeil = Math.ceil(radius * 1.4);
        const cx = Math.round(gx);
        const cy = Math.round(gy);
        const r2 = radius * radius;
        for (let oy = -rCeil; oy <= rCeil; oy++) {
            const j = cy + oy;
            if (j < 2 || j >= GH - 2) continue;
            const rowOff = j * GW;
            for (let ox = -rCeil; ox <= rCeil; ox++) {
                const i = cx + ox;
                if (i < 2 || i >= GW - 2) continue;
                const d2 = ox * ox + oy * oy;
                if (d2 > r2 * 1.9) continue;
                // Organic anisotropic wave breaks circular symmetry immediately
                const noise = 0.62 + 0.38 * Math.sin(i * 0.68 + simClock * 5.2 + j * 0.31) * Math.cos(j * 0.61 - simClock * 4.1);
                const w = Math.exp(-d2 / Math.max(0.5, r2)) * noise;
                const idx = rowOff + i;
                u[idx] += fx * w;
                v[idx] += fy * w;
                dens[idx] = Math.min(2.4, dens[idx] + amount * w);
            }
        }
    }

    // Continuously inject breath plume along the swept cursor segment (zero dotted circles)
    function injectBreathSegment(x0, y0, x1, y1, dirX, dirY, speed) {
        const gx0 = (x0 / vw) * GW;
        const gy0 = (y0 / vh) * GH;
        const gx1 = (x1 / vw) * GW;
        const gy1 = (y1 / vh) * GH;
        const gDist = Math.hypot(gx1 - gx0, gy1 - gy0);
        const steps = Math.max(1, Math.min(18, Math.ceil(gDist / 0.65)));
        const forceMag = Math.min(34, 8 + speed * 0.85);
        const densPerStep = Math.min(0.46, (0.20 + speed * 0.008) / Math.sqrt(steps));
        const perpX = -dirY;
        const perpY = dirX;

        for (let s = 0; s <= steps; s++) {
            const t = steps > 0 ? s / steps : 1;
            const gx = gx0 + (gx1 - gx0) * t;
            const gy = gy0 + (gy1 - gy0) * t;
            // Subtle alternating shear swirl creates natural curling exhale eddies
            const shear = Math.sin(simClock * 9.5 + s * 0.9) * forceMag * 0.32;
            const fx = dirX * forceMag + perpX * shear;
            const fy = dirY * forceMag + perpY * shear - 1.4;
            splatFluid(gx, gy, fx, fy, densPerStep * 1.12, 1.85);
        }
        ensureLoop();
    }

    function stepFluid(dt) {
        const stepDt = Math.min(0.032, dt);
        const w = GW;
        const h = GH;

        // 1. Compute curl (vorticity) & apply Vorticity Confinement for realistic curling smoke tendrils
        for (let j = 1; j < h - 1; j++) {
            const r = j * w;
            for (let i = 1; i < w - 1; i++) {
                const idx = r + i;
                curl[idx] = 0.5 * ((v[idx + 1] - v[idx - 1]) - (u[idx + w] - u[idx - w]));
            }
        }

        const vortStrength = 30.0;
        for (let j = 2; j < h - 2; j++) {
            const r = j * w;
            for (let i = 2; i < w - 2; i++) {
                const idx = r + i;
                const dwdx = 0.5 * (Math.abs(curl[idx + 1]) - Math.abs(curl[idx - 1]));
                const dwdy = 0.5 * (Math.abs(curl[idx + w]) - Math.abs(curl[idx - w]));
                const len = Math.hypot(dwdx, dwdy) + 1e-5;
                const nx = dwdx / len;
                const ny = dwdy / len;
                const c = curl[idx];
                u[idx] += stepDt * vortStrength * (ny * c);
                v[idx] += stepDt * vortStrength * (-nx * c);
                // Gentle thermal buoyancy lifts warm breath upward
                if (dens[idx] > 0.004) {
                    v[idx] -= dens[idx] * 2.1 * stepDt;
                }
            }
        }

        // 2. Pressure projection (enforce incompressible divergence-free swirls)
        for (let j = 1; j < h - 1; j++) {
            const r = j * w;
            for (let i = 1; i < w - 1; i++) {
                const idx = r + i;
                div[idx] = -0.5 * (u[idx + 1] - u[idx - 1] + v[idx + w] - v[idx - w]);
                pres[idx] = 0;
            }
        }
        const pressIters = FLUID_TIERS[fluidTier].iters;
        for (let iter = 0; iter < pressIters; iter++) {
            for (let j = 1; j < h - 1; j++) {
                const r = j * w;
                for (let i = 1; i < w - 1; i++) {
                    const idx = r + i;
                    pres[idx] = (div[idx] + pres[idx - 1] + pres[idx + 1] + pres[idx - w] + pres[idx + w]) * 0.25;
                }
            }
        }
        for (let j = 1; j < h - 1; j++) {
            const r = j * w;
            for (let i = 1; i < w - 1; i++) {
                const idx = r + i;
                u[idx] -= 0.5 * (pres[idx + 1] - pres[idx - 1]);
                v[idx] -= 0.5 * (pres[idx + w] - pres[idx - w]);
            }
        }

        // 3. Semi-Lagrangian advection of velocity (u, v) and smoke density (dens)
        u0.set(u);
        v0.set(v);
        dens0.set(dens);

        const advScale = stepDt * 3.4;
        const velDecay = Math.pow(0.24, stepDt);
        const densDecay = Math.pow(0.19, stepDt);
        let maxD = 0;

        for (let j = 1; j < h - 1; j++) {
            const r = j * w;
            for (let i = 1; i < w - 1; i++) {
                const idx = r + i;
                let x = i - u0[idx] * advScale;
                let y = j - v0[idx] * advScale;
                if (x < 0.5) x = 0.5; else if (x > w - 1.5) x = w - 1.5;
                if (y < 0.5) y = 0.5; else if (y > h - 1.5) y = h - 1.5;

                const i0 = x | 0;
                const j0 = y | 0;
                const sx = x - i0;
                const sy = y - j0;
                const isx = 1 - sx;
                const isy = 1 - sy;

                const row0 = j0 * w + i0;
                const row1 = row0 + w;

                u[idx] = (isy * (isx * u0[row0] + sx * u0[row0 + 1]) + sy * (isx * u0[row1] + sx * u0[row1 + 1])) * velDecay;
                v[idx] = (isy * (isx * v0[row0] + sx * v0[row0 + 1]) + sy * (isx * v0[row1] + sx * v0[row1 + 1])) * velDecay;

                // Minimal neighbor diffusion preserves crisp curling smoke tendrils
                const advD = isy * (isx * dens0[row0] + sx * dens0[row0 + 1]) + sy * (isx * dens0[row1] + sx * dens0[row1 + 1]);
                const avgNbr = (dens0[idx - 1] + dens0[idx + 1] + dens0[idx - w] + dens0[idx + w]) * 0.25;
                const dVal = (advD * 0.97 + avgNbr * 0.03) * densDecay;
                dens[idx] = dVal > 0.0008 ? dVal : 0;
                if (dVal > maxD) maxD = dVal;
            }
        }

        // Clear outer boundary cells cleanly
        for (let i = 0; i < w; i++) {
            dens[i] = 0;
            dens[(h - 1) * w + i] = 0;
            u[i] = 0; v[i] = 0;
            u[(h - 1) * w + i] = 0; v[(h - 1) * w + i] = 0;
        }
        for (let j = 0; j < h; j++) {
            dens[j * w] = 0;
            dens[j * w + w - 1] = 0;
            u[j * w] = 0; v[j * w] = 0;
            u[j * w + w - 1] = 0; v[j * w + w - 1] = 0;
        }

        return maxD;
    }

    function renderFluidSmoke(isDark) {
        const data = imgData.data;
        // Radiant, non-gloomy dual-tone iridescent fluid mist:
        // Light mode: Sunlit Dawn Apricot-Gold -> Warm Cinnabar Coral, with subtle Celadon swirl highlights
        // Dark mode: Aurora Teal-Mint -> Starlight Amber Gold, with subtle Vermilion swirl highlights
        const baseR = isDark ? 72 : 236;
        const baseG = isDark ? 214 : 172;
        const baseB = isDark ? 194 : 96;
        const coreR = isDark ? 250 : 218;
        const coreG = isDark ? 196 : 98;
        const coreB = isDark ? 98 : 60;
        const swirlR = isDark ? 244 : 44;
        const swirlG = isDark ? 120 : 158;
        const swirlB = isDark ? 86 : 140;
        const maxAlpha = isDark ? 0.42 : 0.38;

        for (let i = 0; i < N; i++) {
            const d = dens[i];
            const p = i << 2;
            if (d <= 0.002) {
                data[p + 3] = 0;
                continue;
            }
            const t = d < 1 ? d : 1;
            const smooth = t * t * (3 - 2 * t);
            const vort = Math.min(1, Math.abs(curl[i]) * 0.14) * 0.28;
            const alpha = Math.min(1, Math.pow(t, 0.76)) * maxAlpha;
            const r0 = baseR + (coreR - baseR) * smooth;
            const g0 = baseG + (coreG - baseG) * smooth;
            const b0 = baseB + (coreB - baseB) * smooth;
            data[p] = (r0 + (swirlR - r0) * vort) | 0;
            data[p + 1] = (g0 + (swirlG - g0) * vort) | 0;
            data[p + 2] = (b0 + (swirlB - b0) * vort) | 0;
            data[p + 3] = (alpha * 255) | 0;
        }

        fluidCtx.putImageData(imgData, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (FLUID_TIERS[fluidTier].blur) ctx.filter = 'blur(1.4px)';
        ctx.drawImage(fluidCanvas, 0, 0, vw, vh);
        ctx.restore();
    }

    function scatterChar(span, dirX, dirY, speed) {
        const now = performance.now();
        if (span._windBusy || (span._windCooldown && now < span._windCooldown)) return;
        const rect = span.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        span._windBusy = true;
        const rgb = parseRgb(getComputedStyle(span).color);
        const burst = Math.min(1.5, Math.max(0.75, speed / 12));
        const dx = dirX * (22 + Math.random() * 20) * burst + (Math.random() - 0.5) * 12;
        const dy = dirY * (16 + Math.random() * 16) * burst - 10 - Math.random() * 10;
        const rot = (dirX >= 0 ? 1 : -1) * (10 + Math.random() * 20);
        const isHeroInk = Boolean(span.closest('.ink-hero-title'));

        // Dissolve the character directly into the live Navier-Stokes smoke field!
        const gcx = ((rect.left + rect.width * 0.5) / vw) * GW;
        const gcy = ((rect.top + rect.height * 0.5) / vh) * GH;
        splatFluid(gcx, gcy, dirX * (16 * burst), dirY * (16 * burst) - 3, 0.95, 2.5);

        // Plus ultra-fine ash grains carried by the exact fluid velocity field & condensing back
        const count = Math.min(10, Math.max(5, Math.round((rect.width * rect.height) / 52)));
        const holdSec = 0.88 + Math.random() * 0.24;
        const reformSec = 0.46;

        for (let i = 0; i < count; i++) {
            if (embers.length > 260) break;
            const ox = rect.left + Math.random() * rect.width;
            const oy = rect.top + Math.random() * rect.height;
            embers.push({
                x: ox,
                y: oy,
                ox,
                oy,
                vx: dirX * (38 + Math.random() * 68) * burst + (Math.random() - 0.5) * 26,
                vy: dirY * (34 + Math.random() * 60) * burst - 14 - Math.random() * 18,
                r: 0.75 + Math.random() * 1.15,
                rgb,
                life: 0,
                scatterDur: holdSec * (0.72 + Math.random() * 0.22),
                totalDur: holdSec + reformSec,
                returnHome: i % 2 === 0,
                phase: Math.random() * Math.PI * 2
            });
        }

        if (isHeroInk) {
            span._ashDx = dx;
            span._ashDy = dy;
            span._ashRot = rot;
            heroAshes.push({ el: span, elapsed: 0, outDur: 0.22, holdDur: holdSec, inDur: reformSec });
        } else {
            span.style.setProperty('--wx', `${dx.toFixed(1)}px`);
            span.style.setProperty('--wy', `${dy.toFixed(1)}px`);
            span.style.setProperty('--wrot', `${rot.toFixed(1)}deg`);
            span.classList.remove('wind-reform');
            span.classList.add('wind-ash');

            setTimeout(() => {
                if (!span.isConnected) return;
                span.classList.remove('wind-ash');
                span.classList.add('wind-reform');
                setTimeout(() => {
                    if (!span.isConnected) return;
                    span.classList.remove('wind-reform');
                    span._windBusy = false;
                    span._windCooldown = performance.now() + 360;
                }, Math.round(reformSec * 1000) + 80);
            }, Math.round(holdSec * 1000));
        }

        ensureLoop();
    }

    function probeAndScatterText(cx, cy, dirX, dirY, speed) {
        const hitHosts = new Set();
        const probes = [
            [cx, cy],
            [cx + 18, cy],
            [cx - 18, cy],
            [cx, cy + 14],
            [cx, cy - 14]
        ];
        for (const [px, py] of probes) {
            if (px < 0 || py < 0 || px > vw || py > vh) continue;
            const el = document.elementFromPoint(px, py);
            if (!el) continue;
            const host = el.closest('[data-wind-text], .ink-title');
            if (host) hitHosts.add(host);
        }
        if (!hitHosts.size) return;

        const radius = 42;
        hitHosts.forEach(host => {
            const chars = host.querySelectorAll('.wind-ch, .ink-char');
            for (let i = 0; i < chars.length; i++) {
                const sp = chars[i];
                if (sp._windBusy) continue;
                const r = sp.getBoundingClientRect();
                if (!r.width || !r.height) continue;
                const mx = r.left + r.width * 0.5;
                const my = r.top + r.height * 0.5;
                if (Math.hypot(mx - cx, my - cy) <= radius) {
                    scatterChar(sp, dirX, dirY, speed);
                }
            }
        });
    }

    function tick(ts) {
        if (document.hidden) {
            rafId = 0;
            return;
        }
        if (!lastTs) lastTs = ts;
        const frameMs = ts - lastTs;
        const dt = Math.min(0.05, Math.max(0.001, frameMs / 1000));
        lastTs = ts;
        simClock += dt;

        // Adaptive frame-rate monitor: smoothly downscale fluid grid on sustained <42fps frames
        if (frameMs > 0 && frameMs < 120) {
            avgFrameMs = avgFrameMs * 0.9 + frameMs * 0.1;
            GameVersePerf.avgFrameMs = Number(avgFrameMs.toFixed(1));
            if (avgFrameMs > 24 && fluidTier > 0) {
                slowFrames++;
                if (slowFrames >= 25) {
                    fluidTier--;
                    GameVersePerf.fluidTier = fluidTier;
                    slowFrames = 0;
                    allocGrid();
                }
            } else {
                slowFrames = Math.max(0, slowFrames - 1);
            }
        }

        ctx.clearRect(0, 0, vw, vh);
        const isDark = document.body.classList.contains('dark-theme');

        // 1. Advance & render continuous 2D Navier-Stokes volumetric smoke field
        const maxD = stepFluid(dt);
        if (maxD > 0.002) {
            renderFluidSmoke(isDark);
        }

        // 2. Fine ash motes advected gently by the live fluid field & condensing back
        for (let i = embers.length - 1; i >= 0; i--) {
            const e = embers[i];
            e.life += dt;
            if (e.life >= e.totalDur) {
                embers.splice(i, 1);
                continue;
            }
            let alpha = 0;
            let drawR = e.r;
            if (e.life < e.scatterDur) {
                const p = e.life / e.scatterDur;
                const gi = Math.max(1, Math.min(GW - 2, ((e.x / vw) * GW) | 0));
                const gj = Math.max(1, Math.min(GH - 2, ((e.y / vh) * GH) | 0));
                const fIdx = gj * GW + gi;
                const drag = Math.pow(0.18, dt);
                e.vx = e.vx * drag + u[fIdx] * 14 * dt;
                e.vy = e.vy * drag + v[fIdx] * 14 * dt;
                e.x += e.vx * dt;
                e.y += e.vy * dt;
                alpha = (1 - p * 0.74) * 0.72;
                drawR = e.r * (1 - p * 0.3);
            } else if (e.returnHome) {
                const p = (e.life - e.scatterDur) / Math.max(0.05, e.totalDur - e.scatterDur);
                const pull = 1 - Math.exp(-9.5 * dt);
                e.x += (e.ox - e.x) * pull;
                e.y += (e.oy - e.y) * pull;
                alpha = Math.sin(p * Math.PI) * 0.68;
                drawR = e.r * (0.65 + 0.35 * (1 - p));
            } else {
                const p = (e.life - e.scatterDur) / Math.max(0.05, e.totalDur - e.scatterDur);
                e.x += e.vx * dt * 0.25;
                e.y += (e.vy * 0.25 - 10) * dt;
                alpha = Math.max(0, (1 - p) * 0.2);
                drawR = e.r * 0.5;
            }

            if (alpha > 0.015) {
                ctx.fillStyle = `rgba(${e.rgb}, ${alpha.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(e.x, e.y, Math.max(0.4, drawR), 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // 3. Advance hero calligraphic .ink-char ash & reassembly tweens
        for (let i = heroAshes.length - 1; i >= 0; i--) {
            const h = heroAshes[i];
            h.elapsed += dt;
            if (!h.el.isConnected) {
                heroAshes.splice(i, 1);
                continue;
            }
            if (h.elapsed < h.outDur) {
                const p = h.elapsed / h.outDur;
                h.el._ashFactor = p * p;
            } else if (h.elapsed < h.outDur + h.holdDur) {
                h.el._ashFactor = 1;
            } else if (h.elapsed < h.outDur + h.holdDur + h.inDur) {
                const p = (h.elapsed - h.outDur - h.holdDur) / h.inDur;
                h.el._ashFactor = 1 - (1 - Math.pow(1 - p, 3));
            } else {
                h.el._ashFactor = 0;
                h.el._windBusy = false;
                h.el._windCooldown = performance.now() + 360;
                heroAshes.splice(i, 1);
            }
        }

        if (maxD > 0.0025 || embers.length || heroAshes.length) {
            rafId = requestAnimationFrame(tick);
        } else {
            ctx.clearRect(0, 0, vw, vh);
            rafId = 0;
        }
    }

    window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        if (e.target && e.target.tagName === 'CANVAS') return;
        const cx = e.clientX;
        const cy = e.clientY;
        const now = performance.now();

        if (prevX == null) {
            prevX = cx;
            prevY = cy;
            return;
        }
        const x0 = prevX;
        const y0 = prevY;
        const dx = cx - x0;
        const dy = cy - y0;
        const dist = Math.hypot(dx, dy);
        prevX = cx;
        prevY = cy;
        if (dist < 1.0) return;

        const nx = dx / dist;
        const ny = dy / dist;
        smoothVx = smoothVx * 0.52 + nx * 0.48;
        smoothVy = smoothVy * 0.52 + ny * 0.48;
        const norm = Math.hypot(smoothVx, smoothVy) || 1;
        const dirX = smoothVx / norm;
        const dirY = smoothVy / norm;

        injectBreathSegment(x0, y0, cx, cy, dirX, dirY, dist);

        if (now - lastHitTs >= 24) {
            lastHitTs = now;
            probeAndScatterText(cx, cy, dirX, dirY, dist);
        }
    }, { passive: true });

    cursorBreathController = { prepareWindTextNodes, injectBreathSegment };
    return cursorBreathController;
}

// Update page language based on selected language
function updatePageLanguage(lang) {
    document.documentElement.lang = lang;
    updateThemeControl(document.body.classList.contains('dark-theme'));
    ensureGlobalSoundToggle();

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
    prepareWindTextNodes();
    initCursorBreathEffect();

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
        if (!visible || document.hidden) {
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
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        } else if (!document.hidden && visible && !rafId) {
            lastTs = 0;
            rafId = requestAnimationFrame(tick);
        }
    });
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

    const passportBtn = document.getElementById('gv-passport-btn');
    if (passportBtn) {
        passportBtn.addEventListener('click', () => {
            if (window.GameVerse && window.GameVerse.poster) {
                window.GameVerse.poster.openPassport();
            }
        });
    }
});

// =========================================================================
// Zero-Backend Studio Record Seal Poster Generator (Xuan Paper & Obsidian)
// =========================================================================
(function initGameVersePosterEngine() {
    let modalEl = null;
    let previewImg = null;
    let titleEl = null;
    let feedbackEl = null;
    let paperBtn = null;
    let obsidianBtn = null;
    let dlBtn = null;
    let copyBtn = null;
    let activePayload = null;
    let activeStyle = 'paper'; // 'paper' | 'obsidian'
    let currentCanvas = null;

    function trText(key, zhFallback, enFallback) {
        const lang = typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'en';
        const dict = typeof getTranslationsForLang === 'function' ? getTranslationsForLang(lang) : {};
        return dict[key] || (lang === 'zh' ? zhFallback : enFallback);
    }

    function formatDateStamp() {
        const d = new Date();
        return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    }

    function drawRoundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
        else {
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + r);
            ctx.lineTo(x + w, y + h - r);
            ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            ctx.lineTo(x + r, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
        }
    }

    function renderPosterCanvas(payload, style) {
        const W = 1080;
        const H = 1350;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        const isDark = style === 'obsidian';
        const lang = typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'zh';

        // 1. Archival Paper or Matte Obsidian Ground
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        if (isDark) {
            bgGrad.addColorStop(0, '#171b24');
            bgGrad.addColorStop(0.55, '#11141c');
            bgGrad.addColorStop(1, '#0b0e14');
        } else {
            bgGrad.addColorStop(0, '#faf6ee');
            bgGrad.addColorStop(0.55, '#f3ede1');
            bgGrad.addColorStop(1, '#eae2d2');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Ambient radial warmth
        const glow = ctx.createRadialGradient(W * 0.78, H * 0.22, 30, W * 0.78, H * 0.22, 540);
        glow.addColorStop(0, isDark ? 'rgba(235, 90, 56, 0.16)' : 'rgba(214, 66, 34, 0.08)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        // Fine editorial micro-dot grid
        ctx.fillStyle = isDark ? 'rgba(242, 238, 230, 0.055)' : 'rgba(19, 21, 25, 0.065)';
        for (let y = 76; y < H - 70; y += 36) {
            for (let x = 76; x < W - 70; x += 36) {
                ctx.fillRect(x, y, 2, 2);
            }
        }

        const ink = isDark ? '#f4f0e8' : '#151820';
        const muted = isDark ? '#9aa3b2' : '#5f6775';
        const gold = isDark ? '#f6d378' : '#9c6a17';
        const sealCol = isDark ? '#eb5a38' : '#c8391d';
        const borderStrong = isDark ? 'rgba(255, 248, 232, 0.18)' : 'rgba(19, 21, 25, 0.22)';
        const borderSoft = isDark ? 'rgba(255, 248, 232, 0.09)' : 'rgba(19, 21, 25, 0.10)';
        const cardFill = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.62)';

        // 2. Double Editorial Frame + Corner Registration Marks
        ctx.strokeStyle = borderStrong;
        ctx.lineWidth = 2.5;
        drawRoundRect(ctx, 44, 44, W - 88, H - 88, 24);
        ctx.stroke();

        ctx.strokeStyle = borderSoft;
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, 60, 60, W - 120, H - 120, 16);
        ctx.stroke();

        // 3. Header Studio Brand & Date
        ctx.fillStyle = sealCol;
        drawRoundRect(ctx, 98, 108, 18, 18, 4);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('GAMEVERSE', 130, 118);

        ctx.fillStyle = muted;
        ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(formatDateStamp(), W - 98, 118);

        // Top hairline divider
        ctx.strokeStyle = borderSoft;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(98, 160);
        ctx.lineTo(W - 98, 160);
        ctx.stroke();

        // 4. Kicker Pill + Headline + Carved Vermilion Seal Stamp
        const kickerText = String(payload.kicker || 'STUDIO RECORD').toUpperCase();
        ctx.font = '700 22px ui-monospace, system-ui, "Microsoft YaHei", sans-serif';
        const kickerW = Math.min(680, ctx.measureText(kickerText).width + 44);
        ctx.fillStyle = isDark ? 'rgba(246, 211, 120, 0.14)' : 'rgba(19, 21, 25, 0.07)';
        drawRoundRect(ctx, 98, 200, kickerW, 46, 23);
        ctx.fill();
        ctx.fillStyle = gold;
        ctx.textAlign = 'left';
        ctx.fillText(kickerText, 120, 224);

        // Game / Record Title
        ctx.fillStyle = ink;
        ctx.font = '800 66px "Noto Serif SC", "Songti SC", "Microsoft YaHei", serif';
        ctx.fillText(String(payload.title || 'GameVerse'), 98, 318);

        if (payload.subtitle) {
            ctx.fillStyle = muted;
            ctx.font = '600 28px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.fillText(String(payload.subtitle), 98, 382);
        }

        // Authentic Carved Square Vermilion Seal Stamp (top-right of hero block)
        ctx.save();
        ctx.translate(W - 186, 304);
        ctx.rotate(-0.085);
        ctx.fillStyle = isDark ? 'rgba(235, 90, 56, 0.14)' : 'rgba(200, 57, 29, 0.08)';
        drawRoundRect(ctx, -74, -74, 148, 148, 16);
        ctx.fill();
        ctx.strokeStyle = sealCol;
        ctx.lineWidth = 6;
        drawRoundRect(ctx, -74, -74, 148, 148, 16);
        ctx.stroke();
        ctx.lineWidth = 2;
        drawRoundRect(ctx, -62, -62, 124, 124, 10);
        ctx.stroke();
        const sealChar = String(payload.seal || '游').slice(0, 2);
        ctx.fillStyle = sealCol;
        ctx.font = sealChar.length > 1
            ? '900 54px "Ma Shan Zheng", "Noto Serif SC", serif'
            : '900 76px "Ma Shan Zheng", "Noto Serif SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sealChar, 0, 4);
        ctx.restore();

        // 5. Primary Hero Score / Metric Showcase Panel
        const heroY = 440;
        const heroH = 224;
        ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.05)' : '#151820';
        drawRoundRect(ctx, 98, heroY, W - 196, heroH, 22);
        ctx.fill();
        ctx.strokeStyle = isDark ? 'rgba(246, 211, 120, 0.34)' : 'rgba(19, 21, 25, 0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#9aa3b2';
        ctx.font = '700 22px ui-monospace, system-ui, "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(String(payload.heroLabel || (lang === 'zh' ? '核心战绩' : 'HIGHLIGHT')), 140, heroY + 52);

        ctx.fillStyle = '#faf6ee';
        ctx.font = '900 94px ui-monospace, SFMono-Regular, system-ui, sans-serif';
        ctx.fillText(String(payload.heroValue || '0'), 138, heroY + 144);

        if (payload.heroUnit) {
            ctx.fillStyle = '#f6d378';
            ctx.font = '800 30px ui-monospace, system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(String(payload.heroUnit), W - 140, heroY + 150);
        }

        // 6. Structured Telemetry Ledger (3-col or 2x4 Passport Grid)
        const stats = Array.isArray(payload.stats) ? payload.stats : [];
        const isGrid8 = stats.length > 4;
        const cols = isGrid8 ? 2 : Math.max(1, Math.min(3, stats.length));
        const gap = 22;
        const areaW = W - 196;
        const cellW = (areaW - gap * (cols - 1)) / cols;
        const cellH = isGrid8 ? 96 : 146;
        const gridTop = 700;

        stats.slice(0, isGrid8 ? 8 : 6).forEach((st, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const cx = 98 + col * (cellW + gap);
            const cy = gridTop + row * (cellH + gap);

            ctx.fillStyle = cardFill;
            drawRoundRect(ctx, cx, cy, cellW, cellH, 16);
            ctx.fill();
            ctx.strokeStyle = st.accent ? sealCol : borderSoft;
            ctx.lineWidth = st.accent ? 2 : 1.5;
            ctx.stroke();

            ctx.fillStyle = muted;
            ctx.font = isGrid8
                ? '700 20px system-ui, "Microsoft YaHei", sans-serif'
                : '700 22px system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(String(st.label || ''), cx + 26, cy + (isGrid8 ? 32 : 42));

            ctx.fillStyle = st.accent ? sealCol : ink;
            ctx.font = isGrid8
                ? '800 28px ui-monospace, system-ui, "Microsoft YaHei", sans-serif'
                : '800 40px ui-monospace, system-ui, "Microsoft YaHei", sans-serif';
            ctx.fillText(String(st.value || '—'), cx + 26, cy + (isGrid8 ? 68 : 98));
        });

        // 7. Highlight Strip / Note Pill (only when 1-row stats leave generous editorial space)
        if (payload.note && !isGrid8) {
            const rowsUsed = Math.ceil(Math.min(6, stats.length) / cols);
            const noteY = gridTop + rowsUsed * (cellH + gap) + 18;
            if (noteY < H - 220) {
                ctx.fillStyle = cardFill;
                drawRoundRect(ctx, 98, noteY, areaW, 88, 16);
                ctx.fill();
                ctx.strokeStyle = borderSoft;
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.fillStyle = ink;
                ctx.font = '600 24px system-ui, "Microsoft YaHei", sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(String(payload.note).slice(0, 48), W * 0.5, noteY + 45);
            }
        }

        // 8. Colophon Footer
        ctx.strokeStyle = borderSoft;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(98, H - 152);
        ctx.lineTo(W - 98, H - 152);
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = '700 26px "Noto Serif SC", "Microsoft YaHei", serif';
        ctx.textAlign = 'left';
        ctx.fillText(lang === 'zh' ? '方寸之间 · 自成一局' : 'Open a Tab · Play a Round', 98, H - 106);

        ctx.fillStyle = muted;
        ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'right';
        ctx.fillText('kaid666666.github.io/gameverse-mini-hub', W - 98, H - 106);

        return canvas;
    }

    function ensureModal() {
        if (modalEl) return;
        modalEl = document.createElement('div');
        modalEl.id = 'gv-poster-modal';
        modalEl.className = 'gv-poster-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-modal', 'true');
        modalEl.setAttribute('aria-hidden', 'true');
        modalEl.innerHTML = `
            <div class="gv-poster-dialog">
                <div class="gv-poster-head">
                    <span class="gv-poster-title" id="gv-poster-title"></span>
                    <button type="button" class="gv-poster-close" id="gv-poster-close" aria-label="Close">×</button>
                </div>
                <div class="gv-poster-themes" role="group">
                    <button type="button" class="gv-poster-theme-btn active" id="gv-poster-paper"></button>
                    <button type="button" class="gv-poster-theme-btn" id="gv-poster-obsidian"></button>
                </div>
                <div class="gv-poster-stage">
                    <img class="gv-poster-preview" id="gv-poster-preview" alt="GameVerse record card preview">
                </div>
                <div class="gv-poster-actions">
                    <button type="button" class="btn gv-poster-dl" id="gv-poster-dl"></button>
                    <button type="button" class="btn gv-poster-copy" id="gv-poster-copy"></button>
                </div>
                <div class="gv-poster-feedback" id="gv-poster-feedback" role="status" aria-live="polite"></div>
            </div>
        `;
        document.body.appendChild(modalEl);

        previewImg = modalEl.querySelector('#gv-poster-preview');
        titleEl = modalEl.querySelector('#gv-poster-title');
        feedbackEl = modalEl.querySelector('#gv-poster-feedback');
        paperBtn = modalEl.querySelector('#gv-poster-paper');
        obsidianBtn = modalEl.querySelector('#gv-poster-obsidian');
        dlBtn = modalEl.querySelector('#gv-poster-dl');
        copyBtn = modalEl.querySelector('#gv-poster-copy');

        const close = () => {
            modalEl.classList.remove('is-open');
            modalEl.setAttribute('aria-hidden', 'true');
        };

        modalEl.querySelector('#gv-poster-close').addEventListener('click', close);
        modalEl.addEventListener('click', (e) => {
            if (e.target === modalEl) close();
        });
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modalEl.classList.contains('is-open')) close();
        });

        paperBtn.addEventListener('click', () => {
            activeStyle = 'paper';
            refreshPosterPreview();
        });
        obsidianBtn.addEventListener('click', () => {
            activeStyle = 'obsidian';
            refreshPosterPreview();
        });

        dlBtn.addEventListener('click', () => {
            if (!currentCanvas) return;
            const slug = (activePayload && activePayload.slug) ? activePayload.slug : 'record';
            const link = document.createElement('a');
            link.download = `gameverse-${slug}-${formatDateStamp().replace(/\./g, '-')}.png`;
            link.href = currentCanvas.toDataURL('image/png');
            link.click();
            GameVerseAudio.playVictory();
            feedbackEl.textContent = trText('posterSaved', '已导出高清战绩海报 PNG', 'High-res PNG downloaded');
        });

        copyBtn.addEventListener('click', async () => {
            if (!currentCanvas) return;
            try {
                if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('no-clipboard-item');
                const blob = await new Promise(resolve => currentCanvas.toBlob(resolve, 'image/png'));
                if (!blob) throw new Error('no-blob');
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                GameVerseAudio.playClick();
                feedbackEl.textContent = trText('posterCopied', '战绩海报已复制到剪贴板', 'Record card copied to clipboard');
            } catch (_) {
                feedbackEl.textContent = trText('posterCopyFallback', '当前浏览器不支持直接复制图片，请点击左侧下载 PNG', 'Image clipboard unavailable — use Download PNG');
            }
        });
    }

    function refreshPosterPreview() {
        if (!activePayload) return;
        ensureModal();
        titleEl.textContent = trText('posterModalTitle', '战绩印章海报', 'Studio Record Card');
        paperBtn.textContent = trText('posterThemePaper', '宣纸典藏', 'Xuan Paper');
        obsidianBtn.textContent = trText('posterThemeObsidian', '曜石流金', 'Obsidian Gold');
        dlBtn.textContent = trText('posterDownload', '下载高清 PNG', 'Download PNG');
        copyBtn.textContent = trText('posterCopy', '复制图片', 'Copy Image');
        paperBtn.classList.toggle('active', activeStyle === 'paper');
        obsidianBtn.classList.toggle('active', activeStyle === 'obsidian');

        currentCanvas = renderPosterCanvas(activePayload, activeStyle);
        previewImg.src = currentCanvas.toDataURL('image/png');
    }

    function open(payload) {
        activePayload = payload || {};
        activeStyle = document.body.classList.contains('dark-theme') ? 'obsidian' : 'paper';
        ensureModal();
        feedbackEl.textContent = '';
        refreshPosterPreview();
        modalEl.classList.add('is-open');
        modalEl.setAttribute('aria-hidden', 'false');
        GameVerseAudio.playClick();
    }

    function openPassport() {
        const lang = typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'zh';
        const stats = {
            platformer: readStoredNumber('platformerBestScore'),
            platformerStage: readStoredNumber('platformerBestStage'),
            platformerS: readStoredNumber('platformerSRanks'),
            gomoku: readStoredNumber('gomokuWins'),
            snake: readStoredNumber('snakeHighScore'),
            solitaire: readStoredNumber('solitaireWins'),
            g2048: readStoredNumber('g2048BestScore'),
            g2048Wins: readStoredNumber('g2048Wins'),
            flappy: readStoredNumber('flappyBestScore'),
            ttt: readStoredNumber('tttGamesPlayed'),
            memoryWins: readStoredNumber('memoryWins'),
            memoryMoves: readStoredNumber('memoryBestMoves')
        };
        const unlockedCount = [
            stats.platformer >= 300,
            stats.gomoku >= 1,
            stats.snake >= 10,
            stats.solitaire >= 1,
            stats.g2048 >= 2048 || stats.g2048Wins >= 1,
            stats.flappy >= 5,
            stats.ttt >= 5,
            stats.memoryWins >= 1
        ].filter(Boolean).length;

        open({
            slug: 'passport',
            kicker: lang === 'zh' ? 'GAMEVERSE · 全站战绩护照' : 'GAMEVERSE · STUDIO PASSPORT',
            title: lang === 'zh' ? '八游战绩印记' : 'Arcade Passport',
            subtitle: lang === 'zh' ? '本机实绩直出 · 零上传离线珍藏' : 'Local browser telemetry · Zero trackers',
            seal: unlockedCount >= 6 ? '尊' : '游',
            heroLabel: lang === 'zh' ? '成就达成进度' : 'MILESTONES UNLOCKED',
            heroValue: `${unlockedCount} / 8`,
            heroUnit: lang === 'zh' ? '款达标' : 'CLEARED',
            stats: [
                { label: lang === 'zh' ? '星光冲刺' : 'Starbound Sprint', value: stats.platformer ? `${stats.platformer}${stats.platformerS ? ` · S×${stats.platformerS}` : ''}` : '—', accent: stats.platformer >= 300 },
                { label: lang === 'zh' ? '弈道五子' : 'Gomoku', value: stats.gomoku ? (lang === 'zh' ? `${stats.gomoku} 胜` : `${stats.gomoku} Wins`) : '—', accent: stats.gomoku >= 1 },
                { label: lang === 'zh' ? '贪吃蛇' : 'Snake', value: stats.snake ? `${stats.snake}` : '—', accent: stats.snake >= 10 },
                { label: lang === 'zh' ? '经典接龙' : 'Solitaire', value: stats.solitaire ? (lang === 'zh' ? `${stats.solitaire} 通关` : `${stats.solitaire} Clears`) : '—', accent: stats.solitaire >= 1 },
                { label: lang === 'zh' ? '2048 矩阵' : '2048 Matrix', value: stats.g2048 ? `${stats.g2048}` : '—', accent: stats.g2048 >= 2048 || stats.g2048Wins >= 1 },
                { label: lang === 'zh' ? '翼影穿行' : 'Flappy Flight', value: stats.flappy ? `${stats.flappy}` : '—', accent: stats.flappy >= 5 },
                { label: lang === 'zh' ? '极简井字' : 'Tic-Tac-Toe', value: stats.ttt ? (lang === 'zh' ? `${stats.ttt} 局` : `${stats.ttt} Rds`) : '—', accent: stats.ttt >= 5 },
                { label: lang === 'zh' ? '记忆矩阵' : 'Memory Matrix', value: stats.memoryMoves ? (lang === 'zh' ? `${stats.memoryMoves} 步` : `${stats.memoryMoves}m`) : '—', accent: stats.memoryWins >= 1 }
            ]
        });
    }

    window.GameVerse.poster = { open, openPassport, renderPosterCanvas };
})();
