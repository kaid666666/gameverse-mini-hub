// snake.js — Precision Snake with Input Queue, Fair Spawns, Swipe Controls & Polished Canvas
(function () {
    'use strict';

    const canvas = document.getElementById('snake-canvas');
    const statusEl = document.getElementById('snake-status');
    const startBtn = document.getElementById('snake-start');
    const newBtn = document.getElementById('snake-new');
    const scoreEl = document.getElementById('snake-score');
    const highScoreEl = document.getElementById('snake-high-score');

    const obstacleModeCheckbox = document.getElementById('obstacle-mode');
    const wallModeCheckbox = document.getElementById('wall-mode');
    const portalModeCheckbox = document.getElementById('portal-mode');
    const difficultySelect = document.getElementById('difficulty');

    if (!canvas || !statusEl || !startBtn || !newBtn || !scoreEl || !highScoreEl) return;
    const ctx = canvas.getContext('2d');

    const BOARD_SIZE = 480;
    const GRID = 20;
    const CELL = BOARD_SIZE / GRID;
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = BOARD_SIZE * DPR;
    canvas.height = BOARD_SIZE * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const KEY = 'snakeHighScore';
    const DIFFICULTY_SPEEDS = {
        easy: 145,
        normal: 108,
        hard: 72,
        extreme: 46
    };

    let running = false;
    let paused = false;
    let gameOver = false;
    let won = false;
    let dir = { x: 1, y: 0 };
    let dirQueue = [];
    let snake = [];
    let food = { x: 12, y: 10 };
    let score = 0;
    let lastTick = 0;
    let tickMs = 108;
    let particles = [];

    let obstacles = [];
    let portals = [];
    let obstacleMode = false;
    let wallMode = false;
    let portalMode = false;

    function getLang() {
        const stored = localStorage.getItem('language');
        const nav = (navigator.language || navigator.userLanguage || 'en').split('-')[0];
        const lang = stored || nav;
        return lang === 'zh' || lang === 'en' ? lang : 'en';
    }

    function t(lang) {
        if (typeof getTranslationsForLang === 'function') return getTranslationsForLang(lang);
        return {};
    }

    function format(str, vars) {
        return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{${k}}`));
    }

    function cssVar(name, fallback) {
        const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        return v || fallback;
    }

    function readHighScore() {
        const n = Number(localStorage.getItem(KEY) || '0');
        return Number.isFinite(n) && n > 0 ? n : 0;
    }

    function writeHighScore(n) {
        localStorage.setItem(KEY, String(n));
        document.dispatchEvent(new Event('gameverseStatsUpdated'));
    }

    function setHud() {
        const lang = getLang();
        const tr = t(lang);
        const hi = readHighScore();
        scoreEl.textContent = format(tr.snakeScore || (lang === 'zh' ? '得分：{score}' : 'Score: {score}'), { score });
        highScoreEl.textContent = format(tr.snakeHighScore || (lang === 'zh' ? '最高分：{score}' : 'High Score: {score}'), { score: hi });
    }

    function setStatus(text) {
        statusEl.textContent = text;
    }

    function getSafeStartCorridor() {
        const safe = new Set();
        for (const p of snake) safe.add(`${p.x},${p.y}`);
        // Keep 5 cells directly ahead of starting head completely clear of unfair instant-death spawns
        for (let dx = 1; dx <= 5; dx++) {
            safe.add(`${(snake[0].x + dx) % GRID},${snake[0].y}`);
        }
        return safe;
    }

    function getFreeCells(extraBlocked) {
        const blocked = new Set(extraBlocked || []);
        snake.forEach(p => blocked.add(`${p.x},${p.y}`));
        obstacles.forEach(o => blocked.add(`${o.x},${o.y}`));
        portals.forEach(p => blocked.add(`${p.x},${p.y}`));
        const free = [];
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                if (!blocked.has(`${x},${y}`)) free.push({ x, y });
            }
        }
        return free;
    }

    function spawnFood() {
        const free = getFreeCells();
        if (free.length === 0) {
            won = true;
            gameOver = true;
            running = false;
            return false;
        }
        food = free[Math.floor(Math.random() * free.length)];
        return true;
    }

    function generateObstacles() {
        obstacles = [];
        if (!obstacleMode) return;
        const count = Math.floor(GRID * GRID * 0.075);
        const safe = getSafeStartCorridor();
        const free = getFreeCells(safe);
        for (let i = 0; i < count && free.length > 0; i++) {
            const idx = Math.floor(Math.random() * free.length);
            obstacles.push(free.splice(idx, 1)[0]);
        }
    }

    function generatePortals() {
        portals = [];
        if (!portalMode) return;
        const safe = getSafeStartCorridor();
        const free = getFreeCells(safe);
        for (let i = 0; i < 2 && free.length >= 2; i++) {
            const a = free.splice(Math.floor(Math.random() * free.length), 1)[0];
            // Pick partner at least 5 tiles away so teleporting feels meaningful
            const far = free.filter(p => Math.hypot(p.x - a.x, p.y - a.y) >= 5);
            const pool = far.length ? far : free;
            const b = pool[Math.floor(Math.random() * pool.length)];
            const bIdx = free.indexOf(b);
            if (bIdx >= 0) free.splice(bIdx, 1);
            portals.push({ x: a.x, y: a.y, linkedX: b.x, linkedY: b.y, color: i });
            portals.push({ x: b.x, y: b.y, linkedX: a.x, linkedY: a.y, color: i });
        }
    }

    function spawnEatParticles(gx, gy, color) {
        const cx = gx * CELL + CELL * 0.5;
        const cy = gy * CELL + CELL * 0.5;
        for (let i = 0; i < 10; i++) {
            const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
            const spd = 1.4 + Math.random() * 2.2;
            particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 1,
                color
            });
        }
    }

    function reset() {
        running = false;
        paused = false;
        gameOver = false;
        won = false;
        dir = { x: 1, y: 0 };
        dirQueue = [];
        particles = [];
        snake = [
            { x: 6, y: 10 },
            { x: 5, y: 10 },
            { x: 4, y: 10 }
        ];
        score = 0;

        obstacleMode = Boolean(obstacleModeCheckbox && obstacleModeCheckbox.checked);
        wallMode = Boolean(wallModeCheckbox && wallModeCheckbox.checked);
        portalMode = Boolean(portalModeCheckbox && portalModeCheckbox.checked);

        const difficulty = difficultySelect ? difficultySelect.value : 'normal';
        tickMs = DIFFICULTY_SPEEDS[difficulty] || DIFFICULTY_SPEEDS.normal;

        obstacles = [];
        portals = [];
        generateObstacles();
        generatePortals();
        spawnFood();

        setHud();
        updateButtons();
        draw(performance.now());
        const lang = getLang();
        const tr = t(lang);
        setStatus(tr.snakeReady || (lang === 'zh' ? '准备就绪' : 'Ready'));
    }

    function updateButtons() {
        const lang = getLang();
        const tr = t(lang);
        if (!running) {
            startBtn.textContent = tr.start || (lang === 'zh' ? '开始' : 'Start');
            return;
        }
        startBtn.textContent = paused
            ? (tr.resume || (lang === 'zh' ? '继续' : 'Resume'))
            : (tr.pause || (lang === 'zh' ? '暂停' : 'Pause'));
    }

    function colors() {
        const isDark = document.body.classList.contains('dark-theme');
        return {
            bgA: isDark ? '#18212b' : '#f7f4ec',
            bgB: isDark ? '#1c2733' : '#f0ebe0',
            snakeBody: cssVar('--primary-color', '#6c5ce7'),
            snakeTail: isDark ? '#a29bfe' : '#8b7cf6',
            head: isDark ? '#2dd4bf' : '#009688',
            food: '#ff5e7e',
            foodHighlight: '#ffd6df',
            obstacleTop: isDark ? '#e17055' : '#c0392b',
            obstacleBot: isDark ? '#9e3b2b' : '#8e241b',
            portal1: '#38bdf8',
            portal2: '#34d399',
            text: isDark ? '#f1f5f9' : '#1e293b'
        };
    }

    function draw(now) {
        const ts = now || performance.now();
        const c = colors();
        ctx.save();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);

        // Subtle alternating checkerboard turf
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                ctx.fillStyle = (x + y) % 2 === 0 ? c.bgA : c.bgB;
                ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
            }
        }

        // Obstacles (beveled stone blocks)
        for (const obs of obstacles) {
            const ox = obs.x * CELL + 2;
            const oy = obs.y * CELL + 2;
            const os = CELL - 4;
            const grad = ctx.createLinearGradient(ox, oy, ox, oy + os);
            grad.addColorStop(0, c.obstacleTop);
            grad.addColorStop(1, c.obstacleBot);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(ox, oy, os, os, 5);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(ox + 3, oy + 2, os - 6, 3);
        }

        // Animated swirling portals
        for (const portal of portals) {
            const pc = portal.color === 0 ? c.portal1 : c.portal2;
            const cx = portal.x * CELL + CELL * 0.5;
            const cy = portal.y * CELL + CELL * 0.5;
            const pulse = 1 + 0.1 * Math.sin(ts * 0.006 + portal.color);

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(ts * 0.003 * (portal.color === 0 ? 1 : -1));
            ctx.strokeStyle = pc;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, (CELL * 0.38) * pulse, 0, Math.PI * 1.5);
            ctx.stroke();

            ctx.fillStyle = pc;
            ctx.globalAlpha = 0.25;
            ctx.beginPath();
            ctx.arc(0, 0, CELL * 0.34, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Food (pulsing berry/apple with leaf & shine)
        if (!won) {
            const fx = food.x * CELL + CELL * 0.5;
            const fy = food.y * CELL + CELL * 0.5;
            const pulse = 1 + 0.08 * Math.sin(ts * 0.008);
            const r = (CELL * 0.36) * pulse;

            ctx.fillStyle = 'rgba(255, 94, 126, 0.22)';
            ctx.beginPath();
            ctx.arc(fx, fy, r + 4, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = c.food;
            ctx.beginPath();
            ctx.arc(fx, fy + 1, r, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = c.foodHighlight;
            ctx.beginPath();
            ctx.arc(fx - r * 0.32, fy - r * 0.22, r * 0.28, 0, Math.PI * 2);
            ctx.fill();

            // Tiny leaf
            ctx.fillStyle = '#2ecc71';
            ctx.beginPath();
            ctx.ellipse(fx + 2, fy - r - 1, 4, 2.2, -0.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Snake (tapered rounded segments from tail to head)
        for (let i = snake.length - 1; i >= 0; i--) {
            const p = snake[i];
            const ratio = snake.length > 1 ? i / (snake.length - 1) : 0;
            const pad = i === 0 ? 1.5 : 2.2 + ratio * 2.4;
            const size = CELL - pad * 2;
            const sx = p.x * CELL + pad;
            const sy = p.y * CELL + pad;

            ctx.fillStyle = i === 0 ? c.head : (i % 2 === 0 ? c.snakeBody : c.snakeTail);
            ctx.beginPath();
            ctx.roundRect(sx, sy, size, size, i === 0 ? 7 : 6);
            ctx.fill();

            // Eyes on head facing movement direction
            if (i === 0) {
                const cx = p.x * CELL + CELL * 0.5;
                const cy = p.y * CELL + CELL * 0.5;
                const ex1 = cx + dir.x * 4 - dir.y * 4.5;
                const ey1 = cy + dir.y * 4 + dir.x * 4.5;
                const ex2 = cx + dir.x * 4 + dir.y * 4.5;
                const ey2 = cy + dir.y * 4 - dir.x * 4.5;

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(ex1, ey1, 3.1, 0, Math.PI * 2);
                ctx.arc(ex2, ey2, 3.1, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#141e28';
                ctx.beginPath();
                ctx.arc(ex1 + dir.x * 1.1, ey1 + dir.y * 1.1, 1.5, 0, Math.PI * 2);
                ctx.arc(ex2 + dir.x * 1.1, ey2 + dir.y * 1.1, 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Eat burst particles
        for (let i = particles.length - 1; i >= 0; i--) {
            const pt = particles[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.life -= 0.06;
            if (pt.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            ctx.globalAlpha = pt.life;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 3.2 * pt.life, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (gameOver) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
            ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);
            ctx.fillStyle = '#ffffff';
            ctx.font = '800 30px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const lang = getLang();
            const tr = t(lang);
            const label = won
                ? (lang === 'zh' ? '满分通关！' : 'Perfect Clear!')
                : (tr.gameOver || (lang === 'zh' ? '游戏结束' : 'Game Over'));
            ctx.fillText(label, BOARD_SIZE / 2, BOARD_SIZE / 2);
        }

        ctx.restore();
    }

    function endGame() {
        gameOver = true;
        running = false;
        const hi = readHighScore();
        if (score > hi) writeHighScore(score);
        setHud();
        updateButtons();
        const lang = getLang();
        const tr = t(lang);
        setStatus(tr.gameOver || (lang === 'zh' ? '游戏结束' : 'Game Over'));
    }

    function tick() {
        if (!running || paused || gameOver) return;

        if (dirQueue.length > 0) {
            dir = dirQueue.shift();
        }

        const head = snake[0];
        let nx = head.x + dir.x;
        let ny = head.y + dir.y;

        if (wallMode) {
            if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
                endGame();
                return;
            }
        } else {
            nx = (nx + GRID) % GRID;
            ny = (ny + GRID) % GRID;
        }

        for (const obs of obstacles) {
            if (obs.x === nx && obs.y === ny) {
                endGame();
                return;
            }
        }

        for (const portal of portals) {
            if (portal.x === nx && portal.y === ny) {
                nx = portal.linkedX;
                ny = portal.linkedY;
                spawnEatParticles(nx, ny, portal.color === 0 ? '#38bdf8' : '#34d399');
                break;
            }
        }

        const willEat = nx === food.x && ny === food.y;
        // Allow stepping into the tail cell that is about to vacate if not growing
        const bodyCheckLen = willEat ? snake.length : snake.length - 1;
        for (let i = 0; i < bodyCheckLen; i++) {
            if (snake[i].x === nx && snake[i].y === ny) {
                endGame();
                return;
            }
        }

        snake.unshift({ x: nx, y: ny });

        if (willEat) {
            score += 1;
            spawnEatParticles(nx, ny, '#ff7675');
            const hi = readHighScore();
            if (score > hi) writeHighScore(score);
            if (!spawnFood()) {
                updateButtons();
                const lang = getLang();
                setStatus(lang === 'zh' ? '满分通关！' : 'Perfect Clear!');
            }
            setHud();
        } else {
            snake.pop();
        }
    }

    function loop(ts) {
        if (!lastTick) lastTick = ts;
        if (running && !paused && !gameOver) {
            const delta = ts - lastTick;
            if (delta >= tickMs) {
                lastTick = ts;
                tick();
            }
        } else {
            lastTick = ts;
        }
        draw(ts);
        requestAnimationFrame(loop);
    }

    function queueDirection(dx, dy) {
        if (gameOver) return;
        if (!running) {
            running = true;
            paused = false;
            updateButtons();
            const lang = getLang();
            const tr = t(lang);
            setStatus(tr.snakeRunning || (lang === 'zh' ? '进行中' : 'Running'));
        }
        if (paused) return;

        const ref = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : dir;
        if ((dx === ref.x && dy === ref.y) || (dx === -ref.x && dy === -ref.y)) return;
        if (dirQueue.length < 2) {
            dirQueue.push({ x: dx, y: dy });
        } else {
            dirQueue[1] = { x: dx, y: dy };
        }
    }

    function toggleStartPause() {
        const lang = getLang();
        const tr = t(lang);

        if (gameOver) {
            reset();
        }

        if (!running) {
            running = true;
            paused = false;
            updateButtons();
            setStatus(tr.snakeRunning || (lang === 'zh' ? '进行中' : 'Running'));
            return;
        }

        paused = !paused;
        updateButtons();
        setStatus(paused
            ? (tr.pausedStatus || (lang === 'zh' ? '已暂停' : 'Paused'))
            : (tr.snakeRunning || (lang === 'zh' ? '进行中' : 'Running')));
    }

    function bindControls() {
        document.addEventListener('keydown', (e) => {
            const code = e.code;
            if (code === 'ArrowUp' || code === 'KeyW') {
                e.preventDefault();
                queueDirection(0, -1);
            } else if (code === 'ArrowDown' || code === 'KeyS') {
                e.preventDefault();
                queueDirection(0, 1);
            } else if (code === 'ArrowLeft' || code === 'KeyA') {
                e.preventDefault();
                queueDirection(-1, 0);
            } else if (code === 'ArrowRight' || code === 'KeyD') {
                e.preventDefault();
                queueDirection(1, 0);
            } else if (code === 'Space') {
                e.preventDefault();
                toggleStartPause();
            } else if (e.key === 'Enter' && gameOver) {
                e.preventDefault();
                toggleStartPause();
            }
        });

        // Touch swipe controls directly on the canvas
        let swipeX = 0;
        let swipeY = 0;
        canvas.addEventListener('touchstart', (e) => {
            if (!e.touches.length) return;
            swipeX = e.touches[0].clientX;
            swipeY = e.touches[0].clientY;
        }, { passive: true });

        canvas.addEventListener('touchend', (e) => {
            if (!e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - swipeX;
            const dy = e.changedTouches[0].clientY - swipeY;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) {
                queueDirection(dx > 0 ? 1 : -1, 0);
            } else {
                queueDirection(0, dy > 0 ? 1 : -1);
            }
        }, { passive: true });

        const tap = (selector, dx, dy) => {
            const el = document.querySelector(selector);
            if (!el) return;
            el.addEventListener('click', () => queueDirection(dx, dy));
        };

        tap('.snake-dpad .up', 0, -1);
        tap('.snake-dpad .down', 0, 1);
        tap('.snake-dpad .left', -1, 0);
        tap('.snake-dpad .right', 1, 0);
    }

    startBtn.addEventListener('click', toggleStartPause);
    newBtn.addEventListener('click', reset);
    [obstacleModeCheckbox, wallModeCheckbox, portalModeCheckbox, difficultySelect]
        .filter(Boolean)
        .forEach(control => control.addEventListener('change', reset));

    document.addEventListener('languageChanged', () => {
        setHud();
        updateButtons();
        if (gameOver) return;
        const lang = getLang();
        const tr = t(lang);
        if (!running) setStatus(tr.snakeReady || (lang === 'zh' ? '准备就绪' : 'Ready'));
        else if (paused) setStatus(tr.pausedStatus || (lang === 'zh' ? '已暂停' : 'Paused'));
        else setStatus(tr.snakeRunning || (lang === 'zh' ? '进行中' : 'Running'));
    });

    bindControls();
    reset();
    requestAnimationFrame(loop);
})();
