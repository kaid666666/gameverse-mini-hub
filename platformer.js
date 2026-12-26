(function (root) {
    'use strict';

    // =========================================================================
    // 1. Physics Constants (Single Source of Truth for Simulation & Generator)
    // =========================================================================
    const WORLD_W = 960;
    const WORLD_H = 540;
    const FIXED_DT = 1 / 120;

    const PHYSICS = {
        GRAVITY: 1520,
        FALL_GRAVITY_MULT: 1.26,
        APEX_GRAVITY_MULT: 0.62,
        APEX_VY_THRESHOLD: 95,
        JUMP_CUT_MULT: 0.5,
        MAX_FALL_SPEED: 780,
        MOVE_SPEED: 295,
        GROUND_ACCEL: 2450,
        GROUND_DECEL: 2700,
        AIR_ACCEL: 1950,
        AIR_DECEL: 850,
        JUMP_SPEED: -610,
        DOUBLE_JUMP_SPEED: -535,
        SPRING_SPEED: -820,
        STOMP_BOUNCE: -475,
        STOMP_HOLD_BOUNCE: -610,
        COYOTE_TIME: 0.13,
        JUMP_BUFFER: 0.13,
        INVULN_TIME: 1.4,
        HITSTOP_TIME: 0.042,
        PLAYER_W: 28,
        PLAYER_H: 38
    };

    const BEST_KEY = 'platformerBestScore';
    const MUTE_KEY = 'platformerMuted';

    // =========================================================================
    // 2. Deterministic PRNG & Exact Kinematic Envelope Math
    // =========================================================================
    function createRng(seed) {
        let s = (seed >>> 0) || 1;
        return function () {
            s = (s + 0x6d2b79f5) >>> 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function clamp(v, min, max) {
        return Math.max(min, Math.min(max, v));
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function computeConservativePeak(launchSpeed) {
        const v = Math.abs(launchSpeed);
        return (v * v) / (2 * PHYSICS.GRAVITY);
    }

    /**
     * Computes conservative single-jump safe horizontal gap for vertical delta
     * dy = fromY - toY (positive means jumping UP to a higher platform).
     */
    function computeSafeGap(dy, useSpring) {
        const launch = useSpring ? PHYSICS.SPRING_SPEED : PHYSICS.JUMP_SPEED;
        const peak = computeConservativePeak(launch);
        const maxRise = useSpring ? peak * 0.80 : peak * 0.67;
        if (dy > maxRise) return 0;

        const tUp = Math.abs(launch) / PHYSICS.GRAVITY;
        const fallDist = Math.max(0, peak - dy);
        const gDown = PHYSICS.GRAVITY * PHYSICS.FALL_GRAVITY_MULT;
        const tDown = Math.sqrt((2 * fallDist) / gDown);
        const totalAirTime = tUp + tDown;

        // 0.68 safety factor leaves generous room for human takeoff timing & acceleration
        const safe = Math.floor(PHYSICS.MOVE_SPEED * totalAirTime * 0.68 - 22);
        return Math.max(52, safe);
    }

    function platformBoundsAtPhase(plat, phaseVal) {
        const x = plat.moveAxis === 'x' ? plat.baseX + phaseVal * plat.moveAmp : plat.baseX;
        const y = plat.moveAxis === 'y' ? plat.baseY + phaseVal * plat.moveAmp : plat.baseY;
        return { x, y, w: plat.w, h: plat.h };
    }

    /**
     * Discrete 120Hz physics trajectory check proving platform B is reachable
     * from platform A with a SINGLE jump (or spring pad on A) and no double-jump.
     */
    function canReachPlatform(a, b, hasSpringOnA) {
        // Choose favorable waiting phase for moving platforms (player waits for ferry)
        const aState = a.kind === 'moving'
            ? platformBoundsAtPhase(a, a.moveAxis === 'x' ? 1 : -1)
            : { x: a.baseX, y: a.baseY, w: a.w, h: a.h };
        const bState = b.kind === 'moving'
            ? platformBoundsAtPhase(b, b.moveAxis === 'x' ? -1 : 1)
            : { x: b.baseX, y: b.baseY, w: b.w, h: b.h };

        const launchSpeed = hasSpringOnA ? PHYSICS.SPRING_SPEED : PHYSICS.JUMP_SPEED;
        // Start slightly before the right edge of A (14px human margin)
        const startX = Math.max(aState.x + 8, aState.x + aState.w - PHYSICS.PLAYER_W - 10);
        const startY = aState.y - PHYSICS.PLAYER_H;

        // Try realistic horizontal run-up speeds (full cruise and 80% speed for short platforms)
        const speeds = aState.w >= 110
            ? [PHYSICS.MOVE_SPEED * 0.94, PHYSICS.MOVE_SPEED * 0.78]
            : [PHYSICS.MOVE_SPEED * 0.78];

        for (const runVx of speeds) {
            let px = startX;
            let py = startY;
            let vx = runVx;
            let vy = launchSpeed;

            for (let step = 0; step < 300; step++) {
                const prevBottom = py + PHYSICS.PLAYER_H;
                let g = PHYSICS.GRAVITY;
                if (Math.abs(vy) < PHYSICS.APEX_VY_THRESHOLD) {
                    g *= PHYSICS.APEX_GRAVITY_MULT;
                } else if (vy > 0) {
                    g *= PHYSICS.FALL_GRAVITY_MULT;
                }
                vy = Math.min(PHYSICS.MAX_FALL_SPEED, vy + g * FIXED_DT);
                px += vx * FIXED_DT;
                py += vy * FIXED_DT;

                const currBottom = py + PHYSICS.PLAYER_H;
                const centerX = px + PHYSICS.PLAYER_W * 0.5;

                // Landed cleanly inside B with 10px edge safety
                if (
                    vy >= 0 &&
                    prevBottom <= bState.y + 8 &&
                    currBottom >= bState.y &&
                    centerX >= bState.x + 10 &&
                    centerX <= bState.x + bState.w - 10
                ) {
                    return true;
                }
                if (py > WORLD_H + 80 || px > bState.x + bState.w + 40) break;
            }
        }
        return false;
    }

    function verifyLevel(level) {
        const errors = [];
        const mainPlats = level.platforms.filter(p => p.mainPath);
        if (mainPlats.length < 4) {
            errors.push('Too few main-path platforms');
            return { ok: false, errors };
        }

        // 1. Verify every consecutive main-path jump is single-jump or spring reachable
        for (let i = 0; i < mainPlats.length - 1; i++) {
            const a = mainPlats[i];
            const b = mainPlats[i + 1];
            const hasSpring = level.springs.some(s => s.platId === a.id);

            // Check horizontal non-overlap even at worst moving amplitude
            const aMaxRight = a.baseX + a.w + (a.moveAxis === 'x' ? a.moveAmp : 0);
            const bMinLeft = b.baseX - (b.moveAxis === 'x' ? b.moveAmp : 0);
            if (bMinLeft < aMaxRight + 16) {
                errors.push(`Platform overlap between #${a.id} and #${b.id}`);
            }

            if (!canReachPlatform(a, b, hasSpring)) {
                errors.push(`Unreachable jump from #${a.id} (y=${a.baseY}) to #${b.id} (y=${b.baseY})`);
            }
        }

        // 2. Verify all enemies stay strictly inside their host platform bounds
        for (const e of level.enemies) {
            const host = level.platforms.find(p => p.id === e.platId);
            if (!host) {
                errors.push(`Enemy missing host platform #${e.platId}`);
                continue;
            }
            if (e.minX < host.baseX + 4 || e.maxX + e.w > host.baseX + host.w - 4) {
                errors.push(`Enemy exceeds host platform #${host.id}`);
            }
        }

        // 3. Verify all hazards have safe landing/takeoff margins (>= 60px each side)
        for (const hz of level.hazards) {
            const host = level.platforms.find(p => p.id === hz.platId);
            if (!host) {
                errors.push(`Hazard missing host platform #${hz.platId}`);
                continue;
            }
            const leftSpace = hz.x - host.baseX;
            const rightSpace = (host.baseX + host.w) - (hz.x + hz.w);
            if (leftSpace < 60 || rightSpace < 60) {
                errors.push(`Hazard margin too narrow on #${host.id}`);
            }
        }

        // 4. Verify checkpoint and goal are safely positioned within world height
        if (level.checkpoint.y < 80 || level.checkpoint.y > WORLD_H - 50) {
            errors.push('Checkpoint out of vertical bounds');
        }
        if (level.goal.y < 40 || level.goal.y > WORLD_H - 80) {
            errors.push('Goal out of vertical bounds');
        }

        return { ok: errors.length === 0, errors };
    }

    // =========================================================================
    // 3. Procedural Level Generator with Structured Rhythm Beats
    // =========================================================================
    function buildStarArc(stars, fromPlat, toPlat, count, arcBoost) {
        const x1 = fromPlat.baseX + fromPlat.w - 14;
        const y1 = fromPlat.baseY - 26;
        const x2 = toPlat.baseX + 18;
        const y2 = toPlat.baseY - 26;
        const peakY = Math.min(y1, y2) - (arcBoost || 52);

        for (let i = 1; i <= count; i++) {
            const t = i / (count + 1);
            const sx = lerp(x1, x2, t);
            const linearY = lerp(y1, y2, t);
            const parabola = 4 * t * (1 - t);
            const sy = linearY - parabola * (linearY - peakY);
            stars.push({
                x: sx,
                y: clamp(sy, 72, WORLD_H - 90),
                baseY: clamp(sy, 72, WORLD_H - 90),
                phase: sx * 0.025,
                got: false,
                collectAnim: 0
            });
        }
    }

    function generateLevelCandidate(stage, seed) {
        const rand = createRng(seed);
        const platforms = [];
        const stars = [];
        const enemies = [];
        const springs = [];
        const hazards = [];

        let nextId = 1;
        function addPlatform(opts) {
            const p = {
                id: nextId++,
                baseX: Math.round(opts.x),
                baseY: Math.round(opts.y),
                x: Math.round(opts.x),
                y: Math.round(opts.y),
                w: Math.round(opts.w),
                h: Math.round(opts.h || 24),
                kind: opts.kind || 'stone',
                mainPath: opts.mainPath !== false,
                moveAxis: opts.moveAxis || null,
                moveAmp: opts.moveAmp || 0,
                moveSpeed: opts.moveSpeed || 0,
                movePhase: opts.movePhase || 0,
                dx: 0,
                dy: 0,
                dipY: 0,
                dipVel: 0,
                decorSeed: rand()
            };
            platforms.push(p);
            return p;
        }

        // 0. Start Terrace (wide, welcoming ground)
        let prev = addPlatform({ x: 0, y: 452, w: 300, h: 96, kind: 'ground' });
        // Guiding starter stars on the start meadow
        stars.push({ x: 175, y: 410, baseY: 410, phase: 0.4, got: false, collectAnim: 0 });
        stars.push({ x: 225, y: 400, baseY: 400, phase: 1.1, got: false, collectAnim: 0 });

        // 1. Guaranteed friendly warm-up first jump! (Fixes the old 160px impossible jump bug)
        {
            const dy = 18 + Math.floor(rand() * 34); // gentle rise 18..51px
            const maxGap = computeSafeGap(dy, false);
            const gap = Math.min(maxGap, 72 + Math.floor(rand() * 24));
            const nextY = prev.baseY - dy;
            const nextW = 155 + Math.floor(rand() * 35);
            const first = addPlatform({
                x: prev.baseX + prev.w + gap,
                y: nextY,
                w: nextW,
                h: 24,
                kind: 'stone'
            });
            buildStarArc(stars, prev, first, 3, 46);
            prev = first;
        }

        const totalBeats = 7 + Math.min(5, Math.floor((stage - 1) * 0.9));
        const checkpointBeat = Math.floor(totalBeats / 2);
        let checkpointPlat = null;
        let lastBeatType = 'warmup';

        for (let b = 0; b < totalBeats; b++) {
            // Midpoint Checkpoint Sanctuary (always safe & clear)
            if (b === checkpointBeat) {
                const targetY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 60), 270, 425);
                const dy = prev.baseY - targetY;
                const safeGap = computeSafeGap(dy, false);
                const gap = clamp(Math.floor(safeGap * (0.64 + rand() * 0.16)), 64, safeGap);
                const cp = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w: 205,
                    h: 28,
                    kind: 'stone'
                });
                buildStarArc(stars, prev, cp, 2, 42);
                checkpointPlat = cp;
                prev = cp;
                lastBeatType = 'checkpoint';
                continue;
            }

            // Pick a varied beat type without repeating the exact same specialty twice in a row
            const roll = rand();
            let beatType = 'steps';
            if (lastBeatType !== 'spring' && prev.baseY >= 340 && roll < 0.22) {
                beatType = 'spring';
            } else if (lastBeatType !== 'ferry' && (stage >= 2 || b > checkpointBeat) && roll >= 0.22 && roll < 0.44) {
                beatType = 'ferry';
            } else if (lastBeatType !== 'guardian' && roll >= 0.44 && roll < 0.72) {
                beatType = 'guardian';
            } else if (lastBeatType !== 'thorn' && stage >= 2 && roll >= 0.72 && roll < 0.88) {
                beatType = 'thorn';
            } else {
                beatType = 'steps';
            }

            if (beatType === 'spring') {
                // Place a Spring Pad near the right side of prev, then vault to a dramatic high sky terrace!
                const springX = prev.baseX + prev.w - 50;
                springs.push({
                    platId: prev.id,
                    x: springX,
                    y: prev.baseY - 14,
                    w: 34,
                    h: 14,
                    compress: 0
                });
                const climb = 115 + Math.floor(rand() * 48); // 115..162px (well below 177px spring safe rise!)
                const targetY = clamp(prev.baseY - climb, 165, 310);
                const actualDy = prev.baseY - targetY;
                const safeGap = computeSafeGap(actualDy, true);
                const gap = clamp(Math.floor(safeGap * (0.58 + rand() * 0.2)), 76, Math.min(170, safeGap));
                const w = 175 + Math.floor(rand() * 45);
                const highPlat = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w,
                    h: 24,
                    kind: 'stone'
                });
                buildStarArc(stars, prev, highPlat, 4, 88);
                prev = highPlat;
            } else if (beatType === 'ferry') {
                const isHorizontal = rand() < 0.65;
                if (isHorizontal) {
                    const amp = 42 + Math.floor(rand() * 24);
                    const targetY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 60), 235, 420);
                    const dy = prev.baseY - targetY;
                    const safeGap = computeSafeGap(dy, false);
                    const boardGap = clamp(Math.floor(safeGap * 0.54), 56, safeGap - 14);
                    const ferryW = 118 + Math.floor(rand() * 24);
                    const baseX = prev.baseX + prev.w + boardGap + amp;
                    const ferry = addPlatform({
                        x: baseX,
                        y: targetY,
                        w: ferryW,
                        h: 20,
                        kind: 'moving',
                        moveAxis: 'x',
                        moveAmp: amp,
                        moveSpeed: 1.35 + Math.min(0.65, stage * 0.1),
                        movePhase: rand() * Math.PI * 2
                    });
                    stars.push({
                        x: baseX + ferryW * 0.5,
                        y: targetY - 54,
                        baseY: targetY - 54,
                        phase: baseX * 0.02,
                        got: false,
                        collectAnim: 0
                    });
                    // Ensure a solid landing platform right after the ferry
                    const afterY = clamp(targetY + Math.floor((rand() - 0.5) * 60), 240, 425);
                    const afterDy = targetY - afterY;
                    const afterSafe = computeSafeGap(afterDy, false);
                    const exitGap = clamp(Math.floor(afterSafe * 0.54), 56, afterSafe - 14);
                    const landing = addPlatform({
                        x: baseX + amp + ferryW + exitGap,
                        y: afterY,
                        w: 150 + Math.floor(rand() * 45),
                        h: 24,
                        kind: 'stone'
                    });
                    prev = landing;
                } else {
                    const amp = 42 + Math.floor(rand() * 22);
                    const baseY = clamp(prev.baseY - 12, 245, 375);
                    const boardDy = prev.baseY - (baseY + amp); // jumping to lowest ferry position
                    const safeGap = computeSafeGap(boardDy, false);
                    const gap = clamp(Math.floor(safeGap * 0.56), 58, safeGap - 12);
                    const ferryW = 116 + Math.floor(rand() * 22);
                    const ferry = addPlatform({
                        x: prev.baseX + prev.w + gap,
                        y: baseY,
                        w: ferryW,
                        h: 20,
                        kind: 'moving',
                        moveAxis: 'y',
                        moveAmp: amp,
                        moveSpeed: 1.45 + Math.min(0.55, stage * 0.09),
                        movePhase: rand() * Math.PI * 2
                    });
                    stars.push({
                        x: ferry.baseX + ferryW * 0.5,
                        y: baseY - amp - 44,
                        baseY: baseY - amp - 44,
                        phase: ferry.baseX * 0.02,
                        got: false,
                        collectAnim: 0
                    });
                    const highExitY = clamp(baseY - amp - Math.floor(rand() * 35), 185, 360);
                    const exitDy = (baseY - amp) - highExitY;
                    const exitSafe = computeSafeGap(exitDy, false);
                    const exitGap = clamp(Math.floor(exitSafe * 0.58), 60, exitSafe - 12);
                    const landing = addPlatform({
                        x: ferry.baseX + ferryW + exitGap,
                        y: highExitY,
                        w: 155 + Math.floor(rand() * 40),
                        h: 24,
                        kind: 'stone'
                    });
                    prev = landing;
                }
            } else if (beatType === 'guardian') {
                // Wide ridge with a cleanly bounded patrolling critter + optional bonus cloud above
                const dy = Math.floor(rand() * 126) - 66; // -66..+59 (negative = down, positive = up)
                const targetY = clamp(prev.baseY - dy, 220, 430);
                const actualDy = prev.baseY - targetY;
                const safeGap = computeSafeGap(actualDy, false);
                const gap = clamp(Math.floor(safeGap * (0.62 + rand() * 0.2)), 64, safeGap);
                const w = 205 + Math.floor(rand() * 55);
                const ridge = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w,
                    h: 26,
                    kind: 'stone'
                });
                const ew = 30;
                const eh = 28;
                const patrolMin = ridge.baseX + 26;
                const patrolMax = ridge.baseX + ridge.w - ew - 26;
                const startEx = lerp(patrolMin, patrolMax, 0.5 + (rand() - 0.5) * 0.35);
                enemies.push({
                    platId: ridge.id,
                    x: startEx,
                    y: ridge.baseY - eh,
                    w: ew,
                    h: eh,
                    minX: patrolMin,
                    maxX: patrolMax,
                    dir: rand() < 0.5 ? 1 : -1,
                    speed: 56 + Math.min(44, stage * 6) + rand() * 14,
                    dead: false,
                    squish: 0,
                    walkPhase: rand() * Math.PI * 2,
                    tint: stage % 4
                });
                // Optional overhead bonus cloud platform with stars!
                if (ridge.baseY > 235 && rand() < 0.7) {
                    const cloudW = 104;
                    const cloudX = ridge.baseX + Math.round((ridge.w - cloudW) * 0.5);
                    const cloudY = ridge.baseY - 82;
                    addPlatform({
                        x: cloudX,
                        y: cloudY,
                        w: cloudW,
                        h: 16,
                        kind: 'cloud',
                        mainPath: false
                    });
                    stars.push({ x: cloudX + 30, y: cloudY - 30, baseY: cloudY - 30, phase: 0.3, got: false, collectAnim: 0 });
                    stars.push({ x: cloudX + cloudW - 30, y: cloudY - 30, baseY: cloudY - 30, phase: 1.5, got: false, collectAnim: 0 });
                } else {
                    stars.push({
                        x: ridge.baseX + ridge.w * 0.5,
                        y: ridge.baseY - 62,
                        baseY: ridge.baseY - 62,
                        phase: ridge.baseX * 0.02,
                        got: false,
                        collectAnim: 0
                    });
                }
                prev = ridge;
            } else if (beatType === 'thorn') {
                // Wide terrace with clearly telegraphed center thorns and generous safe runways
                const dy = Math.floor(rand() * 116) - 62;
                const targetY = clamp(prev.baseY - dy, 225, 430);
                const actualDy = prev.baseY - targetY;
                const safeGap = computeSafeGap(actualDy, false);
                const gap = clamp(Math.floor(safeGap * (0.62 + rand() * 0.18)), 64, safeGap);
                const w = 230 + Math.floor(rand() * 45);
                const terrace = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w,
                    h: 26,
                    kind: 'stone'
                });
                const hzW = 42;
                const hzH = 16;
                const hzX = terrace.baseX + Math.round((terrace.w - hzW) * 0.5);
                hazards.push({
                    platId: terrace.id,
                    x: hzX,
                    y: terrace.baseY - hzH,
                    w: hzW,
                    h: hzH
                });
                // Star arc cleanly above the thorns guiding the player's hop
                stars.push({ x: hzX - 10, y: terrace.baseY - 56, baseY: terrace.baseY - 56, phase: 0.5, got: false, collectAnim: 0 });
                stars.push({ x: hzX + hzW * 0.5, y: terrace.baseY - 76, baseY: terrace.baseY - 76, phase: 1.2, got: false, collectAnim: 0 });
                stars.push({ x: hzX + hzW + 10, y: terrace.baseY - 56, baseY: terrace.baseY - 56, phase: 1.9, got: false, collectAnim: 0 });
                prev = terrace;
            } else {
                // Rhythmic stepping stones (1–2 crisp hops)
                const stepCount = rand() < 0.55 ? 2 : 1;
                for (let s = 0; s < stepCount; s++) {
                    const dy = Math.floor(rand() * 140) - 70; // -70..+69 (strictly <= 70px rise!)
                    const targetY = clamp(prev.baseY - dy, 210, 435);
                    const actualDy = prev.baseY - targetY;
                    const safeGap = computeSafeGap(actualDy, false);
                    const gap = clamp(Math.floor(safeGap * (0.58 + rand() * 0.24)), 62, safeGap);
                    const w = 128 + Math.floor(rand() * 68);
                    const p = addPlatform({
                        x: prev.baseX + prev.w + gap,
                        y: targetY,
                        w,
                        h: 22,
                        kind: rand() < 0.25 ? 'cloud' : 'stone'
                    });
                    if (s === 0) {
                        buildStarArc(stars, prev, p, 2, 46);
                    } else {
                        stars.push({
                            x: p.baseX + p.w * 0.5,
                            y: p.baseY - 40,
                            baseY: p.baseY - 40,
                            phase: p.baseX * 0.03,
                            got: false,
                            collectAnim: 0
                        });
                    }
                    prev = p;
                }
            }

            lastBeatType = beatType;
        }

        // Final Beacon Sanctuary
        const goalY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 56), 240, 415);
        const goalDy = prev.baseY - goalY;
        const goalSafe = computeSafeGap(goalDy, false);
        const goalGap = clamp(Math.floor(goalSafe * 0.65), 64, goalSafe);
        const goalPlat = addPlatform({
            x: prev.baseX + prev.w + goalGap,
            y: goalY,
            w: 255,
            h: 88,
            kind: 'ground'
        });
        buildStarArc(stars, prev, goalPlat, 3, 52);

        if (!checkpointPlat) {
            checkpointPlat = platforms[Math.floor(platforms.length / 2)];
        }

        return {
            stage,
            seed,
            theme: (stage - 1) % 4,
            width: goalPlat.baseX + goalPlat.w + 220,
            platforms,
            stars,
            enemies,
            springs,
            hazards,
            spawn: { x: 72, y: platforms[0].baseY - PHYSICS.PLAYER_H },
            checkpoint: {
                x: checkpointPlat.baseX + Math.round(checkpointPlat.w * 0.5) - 12,
                y: checkpointPlat.baseY - 56,
                spawnX: checkpointPlat.baseX + Math.round(checkpointPlat.w * 0.5) - PHYSICS.PLAYER_W * 0.5,
                spawnY: checkpointPlat.baseY - PHYSICS.PLAYER_H,
                activated: false,
                litAnim: 0
            },
            goal: {
                x: goalPlat.baseX + goalPlat.w - 86,
                y: goalPlat.baseY - 126,
                w: 44,
                h: 126,
                litAnim: 0
            }
        };
    }

    function generateVerifiedLevel(stage, runSeed) {
        const baseSeed = ((runSeed >>> 0) + Math.imul(stage, 2654435761)) >>> 0;
        for (let attempt = 0; attempt < 24; attempt++) {
            const candidate = generateLevelCandidate(stage, (baseSeed + attempt * 1013904223) >>> 0);
            const check = verifyLevel(candidate);
            if (check.ok) {
                candidate.verified = true;
                return candidate;
            }
        }
        // Fallback deterministic safe seed
        const fallback = generateLevelCandidate(stage, (stage * 7919 + 42) >>> 0);
        fallback.verified = verifyLevel(fallback).ok;
        return fallback;
    }

    // Export pure math & generator for Node.js automated verification tests
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            WORLD_W,
            WORLD_H,
            FIXED_DT,
            PHYSICS,
            computeSafeGap,
            canReachPlatform,
            generateVerifiedLevel,
            verifyLevel
        };
    }

    // Stop here if running in headless Node.js without DOM
    if (typeof document === 'undefined') return;

    // =========================================================================
    // 4. Procedural Web Audio Sound Engine (Zero External Assets)
    // =========================================================================
    const SoundFX = (() => {
        let ctx = null;
        let muted = false;
        try {
            muted = localStorage.getItem(MUTE_KEY) === '1';
        } catch (_) {}

        function ensure() {
            if (muted) return null;
            if (!ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return null;
                try {
                    ctx = new AudioCtx();
                } catch (_) {
                    return null;
                }
            }
            if (ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
            return ctx;
        }

        function tone(freqStart, freqEnd, duration, type, volume, delay) {
            const c = ensure();
            if (!c) return;
            const t0 = c.currentTime + (delay || 0);
            const osc = c.createOscillator();
            const gain = c.createGain();
            osc.type = type || 'sine';
            osc.frequency.setValueAtTime(freqStart, t0);
            if (freqEnd && freqEnd !== freqStart) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
            }
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.linearRampToValueAtTime(volume || 0.1, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
            osc.connect(gain);
            gain.connect(c.destination);
            osc.start(t0);
            osc.stop(t0 + duration + 0.02);
        }

        const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];

        return {
            isMuted: () => muted,
            toggleMute() {
                muted = !muted;
                try {
                    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
                } catch (_) {}
                return muted;
            },
            jump() {
                tone(260, 520, 0.12, 'triangle', 0.09);
            },
            doubleJump() {
                tone(440, 740, 0.13, 'sine', 0.085);
                tone(660, 990, 0.11, 'triangle', 0.05, 0.03);
            },
            spring() {
                tone(210, 820, 0.22, 'triangle', 0.11);
                tone(420, 1040, 0.16, 'sine', 0.06, 0.04);
            },
            star(combo) {
                const idx = clamp((combo || 1) - 1, 0, PENTATONIC.length - 1);
                const f = PENTATONIC[idx];
                tone(f, f * 1.03, 0.14, 'sine', 0.085);
                tone(f * 1.5, f * 1.52, 0.11, 'triangle', 0.04, 0.03);
            },
            stomp() {
                tone(190, 85, 0.09, 'sawtooth', 0.08);
                tone(340, 560, 0.12, 'triangle', 0.075, 0.04);
            },
            checkpoint() {
                tone(523.25, 523.25, 0.14, 'triangle', 0.08, 0);
                tone(659.25, 659.25, 0.14, 'triangle', 0.08, 0.08);
                tone(783.99, 1046.5, 0.26, 'sine', 0.09, 0.16);
            },
            hurt() {
                tone(220, 92, 0.2, 'sawtooth', 0.085);
            },
            clear() {
                const notes = [523.25, 659.25, 783.99, 1046.5];
                notes.forEach((n, i) => tone(n, n * 1.01, 0.24, 'triangle', 0.09, i * 0.085));
            }
        };
    })();

    // =========================================================================
    // 5. Biome Palettes (4 Handcrafted Atmospheric Worlds)
    // =========================================================================
    const BIOMES = [
        {
            nameZh: '晨曦草甸',
            nameEn: 'Sunlit Meadow',
            skyTop: '#5ca9e6',
            skyMid: '#9fd4f5',
            skyBot: '#fce2b6',
            sunColor: '#fff5cc',
            sunHalo: 'rgba(255, 232, 168, 0.34)',
            cloudColor: 'rgba(255, 252, 245, 0.78)',
            farMountain: '#7da9c9',
            midHills: '#64a382',
            nearHills: '#488868',
            platBodyTop: '#7b634b',
            platBodyBot: '#534031',
            platCap: '#6eb85f',
            platCapHighlight: '#a8e070',
            platTrim: '#488446',
            cloudTop: '#ffffff',
            cloudBot: '#d9ecfa',
            ferryTop: '#e8b96a',
            ferryBot: '#8b6542',
            ferryGlow: '#ffe599',
            thornColor: '#d9534f',
            thornRim: '#ffd1c9',
            moteColor: 'rgba(255, 246, 200, 0.65)',
            type: 'meadow'
        },
        {
            nameZh: '暮光峡谷',
            nameEn: 'Amber Canyon',
            skyTop: '#4a3a6b',
            skyMid: '#b55e6c',
            skyBot: '#f5b076',
            sunColor: '#ffdf9e',
            sunHalo: 'rgba(255, 178, 102, 0.34)',
            cloudColor: 'rgba(255, 210, 178, 0.45)',
            farMountain: '#7d4d64',
            midHills: '#9d5650',
            nearHills: '#72383b',
            platBodyTop: '#9c5c43',
            platBodyBot: '#613328',
            platCap: '#e09658',
            platCapHighlight: '#ffd08f',
            platTrim: '#874631',
            cloudTop: '#ffeedc',
            cloudBot: '#f0b89c',
            ferryTop: '#f0b965',
            ferryBot: '#7d4438',
            ferryGlow: '#ffd384',
            thornColor: '#e85d75',
            thornRim: '#ffd6de',
            moteColor: 'rgba(255, 210, 140, 0.55)',
            type: 'canyon'
        },
        {
            nameZh: '极光雪峰',
            nameEn: 'Aurora Peaks',
            skyTop: '#101d3b',
            skyMid: '#1f3b64',
            skyBot: '#396987',
            sunColor: '#e8f4ff',
            sunHalo: 'rgba(130, 232, 215, 0.25)',
            cloudColor: 'rgba(182, 214, 240, 0.22)',
            farMountain: '#244166',
            midHills: '#2f5878',
            nearHills: '#224461',
            platBodyTop: '#49637d',
            platBodyBot: '#2c3d52',
            platCap: '#d9f0ff',
            platCapHighlight: '#ffffff',
            platTrim: '#8eb8d9',
            cloudTop: '#eef9ff',
            cloudBot: '#a7cde8',
            ferryTop: '#89e0d0',
            ferryBot: '#2f6573',
            ferryGlow: '#9efce9',
            thornColor: '#ff708d',
            thornRim: '#ffe0e8',
            moteColor: 'rgba(220, 246, 255, 0.72)',
            type: 'aurora'
        },
        {
            nameZh: '星辉遗迹',
            nameEn: 'Starlight Ruins',
            skyTop: '#1b1738',
            skyMid: '#372c66',
            skyBot: '#785a8f',
            sunColor: '#fff0c4',
            sunHalo: 'rgba(244, 214, 152, 0.26)',
            cloudColor: 'rgba(202, 184, 235, 0.2)',
            farMountain: '#2d2452',
            midHills: '#3f326b',
            nearHills: '#2d2350',
            platBodyTop: '#564c78',
            platBodyBot: '#352e52',
            platCap: '#b5a3e0',
            platCapHighlight: '#e8dcff',
            platTrim: '#7c6aa8',
            cloudTop: '#f3ebff',
            cloudBot: '#c2b0e6',
            ferryTop: '#f5cc78',
            ferryBot: '#5c497a',
            ferryGlow: '#ffe79c',
            thornColor: '#f26a8d',
            thornRim: '#ffd4e0',
            moteColor: 'rgba(255, 232, 154, 0.7)',
            type: 'ruins'
        }
    ];

    // =========================================================================
    // 6. DOM Setup & Game Runtime
    // =========================================================================
    const canvas = document.getElementById('platformer-canvas');
    const startBtn = document.getElementById('platformer-start');
    const newBtn = document.getElementById('platformer-new');
    const muteBtn = document.getElementById('platformer-mute');
    const statusEl = document.getElementById('platformer-status');
    const levelEl = document.getElementById('platformer-level');
    const starsEl = document.getElementById('platformer-stars');
    const scoreEl = document.getElementById('platformer-score');
    const bestEl = document.getElementById('platformer-best');
    const livesEl = document.getElementById('platformer-lives');
    const touchLeftBtn = document.getElementById('touch-left');
    const touchRightBtn = document.getElementById('touch-right');
    const touchJumpBtn = document.getElementById('touch-jump');

    if (!canvas || !startBtn || !newBtn || !statusEl) return;

    const ctx = canvas.getContext('2d');
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = WORLD_W * DPR;
    canvas.height = WORLD_H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Localization helpers
    function getLang() {
        const stored = localStorage.getItem('language');
        const nav = (navigator.language || navigator.userLanguage || 'en').split('-')[0];
        const lang = stored || nav;
        return lang === 'zh' || lang === 'en' ? lang : 'en';
    }

    function tr(key, zhFallback, enFallback) {
        const lang = getLang();
        const table = typeof getTranslationsForLang === 'function' ? getTranslationsForLang(lang) : {};
        return table[key] || (lang === 'zh' ? zhFallback : enFallback);
    }

    function formatStr(str, vars) {
        return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? String(vars[k]) : `{${k}}`));
    }

    function readBest() {
        try {
            const v = Number(localStorage.getItem(BEST_KEY) || '0');
            return Number.isFinite(v) && v > 0 ? v : 0;
        } catch (_) {
            return 0;
        }
    }

    function writeBest(v) {
        try {
            localStorage.setItem(BEST_KEY, String(v));
            document.dispatchEvent(new Event('gameverseStatsUpdated'));
        } catch (_) {}
    }

    // Input state
    const input = {
        left: false,
        right: false,
        jumpHeld: false,
        jumpBuffer: 0
    };
    const keyMap = new Set();

    // Runtime state
    let level = null;
    let levelIndex = 1;
    let runSeed = 0;
    let score = 0;
    let bestScore = readBest();
    let lives = 3;
    let combo = 0;
    let comboTimer = 0;

    let running = false;
    let paused = false;
    let finished = false;
    let levelClear = false;
    let worldTime = 0;
    let accumulator = 0;
    let lastFrameTs = 0;
    let hitstopTimer = 0;
    let shakeTime = 0;
    let shakeMag = 0;
    let nextLevelTimer = null;

    let cameraX = 0;
    let particles = [];
    let shockwaves = [];
    let floatTexts = [];
    let ambientMotes = [];
    let lastHudSignature = '';

    const player = {
        x: 72,
        y: 400,
        w: PHYSICS.PLAYER_W,
        h: PHYSICS.PLAYER_H,
        vx: 0,
        vy: 0,
        facing: 1,
        onGround: false,
        groundPlat: null,
        coyote: 0,
        airJumps: 1,
        invuln: 0,
        spawnX: 72,
        spawnY: 400,
        scaleX: 1,
        scaleY: 1,
        runCycle: 0,
        blinkTimer: 2.5,
        stepDustTimer: 0,
        scarf: [
            { x: 72, y: 416 },
            { x: 64, y: 416 },
            { x: 56, y: 417 },
            { x: 48, y: 418 }
        ]
    };

    function initAmbientMotes() {
        ambientMotes = [];
        for (let i = 0; i < 34; i++) {
            ambientMotes.push({
                x: Math.random() * WORLD_W,
                y: Math.random() * WORLD_H,
                r: 1.3 + Math.random() * 2.2,
                speedX: -12 - Math.random() * 18,
                speedY: 8 + Math.random() * 16,
                phase: Math.random() * Math.PI * 2
            });
        }
    }

    function spawnParticles(x, y, color, count, speed, gravityScale) {
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
            const spd = (0.4 + Math.random() * 0.85) * (speed || 150);
            particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 30,
                r: 2.2 + Math.random() * 3.2,
                life: 0.55 + Math.random() * 0.35,
                maxLife: 0.9,
                color,
                grav: gravityScale != null ? gravityScale : 0.45
            });
        }
    }

    function spawnDust(x, y, count, spreadVx) {
        for (let i = 0; i < count; i++) {
            particles.push({
                x: x + (Math.random() - 0.5) * 14,
                y: y + (Math.random() - 0.5) * 4,
                vx: (Math.random() - 0.5) * (spreadVx || 110),
                vy: -25 - Math.random() * 55,
                r: 3 + Math.random() * 3.5,
                life: 0.32 + Math.random() * 0.18,
                maxLife: 0.5,
                color: 'rgba(255, 250, 240, 0.85)',
                grav: -0.05
            });
        }
    }

    function spawnRing(x, y, color, maxR) {
        shockwaves.push({
            x,
            y,
            r: 6,
            maxR: maxR || 34,
            life: 0.34,
            maxLife: 0.34,
            color
        });
    }

    function addFloatText(x, y, label, color) {
        floatTexts.push({
            x,
            y,
            vy: -56,
            text: label,
            color: color || '#ffe885',
            life: 0.85,
            maxLife: 0.85
        });
    }

    function addShake(magnitude, duration) {
        shakeMag = Math.max(shakeMag, magnitude);
        shakeTime = Math.max(shakeTime, duration);
    }

    function syncScarfImmediate() {
        const anchorX = player.x + player.w * 0.5 - player.facing * 5;
        const anchorY = player.y + 17;
        for (let i = 0; i < player.scarf.length; i++) {
            player.scarf[i].x = anchorX - player.facing * i * 7;
            player.scarf[i].y = anchorY + i * 1.2;
        }
    }

    function updateHud(force) {
        const gotStars = level ? level.stars.filter(s => s.got).length : 0;
        const totalStars = level ? level.stars.length : 0;
        const lang = getLang();
        document.title = `GameVerse - ${tr('platformerTitle', '星光冲刺', 'Starbound Sprint')}`;
        const sig = `${lang}|${levelIndex}|${gotStars}/${totalStars}|${score}|${bestScore}|${lives}`;
        if (!force && sig === lastHudSignature) return;
        lastHudSignature = sig;

        if (levelEl) {
            const biome = BIOMES[(levelIndex - 1) % BIOMES.length];
            const stageTxt = formatStr(tr('platformerLevel', '第 {level} 关', 'Stage {level}'), { level: levelIndex });
            const biomeName = lang === 'zh' ? biome.nameZh : biome.nameEn;
            levelEl.textContent = `${stageTxt} · ${biomeName}`;
        }
        if (starsEl) {
            starsEl.textContent = `★ ${gotStars}/${totalStars}`;
        }
        if (scoreEl) {
            scoreEl.textContent = formatStr(tr('scoreLabel', '得分：{score}', 'Score: {score}'), { score });
        }
        if (bestEl) {
            bestEl.textContent = formatStr(tr('bestLabel', '最高分：{score}', 'Best: {score}'), { score: bestScore });
        }
        if (livesEl) {
            const hearts = lives > 0 ? '♥'.repeat(Math.min(5, lives)) : '♡';
            livesEl.textContent = hearts;
            livesEl.setAttribute('aria-label', formatStr(tr('platformerLives', '生命：{lives}', 'Lives: {lives}'), { lives }));
        }
    }

    function updateButtons() {
        if (!running && !finished && !levelClear) {
            startBtn.textContent = tr('start', '开始', 'Start');
            startBtn.disabled = false;
        } else if (finished) {
            startBtn.textContent = tr('start', '开始', 'Start');
            startBtn.disabled = false;
        } else if (paused) {
            startBtn.textContent = tr('resume', '继续', 'Resume');
            startBtn.disabled = false;
        } else {
            startBtn.textContent = tr('pause', '暂停', 'Pause');
            startBtn.disabled = false;
        }

        if (muteBtn) {
            const isMuted = SoundFX.isMuted();
            muteBtn.setAttribute('aria-pressed', String(isMuted));
            muteBtn.textContent = isMuted
                ? tr('platformerSoundOff', '音效：关', 'SFX: Off')
                : tr('platformerSoundOn', '音效：开', 'SFX: On');
        }
    }

    function updateStatus() {
        if (levelClear) {
            statusEl.textContent = tr('platformerLevelClear', '信标已点亮！即将进入下一关…', 'Beacon lit! Next stage incoming…');
        } else if (finished) {
            statusEl.textContent = tr('gameOver', '游戏结束', 'Game Over');
        } else if (paused) {
            statusEl.textContent = tr('pausedStatus', '已暂停', 'Paused');
        } else if (running) {
            statusEl.textContent = tr('platformerRunning', '星光冲刺中', 'Sprinting');
        } else {
            statusEl.textContent = tr('platformerReady', '准备出发', 'Ready');
        }
    }

    function addScore(points, fxX, fxY, label) {
        score += points;
        if (score > bestScore) {
            bestScore = score;
            writeBest(bestScore);
        }
        if (fxX != null && fxY != null) {
            addFloatText(fxX, fxY, label || `+${points}`, '#ffe985');
        }
        updateHud();
    }

    function resetPlayerToSpawn(withInvuln) {
        player.x = player.spawnX;
        player.y = player.spawnY;
        player.vx = 0;
        player.vy = 0;
        player.onGround = false;
        player.groundPlat = null;
        player.coyote = 0;
        player.airJumps = 1;
        player.invuln = withInvuln ? PHYSICS.INVULN_TIME : 0;
        player.scaleX = 1;
        player.scaleY = 1;
        cameraX = clamp(player.x - WORLD_W * 0.34, 0, Math.max(0, level.width - WORLD_W));
        syncScarfImmediate();
    }

    function loadStage(stage) {
        level = generateVerifiedLevel(stage, runSeed);
        player.spawnX = level.spawn.x;
        player.spawnY = level.spawn.y;
        particles = [];
        shockwaves = [];
        floatTexts = [];
        combo = 0;
        comboTimer = 0;
        resetPlayerToSpawn(false);
        updateHud(true);
    }

    function newGame(autoStart) {
        clearTimeout(nextLevelTimer);
        runSeed = Math.floor(Math.random() * 0xffffffff);
        levelIndex = 1;
        score = 0;
        lives = 3;
        running = Boolean(autoStart);
        paused = false;
        finished = false;
        levelClear = false;
        worldTime = 0;
        accumulator = 0;
        hitstopTimer = 0;
        shakeTime = 0;
        shakeMag = 0;
        input.jumpBuffer = 0;
        loadStage(levelIndex);
        updateButtons();
        updateStatus();
        draw();
    }

    function startOrTogglePause() {
        if (levelClear) return;
        if (finished) {
            newGame(true);
            return;
        }
        if (!running) {
            running = true;
            paused = false;
            updateButtons();
            updateStatus();
            return;
        }
        paused = !paused;
        updateButtons();
        updateStatus();
    }

    function triggerJumpPress() {
        if (levelClear) return;
        if (finished) {
            newGame(true);
            return;
        }
        if (!running) {
            running = true;
            paused = false;
            updateButtons();
            updateStatus();
        }
        if (paused) return;
        input.jumpHeld = true;
        input.jumpBuffer = PHYSICS.JUMP_BUFFER;
    }

    function triggerJumpRelease() {
        input.jumpHeld = false;
        if (player.vy < -185) {
            player.vy *= PHYSICS.JUMP_CUT_MULT;
        }
    }

    function damagePlayer(fromFall, knockDir) {
        if (!fromFall && player.invuln > 0) return;
        lives -= 1;
        combo = 0;
        comboTimer = 0;
        SoundFX.hurt();
        addShake(7, 0.22);
        updateHud(true);

        if (lives <= 0) {
            finished = true;
            running = false;
            paused = false;
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#ff7675', 16, 210, 0.5);
            updateButtons();
            updateStatus();
            return;
        }

        if (fromFall) {
            resetPlayerToSpawn(true);
            spawnRing(player.x + player.w * 0.5, player.y + player.h * 0.5, '#9ee6ff', 38);
        } else {
            hitstopTimer = PHYSICS.HITSTOP_TIME;
            player.invuln = PHYSICS.INVULN_TIME;
            player.vy = -345;
            player.vx = (knockDir || -player.facing) * 195;
            player.onGround = false;
            player.groundPlat = null;
            player.airJumps = 1;
            player.scaleX = 0.78;
            player.scaleY = 1.24;
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#ff9f87', 12, 165, 0.4);
        }
    }

    function rectsOverlap(a, b) {
        return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    // =========================================================================
    // 7. Fixed-Timestep Physics Simulation (120Hz)
    // =========================================================================
    function stepPhysics(dt) {
        worldTime += dt;

        // 1. Update platforms (moving platforms & landing spring dip)
        for (const p of level.platforms) {
            const prevX = p.x;
            const prevY = p.y;
            if (p.kind === 'moving') {
                const wave = Math.sin(worldTime * p.moveSpeed + p.movePhase);
                if (p.moveAxis === 'x') p.x = p.baseX + wave * p.moveAmp;
                if (p.moveAxis === 'y') p.y = p.baseY + wave * p.moveAmp;
            }
            p.dx = p.x - prevX;
            p.dy = p.y - prevY;

            // Damped landing dip animation
            if (Math.abs(p.dipY) > 0.01 || Math.abs(p.dipVel) > 0.01) {
                p.dipVel += (-180 * p.dipY - 18 * p.dipVel) * dt;
                p.dipY += p.dipVel * dt;
                if (Math.abs(p.dipY) < 0.03 && Math.abs(p.dipVel) < 0.05) {
                    p.dipY = 0;
                    p.dipVel = 0;
                }
            }
        }

        // Carry player if standing on a moving platform
        if (player.onGround && player.groundPlat) {
            player.x += player.groundPlat.dx;
            player.y += player.groundPlat.dy;
        }

        // 2. Timers & horizontal acceleration
        if (input.jumpBuffer > 0) input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (comboTimer > 0) {
            comboTimer -= dt;
            if (comboTimer <= 0) combo = 0;
        }

        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) {
            player.facing = dir;
            const accel = player.onGround ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
            // Snappier turnaround when reversing direction
            const boost = Math.sign(player.vx) === -dir ? 1.65 : 1;
            player.vx = clamp(player.vx + dir * accel * boost * dt, -PHYSICS.MOVE_SPEED, PHYSICS.MOVE_SPEED);
        } else {
            const decel = player.onGround ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
            if (Math.abs(player.vx) <= decel * dt) {
                player.vx = 0;
            } else {
                player.vx -= Math.sign(player.vx) * decel * dt;
            }
        }

        // 3. Jump execution (Coyote Time + Jump Buffer + Double Jump!)
        if (input.jumpBuffer > 0) {
            if (player.onGround || player.coyote > 0) {
                player.vy = PHYSICS.JUMP_SPEED;
                player.onGround = false;
                player.groundPlat = null;
                player.coyote = 0;
                input.jumpBuffer = 0;
                player.scaleX = 0.78;
                player.scaleY = 1.24;
                SoundFX.jump();
                spawnDust(player.x + player.w * 0.5, player.y + player.h, 6, 130);
            } else if (player.airJumps > 0) {
                player.vy = PHYSICS.DOUBLE_JUMP_SPEED;
                player.airJumps -= 1;
                input.jumpBuffer = 0;
                player.scaleX = 0.80;
                player.scaleY = 1.22;
                SoundFX.doubleJump();
                spawnRing(player.x + player.w * 0.5, player.y + player.h - 4, '#ffe588', 28);
                spawnParticles(player.x + player.w * 0.5, player.y + player.h - 4, '#fff2b2', 7, 115, 0.05);
            }
        }

        // 4. Gravity with apex hang-time and brisk descent
        let gravity = PHYSICS.GRAVITY;
        if (!player.onGround && Math.abs(player.vy) < PHYSICS.APEX_VY_THRESHOLD && input.jumpHeld) {
            gravity *= PHYSICS.APEX_GRAVITY_MULT;
        } else if (player.vy > 0) {
            gravity *= PHYSICS.FALL_GRAVITY_MULT;
        }
        player.vy = Math.min(PHYSICS.MAX_FALL_SPEED, player.vy + gravity * dt);

        // 5. Integrate position & resolve one-way platform landing
        const prevBottom = player.y + player.h;
        player.x = clamp(player.x + player.vx * dt, 0, level.width - player.w);
        player.y += player.vy * dt;

        const wasOnGround = player.onGround;
        const prevGroundPlat = player.groundPlat;
        const impactVy = player.vy;
        player.onGround = false;
        player.groundPlat = null;

        for (const p of level.platforms) {
            const prevPlatTop = p.y - p.dy;
            const currPlatTop = p.y;
            const horizOverlap = player.x + player.w - 3 > p.x && player.x + 3 < p.x + p.w;
            if (!horizOverlap) continue;

            const ridingThis = wasOnGround && prevGroundPlat === p && player.vy >= 0;
            const landingFromAir =
                player.vy >= Math.min(0, p.dy / dt) - 25 &&
                prevBottom <= prevPlatTop + 7 &&
                player.y + player.h >= currPlatTop - 1;

            if (ridingThis || landingFromAir) {
                player.y = currPlatTop - player.h;
                player.vy = 0;
                player.onGround = true;
                player.groundPlat = p;
                player.coyote = PHYSICS.COYOTE_TIME;
                player.airJumps = 1;

                if (!wasOnGround && impactVy > 130) {
                    const strength = clamp(impactVy / 650, 0.25, 1);
                    player.scaleX = 1 + 0.24 * strength;
                    player.scaleY = 1 - 0.22 * strength;
                    p.dipVel = (p.kind === 'cloud' ? 88 : 42) * strength;
                    spawnDust(player.x + player.w * 0.5, currPlatTop, 6, 130 * strength);
                }
                break;
            }
        }

        if (!player.onGround) {
            player.coyote = Math.max(0, player.coyote - dt);
        } else if (Math.abs(player.vx) > 90) {
            player.runCycle += dt * (Math.abs(player.vx) / 36);
            player.stepDustTimer -= dt;
            if (player.stepDustTimer <= 0) {
                player.stepDustTimer = 0.22;
                spawnDust(player.x + player.w * 0.5 - player.facing * 8, player.y + player.h, 2, 45);
            }
        } else {
            player.runCycle = 0;
        }

        // Squash/stretch spring recovery
        player.scaleX = lerp(player.scaleX, 1, Math.min(1, dt * 14));
        player.scaleY = lerp(player.scaleY, 1, Math.min(1, dt * 14));

        // 6. Abyss check
        if (player.y > WORLD_H + 85) {
            damagePlayer(true, 0);
            return;
        }

        // 7. Spring pads
        for (const s of level.springs) {
            if (s.compress > 0) s.compress = Math.max(0, s.compress - dt * 5.5);
            const sr = { x: s.x - 2, y: s.y - 4, w: s.w + 4, h: s.h + 6 };
            if (player.vy >= -40 && rectsOverlap(player, sr)) {
                player.vy = PHYSICS.SPRING_SPEED;
                player.onGround = false;
                player.groundPlat = null;
                player.coyote = 0;
                player.airJumps = 1;
                player.scaleX = 0.72;
                player.scaleY = 1.32;
                s.compress = 1;
                SoundFX.spring();
                addShake(3.5, 0.12);
                spawnRing(s.x + s.w * 0.5, s.y + 4, '#ffd966', 44);
                spawnParticles(s.x + s.w * 0.5, s.y, '#ffe699', 10, 175, 0.25);
            }
        }

        // 8. Checkpoint lantern activation (only when near the lantern, not falling under it)
        if (!level.checkpoint.activated) {
            const cp = level.checkpoint;
            const cpBox = { x: cp.x - 14, y: cp.y - 16, w: 54, h: 72 };
            if (rectsOverlap(player, cpBox)) {
                cp.activated = true;
                cp.litAnim = 1;
                player.spawnX = cp.spawnX;
                player.spawnY = cp.spawnY;
                SoundFX.checkpoint();
                spawnRing(cp.x + 12, cp.y + 12, '#ffe07d', 52);
                spawnParticles(cp.x + 12, cp.y + 10, '#ffe899', 16, 175, 0.15);
                addFloatText(cp.x + 12, cp.y - 12, tr('platformerCheckpoint', '检查点已激活', 'Checkpoint!'), '#fff1a8');
            }
        } else if (level.checkpoint.litAnim > 0) {
            level.checkpoint.litAnim = Math.max(0, level.checkpoint.litAnim - dt * 2);
        }

        // 9. Stars collection with rising combo
        const pCx = player.x + player.w * 0.5;
        const pCy = player.y + player.h * 0.5;
        for (const star of level.stars) {
            if (star.got) continue;
            const bobY = star.baseY + Math.sin(worldTime * 3.4 + star.phase) * 5;
            star.y = bobY;
            if (Math.hypot(pCx - star.x, pCy - bobY) < 30) {
                star.got = true;
                combo = Math.min(8, combo + 1);
                comboTimer = 2.4;
                const pts = 10 * combo;
                SoundFX.star(combo);
                spawnParticles(star.x, bobY, '#ffe473', 9, 135, 0.12);
                spawnRing(star.x, bobY, '#fff3b0', 22);
                addScore(pts, star.x, bobY - 12, combo > 1 ? `+${pts} ×${combo}` : `+${pts}`);
            }
        }

        // 10. Crystal thorn hazards (forgiving player-favoring hitbox)
        for (const hz of level.hazards) {
            const hitBox = { x: hz.x + 5, y: hz.y + 6, w: hz.w - 10, h: hz.h - 6 };
            if (rectsOverlap(player, hitBox)) {
                const knock = player.x + player.w * 0.5 < hz.x + hz.w * 0.5 ? -1 : 1;
                damagePlayer(false, knock);
                return;
            }
        }

        // 11. Patrolling critters (strictly bounded to host platform)
        for (const enemy of level.enemies) {
            if (enemy.dead) {
                if (enemy.squish > 0) enemy.squish = Math.max(0, enemy.squish - dt * 3.2);
                continue;
            }
            enemy.x += enemy.dir * enemy.speed * dt;
            enemy.walkPhase += dt * 7;
            if (enemy.x <= enemy.minX) {
                enemy.x = enemy.minX;
                enemy.dir = 1;
            } else if (enemy.x >= enemy.maxX) {
                enemy.x = enemy.maxX;
                enemy.dir = -1;
            }

            const er = { x: enemy.x + 2, y: enemy.y + 3, w: enemy.w - 4, h: enemy.h - 3 };
            if (rectsOverlap(player, er)) {
                const isStomp = player.vy >= -40 && prevBottom <= enemy.y + enemy.h * 0.68;
                if (isStomp) {
                    enemy.dead = true;
                    enemy.squish = 1;
                    player.vy = input.jumpHeld ? PHYSICS.STOMP_HOLD_BOUNCE : PHYSICS.STOMP_BOUNCE;
                    player.onGround = false;
                    player.groundPlat = null;
                    player.airJumps = 1;
                    player.scaleX = 1.24;
                    player.scaleY = 0.78;
                    hitstopTimer = PHYSICS.HITSTOP_TIME;
                    combo = Math.min(8, combo + 1);
                    comboTimer = 2.6;
                    const pts = 25 * combo;
                    SoundFX.stomp();
                    addShake(4.5, 0.14);
                    spawnRing(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, '#ffb899', 36);
                    spawnParticles(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, '#ff9876', 13, 185, 0.35);
                    addScore(pts, enemy.x + enemy.w * 0.5, enemy.y - 10, combo > 1 ? `+${pts} ×${combo}` : `+${pts}`);
                } else {
                    const knock = player.x + player.w * 0.5 < enemy.x + enemy.w * 0.5 ? -1 : 1;
                    damagePlayer(false, knock);
                    return;
                }
            }
        }

        // 12. Goal Beacon check
        const goalBox = { x: level.goal.x - 6, y: level.goal.y, w: level.goal.w + 12, h: level.goal.h };
        if (rectsOverlap(player, goalBox)) {
            levelClear = true;
            running = false;
            level.goal.litAnim = 1;
            const gotAll = level.stars.every(s => s.got);
            const clearBonus = 100 + (gotAll ? 100 : 0);
            if (levelIndex % 2 === 0 && lives < 5) {
                lives += 1;
            }
            SoundFX.clear();
            addShake(4, 0.2);
            spawnRing(level.goal.x + level.goal.w * 0.5, level.goal.y + 24, '#ffe885', 80);
            spawnParticles(level.goal.x + level.goal.w * 0.5, level.goal.y + 24, '#ffe066', 28, 250, 0.2);
            spawnParticles(level.goal.x + level.goal.w * 0.5, level.goal.y + 42, '#99f3ff', 18, 210, 0.18);
            const allTag = tr('platformerAllStars', '全收集', 'ALL');
            addScore(clearBonus, level.goal.x + 20, level.goal.y - 12, gotAll ? `+${clearBonus} ★${allTag}` : `+${clearBonus}`);
            updateButtons();
            updateStatus();

            nextLevelTimer = setTimeout(() => {
                levelIndex += 1;
                levelClear = false;
                loadStage(levelIndex);
                running = true;
                updateButtons();
                updateStatus();
            }, 1350);
            return;
        }

        // 13. Flowing scarf physics (4-node trailing chain)
        const anchorX = player.x + player.w * 0.5 - player.facing * 5;
        const anchorY = player.y + 17;
        player.scarf[0].x = anchorX;
        player.scarf[0].y = anchorY;
        const segLen = 6.5;
        for (let i = 1; i < player.scarf.length; i++) {
            const prevNode = player.scarf[i - 1];
            const node = player.scarf[i];
            const flutter = Math.sin(worldTime * 11 + i * 1.4) * (Math.abs(player.vx) > 40 ? 22 : 6);
            node.x += (-player.facing * 38 - player.vx * 0.08) * dt;
            node.y += (24 + flutter) * dt;
            const dx = node.x - prevNode.x;
            const dy = node.y - prevNode.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            if (dist > segLen) {
                node.x = prevNode.x + (dx / dist) * segLen;
                node.y = prevNode.y + (dy / dist) * segLen;
            }
        }

        // 14. Smooth camera with look-ahead
        const targetCamX = clamp(
            player.x - WORLD_W * 0.36 + player.facing * 64,
            0,
            Math.max(0, level.width - WORLD_W)
        );
        cameraX += (targetCamX - cameraX) * Math.min(1, dt * 6.5);
    }

    function updateVisualEffects(dt) {
        if (shakeTime > 0) {
            shakeTime = Math.max(0, shakeTime - dt);
            if (shakeTime === 0) shakeMag = 0;
        }

        player.blinkTimer -= dt;
        if (player.blinkTimer <= -0.14) {
            player.blinkTimer = 2.4 + Math.random() * 2.8;
        }

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.vy += PHYSICS.GRAVITY * p.grav * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            if (p.life <= 0) particles.splice(i, 1);
        }

        for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i];
            sw.life -= dt;
            const progress = 1 - Math.max(0, sw.life / sw.maxLife);
            sw.r = lerp(6, sw.maxR, 1 - Math.pow(1 - progress, 3));
            if (sw.life <= 0) shockwaves.splice(i, 1);
        }

        for (let i = floatTexts.length - 1; i >= 0; i--) {
            const ft = floatTexts[i];
            ft.y += ft.vy * dt;
            ft.vy *= Math.pow(0.25, dt);
            ft.life -= dt;
            if (ft.life <= 0) floatTexts.splice(i, 1);
        }

        for (const m of ambientMotes) {
            m.x += m.speedX * dt;
            m.y += (m.speedY + Math.sin(worldTime * 1.5 + m.phase) * 8) * dt;
            if (m.x < -10) m.x = WORLD_W + 10;
            if (m.y > WORLD_H + 10) m.y = -10;
            if (m.y < -10) m.y = WORLD_H + 10;
        }
    }

    // =========================================================================
    // 8. Storybook Illustrated 2D Canvas Renderer
    // =========================================================================
    function drawCloudShape(x, y, scale, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 10, 20, 0, Math.PI * 2);
        ctx.arc(24, 2, 28, 0, Math.PI * 2);
        ctx.arc(54, 8, 22, 0, Math.PI * 2);
        ctx.arc(74, 15, 15, 0, Math.PI * 2);
        ctx.roundRect(-16, 10, 102, 20, 10);
        ctx.fill();
        ctx.restore();
    }

    function drawTiledMountains(parallax, baseY, color, seedOffset, jagged) {
        const tileW = 480;
        const offset = -((cameraX * parallax) % tileW);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(offset - tileW, WORLD_H);
        for (let tx = offset - tileW; tx <= WORLD_W + tileW; tx += tileW) {
            if (jagged) {
                ctx.lineTo(tx, baseY);
                ctx.lineTo(tx + 95, baseY - 125);
                ctx.lineTo(tx + 175, baseY - 45);
                ctx.lineTo(tx + 285, baseY - 155);
                ctx.lineTo(tx + 380, baseY - 60);
                ctx.lineTo(tx + 435, baseY - 95);
                ctx.lineTo(tx + tileW, baseY);
            } else {
                ctx.lineTo(tx, baseY);
                ctx.quadraticCurveTo(tx + 120, baseY - 110 - seedOffset, tx + 240, baseY - 10);
                ctx.quadraticCurveTo(tx + 360, baseY - 125 + seedOffset, tx + tileW, baseY);
            }
        }
        ctx.lineTo(WORLD_W + tileW, WORLD_H);
        ctx.closePath();
        ctx.fill();
    }

    function drawBackground(biome) {
        // 1. Atmospheric multi-stop sky
        const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
        sky.addColorStop(0, biome.skyTop);
        sky.addColorStop(0.58, biome.skyMid);
        sky.addColorStop(1, biome.skyBot);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);

        // 2. Twinkling stars & aurora for twilight/night biomes
        if (biome.type === 'aurora' || biome.type === 'ruins') {
            for (let i = 0; i < 42; i++) {
                const sx = ((i * 193 + 47) % WORLD_W);
                const sy = ((i * 97 + 23) % 240);
                const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(worldTime * 1.4 + i * 0.9));
                ctx.fillStyle = `rgba(255, 250, 235, ${twinkle * 0.75})`;
                ctx.beginPath();
                ctx.arc(sx, sy, (i % 3 === 0) ? 1.8 : 1.1, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        if (biome.type === 'aurora') {
            ctx.save();
            for (let band = 0; band < 2; band++) {
                const grad = ctx.createLinearGradient(0, 50 + band * 40, 0, 220 + band * 35);
                grad.addColorStop(0, 'rgba(92, 245, 206, 0)');
                grad.addColorStop(0.45, band === 0 ? 'rgba(92, 245, 206, 0.18)' : 'rgba(148, 130, 255, 0.16)');
                grad.addColorStop(1, 'rgba(92, 245, 206, 0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.moveTo(0, 260);
                for (let x = 0; x <= WORLD_W; x += 40) {
                    const wave = Math.sin(x * 0.008 + worldTime * (0.55 + band * 0.2) + band * 2) * 28;
                    ctx.lineTo(x, 110 + band * 36 + wave);
                }
                ctx.lineTo(WORLD_W, 260);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }

        // 3. Sun or Crescent Moon
        const celestialX = WORLD_W - 145 - (cameraX * 0.03) % 90;
        const celestialY = biome.type === 'canyon' ? 168 : 102;
        ctx.fillStyle = biome.sunHalo;
        ctx.beginPath();
        ctx.arc(celestialX, celestialY, 68, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = biome.sunColor;
        ctx.beginPath();
        ctx.arc(celestialX, celestialY, 34, 0, Math.PI * 2);
        ctx.fill();
        if (biome.type === 'ruins') {
            ctx.fillStyle = biome.skyTop;
            ctx.beginPath();
            ctx.arc(celestialX + 12, celestialY - 6, 28, 0, Math.PI * 2);
            ctx.fill();
        }

        // 4. Infinitely tiled parallax clouds
        const cloudWrap = 1280;
        for (let i = 0; i < 6; i++) {
            const rawX = (i * 220 + 60 - cameraX * 0.12 - worldTime * 6) % cloudWrap;
            const cx = rawX < -140 ? rawX + cloudWrap : rawX;
            const cy = 62 + (i % 3) * 44;
            const sc = 0.58 + (i % 3) * 0.18;
            drawCloudShape(cx, cy, sc, biome.cloudColor);
        }

        // 5. Infinitely tiled distant mountains & rolling hills (NEVER cuts off!)
        drawTiledMountains(0.16, 445, biome.farMountain, 15, biome.type === 'aurora' || biome.type === 'canyon');
        drawTiledMountains(0.32, 485, biome.midHills, -10, biome.type === 'canyon');
        drawTiledMountains(0.5, 520, biome.nearHills, 12, false);

        // 6. Ambient atmospheric motes (pollen / embers / snowflakes / fireflies)
        ctx.fillStyle = biome.moteColor;
        for (const m of ambientMotes) {
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawPlatform(p, biome) {
        const y = p.y + p.dipY;
        const x = p.x;
        const w = p.w;
        const h = p.h;

        // Moving ferry dashed guide rail
        if (p.kind === 'moving') {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 7]);
            ctx.beginPath();
            if (p.moveAxis === 'x') {
                ctx.moveTo(p.baseX - p.moveAmp + w * 0.5, p.baseY + h * 0.5);
                ctx.lineTo(p.baseX + p.moveAmp + w * 0.5, p.baseY + h * 0.5);
            } else {
                ctx.moveTo(p.baseX + w * 0.5, p.baseY - p.moveAmp + h * 0.5);
                ctx.lineTo(p.baseX + w * 0.5, p.baseY + p.moveAmp + h * 0.5);
            }
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }

        if (p.kind === 'cloud') {
            const grad = ctx.createLinearGradient(x, y, x, y + h + 8);
            grad.addColorStop(0, biome.cloudTop);
            grad.addColorStop(1, biome.cloudBot);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, 10);
            ctx.fill();
            // Puffy cloud bumps underneath
            const puffs = Math.max(3, Math.floor(w / 28));
            for (let i = 0; i < puffs; i++) {
                const px = x + 14 + (i * (w - 28)) / Math.max(1, puffs - 1);
                ctx.beginPath();
                ctx.arc(px, y + h - 3, 10 + (i % 2) * 2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.beginPath();
            ctx.roundRect(x + 6, y + 2, w - 12, 4, 2);
            ctx.fill();
            return;
        }

        if (p.kind === 'moving') {
            // Sky-ferry floating stone with glowing underside crystal
            const grad = ctx.createLinearGradient(x, y, x, y + h);
            grad.addColorStop(0, biome.ferryTop);
            grad.addColorStop(1, biome.ferryBot);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, 8);
            ctx.fill();

            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.beginPath();
            ctx.roundRect(x + 6, y + 3, w - 12, 4, 2);
            ctx.fill();

            // Glowing propulsion crystal
            const pulse = 0.7 + 0.3 * Math.sin(worldTime * 6 + p.movePhase);
            ctx.fillStyle = biome.ferryGlow;
            ctx.globalAlpha = pulse;
            ctx.beginPath();
            ctx.moveTo(x + w * 0.5 - 10, y + h);
            ctx.lineTo(x + w * 0.5, y + h + 11);
            ctx.lineTo(x + w * 0.5 + 10, y + h);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
            return;
        }

        // Standard stone / ground terrace with organic bevel, highlights & detail
        const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
        bodyGrad.addColorStop(0, biome.platBodyTop);
        bodyGrad.addColorStop(1, biome.platBodyBot);
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(x, y + 5, w, h - 5, [4, 4, 10, 10]);
        ctx.fill();

        // Subtle carved stone joints
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        for (let sx = x + 28; sx < x + w - 20; sx += 44) {
            ctx.fillRect(sx, y + 11, 2, Math.min(12, h - 14));
        }

        // Lush / snowy / sandstone top cap
        ctx.fillStyle = biome.platCap;
        ctx.beginPath();
        ctx.roundRect(x - 2, y, w + 4, 9, [7, 7, 4, 4]);
        ctx.fill();

        // Rim highlight
        ctx.fillStyle = biome.platCapHighlight;
        ctx.beginPath();
        ctx.roundRect(x + 4, y + 1.5, w - 8, 3, 2);
        ctx.fill();

        // Under-cap trim notches
        ctx.fillStyle = biome.platTrim;
        for (let tx = x + 10; tx < x + w - 14; tx += 22) {
            ctx.beginPath();
            ctx.arc(tx, y + 9, 4, 0, Math.PI);
            ctx.fill();
        }

        // Tiny grass tufts / frost crystals on top edge
        if (biome.type === 'meadow' && w >= 120) {
            ctx.strokeStyle = biome.platCapHighlight;
            ctx.lineWidth = 1.6;
            const tufts = Math.floor(w / 58);
            for (let i = 1; i <= tufts; i++) {
                const gx = x + (i * w) / (tufts + 1);
                ctx.beginPath();
                ctx.moveTo(gx, y);
                ctx.lineTo(gx - 3, y - 5);
                ctx.moveTo(gx, y);
                ctx.lineTo(gx + 3, y - 6);
                ctx.stroke();
            }
        }
    }

    function drawSpring(s) {
        const comp = s.compress * 6;
        const baseY = s.y + s.h;
        const topY = s.y + comp;
        const cx = s.x + s.w * 0.5;

        // Metal base
        ctx.fillStyle = '#536273';
        ctx.beginPath();
        ctx.roundRect(s.x + 2, baseY - 5, s.w - 4, 5, 2);
        ctx.fill();

        // Coiled spring zig-zag
        ctx.strokeStyle = '#ffd666';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx - 8, baseY - 4);
        ctx.lineTo(cx + 8, lerp(baseY - 4, topY + 5, 0.35));
        ctx.lineTo(cx - 8, lerp(baseY - 4, topY + 5, 0.72));
        ctx.lineTo(cx + 7, topY + 5);
        ctx.stroke();

        // Bouncy glowing top pad
        const padGrad = ctx.createLinearGradient(s.x, topY, s.x, topY + 7);
        padGrad.addColorStop(0, '#ff9f43');
        padGrad.addColorStop(1, '#e15f41');
        ctx.fillStyle = padGrad;
        ctx.beginPath();
        ctx.roundRect(s.x - 1, topY, s.w + 2, 7, 4);
        ctx.fill();
        ctx.fillStyle = '#fff2cc';
        ctx.fillRect(s.x + 5, topY + 1.5, s.w - 10, 2);
    }

    function drawHazard(hz, biome) {
        const spikes = 3;
        const sw = hz.w / spikes;
        for (let i = 0; i < spikes; i++) {
            const sx = hz.x + i * sw;
            ctx.fillStyle = biome.thornColor;
            ctx.beginPath();
            ctx.moveTo(sx + 1, hz.y + hz.h);
            ctx.lineTo(sx + sw * 0.5, hz.y);
            ctx.lineTo(sx + sw - 1, hz.y + hz.h);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = biome.thornRim;
            ctx.beginPath();
            ctx.moveTo(sx + sw * 0.5, hz.y + 1);
            ctx.lineTo(sx + sw * 0.5 - 2.5, hz.y + hz.h - 2);
            ctx.lineTo(sx + sw * 0.5 + 1, hz.y + hz.h - 2);
            ctx.closePath();
            ctx.fill();
        }
    }

    function drawStar(star) {
        const y = star.baseY + Math.sin(worldTime * 3.4 + star.phase) * 5;
        const pulse = 1 + 0.1 * Math.sin(worldTime * 5 + star.phase);

        ctx.save();
        ctx.translate(star.x, y);

        // Soft golden halo
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 20 * pulse);
        halo.addColorStop(0, 'rgba(255, 232, 118, 0.52)');
        halo.addColorStop(1, 'rgba(255, 232, 118, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 20 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // 5-pointed star with inner glint
        ctx.rotate(Math.sin(worldTime * 2 + star.phase) * 0.16);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = '#ffd94a';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 5;
            const r = i % 2 ? 5.2 : 12.2;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff9d6';
        ctx.beginPath();
        ctx.arc(-2, -2, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawEnemy(e) {
        if (e.dead && e.squish <= 0) return;
        const w = e.w;
        const h = e.h;
        const cx = e.x + w * 0.5;
        const bottom = e.y + h;

        ctx.save();
        ctx.translate(cx, bottom);
        if (e.dead) {
            ctx.scale(1.45, 0.25 * e.squish);
            ctx.globalAlpha = e.squish;
        } else {
            const hop = Math.abs(Math.sin(e.walkPhase)) * 2.5;
            const sq = 1 + Math.sin(e.walkPhase * 2) * 0.06;
            ctx.translate(0, -hop);
            ctx.scale(sq, 1 / sq);
        }

        // Tiny feet
        const footShift = Math.sin(e.walkPhase) * 3;
        ctx.fillStyle = '#3b242c';
        ctx.beginPath();
        ctx.ellipse(-7 + footShift, -2, 5, 3, 0, 0, Math.PI * 2);
        ctx.ellipse(7 - footShift, -2, 5, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Round critter shell
        const bodyGrad = ctx.createLinearGradient(0, -h, 0, 0);
        bodyGrad.addColorStop(0, '#e06354');
        bodyGrad.addColorStop(1, '#a63434');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(-w * 0.5, -h + 2, w, h - 4, [13, 13, 8, 8]);
        ctx.fill();

        // Cute crest horns
        ctx.fillStyle = '#ffd18c';
        ctx.beginPath();
        ctx.moveTo(-9, -h + 4);
        ctx.lineTo(-12, -h - 3);
        ctx.lineTo(-4, -h + 2);
        ctx.moveTo(9, -h + 4);
        ctx.lineTo(12, -h - 3);
        ctx.lineTo(4, -h + 2);
        ctx.fill();

        // Expressive eyes looking in patrol direction
        const look = e.dir * 2.2;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-5 + look, -14, 4.2, 0, Math.PI * 2);
        ctx.arc(5 + look, -14, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e272e';
        ctx.beginPath();
        ctx.arc(-5 + look * 1.4, -14, 2, 0, Math.PI * 2);
        ctx.arc(5 + look * 1.4, -14, 2, 0, Math.PI * 2);
        ctx.fill();

        // Furrowed eyebrows
        ctx.strokeStyle = '#5e1a1a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-9 + look, -19);
        ctx.lineTo(-2 + look, -17);
        ctx.moveTo(9 + look, -19);
        ctx.lineTo(2 + look, -17);
        ctx.stroke();

        ctx.restore();
    }

    function drawCheckpoint(cp) {
        const x = cp.x;
        const y = cp.y;
        // Post
        ctx.fillStyle = '#5c5368';
        ctx.beginPath();
        ctx.roundRect(x + 9, y + 12, 6, 44, 3);
        ctx.fill();
        // Base plinth
        ctx.fillStyle = '#40394a';
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 50, 20, 6, 3);
        ctx.fill();

        // Pennant flag when lit
        if (cp.activated) {
            const wave = Math.sin(worldTime * 6) * 3;
            ctx.fillStyle = '#ff8c66';
            ctx.beginPath();
            ctx.moveTo(x + 15, y + 18);
            ctx.lineTo(x + 38, y + 24 + wave);
            ctx.lineTo(x + 15, y + 32);
            ctx.closePath();
            ctx.fill();
        }

        // Lantern crystal
        if (cp.activated) {
            const glow = ctx.createRadialGradient(x + 12, y + 10, 2, x + 12, y + 10, 26);
            glow.addColorStop(0, 'rgba(255, 232, 130, 0.75)');
            glow.addColorStop(1, 'rgba(255, 232, 130, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x + 12, y + 10, 26, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = cp.activated ? '#ffe57f' : '#8b95a5';
        ctx.beginPath();
        ctx.moveTo(x + 12, y);
        ctx.lineTo(x + 21, y + 10);
        ctx.lineTo(x + 12, y + 20);
        ctx.lineTo(x + 3, y + 10);
        ctx.closePath();
        ctx.fill();
    }

    function drawGoalBeacon(goal) {
        const cx = goal.x + goal.w * 0.5;
        const bottom = goal.y + goal.h;

        // Vertical skyward light beam
        const beamGrad = ctx.createLinearGradient(cx, goal.y - 120, cx, bottom);
        beamGrad.addColorStop(0, 'rgba(255, 236, 153, 0)');
        beamGrad.addColorStop(0.6, levelClear ? 'rgba(255, 236, 153, 0.42)' : 'rgba(255, 236, 153, 0.16)');
        beamGrad.addColorStop(1, 'rgba(255, 236, 153, 0.04)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(cx - 22, goal.y - 120, 44, goal.h + 120);

        // Stepped stone pedestal
        ctx.fillStyle = '#48566a';
        ctx.beginPath();
        ctx.roundRect(cx - 24, bottom - 12, 48, 12, 4);
        ctx.fill();
        ctx.fillStyle = '#62738c';
        ctx.beginPath();
        ctx.roundRect(cx - 17, bottom - 22, 34, 10, 3);
        ctx.fill();

        // Golden spire pillar
        const pillarGrad = ctx.createLinearGradient(cx - 7, 0, cx + 7, 0);
        pillarGrad.addColorStop(0, '#c89b3c');
        pillarGrad.addColorStop(0.45, '#ffe58f');
        pillarGrad.addColorStop(1, '#9f7222');
        ctx.fillStyle = pillarGrad;
        ctx.beginPath();
        ctx.roundRect(cx - 6, goal.y + 28, 12, goal.h - 48, 4);
        ctx.fill();

        // Floating crystalline beacon star at top
        const bob = Math.sin(worldTime * 3.5) * 4;
        const topY = goal.y + 18 + bob;
        const halo = ctx.createRadialGradient(cx, topY, 3, cx, topY, 36);
        halo.addColorStop(0, 'rgba(255, 240, 165, 0.85)');
        halo.addColorStop(0.5, 'rgba(130, 235, 255, 0.25)');
        halo.addColorStop(1, 'rgba(255, 240, 165, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, topY, 36, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(cx, topY);
        ctx.rotate(worldTime * 0.9);
        ctx.fillStyle = '#fff4b8';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const r = i % 2 === 0 ? 17 : 7;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawPlayer() {
        // Invulnerability blink
        if (player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0) {
            return;
        }

        // 1. Flowing Star-Scarf (drawn in world coordinates behind character)
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(player.scarf[0].x, player.scarf[0].y);
        for (let i = 1; i < player.scarf.length; i++) {
            ctx.lineTo(player.scarf[i].x, player.scarf[i].y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        // 2. Expressive Runner Body ("Luma") with Squash & Stretch
        const cx = player.x + player.w * 0.5;
        const bottom = player.y + player.h;
        const tilt = clamp(player.vx / PHYSICS.MOVE_SPEED, -1, 1) * 0.08;

        ctx.save();
        ctx.translate(cx, bottom);
        ctx.rotate(tilt);
        ctx.scale(player.scaleX * player.facing, player.scaleY);

        // Animated boots / feet
        const stride = player.onGround ? Math.sin(player.runCycle * 2) * 5.5 : (player.vy < 0 ? -3 : 3);
        ctx.fillStyle = '#253244';
        ctx.beginPath();
        ctx.roundRect(-9 + stride, -7, 8, 7, 3);
        ctx.roundRect(1 - stride, -7, 8, 7, 3);
        ctx.fill();

        // Explorer cloak / tunic
        const cloakGrad = ctx.createLinearGradient(0, -24, 0, -5);
        cloakGrad.addColorStop(0, '#3a5985');
        cloakGrad.addColorStop(1, '#253957');
        ctx.fillStyle = cloakGrad;
        ctx.beginPath();
        ctx.roundRect(-11, -24, 22, 19, [8, 8, 5, 5]);
        ctx.fill();

        // Gold star emblem on tunic
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(2, -14, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Scarf collar
        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath();
        ctx.roundRect(-11, -25, 22, 5, 2.5);
        ctx.fill();

        // Head + warm explorer hood
        ctx.fillStyle = '#fce0bd';
        ctx.beginPath();
        ctx.roundRect(-10, -37, 20, 14, 7);
        ctx.fill();

        // Adventurer cap / hood with tiny visor
        ctx.fillStyle = '#2f4b73';
        ctx.beginPath();
        ctx.arc(0, -33, 11.5, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(-2, -35, 14, 4, 2);
        ctx.fill();

        // Expressive eyes (blink periodically!)
        const isBlinking = player.blinkTimer < 0;
        ctx.fillStyle = '#1b2636';
        if (isBlinking) {
            ctx.fillRect(1, -30, 4, 1.5);
            ctx.fillRect(6, -30, 3, 1.5);
        } else {
            ctx.beginPath();
            ctx.arc(3, -30, 2.1, 0, Math.PI * 2);
            ctx.arc(8, -30, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(3.4, -31.2, 1, 1);
            ctx.fillRect(8.3, -31.2, 0.9, 0.9);
        }

        // Subtle air-jump halo indicator when airborne and double-jump is ready
        if (!player.onGround && player.airJumps > 0) {
            ctx.strokeStyle = 'rgba(255, 232, 133, 0.65)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(0, -41, 7, 2.4, 0, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }

    function drawProgressBar() {
        const barW = 240;
        const barH = 6;
        const bx = (WORLD_W - barW) * 0.5;
        const by = 16;

        ctx.save();
        // Pill backdrop
        ctx.fillStyle = 'rgba(15, 23, 42, 0.44)';
        ctx.beginPath();
        ctx.roundRect(bx - 14, by - 7, barW + 28, 20, 10);
        ctx.fill();

        // Track
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, barH, 3);
        ctx.fill();

        // Progress fill
        const maxX = Math.max(1, level.goal.x - level.spawn.x);
        const prog = clamp((player.x - level.spawn.x) / maxX, 0, 1);
        ctx.fillStyle = '#ffd966';
        ctx.beginPath();
        ctx.roundRect(bx, by, barW * prog, barH, 3);
        ctx.fill();

        // Checkpoint pip
        const cpProg = clamp((level.checkpoint.x - level.spawn.x) / maxX, 0.1, 0.9);
        ctx.fillStyle = level.checkpoint.activated ? '#ffe066' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(bx + barW * cpProg, by + barH * 0.5, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Goal star pip
        ctx.fillStyle = '#fff1a8';
        ctx.beginPath();
        ctx.arc(bx + barW, by + barH * 0.5, 5, 0, Math.PI * 2);
        ctx.fill();

        // Player dot
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx + barW * prog, by + barH * 0.5, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Active combo pill
        if (combo > 1 && comboTimer > 0) {
            ctx.fillStyle = 'rgba(255, 217, 102, 0.92)';
            ctx.font = '800 13px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const comboLabel = formatStr(tr('platformerCombo', '连击 ×{combo}', 'COMBO ×{combo}'), { combo });
            ctx.fillText(comboLabel, bx + barW + 22, by + 3);
        }

        ctx.restore();
    }

    function drawOverlayBanner(title, subtitle) {
        ctx.save();
        ctx.fillStyle = 'rgba(13, 21, 36, 0.34)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);

        const cardW = 460;
        const cardH = 112;
        const cx = (WORLD_W - cardW) * 0.5;
        const cy = (WORLD_H - cardH) * 0.5 - 12;

        ctx.fillStyle = 'rgba(18, 28, 46, 0.84)';
        ctx.strokeStyle = 'rgba(255, 230, 153, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardW, cardH, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fffaf0';
        ctx.font = '800 26px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, WORLD_W * 0.5, cy + 40);

        ctx.fillStyle = '#d7e3f4';
        ctx.font = '600 15px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
        ctx.fillText(subtitle, WORLD_W * 0.5, cy + 78);
        ctx.restore();
    }

    function draw() {
        if (!level) return;
        const biome = BIOMES[level.theme % BIOMES.length];

        ctx.save();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

        // Apply subtle camera screen-shake
        if (shakeTime > 0) {
            const ox = (Math.random() - 0.5) * 2 * shakeMag;
            const oy = (Math.random() - 0.5) * 2 * shakeMag;
            ctx.translate(ox, oy);
        }

        drawBackground(biome);

        // World-space layers
        ctx.save();
        ctx.translate(-Math.round(cameraX), 0);

        // Platforms (cull off-screen for steady 60fps+)
        for (const p of level.platforms) {
            if (p.x + p.w < cameraX - 80 || p.x > cameraX + WORLD_W + 80) continue;
            drawPlatform(p, biome);
        }

        for (const s of level.springs) drawSpring(s);
        for (const hz of level.hazards) drawHazard(hz, biome);

        drawCheckpoint(level.checkpoint);
        drawGoalBeacon(level.goal);

        for (const star of level.stars) {
            if (!star.got && star.x > cameraX - 40 && star.x < cameraX + WORLD_W + 40) {
                drawStar(star);
            }
        }

        for (const e of level.enemies) drawEnemy(e);

        // Shockwaves
        for (const sw of shockwaves) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
            ctx.strokeStyle = sw.color;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // Particles
        for (const pt of particles) {
            ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        drawPlayer();

        // Floating score/status popups
        for (const ft of floatTexts) {
            ctx.save();
            ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
            ctx.font = '800 15px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
            ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.restore();
        }

        ctx.restore(); // end world transform

        // Top progress tracker
        drawProgressBar();

        // State banners
        if (!running && !finished && !levelClear) {
            drawOverlayBanner(
                tr('platformerTitle', '星光冲刺', 'Starbound Sprint'),
                tr('platformerStartPrompt', '按空格 / 方向键，或点击画面出发', 'Press Space / Arrows or tap canvas to begin')
            );
        } else if (paused) {
            drawOverlayBanner(
                tr('pausedStatus', '已暂停', 'Paused'),
                tr('platformerPausedPrompt', '已暂停 · 按 P 或点击继续', 'Paused · Press P or Resume to continue')
            );
        } else if (levelClear) {
            drawOverlayBanner(
                tr('platformerWin', '抵达星光信标！', 'Beacon reached!'),
                tr('platformerLevelClear', '信标已点亮！即将进入下一关…', 'Beacon lit! Next stage incoming…')
            );
        } else if (finished) {
            drawOverlayBanner(
                tr('gameOver', '游戏结束', 'Game Over'),
                tr('platformerGameOverPrompt', '按回车或点击“新游戏”重新出发', 'Press Enter or New Game to try again')
            );
        }

        ctx.restore();
    }

    // =========================================================================
    // 9. Main Loop & Input Bindings (Keyboard + Multi-Touch + Pointer)
    // =========================================================================
    function syncDirectionInput() {
        input.left = keyMap.has('ArrowLeft') || keyMap.has('KeyA') || Boolean(touchLeftBtn && touchLeftBtn.classList.contains('active'));
        input.right = keyMap.has('ArrowRight') || keyMap.has('KeyD') || Boolean(touchRightBtn && touchRightBtn.classList.contains('active'));
    }

    function frame(ts) {
        if (!lastFrameTs) lastFrameTs = ts;
        const rawDt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000));
        lastFrameTs = ts;

        if (running && !paused && !finished && !levelClear) {
            if (hitstopTimer > 0) {
                hitstopTimer = Math.max(0, hitstopTimer - rawDt);
            } else {
                accumulator += rawDt;
                while (accumulator >= FIXED_DT) {
                    stepPhysics(FIXED_DT);
                    accumulator -= FIXED_DT;
                    if (!running || finished || levelClear) {
                        accumulator = 0;
                        break;
                    }
                }
            }
        } else {
            // Keep gentle ambient world animation running when idle/ready
            worldTime += rawDt * 0.65;
        }

        updateVisualEffects(rawDt);
        draw();
        requestAnimationFrame(frame);
    }

    startBtn.addEventListener('click', startOrTogglePause);
    newBtn.addEventListener('click', () => newGame(false));
    if (muteBtn) {
        muteBtn.addEventListener('click', () => {
            SoundFX.toggleMute();
            updateButtons();
        });
    }

    window.addEventListener('keydown', (e) => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', 'KeyW', 'KeyA', 'KeyD'].includes(e.code)) {
            e.preventDefault();
            if (!e.repeat) {
                keyMap.add(e.code);
                syncDirectionInput();
                if (!running && !finished && !levelClear && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) {
                    running = true;
                    paused = false;
                    updateButtons();
                    updateStatus();
                }
                if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
                    triggerJumpPress();
                }
            }
        } else if ((e.key === 'p' || e.key === 'P') && !e.repeat) {
            if (running && !finished && !levelClear) {
                paused = !paused;
                updateButtons();
                updateStatus();
            }
        } else if (e.key === 'Enter' && finished) {
            e.preventDefault();
            newGame(true);
        } else if ((e.key === 'r' || e.key === 'R') && !e.repeat && !e.ctrlKey && !e.metaKey) {
            newGame(true);
        }
    });

    window.addEventListener('keyup', (e) => {
        keyMap.delete(e.code);
        syncDirectionInput();
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            triggerJumpRelease();
        }
    });

    window.addEventListener('blur', () => {
        keyMap.clear();
        input.left = false;
        input.right = false;
        input.jumpHeld = false;
        if (touchLeftBtn) touchLeftBtn.classList.remove('active');
        if (touchRightBtn) touchRightBtn.classList.remove('active');
        if (touchJumpBtn) touchJumpBtn.classList.remove('active');
    });

    canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (finished) {
            newGame(true);
        } else if (!running) {
            startOrTogglePause();
        } else if (paused) {
            startOrTogglePause();
        } else {
            triggerJumpPress();
        }
    });

    canvas.addEventListener('pointerup', () => {
        triggerJumpRelease();
    });

    function bindHoldButton(btn, onPress, onRelease) {
        if (!btn) return;
        const press = (e) => {
            e.preventDefault();
            btn.classList.add('active');
            onPress();
        };
        const release = (e) => {
            if (e) e.preventDefault();
            if (!btn.classList.contains('active')) return;
            btn.classList.remove('active');
            onRelease();
        };
        btn.addEventListener('pointerdown', press);
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('pointerleave', release);
    }

    bindHoldButton(touchLeftBtn, () => {
        if (!running && !finished && !levelClear) startOrTogglePause();
        syncDirectionInput();
    }, syncDirectionInput);

    bindHoldButton(touchRightBtn, () => {
        if (!running && !finished && !levelClear) startOrTogglePause();
        syncDirectionInput();
    }, syncDirectionInput);

    bindHoldButton(touchJumpBtn, triggerJumpPress, triggerJumpRelease);

    document.addEventListener('languageChanged', () => {
        updateHud(true);
        updateButtons();
        updateStatus();
        draw();
    });

    initAmbientMotes();
    newGame(false);
    requestAnimationFrame(frame);
})(typeof window !== 'undefined' ? window : globalThis);
