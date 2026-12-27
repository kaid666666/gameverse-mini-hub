// flappy-bird.js — Flappy Flight (翼影穿行)
// Cinematic 16:9 Twilight Silhouette Arcade · 120Hz Physics · 4-Act Dynamic Skies · Near-Miss Graze · Sky Ring Wind Aegis
(function () {
    'use strict';

    const canvas = document.getElementById('flappy-canvas');
    const statusEl = document.getElementById('flappy-status');
    const startBtn = document.getElementById('flappy-start');
    const newBtn = document.getElementById('flappy-new');
    const posterBtn = document.getElementById('flappy-poster');
    const modeZenithBtn = document.getElementById('flappy-mode-zenith');
    const modeGaleBtn = document.getElementById('flappy-mode-gale');
    const actEl = document.getElementById('flappy-act');
    const gatesEl = document.getElementById('flappy-gates');
    const grazeEl = document.getElementById('flappy-graze');
    const shieldEl = document.getElementById('flappy-shield');
    const scoreEl = document.getElementById('flappy-score');
    const bestEl = document.getElementById('flappy-best');

    const overOverlayEl = document.getElementById('flappy-over-overlay');
    const overKickerEl = document.getElementById('flappy-over-kicker');
    const overTitleEl = document.getElementById('flappy-over-title');
    const overSubEl = document.getElementById('flappy-over-sub');
    const overScoreEl = document.getElementById('flappy-over-score');
    const overGatesEl = document.getElementById('flappy-over-gates');
    const overGrazeEl = document.getElementById('flappy-over-graze');
    const overRetryBtn = document.getElementById('flappy-over-retry');
    const overPosterBtn = document.getElementById('flappy-over-poster');

    if (!canvas || !statusEl || !startBtn || !newBtn || !scoreEl || !bestEl) return;

    const W = 960;
    const H = 540;
    const GROUND_H = 48;
    const GROUND_Y = H - GROUND_H;
    const FIXED_DT = 1 / 120;

    const ctx = canvas.getContext('2d');
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const BEST_KEY = 'flappyBestScore';
    const MODE_KEY = 'flappyFlightMode';

    // =========================================================================
    // 1. Four-Act Celestial Sky Palettes (Smoothly Interpolated!)
    // =========================================================================
    const ACTS = [
        {
            id: 'dawn', minGates: 0,
            nameZh: '晨曦晴岚', nameEn: 'Dawn Mist',
            skyTop: [46, 94, 148], skyMid: [118, 168, 206], skyBot: [248, 208, 152],
            sunColor: [255, 246, 214], sunHalo: [255, 224, 156], sunY: 136,
            farMtn: [62, 102, 134], midMtn: [43, 82, 102], nearMtn: [26, 54, 68],
            monolithA: [28, 42, 62], monolithB: [48, 68, 96], trim: [244, 194, 102],
            starAlpha: 0.08, auroraAlpha: 0, lanternAlpha: 0, crescent: false
        },
        {
            id: 'dusk', minGates: 8,
            nameZh: '暮色霞光', nameEn: 'Amber Dusk',
            skyTop: [24, 30, 62], skyMid: [122, 60, 86], skyBot: [238, 142, 86],
            sunColor: [255, 226, 168], sunHalo: [248, 148, 86], sunY: 208,
            farMtn: [72, 42, 68], midMtn: [50, 28, 50], nearMtn: [26, 17, 34],
            monolithA: [24, 24, 42], monolithB: [48, 42, 68], trim: [248, 184, 92],
            starAlpha: 0.42, auroraAlpha: 0, lanternAlpha: 0.15, crescent: false
        },
        {
            id: 'aurora', minGates: 18,
            nameZh: '极光星夜', nameEn: 'Aurora Night',
            skyTop: [10, 18, 42], skyMid: [22, 46, 82], skyBot: [46, 92, 118],
            sunColor: [232, 246, 255], sunHalo: [103, 232, 249], sunY: 112,
            farMtn: [20, 44, 70], midMtn: [16, 36, 58], nearMtn: [11, 24, 40],
            monolithA: [18, 30, 48], monolithB: [36, 58, 86], trim: [103, 232, 249],
            starAlpha: 0.92, auroraAlpha: 1, lanternAlpha: 0, crescent: true
        },
        {
            id: 'crimson', minGates: 30,
            nameZh: '绯月穹顶', nameEn: 'Crimson Moon',
            skyTop: [24, 12, 34], skyMid: [96, 28, 52], skyBot: [212, 102, 74],
            sunColor: [255, 214, 170], sunHalo: [244, 96, 84], sunY: 152,
            farMtn: [58, 22, 42], midMtn: [40, 16, 30], nearMtn: [22, 10, 20],
            monolithA: [28, 16, 30], monolithB: [56, 30, 48], trim: [251, 146, 92],
            starAlpha: 0.85, auroraAlpha: 0.18, lanternAlpha: 1, crescent: true
        }
    ];

    function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function lerpRgb(a, b, t) {
        return `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`;
    }
    function lerpRgba(a, b, t, alpha) {
        return `rgba(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))}, ${alpha.toFixed(3)})`;
    }

    // =========================================================================
    // 2. Procedural Web Audio (Synced with Global GameVerse Mute Bus!)
    // =========================================================================
    const FlightAudio = (() => {
        let ctxA = null;
        function isMuted() {
            if (window.GameVerse && window.GameVerse.audio) return window.GameVerse.audio.isMuted();
            try { return localStorage.getItem('gameverseMuted') === '1'; } catch (_) { return false; }
        }
        function ensure() {
            if (isMuted()) return null;
            if (!ctxA) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                try { ctxA = new AC(); } catch (_) { return null; }
            }
            if (ctxA.state === 'suspended') ctxA.resume().catch(() => {});
            return ctxA;
        }
        function tone(f0, f1, dur, type, vol, delay) {
            const c = ensure();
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
        const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
        return {
            flap() { tone(240, 440, 0.09, 'triangle', 0.07); tone(380, 560, 0.06, 'sine', 0.035, 0.015); },
            gate(n) {
                const f = SCALE[(n || 0) % SCALE.length];
                tone(f, f * 1.02, 0.13, 'sine', 0.065);
            },
            graze(combo) {
                const f = SCALE[clamp((combo || 1) + 1, 0, SCALE.length - 1)];
                tone(f, f * 1.25, 0.14, 'triangle', 0.085);
                tone(f * 1.5, f * 2, 0.16, 'sine', 0.055, 0.025);
            },
            ring() {
                tone(659.25, 987.77, 0.16, 'sine', 0.085);
                tone(987.77, 1318.5, 0.18, 'triangle', 0.06, 0.04);
            },
            shieldReady() {
                [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone(n, n * 1.02, 0.2, 'sine', 0.075, i * 0.055));
            },
            shieldBreak() {
                tone(540, 160, 0.22, 'sawtooth', 0.08);
                tone(880, 320, 0.18, 'triangle', 0.07, 0.02);
            },
            actShift() {
                [392.0, 523.25, 659.25].forEach((n, i) => tone(n, n * 1.01, 0.3, 'sine', 0.06, i * 0.09));
            },
            crash() {
                tone(190, 68, 0.26, 'sawtooth', 0.095);
                tone(130, 52, 0.3, 'triangle', 0.08, 0.04);
            }
        };
    })();

    // =========================================================================
    // 3. Runtime State & Helpers
    // =========================================================================
    const BIRD_X = 248;
    const CORE_R = 12;
    const MONOLITH_W = 66;
    const GRAVITY = 1320;
    const FLAP_V = -415;
    const MAX_FALL_V = 540;

    let mode = localStorage.getItem(MODE_KEY) === 'gale' ? 'gale' : 'zenith';
    let running = false;
    let paused = false;
    let gameOver = false;

    let score = 0;
    let best = 0;
    let gatesPassed = 0;
    let grazeCount = 0;
    let grazeCombo = 0;
    let ringsThreaded = 0;
    let ringCharge = 0;     // 0..3; reaches 3 -> Wind Aegis Shield!
    let hasShield = false;
    let invulnTimer = 0;
    let isNewBestRun = false;

    let actIndex = 0;
    let actBlend = 0;       // continuous blend value 0..3
    let actBannerTimer = 0;
    let actBannerText = '';

    let birdY = H * 0.46;
    let birdV = 0;
    let birdPitch = 0;
    let wingPhase = 0;
    let flapPulse = 0;
    let ribbon = Array.from({ length: 9 }, (_, i) => ({ x: BIRD_X - i * 8, y: H * 0.46 }));

    let monoliths = [];
    let spawnDist = 0;
    let particles = [];
    let shockwaves = [];
    let floatTexts = [];
    let shootingStars = [];
    let ambientMotes = [];

    let worldTime = 0;
    let scrollDist = 0;
    let accumulator = 0;
    let lastTs = 0;
    let hitstopTimer = 0;
    let shakeTime = 0;
    let shakeMag = 0;
    let camImpulseX = 0;
    let camImpulseY = 0;

    const gpPrev = { flap: false, start: false };

    function getLang() {
        const stored = localStorage.getItem('language');
        const nav = (navigator.language || navigator.userLanguage || 'en').split('-')[0];
        const lang = stored || nav;
        return ['zh', 'en'].includes(lang) ? lang : 'en';
    }

    function trTable() {
        return typeof getTranslationsForLang === 'function' ? getTranslationsForLang(getLang()) : {};
    }

    function tr(key, zh, en) {
        return trTable()[key] || (getLang() === 'zh' ? zh : en);
    }

    function format(str, vars) {
        return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{${k}}`));
    }

    function readBest() {
        const n = Number(localStorage.getItem(BEST_KEY) || '0');
        return Number.isFinite(n) && n > 0 ? n : 0;
    }

    function writeBest(n) {
        try {
            localStorage.setItem(BEST_KEY, String(n));
            document.dispatchEvent(new Event('gameverseStatsUpdated'));
        } catch (_) {}
    }

    function initAmbient() {
        ambientMotes = [];
        for (let i = 0; i < 36; i++) {
            ambientMotes.push({
                x: Math.random() * W,
                y: Math.random() * (GROUND_Y - 30),
                r: 1.1 + Math.random() * 2.1,
                speed: 22 + Math.random() * 42,
                phase: Math.random() * Math.PI * 2
            });
        }
    }

    function spawnParticles(x, y, color, count, speed, grav) {
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.7;
            const spd = (0.35 + Math.random() * 0.85) * (speed || 150);
            particles.push({
                x, y,
                vx: Math.cos(ang) * spd - 45,
                vy: Math.sin(ang) * spd,
                r: 2 + Math.random() * 2.8,
                life: 0.42 + Math.random() * 0.34,
                maxLife: 0.76,
                color,
                grav: grav != null ? grav : 160,
                feather: false
            });
        }
    }

    function spawnFeathers(x, y, count) {
        for (let i = 0; i < count; i++) {
            particles.push({
                x: x - 6 + (Math.random() - 0.5) * 10,
                y: y + 4 + (Math.random() - 0.5) * 8,
                vx: -95 - Math.random() * 75,
                vy: 20 + (Math.random() - 0.5) * 65,
                r: 4 + Math.random() * 2.5,
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 7,
                life: 0.55 + Math.random() * 0.3,
                maxLife: 0.85,
                color: i % 2 === 0 ? '#fde68a' : '#ff9f6e',
                grav: 45,
                feather: true
            });
        }
    }

    function spawnRingFx(x, y, color, maxR) {
        shockwaves.push({ x, y, r: 6, maxR: maxR || 44, life: 0.36, maxLife: 0.36, color });
    }

    function addFloatText(x, y, text, color) {
        floatTexts.push({ x, y, vy: -64, text, color: color || '#fde68a', life: 0.92, maxLife: 0.92 });
    }

    function addShake(mag, dur) {
        shakeMag = Math.max(shakeMag, mag);
        shakeTime = Math.max(shakeTime, dur);
    }

    function addImpulse(ix, iy) {
        camImpulseX = clamp(camImpulseX + ix, -12, 12);
        camImpulseY = clamp(camImpulseY + iy, -10, 10);
    }

    function currentActFromGates(g) {
        let idx = 0;
        for (let i = ACTS.length - 1; i >= 0; i--) {
            if (g >= ACTS[i].minGates) { idx = i; break; }
        }
        return idx;
    }

    function difficulty() {
        const isGale = mode === 'gale';
        const ramp = Math.min(1, gatesPassed / 36);
        const speed = (isGale ? 248 : 206) + ramp * (isGale ? 94 : 84);
        const gap = (isGale ? 156 : 172) - ramp * 24;
        const spacing = (isGale ? 298 : 322) - ramp * 26;
        return { speed, gap, spacing };
    }

    function awardPoints(rawPts, fxX, fxY, label, color) {
        const mult = mode === 'gale' ? 1.5 : 1;
        const pts = Math.max(1, Math.round(rawPts * mult));
        score += pts;
        if (score > best) {
            best = score;
            isNewBestRun = true;
            writeBest(best);
        }
        if (fxX != null && fxY != null && label) {
            addFloatText(fxX, fxY, label, color);
        }
        updateHud();
    }

    function updateModeButtons() {
        if (modeZenithBtn) {
            modeZenithBtn.classList.toggle('active', mode === 'zenith');
            modeZenithBtn.setAttribute('aria-pressed', String(mode === 'zenith'));
        }
        if (modeGaleBtn) {
            modeGaleBtn.classList.toggle('active', mode === 'gale');
            modeGaleBtn.setAttribute('aria-pressed', String(mode === 'gale'));
        }
    }

    function updateHud() {
        const lang = getLang();
        const act = ACTS[actIndex];
        document.title = `GameVerse - ${tr('flappyBirdTitle', '翼影穿行', 'Flappy Flight')}`;
        if (actEl) actEl.textContent = `✦ ${lang === 'zh' ? act.nameZh : act.nameEn}`;
        if (gatesEl) gatesEl.textContent = lang === 'zh' ? `石柱 ${gatesPassed}` : `Gates ${gatesPassed}`;
        if (grazeEl) grazeEl.textContent = grazeCombo > 1
            ? (lang === 'zh' ? `擦边 ×${grazeCombo}` : `Graze ×${grazeCombo}`)
            : (lang === 'zh' ? `擦边 ${grazeCount}` : `Graze ${grazeCount}`);
        if (shieldEl) {
            shieldEl.classList.toggle('is-ready', hasShield);
            shieldEl.textContent = hasShield
                ? (lang === 'zh' ? '◈ 风盾就绪' : '◈ SHIELD READY')
                : (lang === 'zh' ? `◈ 风盾 ${ringCharge}/3` : `◈ Shield ${ringCharge}/3`);
        }
        scoreEl.textContent = format(tr('scoreLabel', '得分：{score}', 'Score: {score}'), { score });
        bestEl.textContent = format(tr('bestLabel', '最高分：{score}', 'Best: {score}'), { score: best });
    }

    function updateButtons() {
        updateModeButtons();
        if (!running && !gameOver) startBtn.textContent = tr('start', '开始', 'Start');
        else if (gameOver) startBtn.textContent = tr('start', '开始', 'Start');
        else if (paused) startBtn.textContent = tr('resume', '继续', 'Resume');
        else startBtn.textContent = tr('pause', '暂停', 'Pause');
    }

    function updateStatus(custom) {
        if (custom) { statusEl.textContent = custom; return; }
        if (gameOver) statusEl.textContent = tr('gameOver', '游戏结束', 'Game Over');
        else if (paused) statusEl.textContent = tr('pausedStatus', '已暂停', 'Paused');
        else if (running) statusEl.textContent = tr('flappyRunning', '御风穿行中', 'Soaring');
        else statusEl.textContent = tr('flappyReady', '蓄势待飞', 'Ready to Fly');
    }

    function hideOverOverlay() {
        if (!overOverlayEl) return;
        overOverlayEl.classList.remove('show');
        overOverlayEl.setAttribute('aria-hidden', 'true');
    }

    function showOverOverlay() {
        if (!overOverlayEl) return;
        const lang = getLang();
        const act = ACTS[actIndex];
        if (overKickerEl) {
            overKickerEl.textContent = isNewBestRun
                ? (lang === 'zh' ? '✦ 刷新最高纪录' : '✦ NEW PERSONAL BEST')
                : `${lang === 'zh' ? act.nameZh : act.nameEn} · ${mode === 'gale' ? (lang === 'zh' ? '疾风夜行 ×1.5' : 'GALE ×1.5') : (lang === 'zh' ? '御风漫游' : 'ZENITH')}`;
        }
        if (overTitleEl) {
            overTitleEl.textContent = isNewBestRun
                ? (lang === 'zh' ? '翼影破纪录！' : 'New Flight Record!')
                : tr('gameOver', '翼影归栖', 'Flight Ended');
        }
        if (overSubEl) {
            overSubEl.textContent = lang === 'zh'
                ? `穿越 ${gatesPassed} 座神殿石柱 · 穿环 ${ringsThreaded} 枚 · 历史最高 ${best}`
                : `${gatesPassed} monoliths · ${ringsThreaded} rings threaded · Best ${best}`;
        }
        if (overScoreEl) overScoreEl.textContent = String(score);
        if (overGatesEl) overGatesEl.textContent = String(gatesPassed);
        if (overGrazeEl) overGrazeEl.textContent = String(grazeCount);
        overOverlayEl.classList.add('show');
        overOverlayEl.setAttribute('aria-hidden', 'false');
    }

    function openFlightPoster() {
        if (!window.GameVerse || !window.GameVerse.poster) return;
        if (running && !paused && !gameOver) {
            paused = true;
            updateButtons();
            updateStatus();
        }
        const lang = getLang();
        const act = ACTS[actIndex];
        const modeName = mode === 'gale'
            ? (lang === 'zh' ? '疾风夜行 ×1.5' : 'Gale ×1.5')
            : (lang === 'zh' ? '御风漫游' : 'Zenith');
        window.GameVerse.poster.open({
            slug: 'flappy-flight',
            kicker: `${lang === 'zh' ? '翼影穿行' : 'FLAPPY FLIGHT'} · ${modeName}`,
            title: isNewBestRun
                ? (lang === 'zh' ? '翼影破空新纪录' : 'New Flight Record')
                : (lang === 'zh' ? '御风穿行实录' : 'Flight Log'),
            subtitle: lang === 'zh'
                ? `抵达天象「${act.nameZh}」· 穿行 ${ringsThreaded} 枚流光星环`
                : `Reached ${act.nameEn} · ${ringsThreaded} Sky Rings threaded`,
            seal: gatesPassed >= 20 ? '霄' : (gatesPassed >= 8 ? '翼' : '风'),
            heroLabel: lang === 'zh' ? '本局得分 / 历史最高' : 'SCORE / BEST',
            heroValue: String(Math.max(score, best)),
            heroUnit: lang === 'zh' ? `${gatesPassed} 石柱` : `${gatesPassed} GATES`,
            stats: [
                { label: lang === 'zh' ? '惊险擦边' : 'Near-Miss', value: String(grazeCount), accent: grazeCount >= 3 },
                { label: lang === 'zh' ? '流光星环' : 'Sky Rings', value: String(ringsThreaded), accent: ringsThreaded >= 3 },
                { label: lang === 'zh' ? '抵达天象' : 'Sky Act', value: lang === 'zh' ? act.nameZh : act.nameEn }
            ],
            note: lang === 'zh'
                ? '晨曦 · 暮霞 · 极光 · 绯月 四幕无缝天象'
                : 'Dawn · Dusk · Aurora · Crimson Moon'
        });
    }

    // =========================================================================
    // 4. Spawn Monoliths + Sky Star-Rings
    // =========================================================================
    function spawnMonolith(startX) {
        const { gap } = difficulty();
        const margin = 64;
        const minY = margin + gap * 0.5;
        const maxY = GROUND_Y - margin - gap * 0.5;
        const prevY = monoliths.length ? monoliths[monoliths.length - 1].baseGapY : H * 0.45;
        const delta = (Math.random() * 2 - 1) * 128;
        const baseGapY = clamp(prevY + delta, minY, maxY);

        const canMove = (gatesPassed + monoliths.length) >= 8 && Math.random() < (mode === 'gale' ? 0.52 : 0.36);
        const moveAmp = canMove ? (22 + Math.random() * 20) : 0;
        const hasRing = Math.random() < 0.56;
        const ringOffsetY = hasRing ? (Math.random() - 0.5) * Math.min(44, gap * 0.28) : 0;

        monoliths.push({
            x: startX != null ? startX : W + 64,
            baseGapY: clamp(baseGapY, minY + moveAmp, maxY - moveAmp),
            gapY: baseGapY,
            gap,
            moveAmp,
            moveSpeed: 1.55 + Math.random() * 0.7,
            movePhase: Math.random() * Math.PI * 2,
            scored: false,
            litAnim: 0,
            shattered: false,
            shatterAnim: 0,
            ring: hasRing ? { offsetY: ringOffsetY, got: false, phase: Math.random() * Math.PI * 2 } : null
        });
    }

    function reset() {
        running = false;
        paused = false;
        gameOver = false;
        score = 0;
        best = readBest();
        gatesPassed = 0;
        grazeCount = 0;
        grazeCombo = 0;
        ringsThreaded = 0;
        ringCharge = 0;
        hasShield = false;
        invulnTimer = 0;
        isNewBestRun = false;

        actIndex = 0;
        actBlend = 0;
        actBannerTimer = 0;

        birdY = H * 0.46;
        birdV = 0;
        birdPitch = 0;
        wingPhase = 0;
        flapPulse = 0;
        ribbon = Array.from({ length: 9 }, (_, i) => ({ x: BIRD_X - i * 8, y: birdY }));

        monoliths = [];
        particles = [];
        shockwaves = [];
        floatTexts = [];
        shootingStars = [];
        spawnDist = 110;
        accumulator = 0;
        hitstopTimer = 0;
        shakeTime = 0;
        shakeMag = 0;
        camImpulseX = 0;
        camImpulseY = 0;

        hideOverOverlay();
        updateHud();
        updateButtons();
        updateStatus();
        draw();
    }

    function flap() {
        if (gameOver) return;
        if (!running) {
            running = true;
            paused = false;
            updateButtons();
            updateStatus();
        }
        if (paused) return;
        birdV = FLAP_V;
        flapPulse = 1;
        FlightAudio.flap();
        spawnFeathers(BIRD_X - 6, birdY + 4, 4);
        spawnRingFx(BIRD_X - 8, birdY + 6, 'rgba(255, 240, 196, 0.55)', 24);
    }

    function togglePause() {
        if (!running || gameOver) return;
        paused = !paused;
        updateButtons();
        updateStatus();
    }

    function triggerCrash(collidedMonolith) {
        if (hasShield && collidedMonolith) {
            hasShield = false;
            ringCharge = 0;
            invulnTimer = 1.25;
            collidedMonolith.shattered = true;
            collidedMonolith.shatterAnim = 1;
            birdV = -290;
            hitstopTimer = 0.055;
            FlightAudio.shieldBreak();
            addShake(8, 0.24);
            addImpulse(-9, -4);
            spawnRingFx(BIRD_X, birdY, '#67e8f9', 82);
            spawnParticles(collidedMonolith.x + MONOLITH_W * 0.5, birdY, '#67e8f9', 24, 240, 220);
            spawnParticles(collidedMonolith.x + MONOLITH_W * 0.5, birdY, '#fde68a', 14, 190, 260);
            addFloatText(BIRD_X + 18, birdY - 26, getLang() === 'zh' ? '◈ 风盾碎柱护航！' : '◈ AEGIS SHATTER!', '#67e8f9');
            updateHud();
            return;
        }

        gameOver = true;
        running = false;
        paused = false;
        hitstopTimer = 0.05;
        FlightAudio.crash();
        addShake(9, 0.28);
        spawnRingFx(BIRD_X, birdY, '#fb7185', 66);
        spawnFeathers(BIRD_X, birdY, 14);
        spawnParticles(BIRD_X, birdY, '#fde68a', 16, 210, 240);
        updateButtons();
        updateStatus();
        setTimeout(() => { if (gameOver) showOverOverlay(); }, 340);
    }

    // =========================================================================
    // 5. Fixed 120Hz Simulation Step
    // =========================================================================
    function stepPhysics(dt) {
        worldTime += dt;
        const diff = difficulty();
        scrollDist += diff.speed * dt;
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (flapPulse > 0) flapPulse = Math.max(0, flapPulse - dt * 4.2);
        if (actBannerTimer > 0) actBannerTimer = Math.max(0, actBannerTimer - dt);

        // Smooth celestial act interpolation
        const targetAct = currentActFromGates(gatesPassed);
        if (targetAct !== actIndex) {
            actIndex = targetAct;
            const lang = getLang();
            actBannerText = format(tr('flappyLevelUp', '天象更迭 · {act}', 'Sky Shift · {act}'), {
                act: lang === 'zh' ? ACTS[actIndex].nameZh : ACTS[actIndex].nameEn
            });
            actBannerTimer = 2.6;
            FlightAudio.actShift();
            updateHud();
        }
        actBlend = lerp(actBlend, actIndex, Math.min(1, dt * 0.72));

        // Bird physics
        birdV = Math.min(MAX_FALL_V, birdV + GRAVITY * dt);
        birdY += birdV * dt;
        const targetPitch = birdV < 0
            ? clamp(birdV / 560, -0.5, 0)
            : clamp(birdV / 520, 0, 0.92);
        birdPitch = lerp(birdPitch, targetPitch, Math.min(1, dt * 11));
        wingPhase += dt * (birdV < 0 ? 22 : 9);

        // Soft ceiling cushion
        if (birdY < CORE_R + 6) {
            birdY = CORE_R + 6;
            if (birdV < 0) birdV = 0;
        }
        if (birdY + CORE_R >= GROUND_Y) {
            birdY = GROUND_Y - CORE_R;
            triggerCrash(null);
            return;
        }

        // Flowing 9-node cinnabar-gold silk ribbon physics
        ribbon[0].x = BIRD_X - 16;
        ribbon[0].y = birdY + 2;
        for (let i = 1; i < ribbon.length; i++) {
            const prev = ribbon[i - 1];
            const node = ribbon[i];
            node.x -= diff.speed * dt * 0.92;
            node.y += Math.sin(worldTime * 11 + i * 0.9) * 28 * dt;
            const dx = node.x - prev.x;
            const dy = node.y - prev.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const seg = 7.5;
            if (dist > seg) {
                node.x = prev.x + (dx / dist) * seg;
                node.y = prev.y + (dy / dist) * seg;
            }
        }

        // Spawn monoliths evenly by distance
        spawnDist -= diff.speed * dt;
        if (spawnDist <= 0) {
            spawnMonolith(W + 64);
            spawnDist = diff.spacing;
        }

        // Update monoliths, star-rings, graze scoring, and collision
        for (const m of monoliths) {
            m.x -= diff.speed * dt;
            if (m.moveAmp > 0 && !m.shattered) {
                m.gapY = m.baseGapY + Math.sin(worldTime * m.moveSpeed + m.movePhase) * m.moveAmp;
            }
            if (m.litAnim > 0) m.litAnim = Math.max(0, m.litAnim - dt * 1.4);
            if (m.shattered && m.shatterAnim > 0) m.shatterAnim = Math.max(0, m.shatterAnim - dt * 2.6);

            // Sky Star-Ring collection
            if (m.ring && !m.ring.got && !m.shattered) {
                const rx = m.x + MONOLITH_W * 0.5;
                const ry = m.gapY + m.ring.offsetY;
                if (Math.hypot(BIRD_X - rx, birdY - ry) < 32) {
                    m.ring.got = true;
                    ringsThreaded += 1;
                    FlightAudio.ring();
                    spawnRingFx(rx, ry, '#67e8f9', 56);
                    spawnParticles(rx, ry, '#fde047', 14, 185, 40);
                    addImpulse(-4, 0);
                    awardPoints(3, rx, ry - 18, getLang() === 'zh' ? '星环 +3' : 'RING +3', '#67e8f9');

                    if (!hasShield) {
                        ringCharge += 1;
                        if (ringCharge >= 3) {
                            hasShield = true;
                            ringCharge = 3;
                            FlightAudio.shieldReady();
                            spawnRingFx(BIRD_X, birdY, '#67e8f9', 64);
                            addFloatText(BIRD_X, birdY - 30, getLang() === 'zh' ? '◈ 风盾凝聚！' : '◈ WIND SHIELD!', '#5eead4');
                        }
                    }
                    updateHud();
                }
            }

            if (m.shattered) continue;

            const topH = m.gapY - m.gap * 0.5;
            const botY = m.gapY + m.gap * 0.5;

            // Core circular collision check (forgiving core hitbox!)
            if (invulnTimer <= 0 && BIRD_X + CORE_R > m.x + 3 && BIRD_X - CORE_R < m.x + MONOLITH_W - 3) {
                if (birdY - CORE_R < topH || birdY + CORE_R > botY) {
                    triggerCrash(m);
                    return;
                }
            }

            // Passing monolith center -> score + Near-Miss Graze check!
            if (!m.scored && m.x + MONOLITH_W * 0.5 < BIRD_X) {
                m.scored = true;
                m.litAnim = 1;
                gatesPassed += 1;

                const clearanceTop = (birdY - CORE_R) - topH;
                const clearanceBot = botY - (birdY + CORE_R);
                const minClearance = Math.min(clearanceTop, clearanceBot);

                if (minClearance <= 20) {
                    grazeCount += 1;
                    grazeCombo = Math.min(8, grazeCombo + 1);
                    hitstopTimer = 0.028;
                    FlightAudio.graze(grazeCombo);
                    addShake(3.6, 0.12);
                    addImpulse(-5, clearanceTop < clearanceBot ? 4 : -4);
                    const gy = clearanceTop < clearanceBot ? topH + 4 : botY - 4;
                    spawnRingFx(BIRD_X, gy, '#fde047', 46);
                    spawnParticles(BIRD_X, gy, '#67e8f9', 14, 195, 60);
                    const bonus = 1 + 2; // 1 gate + 2 graze bonus
                    const tag = getLang() === 'zh'
                        ? (grazeCombo > 1 ? `擦边闪避 +${bonus} ×${grazeCombo}` : `擦边闪避 +${bonus}`)
                        : (grazeCombo > 1 ? `NEAR MISS +${bonus} ×${grazeCombo}` : `NEAR MISS +${bonus}`);
                    awardPoints(bonus + (grazeCombo > 1 ? grazeCombo - 1 : 0), BIRD_X + 12, birdY - 22, tag, '#fde047');
                } else {
                    grazeCombo = 0;
                    FlightAudio.gate(gatesPassed);
                    awardPoints(1, BIRD_X, birdY - 18, null);
                }
            }
        }
        monoliths = monoliths.filter(m => m.x + MONOLITH_W > -90);
    }

    function updateEffects(dt) {
        if (shakeTime > 0) { shakeTime = Math.max(0, shakeTime - dt); if (shakeTime === 0) shakeMag = 0; }
        camImpulseX = lerp(camImpulseX, 0, Math.min(1, dt * 14));
        camImpulseY = lerp(camImpulseY, 0, Math.min(1, dt * 14));

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.vy += p.grav * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.feather) p.rot += p.vRot * dt;
            p.life -= dt;
            if (p.life <= 0) particles.splice(i, 1);
        }
        for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i];
            sw.life -= dt;
            sw.r = lerp(6, sw.maxR, 1 - Math.pow(Math.max(0, sw.life / sw.maxLife), 3));
            if (sw.life <= 0) shockwaves.splice(i, 1);
        }
        for (let i = floatTexts.length - 1; i >= 0; i--) {
            const ft = floatTexts[i];
            ft.y += ft.vy * dt;
            ft.vy *= Math.pow(0.25, dt);
            ft.life -= dt;
            if (ft.life <= 0) floatTexts.splice(i, 1);
        }

        const windSpeed = running && !paused ? 1 : 0.35;
        for (const m of ambientMotes) {
            m.x -= m.speed * windSpeed * dt;
            m.y += Math.sin(worldTime * 1.6 + m.phase) * 10 * dt;
            if (m.x < -12) { m.x = W + 12; m.y = Math.random() * (GROUND_Y - 30); }
        }
        if (actBlend > 1.3 && Math.random() < 0.025) {
            shootingStars.push({ x: 240 + Math.random() * W, y: 18 + Math.random() * 140, vx: -420, vy: 135, life: 0.55, maxLife: 0.55 });
        }
        for (let i = shootingStars.length - 1; i >= 0; i--) {
            const s = shootingStars[i];
            s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
            if (s.life <= 0) shootingStars.splice(i, 1);
        }
    }

    // =========================================================================
    // 6. Cinematic Twilight Silhouette Renderer
    // =========================================================================
    function sampleActPalette() {
        const i0 = Math.floor(clamp(actBlend, 0, ACTS.length - 1));
        const i1 = Math.min(ACTS.length - 1, i0 + 1);
        const f = clamp(actBlend - i0, 0, 1);
        return { a: ACTS[i0], b: ACTS[i1], f };
    }

    function drawMountainLayer(parallax, baseY, color, seed, jagged) {
        const tileW = 480;
        const offset = -((scrollDist * parallax) % tileW);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(offset - tileW, GROUND_Y);
        for (let tx = offset - tileW; tx <= W + tileW; tx += tileW) {
            if (jagged) {
                ctx.lineTo(tx, baseY);
                ctx.lineTo(tx + 92, baseY - 118);
                ctx.lineTo(tx + 178, baseY - 46);
                ctx.lineTo(tx + 286, baseY - 148);
                ctx.lineTo(tx + 382, baseY - 56);
                ctx.lineTo(tx + tileW, baseY);
            } else {
                ctx.lineTo(tx, baseY);
                ctx.quadraticCurveTo(tx + 125, baseY - 96 - seed, tx + 240, baseY - 14);
                ctx.quadraticCurveTo(tx + 365, baseY - 114 + seed, tx + tileW, baseY);
            }
        }
        ctx.lineTo(W + tileW, GROUND_Y);
        ctx.closePath();
        ctx.fill();
    }

    function drawSkyAndBackdrop(pal) {
        const { a, b, f } = pal;
        const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
        sky.addColorStop(0, lerpRgb(a.skyTop, b.skyTop, f));
        sky.addColorStop(0.56, lerpRgb(a.skyMid, b.skyMid, f));
        sky.addColorStop(1, lerpRgb(a.skyBot, b.skyBot, f));
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, GROUND_Y);

        // Zenith starfield
        const starAlpha = lerp(a.starAlpha, b.starAlpha, f);
        if (starAlpha > 0.02) {
            for (let i = 0; i < 48; i++) {
                const sx = (i * 197 + 41) % W;
                const sy = (i * 89 + 19) % 245;
                const tw = 0.4 + 0.6 * Math.abs(Math.sin(worldTime * 1.5 + i));
                ctx.fillStyle = `rgba(255, 250, 232, ${(starAlpha * tw * 0.78).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(sx, sy, i % 4 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Shooting stars
        ctx.save();
        for (const s of shootingStars) {
            ctx.strokeStyle = `rgba(255, 246, 210, ${(clamp(s.life / s.maxLife, 0, 1) * 0.85).toFixed(3)})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - s.vx * 0.075, s.y - s.vy * 0.075);
            ctx.stroke();
        }
        ctx.restore();

        // Aurora bands in Act III
        const auroraA = lerp(a.auroraAlpha, b.auroraAlpha, f);
        if (auroraA > 0.02) {
            ctx.save();
            ctx.globalAlpha = auroraA;
            for (let band = 0; band < 2; band++) {
                const ag = ctx.createLinearGradient(0, 40 + band * 34, 0, 220 + band * 30);
                ag.addColorStop(0, 'rgba(92, 245, 206, 0)');
                ag.addColorStop(0.45, band === 0 ? 'rgba(92, 245, 206, 0.22)' : 'rgba(148, 130, 255, 0.18)');
                ag.addColorStop(1, 'rgba(92, 245, 206, 0)');
                ctx.fillStyle = ag;
                ctx.beginPath();
                ctx.moveTo(0, 260);
                for (let x = 0; x <= W; x += 40) {
                    ctx.lineTo(x, 102 + band * 36 + Math.sin(x * 0.008 + worldTime * (0.6 + band * 0.25) + band * 2) * 28);
                }
                ctx.lineTo(W, 260);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }

        // Celestial Sun / Crescent Moon
        const sunX = W - 165;
        const sunY = lerp(a.sunY, b.sunY, f);
        const halo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 118);
        halo.addColorStop(0, lerpRgba(a.sunHalo, b.sunHalo, f, 0.52));
        halo.addColorStop(1, lerpRgba(a.sunHalo, b.sunHalo, f, 0));
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(sunX, sunY, 118, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = lerpRgb(a.sunColor, b.sunColor, f);
        ctx.beginPath(); ctx.arc(sunX, sunY, 38, 0, Math.PI * 2); ctx.fill();
        if (actBlend >= 1.65) {
            ctx.fillStyle = lerpRgb(a.skyTop, b.skyTop, f);
            ctx.beginPath(); ctx.arc(sunX + 14, sunY - 6, 31, 0, Math.PI * 2); ctx.fill();
        }

        // Drifting Crimson Moon Sky Lanterns in Act IV
        const lanternA = lerp(a.lanternAlpha, b.lanternAlpha, f);
        if (lanternA > 0.04) {
            ctx.save();
            ctx.globalAlpha = lanternA;
            for (let i = 0; i < 9; i++) {
                const lx = ((i * 135 + 50 - scrollDist * 0.18) % (W + 140) + (W + 140)) % (W + 140) - 70;
                const ly = 115 + (i % 3) * 76 + Math.sin(worldTime * 1.4 + i) * 12;
                ctx.fillStyle = 'rgba(255, 198, 122, 0.24)';
                ctx.beginPath(); ctx.arc(lx, ly, 16, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#ffd584';
                ctx.beginPath(); ctx.roundRect(lx - 4, ly - 6, 8, 11, 3); ctx.fill();
            }
            ctx.restore();
        }

        // 3 Parallax Mountain Silhouette Layers
        drawMountainLayer(0.11, GROUND_Y - 56, lerpRgb(a.farMtn, b.farMtn, f), 12, true);
        drawMountainLayer(0.24, GROUND_Y - 26, lerpRgb(a.midMtn, b.midMtn, f), -8, false);
        drawMountainLayer(0.42, GROUND_Y - 4, lerpRgb(a.nearMtn, b.nearMtn, f), 6, true);

        // Ambient wind motes
        ctx.fillStyle = 'rgba(255, 246, 224, 0.42)';
        for (const m of ambientMotes) {
            ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
        }
    }

    function drawMonolith(m, pal) {
        if (m.shattered && m.shatterAnim <= 0) return;
        const { a, b, f } = pal;
        const topH = m.gapY - m.gap * 0.5;
        const botY = m.gapY + m.gap * 0.5;
        const botH = Math.max(0, GROUND_Y - botY);
        const trimCol = lerpRgb(a.trim, b.trim, f);

        ctx.save();
        if (m.shattered) {
            ctx.globalAlpha = clamp(m.shatterAnim, 0, 1);
        }

        const bodyGrad = ctx.createLinearGradient(m.x, 0, m.x + MONOLITH_W, 0);
        bodyGrad.addColorStop(0, lerpRgb(a.monolithA, b.monolithA, f));
        bodyGrad.addColorStop(0.36, lerpRgb(a.monolithB, b.monolithB, f));
        bodyGrad.addColorStop(1, '#0d111a');

        const drawPillarSegment = (x, y, w, h, isTop) => {
            if (h <= 2) return;
            ctx.fillStyle = bodyGrad;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, isTop ? [0, 0, 6, 6] : [6, 6, 0, 0]);
            ctx.fill();

            // Subtle architectural rim light along left edge
            ctx.fillStyle = 'rgba(255, 240, 200, 0.12)';
            ctx.fillRect(x + 2, y, 3, h);

            // Recessed fluted center rune slit (illuminates warmly when passed!)
            const slitAlpha = m.scored ? (0.42 + m.litAnim * 0.55) : 0.22;
            ctx.fillStyle = lerpRgba(a.trim, b.trim, f, slitAlpha);
            const slitTop = isTop ? Math.max(12, h - 92) : y + 22;
            const slitH = Math.min(72, Math.max(0, h - 28));
            if (slitH > 8) {
                ctx.beginPath();
                ctx.roundRect(x + w * 0.5 - 2.5, slitTop, 5, slitH, 2.5);
                ctx.fill();
            }

            // Golden-copper architectural cornice cap right at exact hitbox edge
            const capY = isTop ? (y + h - 13) : y;
            const capGrad = ctx.createLinearGradient(x - 6, 0, x + w + 6, 0);
            capGrad.addColorStop(0, '#9a3412');
            capGrad.addColorStop(0.42, trimCol);
            capGrad.addColorStop(1, '#431407');
            ctx.fillStyle = capGrad;
            ctx.beginPath();
            ctx.roundRect(x - 6, capY, w + 12, 13, 4);
            ctx.fill();

            // Crisp luminous highlight line facing the passage gap
            ctx.fillStyle = m.scored ? '#fffbeb' : 'rgba(255, 245, 214, 0.75)';
            ctx.fillRect(x - 3, isTop ? capY + 10 : capY + 1.5, w + 6, 2);
        };

        drawPillarSegment(m.x, 0, MONOLITH_W, topH, true);
        drawPillarSegment(m.x, botY, MONOLITH_W, botH, false);

        // Glowing Sky Star-Ring inside the gap
        if (m.ring && !m.ring.got && !m.shattered) {
            const rx = m.x + MONOLITH_W * 0.5;
            const ry = m.gapY + m.ring.offsetY + Math.sin(worldTime * 3.6 + m.ring.phase) * 4;
            ctx.save();
            ctx.translate(rx, ry);
            ctx.rotate(-0.2);
            const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
            halo.addColorStop(0, 'rgba(103, 232, 249, 0.42)');
            halo.addColorStop(1, 'rgba(103, 232, 249, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.ellipse(0, 0, 11, 21, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 14, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }

        ctx.restore();
    }

    function drawGround(pal) {
        const { a, b, f } = pal;
        const grad = ctx.createLinearGradient(0, GROUND_Y, 0, H);
        grad.addColorStop(0, '#171c28');
        grad.addColorStop(1, '#0b0e16');
        ctx.fillStyle = grad;
        ctx.fillRect(0, GROUND_Y, W, GROUND_H);

        // Illuminated horizon rim stone
        ctx.fillStyle = lerpRgba(a.trim, b.trim, f, 0.65);
        ctx.fillRect(0, GROUND_Y, W, 3);

        // Scrolling carved stone tiles
        const step = 48;
        const shift = scrollDist % step;
        ctx.strokeStyle = 'rgba(255, 248, 224, 0.08)';
        ctx.lineWidth = 1.5;
        for (let gx = -shift; gx < W + step; gx += step) {
            ctx.beginPath();
            ctx.moveTo(gx, GROUND_Y + 6);
            ctx.lineTo(gx - 12, H);
            ctx.stroke();
        }
    }

    function drawWingSpirit() {
        // 1. Flowing Cinnabar -> Gold Silk Light Ribbon
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < ribbon.length; i++) {
            const p0 = ribbon[i - 1];
            const p1 = ribbon[i];
            const frac = 1 - i / ribbon.length;
            ctx.strokeStyle = i < 4
                ? `rgba(253, 224, 71, ${(frac * 0.85).toFixed(3)})`
                : `rgba(235, 90, 56, ${(frac * 0.72).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.2, frac * 6.5);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
        }
        ctx.restore();

        if (invulnTimer > 0 && Math.floor(invulnTimer * 16) % 2 === 0) return;

        // 2. Articulated Swift / Swallow Silhouette
        const wingSwing = flapPulse > 0.05
            ? Math.sin(flapPulse * Math.PI) * 1.15 - 0.35
            : Math.sin(wingPhase) * 0.42;

        ctx.save();
        ctx.translate(BIRD_X, birdY);
        ctx.rotate(birdPitch);

        // Soft warm aura behind spirit
        const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
        aura.addColorStop(0, hasShield ? 'rgba(103, 232, 249, 0.36)' : 'rgba(253, 224, 71, 0.28)');
        aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.fill();

        // Back swept wing
        ctx.save();
        ctx.translate(-2, -3);
        ctx.rotate(-0.45 + wingSwing * 0.65);
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.quadraticCurveTo(-8, -22, -22, -16);
        ctx.quadraticCurveTo(-12, -4, 0, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Forked vermilion swallow tail
        ctx.fillStyle = '#eb5a38';
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(-27, -7);
        ctx.lineTo(-19, 1);
        ctx.lineTo(-26, 9);
        ctx.lineTo(-9, 5);
        ctx.closePath();
        ctx.fill();

        // Sleek aerodynamic porcelain-ivory fuselage
        const bodyGrad = ctx.createLinearGradient(-14, -9, 20, 9);
        bodyGrad.addColorStop(0, '#fff7e6');
        bodyGrad.addColorStop(0.7, '#fde68a');
        bodyGrad.addColorStop(1, '#f59e0b');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(-14, 1);
        ctx.quadraticCurveTo(0, -11, 16, -3);
        ctx.lineTo(24, 1);
        ctx.lineTo(14, 7);
        ctx.quadraticCurveTo(-2, 10, -14, 1);
        ctx.closePath();
        ctx.fill();

        // Foreground luminous swept wing
        ctx.save();
        ctx.translate(0, -2);
        ctx.rotate(-0.32 + wingSwing);
        const wingGrad = ctx.createLinearGradient(0, 0, -24, -22);
        wingGrad.addColorStop(0, '#fffbeb');
        wingGrad.addColorStop(0.55, '#fde68a');
        wingGrad.addColorStop(1, '#eb5a38');
        ctx.fillStyle = wingGrad;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.quadraticCurveTo(-6, -26, -24, -18);
        ctx.quadraticCurveTo(-13, -4, 0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Crisp dark eye + warm glint
        ctx.fillStyle = '#151820';
        ctx.beginPath(); ctx.arc(11, -1.5, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(11.7, -2.2, 0.8, 0, Math.PI * 2); ctx.fill();

        ctx.restore();

        // Shimmering Wind Aegis Shield Ring when charged!
        if (hasShield) {
            ctx.save();
            ctx.strokeStyle = 'rgba(103, 232, 249, 0.88)';
            ctx.fillStyle = 'rgba(103, 232, 249, 0.14)';
            ctx.lineWidth = 2.2;
            const r = 24 + Math.sin(worldTime * 6) * 1.8;
            ctx.beginPath(); ctx.arc(BIRD_X, birdY, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
        }
    }

    function drawCanvasHud() {
        const lang = getLang();
        ctx.save();

        // Center top bold architectural score counter
        if (running || gameOver) {
            ctx.font = '900 44px ui-monospace, SFMono-Regular, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = 'rgba(12, 16, 26, 0.45)';
            ctx.fillText(String(score), W * 0.5 + 2, 18);
            ctx.fillStyle = '#fffaf0';
            ctx.fillText(String(score), W * 0.5, 16);
        }

        // Top-left Wind Shield progress capsule inside canvas
        ctx.fillStyle = 'rgba(14, 19, 32, 0.56)';
        ctx.beginPath(); ctx.roundRect(18, 16, 152, 26, 9); ctx.fill();
        ctx.font = '800 11.5px ui-monospace, system-ui, "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = hasShield ? '#67e8f9' : '#cbd5e1';
        ctx.fillText(hasShield ? (lang === 'zh' ? '◈ 风盾就绪' : '◈ SHIELD ON') : (lang === 'zh' ? '◈ 星环风盾' : '◈ AEGIS'), 28, 29);
        for (let i = 0; i < 3; i++) {
            const filled = hasShield || i < ringCharge;
            ctx.fillStyle = filled ? '#67e8f9' : 'rgba(255, 255, 255, 0.18)';
            ctx.beginPath();
            ctx.arc(124 + i * 14, 29, 4.2, 0, Math.PI * 2);
            ctx.fill();
        }

        // Act Transition Banner
        if (running && actBannerTimer > 0) {
            const a = clamp(Math.min(actBannerTimer, 2.6 - actBannerTimer) * 2.4, 0, 1);
            ctx.globalAlpha = a;
            ctx.fillStyle = 'rgba(14, 19, 32, 0.8)';
            ctx.strokeStyle = 'rgba(246, 201, 94, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.roundRect(W * 0.5 - 165, 74, 330, 32, 16); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fde68a';
            ctx.font = '700 13px system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(actBannerText, W * 0.5, 90);
            ctx.globalAlpha = 1;
        }

        // Clean Start Prompt Banner
        if (!running && !gameOver) {
            const cardW = 460, cardH = 122;
            const cx = (W - cardW) * 0.5, cy = (H - cardH) * 0.5 - 8;
            ctx.fillStyle = 'rgba(14, 19, 32, 0.78)';
            ctx.strokeStyle = 'rgba(246, 201, 94, 0.42)';
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.roundRect(cx, cy, cardW, cardH, 16); ctx.fill(); ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#f6c95e';
            ctx.font = '700 12px ui-monospace, system-ui, sans-serif';
            const modeTag = mode === 'gale'
                ? (lang === 'zh' ? '疾风夜行 ×1.5 · 高速穿行' : 'GALE ×1.5 · HIGH-SPEED FLIGHT')
                : (lang === 'zh' ? '御风漫游 · 四幕天象渐变' : 'ZENITH · 4-ACT SHIFTING SKIES');
            ctx.fillText(modeTag, W * 0.5, cy + 28);

            ctx.fillStyle = '#fffaf0';
            ctx.font = '800 26px system-ui, "Microsoft YaHei", sans-serif';
            ctx.fillText(tr('flappyBirdTitle', '翼影穿行', 'Flappy Flight'), W * 0.5, cy + 62);

            ctx.fillStyle = '#cbd5e1';
            ctx.font = '600 14px system-ui, "Microsoft YaHei", sans-serif';
            ctx.fillText(tr('flappyTapToStart', '点击画面或按空格振翅启程', 'Click or press Space to take flight'), W * 0.5, cy + 96);
        }

        // Paused Banner
        if (paused && !gameOver) {
            ctx.fillStyle = 'rgba(10, 14, 24, 0.45)';
            ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = '#fffaf0';
            ctx.font = '800 28px system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tr('pausedStatus', '已暂停', 'Paused'), W * 0.5, H * 0.5);
        }

        ctx.restore();
    }

    function draw() {
        const pal = sampleActPalette();
        ctx.save();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        const jx = shakeTime > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
        const jy = shakeTime > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
        if (jx || jy || camImpulseX || camImpulseY) ctx.translate(jx + camImpulseX, jy + camImpulseY);

        drawSkyAndBackdrop(pal);
        for (const m of monoliths) drawMonolith(m, pal);
        drawGround(pal);

        // Shockwaves & Feathers / Sparks
        for (const sw of shockwaves) {
            ctx.save();
            ctx.globalAlpha = clamp(sw.life / sw.maxLife, 0, 1);
            ctx.strokeStyle = sw.color;
            ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }
        for (const p of particles) {
            ctx.save();
            ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
            ctx.fillStyle = p.color;
            if (p.feather) {
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.beginPath();
                ctx.ellipse(0, 0, p.r * 1.45, p.r * 0.42, 0, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }

        drawWingSpirit();

        // Floating Score / Graze / Shield Callouts
        for (const ft of floatTexts) {
            ctx.save();
            ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
            ctx.font = '800 15px system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(12, 16, 26, 0.72)';
            ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.restore();
        }

        drawCanvasHud();
        ctx.restore();
    }

    // =========================================================================
    // 7. Main Loop, Gamepad Polling & Controls
    // =========================================================================
    function pollGamepad() {
        if (!navigator.getGamepads) return;
        const pads = navigator.getGamepads();
        let pad = null;
        for (let i = 0; i < pads.length; i++) {
            if (pads[i] && pads[i].connected) { pad = pads[i]; break; }
        }
        if (!pad) return;
        const b = pad.buttons || [];
        const flapNow = Boolean((b[0] && b[0].pressed) || (b[1] && b[1].pressed));
        const startNow = Boolean(b[9] && b[9].pressed);
        if (flapNow && !gpPrev.flap) {
            if (gameOver) { reset(); flap(); }
            else flap();
        }
        if (startNow && !gpPrev.start) {
            if (gameOver) { reset(); flap(); }
            else if (!running) flap();
            else togglePause();
        }
        gpPrev.flap = flapNow;
        gpPrev.start = startNow;
    }

    function loop(ts) {
        if (document.hidden) {
            lastTs = 0;
            requestAnimationFrame(loop);
            return;
        }
        if (!lastTs) lastTs = ts;
        const rawDt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
        lastTs = ts;

        pollGamepad();

        if (running && !paused && !gameOver) {
            if (hitstopTimer > 0) hitstopTimer = Math.max(0, hitstopTimer - rawDt);
            else {
                accumulator += rawDt;
                while (accumulator >= FIXED_DT) {
                    stepPhysics(FIXED_DT);
                    accumulator -= FIXED_DT;
                    if (!running || gameOver) { accumulator = 0; break; }
                }
            }
        } else if (!paused) {
            worldTime += rawDt;
            if (!gameOver) {
                // Graceful idle hover bobbing before start
                scrollDist += 42 * rawDt;
                birdY = H * 0.46 + Math.sin(worldTime * 3.2) * 9;
                birdPitch = Math.cos(worldTime * 3.2) * 0.08;
                wingPhase += rawDt * 9.5;
                ribbon[0].x = BIRD_X - 16;
                ribbon[0].y = birdY + 2;
                for (let i = 1; i < ribbon.length; i++) {
                    ribbon[i].x = BIRD_X - 16 - i * 7.5;
                    ribbon[i].y = birdY + 2 + Math.sin(worldTime * 6 - i * 0.65) * 4.5;
                }
            }
        }

        updateEffects(rawDt);
        draw();
        requestAnimationFrame(loop);
    }

    function setMode(next) {
        if (next !== 'zenith' && next !== 'gale') return;
        if (mode === next) return;
        mode = next;
        try { localStorage.setItem(MODE_KEY, mode); } catch (_) {}
        reset();
    }

    canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (gameOver) { reset(); flap(); }
        else flap();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && gameOver) {
            e.preventDefault();
            reset();
            flap();
        } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            e.preventDefault();
            if (!e.repeat) {
                if (gameOver) { reset(); flap(); }
                else flap();
            }
        } else if ((e.key === 'p' || e.key === 'P') && !e.repeat) {
            togglePause();
        } else if ((e.key === 'r' || e.key === 'R') && !e.repeat && !e.ctrlKey && !e.metaKey) {
            reset();
            flap();
        }
    });

    startBtn.addEventListener('click', () => {
        if (gameOver) { reset(); flap(); return; }
        if (!running) flap();
        else togglePause();
    });
    newBtn.addEventListener('click', reset);
    if (modeZenithBtn) modeZenithBtn.addEventListener('click', () => setMode('zenith'));
    if (modeGaleBtn) modeGaleBtn.addEventListener('click', () => setMode('gale'));
    if (posterBtn) posterBtn.addEventListener('click', openFlightPoster);
    if (overRetryBtn) overRetryBtn.addEventListener('click', () => { reset(); flap(); });
    if (overPosterBtn) overPosterBtn.addEventListener('click', openFlightPoster);

    document.addEventListener('languageChanged', () => {
        updateHud();
        updateButtons();
        updateStatus();
        if (gameOver) showOverOverlay();
        draw();
    });

    initAmbient();
    reset();
    requestAnimationFrame(loop);
})();
