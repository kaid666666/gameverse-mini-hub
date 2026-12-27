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
        GLIDE_FALL_SPEED: 165,
        MOVE_SPEED: 295,
        GROUND_ACCEL: 2450,
        GROUND_DECEL: 2700,
        AIR_ACCEL: 1950,
        AIR_DECEL: 850,
        JUMP_SPEED: -610,
        DOUBLE_JUMP_SPEED: -535,
        SPRING_SPEED: -820,
        STOMP_BOUNCE: -485,
        STOMP_HOLD_BOUNCE: -620,
        DASH_SPEED: 650,
        DASH_DURATION: 0.145,
        DASH_COOLDOWN: 0.52,
        COYOTE_TIME: 0.13,
        JUMP_BUFFER: 0.13,
        INVULN_TIME: 1.4,
        HITSTOP_TIME: 0.042,
        PLAYER_W: 28,
        PLAYER_H: 38
    };

    const BEST_KEY = 'platformerBestScore';
    const MUTE_KEY = 'platformerMuted';
    const CODEX_KEY = 'platformerRelicCodex';
    const BEST_STAGE_KEY = 'platformerBestStage';

    // =========================================================================
    // 2. Relics, Power-ups, Weather Mutators & 5 Atmospheric Biomes
    // =========================================================================
    const RELIC_POOL = [
        {
            id: 'extraJump',
            icon: '✦',
            nameZh: '青云之羽',
            nameEn: 'Cloud Plume',
            descZh: '空中跳跃次数永久 +1，轻松探索高空秘境。',
            descEn: '+1 permanent mid-air jump for soaring routes.',
            tagZh: '机动强化',
            tagEn: 'MOBILITY'
        },
        {
            id: 'fastDash',
            icon: '⚡',
            nameZh: '雷光印记',
            nameEn: 'Volt Crest',
            descZh: '星光冲刺冷却缩短 35%，冲刺速度与距离显著提升。',
            descEn: '35% shorter Star-Dash cooldown with longer burst.',
            tagZh: '冲刺核心',
            tagEn: 'DASH'
        },
        {
            id: 'magnetAura',
            icon: '◎',
            nameZh: '聚星罗盘',
            nameEn: 'Star Compass',
            descZh: '永久开启 145px 吸星磁场，沿途星光自动飞向身旁。',
            descEn: 'Permanent 145px passive star magnet aura.',
            tagZh: '探索收集',
            tagEn: 'MAGNET'
        },
        {
            id: 'stageShield',
            icon: '◈',
            nameZh: '星穹护符',
            nameEn: 'Aegis Charm',
            descZh: '立即获得星穹护盾，且此后每进入新一关自动刷新。',
            descEn: 'Gain a Shield now and refresh it every new stage.',
            tagZh: '容错守护',
            tagEn: 'SHIELD'
        },
        {
            id: 'glideCape',
            icon: '❖',
            nameZh: '御风披风',
            nameEn: 'Zephyr Cloak',
            descZh: '下落时长按跳跃即可御风滑翔，精准控落绝不失误。',
            descEn: 'Hold Jump while falling to glide softly through the air.',
            tagZh: '御风操控',
            tagEn: 'GLIDE'
        },
        {
            id: 'comboCore',
            icon: '★',
            nameZh: '连星棱镜',
            nameEn: 'Prism Core',
            descZh: '连击持续时间 +1.6 秒，所有星光与破敌得分 +35%。',
            descEn: '+1.6s combo window and +35% bonus on all points.',
            tagZh: '高分连击',
            tagEn: 'SCORE'
        },
        {
            id: 'vitalHeart',
            icon: '♥',
            nameZh: '星露心泉',
            nameEn: 'Starlight Heart',
            descZh: '立即恢复 1 颗生命并提升生命上限，走得更远。',
            descEn: 'Heal +1 Heart immediately and raise max vitality.',
            tagZh: '生命续航',
            tagEn: 'VITALITY'
        },
        {
            id: 'crystalEcho',
            icon: '✧',
            nameZh: '星晶共鸣',
            nameEn: 'Crystal Echo',
            descZh: '踩踏或冲刺击败怪物时，额外迸发 3 颗追踪星光！',
            descEn: 'Defeating enemies bursts 3 homing bonus stars!',
            tagZh: '破敌爆发',
            tagEn: 'BURST'
        }
    ];

    const WEATHERS = [
        { id: 'clear', nameZh: '静谧清晓', nameEn: 'Clear Dawn', gravMult: 1.0, speedMult: 1.0, badgeColor: '#146654' },
        { id: 'tailwind', nameZh: '晴空顺风', nameEn: 'Tailwind', gravMult: 1.0, speedMult: 1.11, badgeColor: '#d66822' },
        { id: 'meteor', nameZh: '流星雨夜', nameEn: 'Meteor Shower', gravMult: 0.98, speedMult: 1.02, badgeColor: '#7a52d4' },
        { id: 'lunar', nameZh: '低重星域', nameEn: 'Lunar Drift', gravMult: 0.86, speedMult: 1.0, badgeColor: '#257bb8' },
        { id: 'vault', nameZh: '秘宝星潮', nameEn: 'Gilded Vault', gravMult: 1.0, speedMult: 1.04, badgeColor: '#b07d24' }
    ];

    const POWERUP_META = {
        magnet: { nameZh: '星磁光环', nameEn: 'Star Magnet', color: '#5ce1e6', dur: 10 },
        shield: { nameZh: '星穹护盾', nameEn: 'Aegis Shield', color: '#7dd3fc', dur: 0 },
        feather: { nameZh: '疾风羽翼', nameEn: 'Gale Feather', color: '#a7f3d0', dur: 10 },
        comet: { nameZh: '星陨极速', nameEn: 'Comet Surge', color: '#fbbf24', dur: 8.5 }
    };

    const BIOMES = [
        {
            nameZh: '晨曦草甸',
            nameEn: 'Sunlit Meadow',
            skyTop: '#5ca9e6',
            skyMid: '#9fd4f5',
            skyBot: '#fce2b6',
            sunColor: '#fff5cc',
            sunHalo: 'rgba(255, 232, 168, 0.36)',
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
            sunHalo: 'rgba(255, 178, 102, 0.36)',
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
            moteColor: 'rgba(255, 210, 140, 0.58)',
            type: 'canyon'
        },
        {
            nameZh: '极光雪峰',
            nameEn: 'Aurora Peaks',
            skyTop: '#101d3b',
            skyMid: '#1f3b64',
            skyBot: '#396987',
            sunColor: '#e8f4ff',
            sunHalo: 'rgba(130, 232, 215, 0.28)',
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
            sunHalo: 'rgba(244, 214, 152, 0.28)',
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
            moteColor: 'rgba(255, 232, 154, 0.72)',
            type: 'ruins'
        },
        {
            nameZh: '绯红云海',
            nameEn: 'Crimson Sky-Sea',
            skyTop: '#2a1630',
            skyMid: '#8a3248',
            skyBot: '#f09369',
            sunColor: '#ffe3b3',
            sunHalo: 'rgba(255, 160, 122, 0.36)',
            cloudColor: 'rgba(255, 206, 194, 0.36)',
            farMountain: '#5b2842',
            midHills: '#7d3448',
            nearHills: '#521f32',
            platBodyTop: '#593647',
            platBodyBot: '#361d2b',
            platCap: '#eb6e5b',
            platCapHighlight: '#ffc1a6',
            platTrim: '#8c373c',
            cloudTop: '#fff0ea',
            cloudBot: '#f4b5a6',
            ferryTop: '#f7c572',
            ferryBot: '#78343d',
            ferryGlow: '#ffe29c',
            thornColor: '#ff5277',
            thornRim: '#ffd9e3',
            moteColor: 'rgba(255, 214, 218, 0.75)',
            type: 'crimson'
        }
    ];

    // =========================================================================
    // 3. Deterministic PRNG & Exact Kinematic Envelope Math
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

        const safe = Math.floor(PHYSICS.MOVE_SPEED * totalAirTime * 0.68 - 22);
        return Math.max(52, safe);
    }

    function platformBoundsAtPhase(plat, phaseVal) {
        const x = plat.moveAxis === 'x' ? plat.baseX + phaseVal * plat.moveAmp : plat.baseX;
        const y = plat.moveAxis === 'y' ? plat.baseY + phaseVal * plat.moveAmp : plat.baseY;
        return { x, y, w: plat.w, h: plat.h };
    }

    function canReachPlatform(a, b, hasSpringOnA) {
        const aState = a.kind === 'moving'
            ? platformBoundsAtPhase(a, a.moveAxis === 'x' ? 1 : -1)
            : { x: a.baseX, y: a.baseY, w: a.w, h: a.h };
        const bState = b.kind === 'moving'
            ? platformBoundsAtPhase(b, b.moveAxis === 'x' ? -1 : 1)
            : { x: b.baseX, y: b.baseY, w: b.w, h: b.h };

        const launchSpeed = hasSpringOnA ? PHYSICS.SPRING_SPEED : PHYSICS.JUMP_SPEED;
        const startX = Math.max(aState.x + 8, aState.x + aState.w - PHYSICS.PLAYER_W - 10);
        const startY = aState.y - PHYSICS.PLAYER_H;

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

        for (let i = 0; i < mainPlats.length - 1; i++) {
            const a = mainPlats[i];
            const b = mainPlats[i + 1];
            const hasSpring = level.springs.some(s => s.platId === a.id);

            const aMaxRight = a.baseX + a.w + (a.moveAxis === 'x' ? a.moveAmp : 0);
            const bMinLeft = b.baseX - (b.moveAxis === 'x' ? b.moveAmp : 0);
            if (bMinLeft < aMaxRight + 16) {
                errors.push(`Platform overlap between #${a.id} and #${b.id}`);
            }
            if (!canReachPlatform(a, b, hasSpring)) {
                errors.push(`Unreachable jump from #${a.id} (y=${a.baseY}) to #${b.id} (y=${b.baseY})`);
            }
        }

        for (const e of level.enemies) {
            if (e.archetype === 'wisp') {
                if (e.baseY < 60 || e.baseY > WORLD_H - 120) {
                    errors.push('Wisp out of vertical bounds');
                }
                continue;
            }
            const host = level.platforms.find(p => p.id === e.platId);
            if (!host) {
                errors.push(`Enemy missing host platform #${e.platId}`);
                continue;
            }
            if (e.minX < host.baseX + 4 || e.maxX + e.w > host.baseX + host.w - 4) {
                errors.push(`Enemy exceeds host platform #${host.id}`);
            }
        }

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

        if (level.checkpoint.y < 80 || level.checkpoint.y > WORLD_H - 50) {
            errors.push('Checkpoint out of vertical bounds');
        }
        if (level.goal.y < 40 || level.goal.y > WORLD_H - 80) {
            errors.push('Goal out of vertical bounds');
        }
        if (!level.shards || level.shards.length !== 3) {
            errors.push('Stage must contain exactly 3 exploration shards');
        }

        return { ok: errors.length === 0, errors };
    }

    // =========================================================================
    // 4. Procedural Exploration Level Generator (Beats, Secrets, Props, Weather)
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
                homing: false
            });
        }
    }

    function pickStageWeather(stage, rand) {
        if (stage === 1) return WEATHERS[0];
        const pool = WEATHERS.slice(1);
        return pool[Math.floor(rand() * pool.length)];
    }

    function generateLevelCandidate(stage, seed) {
        const rand = createRng(seed);
        const weather = pickStageWeather(stage, rand);
        const platforms = [];
        const stars = [];
        const shards = [];      // 3 Hidden Constellation Shards (◆)
        const enemies = [];
        const springs = [];
        const hazards = [];
        const updrafts = [];    // Vertical swirling wind columns
        const crystals = [];    // Mid-air dash & air-jump recharge gems
        const powerups = [];    // Collectible power-up orbs
        const chests = [];      // Secret sky treasure chests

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
                crumbleState: 'solid', // solid | shaking | broken
                crumbleTimer: 0,
                decorSeed: rand()
            };
            platforms.push(p);
            return p;
        }

        const powerTypes = ['magnet', 'shield', 'feather', 'comet'];
        const randPowerType = () => powerTypes[Math.floor(rand() * powerTypes.length)];

        // 0. Welcoming Start Terrace
        let prev = addPlatform({ x: 0, y: 452, w: 300, h: 96, kind: 'ground' });
        stars.push({ x: 175, y: 410, baseY: 410, phase: 0.4, got: false, homing: false });
        stars.push({ x: 225, y: 400, baseY: 400, phase: 1.1, got: false, homing: false });

        // 1. Friendly warm-up jump with inviting arc + optional mid-air dash crystal
        {
            const dy = 18 + Math.floor(rand() * 34);
            const maxGap = computeSafeGap(dy, false);
            const gap = Math.min(maxGap, 72 + Math.floor(rand() * 24));
            const nextY = prev.baseY - dy;
            const nextW = 158 + Math.floor(rand() * 36);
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

        const totalBeats = 8 + Math.min(4, Math.floor((stage - 1) * 0.85));
        const checkpointBeat = Math.floor(totalBeats / 2);
        let checkpointPlat = null;
        let lastBeatType = 'warmup';
        let secretPlaced = false;
        let powerupCount = 0;

        for (let b = 0; b < totalBeats; b++) {
            // Midpoint Checkpoint Sanctuary (with a welcoming power-up orb!)
            if (b === checkpointBeat) {
                const targetY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 58), 275, 425);
                const dy = prev.baseY - targetY;
                const safeGap = computeSafeGap(dy, false);
                const gap = clamp(Math.floor(safeGap * (0.64 + rand() * 0.16)), 64, safeGap);
                const cp = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w: 215,
                    h: 28,
                    kind: 'stone'
                });
                buildStarArc(stars, prev, cp, 2, 42);
                // Place a glowing collectible power-up right past the checkpoint lantern!
                powerups.push({
                    x: cp.baseX + cp.w - 42,
                    y: cp.baseY - 38,
                    baseY: cp.baseY - 38,
                    type: randPowerType(),
                    got: false,
                    phase: rand() * Math.PI * 2
                });
                powerupCount++;
                checkpointPlat = cp;
                prev = cp;
                lastBeatType = 'checkpoint';
                continue;
            }

            // Pick diverse exploration & challenge beats
            const roll = rand();
            let beatType = 'steps';
            if (lastBeatType !== 'spring' && prev.baseY >= 340 && roll < 0.19) {
                beatType = 'spring';
            } else if (lastBeatType !== 'crumble' && (stage >= 2 || b >= 2) && roll >= 0.19 && roll < 0.35) {
                beatType = 'crumble';
            } else if (lastBeatType !== 'ferry' && (stage >= 2 || b > checkpointBeat) && roll >= 0.35 && roll < 0.52) {
                beatType = 'ferry';
            } else if (lastBeatType !== 'guardian' && roll >= 0.52 && roll < 0.75) {
                beatType = 'guardian';
            } else if (lastBeatType !== 'thorn' && stage >= 2 && roll >= 0.75 && roll < 0.89) {
                beatType = 'thorn';
            } else {
                beatType = 'steps';
            }

            if (beatType === 'spring') {
                const springX = prev.baseX + prev.w - 50;
                springs.push({
                    platId: prev.id,
                    x: springX,
                    y: prev.baseY - 14,
                    w: 34,
                    h: 14,
                    compress: 0
                });
                const climb = 115 + Math.floor(rand() * 46);
                const targetY = clamp(prev.baseY - climb, 175, 310);
                const actualDy = prev.baseY - targetY;
                const safeGap = computeSafeGap(actualDy, true);
                const gap = clamp(Math.floor(safeGap * (0.58 + rand() * 0.2)), 76, Math.min(170, safeGap));
                const w = 180 + Math.floor(rand() * 44);
                const highPlat = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w,
                    h: 24,
                    kind: 'stone'
                });
                buildStarArc(stars, prev, highPlat, 4, 88);
                // Place a mid-air Dash Crystal right at the spring vault apex for exhilarating chains
                crystals.push({
                    x: lerp(prev.baseX + prev.w, highPlat.baseX, 0.52),
                    y: Math.min(prev.baseY, highPlat.baseY) - 94,
                    cooldown: 0,
                    phase: rand() * Math.PI * 2
                });
                prev = highPlat;
            } else if (beatType === 'crumble') {
                // Exciting pair of glowing Crumble Rune Bridges over a canyon with a Dash Crystal above
                const dy1 = Math.floor(rand() * 76) - 44;
                const y1 = clamp(prev.baseY - dy1, 225, 420);
                const safe1 = computeSafeGap(prev.baseY - y1, false);
                const gap1 = clamp(Math.floor(safe1 * 0.56), 58, safe1 - 8);
                const c1 = addPlatform({
                    x: prev.baseX + prev.w + gap1,
                    y: y1,
                    w: 112 + Math.floor(rand() * 18),
                    h: 20,
                    kind: 'crumble'
                });
                buildStarArc(stars, prev, c1, 2, 42);

                const dy2 = Math.floor(rand() * 72) - 36;
                const y2 = clamp(y1 - dy2, 220, 420);
                const safe2 = computeSafeGap(y1 - y2, false);
                const gap2 = clamp(Math.floor(safe2 * 0.54), 56, safe2 - 8);
                const landing = addPlatform({
                    x: c1.baseX + c1.w + gap2,
                    y: y2,
                    w: 158 + Math.floor(rand() * 40),
                    h: 24,
                    kind: 'stone'
                });
                crystals.push({
                    x: lerp(c1.baseX + c1.w, landing.baseX, 0.5),
                    y: Math.min(y1, y2) - 58,
                    cooldown: 0,
                    phase: rand() * Math.PI * 2
                });
                buildStarArc(stars, c1, landing, 2, 46);
                prev = landing;
            } else if (beatType === 'ferry') {
                const isHorizontal = rand() < 0.62;
                if (isHorizontal) {
                    const amp = 42 + Math.floor(rand() * 24);
                    const targetY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 60), 235, 420);
                    const dy = prev.baseY - targetY;
                    const safeGap = computeSafeGap(dy, false);
                    const boardGap = clamp(Math.floor(safeGap * 0.54), 56, safeGap - 14);
                    const ferryW = 118 + Math.floor(rand() * 24);
                    const baseX = prev.baseX + prev.w + boardGap + amp;
                    addPlatform({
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
                        homing: false
                    });
                    const afterY = clamp(targetY + Math.floor((rand() - 0.5) * 60), 240, 425);
                    const afterSafe = computeSafeGap(targetY - afterY, false);
                    const exitGap = clamp(Math.floor(afterSafe * 0.54), 56, afterSafe - 14);
                    const landing = addPlatform({
                        x: baseX + amp + ferryW + exitGap,
                        y: afterY,
                        w: 155 + Math.floor(rand() * 44),
                        h: 24,
                        kind: 'stone'
                    });
                    prev = landing;
                } else {
                    const amp = 42 + Math.floor(rand() * 22);
                    const baseY = clamp(prev.baseY - 12, 245, 375);
                    const boardDy = prev.baseY - (baseY + amp);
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
                        homing: false
                    });
                    const highExitY = clamp(baseY - amp - Math.floor(rand() * 35), 185, 360);
                    const exitSafe = computeSafeGap((baseY - amp) - highExitY, false);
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
                const dy = Math.floor(rand() * 126) - 66;
                const targetY = clamp(prev.baseY - dy, 225, 430);
                const safeGap = computeSafeGap(prev.baseY - targetY, false);
                const gap = clamp(Math.floor(safeGap * (0.62 + rand() * 0.2)), 64, safeGap);
                const w = 215 + Math.floor(rand() * 55);
                const ridge = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w,
                    h: 26,
                    kind: 'stone'
                });
                // Mix of Patrol Critter & Hopper Slime!
                const isHopper = (stage >= 2 || b >= 2) && rand() < 0.42;
                const ew = 30;
                const eh = 28;
                const patrolMin = ridge.baseX + 26;
                const patrolMax = ridge.baseX + ridge.w - ew - 26;
                const startEx = lerp(patrolMin, patrolMax, 0.5 + (rand() - 0.5) * 0.35);
                enemies.push({
                    platId: ridge.id,
                    archetype: isHopper ? 'hopper' : 'patrol',
                    x: startEx,
                    y: ridge.baseY - eh,
                    baseY: ridge.baseY - eh,
                    w: ew,
                    h: eh,
                    minX: patrolMin,
                    maxX: patrolMax,
                    dir: rand() < 0.5 ? 1 : -1,
                    speed: isHopper ? 38 : (56 + Math.min(44, stage * 6) + rand() * 14),
                    vy: 0,
                    hopTimer: 0.7 + rand() * 0.8,
                    dead: false,
                    squish: 0,
                    walkPhase: rand() * Math.PI * 2,
                    tint: stage % 5
                });

                // High-Sky Secret Exploration Terrace with Wind Updraft + Mystery Treasure Chest!
                if (!secretPlaced && ridge.baseY >= 265 && (b >= 2 || rand() < 0.6)) {
                    secretPlaced = true;
                    const secretW = 148;
                    const secretX = ridge.baseX + Math.round((ridge.w - secretW) * 0.5);
                    const secretY = clamp(ridge.baseY - 128, 118, 210);
                    addPlatform({
                        x: secretX,
                        y: secretY,
                        w: secretW,
                        h: 18,
                        kind: 'cloud',
                        mainPath: false
                    });
                    // Swirling Wind Updraft leading gracefully right up to the secret ledge!
                    updrafts.push({
                        x: ridge.baseX + 26,
                        y: secretY - 10,
                        w: 44,
                        h: ridge.baseY - secretY + 10,
                        phase: rand() * Math.PI * 2
                    });
                    // Mystery Relic Chest on the secret sky cloud
                    chests.push({
                        x: secretX + Math.round(secretW * 0.5) - 16,
                        y: secretY - 26,
                        w: 32,
                        h: 26,
                        opened: false,
                        openAnim: 0,
                        reward: randPowerType()
                    });
                    stars.push({ x: secretX + 28, y: secretY - 34, baseY: secretY - 34, phase: 0.3, got: false, homing: false });
                    stars.push({ x: secretX + secretW - 28, y: secretY - 34, baseY: secretY - 34, phase: 1.5, got: false, homing: false });
                } else if (ridge.baseY > 235 && rand() < 0.65) {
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
                    stars.push({ x: cloudX + 30, y: cloudY - 30, baseY: cloudY - 30, phase: 0.3, got: false, homing: false });
                    stars.push({ x: cloudX + cloudW - 30, y: cloudY - 30, baseY: cloudY - 30, phase: 1.5, got: false, homing: false });
                } else {
                    stars.push({
                        x: ridge.baseX + ridge.w * 0.5,
                        y: ridge.baseY - 62,
                        baseY: ridge.baseY - 62,
                        phase: ridge.baseX * 0.02,
                        got: false,
                        homing: false
                    });
                }
                prev = ridge;
            } else if (beatType === 'thorn') {
                const dy = Math.floor(rand() * 116) - 62;
                const targetY = clamp(prev.baseY - dy, 225, 430);
                const safeGap = computeSafeGap(prev.baseY - targetY, false);
                const gap = clamp(Math.floor(safeGap * (0.62 + rand() * 0.18)), 64, safeGap);
                const w = 232 + Math.floor(rand() * 44);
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
                stars.push({ x: hzX - 10, y: terrace.baseY - 56, baseY: terrace.baseY - 56, phase: 0.5, got: false, homing: false });
                stars.push({ x: hzX + hzW * 0.5, y: terrace.baseY - 76, baseY: terrace.baseY - 76, phase: 1.2, got: false, homing: false });
                stars.push({ x: hzX + hzW + 10, y: terrace.baseY - 56, baseY: terrace.baseY - 56, phase: 1.9, got: false, homing: false });
                prev = terrace;
            } else {
                const stepCount = rand() < 0.55 ? 2 : 1;
                for (let s = 0; s < stepCount; s++) {
                    const dy = Math.floor(rand() * 140) - 70;
                    const targetY = clamp(prev.baseY - dy, 210, 435);
                    const safeGap = computeSafeGap(prev.baseY - targetY, false);
                    const gap = clamp(Math.floor(safeGap * (0.58 + rand() * 0.24)), 62, safeGap);
                    const w = 130 + Math.floor(rand() * 68);
                    const p = addPlatform({
                        x: prev.baseX + prev.w + gap,
                        y: targetY,
                        w,
                        h: 22,
                        kind: rand() < 0.25 ? 'cloud' : 'stone'
                    });
                    if (s === 0) {
                        buildStarArc(stars, prev, p, 2, 46);
                        // Optional hovering Sky Wisp high above gap (stomp/dash target!)
                        if ((stage >= 2 || b >= 3) && rand() < 0.35 && Math.min(prev.baseY, p.baseY) > 220) {
                            const wx = lerp(prev.baseX + prev.w, p.baseX, 0.5);
                            const wy = clamp(Math.min(prev.baseY, p.baseY) - 96, 100, 260);
                            enemies.push({
                                platId: p.id,
                                archetype: 'wisp',
                                x: wx,
                                y: wy,
                                baseX: wx,
                                baseY: wy,
                                w: 28,
                                h: 24,
                                minX: wx - 36,
                                maxX: wx + 36,
                                dir: 1,
                                speed: 1.9 + rand() * 0.7,
                                dead: false,
                                squish: 0,
                                walkPhase: rand() * Math.PI * 2,
                                tint: stage % 5
                            });
                        }
                    } else {
                        stars.push({
                            x: p.baseX + p.w * 0.5,
                            y: p.baseY - 40,
                            baseY: p.baseY - 40,
                            phase: p.baseX * 0.03,
                            got: false,
                            homing: false
                        });
                    }
                    prev = p;
                }
            }

            // Extra Gilded Vault chest or bonus powerup
            if (weather.id === 'vault' && powerupCount < 3 && rand() < 0.35 && prev.w >= 140) {
                powerups.push({
                    x: prev.baseX + prev.w * 0.5,
                    y: prev.baseY - 44,
                    baseY: prev.baseY - 44,
                    type: randPowerType(),
                    got: false,
                    phase: rand() * Math.PI * 2
                });
                powerupCount++;
            }

            lastBeatType = beatType;
        }

        // Final Beacon Sanctuary
        const goalY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 56), 240, 415);
        const goalSafe = computeSafeGap(prev.baseY - goalY, false);
        const goalGap = clamp(Math.floor(goalSafe * 0.65), 64, goalSafe);
        const goalPlat = addPlatform({
            x: prev.baseX + prev.w + goalGap,
            y: goalY,
            w: 265,
            h: 88,
            kind: 'ground'
        });
        buildStarArc(stars, prev, goalPlat, 3, 52);

        // Guarantee at least 1 Wind Updraft + Secret Chest even if guardian didn't trigger it
        const mainPlats = platforms.filter(p => p.mainPath);
        if (!secretPlaced && mainPlats.length >= 4) {
            const host = mainPlats[Math.min(mainPlats.length - 2, 3)];
            const secretW = 140;
            const secretX = host.baseX + Math.round((host.w - secretW) * 0.5);
            const secretY = clamp(host.baseY - 122, 115, 220);
            addPlatform({ x: secretX, y: secretY, w: secretW, h: 18, kind: 'cloud', mainPath: false });
            updrafts.push({
                x: host.baseX + Math.max(16, Math.round(host.w * 0.2)),
                y: secretY - 10,
                w: 44,
                h: host.baseY - secretY + 10,
                phase: rand() * Math.PI * 2
            });
            chests.push({
                x: secretX + Math.round(secretW * 0.5) - 16,
                y: secretY - 26,
                w: 32,
                h: 26,
                opened: false,
                openAnim: 0,
                reward: randPowerType()
            });
        }

        // Place exactly 3 Hidden Constellation Shards (◆) across early, mid-sky, and late-stage exploration nooks!
        const shardAnchors = [
            mainPlats[Math.min(2, mainPlats.length - 1)],
            platforms.find(p => !p.mainPath) || mainPlats[Math.floor(mainPlats.length * 0.55)],
            mainPlats[Math.max(1, mainPlats.length - 2)]
        ];
        shardAnchors.forEach((p, idx) => {
            const sx = p.baseX + Math.round(p.w * (idx === 1 ? 0.5 : 0.72));
            const sy = clamp(p.baseY - (idx === 1 ? 58 : 88), 76, WORLD_H - 130);
            shards.push({
                id: idx + 1,
                x: sx,
                y: sy,
                baseY: sy,
                phase: idx * 1.9,
                got: false
            });
        });

        // Guarantee at least 2 Dash Crystals per stage for thrilling aerial flow
        if (crystals.length < 2 && mainPlats.length >= 5) {
            const a = mainPlats[2];
            const b = mainPlats[3];
            crystals.push({
                x: lerp(a.baseX + a.w, b.baseX, 0.5),
                y: clamp(Math.min(a.baseY, b.baseY) - 62, 90, 320),
                cooldown: 0,
                phase: rand() * Math.PI * 2
            });
        }

        if (!checkpointPlat) {
            checkpointPlat = mainPlats[Math.floor(mainPlats.length / 2)];
        }

        return {
            stage,
            seed,
            theme: (stage - 1) % BIOMES.length,
            weather,
            width: goalPlat.baseX + goalPlat.w + 220,
            platforms,
            stars,
            shards,
            enemies,
            springs,
            hazards,
            updrafts,
            crystals,
            powerups,
            chests,
            starfalls: [],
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
        const fallback = generateLevelCandidate(stage, (stage * 7919 + 42) >>> 0);
        fallback.verified = verifyLevel(fallback).ok;
        return fallback;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            WORLD_W,
            WORLD_H,
            FIXED_DT,
            PHYSICS,
            BIOMES,
            WEATHERS,
            RELIC_POOL,
            computeSafeGap,
            canReachPlatform,
            generateVerifiedLevel,
            verifyLevel
        };
    }

    if (typeof document === 'undefined') return;

    // =========================================================================
    // 5. Procedural Web Audio Sound Engine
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
                try { ctx = new AudioCtx(); } catch (_) { return null; }
            }
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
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
                try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_) {}
                return muted;
            },
            jump() { tone(260, 520, 0.12, 'triangle', 0.09); },
            doubleJump() {
                tone(440, 740, 0.13, 'sine', 0.085);
                tone(660, 990, 0.11, 'triangle', 0.05, 0.03);
            },
            dash() {
                tone(720, 290, 0.14, 'sawtooth', 0.065);
                tone(880, 1320, 0.12, 'sine', 0.075, 0.015);
            },
            spring() {
                tone(210, 820, 0.22, 'triangle', 0.11);
                tone(420, 1040, 0.16, 'sine', 0.06, 0.04);
            },
            crystal() {
                tone(784, 1175, 0.13, 'sine', 0.085);
                tone(1175, 1568, 0.15, 'triangle', 0.06, 0.04);
            },
            crumble() { tone(165, 92, 0.12, 'square', 0.045); },
            star(combo) {
                const idx = clamp((combo || 1) - 1, 0, PENTATONIC.length - 1);
                const f = PENTATONIC[idx];
                tone(f, f * 1.03, 0.14, 'sine', 0.085);
                tone(f * 1.5, f * 1.52, 0.11, 'triangle', 0.04, 0.03);
            },
            shard() {
                tone(659.25, 880, 0.15, 'sine', 0.09, 0);
                tone(880, 1318.5, 0.22, 'triangle', 0.085, 0.06);
                tone(1318.5, 1760, 0.28, 'sine', 0.07, 0.13);
            },
            chest() {
                [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => tone(n, n * 1.02, 0.2, 'triangle', 0.08, i * 0.055));
            },
            powerup() {
                tone(440, 660, 0.14, 'sine', 0.085);
                tone(660, 990, 0.18, 'triangle', 0.085, 0.06);
            },
            shieldBreak() {
                tone(520, 180, 0.18, 'triangle', 0.1);
                tone(880, 320, 0.14, 'sine', 0.06, 0.02);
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
            relic() {
                [587.33, 783.99, 1174.66].forEach((n, i) => tone(n, n * 1.02, 0.24, 'sine', 0.085, i * 0.07));
            },
            hurt() { tone(220, 92, 0.2, 'sawtooth', 0.085); },
            clear() {
                [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone(n, n * 1.01, 0.24, 'triangle', 0.09, i * 0.085));
            }
        };
    })();

    // =========================================================================
    // 6. DOM Setup & Persistent Run/Codex State
    // =========================================================================
    const canvas = document.getElementById('platformer-canvas');
    const startBtn = document.getElementById('platformer-start');
    const newBtn = document.getElementById('platformer-new');
    const muteBtn = document.getElementById('platformer-mute');
    const statusEl = document.getElementById('platformer-status');
    const levelEl = document.getElementById('platformer-level');
    const weatherEl = document.getElementById('platformer-weather');
    const starsEl = document.getElementById('platformer-stars');
    const shardsEl = document.getElementById('platformer-shards');
    const scoreEl = document.getElementById('platformer-score');
    const bestEl = document.getElementById('platformer-best');
    const livesEl = document.getElementById('platformer-lives');
    const touchLeftBtn = document.getElementById('touch-left');
    const touchRightBtn = document.getElementById('touch-right');
    const touchJumpBtn = document.getElementById('touch-jump');
    const touchDashBtn = document.getElementById('touch-dash');

    const relicOverlayEl = document.getElementById('platformer-relic-overlay');
    const relicKickerEl = document.getElementById('relic-modal-kicker');
    const relicTitleEl = document.getElementById('relic-modal-title');
    const relicSubEl = document.getElementById('relic-modal-sub');
    const relicPreviewEl = document.getElementById('relic-next-preview');
    const relicGridEl = document.getElementById('relic-cards-grid');
    const relicHintEl = document.getElementById('relic-modal-hint');
    const relicsBarEl = document.getElementById('platformer-relics-bar');
    const codexEl = document.getElementById('platformer-codex');

    if (!canvas || !startBtn || !newBtn || !statusEl) return;

    const ctx = canvas.getContext('2d');
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = WORLD_W * DPR;
    canvas.height = WORLD_H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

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

    function readNum(key, fallback) {
        try {
            const v = Number(localStorage.getItem(key) || String(fallback || 0));
            return Number.isFinite(v) && v > 0 ? v : (fallback || 0);
        } catch (_) { return fallback || 0; }
    }

    function writeBest(v) {
        try {
            localStorage.setItem(BEST_KEY, String(v));
            document.dispatchEvent(new Event('gameverseStatsUpdated'));
        } catch (_) {}
    }

    function readCodex() {
        try {
            const raw = JSON.parse(localStorage.getItem(CODEX_KEY) || '[]');
            return new Set(Array.isArray(raw) ? raw : []);
        } catch (_) { return new Set(); }
    }

    function saveCodex(set) {
        try { localStorage.setItem(CODEX_KEY, JSON.stringify(Array.from(set))); } catch (_) {}
    }

    const input = { left: false, right: false, jumpHeld: false, jumpBuffer: 0, dashBuffer: 0 };
    const keyMap = new Set();

    let level = null;
    let levelIndex = 1;
    let runSeed = 0;
    let score = 0;
    let bestScore = readNum(BEST_KEY, 0);
    let bestStage = readNum(BEST_STAGE_KEY, 1);
    let discoveredRelics = readCodex();
    let maxLives = 3;
    let lives = 3;
    let combo = 0;
    let comboTimer = 0;

    // Permanent Run Relics & Active Timed Power-ups
    let runRelics = {}; // id -> stack count
    let activePowers = { magnet: 0, feather: 0, comet: 0, shield: false };
    let pendingRelicChoices = [];
    let choosingRelic = false;

    let running = false;
    let paused = false;
    let finished = false;
    let levelClear = false;
    let worldTime = 0;
    let stageIntroTimer = 0;
    let meteorTimer = 2.6;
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
    let dashGhosts = [];
    let shootingStars = [];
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
        dashReady: true,
        dashTimer: 0,
        dashCooldown: 0,
        dashDir: 1,
        gliding: false,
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

    function relicCount(id) {
        return runRelics[id] || 0;
    }

    function maxAirJumps() {
        return 1 + relicCount('extraJump') + (activePowers.feather > 0 ? 1 : 0);
    }

    function initAmbientMotes() {
        ambientMotes = [];
        for (let i = 0; i < 38; i++) {
            ambientMotes.push({
                x: Math.random() * WORLD_W,
                y: Math.random() * WORLD_H,
                r: 1.3 + Math.random() * 2.3,
                speedX: -14 - Math.random() * 22,
                speedY: 7 + Math.random() * 16,
                phase: Math.random() * Math.PI * 2
            });
        }
    }

    function spawnParticles(x, y, color, count, speed, gravityScale) {
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
            const spd = (0.4 + Math.random() * 0.85) * (speed || 150);
            particles.push({
                x, y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 30,
                r: 2.1 + Math.random() * 3.1,
                life: 0.5 + Math.random() * 0.35,
                maxLife: 0.85,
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
                vy: -24 - Math.random() * 52,
                r: 2.8 + Math.random() * 3.4,
                life: 0.3 + Math.random() * 0.18,
                maxLife: 0.48,
                color: 'rgba(255, 250, 240, 0.85)',
                grav: -0.05
            });
        }
    }

    function spawnRing(x, y, color, maxR) {
        shockwaves.push({ x, y, r: 6, maxR: maxR || 34, life: 0.34, maxLife: 0.34, color });
    }

    function addFloatText(x, y, label, color) {
        floatTexts.push({ x, y, vy: -58, text: label, color: color || '#ffe885', life: 0.9, maxLife: 0.9 });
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

    function updateLoadoutStrip() {
        const lang = getLang();
        if (relicsBarEl) {
            const entries = Object.entries(runRelics).filter(([, c]) => c > 0);
            if (!entries.length) {
                relicsBarEl.textContent = lang === 'zh'
                    ? '本局赐福：通过第 1 关即可三选一解锁星辉赐福'
                    : 'Run Relics: Clear Stage 1 to draft your first Star Relic';
            } else {
                relicsBarEl.textContent = '';
                const prefix = document.createElement('span');
                prefix.textContent = lang === 'zh' ? '本局赐福：' : 'Relics:';
                relicsBarEl.appendChild(prefix);
                for (const [id, cnt] of entries) {
                    const meta = RELIC_POOL.find(r => r.id === id);
                    if (!meta) continue;
                    const pill = document.createElement('span');
                    pill.className = 'loadout-relic-pill';
                    pill.title = lang === 'zh' ? meta.descZh : meta.descEn;
                    pill.textContent = `${meta.icon} ${lang === 'zh' ? meta.nameZh : meta.nameEn}${cnt > 1 ? ` ×${cnt}` : ''}`;
                    relicsBarEl.appendChild(pill);
                }
            }
        }
        if (codexEl) {
            codexEl.textContent = lang === 'zh'
                ? `赐福图鉴 ${discoveredRelics.size}/${RELIC_POOL.length} · 最高第 ${bestStage} 关`
                : `Codex ${discoveredRelics.size}/${RELIC_POOL.length} · Best Stage ${bestStage}`;
        }
    }

    function updateHud(force) {
        const gotStars = level ? level.stars.filter(s => s.got).length : 0;
        const totalStars = level ? level.stars.length : 0;
        const gotShards = level ? level.shards.filter(s => s.got).length : 0;
        const lang = getLang();
        document.title = `GameVerse - ${tr('platformerTitle', '星光冲刺', 'Starbound Sprint')}`;
        const sig = `${lang}|${levelIndex}|${level ? level.weather.id : ''}|${gotStars}/${totalStars}|${gotShards}|${score}|${bestScore}|${lives}|${activePowers.shield ? 1 : 0}`;
        if (!force && sig === lastHudSignature) return;
        lastHudSignature = sig;

        if (levelEl) {
            const biome = BIOMES[(levelIndex - 1) % BIOMES.length];
            const stageTxt = formatStr(tr('platformerLevel', '第 {level} 关', 'Stage {level}'), { level: levelIndex });
            levelEl.textContent = `${stageTxt} · ${lang === 'zh' ? biome.nameZh : biome.nameEn}`;
        }
        if (weatherEl && level) {
            weatherEl.textContent = `☄ ${lang === 'zh' ? level.weather.nameZh : level.weather.nameEn}`;
        }
        if (starsEl) starsEl.textContent = `★ ${gotStars}/${totalStars}`;
        if (shardsEl) shardsEl.textContent = `◆ ${gotShards}/3`;
        if (scoreEl) scoreEl.textContent = formatStr(tr('scoreLabel', '得分：{score}', 'Score: {score}'), { score });
        if (bestEl) bestEl.textContent = formatStr(tr('bestLabel', '最高分：{score}', 'Best: {score}'), { score: bestScore });
        if (livesEl) {
            const hearts = lives > 0 ? '♥'.repeat(Math.min(6, lives)) : '♡';
            livesEl.textContent = activePowers.shield ? `${hearts} ◈` : hearts;
            livesEl.setAttribute('aria-label', formatStr(tr('platformerLives', '生命：{lives}', 'Lives: {lives}'), { lives }));
        }
        updateLoadoutStrip();
    }

    function updateButtons() {
        if (!running && !finished && !levelClear && !choosingRelic) {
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
            startBtn.disabled = choosingRelic;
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
        if (choosingRelic) {
            statusEl.textContent = tr('platformerDraftStatus', '选择本关星辉赐福', 'Choose a Star Relic');
        } else if (levelClear) {
            statusEl.textContent = tr('platformerLevelClear', '信标已点亮！即将揭晓赐福…', 'Beacon lit! Relic draft incoming…');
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

    function addScore(points, fxX, fxY, label, color) {
        const mult = (activePowers.comet > 0 ? 2 : 1) * (1 + relicCount('comboCore') * 0.35);
        const finalPts = Math.round(points * mult);
        score += finalPts;
        if (score > bestScore) {
            bestScore = score;
            writeBest(bestScore);
        }
        if (fxX != null && fxY != null) {
            addFloatText(fxX, fxY, label || `+${finalPts}`, color || '#ffe985');
        }
        updateHud();
    }

    function grantPowerup(type, fxX, fxY) {
        const meta = POWERUP_META[type];
        if (!meta) return;
        if (type === 'shield') {
            activePowers.shield = true;
        } else {
            activePowers[type] = Math.max(activePowers[type], meta.dur);
            if (type === 'feather') player.airJumps = Math.max(player.airJumps, maxAirJumps());
        }
        SoundFX.powerup();
        spawnRing(fxX, fxY, meta.color, 44);
        spawnParticles(fxX, fxY, meta.color, 14, 170, 0.15);
        const lang = getLang();
        addFloatText(fxX, fxY - 14, lang === 'zh' ? meta.nameZh : meta.nameEn, meta.color);
        updateHud(true);
    }

    function resetPlayerToSpawn(withInvuln) {
        player.x = player.spawnX;
        player.y = player.spawnY;
        player.vx = 0;
        player.vy = 0;
        player.onGround = false;
        player.groundPlat = null;
        player.coyote = 0;
        player.airJumps = maxAirJumps();
        player.dashReady = true;
        player.dashTimer = 0;
        player.dashCooldown = 0;
        player.gliding = false;
        player.invuln = withInvuln ? PHYSICS.INVULN_TIME : 0;
        player.scaleX = 1;
        player.scaleY = 1;
        cameraX = clamp(player.x - WORLD_W * 0.34, 0, Math.max(0, level.width - WORLD_W));
        syncScarfImmediate();
    }

    function loadStage(stage) {
        level = generateVerifiedLevel(stage, runSeed);
        if (stage > bestStage) {
            bestStage = stage;
            try { localStorage.setItem(BEST_STAGE_KEY, String(bestStage)); } catch (_) {}
        }
        player.spawnX = level.spawn.x;
        player.spawnY = level.spawn.y;
        if (relicCount('stageShield') > 0) activePowers.shield = true;
        particles = [];
        shockwaves = [];
        floatTexts = [];
        dashGhosts = [];
        shootingStars = [];
        combo = 0;
        comboTimer = 0;
        stageIntroTimer = 2.4;
        meteorTimer = 2.2;
        resetPlayerToSpawn(false);
        updateHud(true);
    }

    function hideRelicOverlay() {
        choosingRelic = false;
        pendingRelicChoices = [];
        if (relicOverlayEl) {
            relicOverlayEl.classList.remove('show');
            relicOverlayEl.setAttribute('aria-hidden', 'true');
        }
    }

    function selectRelicChoice(index) {
        if (!choosingRelic || !pendingRelicChoices[index]) return;
        const relic = pendingRelicChoices[index];
        runRelics[relic.id] = (runRelics[relic.id] || 0) + 1;
        discoveredRelics.add(relic.id);
        saveCodex(discoveredRelics);

        if (relic.id === 'vitalHeart') {
            maxLives = Math.min(6, maxLives + 1);
            lives = Math.min(maxLives, lives + 1);
        } else if (relic.id === 'stageShield') {
            activePowers.shield = true;
        }

        SoundFX.relic();
        hideRelicOverlay();

        levelIndex += 1;
        levelClear = false;
        loadStage(levelIndex);
        running = true;
        paused = false;
        updateButtons();
        updateStatus();
    }

    function openRelicDraft(gotAllStars, gotAllShards) {
        if (!relicOverlayEl || !relicGridEl) {
            levelIndex += 1;
            levelClear = false;
            loadStage(levelIndex);
            running = true;
            updateButtons();
            updateStatus();
            return;
        }

        choosingRelic = true;
        const lang = getLang();
        // Draw 3 distinct random relics (favoring unowned ones slightly for fresh combos)
        const shuffled = RELIC_POOL.slice().sort(() => Math.random() - 0.5);
        shuffled.sort((a, b) => (relicCount(a.id) > 0 ? 1 : 0) - (relicCount(b.id) > 0 ? 1 : 0) + (Math.random() - 0.5) * 0.9);
        pendingRelicChoices = shuffled.slice(0, 3);

        const nextStage = levelIndex + 1;
        const nextBiome = BIOMES[(nextStage - 1) % BIOMES.length];
        const previewLevel = generateVerifiedLevel(nextStage, runSeed);
        const nextWeather = previewLevel.weather;

        if (relicKickerEl) {
            relicKickerEl.textContent = lang === 'zh'
                ? `第 ${levelIndex} 关信标已点亮 · 星辉赐福`
                : `STAGE ${levelIndex} CLEARED · STAR RELIC DRAFT`;
        }
        if (relicTitleEl) {
            relicTitleEl.textContent = lang === 'zh' ? '任选一件星辉赐福带入下一关' : 'Choose 1 Star Relic for the Next Stage';
        }
        if (relicSubEl) {
            const tags = [];
            if (gotAllStars) tags.push(lang === 'zh' ? '★ 全星收集' : '★ All Stars');
            if (gotAllShards) tags.push(lang === 'zh' ? '◆ 秘境星核全破' : '◆ All 3 Star-Cores');
            relicSubEl.textContent = tags.length
                ? tags.join('  ·  ')
                : (lang === 'zh' ? '赐福效果会在本局持续叠加，组合出属于你的跑酷流派。' : 'Relics stack across the entire run to build your own movement synergy.');
        }
        if (relicPreviewEl) {
            relicPreviewEl.textContent = lang === 'zh'
                ? `下一关预告：第 ${nextStage} 关 · ${nextBiome.nameZh} · 天象「${nextWeather.nameZh}」`
                : `Next Up: Stage ${nextStage} · ${nextBiome.nameEn} · ${nextWeather.nameEn}`;
        }
        if (relicHintEl) {
            relicHintEl.textContent = lang === 'zh'
                ? '点击卡片或按数字键 1 / 2 / 3 立即启程'
                : 'Click a card or press 1 / 2 / 3 to continue';
        }

        relicGridEl.textContent = '';
        pendingRelicChoices.forEach((relic, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'relic-choice-card';
            const owned = relicCount(relic.id);
            btn.innerHTML = `
                <div class="relic-card-top">
                    <span class="relic-card-icon">${relic.icon}</span>
                    <span class="relic-card-key">${idx + 1}</span>
                </div>
                <div class="relic-card-name">${lang === 'zh' ? relic.nameZh : relic.nameEn}${owned > 0 ? ` (Lv.${owned + 1})` : ''}</div>
                <div class="relic-card-desc">${lang === 'zh' ? relic.descZh : relic.descEn}</div>
                <div class="relic-card-tag">${lang === 'zh' ? relic.tagZh : relic.tagEn}</div>
            `;
            btn.addEventListener('click', () => selectRelicChoice(idx));
            relicGridEl.appendChild(btn);
        });

        relicOverlayEl.classList.add('show');
        relicOverlayEl.setAttribute('aria-hidden', 'false');
        updateButtons();
        updateStatus();
    }

    function newGame(autoStart) {
        clearTimeout(nextLevelTimer);
        hideRelicOverlay();
        runSeed = Math.floor(Math.random() * 0xffffffff);
        levelIndex = 1;
        score = 0;
        maxLives = 3;
        lives = 3;
        runRelics = {};
        activePowers = { magnet: 0, feather: 0, comet: 0, shield: false };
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
        input.dashBuffer = 0;
        loadStage(levelIndex);
        updateButtons();
        updateStatus();
        draw();
    }

    function startOrTogglePause() {
        if (levelClear || choosingRelic) return;
        if (finished) { newGame(true); return; }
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
        if (levelClear || choosingRelic) return;
        if (finished) { newGame(true); return; }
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
        if (player.vy < -185 && player.dashTimer <= 0) {
            player.vy *= PHYSICS.JUMP_CUT_MULT;
        }
    }

    function triggerDashPress() {
        if (levelClear || choosingRelic) return;
        if (finished) { newGame(true); return; }
        if (!running) {
            running = true;
            paused = false;
            updateButtons();
            updateStatus();
        }
        if (paused) return;
        input.dashBuffer = 0.12;
    }

    function damagePlayer(fromFall, knockDir) {
        if (!fromFall && (player.invuln > 0 || player.dashTimer > 0)) return;

        // Aegis Shield absorbs non-abyss hits!
        if (!fromFall && activePowers.shield) {
            activePowers.shield = false;
            player.invuln = PHYSICS.INVULN_TIME * 0.9;
            player.vy = -310;
            player.vx = (knockDir || -player.facing) * 180;
            SoundFX.shieldBreak();
            addShake(5.5, 0.16);
            spawnRing(player.x + player.w * 0.5, player.y + player.h * 0.5, '#7dd3fc', 54);
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#bae6fd', 18, 210, 0.25);
            addFloatText(player.x + player.w * 0.5, player.y - 14, tr('platformerShieldBlock', '护盾格挡！', 'Shield Saved!'), '#7dd3fc');
            updateHud(true);
            return;
        }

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
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#ff7675', 18, 220, 0.5);
            updateButtons();
            updateStatus();
            return;
        }

        if (fromFall) {
            resetPlayerToSpawn(true);
            spawnRing(player.x + player.w * 0.5, player.y + player.h * 0.5, '#9ee6ff', 42);
        } else {
            hitstopTimer = PHYSICS.HITSTOP_TIME;
            player.invuln = PHYSICS.INVULN_TIME;
            player.vy = -345;
            player.vx = (knockDir || -player.facing) * 195;
            player.onGround = false;
            player.groundPlat = null;
            player.airJumps = maxAirJumps();
            player.dashReady = true;
            player.scaleX = 0.78;
            player.scaleY = 1.24;
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#ff9f87', 12, 165, 0.4);
        }
    }

    function defeatEnemy(enemy, viaDash) {
        enemy.dead = true;
        enemy.squish = 1;
        hitstopTimer = PHYSICS.HITSTOP_TIME;
        combo = Math.min(10, combo + 1);
        comboTimer = 2.6 + relicCount('comboCore') * 1.6;
        const basePts = viaDash ? 35 : 25;
        const pts = basePts * combo;
        SoundFX.stomp();
        addShake(viaDash ? 5.5 : 4.5, 0.14);
        const ex = enemy.x + enemy.w * 0.5;
        const ey = enemy.y + enemy.h * 0.5;
        spawnRing(ex, ey, viaDash ? '#67e8f9' : '#ffb899', viaDash ? 46 : 36);
        spawnParticles(ex, ey, viaDash ? '#7dd3fc' : '#ff9876', 15, 195, 0.3);
        addScore(pts, ex, enemy.y - 10, combo > 1 ? `+${pts} ×${combo}` : `+${pts}`);

        // Crystal Echo Relic: burst 3 homing bonus stars!
        if (relicCount('crystalEcho') > 0) {
            for (let i = 0; i < 3; i++) {
                level.stars.push({
                    x: ex + (i - 1) * 24,
                    y: ey - 22 - (i === 1 ? 14 : 0),
                    baseY: ey - 22 - (i === 1 ? 14 : 0),
                    phase: i * 1.1,
                    got: false,
                    homing: true
                });
            }
        }
    }

    function rectsOverlap(a, b) {
        return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    // =========================================================================
    // 7. Fixed-Timestep 120Hz Physics Simulation
    // =========================================================================
    function stepPhysics(dt) {
        worldTime += dt;
        if (stageIntroTimer > 0) stageIntroTimer = Math.max(0, stageIntroTimer - dt);

        // Power-up countdowns
        if (activePowers.magnet > 0) activePowers.magnet = Math.max(0, activePowers.magnet - dt);
        if (activePowers.feather > 0) activePowers.feather = Math.max(0, activePowers.feather - dt);
        if (activePowers.comet > 0) activePowers.comet = Math.max(0, activePowers.comet - dt);

        // Meteor Shower weather spawns bonus falling Starfall Orbs!
        if (level.weather.id === 'meteor') {
            meteorTimer -= dt;
            if (meteorTimer <= 0) {
                meteorTimer = 2.8 + Math.random() * 2.2;
                const fx = clamp(cameraX + 260 + Math.random() * 580, 140, level.width - 180);
                level.starfalls.push({ x: fx, y: -24, vx: -58, vy: 155, life: 6.5, got: false });
            }
        }

        // 1. Update platforms (moving ferries, crumble rune bridges, landing dip)
        for (const p of level.platforms) {
            const prevX = p.x;
            const prevY = p.y;
            if (p.kind === 'moving') {
                const wave = Math.sin(worldTime * p.moveSpeed + p.movePhase);
                if (p.moveAxis === 'x') p.x = p.baseX + wave * p.moveAmp;
                if (p.moveAxis === 'y') p.y = p.baseY + wave * p.moveAmp;
            } else if (p.kind === 'crumble') {
                if (p.crumbleState === 'shaking') {
                    p.crumbleTimer -= dt;
                    if (p.crumbleTimer <= 0) {
                        p.crumbleState = 'broken';
                        p.crumbleTimer = 2.3;
                        SoundFX.crumble();
                        spawnParticles(p.x + p.w * 0.5, p.y + 8, '#e8b96a', 12, 135, 0.55);
                        if (player.groundPlat === p) {
                            player.onGround = false;
                            player.groundPlat = null;
                        }
                    }
                } else if (p.crumbleState === 'broken') {
                    p.crumbleTimer -= dt;
                    if (p.crumbleTimer <= 0) {
                        p.crumbleState = 'solid';
                        spawnRing(p.x + p.w * 0.5, p.y + 8, '#ffe29c', 28);
                    }
                }
            }
            p.dx = p.x - prevX;
            p.dy = p.y - prevY;

            if (Math.abs(p.dipY) > 0.01 || Math.abs(p.dipVel) > 0.01) {
                p.dipVel += (-180 * p.dipY - 18 * p.dipVel) * dt;
                p.dipY += p.dipVel * dt;
                if (Math.abs(p.dipY) < 0.03 && Math.abs(p.dipVel) < 0.05) {
                    p.dipY = 0;
                    p.dipVel = 0;
                }
            }
        }

        if (player.onGround && player.groundPlat) {
            player.x += player.groundPlat.dx;
            player.y += player.groundPlat.dy;
        }

        // 2. Timers, Weather & Speed Multipliers
        if (input.jumpBuffer > 0) input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
        if (input.dashBuffer > 0) input.dashBuffer = Math.max(0, input.dashBuffer - dt);
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
        if (comboTimer > 0) {
            comboTimer -= dt;
            if (comboTimer <= 0) combo = 0;
        }

        const speedMult = level.weather.speedMult * (activePowers.comet > 0 ? 1.24 : 1);
        const maxMoveSpeed = PHYSICS.MOVE_SPEED * speedMult;
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) player.facing = dir;

        // 2b. Star-Dash Execution!
        if (input.dashBuffer > 0 && player.dashReady && player.dashCooldown <= 0 && player.dashTimer <= 0) {
            const fastStacks = relicCount('fastDash');
            player.dashDir = dir !== 0 ? dir : player.facing;
            player.facing = player.dashDir;
            player.dashTimer = PHYSICS.DASH_DURATION * (1 + fastStacks * 0.14);
            player.dashCooldown = PHYSICS.DASH_COOLDOWN * Math.pow(0.68, fastStacks);
            player.dashReady = false;
            player.onGround = false;
            player.groundPlat = null;
            player.vy = 0;
            player.vx = player.dashDir * PHYSICS.DASH_SPEED * (1 + fastStacks * 0.12);
            player.scaleX = 1.34;
            player.scaleY = 0.72;
            input.dashBuffer = 0;
            SoundFX.dash();
            addShake(3.2, 0.1);
            spawnRing(player.x + player.w * 0.5, player.y + player.h * 0.5, '#67e8f9', 36);
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#a5f3fc', 11, 165, 0.04);
        }

        if (player.dashTimer > 0) {
            player.dashTimer = Math.max(0, player.dashTimer - dt);
            player.vy = 0;
            if (Math.random() < 0.65) {
                dashGhosts.push({
                    x: player.x,
                    y: player.y,
                    facing: player.facing,
                    life: 0.22,
                    maxLife: 0.22,
                    color: activePowers.comet > 0 ? '#fbbf24' : '#67e8f9'
                });
            }
            if (player.dashTimer === 0) {
                player.vx = clamp(player.vx * 0.55, -maxMoveSpeed, maxMoveSpeed);
            }
        } else {
            if (dir !== 0) {
                const accel = player.onGround ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
                const boost = Math.sign(player.vx) === -dir ? 1.65 : 1;
                player.vx = clamp(player.vx + dir * accel * boost * dt, -maxMoveSpeed, maxMoveSpeed);
            } else {
                const decel = player.onGround ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
                if (Math.abs(player.vx) <= decel * dt) player.vx = 0;
                else player.vx -= Math.sign(player.vx) * decel * dt;
            }

            // 3. Jump Execution (Coyote + Buffer + Multi-Jump!)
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
                    player.scaleX = 0.8;
                    player.scaleY = 1.22;
                    SoundFX.doubleJump();
                    spawnRing(player.x + player.w * 0.5, player.y + player.h - 4, '#ffe588', 28);
                    spawnParticles(player.x + player.w * 0.5, player.y + player.h - 4, '#fff2b2', 7, 115, 0.05);
                }
            }

            // 4. Gravity, Weather, Updrafts & Cape Glide
            let gravity = PHYSICS.GRAVITY * level.weather.gravMult;
            if (!player.onGround && Math.abs(player.vy) < PHYSICS.APEX_VY_THRESHOLD && input.jumpHeld) {
                gravity *= PHYSICS.APEX_GRAVITY_MULT;
            } else if (player.vy > 0) {
                gravity *= PHYSICS.FALL_GRAVITY_MULT;
            }

            const canGlide = activePowers.feather > 0 || relicCount('glideCape') > 0;
            player.gliding = !player.onGround && canGlide && input.jumpHeld && player.vy > 40;
            const maxFall = player.gliding ? PHYSICS.GLIDE_FALL_SPEED : PHYSICS.MAX_FALL_SPEED;
            player.vy = Math.min(maxFall, player.vy + gravity * dt);

            // Swirling Wind Updrafts lift player smoothly skyward!
            for (const u of level.updrafts) {
                if (rectsOverlap(player, u)) {
                    player.vy = Math.max(-440, player.vy - 2450 * dt);
                    player.onGround = false;
                    player.groundPlat = null;
                    player.dashReady = true;
                    player.airJumps = Math.max(player.airJumps, 1);
                }
            }
        }

        // 5. Integrate position & resolve one-way platforms
        const prevBottom = player.y + player.h;
        player.x = clamp(player.x + player.vx * dt, 0, level.width - player.w);
        player.y += player.vy * dt;

        const wasOnGround = player.onGround;
        const prevGroundPlat = player.groundPlat;
        const impactVy = player.vy;
        player.onGround = false;
        player.groundPlat = null;

        for (const p of level.platforms) {
            if (p.kind === 'crumble' && p.crumbleState === 'broken') continue;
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
                player.airJumps = maxAirJumps();
                player.dashReady = true;
                player.gliding = false;

                if (p.kind === 'crumble' && p.crumbleState === 'solid') {
                    p.crumbleState = 'shaking';
                    p.crumbleTimer = 0.68;
                }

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
                player.stepDustTimer = 0.2;
                spawnDust(player.x + player.w * 0.5 - player.facing * 8, player.y + player.h, 2, 48);
            }
        } else {
            player.runCycle = 0;
        }

        player.scaleX = lerp(player.scaleX, 1, Math.min(1, dt * 14));
        player.scaleY = lerp(player.scaleY, 1, Math.min(1, dt * 14));

        // 6. Abyss check
        if (player.y > WORLD_H + 85) {
            damagePlayer(true, 0);
            return;
        }

        const pCx = player.x + player.w * 0.5;
        const pCy = player.y + player.h * 0.5;

        // 7. Spring pads
        for (const s of level.springs) {
            if (s.compress > 0) s.compress = Math.max(0, s.compress - dt * 5.5);
            const sr = { x: s.x - 2, y: s.y - 4, w: s.w + 4, h: s.h + 6 };
            if (player.vy >= -40 && rectsOverlap(player, sr)) {
                player.vy = PHYSICS.SPRING_SPEED;
                player.onGround = false;
                player.groundPlat = null;
                player.coyote = 0;
                player.airJumps = maxAirJumps();
                player.dashReady = true;
                player.scaleX = 0.72;
                player.scaleY = 1.32;
                s.compress = 1;
                SoundFX.spring();
                addShake(3.5, 0.12);
                spawnRing(s.x + s.w * 0.5, s.y + 4, '#ffd966', 44);
                spawnParticles(s.x + s.w * 0.5, s.y, '#ffe699', 10, 175, 0.25);
            }
        }

        // 7b. Mid-Air Dash Crystals (Refresh Dash & Air Jump!)
        for (const cr of level.crystals) {
            if (cr.cooldown > 0) {
                cr.cooldown = Math.max(0, cr.cooldown - dt);
                continue;
            }
            const cy = cr.y + Math.sin(worldTime * 3.6 + cr.phase) * 5;
            if (Math.hypot(pCx - cr.x, pCy - cy) < 28) {
                cr.cooldown = 2.2;
                player.dashReady = true;
                player.dashCooldown = 0;
                player.airJumps = Math.max(player.airJumps, maxAirJumps());
                if (player.vy > 80) player.vy = -220;
                SoundFX.crystal();
                spawnRing(cr.x, cy, '#5eead4', 38);
                spawnParticles(cr.x, cy, '#99f6e4', 12, 165, 0.08);
                addScore(20, cr.x, cy - 14, tr('platformerCrystalRefill', '冲刺充能！', 'Dash Ready!'), '#5eead4');
            }
        }

        // 7c. Collectible Power-up Orbs & Secret Sky Chests
        for (const pu of level.powerups) {
            if (pu.got) continue;
            const py = pu.baseY + Math.sin(worldTime * 3.2 + pu.phase) * 6;
            if (Math.hypot(pCx - pu.x, pCy - py) < 30) {
                pu.got = true;
                grantPowerup(pu.type, pu.x, py);
                addScore(30, pu.x, py - 30);
            }
        }

        for (const ch of level.chests) {
            if (ch.opened) {
                if (ch.openAnim < 1) ch.openAnim = Math.min(1, ch.openAnim + dt * 4);
                continue;
            }
            if (rectsOverlap(player, { x: ch.x - 6, y: ch.y - 6, w: ch.w + 12, h: ch.h + 10 })) {
                ch.opened = true;
                ch.openAnim = 0.1;
                SoundFX.chest();
                addShake(4.2, 0.18);
                spawnRing(ch.x + ch.w * 0.5, ch.y + 8, '#ffd966', 62);
                spawnParticles(ch.x + ch.w * 0.5, ch.y + 6, '#ffe57f', 22, 220, 0.28);
                grantPowerup(ch.reward, ch.x + ch.w * 0.5, ch.y - 8);
                addScore(120, ch.x + ch.w * 0.5, ch.y - 28, tr('platformerChestOpen', '秘境宝箱 +120', 'Secret Chest +120'), '#ffd966');
            }
        }

        // 8. Checkpoint Lantern
        if (!level.checkpoint.activated) {
            const cp = level.checkpoint;
            if (rectsOverlap(player, { x: cp.x - 14, y: cp.y - 16, w: 54, h: 72 })) {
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

        // 9. Stars, Hidden Constellation Shards (◆) & Meteor Starfalls (with Magnet!)
        const magnetRadius = activePowers.magnet > 0 ? 220 : (relicCount('magnetAura') > 0 ? 145 : 0);

        for (const star of level.stars) {
            if (star.got) continue;
            const bobY = star.baseY + Math.sin(worldTime * 3.4 + star.phase) * 5;
            const dist = Math.hypot(pCx - star.x, pCy - bobY);
            if (star.homing || (magnetRadius > 0 && dist < magnetRadius)) {
                const pull = (star.homing ? 420 : 340) * dt;
                star.x += ((pCx - star.x) / Math.max(1, dist)) * pull;
                star.baseY += ((pCy - bobY) / Math.max(1, dist)) * pull;
            }
            star.y = star.baseY + Math.sin(worldTime * 3.4 + star.phase) * 5;
            if (Math.hypot(pCx - star.x, pCy - star.y) < 30) {
                star.got = true;
                combo = Math.min(10, combo + 1);
                comboTimer = 2.4 + relicCount('comboCore') * 1.6;
                const pts = 10 * combo;
                SoundFX.star(combo);
                spawnParticles(star.x, star.y, '#ffe473', 9, 135, 0.12);
                spawnRing(star.x, star.y, '#fff3b0', 22);
                addScore(pts, star.x, star.y - 12, combo > 1 ? `+${pts} ×${combo}` : `+${pts}`);
            }
        }

        for (const sh of level.shards) {
            if (sh.got) continue;
            const sy = sh.baseY + Math.sin(worldTime * 2.8 + sh.phase) * 6;
            sh.y = sy;
            if (Math.hypot(pCx - sh.x, pCy - sy) < 34) {
                sh.got = true;
                SoundFX.shard();
                addShake(3.2, 0.14);
                spawnRing(sh.x, sy, '#c084fc', 48);
                spawnParticles(sh.x, sy, '#e9d5ff', 18, 185, 0.14);
                const gotCount = level.shards.filter(s => s.got).length;
                addScore(80, sh.x, sy - 16, `◆ ${gotCount}/3 +80`, '#f0abfc');
                updateHud(true);
            }
        }

        for (let i = level.starfalls.length - 1; i >= 0; i--) {
            const sf = level.starfalls[i];
            sf.x += sf.vx * dt;
            sf.y += sf.vy * dt;
            sf.life -= dt;
            if (Math.hypot(pCx - sf.x, pCy - sf.y) < 34) {
                sf.got = true;
                SoundFX.shard();
                spawnRing(sf.x, sf.y, '#fde047', 40);
                spawnParticles(sf.x, sf.y, '#fef08a', 14, 175, 0.1);
                addScore(45, sf.x, sf.y - 12, tr('platformerMeteorCatch', '流星 +45', 'Meteor +45'), '#fde047');
                level.starfalls.splice(i, 1);
                continue;
            }
            if (sf.y > WORLD_H + 40 || sf.life <= 0) level.starfalls.splice(i, 1);
        }

        // 10. Crystal Thorn Hazards
        for (const hz of level.hazards) {
            const hitBox = { x: hz.x + 5, y: hz.y + 6, w: hz.w - 10, h: hz.h - 6 };
            if (rectsOverlap(player, hitBox)) {
                const knock = pCx < hz.x + hz.w * 0.5 ? -1 : 1;
                damagePlayer(false, knock);
                return;
            }
        }

        // 11. Three Enemy Archetypes (Patrol Critter, Hopper Slime, Floating Sky Wisp)
        for (const enemy of level.enemies) {
            if (enemy.dead) {
                if (enemy.squish > 0) enemy.squish = Math.max(0, enemy.squish - dt * 3.2);
                continue;
            }
            enemy.walkPhase += dt * 7;

            if (enemy.archetype === 'wisp') {
                enemy.x = enemy.baseX + Math.sin(worldTime * enemy.speed + enemy.walkPhase * 0.05) * 34;
                enemy.y = enemy.baseY + Math.cos(worldTime * enemy.speed * 1.4) * 16;
            } else if (enemy.archetype === 'hopper') {
                enemy.hopTimer -= dt;
                if (enemy.y >= enemy.baseY - 0.5 && enemy.hopTimer <= 0) {
                    enemy.vy = -370;
                    enemy.hopTimer = 1.35;
                }
                enemy.vy = Math.min(600, enemy.vy + PHYSICS.GRAVITY * 0.78 * dt);
                enemy.y += enemy.vy * dt;
                if (enemy.y >= enemy.baseY) {
                    enemy.y = enemy.baseY;
                    enemy.vy = 0;
                }
                enemy.x = clamp(enemy.x + enemy.dir * enemy.speed * dt, enemy.minX, enemy.maxX);
                if (enemy.x <= enemy.minX) enemy.dir = 1;
                else if (enemy.x >= enemy.maxX) enemy.dir = -1;
            } else {
                enemy.x += enemy.dir * enemy.speed * dt;
                if (enemy.x <= enemy.minX) { enemy.x = enemy.minX; enemy.dir = 1; }
                else if (enemy.x >= enemy.maxX) { enemy.x = enemy.maxX; enemy.dir = -1; }
            }

            const er = { x: enemy.x + 2, y: enemy.y + 3, w: enemy.w - 4, h: enemy.h - 3 };
            if (rectsOverlap(player, er)) {
                const isDashSmash = player.dashTimer > 0 || activePowers.comet > 0;
                const isStomp = player.vy >= -40 && prevBottom <= enemy.y + enemy.h * 0.72;
                if (isDashSmash) {
                    player.dashReady = true;
                    player.airJumps = Math.max(player.airJumps, 1);
                    defeatEnemy(enemy, true);
                } else if (isStomp) {
                    player.vy = input.jumpHeld ? PHYSICS.STOMP_HOLD_BOUNCE : PHYSICS.STOMP_BOUNCE;
                    player.onGround = false;
                    player.groundPlat = null;
                    player.airJumps = maxAirJumps();
                    player.dashReady = true;
                    player.scaleX = 1.24;
                    player.scaleY = 0.78;
                    defeatEnemy(enemy, false);
                } else {
                    const knock = pCx < enemy.x + enemy.w * 0.5 ? -1 : 1;
                    damagePlayer(false, knock);
                    return;
                }
            }
        }

        // 12. Goal Beacon -> Trigger 3-Choose-1 Star Relic Draft!
        const goalBox = { x: level.goal.x - 6, y: level.goal.y, w: level.goal.w + 12, h: level.goal.h };
        if (rectsOverlap(player, goalBox)) {
            levelClear = true;
            running = false;
            level.goal.litAnim = 1;
            const gotAllStars = level.stars.every(s => s.got);
            const gotAllShards = level.shards.every(s => s.got);
            const clearBonus = 100 + (gotAllStars ? 120 : 0) + (gotAllShards ? 250 : 0);
            if (levelIndex % 2 === 0 && lives < maxLives) lives += 1;

            SoundFX.clear();
            addShake(4.5, 0.22);
            spawnRing(level.goal.x + level.goal.w * 0.5, level.goal.y + 24, '#ffe885', 86);
            spawnParticles(level.goal.x + level.goal.w * 0.5, level.goal.y + 24, '#ffe066', 32, 260, 0.2);
            spawnParticles(level.goal.x + level.goal.w * 0.5, level.goal.y + 42, '#99f3ff', 20, 210, 0.18);
            const allTag = tr('platformerAllStars', '全收集', 'ALL');
            addScore(clearBonus, level.goal.x + 20, level.goal.y - 12, (gotAllStars || gotAllShards) ? `+${clearBonus} ★${allTag}` : `+${clearBonus}`);
            updateButtons();
            updateStatus();

            nextLevelTimer = setTimeout(() => {
                openRelicDraft(gotAllStars, gotAllShards);
            }, 950);
            return;
        }

        // 13. Flowing Scarf Physics
        const anchorX = player.x + player.w * 0.5 - player.facing * 5;
        const anchorY = player.y + 17;
        player.scarf[0].x = anchorX;
        player.scarf[0].y = anchorY;
        const segLen = 6.5;
        for (let i = 1; i < player.scarf.length; i++) {
            const prevNode = player.scarf[i - 1];
            const node = player.scarf[i];
            const flutter = Math.sin(worldTime * 11 + i * 1.4) * (Math.abs(player.vx) > 40 ? 24 : 6);
            node.x += (-player.facing * 42 - player.vx * 0.08) * dt;
            node.y += (22 + flutter) * dt;
            const dx = node.x - prevNode.x;
            const dy = node.y - prevNode.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            if (dist > segLen) {
                node.x = prevNode.x + (dx / dist) * segLen;
                node.y = prevNode.y + (dy / dist) * segLen;
            }
        }

        // 14. Smooth Look-Ahead Camera
        const targetCamX = clamp(player.x - WORLD_W * 0.35 + player.facing * 68, 0, Math.max(0, level.width - WORLD_W));
        cameraX += (targetCamX - cameraX) * Math.min(1, dt * 6.8);
    }

    function updateVisualEffects(dt) {
        if (shakeTime > 0) {
            shakeTime = Math.max(0, shakeTime - dt);
            if (shakeTime === 0) shakeMag = 0;
        }
        player.blinkTimer -= dt;
        if (player.blinkTimer <= -0.14) player.blinkTimer = 2.4 + Math.random() * 2.8;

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

        for (let i = dashGhosts.length - 1; i >= 0; i--) {
            dashGhosts[i].life -= dt;
            if (dashGhosts[i].life <= 0) dashGhosts.splice(i, 1);
        }

        // Occasional sky shooting stars
        if (level && (level.weather.id === 'meteor' || level.theme >= 2) && Math.random() < (level.weather.id === 'meteor' ? 0.08 : 0.015)) {
            shootingStars.push({
                x: 200 + Math.random() * WORLD_W,
                y: 20 + Math.random() * 160,
                vx: -360 - Math.random() * 180,
                vy: 120 + Math.random() * 80,
                life: 0.65,
                maxLife: 0.65
            });
        }
        for (let i = shootingStars.length - 1; i >= 0; i--) {
            const s = shootingStars[i];
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.life -= dt;
            if (s.life <= 0) shootingStars.splice(i, 1);
        }

        const windBoost = level && level.weather.id === 'tailwind' ? 2.4 : 1;
        for (const m of ambientMotes) {
            m.x += m.speedX * windBoost * dt;
            m.y += (m.speedY + Math.sin(worldTime * 1.5 + m.phase) * 8) * dt;
            if (m.x < -10) m.x = WORLD_W + 10;
            if (m.y > WORLD_H + 10) m.y = -10;
            if (m.y < -10) m.y = WORLD_H + 10;
        }
    }

    // =========================================================================
    // 8. Storybook Atmospheric 2D Canvas Renderer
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
        const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
        sky.addColorStop(0, biome.skyTop);
        sky.addColorStop(0.58, biome.skyMid);
        sky.addColorStop(1, biome.skyBot);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);

        if (biome.type === 'aurora' || biome.type === 'ruins' || biome.type === 'crimson') {
            for (let i = 0; i < 46; i++) {
                const sx = (i * 193 + 47) % WORLD_W;
                const sy = (i * 97 + 23) % 235;
                const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(worldTime * 1.4 + i * 0.9));
                ctx.fillStyle = `rgba(255, 250, 235, ${twinkle * 0.72})`;
                ctx.beginPath();
                ctx.arc(sx, sy, (i % 3 === 0) ? 1.8 : 1.1, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Shooting stars
        ctx.save();
        for (const s of shootingStars) {
            const a = clamp(s.life / s.maxLife, 0, 1);
            ctx.strokeStyle = `rgba(255, 245, 200, ${a * 0.85})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - s.vx * 0.08, s.y - s.vy * 0.08);
            ctx.stroke();
        }
        ctx.restore();

        if (biome.type === 'aurora') {
            ctx.save();
            for (let band = 0; band < 2; band++) {
                const grad = ctx.createLinearGradient(0, 50 + band * 40, 0, 220 + band * 35);
                grad.addColorStop(0, 'rgba(92, 245, 206, 0)');
                grad.addColorStop(0.45, band === 0 ? 'rgba(92, 245, 206, 0.19)' : 'rgba(148, 130, 255, 0.17)');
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

        // Celestial sun/moon
        const celestialX = WORLD_W - 145 - (cameraX * 0.03) % 90;
        const celestialY = biome.type === 'canyon' || biome.type === 'crimson' ? 162 : 102;
        ctx.fillStyle = biome.sunHalo;
        ctx.beginPath();
        ctx.arc(celestialX, celestialY, 72, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = biome.sunColor;
        ctx.beginPath();
        ctx.arc(celestialX, celestialY, 35, 0, Math.PI * 2);
        ctx.fill();
        if (biome.type === 'ruins') {
            ctx.fillStyle = biome.skyTop;
            ctx.beginPath();
            ctx.arc(celestialX + 12, celestialY - 6, 29, 0, Math.PI * 2);
            ctx.fill();
        }

        // Floating glowing lanterns in Crimson Sky-Sea!
        if (biome.type === 'crimson') {
            for (let i = 0; i < 8; i++) {
                const lx = ((i * 145 + 70 - cameraX * 0.22) % (WORLD_W + 140) + (WORLD_W + 140)) % (WORLD_W + 140) - 70;
                const ly = 130 + (i % 3) * 65 + Math.sin(worldTime * 1.4 + i) * 10;
                ctx.fillStyle = 'rgba(255, 198, 122, 0.22)';
                ctx.beginPath();
                ctx.arc(lx, ly, 16, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffd584';
                ctx.beginPath();
                ctx.roundRect(lx - 4, ly - 6, 8, 11, 3);
                ctx.fill();
            }
        }

        const cloudWrap = 1280;
        for (let i = 0; i < 6; i++) {
            const rawX = (i * 220 + 60 - cameraX * 0.12 - worldTime * 6) % cloudWrap;
            const cx = rawX < -140 ? rawX + cloudWrap : rawX;
            const cy = 62 + (i % 3) * 44;
            const sc = 0.58 + (i % 3) * 0.18;
            drawCloudShape(cx, cy, sc, biome.cloudColor);
        }

        drawTiledMountains(0.16, 445, biome.farMountain, 15, biome.type === 'aurora' || biome.type === 'canyon');
        drawTiledMountains(0.32, 485, biome.midHills, -10, biome.type === 'canyon' || biome.type === 'crimson');
        drawTiledMountains(0.5, 520, biome.nearHills, 12, false);

        // Tailwind visual wind streaks
        if (level && level.weather.id === 'tailwind') {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 248, 220, 0.26)';
            ctx.lineWidth = 1.6;
            for (let i = 0; i < 7; i++) {
                const wx = ((worldTime * 280 + i * 190) % (WORLD_W + 160)) - 80;
                const wy = 90 + (i * 63) % 360;
                ctx.beginPath();
                ctx.moveTo(wx, wy);
                ctx.lineTo(wx + 70, wy);
                ctx.stroke();
            }
            ctx.restore();
        }

        ctx.fillStyle = biome.moteColor;
        for (const m of ambientMotes) {
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawUpdraft(u) {
        ctx.save();
        const grad = ctx.createLinearGradient(u.x, u.y + u.h, u.x, u.y);
        grad.addColorStop(0, 'rgba(180, 248, 242, 0.04)');
        grad.addColorStop(0.5, 'rgba(180, 248, 242, 0.22)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(u.x, u.y, u.w, u.h, 16);
        ctx.fill();

        // Animated rising wind ribbons
        ctx.strokeStyle = 'rgba(224, 255, 250, 0.65)';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 3; i++) {
            const t = ((worldTime * 1.45 + i * 0.33 + u.phase) % 1);
            const ry = u.y + u.h - t * u.h;
            const rx = u.x + u.w * (0.25 + i * 0.25) + Math.sin(worldTime * 6 + i) * 4;
            ctx.globalAlpha = Math.sin(t * Math.PI) * 0.85;
            ctx.beginPath();
            ctx.moveTo(rx, ry + 16);
            ctx.quadraticCurveTo(rx + 4, ry + 8, rx - 2, ry);
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawPlatform(p, biome) {
        if (p.kind === 'crumble' && p.crumbleState === 'broken') {
            // Faint ghostly silhouette showing where bridge will reform
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 224, 150, 0.26)';
            ctx.setLineDash([4, 5]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(p.x, p.y, p.w, p.h, 7);
            ctx.stroke();
            ctx.restore();
            return;
        }

        const shakeX = (p.kind === 'crumble' && p.crumbleState === 'shaking') ? Math.sin(worldTime * 55) * 3 : 0;
        const y = p.y + p.dipY;
        const x = p.x + shakeX;
        const w = p.w;
        const h = p.h;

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

        if (p.kind === 'crumble') {
            const grad = ctx.createLinearGradient(x, y, x, y + h);
            grad.addColorStop(0, p.crumbleState === 'shaking' ? '#f59e0b' : '#b88856');
            grad.addColorStop(1, '#5c3c28');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, 7);
            ctx.fill();
            // Cracked amber rune lines
            ctx.strokeStyle = p.crumbleState === 'shaking' ? '#fef08a' : 'rgba(255, 224, 150, 0.65)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x + w * 0.3, y + 3);
            ctx.lineTo(x + w * 0.36, y + 11);
            ctx.lineTo(x + w * 0.32, y + h - 3);
            ctx.moveTo(x + w * 0.68, y + 3);
            ctx.lineTo(x + w * 0.63, y + 12);
            ctx.lineTo(x + w * 0.7, y + h - 3);
            ctx.stroke();
            return;
        }

        if (p.kind === 'cloud') {
            const grad = ctx.createLinearGradient(x, y, x, y + h + 8);
            grad.addColorStop(0, biome.cloudTop);
            grad.addColorStop(1, biome.cloudBot);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, 10);
            ctx.fill();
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

        const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
        bodyGrad.addColorStop(0, biome.platBodyTop);
        bodyGrad.addColorStop(1, biome.platBodyBot);
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(x, y + 5, w, h - 5, [4, 4, 10, 10]);
        ctx.fill();

        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        for (let sx = x + 28; sx < x + w - 20; sx += 44) {
            ctx.fillRect(sx, y + 11, 2, Math.min(12, h - 14));
        }

        ctx.fillStyle = biome.platCap;
        ctx.beginPath();
        ctx.roundRect(x - 2, y, w + 4, 9, [7, 7, 4, 4]);
        ctx.fill();

        ctx.fillStyle = biome.platCapHighlight;
        ctx.beginPath();
        ctx.roundRect(x + 4, y + 1.5, w - 8, 3, 2);
        ctx.fill();

        ctx.fillStyle = biome.platTrim;
        for (let tx = x + 10; tx < x + w - 14; tx += 22) {
            ctx.beginPath();
            ctx.arc(tx, y + 9, 4, 0, Math.PI);
            ctx.fill();
        }
    }

    function drawDashCrystal(cr) {
        const cy = cr.y + Math.sin(worldTime * 3.6 + cr.phase) * 5;
        ctx.save();
        ctx.translate(cr.x, cy);
        if (cr.cooldown > 0) {
            ctx.strokeStyle = 'rgba(94, 234, 212, 0.32)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(0, -11); ctx.lineTo(9, 0); ctx.lineTo(0, 11); ctx.lineTo(-9, 0); ctx.closePath();
            ctx.stroke();
            ctx.restore();
            return;
        }
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
        halo.addColorStop(0, 'rgba(94, 234, 212, 0.62)');
        halo.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.moveTo(0, -13); ctx.lineTo(10, 0); ctx.lineTo(0, 13); ctx.lineTo(-10, 0); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ccfbf1';
        ctx.beginPath();
        ctx.moveTo(0, -9); ctx.lineTo(5, -1); ctx.lineTo(0, 3); ctx.lineTo(-4, -1); ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawPowerup(pu) {
        if (pu.got) return;
        const meta = POWERUP_META[pu.type];
        const y = pu.baseY + Math.sin(worldTime * 3.2 + pu.phase) * 6;
        ctx.save();
        ctx.translate(pu.x, y);
        const halo = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
        halo.addColorStop(0, meta.color + '88');
        halo.addColorStop(1, meta.color + '00');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#141925';
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = meta.color;
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const glyph = pu.type === 'magnet' ? '◎' : (pu.type === 'shield' ? '◈' : (pu.type === 'feather' ? '✦' : '⚡'));
        ctx.fillText(glyph, 0, 0.5);
        ctx.restore();
    }

    function drawChest(ch) {
        ctx.save();
        ctx.translate(ch.x, ch.y);
        if (!ch.opened) {
            const halo = ctx.createRadialGradient(ch.w * 0.5, ch.h * 0.4, 4, ch.w * 0.5, ch.h * 0.4, 30);
            halo.addColorStop(0, 'rgba(255, 224, 120, 0.55)');
            halo.addColorStop(1, 'rgba(255, 224, 120, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(ch.w * 0.5, ch.h * 0.4, 30, 0, Math.PI * 2);
            ctx.fill();
        }
        // Chest body
        ctx.fillStyle = '#7c4a26';
        ctx.beginPath();
        ctx.roundRect(0, 9, ch.w, ch.h - 9, 4);
        ctx.fill();
        // Lid
        ctx.fillStyle = ch.opened ? '#5c3419' : '#9c5d2f';
        ctx.beginPath();
        ctx.roundRect(-1, ch.opened ? -3 : 2, ch.w + 2, 10, [6, 6, 2, 2]);
        ctx.fill();
        // Golden trim & clasp
        ctx.fillStyle = '#facc15';
        ctx.fillRect(2, 10, ch.w - 4, 2.5);
        ctx.fillRect(ch.w * 0.5 - 3, 9, 6, 7);
        ctx.restore();
    }

    function drawShard(sh) {
        if (sh.got) return;
        const y = sh.baseY + Math.sin(worldTime * 2.8 + sh.phase) * 6;
        ctx.save();
        ctx.translate(sh.x, y);
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
        halo.addColorStop(0, 'rgba(232, 121, 249, 0.65)');
        halo.addColorStop(1, 'rgba(232, 121, 249, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(Math.sin(worldTime * 2.2 + sh.phase) * 0.22);
        ctx.fillStyle = '#d946ef';
        ctx.beginPath();
        ctx.moveTo(0, -15); ctx.lineTo(11, 0); ctx.lineTo(0, 15); ctx.lineTo(-11, 0); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fae8ff';
        ctx.beginPath();
        ctx.moveTo(0, -9); ctx.lineTo(5, 0); ctx.lineTo(0, 5); ctx.lineTo(-5, 0); ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawSpring(s) {
        const comp = s.compress * 6;
        const baseY = s.y + s.h;
        const topY = s.y + comp;
        const cx = s.x + s.w * 0.5;
        ctx.fillStyle = '#536273';
        ctx.beginPath();
        ctx.roundRect(s.x + 2, baseY - 5, s.w - 4, 5, 2);
        ctx.fill();
        ctx.strokeStyle = '#ffd666';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx - 8, baseY - 4);
        ctx.lineTo(cx + 8, lerp(baseY - 4, topY + 5, 0.35));
        ctx.lineTo(cx - 8, lerp(baseY - 4, topY + 5, 0.72));
        ctx.lineTo(cx + 7, topY + 5);
        ctx.stroke();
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
        const y = star.y || (star.baseY + Math.sin(worldTime * 3.4 + star.phase) * 5);
        const pulse = 1 + 0.1 * Math.sin(worldTime * 5 + star.phase);
        ctx.save();
        ctx.translate(star.x, y);
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 20 * pulse);
        halo.addColorStop(0, 'rgba(255, 232, 118, 0.52)');
        halo.addColorStop(1, 'rgba(255, 232, 118, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 20 * pulse, 0, Math.PI * 2);
        ctx.fill();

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
        }

        if (e.archetype === 'wisp') {
            // Floating Star-Bat Wisp
            const flap = Math.sin(worldTime * 14 + e.walkPhase) * 7;
            ctx.fillStyle = '#7c3aed';
            ctx.beginPath();
            ctx.moveTo(-8, -12); ctx.lineTo(-22, -16 + flap); ctx.lineTo(-14, -6); ctx.closePath();
            ctx.moveTo(8, -12); ctx.lineTo(22, -16 + flap); ctx.lineTo(14, -6); ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#5b21b6';
            ctx.beginPath();
            ctx.arc(0, -12, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(-4, -13, 2.5, 0, Math.PI * 2);
            ctx.arc(4, -13, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            return;
        }

        if (e.archetype === 'hopper') {
            // Bouncy Jade-Amber Hopper Slime
            const charge = (e.y >= e.baseY - 1 && e.hopTimer < 0.28) ? 1.18 : 1;
            ctx.scale(charge, 1 / charge);
            const g = ctx.createLinearGradient(0, -h, 0, 0);
            g.addColorStop(0, '#34d399');
            g.addColorStop(1, '#047857');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.roundRect(-w * 0.5, -h + 4, w, h - 4, [15, 15, 6, 6]);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(-5, -13, 3.8, 0, Math.PI * 2);
            ctx.arc(5, -13, 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#064e3b';
            ctx.beginPath();
            ctx.arc(-5 + e.dir * 1.5, -13, 1.8, 0, Math.PI * 2);
            ctx.arc(5 + e.dir * 1.5, -13, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            return;
        }

        // Classic Patrol Critter
        if (!e.dead) {
            const hop = Math.abs(Math.sin(e.walkPhase)) * 2.5;
            const sq = 1 + Math.sin(e.walkPhase * 2) * 0.06;
            ctx.translate(0, -hop);
            ctx.scale(sq, 1 / sq);
        }
        const footShift = Math.sin(e.walkPhase) * 3;
        ctx.fillStyle = '#3b242c';
        ctx.beginPath();
        ctx.ellipse(-7 + footShift, -2, 5, 3, 0, 0, Math.PI * 2);
        ctx.ellipse(7 - footShift, -2, 5, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        const bodyGrad = ctx.createLinearGradient(0, -h, 0, 0);
        bodyGrad.addColorStop(0, '#e06354');
        bodyGrad.addColorStop(1, '#a63434');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(-w * 0.5, -h + 2, w, h - 4, [13, 13, 8, 8]);
        ctx.fill();

        ctx.fillStyle = '#ffd18c';
        ctx.beginPath();
        ctx.moveTo(-9, -h + 4); ctx.lineTo(-12, -h - 3); ctx.lineTo(-4, -h + 2);
        ctx.moveTo(9, -h + 4); ctx.lineTo(12, -h - 3); ctx.lineTo(4, -h + 2);
        ctx.fill();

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
        ctx.restore();
    }

    function drawCheckpoint(cp) {
        const x = cp.x;
        const y = cp.y;
        ctx.fillStyle = '#5c5368';
        ctx.beginPath();
        ctx.roundRect(x + 9, y + 12, 6, 44, 3);
        ctx.fill();
        ctx.fillStyle = '#40394a';
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 50, 20, 6, 3);
        ctx.fill();
        if (cp.activated) {
            const wave = Math.sin(worldTime * 6) * 3;
            ctx.fillStyle = '#ff8c66';
            ctx.beginPath();
            ctx.moveTo(x + 15, y + 18); ctx.lineTo(x + 38, y + 24 + wave); ctx.lineTo(x + 15, y + 32); ctx.closePath();
            ctx.fill();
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
        ctx.moveTo(x + 12, y); ctx.lineTo(x + 21, y + 10); ctx.lineTo(x + 12, y + 20); ctx.lineTo(x + 3, y + 10); ctx.closePath();
        ctx.fill();
    }

    function drawGoalBeacon(goal) {
        const cx = goal.x + goal.w * 0.5;
        const bottom = goal.y + goal.h;
        const beamGrad = ctx.createLinearGradient(cx, goal.y - 120, cx, bottom);
        beamGrad.addColorStop(0, 'rgba(255, 236, 153, 0)');
        beamGrad.addColorStop(0.6, levelClear ? 'rgba(255, 236, 153, 0.45)' : 'rgba(255, 236, 153, 0.18)');
        beamGrad.addColorStop(1, 'rgba(255, 236, 153, 0.04)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(cx - 22, goal.y - 120, 44, goal.h + 120);

        ctx.fillStyle = '#48566a';
        ctx.beginPath();
        ctx.roundRect(cx - 24, bottom - 12, 48, 12, 4);
        ctx.fill();
        ctx.fillStyle = '#62738c';
        ctx.beginPath();
        ctx.roundRect(cx - 17, bottom - 22, 34, 10, 3);
        ctx.fill();

        const pillarGrad = ctx.createLinearGradient(cx - 7, 0, cx + 7, 0);
        pillarGrad.addColorStop(0, '#c89b3c');
        pillarGrad.addColorStop(0.45, '#ffe58f');
        pillarGrad.addColorStop(1, '#9f7222');
        ctx.fillStyle = pillarGrad;
        ctx.beginPath();
        ctx.roundRect(cx - 6, goal.y + 28, 12, goal.h - 48, 4);
        ctx.fill();

        const bob = Math.sin(worldTime * 3.5) * 4;
        const topY = goal.y + 18 + bob;
        const halo = ctx.createRadialGradient(cx, topY, 3, cx, topY, 38);
        halo.addColorStop(0, 'rgba(255, 240, 165, 0.88)');
        halo.addColorStop(0.5, 'rgba(130, 235, 255, 0.28)');
        halo.addColorStop(1, 'rgba(255, 240, 165, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, topY, 38, 0, Math.PI * 2);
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
        // Dash afterimage ghosts
        for (const g of dashGhosts) {
            ctx.save();
            ctx.globalAlpha = (g.life / g.maxLife) * 0.48;
            ctx.fillStyle = g.color;
            ctx.beginPath();
            ctx.roundRect(g.x + 2, g.y + 4, player.w - 4, player.h - 6, 9);
            ctx.fill();
            ctx.restore();
        }

        if (player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0) return;

        const cx = player.x + player.w * 0.5;
        const bottom = player.y + player.h;

        // Active Magnet Field Ring
        if (activePowers.magnet > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(92, 225, 230, 0.35)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.arc(cx, bottom - 18, 42 + Math.sin(worldTime * 6) * 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // Comet Surge Aura
        if (activePowers.comet > 0) {
            const aura = ctx.createRadialGradient(cx, bottom - 18, 4, cx, bottom - 18, 34);
            aura.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
            aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(cx, bottom - 18, 34, 0, Math.PI * 2);
            ctx.fill();
        }

        // Flowing Star-Scarf
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = player.dashTimer > 0 ? '#38bdf8' : (activePowers.comet > 0 ? '#f59e0b' : '#ff6b6b');
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(player.scarf[0].x, player.scarf[0].y);
        for (let i = 1; i < player.scarf.length; i++) ctx.lineTo(player.scarf[i].x, player.scarf[i].y);
        ctx.stroke();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        const tilt = clamp(player.vx / PHYSICS.MOVE_SPEED, -1, 1) * 0.08;
        ctx.save();
        ctx.translate(cx, bottom);
        ctx.rotate(tilt);
        ctx.scale(player.scaleX * player.facing, player.scaleY);

        // Gliding luminous wind wings
        if (player.gliding) {
            ctx.fillStyle = 'rgba(167, 243, 208, 0.72)';
            ctx.beginPath();
            ctx.moveTo(-8, -22); ctx.quadraticCurveTo(-28, -32, -20, -14); ctx.closePath();
            ctx.moveTo(4, -22); ctx.quadraticCurveTo(22, -32, 16, -14); ctx.closePath();
            ctx.fill();
        }

        const stride = player.onGround ? Math.sin(player.runCycle * 2) * 5.5 : (player.vy < 0 ? -3 : 3);
        ctx.fillStyle = '#253244';
        ctx.beginPath();
        ctx.roundRect(-9 + stride, -7, 8, 7, 3);
        ctx.roundRect(1 - stride, -7, 8, 7, 3);
        ctx.fill();

        const cloakGrad = ctx.createLinearGradient(0, -24, 0, -5);
        cloakGrad.addColorStop(0, '#3a5985');
        cloakGrad.addColorStop(1, '#253957');
        ctx.fillStyle = cloakGrad;
        ctx.beginPath();
        ctx.roundRect(-11, -24, 22, 19, [8, 8, 5, 5]);
        ctx.fill();

        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(2, -14, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath();
        ctx.roundRect(-11, -25, 22, 5, 2.5);
        ctx.fill();

        ctx.fillStyle = '#fce0bd';
        ctx.beginPath();
        ctx.roundRect(-10, -37, 20, 14, 7);
        ctx.fill();

        ctx.fillStyle = '#2f4b73';
        ctx.beginPath();
        ctx.arc(0, -33, 11.5, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(-2, -35, 14, 4, 2);
        ctx.fill();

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

        // Airborne Double-Jump Halo
        if (!player.onGround && player.airJumps > 0) {
            ctx.strokeStyle = 'rgba(255, 232, 133, 0.68)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(0, -42, 7, 2.4, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();

        // Aegis Shield Bubble
        if (activePowers.shield) {
            ctx.save();
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
            ctx.fillStyle = 'rgba(125, 211, 252, 0.14)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, bottom - 19, 25 + Math.sin(worldTime * 5) * 1.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
    }

    function drawCanvasHud() {
        const barW = 240;
        const barH = 6;
        const bx = (WORLD_W - barW) * 0.5;
        const by = 16;

        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
        ctx.beginPath();
        ctx.roundRect(bx - 16, by - 7, barW + 32, 20, 10);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, barH, 3);
        ctx.fill();

        const maxX = Math.max(1, level.goal.x - level.spawn.x);
        const prog = clamp((player.x - level.spawn.x) / maxX, 0, 1);
        ctx.fillStyle = '#ffd966';
        ctx.beginPath();
        ctx.roundRect(bx, by, barW * prog, barH, 3);
        ctx.fill();

        const cpProg = clamp((level.checkpoint.x - level.spawn.x) / maxX, 0.1, 0.9);
        ctx.fillStyle = level.checkpoint.activated ? '#ffe066' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(bx + barW * cpProg, by + barH * 0.5, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff1a8';
        ctx.beginPath();
        ctx.arc(bx + barW, by + barH * 0.5, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx + barW * prog, by + barH * 0.5, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Dash Ready Indicator on Top-Left of Canvas
        const lang = getLang();
        const dashReady = player.dashReady && player.dashCooldown <= 0;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
        ctx.beginPath();
        ctx.roundRect(16, 11, 118, 24, 9);
        ctx.fill();
        ctx.fillStyle = dashReady ? '#5eead4' : '#64748b';
        ctx.font = '800 12px ui-monospace, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(dashReady ? (lang === 'zh' ? '⚡ 冲刺就绪' : '⚡ DASH READY') : (lang === 'zh' ? '⚡ 充能中…' : '⚡ RECHARGING'), 26, 23);

        // Active Timed Power-up Bars (Top-Right of Canvas)
        let py = 12;
        for (const key of ['magnet', 'feather', 'comet']) {
            if (activePowers[key] <= 0) continue;
            const meta = POWERUP_META[key];
            const frac = clamp(activePowers[key] / meta.dur, 0, 1);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
            ctx.beginPath();
            ctx.roundRect(WORLD_W - 148, py, 132, 22, 8);
            ctx.fill();
            ctx.fillStyle = meta.color;
            ctx.globalAlpha = 0.28;
            ctx.beginPath();
            ctx.roundRect(WORLD_W - 148, py, 132 * frac, 22, 8);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#fffaf0';
            ctx.font = '700 11px system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(`${lang === 'zh' ? meta.nameZh : meta.nameEn} ${activePowers[key].toFixed(1)}s`, WORLD_W - 138, py + 11.5);
            py += 26;
        }

        // Active Combo Pill
        if (combo > 1 && comboTimer > 0) {
            ctx.fillStyle = 'rgba(255, 217, 102, 0.95)';
            ctx.font = '800 13px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(formatStr(tr('platformerCombo', '连击 ×{combo}', 'COMBO ×{combo}'), { combo }), bx + barW + 24, by + 3);
        }

        // Brief Stage & Weather Intro Toast
        if (running && stageIntroTimer > 0) {
            const biome = BIOMES[level.theme % BIOMES.length];
            const a = clamp(Math.min(stageIntroTimer, 2.4 - stageIntroTimer) * 2.5, 0, 1);
            ctx.globalAlpha = a;
            ctx.fillStyle = 'rgba(14, 19, 32, 0.72)';
            ctx.beginPath();
            ctx.roundRect(WORLD_W * 0.5 - 175, 48, 350, 34, 17);
            ctx.fill();
            ctx.fillStyle = '#fff8e1';
            ctx.font = '700 13px system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const txt = lang === 'zh'
                ? `第 ${levelIndex} 关 · ${biome.nameZh} · 天象「${level.weather.nameZh}」`
                : `Stage ${levelIndex} · ${biome.nameEn} · ${level.weather.nameEn}`;
            ctx.fillText(txt, WORLD_W * 0.5, 65);
        }

        ctx.restore();
    }

    function drawOverlayBanner(title, subtitle) {
        ctx.save();
        ctx.fillStyle = 'rgba(13, 21, 36, 0.34)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);

        const cardW = 490;
        const cardH = 118;
        const cx = (WORLD_W - cardW) * 0.5;
        const cy = (WORLD_H - cardH) * 0.5 - 12;

        ctx.fillStyle = 'rgba(18, 28, 46, 0.88)';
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
        ctx.fillText(title, WORLD_W * 0.5, cy + 42);

        ctx.fillStyle = '#d7e3f4';
        ctx.font = '600 14.5px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
        ctx.fillText(subtitle, WORLD_W * 0.5, cy + 82);
        ctx.restore();
    }

    function draw() {
        if (!level) return;
        const biome = BIOMES[level.theme % BIOMES.length];

        ctx.save();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        if (shakeTime > 0) {
            ctx.translate((Math.random() - 0.5) * 2 * shakeMag, (Math.random() - 0.5) * 2 * shakeMag);
        }

        drawBackground(biome);

        ctx.save();
        ctx.translate(-Math.round(cameraX), 0);

        for (const u of level.updrafts) drawUpdraft(u);

        for (const p of level.platforms) {
            if (p.x + p.w < cameraX - 80 || p.x > cameraX + WORLD_W + 80) continue;
            drawPlatform(p, biome);
        }

        for (const s of level.springs) drawSpring(s);
        for (const hz of level.hazards) drawHazard(hz, biome);
        for (const ch of level.chests) drawChest(ch);

        drawCheckpoint(level.checkpoint);
        drawGoalBeacon(level.goal);

        for (const cr of level.crystals) drawDashCrystal(cr);
        for (const pu of level.powerups) drawPowerup(pu);
        for (const sh of level.shards) drawShard(sh);

        for (const star of level.stars) {
            if (!star.got && star.x > cameraX - 40 && star.x < cameraX + WORLD_W + 40) drawStar(star);
        }
        for (const sf of level.starfalls) {
            drawStar({ x: sf.x, y: sf.y, baseY: sf.y, phase: 0 });
        }

        for (const e of level.enemies) drawEnemy(e);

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

        for (const pt of particles) {
            ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        drawPlayer();

        for (const ft of floatTexts) {
            ctx.save();
            ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
            ctx.font = '800 14.5px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x, ft.y);
            ctx.restore();
        }

        ctx.restore();

        drawCanvasHud();

        if (!running && !finished && !levelClear && !choosingRelic) {
            drawOverlayBanner(
                tr('platformerTitle', '星光冲刺', 'Starbound Sprint'),
                tr('platformerStartPrompt', '空格跳跃 · Shift 冲刺 · 点击画面出发探索', 'Space to Jump · Shift to Star-Dash · Click to Begin')
            );
        } else if (paused) {
            drawOverlayBanner(
                tr('pausedStatus', '已暂停', 'Paused'),
                tr('platformerPausedPrompt', '已暂停 · 按 P 或点击继续', 'Paused · Press P or Resume to continue')
            );
        } else if (levelClear && !choosingRelic) {
            drawOverlayBanner(
                tr('platformerWin', '抵达星光信标！', 'Beacon reached!'),
                tr('platformerLevelClear', '信标已点亮！即将揭晓星辉赐福…', 'Beacon lit! Star Relic draft incoming…')
            );
        } else if (finished) {
            drawOverlayBanner(
                tr('gameOver', '游戏结束', 'Game Over'),
                tr('platformerGameOverPrompt', '按回车或点击“新游戏”开启全新随机征程', 'Press Enter or New Game for a fresh random run')
            );
        }

        ctx.restore();
    }

    // =========================================================================
    // 9. Main Loop & Input Bindings
    // =========================================================================
    function syncDirectionInput() {
        input.left = keyMap.has('ArrowLeft') || keyMap.has('KeyA') || Boolean(touchLeftBtn && touchLeftBtn.classList.contains('active'));
        input.right = keyMap.has('ArrowRight') || keyMap.has('KeyD') || Boolean(touchRightBtn && touchRightBtn.classList.contains('active'));
    }

    function frame(ts) {
        if (!lastFrameTs) lastFrameTs = ts;
        const rawDt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000));
        lastFrameTs = ts;

        if (running && !paused && !finished && !levelClear && !choosingRelic) {
            if (hitstopTimer > 0) {
                hitstopTimer = Math.max(0, hitstopTimer - rawDt);
            } else {
                accumulator += rawDt;
                while (accumulator >= FIXED_DT) {
                    stepPhysics(FIXED_DT);
                    accumulator -= FIXED_DT;
                    if (!running || finished || levelClear || choosingRelic) {
                        accumulator = 0;
                        break;
                    }
                }
            }
        } else {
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
        if (choosingRelic) {
            if (e.key === '1') { e.preventDefault(); selectRelicChoice(0); }
            else if (e.key === '2') { e.preventDefault(); selectRelicChoice(1); }
            else if (e.key === '3') { e.preventDefault(); selectRelicChoice(2); }
            return;
        }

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
        } else if (['ShiftLeft', 'ShiftRight', 'KeyK', 'KeyX'].includes(e.code) && !e.repeat) {
            e.preventDefault();
            triggerDashPress();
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
        if (touchDashBtn) touchDashBtn.classList.remove('active');
    });

    canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (choosingRelic) return;
        if (finished) newGame(true);
        else if (!running || paused) startOrTogglePause();
        else triggerJumpPress();
    });

    canvas.addEventListener('pointerup', () => triggerJumpRelease());

    function bindHoldButton(btn, onPress, onRelease) {
        if (!btn) return;
        const press = (e) => { e.preventDefault(); btn.classList.add('active'); onPress(); };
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
        if (!running && !finished && !levelClear && !choosingRelic) startOrTogglePause();
        syncDirectionInput();
    }, syncDirectionInput);

    bindHoldButton(touchRightBtn, () => {
        if (!running && !finished && !levelClear && !choosingRelic) startOrTogglePause();
        syncDirectionInput();
    }, syncDirectionInput);

    bindHoldButton(touchJumpBtn, triggerJumpPress, triggerJumpRelease);
    bindHoldButton(touchDashBtn, triggerDashPress, () => {});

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
