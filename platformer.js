(function () {
    const canvas = document.getElementById('platformer-canvas');
    const startBtn = document.getElementById('platformer-start');
    const newBtn = document.getElementById('platformer-new');
    const statusEl = document.getElementById('platformer-status');
    const scoreEl = document.getElementById('platformer-score');
    const livesEl = document.getElementById('platformer-lives');
    const levelEl = document.getElementById('platformer-level');
    if (!canvas || !startBtn || !newBtn || !statusEl) return;

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const keys = new Set();
    const pressed = new Set();
    const GRAVITY = 1450;
    const MOVE_SPEED = 260;
    const JUMP_SPEED = -560;
    const PLAYER = { w: 28, h: 38 };

    const player = { x: 60, y: 420, w: PLAYER.w, h: PLAYER.h, vx: 0, vy: 0, onGround: false, coyote: 0, spawnX: 60, spawnY: 420 };
    let level = null;
    let levelIndex = 1;
    let runSeed = 0;
    let score = 0;
    let lives = 3;
    let running = false;
    let paused = false;
    let finished = false;
    let levelClear = false;
    let cameraX = 0;
    let lastTime = 0;
    let nextLevelTimer = null;
    let particles = [];

    const language = () => localStorage.getItem('language') || 'zh';
    const text = (key, zh, en) => {
        const table = typeof getTranslationsForLang === 'function' ? getTranslationsForLang(language()) : {};
        return table[key] || (language() === 'zh' ? zh : en);
    };

    function rng(seed) {
        let value = seed >>> 0;
        return () => {
            value = (value * 1664525 + 1013904223) >>> 0;
            return value / 4294967296;
        };
    }

    function generateLevel(stage) {
        const random = rng((runSeed + stage * 2654435761) >>> 0);
        const platforms = [[0, 500, 300, 40]];
        const stars = [];
        const enemies = [];
        let x = 380;
        let y = 415;
        let previous = platforms[0];
        const count = 9 + Math.min(3, stage);

        for (let i = 0; i < count; i++) {
            const gap = 55 + Math.floor(random() * 75);
            const width = 130 + Math.floor(random() * 95);
            const vertical = Math.floor(random() * 151) - 75;
            y = Math.max(270, Math.min(430, y + vertical));
            x = previous[0] + previous[2] + gap;
            const platform = [x, y, width, 18];
            platforms.push(platform);
            stars.push({ x: x + width * (.34 + random() * .28), y: y - 38, got: false });
            if (i > 0 && i % 2 === 1 && width > 155) {
                enemies.push({ x: x + width * .58, y: y - 30, dir: random() > .5 ? 1 : -1, w: 30, h: 28, dead: false, origin: x + width * .58 });
            }
            previous = platform;
        }

        const checkpointPlatform = platforms[Math.floor(platforms.length / 2)];
        const goalPlatform = platforms[platforms.length - 1];
        return {
            width: goalPlatform[0] + goalPlatform[2] + 260,
            platforms,
            stars,
            enemies,
            checkpoint: { x: checkpointPlatform[0] + 24, y: checkpointPlatform[1] - PLAYER.h },
            goal: { x: goalPlatform[0] + goalPlatform[2] - 32, y: goalPlatform[1] - 132 },
            theme: stage % 3
        };
    }

    function cloneLevel() { level = generateLevel(levelIndex); }
    function setStatus() {
        statusEl.textContent = levelClear ? text('platformerLevelClear', '关卡完成，准备下一关…', 'Level clear — next stage…')
            : finished ? text('gameOver', '游戏结束', 'Game over')
                : paused ? text('pausedStatus', '已暂停', 'Paused')
                    : running ? text('platformerRunning', '冒险中', 'Adventure running')
                        : text('platformerReady', '准备出发', 'Ready');
    }
    function setHud() {
        if (scoreEl) scoreEl.textContent = text('scoreLabel', '得分：{score}', 'Score: {score}').replace('{score}', score);
        const levelText = text('platformerLevel', '关卡', 'Level');
        const livesText = text('platformerLives', '生命：{lives}', 'Lives: {lives}').replace('{lives}', lives);
        if (livesEl) livesEl.textContent = `${levelText} ${levelIndex} · ${livesText}`;
        if (levelEl) levelEl.textContent = `${levelText} ${levelIndex}`;
    }
    function resetPlayer() { player.x = player.spawnX; player.y = player.spawnY; player.vx = 0; player.vy = 0; player.onGround = false; player.coyote = 0; cameraX = Math.max(0, player.x - W * .35); }
    function newGame() { clearTimeout(nextLevelTimer); runSeed = Math.floor(Math.random() * 0xffffffff); levelIndex = 1; score = 0; lives = 3; running = false; paused = false; finished = false; levelClear = false; particles = []; cloneLevel(); player.spawnX = 60; player.spawnY = 462; resetPlayer(); startBtn.disabled = false; setHud(); setStatus(); draw(); }
    function begin() { if (finished) newGame(); running = true; paused = false; startBtn.disabled = true; setStatus(); }
    function restartAtCheckpoint() { lives -= 1; if (lives <= 0) { finished = true; running = false; startBtn.disabled = false; setStatus(); return; } resetPlayer(); setHud(); setStatus(); }
    function rectsOverlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
    function jumpPressed() { return pressed.has('Space') || pressed.has('ArrowUp') || pressed.has('KeyW'); }

    function update(dt) {
        if (!running || paused || finished || levelClear) return;
        const left = keys.has('ArrowLeft') || keys.has('KeyA');
        const right = keys.has('ArrowRight') || keys.has('KeyD');
        player.vx = (right ? MOVE_SPEED : 0) - (left ? MOVE_SPEED : 0);
        if (jumpPressed() && (player.onGround || player.coyote > 0)) { player.vy = JUMP_SPEED; player.onGround = false; player.coyote = 0; pressed.delete('Space'); pressed.delete('ArrowUp'); pressed.delete('KeyW'); }
        player.vy += GRAVITY * dt;
        const previousBottom = player.y + player.h;
        player.x = Math.max(0, Math.min(level.width - player.w, player.x + player.vx * dt));
        player.y += player.vy * dt;
        player.onGround = false;
        for (const [x, y, width, height] of level.platforms) {
            if (player.vy >= 0 && previousBottom <= y + 10 && player.y + player.h >= y && player.x + player.w > x && player.x < x + width) { player.y = y - player.h; player.vy = 0; player.onGround = true; player.coyote = .1; }
        }
        if (!player.onGround) player.coyote = Math.max(0, player.coyote - dt);
        if (player.y > H + 100) { restartAtCheckpoint(); return; }
        if (player.x > level.checkpoint.x && player.spawnX < level.checkpoint.x) { player.spawnX = level.checkpoint.x; player.spawnY = level.checkpoint.y; }
        for (const star of level.stars) if (!star.got && Math.hypot(player.x + player.w / 2 - star.x, player.y + player.h / 2 - star.y) < 32) { star.got = true; score += 1; burst(star.x, star.y, '#ffe066'); }
        for (const enemy of level.enemies) {
            if (enemy.dead) continue;
            enemy.x += enemy.dir * 48 * dt;
            if (Math.abs(enemy.x - enemy.origin) > 85) enemy.dir *= -1;
            const er = { x: enemy.x, y: enemy.y, w: enemy.w, h: enemy.h };
            if (rectsOverlap(player, er)) { if (player.vy > 0 && player.y + player.h - enemy.y < 20) { enemy.dead = true; player.vy = JUMP_SPEED * .5; score += 2; burst(enemy.x + 15, enemy.y + 12, '#ff9f7f'); } else { restartAtCheckpoint(); return; } }
        }
        const goal = { x: level.goal.x, y: level.goal.y, w: 30, h: 132 };
        if (rectsOverlap(player, goal)) { levelClear = true; running = false; score += 10; burst(level.goal.x, level.goal.y, '#ffdf75'); setHud(); setStatus(); nextLevelTimer = setTimeout(() => { levelIndex += 1; levelClear = false; cloneLevel(); player.spawnX = 60; player.spawnY = 462; resetPlayer(); running = true; setHud(); setStatus(); }, 1000); }
        cameraX += ((player.x - W * .38) - cameraX) * Math.min(1, dt * 8); cameraX = Math.max(0, Math.min(level.width - W, cameraX));
        particles = particles.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 2; return p.life > 0; });
    }
    function burst(x, y, color) { for (let i = 0; i < 8; i++) particles.push({ x, y, vx: (Math.random() - .5) * 120, vy: (Math.random() - .5) * 120, life: 1, color }); }
    function draw() {
        const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, level?.theme === 1 ? '#a7b8ff' : '#75c8f5'); sky.addColorStop(1, level?.theme === 2 ? '#ffb88d' : '#ffe0a8'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
        ctx.save(); ctx.translate(-cameraX * .18, 0); ctx.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(i * 220 + 80, 80 + (i % 3) * 45, 25, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
        ctx.save(); ctx.translate(-cameraX * .45, 0); ctx.fillStyle = level?.theme === 2 ? '#df9a87' : '#9bd49e'; ctx.beginPath(); ctx.moveTo(0, 470); ctx.quadraticCurveTo(350, 330, 700, 470); ctx.quadraticCurveTo(1100, 320, 1600, 470); ctx.lineTo(1800, H); ctx.lineTo(0, H); ctx.fill(); ctx.restore();
        ctx.save(); ctx.translate(-cameraX, 0); ctx.fillStyle = '#6eae68'; for (const [x, y, width, height] of level.platforms) { ctx.fillRect(x, y, width, height); ctx.fillStyle = '#b9e377'; ctx.fillRect(x, y, width, 5); ctx.fillStyle = '#6eae68'; }
        for (const star of level.stars) if (!star.got) { ctx.fillStyle = '#ffe066'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 12; ctx.lineTo(star.x + Math.cos(a) * r, star.y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
        for (const enemy of level.enemies) if (!enemy.dead) { ctx.fillStyle = '#c45a48'; ctx.beginPath(); ctx.roundRect(enemy.x, enemy.y, enemy.w, enemy.h, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(enemy.x + 6, enemy.y + 7, 5, 5); ctx.fillRect(enemy.x + 18, enemy.y + 7, 5, 5); }
        ctx.fillStyle = '#f3c44d'; ctx.fillRect(level.goal.x, level.goal.y, 8, 132); ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.moveTo(level.goal.x + 8, level.goal.y + 4); ctx.lineTo(level.goal.x + 45, level.goal.y + 18); ctx.lineTo(level.goal.x + 8, level.goal.y + 32); ctx.fill();
        for (const particle of particles) { ctx.globalAlpha = Math.max(0, particle.life); ctx.fillStyle = particle.color; ctx.beginPath(); ctx.arc(particle.x, particle.y, 4, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
        ctx.fillStyle = '#38506b'; ctx.fillRect(player.x, player.y, player.w, player.h); ctx.fillStyle = '#f2b86b'; ctx.fillRect(player.x + 4, player.y + 4, 20, 12); ctx.fillStyle = '#fff'; ctx.fillRect(player.x + 7, player.y + 7, 4, 4); ctx.fillRect(player.x + 17, player.y + 7, 4, 4); ctx.restore();
        scoreEl.textContent = text('scoreLabel', '得分：{score}', 'Score: {score}').replace('{score}', score); livesEl.textContent = `${text('platformerLevel', '关卡', 'Level')} ${levelIndex} · ${text('platformerLives', '生命：{lives}', 'Lives: {lives}').replace('{lives}', lives)}`;
    }
    function loop(ts) { const dt = Math.min(.032, (ts - lastTime) / 1000 || 0); lastTime = ts; update(dt); draw(); requestAnimationFrame(loop); }
    startBtn.addEventListener('click', begin); newBtn.addEventListener('click', newGame); addEventListener('keydown', e => { if (['ArrowLeft','ArrowRight','Space','ArrowUp','KeyW','KeyA','KeyD'].includes(e.code)) { e.preventDefault(); keys.add(e.code); pressed.add(e.code); } if (e.key === 'p' || e.key === 'P') { paused = !paused; setStatus(); } }); addEventListener('keyup', e => { keys.delete(e.code); pressed.delete(e.code); }); canvas.addEventListener('pointerdown', () => { if (!running) begin(); else { pressed.add('Space'); setTimeout(() => pressed.delete('Space'), 80); } });
    newGame(); requestAnimationFrame(loop);
})();