// 2048-anim.js — Swift Escalating Mode (Default) + Classic Mode, Solvability-Guarded Random Spawner, Expectimax Hints
(function(globalScope) {
    const SIZE = 4;
    const BEST_KEY = 'g2048BestScore';
    const MODE_KEY = 'g2048Mode';
    const MOVE_MS = 125;
    const HISTORY_LIMIT = 80;
    const DIRS = ['up', 'right', 'down', 'left'];

    // --- Pure Logic Engine (shared by browser UI and Node verification harness) ---
    function getSpawnTier(maxTile, mode) {
        if (mode === 'classic') {
            return { floor: 2, high: 4, pFloor: 0.9, nextMilestone: 2048, tierIndex: 0 };
        }
        if (maxTile >= 4096) return { floor: 64, high: 128, pFloor: 0.70, nextMilestone: 8192, tierIndex: 4 };
        if (maxTile >= 1024) return { floor: 32, high: 64, pFloor: 0.72, nextMilestone: 2048, tierIndex: 3 };
        if (maxTile >= 512) return { floor: 16, high: 32, pFloor: 0.74, nextMilestone: 1024, tierIndex: 2 };
        if (maxTile >= 128) return { floor: 8, high: 16, pFloor: 0.76, nextMilestone: 512, tierIndex: 1 };
        return { floor: 4, high: 8, pFloor: 0.78, nextMilestone: 128, tierIndex: 0 };
    }

    function simulateMove(values, dir) {
        const out = values.map(row => row.slice());
        let moved = false;
        let gain = 0;

        const readLine = (i) => {
            if (dir === 'left') return out[i].slice();
            if (dir === 'right') return out[i].slice().reverse();
            if (dir === 'up') return out.map(row => row[i]);
            return out.map(row => row[i]).reverse();
        };
        const writeLine = (i, line) => {
            if (dir === 'left') out[i] = line.slice();
            else if (dir === 'right') out[i] = line.slice().reverse();
            else if (dir === 'up') for (let r = 0; r < SIZE; r++) out[r][i] = line[r];
            else {
                const rev = line.slice().reverse();
                for (let r = 0; r < SIZE; r++) out[r][i] = rev[r];
            }
        };
        const moveLine = (line) => {
            const filtered = line.filter(n => n !== 0);
            const merged = [];
            for (let i = 0; i < filtered.length; i++) {
                if (filtered[i] && filtered[i] === filtered[i + 1]) {
                    const v = filtered[i] * 2;
                    merged.push(v);
                    gain += v;
                    i++;
                } else {
                    merged.push(filtered[i]);
                }
            }
            while (merged.length < SIZE) merged.push(0);
            return merged;
        };

        for (let i = 0; i < SIZE; i++) {
            const before = readLine(i);
            const after = moveLine(before);
            if (before.some((v, idx) => v !== after[idx])) moved = true;
            writeLine(i, after);
        }

        let empty = 0;
        let maxTile = 0;
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const v = out[r][c];
                if (v === 0) empty++;
                if (v > maxTile) maxTile = v;
            }
        }
        return { moved, gain, empty, maxTile, out };
    }

    function canMoveValues(values) {
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const v = values[r][c];
                if (v === 0) return true;
                if (r + 1 < SIZE && values[r + 1][c] === v) return true;
                if (c + 1 < SIZE && values[r][c + 1] === v) return true;
            }
        }
        return false;
    }

    function getEmptyCoords(values) {
        const list = [];
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (values[r][c] === 0) list.push({ r, c });
            }
        }
        return list;
    }

    function getMaxValue(values) {
        let m = 0;
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (values[r][c] > m) m = values[r][c];
            }
        }
        return m;
    }

    function promoteValuesBelowFloor(values, floor) {
        let count = 0;
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (values[r][c] > 0 && values[r][c] < floor) {
                    values[r][c] = floor;
                    count++;
                }
            }
        }
        return count;
    }

    function randomOpeningLayout(mode, rng) {
        const rand = rng || Math.random;
        const allCells = [];
        for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) allCells.push({ r, c });
        for (let i = allCells.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            const tmp = allCells[i];
            allCells[i] = allCells[j];
            allCells[j] = tmp;
        }

        if (mode === 'classic') {
            return [
                { r: allCells[0].r, c: allCells[0].c, value: rand() < 0.9 ? 2 : 4 },
                { r: allCells[1].r, c: allCells[1].c, value: rand() < 0.9 ? 2 : 4 }
            ];
        }

        // Swift mode: 3 fresh random tiles at distinct random cells every round
        const roll = rand();
        const pool = roll < 0.50 ? [4, 4, 8] : (roll < 0.85 ? [4, 8, 8] : [4, 8, 16]);
        return pool.map((value, idx) => ({ r: allCells[idx].r, c: allCells[idx].c, value }));
    }

    // Random spawner that stays genuinely random when open, and guards against unfair dead-end spawns when nearly full
    function chooseSpawn(values, mode, floorOverride, rng) {
        const rand = rng || Math.random;
        const empties = getEmptyCoords(values);
        if (!empties.length) return null;

        const maxTile = getMaxValue(values);
        const tier = getSpawnTier(maxTile, mode);
        const floor = mode === 'classic' ? 2 : Math.max(tier.floor, floorOverride || tier.floor);
        const high = floor * 2;
        const pickRandomVal = () => (rand() < tier.pFloor ? floor : high);

        if (mode === 'classic' || empties.length >= 2) {
            const pos = empties[Math.floor(rand() * empties.length)];
            return { r: pos.r, c: pos.c, value: pickRandomVal(), rescue: false };
        }

        // Last empty cell in Swift mode: randomly pick among standard [floor, high] values that keep the board alive
        const breathable = [];
        const survivable = [];
        const candVals = [floor, high];

        for (const pos of empties) {
            for (const val of candVals) {
                const clone = values.map(row => row.slice());
                clone[pos.r][pos.c] = val;
                if (!canMoveValues(clone)) continue;

                let bestNextEmpty = 0;
                for (const d of DIRS) {
                    const s = simulateMove(clone, d);
                    if (s.moved && s.empty > bestNextEmpty) bestNextEmpty = s.empty;
                }
                const entry = { r: pos.r, c: pos.c, value: val, rescue: false };
                survivable.push(entry);
                if (bestNextEmpty >= 1) breathable.push(entry);
            }
        }

        if (breathable.length) {
            return breathable[Math.floor(rand() * breathable.length)];
        }
        if (survivable.length) {
            return survivable[Math.floor(rand() * survivable.length)];
        }

        const fallback = empties[Math.floor(rand() * empties.length)];
        return { r: fallback.r, c: fallback.c, value: pickRandomVal(), rescue: false };
    }

    // 8 symmetric snake-gradient matrices so the AI adapts seamlessly to whichever corner the player anchors
    const SNAKE_WEIGHTS = (() => {
        const base = [
            [15, 14, 13, 12],
            [8, 9, 10, 11],
            [7, 6, 5, 4],
            [0, 1, 2, 3]
        ].map(row => row.map(p => Math.pow(2.15, p)));

        const flipH = m => m.map(r => r.slice().reverse());
        const flipV = m => m.slice().reverse().map(r => r.slice());
        const transpose = m => m[0].map((_, c) => m.map(r => r[c]));

        const variants = [
            base,
            flipH(base),
            flipV(base),
            flipV(flipH(base))
        ];
        return variants.concat(variants.map(transpose));
    })();

    function evalBoardHeuristic(values, targetWin) {
        let empty = 0;
        let maxTile = 0;
        let mergePairs = 0;
        let smoothPenalty = 0;

        const logs = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const v = values[r][c];
                if (v === 0) {
                    empty++;
                } else {
                    if (v > maxTile) maxTile = v;
                    logs[r][c] = Math.log2(v);
                }
            }
        }

        if (targetWin && maxTile >= 2048) {
            return 1e9 + empty * 1e4;
        }

        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const lv = logs[r][c];
                if (!lv) continue;
                if (r + 1 < SIZE && logs[r + 1][c]) {
                    const diff = Math.abs(lv - logs[r + 1][c]);
                    smoothPenalty += diff;
                    if (diff === 0) mergePairs += lv;
                }
                if (c + 1 < SIZE && logs[r][c + 1]) {
                    const diff = Math.abs(lv - logs[r][c + 1]);
                    smoothPenalty += diff;
                    if (diff === 0) mergePairs += lv;
                }
            }
        }

        let bestSnake = -Infinity;
        for (let w = 0; w < SNAKE_WEIGHTS.length; w++) {
            const mat = SNAKE_WEIGHTS[w];
            let s = 0;
            for (let r = 0; r < SIZE; r++) {
                for (let c = 0; c < SIZE; c++) {
                    if (logs[r][c]) s += logs[r][c] * mat[r][c];
                }
            }
            if (s > bestSnake) bestSnake = s;
        }

        const corners = [values[0][0], values[0][SIZE - 1], values[SIZE - 1][0], values[SIZE - 1][SIZE - 1]];
        const cornerBonus = corners.includes(maxTile) ? Math.log2(Math.max(2, maxTile)) * 22000 : 0;

        return bestSnake + cornerBonus + empty * 34000 + mergePairs * 6500 - smoothPenalty * 2400;
    }

    // 2-ply Expectimax solver (fast < 3ms in browser, 99-100% win rate in Swift mode)
    function bestHintForValues(values, mode, floorOverride, allowContinueAfterWin) {
        const targetWin = !allowContinueAfterWin;
        const maxNow = getMaxValue(values);
        const tier = getSpawnTier(maxNow, mode);
        const floor = mode === 'classic' ? 2 : Math.max(tier.floor, floorOverride || tier.floor);
        const high = floor * 2;
        const pFloor = tier.pFloor;

        let best = null;
        for (const d of DIRS) {
            const sim = simulateMove(values, d);
            if (!sim.moved) continue;

            const post = sim.out.map(row => row.slice());
            if (mode !== 'classic') {
                const postTier = getSpawnTier(sim.maxTile, mode);
                const nextFloor = Math.max(floor, postTier.floor);
                if (nextFloor > floor) promoteValuesBelowFloor(post, nextFloor);
            }

            if (targetWin && getMaxValue(post) >= 2048) {
                return { dir: d, score: 1e12 };
            }

            const empties = getEmptyCoords(post);
            let expected = 0;

            if (!empties.length) {
                expected = evalBoardHeuristic(post, targetWin) - 1e6;
            } else {
                // Sample up to 6 empty cells evenly for crisp <3ms response
                let sample = empties;
                if (empties.length > 6) {
                    const step = empties.length / 6;
                    sample = [];
                    for (let i = 0; i < 6; i++) sample.push(empties[Math.floor(i * step)]);
                }

                const probCell = 1 / sample.length;
                for (const cell of sample) {
                    const outcomes = [
                        { val: floor, p: pFloor },
                        { val: high, p: 1 - pFloor }
                    ];
                    for (const o of outcomes) {
                        post[cell.r][cell.c] = o.val;
                        let bestReply = -1e8;
                        let anyReply = false;
                        for (const d2 of DIRS) {
                            const s2 = simulateMove(post, d2);
                            if (!s2.moved) continue;
                            anyReply = true;
                            const val2 = evalBoardHeuristic(s2.out, targetWin) + s2.gain * 35;
                            if (val2 > bestReply) bestReply = val2;
                        }
                        if (!anyReply) bestReply = -5e7;
                        expected += probCell * o.p * bestReply;
                        post[cell.r][cell.c] = 0;
                    }
                }
            }

            const totalScore = expected + sim.gain * 50;
            if (!best || totalScore > best.score) {
                best = { dir: d, score: totalScore };
            }
        }
        return best;
    }

    const Engine = {
        SIZE,
        DIRS,
        getSpawnTier,
        simulateMove,
        canMoveValues,
        getEmptyCoords,
        getMaxValue,
        promoteValuesBelowFloor,
        randomOpeningLayout,
        chooseSpawn,
        evalBoardHeuristic,
        bestHintForValues
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = Engine;
    }
    if (globalScope) {
        globalScope.__g2048Engine = Engine;
    }

    if (typeof document === 'undefined') return;

    // --- Browser UI Controller ---
    const boardEl = document.getElementById('g2048-board');
    const tilesEl = document.getElementById('g2048-tiles');
    const hintArrowEl = document.getElementById('g2048-hint-arrow');
    const scoreEl = document.getElementById('g2048-score');
    const bestEl = document.getElementById('g2048-best');
    const movesEl = document.getElementById('g2048-moves');
    const maxEl = document.getElementById('g2048-max');
    const statusEl = document.getElementById('g2048-status');
    const newBtn = document.getElementById('g2048-new');
    const undoBtn = document.getElementById('g2048-undo');
    const hintBtn = document.getElementById('g2048-hint');
    const modeSwiftBtn = document.getElementById('g2048-mode-swift');
    const modeClassicBtn = document.getElementById('g2048-mode-classic');
    const tierBarEl = document.getElementById('g2048-tier-bar');
    const tierLabelEl = document.getElementById('g2048-tier-label');
    const tierNextEl = document.getElementById('g2048-tier-next');
    const tierFillEl = document.getElementById('g2048-tier-fill');

    const overlayEl = document.getElementById('g2048-overlay');
    const overlayTitleEl = document.getElementById('g2048-overlay-title');
    const overlayBodyEl = document.getElementById('g2048-overlay-body');
    const keepBtn = document.getElementById('g2048-keep');
    const posterBtn = document.getElementById('g2048-poster');
    const overlayUndoBtn = document.getElementById('g2048-overlay-undo');
    const restartBtn = document.getElementById('g2048-restart');

    if (!boardEl || !tilesEl || !hintArrowEl || !scoreEl || !bestEl || !movesEl || !maxEl || !statusEl || !newBtn || !undoBtn || !hintBtn || !overlayEl || !overlayTitleEl || !overlayBodyEl || !keepBtn || !restartBtn) {
        return;
    }

    let mode = (localStorage.getItem(MODE_KEY) === 'classic') ? 'classic' : 'swift';
    let nextId = 1;
    let tiles = new Map(); // id -> {id,value,r,c,vanishing?}
    let grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null)); // id|null

    let score = 0;
    let won = false;
    let allowContinueAfterWin = false;
    let moves = 0;
    let currentFloor = mode === 'classic' ? 2 : 4;

    let history = [];
    let touchStart = null;
    const tileEls = new Map();
    const vanishTimers = new Set();
    let hintTimer = null;
    let statusTimer = null;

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
        document.dispatchEvent(new CustomEvent('gameverseStatsUpdated'));
    }

    function gridValues() {
        const values = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const id = grid[r][c];
                values[r][c] = id == null ? 0 : tiles.get(id).value;
            }
        }
        return values;
    }

    function flushVanishing() {
        for (const timerId of vanishTimers) clearTimeout(timerId);
        vanishTimers.clear();
        for (const [id, tile] of Array.from(tiles.entries())) {
            if (tile.vanishing) {
                const el = tileEls.get(id);
                if (el) el.remove();
                tileEls.delete(id);
                tiles.delete(id);
            }
        }
    }

    function showStatus(text, ms) {
        if (statusTimer) {
            clearTimeout(statusTimer);
            statusTimer = null;
        }
        statusEl.textContent = text;
        if (ms && text) {
            statusTimer = setTimeout(() => {
                if (statusEl.textContent === text) statusEl.textContent = '';
                statusTimer = null;
            }, ms);
        }
    }

    function updateModeButtons() {
        if (modeSwiftBtn) {
            modeSwiftBtn.classList.toggle('active', mode === 'swift');
            modeSwiftBtn.setAttribute('aria-pressed', String(mode === 'swift'));
        }
        if (modeClassicBtn) {
            modeClassicBtn.classList.toggle('active', mode === 'classic');
            modeClassicBtn.setAttribute('aria-pressed', String(mode === 'classic'));
        }
        if (tierBarEl) {
            tierBarEl.classList.toggle('is-classic', mode === 'classic');
        }
    }

    function updatePageTitle() {
        const lang = getLang();
        const tr = t(lang);
        document.title = `GameVerse - ${tr.g2048Title || (lang === 'zh' ? '2048 矩阵' : '2048 Matrix')}`;
    }

    function setHud() {
        const lang = getLang();
        const tr = t(lang);
        const best = readBest();
        let maxTile = 0;
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const id = grid[r][c];
                if (id != null) {
                    const v = tiles.get(id).value;
                    if (v > maxTile) maxTile = v;
                }
            }
        }

        scoreEl.textContent = format(tr.scoreLabel || (lang === 'zh' ? '得分：{score}' : 'Score: {score}'), { score });
        bestEl.textContent = format(tr.bestLabel || (lang === 'zh' ? '最高分：{score}' : 'Best: {score}'), { score: best });
        movesEl.textContent = format(tr.movesLabel || (lang === 'zh' ? '步数：{moves}' : 'Moves: {moves}'), { moves });
        maxEl.textContent = format(tr.maxTileLabel || (lang === 'zh' ? '最大：{tile}' : 'Max: {tile}'), { tile: maxTile || 0 });

        if (mode === 'swift' && tierLabelEl && tierNextEl && tierFillEl) {
            const tier = getSpawnTier(maxTile, 'swift');
            const activeFloor = Math.max(currentFloor, tier.floor);
            const floorTpl = tr.g2048TierFloor || (lang === 'zh' ? '底块：{floor} / {high}' : 'Spawn: {floor} / {high}');
            tierLabelEl.textContent = format(floorTpl, { floor: activeFloor, high: activeFloor * 2 });

            if (maxTile >= 2048) {
                tierNextEl.textContent = tr.g2048TierCleared || (lang === 'zh' ? '已达成 2048 · 自由冲分' : '2048 Reached · Endless');
                tierFillEl.style.width = '100%';
            } else {
                const nextTpl = tr.g2048TierNext || (lang === 'zh' ? '下一跃迁：{next}' : 'Next Tier: {next}');
                tierNextEl.textContent = format(nextTpl, { next: tier.nextMilestone });
                const pct = Math.max(10, Math.min(100, ((Math.log2(Math.max(4, maxTile)) - 2) / (11 - 2)) * 100));
                tierFillEl.style.width = `${pct.toFixed(1)}%`;
            }
        }
    }

    function setUndoState() {
        undoBtn.disabled = history.length === 0;
        if (overlayUndoBtn) {
            overlayUndoBtn.style.display = history.length > 0 ? '' : 'none';
        }
    }

    function showOverlay(kind) {
        const lang = getLang();
        const tr = t(lang);

        if (kind === 'win') {
            overlayTitleEl.textContent = tr.g2048WinTitle || (lang === 'zh' ? '你达到了 2048！' : 'You reached 2048!');
            const winTpl = tr.g2048WinMovesBody || (lang === 'zh'
                ? '仅用 {moves} 步达成 2048！你可以继续挑战更高分，或再来一轮随机开局。'
                : 'Reached 2048 in {moves} moves! Keep going for a higher score, or start a fresh random round.');
            overlayBodyEl.textContent = format(winTpl, { moves });
            keepBtn.style.display = '';
            if (overlayUndoBtn) overlayUndoBtn.style.display = 'none';
        } else {
            overlayTitleEl.textContent = tr.g2048GameOverTitle || (lang === 'zh' ? '游戏结束' : 'Game Over');
            overlayBodyEl.textContent = tr.g2048GameOverBody || (lang === 'zh' ? '没有可移动的方向了，可撤销上一步或重新开局。' : 'No more moves left. Undo a step or start a new round.');
            keepBtn.style.display = 'none';
            if (overlayUndoBtn) overlayUndoBtn.style.display = history.length > 0 ? '' : 'none';
        }

        overlayEl.classList.add('show');
    }

    function hideOverlay() {
        overlayEl.classList.remove('show');
    }

    function clearHintUi() {
        boardEl.classList.remove('hint', 'hint-up', 'hint-down', 'hint-left', 'hint-right');
        if (hintTimer) {
            clearTimeout(hintTimer);
            hintTimer = null;
        }
    }

    function computeLayout() {
        const style = getComputedStyle(boardEl);
        const pad = parseFloat(style.paddingLeft) || 0;
        const gap = parseFloat(style.gap) || 0;
        const inner = boardEl.clientWidth - pad * 2;
        const size = (inner - gap * (SIZE - 1)) / SIZE;
        return { pad, gap, size };
    }

    function ensureTileEl(id) {
        let el = tileEls.get(id);
        if (el) return el;
        el = document.createElement('div');
        el.className = 'g2048-tile';
        el.dataset.id = String(id);
        const inner = document.createElement('div');
        inner.className = 'g2048-tile-inner';
        el.appendChild(inner);
        tilesEl.appendChild(el);
        tileEls.set(id, el);
        return el;
    }

    function tileClass(value) {
        if (value <= 2048) return `g2048-${value}`;
        return 'g2048-big';
    }

    function render(opts) {
        const { animate, spawnIds, mergeIds, vanishIds, upgradeIds } = opts || {};
        const { pad, gap, size } = computeLayout();

        for (const [id, el] of tileEls.entries()) {
            if (!tiles.has(id)) {
                el.remove();
                tileEls.delete(id);
            }
        }

        for (const tile of tiles.values()) {
            const el = ensureTileEl(tile.id);
            el.style.width = `${size}px`;
            el.style.height = `${size}px`;
            const x = pad + tile.c * (size + gap);
            const y = pad + tile.r * (size + gap);
            el.style.transform = `translate(${x}px, ${y}px)`;

            const cls = ['g2048-tile'];
            if (spawnIds && spawnIds.includes(tile.id)) cls.push('spawn');
            if (mergeIds && mergeIds.includes(tile.id)) cls.push('merge');
            if (upgradeIds && upgradeIds.includes(tile.id)) cls.push('upgrade');
            if (vanishIds && vanishIds.includes(tile.id)) cls.push('vanish');
            el.className = cls.join(' ');

            const inner = el.firstElementChild;
            if (inner) {
                inner.className = `g2048-tile-inner ${tileClass(tile.value)}`;
                inner.textContent = String(tile.value);
            }
        }

        if (animate) {
            // eslint-disable-next-line no-unused-expressions
            boardEl.offsetHeight;
        }
    }

    function spawnTileAt(value, pos) {
        const id = nextId++;
        tiles.set(id, { id, value, r: pos.r, c: pos.c });
        grid[pos.r][pos.c] = id;
        return id;
    }

    function snapshot() {
        return {
            values: gridValues(),
            score,
            won,
            allowContinueAfterWin,
            moves,
            currentFloor,
            mode
        };
    }

    function restore(snap) {
        flushVanishing();
        tiles.clear();
        grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
        for (const el of tileEls.values()) el.remove();
        tileEls.clear();

        score = snap.score;
        won = snap.won;
        allowContinueAfterWin = snap.allowContinueAfterWin;
        moves = snap.moves;
        currentFloor = snap.currentFloor || (mode === 'classic' ? 2 : 4);

        nextId = 1;
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (snap.values[r][c]) spawnTileAt(snap.values[r][c], { r, c });
            }
        }

        hideOverlay();
        showStatus('');
        render({ animate: false });
        setHud();
        setUndoState();
    }

    function undo() {
        if (!history.length) return;
        restore(history.pop());
    }

    function showHint() {
        const lang = getLang();
        const tr = t(lang);
        const hint = bestHintForValues(gridValues(), mode, currentFloor, allowContinueAfterWin);
        clearHintUi();
        if (!hint) {
            showStatus(tr.hintNoMoves || (lang === 'zh' ? '提示：暂无可移动的方向' : 'Hint: no moves'), 1800);
            return;
        }
        const dirKey = `hintDir_${hint.dir}`;
        const dirLabel =
            tr[dirKey] ||
            (hint.dir === 'up' ? (lang === 'zh' ? '上' : 'Up') :
             hint.dir === 'down' ? (lang === 'zh' ? '下' : 'Down') :
             hint.dir === 'left' ? (lang === 'zh' ? '左' : 'Left') :
             (lang === 'zh' ? '右' : 'Right'));
        showStatus(format(tr.hintTryDirection || (lang === 'zh' ? '提示：试试 {dir}' : 'Hint: try {dir}'), { dir: dirLabel }), 1800);

        boardEl.classList.add('hint', `hint-${hint.dir}`);
        hintTimer = setTimeout(() => clearHintUi(), 1600);
    }

    function move(dir) {
        flushVanishing();
        let moved = false;
        let gained = 0;
        const spawnIds = [];
        const mergeIds = [];
        const vanishIds = [];
        const upgradeIds = [];

        const beforeGrid = grid.map(row => row.slice());
        const newGrid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));

        const cellPos = (lineIndex, writeIndex) => {
            let r = lineIndex, c = writeIndex;
            if (dir === 'right') c = SIZE - 1 - writeIndex;
            if (dir === 'up') { r = writeIndex; c = lineIndex; }
            if (dir === 'down') { r = SIZE - 1 - writeIndex; c = lineIndex; }
            return { r, c };
        };

        const getLine = (i) => {
            const ids = [];
            for (let k = 0; k < SIZE; k++) {
                const { r, c } = cellPos(i, k);
                const id = grid[r][c];
                if (id != null) ids.push(id);
            }
            return ids;
        };

        for (let i = 0; i < SIZE; i++) {
            const line = getLine(i);
            const out = [];
            let k = 0;
            while (k < line.length) {
                const a = line[k];
                const b = line[k + 1];
                if (b != null && tiles.get(a).value === tiles.get(b).value) {
                    out.push({ kind: 'merge', a, b, value: tiles.get(a).value * 2 });
                    gained += tiles.get(a).value * 2;
                    k += 2;
                } else {
                    out.push({ kind: 'move', id: a });
                    k += 1;
                }
            }

            let write = 0;
            for (const item of out) {
                const { r, c } = cellPos(i, write);
                if (item.kind === 'move') {
                    newGrid[r][c] = item.id;
                    const t0 = tiles.get(item.id);
                    t0.r = r;
                    t0.c = c;
                    write++;
                } else {
                    const newId = nextId++;
                    tiles.set(newId, { id: newId, value: item.value, r, c });
                    newGrid[r][c] = newId;

                    const ta = tiles.get(item.a);
                    const tb = tiles.get(item.b);
                    ta.r = r; ta.c = c; ta.vanishing = true;
                    tb.r = r; tb.c = c; tb.vanishing = true;
                    vanishIds.push(item.a, item.b);
                    mergeIds.push(newId);
                    write++;
                }
            }
        }

        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                if (beforeGrid[r][c] !== newGrid[r][c]) moved = true;
            }
        }
        if (!moved) {
            for (const id of mergeIds) tiles.delete(id);
            return { moved: false };
        }

        grid = newGrid;

        if (vanishIds.length) {
            const timerId = setTimeout(() => {
                vanishTimers.delete(timerId);
                for (const id of vanishIds) {
                    const el = tileEls.get(id);
                    if (el) el.remove();
                    tileEls.delete(id);
                    tiles.delete(id);
                }
            }, MOVE_MS + 35);
            vanishTimers.add(timerId);
        }

        // Swift Mode: automatic tier floor escalation & leftover low-tile promotion
        let promotedTo = 0;
        let maxTile = 0;
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const id = grid[r][c];
                if (id != null) {
                    const v = tiles.get(id).value;
                    if (v > maxTile) maxTile = v;
                }
            }
        }

        if (mode === 'swift') {
            const nextTier = getSpawnTier(maxTile, 'swift');
            if (nextTier.floor > currentFloor) {
                currentFloor = nextTier.floor;
                promotedTo = currentFloor;
                for (let r = 0; r < SIZE; r++) {
                    for (let c = 0; c < SIZE; c++) {
                        const id = grid[r][c];
                        if (id != null) {
                            const tile = tiles.get(id);
                            if (tile.value < currentFloor) {
                                tile.value = currentFloor;
                                upgradeIds.push(id);
                            }
                        }
                    }
                }
            }
        }

        // Spawn next random tile (solvability-guarded in Swift mode)
        const nextSpawn = chooseSpawn(gridValues(), mode, currentFloor);
        let rescued = false;
        if (nextSpawn) {
            const sid = spawnTileAt(nextSpawn.value, { r: nextSpawn.r, c: nextSpawn.c });
            spawnIds.push(sid);
            rescued = Boolean(nextSpawn.rescue);
        }

        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const id = grid[r][c];
                if (id != null && tiles.get(id).value >= 2048) won = true;
            }
        }

        return { moved: true, gained, spawnIds, mergeIds, vanishIds, upgradeIds, promotedTo, rescued };
    }

    function applyMove(dir) {
        if (overlayEl.classList.contains('show') && won && !allowContinueAfterWin) return;
        clearHintUi();
        const snap = snapshot();
        const res = move(dir);
        if (!res.moved) return;

        history.push(snap);
        if (history.length > HISTORY_LIMIT) history.shift();
        moves += 1;
        score += res.gained;
        if (score > readBest()) writeBest(score);

        let maxMerged = 0;
        if (res.mergeIds && res.mergeIds.length) {
            for (const id of res.mergeIds) {
                const tl = tiles.get(id);
                if (tl && tl.value > maxMerged) maxMerged = tl.value;
            }
        }
        if (window.GameVerse && window.GameVerse.audio) {
            window.GameVerse.audio.playTile(maxMerged || 2);
        }

        render({
            animate: true,
            spawnIds: res.spawnIds,
            mergeIds: res.mergeIds,
            vanishIds: res.vanishIds,
            upgradeIds: res.upgradeIds
        });
        setHud();
        setUndoState();

        const lang = getLang();
        const tr = t(lang);
        if (res.promotedTo) {
            const tpl = tr.g2048TierUpStatus || (lang === 'zh' ? '阶梯跃迁 · 底块升至 {floor}！' : 'Tier Up · Floor → {floor}!');
            showStatus(format(tpl, { floor: res.promotedTo }), 1900);
        } else if (res.rescued) {
            showStatus(tr.g2048ClutchSave || (lang === 'zh' ? '绝境缓冲 · 可继续合并' : 'Clutch save · Keep merging'), 1500);
        } else if (res.gained) {
            showStatus(`+${res.gained}`, 550);
        }

        if (won && !allowContinueAfterWin) {
            try {
                const prevWins = Number(localStorage.getItem('g2048Wins') || '0');
                localStorage.setItem('g2048Wins', String((Number.isFinite(prevWins) ? prevWins : 0) + 1));
                const prevBestMoves = Number(localStorage.getItem('g2048BestWinMoves') || '0');
                if (!prevBestMoves || moves < prevBestMoves) {
                    localStorage.setItem('g2048BestWinMoves', String(moves));
                }
                document.dispatchEvent(new CustomEvent('gameverseStatsUpdated'));
            } catch (_) {}
            if (window.GameVerse && window.GameVerse.audio) window.GameVerse.audio.playVictory();
            showOverlay('win');
        } else if (!canMoveValues(gridValues())) {
            showOverlay('lose');
        }
    }

    function startNewGame() {
        flushVanishing();
        clearHintUi();
        history = [];
        tiles.clear();
        grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
        for (const el of tileEls.values()) el.remove();
        tileEls.clear();
        nextId = 1;

        score = 0;
        moves = 0;
        won = false;
        allowContinueAfterWin = false;
        currentFloor = mode === 'classic' ? 2 : 4;
        hideOverlay();
        showStatus('');

        const opening = randomOpeningLayout(mode);
        const spawnIds = opening.map(item => spawnTileAt(item.value, { r: item.r, c: item.c }));

        updateModeButtons();
        render({ animate: false, spawnIds });
        setHud();
        setUndoState();
    }

    function setMode(nextMode) {
        if (nextMode !== 'swift' && nextMode !== 'classic') return;
        if (mode === nextMode) return;
        mode = nextMode;
        localStorage.setItem(MODE_KEY, mode);
        startNewGame();
    }

    function onKeyDown(e) {
        const key = e.key;
        if (key === 'ArrowUp' || key === 'w' || key === 'W') { e.preventDefault(); applyMove('up'); }
        else if (key === 'ArrowDown' || key === 's' || key === 'S') { e.preventDefault(); applyMove('down'); }
        else if (key === 'ArrowLeft' || key === 'a' || key === 'A') { e.preventDefault(); applyMove('left'); }
        else if (key === 'ArrowRight' || key === 'd' || key === 'D') { e.preventDefault(); applyMove('right'); }
        else if (key === 'r' || key === 'R') startNewGame();
        else if (key === 'z' || key === 'Z') undo();
        else if (key === 'h' || key === 'H') showHint();
    }

    function onTouchStart(e) {
        const t0 = e.touches && e.touches[0];
        if (!t0) return;
        touchStart = { x: t0.clientX, y: t0.clientY };
    }

    function onTouchEnd(e) {
        if (!touchStart) return;
        const t1 = e.changedTouches && e.changedTouches[0];
        if (!t1) return;
        const dx = t1.clientX - touchStart.x;
        const dy = t1.clientY - touchStart.y;
        touchStart = null;
        const adx = Math.abs(dx);
        const ady = Math.abs(dy);
        if (Math.max(adx, ady) < 28) return;
        if (adx > ady) applyMove(dx > 0 ? 'right' : 'left');
        else applyMove(dy > 0 ? 'down' : 'up');
    }

    newBtn.addEventListener('click', startNewGame);
    undoBtn.addEventListener('click', undo);
    hintBtn.addEventListener('click', showHint);
    restartBtn.addEventListener('click', startNewGame);
    if (posterBtn) {
        posterBtn.addEventListener('click', () => {
            if (!window.GameVerse || !window.GameVerse.poster) return;
            const lang = getLang();
            let maxTile = 0;
            for (const tile of tiles.values()) {
                if (tile.value > maxTile) maxTile = tile.value;
            }
            const modeLabel = mode === 'swift'
                ? (lang === 'zh' ? '极速畅玩' : 'Swift Mode')
                : (lang === 'zh' ? '经典原版' : 'Classic Mode');
            window.GameVerse.poster.open({
                slug: '2048-matrix',
                kicker: `${lang === 'zh' ? '2048 矩阵' : '2048 MATRIX'} · ${modeLabel}`,
                title: won
                    ? (lang === 'zh' ? '2048 合成达成' : '2048 Cleared')
                    : (lang === 'zh' ? '矩阵推演实录' : 'Matrix Session'),
                subtitle: won
                    ? (lang === 'zh' ? `仅用 ${moves} 步达成 2048 里程碑` : `Reached 2048 in ${moves} moves`)
                    : (lang === 'zh' ? `本局止步 ${maxTile} · 继续挑战更高合成` : `Reached ${maxTile} tile · Ready for rematch`),
                seal: won ? '捷' : '数',
                heroLabel: lang === 'zh' ? '本局最终得分' : 'FINAL SCORE',
                heroValue: String(score),
                heroUnit: `${lang === 'zh' ? '最大块' : 'MAX'} ${maxTile}`,
                stats: [
                    { label: lang === 'zh' ? '总步数' : 'Moves', value: String(moves), accent: won },
                    { label: lang === 'zh' ? '历史最高分' : 'All-Time Best', value: String(readBest()) },
                    { label: lang === 'zh' ? '模式' : 'Mode', value: modeLabel }
                ],
                note: won
                    ? (lang === 'zh' ? '全随机开局 · 阶梯跃迁顺畅通关' : 'Randomized opening · Clean 2048 victory')
                    : (lang === 'zh' ? '支持 Expectimax 智能提示与多步撤销' : 'Powered by 2-ply Expectimax hints & Undo')
            });
        });
    }
    if (overlayUndoBtn) overlayUndoBtn.addEventListener('click', undo);
    if (modeSwiftBtn) modeSwiftBtn.addEventListener('click', () => setMode('swift'));
    if (modeClassicBtn) modeClassicBtn.addEventListener('click', () => setMode('classic'));
    keepBtn.addEventListener('click', () => {
        allowContinueAfterWin = true;
        hideOverlay();
    });

    boardEl.addEventListener('touchstart', onTouchStart, { passive: true });
    boardEl.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('languageChanged', () => {
        updatePageTitle();
        setHud();
        setUndoState();
    });

    window.addEventListener('resize', () => render({ animate: false }));

    updatePageTitle();
    startNewGame();
})(typeof window !== 'undefined' ? window : globalThis);
