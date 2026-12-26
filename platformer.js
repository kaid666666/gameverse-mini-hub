(function () {
  const canvas = document.getElementById('platformer-canvas');
  const startBtn = document.getElementById('platformer-start');
  const newBtn = document.getElementById('platformer-new');
  const statusEl = document.getElementById('platformer-status');
  const scoreEl = document.getElementById('platformer-score');
  const livesEl = document.getElementById('platformer-lives');
  if (!canvas || !startBtn || !newBtn || !statusEl) return;

  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const keys = new Set();
  const pressed = new Set();
  const GRAVITY = 1450, MOVE = 260, JUMP = -560;
  const player = { x: 80, y: 350, w: 28, h: 38, vx: 0, vy: 0, onGround: false, coyote: 0, spawnX: 80, spawnY: 350 };
  const levels = [
    { width: 2500, goal: { x: 2320, y: 300 }, platforms: [[0,490,2500,50],[140,405,190,18],[430,345,170,18],[720,420,220,18],[1040,330,180,18],[1350,405,220,18],[1660,300,200,18],[1980,390,190,18]], stars: [[220,365],[510,305],[800,380],[1125,290],[1430,365],[1750,260],[2080,350]], enemies: [[560,315,1],[1110,300,-1],[1770,260,1]], checkpoint: { x: 1250, y: 300 } },
    { width: 2900, goal: { x: 2720, y: 250 }, platforms: [[0,490,2900,50],[180,395,180,18],[470,300,150,18],[740,415,190,18],[1040,270,170,18],[1330,360,220,18],[1690,250,170,18],[1970,390,180,18],[2250,300,180,18],[2540,370,170,18]], stars: [[240,355],[530,250],[810,375],[1100,220],[1410,320],[1760,200],[2040,350],[2320,260],[2600,330]], enemies: [[560,270,1],[1450,325,-1],[2060,355,1],[2600,335,-1]], checkpoint: { x: 1580, y: 220 } }
  ];
  let levelIndex = 0, level, score = 0, lives = 3, running = false, paused = false, finished = false, levelClear = false, lastTime = 0, cameraX = 0, particles = [], raf;

  const language = () => localStorage.getItem('language') || 'zh';
  const text = (key, zh, en) => {
    const table = typeof getTranslationsForLang === 'function' ? getTranslationsForLang(language()) : {};
    return table[key] || (language() === 'zh' ? zh : en);
  };
  const setStatus = () => {
    statusEl.textContent = levelClear ? text('platformerLevelClear', '关卡完成，准备下一关…', 'Level clear — next stage…') : finished ? text('gameOver', '游戏结束', 'Game over') : paused ? text('pausedStatus', '已暂停', 'Paused') : running ? text('platformerRunning', '冒险中', 'Adventure running') : text('platformerReady', '准备出发', 'Ready');
  };
  const setHud = () => {
    if (scoreEl) scoreEl.textContent = text('scoreLabel', '得分：{score}', 'Score: {score}').replace('{score}', score);
    if (livesEl) livesEl.textContent = `${text('platformerLevel', '关卡', 'Level')} ${levelIndex + 1} · ${text('platformerLives', '生命：{lives}', 'Lives: {lives}').replace('{lives}', lives)}`;
  };
  function cloneLevel() {
    const raw = levels[levelIndex];
    level = { ...raw, platforms: raw.platforms.map(p => [...p]), stars: raw.stars.map(([x, y]) => ({ x, y, got: false })), enemies: raw.enemies.map(([x, y, dir]) => ({ x, y, dir, w: 30, h: 28, dead: false, origin: x })) };
  }
  function resetPlayer() { player.x = player.spawnX; player.y = player.spawnY; player.vx = 0; player.vy = 0; player.onGround = false; player.coyote = 0; cameraX = Math.max(0, player.x - W * .35); }
  function newGame() { levelIndex = 0; score = 0; lives = 3; finished = false; paused = false; levelClear = false; cloneLevel(); player.spawnX = 80; player.spawnY = 350; resetPlayer(); startBtn.disabled = false; setHud(); setStatus(); draw(); }
  function begin() { if (finished) newGame(); running = true; paused = false; startBtn.disabled = true; setStatus(); }
  function restartAtCheckpoint() { lives -= 1; if (lives <= 0) { finished = true; running = false; startBtn.disabled = false; setStatus(); return; } resetPlayer(); setHud(); setStatus(); }
  function rectsOverlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function jumpPressed() { return pressed.has('Space') || pressed.has('ArrowUp') || pressed.has('KeyW'); }
  function update(dt) {
    if (!running || paused || finished || levelClear) return;
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    player.vx = (right ? MOVE : 0) - (left ? MOVE : 0);
    if (jumpPressed() && (player.onGround || player.coyote > 0)) { player.vy = JUMP; player.onGround = false; player.coyote = 0; }
    player.vy += GRAVITY * dt;
    const previousBottom = player.y + player.h;
    player.x = Math.max(0, Math.min(level.width - player.w, player.x + player.vx * dt));
    player.y += player.vy * dt;
    player.onGround = false;
    for (const [x, y, w, h] of level.platforms) {
      const platform = { x, y, w, h };
      if (player.vy >= 0 && previousBottom <= y + 10 && player.y + player.h >= y && player.x + player.w > x && player.x < x + w) { player.y = y - player.h; player.vy = 0; player.onGround = true; player.coyote = .1; }
    }
    if (!player.onGround) player.coyote = Math.max(0, player.coyote - dt);
    if (player.y > H + 100) { restartAtCheckpoint(); return; }
    for (const star of level.stars) { if (!star.got && Math.hypot(player.x + player.w / 2 - star.x, player.y + player.h / 2 - star.y) < 32) { star.got = true; score += 1; burst(star.x, star.y, '#ffe066'); } }
    for (const enemy of level.enemies) { if (enemy.dead) continue; enemy.x += enemy.dir * 48 * dt; if (Math.abs(enemy.x - enemy.origin) > 85) enemy.dir *= -1; const er = { x: enemy.x, y: enemy.y, w: enemy.w, h: enemy.h }; if (rectsOverlap(player, er)) { if (player.vy > 0 && player.y + player.h - enemy.y < 20) { enemy.dead = true; player.vy = JUMP * .5; score += 2; burst(enemy.x + 15, enemy.y + 12, '#ff9f7f'); } else { restartAtCheckpoint(); return; } } }
    const goal = { x: level.goal.x, y: level.goal.y, w: 30, h: 130 }; if (rectsOverlap(player, goal)) { levelClear = true; running = false; score += 10; burst(level.goal.x, level.goal.y, '#ffdf75'); setHud(); setStatus(); setTimeout(() => { if (levelIndex < levels.length - 1) { levelIndex += 1; levelClear = false; cloneLevel(); player.spawnX = 60; player.spawnY = 350; resetPlayer(); running = true; setHud(); setStatus(); } else { finished = true; levelClear = false; setStatus(); startBtn.disabled = false; } }, 1100); }
    cameraX += ((player.x - W * .38) - cameraX) * Math.min(1, dt * 8); cameraX = Math.max(0, Math.min(level.width - W, cameraX));
    particles = particles.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 2; return p.life > 0; });
  }
  function burst(x, y, color) { for (let i = 0; i < 8; i++) particles.push({ x, y, vx: (Math.random() - .5) * 120, vy: (Math.random() - .5) * 120, life: 1, color }); }
  function draw() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H); gradient.addColorStop(0, '#75c8f5'); gradient.addColorStop(1, '#ffe0a8'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(-cameraX * .18, 0); ctx.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(i * 210 + 80, 80 + (i % 3) * 45, 25, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
    ctx.save(); ctx.translate(-cameraX * .45, 0); ctx.fillStyle = '#9bd49e'; ctx.beginPath(); ctx.moveTo(0, 470); ctx.quadraticCurveTo(350, 330, 700, 470); ctx.quadraticCurveTo(1100, 320, 1600, 470); ctx.lineTo(1800, H); ctx.lineTo(0, H); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(-cameraX, 0); ctx.fillStyle = '#6eae68'; for (const [x, y, w, h] of level.platforms) { ctx.fillRect(x, y, w, h); ctx.fillStyle = '#b9e377'; ctx.fillRect(x, y, w, 5); ctx.fillStyle = '#6eae68'; }
    for (const star of level.stars) if (!star.got) { ctx.fillStyle = '#ffe066'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 12; ctx.lineTo(star.x + Math.cos(a) * r, star.y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
    for (const enemy of level.enemies) if (!enemy.dead) { ctx.fillStyle = '#c45a48'; ctx.beginPath(); ctx.roundRect(enemy.x, enemy.y, enemy.w, enemy.h, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(enemy.x + 6, enemy.y + 7, 5, 5); ctx.fillRect(enemy.x + 18, enemy.y + 7, 5, 5); }
    ctx.fillStyle = '#f3c44d'; ctx.fillRect(level.goal.x, level.goal.y, 8, 130); ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.moveTo(level.goal.x + 8, level.goal.y + 4); ctx.lineTo(level.goal.x + 45, level.goal.y + 18); ctx.lineTo(level.goal.x + 8, level.goal.y + 32); ctx.fill();
    for (const particle of particles) { ctx.globalAlpha = Math.max(0, particle.life); ctx.fillStyle = particle.color; ctx.beginPath(); ctx.arc(particle.x, particle.y, 4, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
    ctx.fillStyle = '#38506b'; ctx.fillRect(player.x, player.y, player.w, player.h); ctx.fillStyle = '#f2b86b'; ctx.fillRect(player.x + 4, player.y + 4, 20, 12); ctx.fillStyle = '#fff'; ctx.fillRect(player.x + 7, player.y + 7, 4, 4); ctx.fillRect(player.x + 17, player.y + 7, 4, 4); ctx.restore();
    scoreEl.textContent = text('scoreLabel', '得分：{score}', 'Score: {score}').replace('{score}', score); livesEl.textContent = `${text('platformerLevel', '关卡', 'Level')} ${levelIndex + 1} · ${text('platformerLives', '生命：{lives}', 'Lives: {lives}').replace('{lives}', lives)}`;
  }
  function loop(ts) { const dt = Math.min(.032, (ts - lastTime) / 1000 || 0); lastTime = ts; update(dt); draw(); raf = requestAnimationFrame(loop); }
  function begin() { if (finished) newGame(); running = true; paused = false; startBtn.disabled = true; setStatus(); }
  function newGame() { levelIndex = 0; score = 0; lives = 3; running = false; paused = false; finished = false; levelClear = false; cloneLevel(); player.spawnX = 60; player.spawnY = 350; resetPlayer(); startBtn.disabled = false; setHud(); setStatus(); draw(); }
  function cloneLevel() { const source = levels[levelIndex]; level = { ...source, platforms: source.platforms.map(p => [...p]), stars: source.stars.map(([x, y]) => ({ x, y, got: false })), enemies: source.enemies.map(([x, y, dir]) => ({ x, y, dir, w: 30, h: 28, dead: false, origin: x })) }; }
  startBtn.addEventListener('click', begin); newBtn.addEventListener('click', newGame); addEventListener('keydown', e => { if (['ArrowLeft','ArrowRight','Space'].includes(e.code)) { e.preventDefault(); keys.add(e.code); pressed.add(e.code); } if (e.key === 'p' || e.key === 'P') { paused = !paused; setStatus(); } }); addEventListener('keyup', e => { keys.delete(e.code); pressed.delete(e.code); }); c.addEventListener('pointerdown', () => { if (!running) begin(); else { pressed.add('Space'); setTimeout(() => pressed.delete('Space'), 80); } });
  newGame(); requestAnimationFrame(loop);
})();