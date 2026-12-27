// gomoku.js — 15x15 Gomoku with Two-Player & Tactical 2-Ply Threat AI
(function () {
    'use strict';

    const boardEl = document.getElementById('gomoku-board');
    const statusEl = document.getElementById('gomoku-status');
    const modeEl = document.getElementById('gomoku-mode');
    const startBtn = document.getElementById('gomoku-start');
    const undoBtn = document.getElementById('gomoku-undo');
    const newBtn = document.getElementById('gomoku-new');
    const posterBtn = document.getElementById('gomoku-poster');
    const movesEl = document.getElementById('gomoku-moves');

    if (!boardEl || !statusEl || !modeEl || !startBtn || !newBtn) return;

    const N = 15;
    const EMPTY = 0;
    const BLACK = 1;
    const WHITE = 2;
    const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
    const STAR_POINTS = new Set(['3,3', '3,11', '7,7', '11,3', '11,11']);

    let board = [];
    let history = [];
    let turn = BLACK;
    let finished = false;
    let started = false;
    let aiThinking = false;
    let winCells = new Set();
    let winner = null;
    let isDraw = false;
    let aiTimer = null;

    function getLang() {
        const stored = localStorage.getItem('language');
        const nav = (navigator.language || navigator.userLanguage || 'en').split('-')[0];
        const lang = stored || nav;
        return lang === 'zh' || lang === 'en' ? lang : 'en';
    }

    function trTable() {
        return typeof getTranslationsForLang === 'function' ? getTranslationsForLang(getLang()) : {};
    }

    function text(key, zh, en) {
        return trTable()[key] || (getLang() === 'zh' ? zh : en);
    }

    function format(str, vars) {
        return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{${k}}`));
    }

    function inBounds(r, c) {
        return r >= 0 && r < N && c >= 0 && c < N;
    }

    function getWinningLine(r, c, who) {
        for (const [dr, dc] of DIRS) {
            const line = [[r, c]];
            for (let i = 1; i < 5; i++) {
                const rr = r + dr * i;
                const cc = c + dc * i;
                if (!inBounds(rr, cc) || board[rr][cc] !== who) break;
                line.push([rr, cc]);
            }
            for (let i = 1; i < 5; i++) {
                const rr = r - dr * i;
                const cc = c - dc * i;
                if (!inBounds(rr, cc) || board[rr][cc] !== who) break;
                line.push([rr, cc]);
            }
            if (line.length >= 5) return line;
        }
        return null;
    }

    function emptyCells() {
        const out = [];
        for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
                if (board[r][c] === EMPTY) out.push([r, c]);
            }
        }
        return out;
    }

    /**
     * Tactical pattern evaluator recognizing five, open-four, half-four,
     * open-three, double-three, and four-three forks.
     */
    function evaluatePoint(r, c, who) {
        let total = 0;
        let openThrees = 0;
        let halfFours = 0;

        for (const [dr, dc] of DIRS) {
            let count = 1;
            let openEnds = 0;
            let gapped = false;

            for (const sign of [-1, 1]) {
                let i = 1;
                while (i < 5) {
                    const rr = r + dr * i * sign;
                    const cc = c + dc * i * sign;
                    if (!inBounds(rr, cc)) break;
                    if (board[rr][cc] === who) {
                        count++;
                        i++;
                        continue;
                    }
                    if (board[rr][cc] === EMPTY) {
                        openEnds++;
                        // Peek one cell past a single gap for jump-three / jump-four patterns
                        const nr = r + dr * (i + 1) * sign;
                        const nc = c + dc * (i + 1) * sign;
                        if (!gapped && i <= 3 && inBounds(nr, nc) && board[nr][nc] === who) {
                            gapped = true;
                            count += 0.75;
                        }
                    }
                    break;
                }
            }

            if (count >= 5) {
                total += 1000000;
            } else if (count >= 4 && openEnds === 2) {
                total += 120000;
            } else if (count >= 4 && openEnds === 1) {
                halfFours++;
                total += 14000;
            } else if (count >= 3 && openEnds === 2) {
                openThrees++;
                total += 5200;
            } else if (count >= 3 && openEnds === 1) {
                total += 520;
            } else if (count >= 2 && openEnds === 2) {
                total += 220;
            } else if (count >= 2 && openEnds === 1) {
                total += 35;
            } else {
                total += count * 8;
            }
        }

        // Major tactical fork bonuses
        if (halfFours >= 2) total += 95000;
        if (halfFours >= 1 && openThrees >= 1) total += 85000;
        if (openThrees >= 2) total += 48000;

        return total;
    }

    function getCandidates() {
        const list = [];
        let hasAny = false;
        for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
                if (board[r][c] !== EMPTY) {
                    hasAny = true;
                    continue;
                }
                let near = false;
                for (let dr = -2; dr <= 2 && !near; dr++) {
                    for (let dc = -2; dc <= 2; dc++) {
                        if ((dr || dc) && inBounds(r + dr, c + dc) && board[r + dr][c + dc] !== EMPTY) {
                            near = true;
                            break;
                        }
                    }
                }
                if (near) list.push([r, c]);
            }
        }
        return hasAny ? list : [[7, 7]];
    }

    function scoreMove(r, c, aiWho) {
        const opp = aiWho === WHITE ? BLACK : WHITE;
        board[r][c] = aiWho;
        const instantWin = Boolean(getWinningLine(r, c, aiWho));
        const attack = evaluatePoint(r, c, aiWho);
        board[r][c] = opp;
        const mustBlock = Boolean(getWinningLine(r, c, opp));
        const defense = evaluatePoint(r, c, opp);
        board[r][c] = EMPTY;
        const center = 14 - Math.abs(7 - r) - Math.abs(7 - c);
        return (instantWin ? 1e9 : 0) + (mustBlock ? 5e8 : 0) + attack * 1.12 + defense * 1.04 + center * 3;
    }

    /**
     * Fast 2-ply tactical search over top candidate moves.
     */
    function chooseAI() {
        const cands = getCandidates();
        if (cands.length === 1) return cands[0];

        const scored = cands
            .map(([r, c]) => ({ r, c, s: scoreMove(r, c, WHITE) }))
            .sort((a, b) => b.s - a.s);

        // Immediate win or mandatory block
        if (scored[0].s >= 4e8) return [scored[0].r, scored[0].c];

        // 2-ply lookahead over top 8 candidates to prevent walking into opponent forks
        const top = scored.slice(0, Math.min(8, scored.length));
        let bestMove = [top[0].r, top[0].c];
        let bestVal = -Infinity;

        for (const cand of top) {
            board[cand.r][cand.c] = WHITE;
            const replies = getCandidates()
                .map(([rr, cc]) => scoreMove(rr, cc, BLACK))
                .sort((a, b) => b - a);
            const worstReply = replies.length ? replies[0] : 0;
            board[cand.r][cand.c] = EMPTY;

            const combined = cand.s - worstReply * 0.52;
            if (combined > bestVal) {
                bestVal = combined;
                bestMove = [cand.r, cand.c];
            }
        }
        return bestMove;
    }

    function updateMeta() {
        document.title = `GameVerse - ${text('gomokuTitle', '五子棋', 'Gomoku')}`;
        if (movesEl) {
            movesEl.textContent = format(text('movesLabel', '步数：{moves}', 'Moves: {moves}'), { moves: history.length });
        }
        if (undoBtn) {
            undoBtn.disabled = aiThinking || history.length === 0;
        }
    }

    function setStatus() {
        updateMeta();
        if (finished) {
            if (isDraw) {
                statusEl.textContent = text('gomokuDraw', '和棋！', 'Draw!');
            } else if (winner === BLACK) {
                statusEl.textContent = text('gomokuBlackWin', '黑方获胜！', 'Black wins!');
            } else {
                statusEl.textContent = text('gomokuWhiteWin', '白方获胜！', 'White wins!');
            }
            return;
        }

        if (!started) {
            statusEl.textContent = text('gomokuReady', '点击棋盘或开始落子', 'Click board or Start to begin');
            return;
        }

        const whoLabel = turn === BLACK
            ? text('gomokuBlack', '黑方', 'Black')
            : text('gomokuWhite', '白方', 'White');
        const turnMsg = format(text('tttTurn', '轮到 {player}', 'Turn: {player}'), { player: whoLabel });
        statusEl.textContent = (modeEl.value === 'cpu' && turn === WHITE)
            ? `${turnMsg} · ${text('gomokuThinking', '电脑思考中…', 'Computer thinking…')}`
            : turnMsg;
    }

    function render() {
        boardEl.innerHTML = '';
        boardEl.setAttribute('aria-disabled', String(finished || aiThinking));
        boardEl.dataset.turn = turn === BLACK ? 'black' : 'white';
        const lastMove = history.length ? history[history.length - 1] : null;
        const lang = getLang();

        for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
                const btn = document.createElement('button');
                btn.className = 'gomoku-cell';
                btn.type = 'button';
                btn.dataset.row = String(r);
                btn.dataset.col = String(c);
                btn.setAttribute('role', 'gridcell');

                const v = board[r][c];
                const isStar = STAR_POINTS.has(`${r},${c}`);
                if (isStar) btn.classList.add('star-point');
                if (v) btn.classList.add('occupied');
                if (lastMove && lastMove.r === r && lastMove.c === c) btn.classList.add('last');
                if (winCells.has(`${r},${c}`)) btn.classList.add('win');

                const stateText = v
                    ? (v === BLACK ? text('gomokuBlack', '黑子', 'black') : text('gomokuWhite', '白子', 'white'))
                    : (lang === 'zh' ? '空位' : 'empty');
                btn.setAttribute('aria-label', lang === 'zh'
                    ? `第 ${r + 1} 行第 ${c + 1} 列，${stateText}`
                    : `Row ${r + 1}, column ${c + 1}, ${stateText}`);

                if (v) {
                    const stone = document.createElement('i');
                    stone.className = 'gomoku-stone ' + (v === BLACK ? 'black' : 'white');
                    btn.appendChild(stone);
                } else {
                    if (isStar) {
                        const dot = document.createElement('span');
                        dot.className = 'gomoku-star-dot';
                        dot.setAttribute('aria-hidden', 'true');
                        btn.appendChild(dot);
                    }
                    const ghost = document.createElement('span');
                    ghost.className = 'gomoku-preview-dot';
                    ghost.setAttribute('aria-hidden', 'true');
                    btn.appendChild(ghost);
                }

                btn.disabled = finished || Boolean(v) || aiThinking;
                btn.addEventListener('click', () => handleCellClick(r, c));
                boardEl.appendChild(btn);
            }
        }
    }

    function handleCellClick(r, c) {
        if (finished || aiThinking || board[r][c] !== EMPTY) return;
        if (!started) {
            started = true;
            startBtn.disabled = true;
        }
        // Fix: use current turn (allows both Black and White in Two-Player mode!)
        const who = modeEl.value === 'cpu' ? BLACK : turn;
        play(r, c, who);
    }

    function play(r, c, who) {
        if (finished || board[r][c] !== EMPTY) return;
        board[r][c] = who;
        history.push({ r, c, who });
        if (window.GameVerse && window.GameVerse.audio) window.GameVerse.audio.playStone();

        const winLine = getWinningLine(r, c, who);
        if (winLine) {
            finished = true;
            winner = who;
            winCells = new Set(winLine.map(([wr, wc]) => `${wr},${wc}`));
            if (who === BLACK) {
                localStorage.setItem('gomokuWins', String(Number(localStorage.getItem('gomokuWins') || 0) + 1));
                document.dispatchEvent(new Event('gameverseStatsUpdated'));
            }
            if (window.GameVerse && window.GameVerse.audio) window.GameVerse.audio.playVictory();
            render();
            setStatus();
            return;
        }

        if (history.length >= N * N) {
            finished = true;
            isDraw = true;
            render();
            setStatus();
            return;
        }

        turn = who === BLACK ? WHITE : BLACK;
        render();
        setStatus();

        if (modeEl.value === 'cpu' && turn === WHITE) {
            aiThinking = true;
            render();
            setStatus();
            clearTimeout(aiTimer);
            aiTimer = setTimeout(() => {
                aiThinking = false;
                if (finished) return;
                const move = chooseAI();
                if (move) play(move[0], move[1], WHITE);
            }, 220);
        }
    }

    function undoMove() {
        if (aiThinking || history.length === 0) return;
        clearTimeout(aiTimer);
        const steps = (modeEl.value === 'cpu' && history.length >= 2 && (!finished || winner === WHITE)) ? 2 : 1;
        for (let i = 0; i < steps && history.length > 0; i++) {
            const last = history.pop();
            board[last.r][last.c] = EMPTY;
            turn = last.who;
        }
        finished = false;
        winner = null;
        isDraw = false;
        winCells = new Set();
        render();
        setStatus();
    }

    function newGame() {
        clearTimeout(aiTimer);
        board = Array.from({ length: N }, () => Array(N).fill(EMPTY));
        history = [];
        turn = BLACK;
        finished = false;
        started = false;
        aiThinking = false;
        winner = null;
        isDraw = false;
        winCells = new Set();
        startBtn.disabled = false;
        render();
        setStatus();
    }

    modeEl.addEventListener('change', newGame);
    startBtn.addEventListener('click', () => {
        started = true;
        startBtn.disabled = true;
        render();
        setStatus();
    });
    if (undoBtn) undoBtn.addEventListener('click', undoMove);
    newBtn.addEventListener('click', newGame);
    if (posterBtn) {
        posterBtn.addEventListener('click', () => {
            if (!window.GameVerse || !window.GameVerse.poster) return;
            const lang = getLang();
            const wins = Number(localStorage.getItem('gomokuWins') || '0') || 0;
            const isCpu = modeEl.value === 'cpu';
            const modeStr = isCpu ? (lang === 'zh' ? '人机对弈' : 'Vs CPU') : (lang === 'zh' ? '双人对弈' : 'Two Players');
            let headline = lang === 'zh' ? '十五路弈道手谈' : '15×15 Gomoku Match';
            let seal = '弈';
            if (finished && !isDraw) {
                headline = winner === BLACK
                    ? (lang === 'zh' ? '执黑五连胜' : 'Black Five-in-a-Row')
                    : (lang === 'zh' ? '执白五连胜' : 'White Five-in-a-Row');
                seal = '胜';
            } else if (isDraw) {
                headline = lang === 'zh' ? '满盘和棋' : 'Balanced Draw';
                seal = '和';
            }
            window.GameVerse.poster.open({
                slug: 'gomoku',
                kicker: `${lang === 'zh' ? '弈道五子' : 'GOMOKU'} · ${modeStr}`,
                title: headline,
                subtitle: finished
                    ? (lang === 'zh' ? `历时 ${history.length} 手尘埃落定` : `Decided in ${history.length} moves`)
                    : (lang === 'zh' ? `当前第 ${history.length} 手 · 步步为营` : `Move ${history.length} in progress`),
                seal,
                heroLabel: lang === 'zh' ? '执黑累计胜场' : 'CAREER WINS',
                heroValue: String(wins),
                heroUnit: lang === 'zh' ? '胜' : 'WINS',
                stats: [
                    { label: lang === 'zh' ? '本局手数' : 'Match Moves', value: String(history.length), accent: finished },
                    { label: lang === 'zh' ? '对弈模式' : 'Mode', value: modeStr },
                    { label: lang === 'zh' ? '棋盘规制' : 'Board', value: '15 × 15' }
                ],
                note: lang === 'zh' ? '两步前瞻攻防引擎 · 落子有声' : '2-ply tactical threat AI · Wooden board acoustics'
            });
        });
    }
    document.addEventListener('languageChanged', () => {
        render();
        setStatus();
    });

    newGame();
})();
