// flappy-bird.js
(function() {
    const canvas = document.getElementById('flappy-canvas');
    const statusEl = document.getElementById('flappy-status');
    const startBtn = document.getElementById('flappy-start');
    const newBtn = document.getElementById('flappy-new');
    const scoreEl = document.getElementById('flappy-score');
    const bestEl = document.getElementById('flappy-best');

    if (!canvas || !statusEl || !startBtn || !newBtn || !scoreEl || !bestEl) return;
    const ctx = canvas.getContext('2d');

    const BEST_KEY = 'flappyBestScore';
    const W = canvas.width;
    const H = canvas.height;

    const birdX = 140;
    const gravity = 0.32;
    const flapV = -6.4;
    const pipeW = 70;
    const spawnEvery = 1650; // ms

    let running = false;
    let paused = false;
    let gameOver = false;
    let score = 0;
    let best = 0;

    let birdY = H / 2;
    let birdV = 0;

    let pipes = [];
    let particles = [];
    let lastSpawn = 0;
    let lastTs = 0;

    function getLang() {
        const stored = localStorage.getItem('language');
        const nav = (navigator.language || navigator.userLanguage || 'en').split('-')[0];
        const lang = stored || nav;
        return ['zh', 'en'].includes(lang) ? lang : 'en';
    }

    function t(lang) {
        if (typeof getTranslationsForLang === 'function') return getTranslationsForLang(lang);
        return {};
    }

    function format(str, vars) {
        return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{${k}}`));
    }

    function readBest() {
        const n = Number(localStorage.getItem(BEST_KEY) || '0');
        return Number.isFinite(n) ? n : 0;
    }

    function writeBest(n) {
        localStorage.setItem(BEST_KEY, String(n));
    }

    function setHud() {
        const lang = getLang();
        const tr = t(lang);
        scoreEl.textContent = format(tr.scoreLabel || (lang === 'zh' ? '得分：{score}' : 'Score: {score}'), { score });
        bestEl.textContent = format(tr.bestLabel || (lang === 'zh' ? '最高分：{score}' : 'Best: {score}'), { score: best });
    }

    function updateButtons() {
        const lang = getLang();
        const tr = t(lang);
        if (!running) {
            startBtn.textContent = tr.start || (lang === 'zh' ? '开始' : 'Start');
        } else if (paused) {
            startBtn.textContent = tr.resume || (lang === 'zh' ? '继续' : 'Resume');
        } else {
            startBtn.textContent = tr.pause || (lang === 'zh' ? '暂停' : 'Pause');
        }
    }

    function setStatus(text) {
        statusEl.textContent = text;
    }

    function rand(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function difficulty() {
        const level = Math.floor(score / 5);
        return {
            gap: Math.max(155, 190 - level * 10),
            speed: Math.min(3, 2.2 + level * 0.18),
            level: level + 1
        };
    }

    function spawnPipe(ts) {
        const { gap } = difficulty();
        const margin = 60;
        const minY = margin + gap / 2;
        const maxY = H - margin - gap / 2;
        const previousY = pipes.at(-1)?.gapY || H / 2;
        const gapY = rand(Math.max(minY, previousY - 100), Math.min(maxY, previousY + 100));
        pipes.push({
            x: W + 40,
            gapY,
            gap,
            scored: false
        });
        lastSpawn = ts;
    }

    function reset() {
        running = false;
        paused = false;
        gameOver = false;
        score = 0;
        best = readBest();
        birdY = H / 2;
        birdV = 0;
        pipes = [];
        particles = [];
        lastSpawn = 0;
        lastTs = 0;
        setHud();
        updateButtons();
        const lang = getLang();
        const tr = t(lang);
        setStatus(tr.flappyReady || (lang === 'zh' ? '准备就绪' : 'Ready'));
        draw();
    }

    function flap() {
        if (gameOver) return;
        if (!running) {
            running = true;
            paused = false;
            birdV = flapV;
            updateButtons();
            const lang = getLang();
            const tr = t(lang);
            setStatus(tr.flappyRunning || (lang === 'zh' ? '进行中' : 'Running'));
            return;
        }
        if (paused) return;
        birdV = flapV;
    }

    function togglePause() {
        if (!running || gameOver) return;
        paused = !paused;
        updateButtons();
        const lang = getLang();
        const tr = t(lang);
        setStatus(paused
            ? (tr.pausedStatus || (lang === 'zh' ? '已暂停' : 'Paused'))
            : (tr.flappyRunning || (lang === 'zh' ? '进行中' : 'Running')));
    }

    function collide() {
        const birdR = 14;
        // ground / ceiling
        if (birdY + birdR >= H - 40) return true;
        if (birdY - birdR <= 0) return true;

        for (const p of pipes) {
            const px = p.x;
            if (birdX + birdR < px || birdX - birdR > px + pipeW) continue;
            const topH = p.gapY - p.gap / 2;
            const botY = p.gapY + p.gap / 2;
            if (birdY - birdR < topH || birdY + birdR > botY) return true;
        }
        return false;
    }

    function step(ts) {
        if (!running || paused || gameOver) return;
        const dt = Math.min(32, ts - (lastTs || ts));
        lastTs = ts;

        birdV += gravity * (dt / 16.67);
        birdY += birdV * (dt / 16.67);

        if (!lastSpawn || ts - lastSpawn >= spawnEvery) spawnPipe(ts);

        for (const p of pipes) {
            p.x -= difficulty().speed * (dt / 16.67);
            if (!p.scored && p.x + pipeW < birdX) {
                p.scored = true;
                score += 1;
                if (score > best) {
                    best = score;
                    writeBest(best);
                    document.dispatchEvent(new Event('gameverseStatsUpdated'));
                }
                setHud();
                if (score % 5 === 0) {
                    const lang = getLang();
                    const tr = t(lang);
                    setStatus(format(tr.flappyLevelUp || (lang === 'zh' ? '加速！第 {level} 阶段' : 'Speed up! Level {level}'), difficulty()));
                }
            }
        }
        pipes = pipes.filter(p => p.x + pipeW > -80);

        if (collide()) {
            gameOver = true;
            running = false;
            updateButtons();
            const lang = getLang();
            const tr = t(lang);
            setStatus(tr.gameOver || (lang === 'zh' ? '游戏结束' : 'Game Over'));
        }
    }

    function drawCloud(x, y, scale, color) {
        ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(0, 12, 22, 0, Math.PI * 2); ctx.arc(25, 4, 30, 0, Math.PI * 2);
        ctx.arc(58, 14, 20, 0, Math.PI * 2); ctx.roundRect(-18, 12, 92, 25, 12); ctx.fill(); ctx.restore();
    }

    function draw() {
        const isDark = document.body.classList.contains('dark-theme');
        ctx.clearRect(0, 0, W, H);
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, isDark ? '#172554' : '#72c9ff');
        sky.addColorStop(.55, isDark ? '#334155' : '#c8e9ff');
        sky.addColorStop(1, isDark ? '#475569' : '#ffe5a8');
        ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = isDark ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.72)';
        ctx.beginPath(); ctx.arc(W - 105, 105, 38, 0, Math.PI * 2); ctx.fill();
        drawCloud(90, 110, .65, isDark ? 'rgba(226,232,240,.16)' : 'rgba(255,255,255,.58)');
        drawCloud(350, 210, .45, isDark ? 'rgba(226,232,240,.12)' : 'rgba(255,255,255,.42)');
        // layered hills
        ctx.fillStyle = isDark ? '#1e3a3a' : '#92d6a1'; ctx.beginPath(); ctx.moveTo(0,H-100);
        ctx.quadraticCurveTo(100,H-190,220,H-105);ctx.quadraticCurveTo(330,H-215,480,H-105);ctx.lineTo(W,H-40);ctx.lineTo(0,H-40);ctx.fill();
        ctx.fillStyle = isDark ? '#173b35' : '#5fbd77'; ctx.beginPath();ctx.moveTo(0,H-65);ctx.quadraticCurveTo(140,H-145,280,H-60);ctx.quadraticCurveTo(390,H-135,520,H-55);ctx.lineTo(W,H-40);ctx.lineTo(0,H-40);ctx.fill();
        // pipes with caps, shading, and highlights
        for (const p of pipes) {
            const topH = p.gapY - p.gap / 2, botY = p.gapY + p.gap / 2;
            const pipe = ctx.createLinearGradient(p.x, 0, p.x + pipeW, 0);
            pipe.addColorStop(0, isDark ? '#167c63' : '#168f63'); pipe.addColorStop(.32, isDark ? '#45d6a5' : '#49d18e'); pipe.addColorStop(1, isDark ? '#0b4f43' : '#08724f');
            ctx.fillStyle = pipe; ctx.fillRect(p.x, 0, pipeW, topH); ctx.fillRect(p.x, botY, pipeW, H - 40 - botY);
            ctx.fillStyle = isDark ? '#72f1bf' : '#a5f3c6'; ctx.fillRect(p.x + 10, 0, 6, Math.max(0, topH - 14)); ctx.fillRect(p.x + 10, botY + 14, 6, Math.max(0, H - 54 - botY));
            ctx.fillStyle = isDark ? '#0d5c4d' : '#0b7653'; ctx.fillRect(p.x - 7, topH - 15, pipeW + 14, 15); ctx.fillRect(p.x - 7, botY, pipeW + 14, 15);
        }
        // scrolling grass-and-earth ground band matching the H - 40 collision floor
        const groundY = H - 40;
        const groundGrad = ctx.createLinearGradient(0, groundY, 0, H);
        groundGrad.addColorStop(0, isDark ? '#3a2d24' : '#d7b377');
        groundGrad.addColorStop(1, isDark ? '#241b16' : '#b88b4a');
        ctx.fillStyle = groundGrad;
        ctx.fillRect(0, groundY, W, 40);
        ctx.fillStyle = isDark ? '#277a58' : '#58b368';
        ctx.fillRect(0, groundY, W, 10);
        ctx.fillStyle = isDark ? '#39a377' : '#85d67c';
        ctx.fillRect(0, groundY, W, 3);
        const stripeOffset = running && !paused ? Math.floor((performance.now() * 0.12) % 28) : 0;
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.22)';
        for (let gx = -stripeOffset; gx < W + 28; gx += 28) {
            ctx.beginPath();
            ctx.moveTo(gx, groundY + 10);
            ctx.lineTo(gx + 10, groundY + 2);
            ctx.lineTo(gx + 18, groundY + 2);
            ctx.lineTo(gx + 8, groundY + 10);
            ctx.closePath();
            ctx.fill();
        }
        // animated dust/bird trail
        if (running && !paused) particles.push({x:birdX-18,y:birdY+6,life:1});
        particles = particles.filter(p=>{p.x-=1.4;p.life-=.06;return p.life>0;});
        particles.forEach(p=>{ctx.fillStyle=`rgba(255,255,255,${p.life*.45})`;ctx.beginPath();ctx.arc(p.x,p.y,3*p.life,0,Math.PI*2);ctx.fill();});
        // bird with wing, belly, eye, beak, and tail
        ctx.save(); ctx.translate(birdX,birdY); ctx.rotate(Math.max(-.45,Math.min(.6,birdV/14)));
        ctx.fillStyle='#f6b93b';ctx.beginPath();ctx.moveTo(-13,3);ctx.lineTo(-27,0);ctx.lineTo(-14,12);ctx.closePath();ctx.fill();
        ctx.fillStyle='#f9ca65';ctx.beginPath();ctx.ellipse(0,0,18,15,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#ffeaa7';ctx.beginPath();ctx.ellipse(-3,5,10,8,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#e1a12e';ctx.beginPath();ctx.ellipse(-3,6+Math.sin(performance.now()/90)*2,11,5,-.2,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(7,-6,6,0,Math.PI*2);ctx.fill();ctx.fillStyle='#263238';ctx.beginPath();ctx.arc(9,-6,2.5,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#e17055';ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(29,5);ctx.lineTo(15,10);ctx.closePath();ctx.fill();ctx.restore();
        ctx.fillStyle=isDark?'#fff':'rgba(24,39,60,.85)';ctx.font='800 30px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText(String(score),W/2,16);
        if (!running&&!gameOver) {ctx.fillStyle='rgba(15,23,42,.25)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='800 22px system-ui,sans-serif';const tr=t(getLang());ctx.fillText(tr.flappyTapToStart||(getLang()==='zh'?'点击/空格开始':'Click/Space to start'),W/2,H/2-10);}
        if (gameOver) {ctx.fillStyle='rgba(15,23,42,.42)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='800 30px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';const tr=t(getLang());ctx.fillText(tr.gameOver||(getLang()==='zh'?'游戏结束':'Game Over'),W/2,H/2-16);ctx.font='600 18px system-ui,sans-serif';ctx.fillText(tr.flappyRestartHint||(getLang()==='zh'?'点击新游戏重新开始':'Press New Game to restart'),W/2,H/2+22);}
    }

    function loop(ts) {
        step(ts);
        draw();
        requestAnimationFrame(loop);
    }

    canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        flap();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && gameOver) {
            e.preventDefault();
            reset();
            flap();
        } else if (e.key === ' ' || e.code === 'Space') {
            e.preventDefault();
            flap();
        } else if (e.key === 'p' || e.key === 'P') {
            togglePause();
        }
    });

    startBtn.addEventListener('click', () => {
        if (gameOver) return;
        if (!running) {
            flap();
        } else {
            togglePause();
        }
    });

    newBtn.addEventListener('click', reset);
    document.addEventListener('languageChanged', () => {
        setHud();
        updateButtons();
        if (gameOver) return;
        const lang = getLang();
        const tr = t(lang);
        if (!running) setStatus(tr.flappyReady || (lang === 'zh' ? '准备就绪' : 'Ready'));
        else if (paused) setStatus(tr.pausedStatus || (lang === 'zh' ? '已暂停' : 'Paused'));
        else setStatus(tr.flappyRunning || (lang === 'zh' ? '进行中' : 'Running'));
    });

    reset();
    requestAnimationFrame(loop);
})();
