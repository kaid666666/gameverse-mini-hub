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
        GLIDE_FALL_SPEED: 135,
        EMPOWERED_GLIDE_SPEED: 64,
        MOVE_SPEED: 295,
        BOOST_SPEED_MULT: 1.48,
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
        LEDGE_SNAP_X: 7,
        CORNER_MANTLE_Y: 11,
        INVULN_TIME: 1.4,
        HITSTOP_TIME: 0.042,
        PLAYER_W: 28,
        PLAYER_H: 38
    };

    const BEST_KEY = 'platformerBestScore';
    const MUTE_KEY = 'platformerMuted';
    const CODEX_KEY = 'platformerRelicCodex';
    const BEST_STAGE_KEY = 'platformerBestStage';
    const SRANK_KEY = 'platformerSRanks';
    const MODE_KEY = 'platformerMode';
    const GUIDE_TOUR_KEY = 'platformerGuideTourSeen';
    const DAILY_BEST_KEY = 'platformerDailyBest';
    const GHOST_STORE_KEY = 'platformerGhostsV1';

    function getDailyDateKey() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function computeDailySeed(dateStr) {
        const str = `STARBOUND_DAILY:${dateStr || getDailyDateKey()}`;
        let h = 0x811c9dc5;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h || 1337;
    }

    // =========================================================================
    // 2. Five Stage Archetypes, Relics, Power-ups, Weather & 5 Biomes
    // =========================================================================
    const ARCHETYPES = [
        { id: 'cliffDive', nameZh: '断崖俯冲', nameEn: 'Cliff Dive' },
        { id: 'windAscent', nameZh: '扶摇登阶', nameEn: 'Sky Ascent' },
        { id: 'portalOdyssey', nameZh: '星门折跃', nameEn: 'Twin Portals' },
        { id: 'dualTrack', nameZh: '双轨秘境', nameEn: 'Dual Track' },
        { id: 'kineticSpeedway', nameZh: '极速星轨', nameEn: 'Speedway' }
    ];

    const RELIC_POOL = [
        { id: 'extraJump', icon: '✦', nameZh: '青云之羽', nameEn: 'Cloud Plume', descZh: '空中跳跃次数永久 +1，轻松探索高空秘境。', descEn: '+1 permanent mid-air jump for soaring routes.', tagZh: '机动强化', tagEn: 'MOBILITY' },
        { id: 'fastDash', icon: '⚡', nameZh: '雷光印记', nameEn: 'Volt Crest', descZh: '星光冲刺冷却缩短 35%，冲刺速度与距离显著提升。', descEn: '35% shorter Star-Dash cooldown with longer burst.', tagZh: '冲刺核心', tagEn: 'DASH' },
        { id: 'magnetAura', icon: '◎', nameZh: '聚星罗盘', nameEn: 'Star Compass', descZh: '永久开启 145px 吸星磁场，沿途星光自动飞向身旁。', descEn: 'Permanent 145px passive star magnet aura.', tagZh: '探索收集', tagEn: 'MAGNET' },
        { id: 'stageShield', icon: '◈', nameZh: '星穹护符', nameEn: 'Aegis Charm', descZh: '立即获得星穹护盾，且此后每进入新一关自动刷新。', descEn: 'Gain a Shield now and refresh it every new stage.', tagZh: '容错守护', tagEn: 'SHIELD' },
        { id: 'glideCape', icon: '❖', nameZh: '御风披风', nameEn: 'Zephyr Cloak', descZh: '下落时长按跳跃即可御风滑翔，精准控落绝不失误。', descEn: 'Hold Jump while falling to glide softly through the air.', tagZh: '御风操控', tagEn: 'GLIDE' },
        { id: 'comboCore', icon: '★', nameZh: '连星棱镜', nameEn: 'Prism Core', descZh: '连击持续时间 +1.6 秒，所有星光与破敌得分 +35%。', descEn: '+1.6s combo window and +35% bonus on all points.', tagZh: '高分连击', tagEn: 'SCORE' },
        { id: 'vitalHeart', icon: '♥', nameZh: '星露心泉', nameEn: 'Starlight Heart', descZh: '立即恢复 1 颗生命并提升生命上限，走得更远。', descEn: 'Heal +1 Heart immediately and raise max vitality.', tagZh: '生命续航', tagEn: 'VITALITY' },
        { id: 'crystalEcho', icon: '✧', nameZh: '星晶共鸣', nameEn: 'Crystal Echo', descZh: '踩踏或冲刺击败怪物时，额外迸发 3 颗追踪星光！', descEn: 'Defeating enemies bursts 3 homing bonus stars!', tagZh: '破敌爆发', tagEn: 'BURST' }
    ];

    const WEATHERS = [
        { id: 'clear', nameZh: '静谧清晓', nameEn: 'Clear Dawn', gravMult: 1.0, speedMult: 1.0 },
        { id: 'tailwind', nameZh: '晴空顺风', nameEn: 'Tailwind', gravMult: 1.0, speedMult: 1.11 },
        { id: 'meteor', nameZh: '流星雨夜', nameEn: 'Meteor Shower', gravMult: 0.98, speedMult: 1.02 },
        { id: 'lunar', nameZh: '低重星域', nameEn: 'Lunar Drift', gravMult: 0.86, speedMult: 1.0 },
        { id: 'vault', nameZh: '秘宝星潮', nameEn: 'Gilded Vault', gravMult: 1.0, speedMult: 1.04 }
    ];

    const POWERUP_META = {
        magnet: { nameZh: '星磁光环', nameEn: 'Star Magnet', color: '#5ce1e6', dur: 10 },
        shield: { nameZh: '星穹护盾', nameEn: 'Aegis Shield', color: '#7dd3fc', dur: 0 },
        feather: { nameZh: '疾风羽翼', nameEn: 'Gale Feather', color: '#a7f3d0', dur: 10 },
        comet: { nameZh: '星陨极速', nameEn: 'Comet Surge', color: '#fbbf24', dur: 8.5 }
    };

    const BIOMES = [
        {
            nameZh: '晨曦草甸', nameEn: 'Sunlit Meadow',
            skyTop: '#5ca9e6', skyMid: '#9fd4f5', skyBot: '#fce2b6',
            sunColor: '#fff5cc', sunHalo: 'rgba(255, 232, 168, 0.36)', cloudColor: 'rgba(255, 252, 245, 0.78)',
            farMountain: '#7da9c9', midHills: '#64a382', nearHills: '#488868',
            platBodyTop: '#7b634b', platBodyBot: '#534031', platCap: '#6eb85f', platCapHighlight: '#a8e070', platTrim: '#488446',
            cloudTop: '#ffffff', cloudBot: '#d9ecfa', ferryTop: '#e8b96a', ferryBot: '#8b6542', ferryGlow: '#ffe599',
            thornColor: '#d9534f', thornRim: '#ffd1c9', moteColor: 'rgba(255, 246, 200, 0.65)', type: 'meadow'
        },
        {
            nameZh: '暮光峡谷', nameEn: 'Amber Canyon',
            skyTop: '#4a3a6b', skyMid: '#b55e6c', skyBot: '#f5b076',
            sunColor: '#ffdf9e', sunHalo: 'rgba(255, 178, 102, 0.36)', cloudColor: 'rgba(255, 210, 178, 0.45)',
            farMountain: '#7d4d64', midHills: '#9d5650', nearHills: '#72383b',
            platBodyTop: '#9c5c43', platBodyBot: '#613328', platCap: '#e09658', platCapHighlight: '#ffd08f', platTrim: '#874631',
            cloudTop: '#ffeedc', cloudBot: '#f0b89c', ferryTop: '#f0b965', ferryBot: '#7d4438', ferryGlow: '#ffd384',
            thornColor: '#e85d75', thornRim: '#ffd6de', moteColor: 'rgba(255, 210, 140, 0.58)', type: 'canyon'
        },
        {
            nameZh: '极光雪峰', nameEn: 'Aurora Peaks',
            skyTop: '#101d3b', skyMid: '#1f3b64', skyBot: '#396987',
            sunColor: '#e8f4ff', sunHalo: 'rgba(130, 232, 215, 0.28)', cloudColor: 'rgba(182, 214, 240, 0.22)',
            farMountain: '#244166', midHills: '#2f5878', nearHills: '#224461',
            platBodyTop: '#49637d', platBodyBot: '#2c3d52', platCap: '#d9f0ff', platCapHighlight: '#ffffff', platTrim: '#8eb8d9',
            cloudTop: '#eef9ff', cloudBot: '#a7cde8', ferryTop: '#89e0d0', ferryBot: '#2f6573', ferryGlow: '#9efce9',
            thornColor: '#ff708d', thornRim: '#ffe0e8', moteColor: 'rgba(220, 246, 255, 0.72)', type: 'aurora'
        },
        {
            nameZh: '星辉遗迹', nameEn: 'Starlight Ruins',
            skyTop: '#1b1738', skyMid: '#372c66', skyBot: '#785a8f',
            sunColor: '#fff0c4', sunHalo: 'rgba(244, 214, 152, 0.28)', cloudColor: 'rgba(202, 184, 235, 0.2)',
            farMountain: '#2d2452', midHills: '#3f326b', nearHills: '#2d2350',
            platBodyTop: '#564c78', platBodyBot: '#352e52', platCap: '#b5a3e0', platCapHighlight: '#e8dcff', platTrim: '#7c6aa8',
            cloudTop: '#f3ebff', cloudBot: '#c2b0e6', ferryTop: '#f5cc78', ferryBot: '#5c497a', ferryGlow: '#ffe79c',
            thornColor: '#f26a8d', thornRim: '#ffd4e0', moteColor: 'rgba(255, 232, 154, 0.72)', type: 'ruins'
        },
        {
            nameZh: '绯红云海', nameEn: 'Crimson Sky-Sea',
            skyTop: '#2a1630', skyMid: '#8a3248', skyBot: '#f09369',
            sunColor: '#ffe3b3', sunHalo: 'rgba(255, 160, 122, 0.36)', cloudColor: 'rgba(255, 206, 194, 0.36)',
            farMountain: '#5b2842', midHills: '#7d3448', nearHills: '#521f32',
            platBodyTop: '#593647', platBodyBot: '#361d2b', platCap: '#eb6e5b', platCapHighlight: '#ffc1a6', platTrim: '#8c373c',
            cloudTop: '#fff0ea', cloudBot: '#f4b5a6', ferryTop: '#f7c572', ferryBot: '#78343d', ferryGlow: '#ffe29c',
            thornColor: '#ff5277', thornRim: '#ffd9e3', moteColor: 'rgba(255, 214, 218, 0.75)', type: 'crimson'
        }
    ];

    // =========================================================================
    // 3. Deterministic PRNG & Exact 120Hz Kinematic Reachability Math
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

    function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
    function lerp(a, b, t) { return a + (b - a) * t; }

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
                if (Math.abs(vy) < PHYSICS.APEX_VY_THRESHOLD) g *= PHYSICS.APEX_GRAVITY_MULT;
                else if (vy > 0) g *= PHYSICS.FALL_GRAVITY_MULT;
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
            if (bMinLeft < aMaxRight + 14) {
                errors.push(`Platform overlap between #${a.id} and #${b.id}`);
            }
            const reachable = canReachPlatform(a, b, false) || (hasSpring && canReachPlatform(a, b, true));
            if (!reachable) {
                errors.push(`Unreachable jump from #${a.id} (y=${a.baseY}) to #${b.id} (y=${b.baseY})`);
            }
        }

        for (const e of level.enemies) {
            if (e.archetype === 'wisp') {
                if (e.baseY < 60 || e.baseY > WORLD_H - 120) errors.push('Wisp out of vertical bounds');
                continue;
            }
            const host = level.platforms.find(p => p.id === e.platId);
            if (!host) { errors.push(`Enemy missing host #${e.platId}`); continue; }
            if (e.minX < host.baseX + 4 || e.maxX + e.w > host.baseX + host.w - 4) {
                errors.push(`Enemy exceeds host #${host.id}`);
            }
        }

        for (const hz of level.hazards) {
            const host = level.platforms.find(p => p.id === hz.platId);
            if (!host) { errors.push(`Hazard missing host #${hz.platId}`); continue; }
            if (hz.x - host.baseX < 60 || (host.baseX + host.w) - (hz.x + hz.w) < 60) {
                errors.push(`Hazard margin too narrow on #${host.id}`);
            }
        }

        if (level.checkpoint.y < 80 || level.checkpoint.y > WORLD_H - 50) errors.push('Checkpoint out of bounds');
        if (level.goal.y < 40 || level.goal.y > WORLD_H - 80) errors.push('Goal out of bounds');
        if (!level.shards || level.shards.length !== 3) errors.push('Must contain 3 shards');

        return { ok: errors.length === 0, errors };
    }

    // =========================================================================
    // 4. Multi-Archetype Procedural Level Generator (5 Distinct Openings & Set-Pieces)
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
                y: clamp(sy, 70, WORLD_H - 90),
                baseY: clamp(sy, 70, WORLD_H - 90),
                phase: sx * 0.025,
                got: false,
                homing: false
            });
        }
    }

    function pickStageWeather(stage, rand) {
        if (stage === 1) return rand() < 0.5 ? WEATHERS[0] : WEATHERS[1];
        return WEATHERS[Math.floor(rand() * WEATHERS.length)];
    }

    function pickStageBiomeAndArchetype(stage, runSeed) {
        const runRand = createRng((runSeed ^ 0x9e3779b9) >>> 0);
        // Shuffle 5 biomes & 5 archetypes per run so every New Game starts in a fresh world & layout!
        const biomeOrder = [0, 1, 2, 3, 4];
        const archOrder = [0, 1, 2, 3, 4];
        for (let i = 4; i > 0; i--) {
            const j = Math.floor(runRand() * (i + 1));
            [biomeOrder[i], biomeOrder[j]] = [biomeOrder[j], biomeOrder[i]];
            const k = Math.floor(runRand() * (i + 1));
            [archOrder[i], archOrder[k]] = [archOrder[k], archOrder[i]];
        }
        return {
            theme: biomeOrder[(stage - 1) % biomeOrder.length],
            archetype: ARCHETYPES[archOrder[(stage - 1) % archOrder.length]]
        };
    }

    function generateLevelCandidate(stage, seed, runSeed) {
        const rand = createRng(seed);
        const { theme, archetype } = pickStageBiomeAndArchetype(stage, runSeed || seed);
        const weather = pickStageWeather(stage, rand);
        const isChase = stage % 3 === 0;

        const platforms = [];
        const stars = [];
        const shards = [];
        const enemies = [];
        const springs = [];
        const hazards = [];
        const updrafts = [];
        const crystals = [];
        const powerups = [];
        const chests = [];
        const rings = [];       // Sky Star-Ring Boosters
        const portals = [];     // Paired Twin Star-Portals (Cyan Entry -> Amber Exit)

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
                kind: opts.kind || 'stone', // ground | stone | cloud | moving | crumble | boost
                mainPath: opts.mainPath !== false,
                moveAxis: opts.moveAxis || null,
                moveAmp: opts.moveAmp || 0,
                moveSpeed: opts.moveSpeed || 0,
                movePhase: opts.movePhase || 0,
                dx: 0, dy: 0, dipY: 0, dipVel: 0,
                crumbleState: 'solid',
                crumbleTimer: 0,
                landmark: opts.landmark || null, // arch | torii | pillars | signpost
                decorSeed: rand()
            };
            platforms.push(p);
            return p;
        }

        const powerTypes = ['magnet', 'shield', 'feather', 'comet'];
        const randPowerType = () => powerTypes[Math.floor(rand() * powerTypes.length)];

        // =====================================================================
        // OPENING SET-PIECE: 5 Radically Distinct Start Elevations & Layouts!
        // =====================================================================
        let prev = null;
        let spawn = { x: 68, y: 380 };

        if (archetype.id === 'cliffDive') {
            // High Sky Cliff Launch -> Cascading Waterfall Descent + Star-Ring!
            prev = addPlatform({ x: 0, y: 196, w: 235, h: 356, kind: 'ground', landmark: 'arch' });
            spawn = { x: 74, y: prev.baseY - PHYSICS.PLAYER_H };
            stars.push({ x: 165, y: 156, baseY: 156, phase: 0.4, got: false, homing: false });
            stars.push({ x: 205, y: 148, baseY: 148, phase: 1.0, got: false, homing: false });

            const drop1 = addPlatform({ x: 315, y: 288, w: 150, h: 24, kind: 'cloud' });
            buildStarArc(stars, prev, drop1, 3, 28);
            rings.push({ x: 278, y: 204, cooldown: 0, phase: 0.2 });

            const drop2 = addPlatform({ x: 545, y: 392, w: 175, h: 26, kind: 'stone' });
            buildStarArc(stars, drop1, drop2, 3, 24);
            prev = drop2;
        } else if (archetype.id === 'windAscent') {
            // Sunken Valley -> Immediate Swirling Wind Updraft + Spring Tower!
            prev = addPlatform({ x: 0, y: 458, w: 245, h: 92, kind: 'ground', landmark: 'signpost' });
            spawn = { x: 64, y: prev.baseY - PHYSICS.PLAYER_H };
            springs.push({ platId: prev.id, x: 185, y: prev.baseY - 14, w: 34, h: 14, compress: 0 });
            updrafts.push({ x: 255, y: 215, w: 46, h: 260, phase: 0.5 });

            const tower1 = addPlatform({ x: 326, y: 316, w: 158, h: 24, kind: 'stone' });
            buildStarArc(stars, prev, tower1, 4, 82);

            const tower2 = addPlatform({ x: 556, y: 242, w: 162, h: 22, kind: 'cloud' });
            buildStarArc(stars, tower1, tower2, 3, 50);
            prev = tower2;
        } else if (archetype.id === 'portalOdyssey') {
            // Mid-Elevation Arcane Terrace + Early Twin Star-Portal Shortcut!
            prev = addPlatform({ x: 0, y: 342, w: 258, h: 208, kind: 'ground', landmark: 'pillars' });
            spawn = { x: 62, y: prev.baseY - PHYSICS.PLAYER_H };
            stars.push({ x: 152, y: 302, baseY: 302, phase: 0.3, got: false, homing: false });

            const mid1 = addPlatform({ x: 332, y: 368, w: 148, h: 24, kind: 'stone' });
            buildStarArc(stars, prev, mid1, 2, 44);
            const mid2 = addPlatform({ x: 554, y: 292, w: 175, h: 24, kind: 'stone' });
            buildStarArc(stars, mid1, mid2, 3, 46);

            // Twin Star-Portal right from the opening sanctuary directly over mid1 onto mid2's high sky bonus!
            portals.push({
                ax: prev.baseX + prev.w - 42,
                ay: prev.baseY - 46,
                bx: mid2.baseX + 44,
                by: mid2.baseY - 82,
                cooldown: 0,
                phase: 0
            });
            stars.push({ x: mid2.baseX + 86, y: mid2.baseY - 90, baseY: mid2.baseY - 90, phase: 1.2, got: false, homing: false });
            stars.push({ x: mid2.baseX + 124, y: mid2.baseY - 76, baseY: mid2.baseY - 76, phase: 1.8, got: false, homing: false });
            prev = mid2;
        } else if (archetype.id === 'dualTrack') {
            // Twin-Route Y-Junction: High-Sky Cloud Track above Lower Canyon Road!
            prev = addPlatform({ x: 0, y: 392, w: 252, h: 158, kind: 'ground', landmark: 'torii' });
            spawn = { x: 60, y: prev.baseY - PHYSICS.PLAYER_H };
            springs.push({ platId: prev.id, x: 154, y: prev.baseY - 14, w: 34, h: 14, compress: 0 });

            // Lower Main Path
            const low1 = addPlatform({ x: 326, y: 416, w: 170, h: 26, kind: 'stone' });
            const low2 = addPlatform({ x: 568, y: 378, w: 175, h: 26, kind: 'stone' });
            buildStarArc(stars, prev, low1, 2, 36);
            buildStarArc(stars, low1, low2, 2, 40);

            // Parallel High-Sky Bonus Route directly overhead!
            const hi1 = addPlatform({ x: 334, y: 244, w: 145, h: 18, kind: 'cloud', mainPath: false });
            const hi2 = addPlatform({ x: 554, y: 218, w: 158, h: 18, kind: 'cloud', mainPath: false });
            rings.push({ x: 515, y: 204, cooldown: 0, phase: 0.7 });
            stars.push({ x: hi1.baseX + 42, y: hi1.baseY - 32, baseY: hi1.baseY - 32, phase: 0.4, got: false, homing: false });
            stars.push({ x: hi1.baseX + 98, y: hi1.baseY - 32, baseY: hi1.baseY - 32, phase: 1.0, got: false, homing: false });
            stars.push({ x: hi2.baseX + 45, y: hi2.baseY - 32, baseY: hi2.baseY - 32, phase: 1.6, got: false, homing: false });
            powerups.push({ x: hi2.baseX + 108, y: hi2.baseY - 36, baseY: hi2.baseY - 36, type: randPowerType(), got: false, phase: 0.8 });
            prev = low2;
        } else {
            // Kinetic Speedway: Animated Boost-Strip Runway + Star-Ring Vault!
            prev = addPlatform({ x: 0, y: 422, w: 288, h: 126, kind: 'boost', landmark: 'signpost' });
            spawn = { x: 56, y: prev.baseY - PHYSICS.PLAYER_H };
            stars.push({ x: 165, y: 382, baseY: 382, phase: 0.2, got: false, homing: false });
            stars.push({ x: 215, y: 382, baseY: 382, phase: 0.7, got: false, homing: false });

            const fast1 = addPlatform({ x: 368, y: 374, w: 175, h: 24, kind: 'boost' });
            rings.push({ x: 330, y: 336, cooldown: 0, phase: 0.3 });
            buildStarArc(stars, prev, fast1, 3, 44);
            prev = fast1;
        }

        // =====================================================================
        // DYNAMIC MID-STAGE BEATS (Tailored by Archetype + Stage Progression)
        // =====================================================================
        const totalBeats = 7 + Math.min(4, Math.floor((stage - 1) * 0.85));
        const checkpointBeat = Math.floor(totalBeats / 2);
        let checkpointPlat = null;
        let lastBeatType = 'opening';
        let secretPlaced = false;
        let portalCount = portals.length;

        for (let b = 0; b < totalBeats; b++) {
            // Midpoint Sanctuary Checkpoint + Collectible Power-up
            if (b === checkpointBeat) {
                const targetY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 60), 265, 425);
                const safeGap = computeSafeGap(prev.baseY - targetY, false);
                const gap = clamp(Math.floor(safeGap * (0.62 + rand() * 0.16)), 64, safeGap);
                const cp = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w: 220,
                    h: 28,
                    kind: 'stone',
                    landmark: theme === 4 ? 'torii' : (theme === 3 ? 'pillars' : 'arch')
                });
                buildStarArc(stars, prev, cp, 2, 42);
                powerups.push({
                    x: cp.baseX + cp.w - 42,
                    y: cp.baseY - 38,
                    baseY: cp.baseY - 38,
                    type: randPowerType(),
                    got: false,
                    phase: rand() * Math.PI * 2
                });
                checkpointPlat = cp;
                prev = cp;
                lastBeatType = 'checkpoint';
                continue;
            }

            const roll = rand();
            let beatType = 'steps';
            // Bias beat weights gently by stage archetype (and forward-momentum flow on Chase Climax stages!)
            if (lastBeatType !== 'speed' && ((isChase && roll < 0.36) || (archetype.id === 'kineticSpeedway' && roll < 0.34) || roll < 0.14)) {
                beatType = 'speed';
            } else if (lastBeatType !== 'spring' && prev.baseY >= 325 && roll < (isChase ? 0.50 : 0.30)) {
                beatType = 'spring';
            } else if (lastBeatType !== 'crumble' && roll >= 0.30 && roll < 0.45) {
                beatType = 'crumble';
            } else if (!isChase && lastBeatType !== 'ferry' && (stage >= 2 || b > checkpointBeat) && roll >= 0.45 && roll < 0.60) {
                beatType = 'ferry';
            } else if (lastBeatType !== 'guardian' && roll >= 0.60 && roll < 0.80) {
                beatType = 'guardian';
            } else if (lastBeatType !== 'thorn' && (stage >= 2 || b >= 2) && roll >= 0.80 && roll < 0.91) {
                beatType = 'thorn';
            } else {
                beatType = 'steps';
            }

            if (beatType === 'speed') {
                // High-speed Boost Runway + Mid-Air Star-Ring Vault!
                const targetY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 70), 255, 430);
                const safeGap = computeSafeGap(prev.baseY - targetY, false);
                const gap = clamp(Math.floor(safeGap * 0.62), 64, safeGap);
                const runway = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w: 195 + Math.floor(rand() * 45),
                    h: 24,
                    kind: 'boost'
                });
                rings.push({
                    x: lerp(prev.baseX + prev.w, runway.baseX, 0.5),
                    y: clamp(Math.min(prev.baseY, runway.baseY) - 56, 86, 360),
                    cooldown: 0,
                    phase: rand() * Math.PI * 2
                });
                buildStarArc(stars, prev, runway, 3, 46);
                prev = runway;
            } else if (beatType === 'spring') {
                const springX = prev.baseX + prev.w - 50;
                springs.push({ platId: prev.id, x: springX, y: prev.baseY - 14, w: 34, h: 14, compress: 0 });
                const climb = 112 + Math.floor(rand() * 46);
                const targetY = clamp(prev.baseY - climb, 170, 310);
                const safeGap = computeSafeGap(prev.baseY - targetY, true);
                const gap = clamp(Math.floor(safeGap * (0.58 + rand() * 0.2)), 76, Math.min(170, safeGap));
                const highPlat = addPlatform({
                    x: prev.baseX + prev.w + gap,
                    y: targetY,
                    w: 178 + Math.floor(rand() * 45),
                    h: 24,
                    kind: 'stone'
                });
                buildStarArc(stars, prev, highPlat, 4, 88);
                crystals.push({
                    x: lerp(prev.baseX + prev.w, highPlat.baseX, 0.52),
                    y: Math.min(prev.baseY, highPlat.baseY) - 92,
                    cooldown: 0,
                    phase: rand() * Math.PI * 2
                });
                prev = highPlat;
            } else if (beatType === 'crumble') {
                const y1 = clamp(prev.baseY - (Math.floor(rand() * 76) - 44), 225, 420);
                const safe1 = computeSafeGap(prev.baseY - y1, false);
                const c1 = addPlatform({
                    x: prev.baseX + prev.w + clamp(Math.floor(safe1 * 0.56), 58, safe1 - 8),
                    y: y1,
                    w: 112 + Math.floor(rand() * 18),
                    h: 20,
                    kind: 'crumble'
                });
                buildStarArc(stars, prev, c1, 2, 42);
                const y2 = clamp(y1 - (Math.floor(rand() * 72) - 36), 220, 420);
                const safe2 = computeSafeGap(y1 - y2, false);
                const landing = addPlatform({
                    x: c1.baseX + c1.w + clamp(Math.floor(safe2 * 0.54), 56, safe2 - 8),
                    y: y2,
                    w: 162 + Math.floor(rand() * 38),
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
                    const safeGap = computeSafeGap(prev.baseY - targetY, false);
                    const boardGap = clamp(Math.floor(safeGap * 0.54), 56, safeGap - 14);
                    const ferryW = 118 + Math.floor(rand() * 24);
                    const baseX = prev.baseX + prev.w + boardGap + amp;
                    addPlatform({
                        x: baseX, y: targetY, w: ferryW, h: 20, kind: 'moving',
                        moveAxis: 'x', moveAmp: amp, moveSpeed: 1.35 + Math.min(0.65, stage * 0.1), movePhase: rand() * Math.PI * 2
                    });
                    stars.push({ x: baseX + ferryW * 0.5, y: targetY - 54, baseY: targetY - 54, phase: baseX * 0.02, got: false, homing: false });
                    const afterY = clamp(targetY + Math.floor((rand() - 0.5) * 60), 240, 425);
                    const afterSafe = computeSafeGap(targetY - afterY, false);
                    const landing = addPlatform({
                        x: baseX + amp + ferryW + clamp(Math.floor(afterSafe * 0.54), 56, afterSafe - 14),
                        y: afterY, w: 155 + Math.floor(rand() * 44), h: 24, kind: 'stone'
                    });
                    prev = landing;
                } else {
                    const amp = 42 + Math.floor(rand() * 22);
                    const baseY = clamp(prev.baseY - 12, 245, 375);
                    const safeGap = computeSafeGap(prev.baseY - (baseY + amp), false);
                    const ferryW = 116 + Math.floor(rand() * 22);
                    const ferry = addPlatform({
                        x: prev.baseX + prev.w + clamp(Math.floor(safeGap * 0.56), 58, safeGap - 12),
                        y: baseY, w: ferryW, h: 20, kind: 'moving',
                        moveAxis: 'y', moveAmp: amp, moveSpeed: 1.45 + Math.min(0.55, stage * 0.09), movePhase: rand() * Math.PI * 2
                    });
                    stars.push({ x: ferry.baseX + ferryW * 0.5, y: baseY - amp - 44, baseY: baseY - amp - 44, phase: ferry.baseX * 0.02, got: false, homing: false });
                    const highExitY = clamp(baseY - amp - Math.floor(rand() * 35), 185, 360);
                    const exitSafe = computeSafeGap((baseY - amp) - highExitY, false);
                    const landing = addPlatform({
                        x: ferry.baseX + ferryW + clamp(Math.floor(exitSafe * 0.58), 60, exitSafe - 12),
                        y: highExitY, w: 155 + Math.floor(rand() * 40), h: 24, kind: 'stone'
                    });
                    prev = landing;
                }
            } else if (beatType === 'guardian') {
                const targetY = clamp(prev.baseY - (Math.floor(rand() * 126) - 66), 225, 430);
                const safeGap = computeSafeGap(prev.baseY - targetY, false);
                const ridge = addPlatform({
                    x: prev.baseX + prev.w + clamp(Math.floor(safeGap * (0.62 + rand() * 0.2)), 64, safeGap),
                    y: targetY, w: 215 + Math.floor(rand() * 55), h: 26, kind: 'stone'
                });
                const isHopper = rand() < 0.44;
                const ew = 30, eh = 28;
                const patrolMin = ridge.baseX + 26;
                const patrolMax = ridge.baseX + ridge.w - ew - 26;
                enemies.push({
                    platId: ridge.id,
                    archetype: isHopper ? 'hopper' : 'patrol',
                    x: lerp(patrolMin, patrolMax, 0.5 + (rand() - 0.5) * 0.35),
                    y: ridge.baseY - eh, baseY: ridge.baseY - eh,
                    w: ew, h: eh, minX: patrolMin, maxX: patrolMax,
                    dir: rand() < 0.5 ? 1 : -1,
                    speed: isHopper ? 38 : (56 + Math.min(44, stage * 6) + rand() * 14),
                    vy: 0, hopTimer: 0.7 + rand() * 0.8,
                    dead: false, squish: 0, walkPhase: rand() * Math.PI * 2, tint: theme
                });

                // High-Sky Secret Terrace with Wind Updraft + Mystery Relic Chest!
                if (!secretPlaced && ridge.baseY >= 265) {
                    secretPlaced = true;
                    const secretW = 152;
                    const secretX = ridge.baseX + Math.round((ridge.w - secretW) * 0.5);
                    const secretY = clamp(ridge.baseY - 128, 118, 210);
                    addPlatform({ x: secretX, y: secretY, w: secretW, h: 18, kind: 'cloud', mainPath: false });
                    updrafts.push({ x: ridge.baseX + 26, y: secretY - 10, w: 44, h: ridge.baseY - secretY + 10, phase: rand() * Math.PI * 2 });
                    chests.push({ x: secretX + Math.round(secretW * 0.5) - 16, y: secretY - 26, w: 32, h: 26, opened: false, openAnim: 0, reward: randPowerType() });
                    stars.push({ x: secretX + 28, y: secretY - 34, baseY: secretY - 34, phase: 0.3, got: false, homing: false });
                    stars.push({ x: secretX + secretW - 28, y: secretY - 34, baseY: secretY - 34, phase: 1.5, got: false, homing: false });
                } else if (ridge.baseY > 235 && rand() < 0.65) {
                    const cloudW = 108;
                    const cloudX = ridge.baseX + Math.round((ridge.w - cloudW) * 0.5);
                    const cloudY = ridge.baseY - 82;
                    addPlatform({ x: cloudX, y: cloudY, w: cloudW, h: 16, kind: 'cloud', mainPath: false });
                    stars.push({ x: cloudX + 30, y: cloudY - 30, baseY: cloudY - 30, phase: 0.3, got: false, homing: false });
                    stars.push({ x: cloudX + cloudW - 30, y: cloudY - 30, baseY: cloudY - 30, phase: 1.5, got: false, homing: false });
                } else {
                    stars.push({ x: ridge.baseX + ridge.w * 0.5, y: ridge.baseY - 62, baseY: ridge.baseY - 62, phase: ridge.baseX * 0.02, got: false, homing: false });
                }
                prev = ridge;
            } else if (beatType === 'thorn') {
                const targetY = clamp(prev.baseY - (Math.floor(rand() * 116) - 62), 225, 430);
                const safeGap = computeSafeGap(prev.baseY - targetY, false);
                const terrace = addPlatform({
                    x: prev.baseX + prev.w + clamp(Math.floor(safeGap * (0.62 + rand() * 0.18)), 64, safeGap),
                    y: targetY, w: 232 + Math.floor(rand() * 44), h: 26, kind: 'stone'
                });
                const hzW = 42, hzH = 16;
                const hzX = terrace.baseX + Math.round((terrace.w - hzW) * 0.5);
                hazards.push({ platId: terrace.id, x: hzX, y: terrace.baseY - hzH, w: hzW, h: hzH });
                stars.push({ x: hzX - 10, y: terrace.baseY - 56, baseY: terrace.baseY - 56, phase: 0.5, got: false, homing: false });
                stars.push({ x: hzX + hzW * 0.5, y: terrace.baseY - 76, baseY: terrace.baseY - 76, phase: 1.2, got: false, homing: false });
                stars.push({ x: hzX + hzW + 10, y: terrace.baseY - 56, baseY: terrace.baseY - 56, phase: 1.9, got: false, homing: false });
                prev = terrace;
            } else {
                const stepCount = rand() < 0.55 ? 2 : 1;
                for (let s = 0; s < stepCount; s++) {
                    const targetY = clamp(prev.baseY - (Math.floor(rand() * 140) - 70), 210, 435);
                    const safeGap = computeSafeGap(prev.baseY - targetY, false);
                    const p = addPlatform({
                        x: prev.baseX + prev.w + clamp(Math.floor(safeGap * (0.58 + rand() * 0.24)), 62, safeGap),
                        y: targetY, w: 132 + Math.floor(rand() * 68), h: 22,
                        kind: rand() < 0.28 ? 'cloud' : 'stone'
                    });
                    if (s === 0) {
                        buildStarArc(stars, prev, p, 2, 46);
                        if (rand() < 0.36 && Math.min(prev.baseY, p.baseY) > 220) {
                            const wx = lerp(prev.baseX + prev.w, p.baseX, 0.5);
                            const wy = clamp(Math.min(prev.baseY, p.baseY) - 96, 100, 260);
                            enemies.push({
                                platId: p.id, archetype: 'wisp',
                                x: wx, y: wy, baseX: wx, baseY: wy,
                                w: 28, h: 24, minX: wx - 36, maxX: wx + 36,
                                dir: 1, speed: 1.9 + rand() * 0.7,
                                dead: false, squish: 0, walkPhase: rand() * Math.PI * 2, tint: theme
                            });
                        }
                    } else {
                        stars.push({ x: p.baseX + p.w * 0.5, y: p.baseY - 40, baseY: p.baseY - 40, phase: p.baseX * 0.03, got: false, homing: false });
                    }
                    prev = p;
                }
            }

            // Guarantee an exciting mid-stage Twin Star-Portal warp in Ruins / Portal Odyssey / Vault stages
            if (portalCount === 0 && b === checkpointBeat + 2 && prev.w >= 145 && (archetype.id === 'portalOdyssey' || theme === 3 || rand() < 0.45)) {
                const portalPlat = prev;
                const bonusY = clamp(portalPlat.baseY - 118, 120, 225);
                const bonusCloud = addPlatform({ x: portalPlat.baseX + 18, y: bonusY, w: 144, h: 18, kind: 'cloud', mainPath: false });
                portals.push({
                    ax: portalPlat.baseX + 34,
                    ay: portalPlat.baseY - 44,
                    bx: bonusCloud.baseX + 32,
                    by: bonusCloud.baseY - 46,
                    cooldown: 0,
                    phase: rand() * Math.PI * 2
                });
                stars.push({ x: bonusCloud.baseX + 78, y: bonusCloud.baseY - 32, baseY: bonusCloud.baseY - 32, phase: 0.4, got: false, homing: false });
                stars.push({ x: bonusCloud.baseX + 114, y: bonusCloud.baseY - 32, baseY: bonusCloud.baseY - 32, phase: 1.1, got: false, homing: false });
                portalCount++;
            }

            lastBeatType = beatType;
        }

        // Final Beacon Sanctuary
        const goalY = clamp(prev.baseY + Math.floor((rand() - 0.5) * 56), 240, 415);
        const goalSafe = computeSafeGap(prev.baseY - goalY, false);
        const goalPlat = addPlatform({
            x: prev.baseX + prev.w + clamp(Math.floor(goalSafe * 0.65), 64, goalSafe),
            y: goalY, w: 270, h: 88, kind: 'ground',
            landmark: theme === 4 ? 'torii' : 'arch'
        });
        buildStarArc(stars, prev, goalPlat, 3, 52);

        const mainPlats = platforms.filter(p => p.mainPath);
        if (!secretPlaced && mainPlats.length >= 4) {
            const host = mainPlats[Math.min(mainPlats.length - 2, 3)];
            const secretW = 144;
            const secretX = host.baseX + Math.round((host.w - secretW) * 0.5);
            const secretY = clamp(host.baseY - 122, 115, 220);
            addPlatform({ x: secretX, y: secretY, w: secretW, h: 18, kind: 'cloud', mainPath: false });
            updrafts.push({ x: host.baseX + Math.max(16, Math.round(host.w * 0.2)), y: secretY - 10, w: 44, h: host.baseY - secretY + 10, phase: rand() * Math.PI * 2 });
            chests.push({ x: secretX + Math.round(secretW * 0.5) - 16, y: secretY - 26, w: 32, h: 26, opened: false, openAnim: 0, reward: randPowerType() });
        }

        // Guarantee at least 1 Star-Ring & 1 Dash Crystal per stage (and extra ring on Chase Climax stages)
        if (!rings.length && mainPlats.length >= 5) {
            const a = mainPlats[1];
            const b = mainPlats[2];
            rings.push({ x: lerp(a.baseX + a.w, b.baseX, 0.5), y: clamp(Math.min(a.baseY, b.baseY) - 56, 90, 340), cooldown: 0, phase: 0.4 });
        }
        if (isChase && rings.length < 2 && mainPlats.length >= 7) {
            const a = mainPlats[mainPlats.length - 3];
            const b = mainPlats[mainPlats.length - 2];
            rings.push({ x: lerp(a.baseX + a.w, b.baseX, 0.5), y: clamp(Math.min(a.baseY, b.baseY) - 58, 90, 340), cooldown: 0, phase: 1.5 });
        }
        if (crystals.length < 1 && mainPlats.length >= 5) {
            const a = mainPlats[3];
            const b = mainPlats[4];
            crystals.push({ x: lerp(a.baseX + a.w, b.baseX, 0.5), y: clamp(Math.min(a.baseY, b.baseY) - 62, 90, 320), cooldown: 0, phase: 0.6 });
        }

        // Place exactly 3 Hidden Constellation Shards (◆)
        const shardAnchors = [
            mainPlats[Math.min(2, mainPlats.length - 1)],
            platforms.find(p => !p.mainPath) || mainPlats[Math.floor(mainPlats.length * 0.55)],
            mainPlats[Math.max(1, mainPlats.length - 2)]
        ];
        shardAnchors.forEach((p, idx) => {
            const sx = p.baseX + Math.round(p.w * (idx === 1 ? 0.5 : 0.72));
            const sy = clamp(p.baseY - (idx === 1 ? 58 : 88), 76, WORLD_H - 130);
            shards.push({ id: idx + 1, x: sx, y: sy, baseY: sy, phase: idx * 1.9, got: false });
        });

        if (!checkpointPlat) checkpointPlat = mainPlats[Math.floor(mainPlats.length / 2)];

        return {
            stage,
            seed,
            theme,
            archetype,
            weather,
            isChase,
            storm: isChase ? {
                active: true,
                x: -175,
                graceTimer: 1.75,
                speed: 146 + Math.min(34, Math.floor(stage / 3) * 8),
                pulse: 0
            } : null,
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
            rings,
            portals,
            starfalls: [],
            spawn,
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
            const candidate = generateLevelCandidate(stage, (baseSeed + attempt * 1013904223) >>> 0, runSeed);
            const check = verifyLevel(candidate);
            if (check.ok) {
                candidate.verified = true;
                return candidate;
            }
        }
        const fallback = generateLevelCandidate(stage, (stage * 7919 + 42) >>> 0, runSeed);
        fallback.verified = verifyLevel(fallback).ok;
        return fallback;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            WORLD_W, WORLD_H, FIXED_DT, PHYSICS, BIOMES, ARCHETYPES, WEATHERS, RELIC_POOL,
            computeSafeGap, canReachPlatform, generateVerifiedLevel, verifyLevel,
            getDailyDateKey, computeDailySeed
        };
    }

    if (typeof document === 'undefined') return;

    // =========================================================================
    // 5. Procedural Web Audio Sound Engine
    // =========================================================================
    const SoundFX = (() => {
        let ctx = null;
        let muted = false;
        function syncReadMute() {
            if (typeof window !== 'undefined' && window.GameVerse && window.GameVerse.audio) {
                return window.GameVerse.audio.isMuted();
            }
            try { return localStorage.getItem(MUTE_KEY) === '1' || localStorage.getItem('gameverseMuted') === '1'; } catch (_) { return muted; }
        }
        muted = syncReadMute();

        function ensure() {
            muted = syncReadMute();
            if (muted) return null;
            if (!ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return null;
                try { ctx = new AudioCtx(); } catch (_) { return null; }
            }
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            return ctx;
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
            gain.gain.linearRampToValueAtTime(vol || 0.1, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(gain);
            gain.connect(c.destination);
            osc.start(t0);
            osc.stop(t0 + dur + 0.02);
        }

        const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];

        return {
            isMuted: () => syncReadMute(),
            toggleMute() {
                if (typeof window !== 'undefined' && window.GameVerse && window.GameVerse.audio) {
                    muted = window.GameVerse.audio.toggleMute();
                    return muted;
                }
                muted = !muted;
                try {
                    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
                    localStorage.setItem('gameverseMuted', muted ? '1' : '0');
                } catch (_) {}
                return muted;
            },
            jump() { tone(260, 520, 0.12, 'triangle', 0.09); },
            doubleJump() { tone(440, 740, 0.13, 'sine', 0.085); tone(660, 990, 0.11, 'triangle', 0.05, 0.03); },
            dash() { tone(720, 290, 0.14, 'sawtooth', 0.065); tone(880, 1320, 0.12, 'sine', 0.075, 0.015); },
            ring() { tone(587.33, 1174.66, 0.18, 'sine', 0.095); tone(880, 1568, 0.16, 'triangle', 0.06, 0.03); },
            portal() { tone(330, 990, 0.22, 'sine', 0.09); tone(660, 1320, 0.2, 'triangle', 0.07, 0.05); },
            spring() { tone(210, 820, 0.22, 'triangle', 0.11); tone(420, 1040, 0.16, 'sine', 0.06, 0.04); },
            crystal() { tone(784, 1175, 0.13, 'sine', 0.085); tone(1175, 1568, 0.15, 'triangle', 0.06, 0.04); },
            crumble() { tone(165, 92, 0.12, 'square', 0.045); },
            star(combo) {
                const f = PENTATONIC[clamp((combo || 1) - 1, 0, PENTATONIC.length - 1)];
                tone(f, f * 1.03, 0.14, 'sine', 0.085);
                tone(f * 1.5, f * 1.52, 0.11, 'triangle', 0.04, 0.03);
            },
            shard() { tone(659.25, 880, 0.15, 'sine', 0.09, 0); tone(880, 1318.5, 0.22, 'triangle', 0.085, 0.06); tone(1318.5, 1760, 0.28, 'sine', 0.07, 0.13); },
            chest() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => tone(n, n * 1.02, 0.2, 'triangle', 0.08, i * 0.055)); },
            powerup() { tone(440, 660, 0.14, 'sine', 0.085); tone(660, 990, 0.18, 'triangle', 0.085, 0.06); },
            shieldBreak() { tone(520, 180, 0.18, 'triangle', 0.1); tone(880, 320, 0.14, 'sine', 0.06, 0.02); },
            stomp() { tone(190, 85, 0.09, 'sawtooth', 0.08); tone(340, 560, 0.12, 'triangle', 0.075, 0.04); },
            checkpoint() { tone(523.25, 523.25, 0.14, 'triangle', 0.08, 0); tone(659.25, 659.25, 0.14, 'triangle', 0.08, 0.08); tone(783.99, 1046.5, 0.26, 'sine', 0.09, 0.16); },
            relic() { [587.33, 783.99, 1174.66].forEach((n, i) => tone(n, n * 1.02, 0.24, 'sine', 0.085, i * 0.07)); },
            hurt() { tone(220, 92, 0.2, 'sawtooth', 0.085); },
            mantle() { tone(360, 540, 0.075, 'triangle', 0.055); },
            stormWarn() { tone(115, 76, 0.24, 'sawtooth', 0.06); tone(180, 128, 0.2, 'triangle', 0.04, 0.03); },
            ghostBeat() { tone(783.99, 1046.5, 0.16, 'sine', 0.085); tone(1046.5, 1568, 0.22, 'triangle', 0.07, 0.06); },
            clear() { [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone(n, n * 1.01, 0.24, 'triangle', 0.09, i * 0.085)); }
        };
    })();

    // =========================================================================
    // 6. DOM Setup & Runtime State
    // =========================================================================
    const canvas = document.getElementById('platformer-canvas');
    const startBtn = document.getElementById('platformer-start');
    const newBtn = document.getElementById('platformer-new');
    const muteBtn = document.getElementById('platformer-mute');
    const modeVoyageBtn = document.getElementById('platformer-mode-voyage');
    const modeBlitzBtn = document.getElementById('platformer-mode-blitz');
    const modeDailyBtn = document.getElementById('platformer-mode-daily');
    const statusEl = document.getElementById('platformer-status');
    const levelEl = document.getElementById('platformer-level');
    const archEl = document.getElementById('platformer-archetype');
    const weatherEl = document.getElementById('platformer-weather');
    const starsEl = document.getElementById('platformer-stars');
    const shardsEl = document.getElementById('platformer-shards');
    const scoreEl = document.getElementById('platformer-score');
    const bestEl = document.getElementById('platformer-best');
    const livesEl = document.getElementById('platformer-lives');
    const gamepadEl = document.getElementById('platformer-gamepad');
    const touchLeftBtn = document.getElementById('touch-left');
    const touchRightBtn = document.getElementById('touch-right');
    const touchJumpBtn = document.getElementById('touch-jump');
    const touchDashBtn = document.getElementById('touch-dash');

    const relicOverlayEl = document.getElementById('platformer-relic-overlay');
    const relicRankBadgeEl = document.getElementById('relic-rank-badge');
    const relicKickerEl = document.getElementById('relic-modal-kicker');
    const relicTitleEl = document.getElementById('relic-modal-title');
    const relicSubEl = document.getElementById('relic-modal-sub');
    const relicPreviewEl = document.getElementById('relic-next-preview');
    const relicGridEl = document.getElementById('relic-cards-grid');
    const relicHintEl = document.getElementById('relic-modal-hint');
    const relicsBarEl = document.getElementById('platformer-relics-bar');
    const codexEl = document.getElementById('platformer-codex');
    const guideDrawerEl = document.getElementById('platformer-guide-drawer');
    const guideTabsEl = document.getElementById('platformer-guide-tabs');
    const guideBodyEl = document.getElementById('platformer-guide-body');
    const guideJumpBtn = document.getElementById('platformer-guide-jump');
    const posterToolbarBtn = document.getElementById('platformer-poster');
    const relicPosterBtn = document.getElementById('platformer-relic-poster');
    const tourLayerEl = document.getElementById('guide-tour-layer');
    const tourHoleEl = document.getElementById('guide-tour-hole');
    const tourRingEl = document.getElementById('guide-tour-ring');
    const tourBubbleEl = document.getElementById('guide-tour-bubble');
    const tourSkipBtn = document.getElementById('guide-tour-skip');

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
    const gpState = { left: false, right: false, jump: false, dash: false, start: false, dpadL: false, dpadR: false, relicIdx: 0, connected: false };

    const storedMode = localStorage.getItem(MODE_KEY);
    let gameMode = (storedMode === 'blitz' || storedMode === 'daily') ? storedMode : 'voyage';
    let dailyDateKey = getDailyDateKey();
    let level = null;
    let levelIndex = 1;
    let runSeed = 0;
    let score = 0;
    let bestScore = readNum(BEST_KEY, 0);
    let bestStage = readNum(BEST_STAGE_KEY, 1);
    let totalSRanks = readNum(SRANK_KEY, 0);
    let discoveredRelics = readCodex();
    let maxLives = 3;
    let lives = 3;
    let combo = 0;
    let comboTimer = 0;
    let stageElapsed = 0;
    let stageDamaged = false;

    let runRelics = {};
    let activePowers = { magnet: 0, feather: 0, comet: 0, shield: false };
    let pendingRelicChoices = [];
    let choosingRelic = false;
    let lastStageRank = null;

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
    let camRecoilX = 0;
    let camRecoilY = 0;
    let nextLevelTimer = null;

    let activeGhost = null;
    let currentGhostRun = [];
    let ghostSampleTimer = 0;
    let ghostSplitDelta = null;
    let trailEmitTimer = 0;

    let cameraX = 0;
    let particles = [];
    let shockwaves = [];
    let floatTexts = [];
    let dashGhosts = [];
    let shootingStars = [];
    let ambientMotes = [];
    let lastHudSignature = '';

    const player = {
        x: 72, y: 400, w: PHYSICS.PLAYER_W, h: PHYSICS.PLAYER_H,
        vx: 0, vy: 0, facing: 1, onGround: false, groundPlat: null,
        coyote: 0, airJumps: 1, dashReady: true, dashTimer: 0, dashCooldown: 0, dashDir: 1,
        boostTimer: 0, gliding: false, empoweredGlide: false, inUpdraft: false, invuln: 0, spawnX: 72, spawnY: 400,
        scaleX: 1, scaleY: 1, runCycle: 0, blinkTimer: 2.5, stepDustTimer: 0,
        scarf: [{ x: 72, y: 416 }, { x: 64, y: 416 }, { x: 56, y: 417 }, { x: 48, y: 418 }]
    };

    function relicCount(id) { return runRelics[id] || 0; }
    function maxAirJumps() { return 1 + relicCount('extraJump') + (activePowers.feather > 0 ? 1 : 0); }

    function initAmbientMotes() {
        ambientMotes = [];
        for (let i = 0; i < 38; i++) {
            ambientMotes.push({
                x: Math.random() * WORLD_W, y: Math.random() * WORLD_H,
                r: 1.3 + Math.random() * 2.3, speedX: -14 - Math.random() * 22,
                speedY: 7 + Math.random() * 16, phase: Math.random() * Math.PI * 2
            });
        }
    }

    function spawnParticles(x, y, color, count, speed, gravityScale) {
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
            const spd = (0.4 + Math.random() * 0.85) * (speed || 150);
            particles.push({
                x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 30,
                r: 2.1 + Math.random() * 3.1, life: 0.5 + Math.random() * 0.35, maxLife: 0.85,
                color, grav: gravityScale != null ? gravityScale : 0.45
            });
        }
    }

    function spawnDust(x, y, count, spreadVx) {
        for (let i = 0; i < count; i++) {
            particles.push({
                x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 4,
                vx: (Math.random() - 0.5) * (spreadVx || 110), vy: -24 - Math.random() * 52,
                r: 2.8 + Math.random() * 3.4, life: 0.3 + Math.random() * 0.18, maxLife: 0.48,
                color: 'rgba(255, 250, 240, 0.85)', grav: -0.05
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

    function addCamImpulse(ix, iy) {
        camRecoilX = clamp(camRecoilX + (ix || 0), -14, 14);
        camRecoilY = clamp(camRecoilY + (iy || 0), -10, 10);
    }

    function readDailyBest() {
        try {
            const raw = JSON.parse(localStorage.getItem(DAILY_BEST_KEY) || 'null');
            if (raw && raw.date === dailyDateKey) return raw;
        } catch (_) {}
        return { date: dailyDateKey, score: 0, stage: 1 };
    }

    function writeDailyBest(nextScore, nextStage) {
        const cur = readDailyBest();
        const updated = {
            date: dailyDateKey,
            score: Math.max(cur.score || 0, nextScore || 0),
            stage: Math.max(cur.stage || 1, nextStage || 1)
        };
        try { localStorage.setItem(DAILY_BEST_KEY, JSON.stringify(updated)); } catch (_) {}
        return updated;
    }

    function readGhostStore() {
        try {
            const raw = JSON.parse(localStorage.getItem(GHOST_STORE_KEY) || '{}');
            return (raw && typeof raw === 'object') ? raw : {};
        } catch (_) { return {}; }
    }

    function ghostStorageKey(stage) {
        return gameMode === 'daily' ? `daily:${dailyDateKey}:s${stage}` : `${gameMode}:s${stage}`;
    }

    function loadGhostForStage(stage) {
        const store = readGhostStore();
        return store[ghostStorageKey(stage)] || null;
    }

    function saveGhostForStage(stage, cleared) {
        if (!level || currentGhostRun.length < 4) return false;
        const store = readGhostStore();
        const key = ghostStorageKey(stage);
        const prev = store[key];
        const maxX = Math.round(player.x);
        const curTime = Number(stageElapsed.toFixed(2));
        let shouldReplace = false;
        if (!prev) {
            shouldReplace = true;
        } else if (cleared && !prev.cleared) {
            shouldReplace = true;
        } else if (cleared && prev.cleared && curTime < prev.time) {
            shouldReplace = true;
        } else if (!cleared && !prev.cleared && maxX > (prev.maxX || 0) + 90) {
            shouldReplace = true;
        }
        if (!shouldReplace) return false;

        // Keep at most 12 entries (purge stale daily keys first)
        const keys = Object.keys(store);
        if (keys.length >= 12) {
            const stale = keys.filter(k => k.startsWith('daily:') && !k.includes(dailyDateKey));
            stale.forEach(k => delete store[k]);
            while (Object.keys(store).length >= 12) {
                delete store[Object.keys(store)[0]];
            }
        }
        store[key] = {
            seed: level.seed,
            cleared: Boolean(cleared),
            time: curTime,
            maxX,
            samples: currentGhostRun.slice(0, 650)
        };
        try { localStorage.setItem(GHOST_STORE_KEY, JSON.stringify(store)); } catch (_) {}
        return Boolean(cleared && prev && prev.cleared && curTime < prev.time);
    }

    function sampleGhostAtTime(ghost, t) {
        if (!ghost || !ghost.samples || ghost.samples.length < 2) return null;
        const arr = ghost.samples;
        if (t <= arr[0][0]) return { x: arr[0][1], y: arr[0][2], facing: arr[0][3], dash: arr[0][4] };
        const last = arr[arr.length - 1];
        if (t >= last[0]) return { x: last[1], y: last[2], facing: last[3], dash: last[4], done: true };
        let lo = 0, hi = arr.length - 1;
        while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (arr[mid][0] <= t) lo = mid;
            else hi = mid;
        }
        const a = arr[lo], b = arr[hi];
        const span = Math.max(0.001, b[0] - a[0]);
        const f = clamp((t - a[0]) / span, 0, 1);
        return {
            x: lerp(a[1], b[1], f),
            y: lerp(a[2], b[2], f),
            facing: f < 0.5 ? a[3] : b[3],
            dash: Boolean(a[4] || b[4])
        };
    }

    function computeGhostSplitDelta(ghost, curX, curT) {
        if (!ghost || !ghost.samples || ghost.samples.length < 2) return null;
        if (ghost.seed === level.seed) {
            for (let i = 1; i < ghost.samples.length; i++) {
                const a = ghost.samples[i - 1], b = ghost.samples[i];
                if (b[1] >= curX && a[1] <= curX) {
                    const span = Math.max(1, b[1] - a[1]);
                    const gTime = lerp(a[0], b[0], clamp((curX - a[1]) / span, 0, 1));
                    return curT - gTime;
                }
            }
            const last = ghost.samples[ghost.samples.length - 1];
            if (curX > last[1]) return curT - last[0];
            return null;
        }
        if (ghost.cleared && level.goal) {
            const prog = clamp((curX - level.spawn.x) / Math.max(1, level.goal.x - level.spawn.x), 0.05, 1);
            return curT - ghost.time * prog;
        }
        return null;
    }

    function syncScarfImmediate() {
        const anchorX = player.x + player.w * 0.5 - player.facing * 5;
        const anchorY = player.y + 17;
        for (let i = 0; i < player.scarf.length; i++) {
            player.scarf[i].x = anchorX - player.facing * i * 7;
            player.scarf[i].y = anchorY + i * 1.2;
        }
    }

    function updateModeButtons() {
        if (modeVoyageBtn) {
            modeVoyageBtn.classList.toggle('active', gameMode === 'voyage');
            modeVoyageBtn.setAttribute('aria-pressed', String(gameMode === 'voyage'));
        }
        if (modeBlitzBtn) {
            modeBlitzBtn.classList.toggle('active', gameMode === 'blitz');
            modeBlitzBtn.setAttribute('aria-pressed', String(gameMode === 'blitz'));
        }
        if (modeDailyBtn) {
            modeDailyBtn.classList.toggle('active', gameMode === 'daily');
            modeDailyBtn.setAttribute('aria-pressed', String(gameMode === 'daily'));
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
                ? `赐福图鉴 ${discoveredRelics.size}/${RELIC_POOL.length} · S评 ${totalSRanks} · 最高第 ${bestStage} 关`
                : `Codex ${discoveredRelics.size}/${RELIC_POOL.length} · S-Rank ${totalSRanks} · Best Stage ${bestStage}`;
        }
    }

    // =========================================================================
    // 6b. Illustrated Collapsible Field Guide (1:1 SVG Swatches + Live Codex)
    // =========================================================================
    let activeGuideTab = 'all';

    const GUIDE_ICONS = {
        jump: `<svg viewBox="0 0 36 36" fill="none"><ellipse cx="18" cy="7" rx="8" ry="2.6" stroke="#ffe588" stroke-width="1.8"/><rect x="12" y="13" width="12" height="10" rx="4" fill="#3a5985"/><rect x="12" y="12" width="12" height="3.2" rx="1.6" fill="#ff6b6b"/><circle cx="18" cy="11" r="4.8" fill="#fce0bd"/><path d="M13.2 10.2a4.8 4.8 0 0 1 9.6 0Z" fill="#2f4b73"/><path d="M18 32v-6m0 0-3.5 3.5M18 26l3.5 3.5" stroke="#ffe588" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        dash: `<svg viewBox="0 0 36 36" fill="none"><rect x="4" y="11" width="9" height="14" rx="4" fill="#38bdf8" opacity="0.28"/><rect x="11" y="11" width="9" height="14" rx="4" fill="#38bdf8" opacity="0.52"/><path d="M18 8l12 10-12 10 3.2-7.2H8v-5.6h13.2L18 8Z" fill="#67e8f9" stroke="#e0f2fe" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
        rank: `<svg viewBox="0 0 36 36" fill="none"><rect x="5" y="5" width="26" height="26" rx="7" fill="#eab308"/><rect x="7" y="7" width="22" height="22" rx="5" fill="#facc15"/><text x="18" y="23.5" text-anchor="middle" font-family="ui-monospace,sans-serif" font-weight="900" font-size="16" fill="#131519">S</text></svg>`,
        spring: `<svg viewBox="0 0 36 36" fill="none"><rect x="8" y="27" width="20" height="4" rx="2" fill="#64748b"/><path d="M12 27l12-4-12-4 12-4" stroke="#ffd666" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><rect x="6" y="10" width="24" height="6" rx="3" fill="#f97316"/><rect x="10" y="11.5" width="16" height="2" rx="1" fill="#fff2cc"/></svg>`,
        crystal: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="13" fill="#2dd4bf" opacity="0.22"/><path d="M18 5l10 13-10 13L8 18 18 5Z" fill="#2dd4bf"/><path d="M18 9l4.5 7.5L18 20l-4.5-3.5L18 9Z" fill="#ccfbf1"/></svg>`,
        ring: `<svg viewBox="0 0 36 36" fill="none"><g transform="rotate(-14 18 18)"><ellipse cx="18" cy="18" rx="8.5" ry="13.5" stroke="#67e8f9" stroke-width="3.6"/><ellipse cx="18" cy="18" rx="5" ry="9" stroke="#fde047" stroke-width="1.7"/></g></svg>`,
        portal: `<svg viewBox="0 0 36 36" fill="none"><path d="M11 17c4-6 10-6 14 0" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="2.5 2.5"/><ellipse cx="10.5" cy="19" rx="5.5" ry="9" stroke="#38bdf8" stroke-width="2.6" fill="#e0f2fe" fill-opacity="0.35"/><ellipse cx="25.5" cy="19" rx="5.5" ry="9" stroke="#fbbf24" stroke-width="2.6" fill="#fef3c7" fill-opacity="0.35"/></svg>`,
        updraft: `<svg viewBox="0 0 36 36" fill="none"><rect x="8" y="4" width="20" height="28" rx="8" fill="#5eead4" opacity="0.16"/><path d="M13 29c2-5-2-9 1-15m5 17c2-6-2-10 1-18m5 15c1-4-2-8 1-13" stroke="#99f6e4" stroke-width="2" stroke-linecap="round"/></svg>`,
        crumble: `<svg viewBox="0 0 36 36" fill="none"><rect x="4" y="13" width="28" height="11" rx="3.5" fill="#b88856" stroke="#f59e0b" stroke-width="1.2"/><path d="M13 13l2 5-1.5 6M23 13l-2 5.5 2 5.5" stroke="#fef08a" stroke-width="1.6" stroke-linecap="round"/><circle cx="15" cy="28" r="1.4" fill="#fcd34d"/><circle cx="22" cy="29.5" r="1.2" fill="#f59e0b"/></svg>`,
        boost: `<svg viewBox="0 0 36 36" fill="none"><rect x="3" y="13" width="30" height="11" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.2"/><path d="M9 15.5l4.5 3-4.5 3M16.5 15.5l4.5 3-4.5 3M24 15.5l4.5 3-4.5 3" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        chest: `<svg viewBox="0 0 36 36" fill="none"><rect x="5" y="16" width="18" height="12" rx="2.5" fill="#7c4a26"/><rect x="4" y="11" width="20" height="6" rx="2.5" fill="#9c5d2f"/><rect x="6" y="16" width="16" height="2" fill="#facc15"/><rect x="12.5" y="15.5" width="3.5" height="5" rx="1" fill="#facc15"/><path d="M27 7l5 7-5 7-5-7 5-7Z" fill="#d946ef"/><path d="M27 10.5l2.2 3.5-2.2 3.5-2.2-3.5 2.2-3.5Z" fill="#fae8ff"/></svg>`,
        magnet: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="14" fill="#5ce1e6" opacity="0.2"/><circle cx="18" cy="18" r="10.5" fill="#141925" stroke="#5ce1e6" stroke-width="2.2"/><circle cx="18" cy="18" r="5" stroke="#5ce1e6" stroke-width="1.8"/><circle cx="18" cy="18" r="1.8" fill="#5ce1e6"/></svg>`,
        shield: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="14" fill="#7dd3fc" opacity="0.2"/><circle cx="18" cy="18" r="10.5" fill="#141925" stroke="#7dd3fc" stroke-width="2.2"/><path d="M18 11l6 7-6 7-6-7 6-7Z" stroke="#7dd3fc" stroke-width="1.8" fill="#7dd3fc" fill-opacity="0.25"/></svg>`,
        feather: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="14" fill="#a7f3d0" opacity="0.2"/><circle cx="18" cy="18" r="10.5" fill="#141925" stroke="#a7f3d0" stroke-width="2.2"/><path d="M18 10l2.2 5.8L26 18l-5.8 2.2L18 26l-2.2-5.8L10 18l5.8-2.2L18 10Z" fill="#a7f3d0"/></svg>`,
        comet: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="14" fill="#fbbf24" opacity="0.22"/><circle cx="18" cy="18" r="10.5" fill="#141925" stroke="#fbbf24" stroke-width="2.2"/><path d="M20 10l-7 9h5l-2 7 7-9h-5l2-7Z" fill="#fbbf24"/></svg>`,
        patrol: `<svg viewBox="0 0 36 36" fill="none"><ellipse cx="13" cy="29" rx="3.8" ry="2" fill="#3b242c"/><ellipse cx="23" cy="29" rx="3.8" ry="2" fill="#3b242c"/><path d="M11 13l-2.5-5 5 3.5M25 13l2.5-5-5 3.5" fill="#ffd18c"/><rect x="7" y="10" width="22" height="18" rx="8" fill="#d94f45"/><circle cx="14.5" cy="19" r="3" fill="#fff"/><circle cx="22.5" cy="19" r="3" fill="#fff"/><circle cx="15.4" cy="19" r="1.4" fill="#1e272e"/><circle cx="23.4" cy="19" r="1.4" fill="#1e272e"/></svg>`,
        hopper: `<svg viewBox="0 0 36 36" fill="none"><rect x="7" y="12" width="22" height="17" rx="9" fill="#10b981"/><rect x="9" y="13" width="18" height="6" rx="4" fill="#34d399" opacity="0.55"/><circle cx="14" cy="20" r="2.8" fill="#fff"/><circle cx="22" cy="20" r="2.8" fill="#fff"/><circle cx="14.8" cy="20" r="1.3" fill="#064e3b"/><circle cx="22.8" cy="20" r="1.3" fill="#064e3b"/><path d="M18 6v4m0-4-2.5 2.5M18 6l2.5 2.5" stroke="#6ee7b7" stroke-width="1.8" stroke-linecap="round"/></svg>`,
        wisp: `<svg viewBox="0 0 36 36" fill="none"><path d="M12 18L4 12l4 9M24 18l8-6-4 9" fill="#7c3aed"/><circle cx="18" cy="18" r="8" fill="#5b21b6"/><circle cx="15" cy="17.5" r="2" fill="#fde047"/><circle cx="21" cy="17.5" r="2" fill="#fde047"/></svg>`,
        storm: `<svg viewBox="0 0 36 36" fill="none"><path d="M4 4h16c4 6-3 10 2 15s-2 9 1 13H4V4Z" fill="#dc2626" opacity="0.88"/><path d="M18 5c5 5-2 10 3 15s-3 8 1 11" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/><circle cx="27" cy="12" r="2.2" fill="#fca5a5"/><circle cx="30" cy="22" r="1.8" fill="#fde047"/><circle cx="25" cy="28" r="1.6" fill="#fb923c"/></svg>`,
        daily: `<svg viewBox="0 0 36 36" fill="none"><rect x="5" y="7" width="26" height="24" rx="5" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/><path d="M5 14h26" stroke="#f59e0b" stroke-width="1.8"/><path d="M12 5v4M24 5v4" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round"/><path d="M18 17l2.1 4.2 4.6.7-3.3 3.2.8 4.6L18 27.5l-4.2 2.2.8-4.6-3.3-3.2 4.6-.7L18 17Z" fill="#67e8f9" opacity="0.88"/></svg>`,
        gamepad: `<svg viewBox="0 0 36 36" fill="none"><rect x="5" y="11" width="26" height="15" rx="7.5" fill="#1e293b" stroke="#5eead4" stroke-width="2"/><path d="M11 18.5h6M14 15.5v6" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="17" r="1.7" fill="#fbbf24"/><circle cx="27" cy="20" r="1.7" fill="#67e8f9"/></svg>`
    };

    const GUIDE_SECTIONS_DATA = [
        {
            id: 'skills',
            tab: 'skills',
            titleZh: '核心技能与模式',
            titleEn: 'Core Skills & Modes',
            noteZh: '随时掌控空中节奏',
            noteEn: 'Master aerial flow',
            items: [
                { icon: 'jump', nameZh: '可变跳 · 二段跳 · 展翼滑翔', nameEn: 'Variable Jump & Wing Glide', tagZh: '长按 Space / W', tagEn: 'HOLD Space / W', descZh: '轻按短跳、长按高跳，空中可二段跳；下落时长按跳跃即可展翼轻盈滑翔，拥有疾风羽翼或御风披风更升级为超轻疾风翱翔！', descEn: 'Tap for a hop, hold for height, tap mid-air to double-jump; hold Jump while falling to spread wings and glide (Feather/Cloak upgrades to near-weightless soaring!).' },
                { icon: 'dash', nameZh: '星光冲刺', nameEn: 'Star-Dash', tagZh: 'Shift / K / X', tagEn: 'Shift / K / X', descZh: '无重力极速横冲并自带无敌，可直接撞碎怪物！落地、弹簧、踩怪或触碰充能星晶立刻刷新。', descEn: 'Zero-gravity burst with invulnerability that smashes enemies! Refreshes on ground, spring, stomp, or crystal.' },
                { icon: 'rank', nameZh: '三模式 & S/A/B 评级', nameEn: '3 Modes & S/A/B Rank', tagZh: '探索 / 疾风 / 每日', tagEn: 'Voyage / Blitz / Daily', descZh: '疾风模式提速且得分 ×1.5；每日星途采用当日固定种子并支持与个人最佳幽灵残影同屏竞速。', descEn: 'Blitz adds speed & ×1.5 score; Daily Run locks today’s seed and races your own Ghost Replay.' },
                { icon: 'daily', nameZh: '每日星途 & 幽灵残影', nameEn: 'Daily Run & Ghost Replay', tagZh: '实时分段差', tagEn: 'LIVE SPLITS', descZh: '同日所有开局地图与赐福池一致；重开即召唤上一把个人最佳幽灵残影同屏陪跑，左上角实时显示领先/落后秒数。', descEn: 'Same seed and Relic drafts all day; replays spawn your personal-best Ghost Runner with live split deltas.' },
                { icon: 'storm', nameZh: '星尘风暴追逐高潮', nameEn: 'Stardust Storm Chase', tagZh: '每第 3 关', tagEn: 'STAGE 3n', descZh: '每逢第 3 / 6 / 9 关触发！猩红星尘风暴从左侧高速推进，一路借星轨与星环狂飙脱险可获 +180 风暴逃逸奖！', descEn: 'Triggers every 3rd stage! Outrun the advancing crimson Stardust Storm via boost strips & rings for +180 bonus.' },
                { icon: 'gamepad', nameZh: '手感容错 & 手柄直连', nameEn: 'Ledge Assist & Gamepad', tagZh: '即插即用', tagEn: 'PLUG & PLAY', descZh: '内置落脚边缘吸附、平台边角顺滑登台、命中顿帧与方向镜震；插上 Xbox/PS/Switch 手柄即可直接畅玩。', descEn: 'Includes toe-snap ledge forgiveness, corner mantling, impact hit-stop, and native Xbox/PS/Switch controller support.' }
            ]
        },
        {
            id: 'mechanics',
            tab: 'skills',
            titleZh: '场景机关与隐藏探索',
            titleEn: 'Stage Mechanics & Secrets',
            noteZh: '五大开局构型随机出现',
            noteEn: 'Across 5 opening architectures',
            items: [
                { icon: 'spring', nameZh: '弹跳弹簧垫', nameEn: 'Spring Pad', tagZh: '高空跃升', tagEn: 'VAULT', descZh: '踩踏后直冲高空云台，并瞬间重置空中跳跃与星光冲刺。', descEn: 'Launches high to upper sky ledges and immediately resets air-jumps and Star-Dash.' },
                { icon: 'crystal', nameZh: '充能星晶', nameEn: 'Dash Crystal', tagZh: '2.2s 重生', tagEn: 'REFILL', descZh: '悬停空中的青绿星晶，触碰立即刷新冲刺与二段跳，串联高难度空中连跳。', descEn: 'Floating cyan gem that instantly restores Star-Dash and air-jump mid-flight.' },
                { icon: 'ring', nameZh: '星环加速圈', nameEn: 'Sky Star-Ring', tagZh: '+35 助推', tagEn: '+35 BOOST', descZh: '穿过悬浮星环会触发斜上方高速音爆助推，并重置全部空中技能。', descEn: 'Flying through launches you diagonally upward at high speed with full skill refresh.' },
                { icon: 'portal', nameZh: '双生星门', nameEn: 'Twin Star-Portals', tagZh: '折跃 +30 / 共鸣 +15', tagEn: 'WARP +30', descZh: '跃入青色入口星门，立即从琥珀出口星门飞跃而出（+30）；直接触碰琥珀光圈也可触发星门共鸣高跳（+15）并刷新空中技能。', descEn: 'Enter the cyan gate to warp out the amber gate (+30); touching the amber gate directly triggers a +15 resonance bounce & skill refresh.' },
                { icon: 'updraft', nameZh: '上升气流柱', nameEn: 'Wind Updraft', tagZh: '秘道风柱', tagEn: 'LIFT', descZh: '乘上旋转上升气流可直浮高空隐藏云台，寻找宝箱与星核。', descEn: 'Ride swirling vertical air currents up to secret sky terraces.' },
                { icon: 'crumble', nameZh: '脆弱星石桥', nameEn: 'Crumble Bridge', tagZh: '0.7s 碎裂', tagEn: 'TIMED', descZh: '踩上后震颤发光并在 0.7 秒后碎裂，2.3 秒后重新凝聚，切忌久留。', descEn: 'Trembles for 0.7s on contact before shattering; reforms cleanly 2.3s later.' },
                { icon: 'boost', nameZh: '加速星轨跑道', nameEn: 'Kinetic Boost Strip', tagZh: '1.5× 冲速', tagEn: 'SPEED', descZh: '流动金色箭头的星轨地面，奔跑自动提速至 1.5 倍，助你飞跃宽阔峡谷。', descEn: 'Animated chevron runway surging speed to 1.5× for thrilling long vaults.' },
                { icon: 'chest', nameZh: '秘境宝箱 & 秘境星核', nameEn: 'Secret Chest & Shards', tagZh: '◆ 0/3', tagEn: '◆ 0/3', descZh: '隐藏在高空密道的宝箱必掉强力道具（+120）；集齐每关 3 枚紫红星核获 +250 探索大奖！', descEn: 'Hidden sky chests guarantee a power-up (+120); collect all 3 purple shards for a +250 clear bonus!' }
            ]
        },
        {
            id: 'items',
            tab: 'items',
            titleZh: '四大局内道具 & 三类怪物',
            titleEn: 'Power-Ups & Enemy Archetypes',
            noteZh: '宝箱与检查点均有掉落',
            noteEn: 'Found at checkpoints & chests',
            items: [
                { icon: 'magnet', nameZh: '星磁光环', nameEn: 'Star Magnet', tagZh: '10 秒', tagEn: '10s', descZh: '开启大范围吸星磁场，沿途星光自动拐弯飞向身旁，轻松保连击。', descEn: 'Pulls nearby stars straight to you in smooth curves to keep combos alive.' },
                { icon: 'shield', nameZh: '星穹护盾', nameEn: 'Aegis Shield', tagZh: '格挡 1 次', tagEn: '1 HIT', descZh: '周身环绕晶蓝护盾，完整格挡下一次来自尖刺或怪物的伤害。', descEn: 'Crystal barrier that absorbs the next hit from thorns or enemies.' },
                { icon: 'feather', nameZh: '疾风羽翼', nameEn: 'Gale Feather', tagZh: '10 秒', tagEn: '10s', descZh: '临时获得额外一段空中跳跃，且下落时按住跳跃键可轻盈滑翔。', descEn: 'Grants an extra mid-air jump plus low-gravity glide while holding Jump.' },
                { icon: 'comet', nameZh: '星陨极速', nameEn: 'Comet Surge', tagZh: '8.5s ×2', tagEn: '8.5s ×2', descZh: '移动大幅提速、所有得分翻倍，且触碰任何怪物直接撞碎！', descEn: 'Surges speed, doubles all score gains, and auto-smashes enemies on contact!' },
                { icon: 'patrol', nameZh: '巡逻刺球怪', nameEn: 'Patrol Critter', tagZh: '踩头 / 冲刺', tagEn: 'STOMP / DASH', descZh: '在平台范围内往返巡逻；从上方踩踏或星光冲刺撞击即可击败并弹起。', descEn: 'Patrols its ledge; stomp from above or Star-Dash straight through it.' },
                { icon: 'hopper', nameZh: '弹跳岩灵', nameEn: 'Hopper Slime', tagZh: '节奏纵跳', tagEn: 'HOPPER', descZh: '蓄力压扁后会周期性向上纵跳，看准落点间隙踩踏或冲刺穿破。', descEn: 'Telegraphs with a squash before hopping rhythmically — time your stomp or dash.' },
                { icon: 'wisp', nameZh: '浮空星蝠', nameEn: 'Sky Wisp', tagZh: '空中跳板', tagEn: 'AERIAL', descZh: '悬停在峡谷上空波浪游弋；踩踏或冲刺击破可顺势借力跃上高台！', descEn: 'Hovers across sky gaps; stomp or dash it as an aerial stepping stone!' }
            ]
        }
    ];

    const WEATHER_GUIDE_DESC = {
        clear: { zh: '标准物理与清透视野，适合稳健冲高分。', en: 'Crisp baseline physics and clean sightlines.' },
        tailwind: { zh: '顺风加速 +11%，空中飘过金色风纹。', en: '+11% movement speed with sweeping golden breeze.' },
        meteor: { zh: '夜空定时降落可接取的 +45 黄金流星！', en: 'Collectible +45 golden starfall orbs descend from the sky!' },
        lunar: { zh: '0.86× 轻盈低重力，跳跃弧线更高更飘逸。', en: '0.86× dreamy low gravity for soaring jump arcs.' },
        vault: { zh: '额外刷新局内道具与丰厚星群，探索收益大增。', en: 'Extra power-up orbs and lush treasure clusters.' }
    };

    function renderFieldGuide() {
        if (!guideTabsEl || !guideBodyEl) return;
        const lang = getLang();

        const tabs = [
            { id: 'all', labelZh: '全部图鉴', labelEn: 'All' },
            { id: 'skills', labelZh: '技能与机关', labelEn: 'Skills & Mechanics' },
            { id: 'items', labelZh: '道具与怪物', labelEn: 'Items & Enemies' },
            { id: 'relics', labelZh: '8 种赐福与天象', labelEn: 'Relics & Weather' }
        ];

        guideTabsEl.textContent = '';
        tabs.forEach(tab => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `guide-tab-btn${activeGuideTab === tab.id ? ' active' : ''}`;
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', String(activeGuideTab === tab.id));
            btn.textContent = lang === 'zh' ? tab.labelZh : tab.labelEn;
            btn.addEventListener('click', () => {
                activeGuideTab = tab.id;
                renderFieldGuide();
            });
            guideTabsEl.appendChild(btn);
        });

        guideBodyEl.textContent = '';

        // Render Skills, Mechanics, Items & Enemies sections
        GUIDE_SECTIONS_DATA.forEach(sec => {
            if (activeGuideTab !== 'all' && activeGuideTab !== sec.tab) return;
            const wrap = document.createElement('div');
            wrap.className = 'guide-section';
            wrap.innerHTML = `
                <div class="guide-section-head">
                    <span class="guide-section-title">${lang === 'zh' ? sec.titleZh : sec.titleEn}</span>
                    <span class="guide-section-note">${lang === 'zh' ? sec.noteZh : sec.noteEn}</span>
                </div>
                <div class="guide-cards-grid">
                    ${sec.items.map(it => `
                        <div class="guide-item-card">
                            <div class="guide-item-swatch" aria-hidden="true">${GUIDE_ICONS[it.icon] || ''}</div>
                            <div class="guide-item-text">
                                <div class="guide-item-head">
                                    <span class="guide-item-name">${lang === 'zh' ? it.nameZh : it.nameEn}</span>
                                    <span class="guide-item-tag">${lang === 'zh' ? it.tagZh : it.tagEn}</span>
                                </div>
                                <div class="guide-item-desc">${lang === 'zh' ? it.descZh : it.descEn}</div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
            guideBodyEl.appendChild(wrap);
        });

        // Render 8 Permanent Star Relics + 5 Stage Weathers (live-linked to Codex discovery state!)
        if (activeGuideTab === 'all' || activeGuideTab === 'relics') {
            const relicWrap = document.createElement('div');
            relicWrap.className = 'guide-section';
            relicWrap.innerHTML = `
                <div class="guide-section-head">
                    <span class="guide-section-title">${lang === 'zh' ? '8 种星辉赐福（过关三选一 · 本局永久叠加）' : '8 Star Relics (Draft 1 Per Stage · Stacks All Run)'}</span>
                    <span class="guide-section-note">${lang === 'zh' ? `已收录 ${discoveredRelics.size}/${RELIC_POOL.length}` : `Discovered ${discoveredRelics.size}/${RELIC_POOL.length}`}</span>
                </div>
                <div class="guide-cards-grid">
                    ${RELIC_POOL.map(r => {
                        const found = discoveredRelics.has(r.id);
                        return `
                            <div class="guide-item-card${found ? ' is-discovered' : ''}">
                                <div class="guide-item-swatch" aria-hidden="true"><span class="guide-relic-glyph">${r.icon}</span></div>
                                <div class="guide-item-text">
                                    <div class="guide-item-head">
                                        <span class="guide-item-name">${lang === 'zh' ? r.nameZh : r.nameEn}</span>
                                        <span class="guide-item-tag${found ? ' is-gold' : ''}">${found ? (lang === 'zh' ? '✓ 已收录' : '✓ Found') : (lang === 'zh' ? r.tagZh : r.tagEn)}</span>
                                    </div>
                                    <div class="guide-item-desc">${lang === 'zh' ? r.descZh : r.descEn}</div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
            guideBodyEl.appendChild(relicWrap);

            const weatherWrap = document.createElement('div');
            weatherWrap.className = 'guide-section';
            weatherWrap.innerHTML = `
                <div class="guide-section-head">
                    <span class="guide-section-title">${lang === 'zh' ? '5 大随机天象奇遇' : '5 Dynamic Stage Weathers'}</span>
                    <span class="guide-section-note">${lang === 'zh' ? '每关随机触发' : 'Rolled each stage'}</span>
                </div>
                <div class="guide-weather-row">
                    ${WEATHERS.map(w => `
                        <div class="guide-weather-pill">
                            <strong>☄ ${lang === 'zh' ? w.nameZh : w.nameEn}</strong>
                            <span>${lang === 'zh' ? WEATHER_GUIDE_DESC[w.id].zh : WEATHER_GUIDE_DESC[w.id].en}</span>
                        </div>
                    `).join('')}
                </div>
            `;
            guideBodyEl.appendChild(weatherWrap);
        }
    }

    function updateHud(force) {
        const gotStars = level ? level.stars.filter(s => s.got).length : 0;
        const totalStars = level ? level.stars.length : 0;
        const gotShards = level ? level.shards.filter(s => s.got).length : 0;
        const lang = getLang();
        document.title = `GameVerse - ${tr('platformerTitle', '星光冲刺', 'Starbound Sprint')}`;
        const sig = `${lang}|${gameMode}|${levelIndex}|${level ? level.theme : 0}|${level ? level.archetype.id : ''}|${level && level.isChase ? 1 : 0}|${level ? level.weather.id : ''}|${gotStars}/${totalStars}|${gotShards}|${score}|${bestScore}|${lives}|${activePowers.shield ? 1 : 0}|${gpState.connected ? 1 : 0}`;
        if (!force && sig === lastHudSignature) return;
        lastHudSignature = sig;

        if (levelEl && level) {
            const biome = BIOMES[level.theme % BIOMES.length];
            const stageTxt = formatStr(tr('platformerLevel', '第 {level} 关', 'Stage {level}'), { level: levelIndex });
            const dailyTag = gameMode === 'daily' ? ` · ${dailyDateKey.slice(5)}` : '';
            levelEl.textContent = `${stageTxt} · ${lang === 'zh' ? biome.nameZh : biome.nameEn}${dailyTag}`;
        }
        if (archEl && level) {
            archEl.classList.toggle('is-chase-alert', Boolean(level.isChase));
            archEl.textContent = level.isChase
                ? `${tr('platformerChaseTag', '⚡ 风暴追逐', '⚡ STORM CHASE')} · ${lang === 'zh' ? level.archetype.nameZh : level.archetype.nameEn}`
                : `❖ ${lang === 'zh' ? level.archetype.nameZh : level.archetype.nameEn}`;
        }
        if (weatherEl && level) {
            weatherEl.textContent = `☄ ${lang === 'zh' ? level.weather.nameZh : level.weather.nameEn}`;
        }
        if (starsEl) starsEl.textContent = `★ ${gotStars}/${totalStars}`;
        if (shardsEl) shardsEl.textContent = `◆ ${gotShards}/3`;
        if (scoreEl) scoreEl.textContent = formatStr(tr('scoreLabel', '得分：{score}', 'Score: {score}'), { score });
        if (bestEl) {
            if (gameMode === 'daily') {
                const db = readDailyBest();
                bestEl.textContent = lang === 'zh' ? `今日最佳：${db.score}` : `Daily Best: ${db.score}`;
            } else {
                bestEl.textContent = formatStr(tr('bestLabel', '最高分：{score}', 'Best: {score}'), { score: bestScore });
            }
        }
        if (livesEl) {
            const hearts = lives > 0 ? '♥'.repeat(Math.min(6, lives)) : '♡';
            livesEl.textContent = activePowers.shield ? `${hearts} ◈` : hearts;
            livesEl.setAttribute('aria-label', formatStr(tr('platformerLives', '生命：{lives}', 'Lives: {lives}'), { lives }));
        }
        if (gamepadEl) {
            gamepadEl.hidden = !gpState.connected;
            if (gpState.connected) gamepadEl.textContent = `🎮 ${tr('platformerGamepadReady', '手柄已连接', 'Gamepad')}`;
        }
        updateLoadoutStrip();
    }

    function updateButtons() {
        updateModeButtons();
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
        if (choosingRelic) statusEl.textContent = tr('platformerDraftStatus', '选择星辉赐福', 'Pick a Star Relic');
        else if (levelClear) statusEl.textContent = tr('platformerLevelClear', '信标已点亮！即将揭晓星辉赐福…', 'Beacon lit! Relic draft incoming…');
        else if (finished) statusEl.textContent = tr('gameOver', '游戏结束', 'Game Over');
        else if (paused) statusEl.textContent = tr('pausedStatus', '已暂停', 'Paused');
        else if (running) statusEl.textContent = tr('platformerRunning', '星光冲刺中', 'Sprinting');
        else statusEl.textContent = tr('platformerReady', '准备出发', 'Ready');
    }

    function addScore(points, fxX, fxY, label, color) {
        const modeMult = gameMode === 'blitz' ? 1.5 : 1;
        const mult = modeMult * (activePowers.comet > 0 ? 2 : 1) * (1 + relicCount('comboCore') * 0.35);
        const finalPts = Math.round(points * mult);
        score += finalPts;
        if (score > bestScore) {
            bestScore = score;
            writeBest(bestScore);
        }
        if (gameMode === 'daily') {
            writeDailyBest(score, levelIndex);
        }
        if (fxX != null && fxY != null) addFloatText(fxX, fxY, label || `+${finalPts}`, color || '#ffe985');
        updateHud();
    }

    function grantPowerup(type, fxX, fxY) {
        const meta = POWERUP_META[type];
        if (!meta) return;
        if (type === 'shield') activePowers.shield = true;
        else {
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
        player.vx = 0; player.vy = 0;
        player.onGround = false; player.groundPlat = null;
        player.coyote = 0; player.airJumps = maxAirJumps();
        player.dashReady = true; player.dashTimer = 0; player.dashCooldown = 0;
        player.boostTimer = 0; player.gliding = false; player.empoweredGlide = false; player.inUpdraft = false;
        player.invuln = withInvuln ? PHYSICS.INVULN_TIME : 0;
        player.scaleX = 1; player.scaleY = 1;
        if (level && level.storm) {
            level.storm.x = Math.min(level.storm.x, player.spawnX - 245);
            level.storm.graceTimer = Math.max(level.storm.graceTimer, 1.15);
        }
        cameraX = clamp(player.x - WORLD_W * 0.34, 0, Math.max(0, level.width - WORLD_W));
        syncScarfImmediate();
    }

    function loadStage(stage) {
        level = generateVerifiedLevel(stage, runSeed);
        if (stage > bestStage) {
            bestStage = stage;
            try { localStorage.setItem(BEST_STAGE_KEY, String(bestStage)); } catch (_) {}
        }
        if (gameMode === 'daily') writeDailyBest(score, stage);
        player.spawnX = level.spawn.x;
        player.spawnY = level.spawn.y;
        if (relicCount('stageShield') > 0) activePowers.shield = true;
        particles = []; shockwaves = []; floatTexts = []; dashGhosts = []; shootingStars = [];
        combo = 0; comboTimer = 0;
        stageElapsed = 0;
        stageDamaged = false;
        stageIntroTimer = level.isChase ? 3.1 : 2.6;
        meteorTimer = 2.2;
        activeGhost = loadGhostForStage(stage);
        currentGhostRun = [[0, Math.round(level.spawn.x), Math.round(level.spawn.y), 1, 0]];
        ghostSampleTimer = 0;
        ghostSplitDelta = null;
        resetPlayerToSpawn(false);
        if (level.isChase) SoundFX.stormWarn();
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
        renderFieldGuide();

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

    function computeStageRank(gotStars, totalStars, gotShards) {
        let pts = 0;
        if (totalStars > 0 && gotStars / totalStars >= 0.72) pts += 2;
        else if (totalStars > 0 && gotStars / totalStars >= 0.45) pts += 1;
        if (gotShards >= 2) pts += 2;
        else if (gotShards >= 1) pts += 1;
        if (!stageDamaged) pts += 2;
        if (stageElapsed <= 38) pts += 1;
        if (pts >= 5) return 'S';
        if (pts >= 3) return 'A';
        return 'B';
    }

    function openRelicDraft(gotStars, totalStars, gotShards) {
        if (!relicOverlayEl || !relicGridEl) {
            levelIndex += 1; levelClear = false; loadStage(levelIndex); running = true;
            updateButtons(); updateStatus(); return;
        }

        choosingRelic = true;
        const lang = getLang();
        const rank = computeStageRank(gotStars, totalStars, gotShards);
        lastStageRank = rank;
        if (rank === 'S') {
            totalSRanks += 1;
            try { localStorage.setItem(SRANK_KEY, String(totalSRanks)); } catch (_) {}
        }

        const draftRand = gameMode === 'daily'
            ? createRng((runSeed ^ Math.imul(levelIndex, 0x9e3779b1)) >>> 0)
            : Math.random;
        const shuffled = RELIC_POOL.slice().sort(() => draftRand() - 0.5);
        shuffled.sort((a, b) => (relicCount(a.id) > 0 ? 1 : 0) - (relicCount(b.id) > 0 ? 1 : 0) + (draftRand() - 0.5) * 0.9);
        pendingRelicChoices = shuffled.slice(0, 3);
        gpState.relicIdx = 0;

        const nextStage = levelIndex + 1;
        const preview = generateVerifiedLevel(nextStage, runSeed);
        const nextBiome = BIOMES[preview.theme % BIOMES.length];

        if (relicRankBadgeEl) {
            relicRankBadgeEl.textContent = rank;
            relicRankBadgeEl.className = `relic-rank-badge rank-${rank.toLowerCase()}`;
        }
        if (relicKickerEl) {
            const splitNote = (ghostSplitDelta != null && activeGhost && activeGhost.cleared)
                ? ` · ${ghostSplitDelta <= 0 ? `领先残影 ${Math.abs(ghostSplitDelta).toFixed(1)}s` : `落后残影 +${ghostSplitDelta.toFixed(1)}s`}`
                : '';
            const splitNoteEn = (ghostSplitDelta != null && activeGhost && activeGhost.cleared)
                ? ` · ${ghostSplitDelta <= 0 ? `-${Math.abs(ghostSplitDelta).toFixed(1)}s vs Ghost` : `+${ghostSplitDelta.toFixed(1)}s vs Ghost`}`
                : '';
            relicKickerEl.textContent = lang === 'zh'
                ? `第 ${levelIndex} 关结算 · 用时 ${stageElapsed.toFixed(1)}s${stageDamaged ? '' : ' · 无伤通关'}${splitNote}`
                : `STAGE ${levelIndex} CLEAR · ${stageElapsed.toFixed(1)}s${stageDamaged ? '' : ' · NO HIT'}${splitNoteEn}`;
        }
        if (relicTitleEl) {
            relicTitleEl.textContent = lang === 'zh' ? '任选一件星辉赐福带入下一关' : 'Choose 1 Star Relic for the Next Stage';
        }
        if (relicSubEl) {
            relicSubEl.textContent = lang === 'zh'
                ? `星光 ★ ${gotStars}/${totalStars}  ·  秘境星核 ◆ ${gotShards}/3  ·  当前得分 ${score}`
                : `Stars ★ ${gotStars}/${totalStars}  ·  Star-Cores ◆ ${gotShards}/3  ·  Score ${score}`;
        }
        if (relicPreviewEl) {
            relicPreviewEl.classList.toggle('is-chase', Boolean(preview.isChase));
            relicPreviewEl.textContent = preview.isChase
                ? (lang === 'zh'
                    ? `⚡ 高潮预警：第 ${nextStage} 关「星尘风暴追逐」· ${nextBiome.nameZh} · ${preview.archetype.nameZh}`
                    : `⚡ CLIMAX: Stage ${nextStage} Stardust Storm Chase · ${nextBiome.nameEn} · ${preview.archetype.nameEn}`)
                : (lang === 'zh'
                    ? `下一关：第 ${nextStage} 关 · ${nextBiome.nameZh} · ${preview.archetype.nameZh} · 天象「${preview.weather.nameZh}」`
                    : `Next: Stage ${nextStage} · ${nextBiome.nameEn} · ${preview.archetype.nameEn} · ${preview.weather.nameEn}`);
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
        updateHud(true);
        updateButtons();
        updateStatus();
    }

    function newGame(autoStart) {
        clearTimeout(nextLevelTimer);
        hideRelicOverlay();
        dailyDateKey = getDailyDateKey();
        runSeed = gameMode === 'daily'
            ? computeDailySeed(dailyDateKey)
            : Math.floor(Math.random() * 0xffffffff);
        levelIndex = 1;
        score = 0;
        maxLives = gameMode === 'blitz' ? 2 : 3;
        lives = maxLives;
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
        camRecoilX = 0;
        camRecoilY = 0;
        input.jumpBuffer = 0;
        input.dashBuffer = 0;
        loadStage(levelIndex);
        updateButtons();
        updateStatus();
        draw();
    }

    function setGameMode(nextMode) {
        if (nextMode !== 'voyage' && nextMode !== 'blitz' && nextMode !== 'daily') return;
        if (gameMode === nextMode) return;
        gameMode = nextMode;
        try { localStorage.setItem(MODE_KEY, gameMode); } catch (_) {}
        newGame(false);
    }

    function startOrTogglePause() {
        if (levelClear || choosingRelic) return;
        if (finished) { newGame(true); return; }
        if (!running) { running = true; paused = false; updateButtons(); updateStatus(); return; }
        paused = !paused;
        updateButtons();
        updateStatus();
    }

    function triggerJumpPress() {
        if (levelClear || choosingRelic) return;
        if (finished) { newGame(true); return; }
        if (!running) { running = true; paused = false; updateButtons(); updateStatus(); }
        if (paused) return;
        input.jumpHeld = true;
        input.jumpBuffer = PHYSICS.JUMP_BUFFER;
    }

    function triggerJumpRelease() {
        input.jumpHeld = false;
        if (player.vy < -185 && player.dashTimer <= 0) player.vy *= PHYSICS.JUMP_CUT_MULT;
    }

    function triggerDashPress() {
        if (levelClear || choosingRelic) return;
        if (finished) { newGame(true); return; }
        if (!running) { running = true; paused = false; updateButtons(); updateStatus(); }
        if (paused) return;
        input.dashBuffer = 0.12;
    }

    function damagePlayer(fromFall, knockDir) {
        if (!fromFall && (player.invuln > 0 || player.dashTimer > 0)) return;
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

        stageDamaged = true;
        lives -= 1;
        combo = 0;
        comboTimer = 0;
        SoundFX.hurt();
        addShake(7, 0.22);
        updateHud(true);

        if (lives <= 0) {
            saveGhostForStage(levelIndex, false);
            finished = true; running = false; paused = false;
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#ff7675', 18, 220, 0.5);
            updateButtons(); updateStatus(); return;
        }

        if (fromFall) {
            resetPlayerToSpawn(true);
            spawnRing(player.x + player.w * 0.5, player.y + player.h * 0.5, '#9ee6ff', 42);
        } else {
            hitstopTimer = PHYSICS.HITSTOP_TIME;
            player.invuln = PHYSICS.INVULN_TIME;
            player.vy = -345;
            player.vx = (knockDir || -player.facing) * 195;
            player.onGround = false; player.groundPlat = null;
            player.airJumps = maxAirJumps(); player.dashReady = true;
            player.scaleX = 0.78; player.scaleY = 1.24;
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#ff9f87', 12, 165, 0.4);
        }
    }

    function defeatEnemy(enemy, viaDash) {
        enemy.dead = true;
        enemy.squish = 1;
        hitstopTimer = viaDash ? 0.048 : 0.038;
        combo = Math.min(10, combo + 1);
        comboTimer = 2.6 + relicCount('comboCore') * 1.6;
        const pts = (viaDash ? 35 : 25) * combo;
        SoundFX.stomp();
        addShake(viaDash ? 5.5 : 4.5, 0.14);
        addCamImpulse(viaDash ? -player.facing * 7.5 : 0, viaDash ? 0 : 6);
        const ex = enemy.x + enemy.w * 0.5;
        const ey = enemy.y + enemy.h * 0.5;
        spawnRing(ex, ey, viaDash ? '#67e8f9' : '#ffb899', viaDash ? 46 : 36);
        spawnParticles(ex, ey, viaDash ? '#7dd3fc' : '#ff9876', 15, 195, 0.3);
        addScore(pts, ex, enemy.y - 10, combo > 1 ? `+${pts} ×${combo}` : `+${pts}`);

        if (relicCount('crystalEcho') > 0) {
            for (let i = 0; i < 3; i++) {
                level.stars.push({
                    x: ex + (i - 1) * 24, y: ey - 22 - (i === 1 ? 14 : 0),
                    baseY: ey - 22 - (i === 1 ? 14 : 0), phase: i * 1.1, got: false, homing: true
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
        stageElapsed += dt;
        if (stageIntroTimer > 0) stageIntroTimer = Math.max(0, stageIntroTimer - dt);
        if (player.boostTimer > 0) player.boostTimer = Math.max(0, player.boostTimer - dt);
        if (activePowers.magnet > 0) activePowers.magnet = Math.max(0, activePowers.magnet - dt);
        if (activePowers.feather > 0) activePowers.feather = Math.max(0, activePowers.feather - dt);
        if (activePowers.comet > 0) activePowers.comet = Math.max(0, activePowers.comet - dt);

        if (level.weather.id === 'meteor') {
            meteorTimer -= dt;
            if (meteorTimer <= 0) {
                meteorTimer = 2.8 + Math.random() * 2.2;
                const fx = clamp(cameraX + 260 + Math.random() * 580, 140, level.width - 180);
                level.starfalls.push({ x: fx, y: -24, vx: -58, vy: 155, life: 6.5, got: false });
            }
        }

        // 1. Update platforms
        for (const p of level.platforms) {
            const prevX = p.x, prevY = p.y;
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
                        if (player.groundPlat === p) { player.onGround = false; player.groundPlat = null; }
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
                if (Math.abs(p.dipY) < 0.03 && Math.abs(p.dipVel) < 0.05) { p.dipY = 0; p.dipVel = 0; }
            }
        }

        if (player.onGround && player.groundPlat) {
            player.x += player.groundPlat.dx;
            player.y += player.groundPlat.dy;
            if (player.groundPlat.kind === 'boost') {
                player.boostTimer = 0.25;
                if (Math.random() < 0.25) spawnParticles(player.x + player.w * 0.5, player.y + player.h - 2, '#fbbf24', 1, 80, 0.1);
            }
        }

        // 2. Movement & Star-Dash
        if (input.jumpBuffer > 0) input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
        if (input.dashBuffer > 0) input.dashBuffer = Math.max(0, input.dashBuffer - dt);
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
        if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 0; }

        const modeSpeed = gameMode === 'blitz' ? 1.14 : 1;
        const hasEmpoweredFlight = activePowers.feather > 0 || relicCount('glideCape') > 0;
        const speedMult = modeSpeed * level.weather.speedMult * (activePowers.comet > 0 ? 1.24 : 1) * (player.boostTimer > 0 ? PHYSICS.BOOST_SPEED_MULT : 1) * (player.gliding && hasEmpoweredFlight ? 1.16 : 1);
        const maxMoveSpeed = PHYSICS.MOVE_SPEED * speedMult;
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) player.facing = dir;

        if (input.dashBuffer > 0 && player.dashReady && player.dashCooldown <= 0 && player.dashTimer <= 0) {
            const fastStacks = relicCount('fastDash');
            player.dashDir = dir !== 0 ? dir : player.facing;
            player.facing = player.dashDir;
            player.dashTimer = PHYSICS.DASH_DURATION * (1 + fastStacks * 0.14);
            player.dashCooldown = PHYSICS.DASH_COOLDOWN * Math.pow(0.68, fastStacks);
            player.dashReady = false;
            player.onGround = false; player.groundPlat = null;
            player.vy = 0;
            player.vx = player.dashDir * PHYSICS.DASH_SPEED * (1 + fastStacks * 0.12);
            player.scaleX = 1.34; player.scaleY = 0.72;
            input.dashBuffer = 0;
            SoundFX.dash();
            addShake(3.2, 0.1);
            addCamImpulse(-player.dashDir * 5.8, 0);
            spawnRing(player.x + player.w * 0.5, player.y + player.h * 0.5, '#67e8f9', 36);
            spawnParticles(player.x + player.w * 0.5, player.y + player.h * 0.5, '#a5f3fc', 11, 165, 0.04);
        }

        if (player.dashTimer > 0) {
            player.dashTimer = Math.max(0, player.dashTimer - dt);
            player.vy = 0;
            trailEmitTimer -= dt;
            if (trailEmitTimer <= 0) {
                trailEmitTimer = 0.022;
                dashGhosts.push({ x: player.x, y: player.y, facing: player.facing, life: 0.24, maxLife: 0.24, color: activePowers.comet > 0 ? '#fbbf24' : '#67e8f9' });
            }
            if (player.dashTimer === 0) player.vx = clamp(player.vx * 0.55, -maxMoveSpeed, maxMoveSpeed);
        } else {
            if ((player.boostTimer > 0 || activePowers.comet > 0) && Math.abs(player.vx) > 260) {
                trailEmitTimer -= dt;
                if (trailEmitTimer <= 0) {
                    trailEmitTimer = 0.048;
                    dashGhosts.push({ x: player.x, y: player.y, facing: player.facing, life: 0.18, maxLife: 0.18, color: activePowers.comet > 0 ? '#fbbf24' : '#fde047' });
                }
            }
            // Boost runways gently propel forward even while cruising
            const effectiveDir = dir !== 0 ? dir : (player.onGround && player.groundPlat && player.groundPlat.kind === 'boost' ? 1 : 0);
            if (effectiveDir !== 0) {
                const accel = player.onGround ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
                const boost = Math.sign(player.vx) === -effectiveDir ? 1.65 : 1;
                player.vx = clamp(player.vx + effectiveDir * accel * boost * dt, -maxMoveSpeed, maxMoveSpeed);
            } else {
                const decel = player.onGround ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
                if (Math.abs(player.vx) <= decel * dt) player.vx = 0;
                else player.vx -= Math.sign(player.vx) * decel * dt;
            }

            if (input.jumpBuffer > 0) {
                if (player.onGround || player.coyote > 0) {
                    player.vy = PHYSICS.JUMP_SPEED;
                    player.onGround = false; player.groundPlat = null; player.coyote = 0; input.jumpBuffer = 0;
                    player.scaleX = 0.78; player.scaleY = 1.24;
                    SoundFX.jump();
                    spawnDust(player.x + player.w * 0.5, player.y + player.h, 6, 130);
                } else if (player.airJumps > 0) {
                    player.vy = PHYSICS.DOUBLE_JUMP_SPEED;
                    player.airJumps -= 1; input.jumpBuffer = 0;
                    player.scaleX = 0.8; player.scaleY = 1.22;
                    SoundFX.doubleJump();
                    spawnRing(player.x + player.w * 0.5, player.y + player.h - 4, '#ffe588', 28);
                    spawnParticles(player.x + player.w * 0.5, player.y + player.h - 4, '#fff2b2', 7, 115, 0.05);
                }
            }

            let gravity = PHYSICS.GRAVITY * level.weather.gravMult;
            if (!player.onGround && Math.abs(player.vy) < PHYSICS.APEX_VY_THRESHOLD && input.jumpHeld) gravity *= PHYSICS.APEX_GRAVITY_MULT;
            else if (player.vy > 0) gravity *= PHYSICS.FALL_GRAVITY_MULT;

            player.empoweredGlide = hasEmpoweredFlight;
            player.gliding = !player.onGround && input.jumpHeld && player.vy > 35;
            const maxDownSpeed = player.gliding
                ? (hasEmpoweredFlight ? PHYSICS.EMPOWERED_GLIDE_SPEED : PHYSICS.GLIDE_FALL_SPEED)
                : PHYSICS.MAX_FALL_SPEED;
            player.vy = Math.min(maxDownSpeed, player.vy + gravity * dt);
            if (player.gliding && Math.random() < (hasEmpoweredFlight ? 0.35 : 0.18)) {
                spawnParticles(player.x + player.w * 0.5, player.y + 16, hasEmpoweredFlight ? '#a7f3d0' : '#fef3c7', 1, 55, -0.05);
            }

            player.inUpdraft = false;
            for (const u of level.updrafts) {
                if (rectsOverlap(player, u)) {
                    player.inUpdraft = true;
                    player.vy = Math.max(-445, player.vy - 2500 * dt);
                    player.onGround = false; player.groundPlat = null;
                    player.dashReady = true; player.airJumps = Math.max(player.airJumps, 1);
                    if (Math.random() < 0.3) spawnParticles(player.x + player.w * 0.5, player.y + player.h, '#99f6e4', 1, 70, -0.2);
                }
            }
        }

        // 5. Integrate & resolve platforms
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
            const strictOverlapX = player.x + player.w - 3 > p.x && player.x + 3 < p.x + p.w;

            const ridingThis = strictOverlapX && wasOnGround && prevGroundPlat === p && player.vy >= 0;
            const verticalCross = prevBottom <= prevPlatTop + 8 && player.y + player.h >= currPlatTop - 1;
            const strictLanding = strictOverlapX && player.vy >= Math.min(0, p.dy / dt) - 25 && verticalCross;

            // Celeste-style Toe-Snap Ledge Forgiveness: ONLY when genuinely falling from mid-air onto a ledge lip,
            // NEVER when walking off a platform (wasOnGround) or moving away from the edge!
            let snapSide = 0; // -1 = left lip, +1 = right lip
            if (!strictOverlapX && !wasOnGround && prevGroundPlat !== p && player.vy > 60 && verticalCross) {
                if (player.vx >= -10 && player.x + player.w > p.x - PHYSICS.LEDGE_SNAP_X && player.x + player.w <= p.x + 3) {
                    snapSide = -1;
                } else if (player.vx <= 10 && player.x < p.x + p.w + PHYSICS.LEDGE_SNAP_X && player.x >= p.x + p.w - 3) {
                    snapSide = 1;
                }
            }

            if (ridingThis || strictLanding || snapSide !== 0) {
                if (snapSide === -1) player.x = p.x - player.w + 5;
                else if (snapSide === 1) player.x = p.x + p.w - 5;

                player.y = currPlatTop - player.h;
                player.vy = 0; player.onGround = true; player.groundPlat = p;
                player.coyote = PHYSICS.COYOTE_TIME; player.airJumps = maxAirJumps();
                player.dashReady = true; player.gliding = false;

                if (p.kind === 'crumble' && p.crumbleState === 'solid') {
                    p.crumbleState = 'shaking'; p.crumbleTimer = 0.68;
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

        // Corner Mantle Forgiveness: if clipping the top 11px lip of a ledge from mid-air, vault cleanly onto top!
        if (!player.onGround && !wasOnGround && player.vy >= -95 && Math.abs(player.vx) > 75) {
            const pFoot = player.y + player.h;
            for (const p of level.platforms) {
                if (p === prevGroundPlat) continue;
                if (p.kind === 'crumble' && p.crumbleState === 'broken') continue;
                if (pFoot > p.y && pFoot <= p.y + PHYSICS.CORNER_MANTLE_Y) {
                    const hitLeftLip = player.vx > 0 && player.x + player.w >= p.x - 2 && player.x + player.w <= p.x + 12;
                    const hitRightLip = player.vx < 0 && player.x <= p.x + p.w + 2 && player.x >= p.x + p.w - 12;
                    if (hitLeftLip || hitRightLip) {
                        player.x = hitLeftLip ? p.x + 2 : p.x + p.w - player.w - 2;
                        player.y = p.y - player.h;
                        player.vy = 0; player.onGround = true; player.groundPlat = p;
                        player.coyote = PHYSICS.COYOTE_TIME; player.airJumps = maxAirJumps();
                        player.dashReady = true; player.gliding = false;
                        player.scaleX = 1.16; player.scaleY = 0.86;
                        SoundFX.mantle();
                        spawnDust(player.x + player.w * 0.5, p.y, 4, 90);
                        break;
                    }
                }
            }
        }

        if (!player.onGround) player.coyote = Math.max(0, player.coyote - dt);
        else if (Math.abs(player.vx) > 90) {
            player.runCycle += dt * (Math.abs(player.vx) / 36);
            player.stepDustTimer -= dt;
            if (player.stepDustTimer <= 0) {
                player.stepDustTimer = 0.2;
                spawnDust(player.x + player.w * 0.5 - player.facing * 8, player.y + player.h, 2, 48);
            }
        } else player.runCycle = 0;

        player.scaleX = lerp(player.scaleX, 1, Math.min(1, dt * 14));
        player.scaleY = lerp(player.scaleY, 1, Math.min(1, dt * 14));

        if (player.y > WORLD_H + 85) { damagePlayer(true, 0); return; }

        const pCx = player.x + player.w * 0.5;
        const pCy = player.y + player.h * 0.5;

        // 7. Springs, Star-Rings, Twin Star-Portals, Dash Crystals, Powerups & Chests
        for (const s of level.springs) {
            if (s.compress > 0) s.compress = Math.max(0, s.compress - dt * 5.5);
            if (player.vy >= -40 && rectsOverlap(player, { x: s.x - 2, y: s.y - 4, w: s.w + 4, h: s.h + 6 })) {
                player.dashTimer = 0;
                player.vy = PHYSICS.SPRING_SPEED; player.onGround = false; player.groundPlat = null;
                player.coyote = 0; player.airJumps = maxAirJumps(); player.dashReady = true;
                player.scaleX = 0.72; player.scaleY = 1.32; s.compress = 1;
                SoundFX.spring(); addShake(3.5, 0.12);
                spawnRing(s.x + s.w * 0.5, s.y + 4, '#ffd966', 44);
                spawnParticles(s.x + s.w * 0.5, s.y, '#ffe699', 10, 175, 0.25);
            }
        }

        // Sky Star-Rings (Sonic aerial boost! Uses live bobbing Y + generous hitbox + cancels dash so upward launch never gets overwritten)
        for (const rg of level.rings) {
            if (rg.cooldown > 0) { rg.cooldown = Math.max(0, rg.cooldown - dt); continue; }
            const ry = rg.y + Math.sin(worldTime * 3.5 + rg.phase) * 4;
            if (Math.abs(pCx - rg.x) < 30 && Math.abs(pCy - ry) < 40) {
                rg.cooldown = 1.1;
                player.dashTimer = 0;
                player.vx = (player.facing || 1) * 465;
                player.vy = -375;
                player.onGround = false; player.groundPlat = null;
                player.dashReady = true; player.airJumps = maxAirJumps();
                player.boostTimer = 0.48;
                player.scaleX = 1.28; player.scaleY = 0.76;
                hitstopTimer = 0.026;
                SoundFX.ring(); addShake(3.5, 0.12);
                addCamImpulse(-(player.facing || 1) * 5.2, 4);
                spawnRing(rg.x, ry, '#fcd34d', 54);
                spawnParticles(rg.x, ry, '#67e8f9', 16, 195, 0.08);
                addScore(35, rg.x, ry - 18, tr('platformerRingBoost', '星环加速 +35', 'Ring Boost +35'), '#67e8f9');
            }
        }

        // Twin Star-Portals (Cyan Entry -> Amber Exit +30; direct Amber Gate touch -> Resonance Bounce +15!)
        for (const pt of level.portals) {
            if (pt.cooldown > 0) { pt.cooldown = Math.max(0, pt.cooldown - dt); continue; }
            if (Math.abs(pCx - pt.ax) < 30 && Math.abs(pCy - pt.ay) < 40) {
                pt.cooldown = 1.1;
                player.dashTimer = 0;
                spawnRing(pt.ax, pt.ay, '#38bdf8', 48);
                spawnParticles(pt.ax, pt.ay, '#7dd3fc', 16, 180, 0.05);
                player.x = pt.bx - player.w * 0.5;
                player.y = pt.by - player.h * 0.5;
                player.vx = Math.max(310, Math.abs(player.vx));
                player.vy = -310;
                player.onGround = false; player.groundPlat = null;
                player.dashReady = true; player.airJumps = maxAirJumps();
                syncScarfImmediate();
                hitstopTimer = 0.024;
                SoundFX.portal(); addShake(4, 0.14);
                addCamImpulse(-5, 3);
                spawnRing(pt.bx, pt.by, '#fbbf24', 56);
                spawnParticles(pt.bx, pt.by, '#fde68a', 18, 200, 0.05);
                addScore(30, pt.bx, pt.by - 20, tr('platformerPortalWarp', '星门折跃 +30', 'Star Warp +30'), '#fbbf24');
            } else if (Math.abs(pCx - pt.bx) < 28 && Math.abs(pCy - pt.by) < 38) {
                pt.cooldown = 1.2;
                player.dashTimer = 0;
                player.vy = -325;
                player.onGround = false; player.groundPlat = null;
                player.dashReady = true; player.airJumps = maxAirJumps();
                SoundFX.ring(); addShake(2.8, 0.1);
                spawnRing(pt.bx, pt.by, '#fbbf24', 46);
                spawnParticles(pt.bx, pt.by, '#fde68a', 14, 175, 0.06);
                addScore(15, pt.bx, pt.by - 18, tr('platformerPortalEcho', '星门共鸣 +15', 'Gate Echo +15'), '#fde68a');
            }
        }

        for (const cr of level.crystals) {
            if (cr.cooldown > 0) { cr.cooldown = Math.max(0, cr.cooldown - dt); continue; }
            const cy = cr.y + Math.sin(worldTime * 3.6 + cr.phase) * 5;
            if (Math.hypot(pCx - cr.x, pCy - cy) < 34) {
                cr.cooldown = 2.2;
                player.dashReady = true; player.dashCooldown = 0;
                player.airJumps = Math.max(player.airJumps, maxAirJumps());
                if (player.vy > 60) player.vy = -240;
                SoundFX.crystal();
                spawnRing(cr.x, cy, '#5eead4', 38);
                spawnParticles(cr.x, cy, '#99f6e4', 12, 165, 0.08);
                addScore(20, cr.x, cy - 14, tr('platformerCrystalRefill', '冲刺充能 +20', 'Dash Ready +20'), '#5eead4');
            }
        }

        for (const pu of level.powerups) {
            if (pu.got) continue;
            const py = pu.baseY + Math.sin(worldTime * 3.2 + pu.phase) * 6;
            if (Math.hypot(pCx - pu.x, pCy - py) < 36) {
                pu.got = true;
                grantPowerup(pu.type, pu.x, py);
                addScore(30, pu.x, py - 32, '+30', '#ffe985');
            }
        }

        for (const ch of level.chests) {
            if (ch.opened) { if (ch.openAnim < 1) ch.openAnim = Math.min(1, ch.openAnim + dt * 4); continue; }
            if (rectsOverlap(player, { x: ch.x - 6, y: ch.y - 6, w: ch.w + 12, h: ch.h + 10 })) {
                ch.opened = true; ch.openAnim = 0.1;
                SoundFX.chest(); addShake(4.2, 0.18);
                spawnRing(ch.x + ch.w * 0.5, ch.y + 8, '#ffd966', 62);
                spawnParticles(ch.x + ch.w * 0.5, ch.y + 6, '#ffe57f', 22, 220, 0.28);
                grantPowerup(ch.reward, ch.x + ch.w * 0.5, ch.y - 8);
                addScore(120, ch.x + ch.w * 0.5, ch.y - 28, tr('platformerChestOpen', '秘境宝箱 +120', 'Secret Chest +120'), '#ffd966');
            }
        }

        if (!level.checkpoint.activated) {
            const cp = level.checkpoint;
            if (rectsOverlap(player, { x: cp.x - 14, y: cp.y - 16, w: 54, h: 72 })) {
                cp.activated = true; cp.litAnim = 1;
                player.spawnX = cp.spawnX; player.spawnY = cp.spawnY;
                SoundFX.checkpoint();
                spawnRing(cp.x + 12, cp.y + 12, '#ffe07d', 52);
                spawnParticles(cp.x + 12, cp.y + 10, '#ffe899', 16, 175, 0.15);
                addFloatText(cp.x + 12, cp.y - 12, tr('platformerCheckpoint', '检查点已激活', 'Checkpoint!'), '#fff1a8');
            }
        } else if (level.checkpoint.litAnim > 0) level.checkpoint.litAnim = Math.max(0, level.checkpoint.litAnim - dt * 2);

        // Stars, Shards, Meteors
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
                SoundFX.shard(); addShake(3.2, 0.14);
                spawnRing(sh.x, sy, '#c084fc', 48);
                spawnParticles(sh.x, sy, '#e9d5ff', 18, 185, 0.14);
                const gotCount = level.shards.filter(s => s.got).length;
                addScore(80, sh.x, sy - 16, `◆ ${gotCount}/3 +80`, '#f0abfc');
                updateHud(true);
            }
        }

        for (let i = level.starfalls.length - 1; i >= 0; i--) {
            const sf = level.starfalls[i];
            sf.x += sf.vx * dt; sf.y += sf.vy * dt; sf.life -= dt;
            if (Math.hypot(pCx - sf.x, pCy - sf.y) < 34) {
                SoundFX.shard(); spawnRing(sf.x, sf.y, '#fde047', 40); spawnParticles(sf.x, sf.y, '#fef08a', 14, 175, 0.1);
                addScore(45, sf.x, sf.y - 12, tr('platformerMeteorCatch', '流星 +45', 'Meteor +45'), '#fde047');
                level.starfalls.splice(i, 1); continue;
            }
            if (sf.y > WORLD_H + 40 || sf.life <= 0) level.starfalls.splice(i, 1);
        }

        for (const hz of level.hazards) {
            if (rectsOverlap(player, { x: hz.x + 5, y: hz.y + 6, w: hz.w - 10, h: hz.h - 6 })) {
                damagePlayer(false, pCx < hz.x + hz.w * 0.5 ? -1 : 1);
                return;
            }
        }

        for (const enemy of level.enemies) {
            if (enemy.dead) { if (enemy.squish > 0) enemy.squish = Math.max(0, enemy.squish - dt * 3.2); continue; }
            enemy.walkPhase += dt * 7;
            if (enemy.archetype === 'wisp') {
                enemy.x = enemy.baseX + Math.sin(worldTime * enemy.speed + enemy.walkPhase * 0.05) * 34;
                enemy.y = enemy.baseY + Math.cos(worldTime * enemy.speed * 1.4) * 16;
            } else if (enemy.archetype === 'hopper') {
                enemy.hopTimer -= dt;
                if (enemy.y >= enemy.baseY - 0.5 && enemy.hopTimer <= 0) { enemy.vy = -370; enemy.hopTimer = 1.35; }
                enemy.vy = Math.min(600, enemy.vy + PHYSICS.GRAVITY * 0.78 * dt);
                enemy.y += enemy.vy * dt;
                if (enemy.y >= enemy.baseY) { enemy.y = enemy.baseY; enemy.vy = 0; }
                enemy.x = clamp(enemy.x + enemy.dir * enemy.speed * dt, enemy.minX, enemy.maxX);
                if (enemy.x <= enemy.minX) enemy.dir = 1; else if (enemy.x >= enemy.maxX) enemy.dir = -1;
            } else {
                enemy.x += enemy.dir * enemy.speed * dt;
                if (enemy.x <= enemy.minX) { enemy.x = enemy.minX; enemy.dir = 1; }
                else if (enemy.x >= enemy.maxX) { enemy.x = enemy.maxX; enemy.dir = -1; }
            }

            if (rectsOverlap(player, { x: enemy.x + 2, y: enemy.y + 3, w: enemy.w - 4, h: enemy.h - 3 })) {
                const isDashSmash = player.dashTimer > 0 || activePowers.comet > 0;
                const isStomp = player.vy >= -40 && prevBottom <= enemy.y + enemy.h * 0.72;
                if (isDashSmash) {
                    player.dashReady = true; player.airJumps = Math.max(player.airJumps, 1);
                    defeatEnemy(enemy, true);
                } else if (isStomp) {
                    player.vy = input.jumpHeld ? PHYSICS.STOMP_HOLD_BOUNCE : PHYSICS.STOMP_BOUNCE;
                    player.onGround = false; player.groundPlat = null;
                    player.airJumps = maxAirJumps(); player.dashReady = true;
                    player.scaleX = 1.24; player.scaleY = 0.78;
                    defeatEnemy(enemy, false);
                } else {
                    damagePlayer(false, pCx < enemy.x + enemy.w * 0.5 ? -1 : 1);
                    return;
                }
            }
        }

        // 7b. Stardust Storm Chase Climax (Every 3rd Stage!)
        if (level.storm && level.storm.active) {
            const st = level.storm;
            st.pulse += dt * 5;
            if (st.graceTimer > 0) {
                st.graceTimer = Math.max(0, st.graceTimer - dt);
            } else {
                const baseChase = (gameMode === 'blitz' ? 168 : 146) + Math.min(34, Math.floor(levelIndex / 3) * 8);
                const lead = player.x - st.x;
                let chaseSpeed = baseChase;
                if (lead > 480) chaseSpeed *= 1.42;
                else if (lead < 150) chaseSpeed *= 0.84;
                st.x = Math.min(level.goal.x - 110, st.x + chaseSpeed * dt);

                if (st.x >= player.x + 6) {
                    if (activePowers.shield) {
                        activePowers.shield = false;
                        player.invuln = PHYSICS.INVULN_TIME * 0.9;
                        player.vx = 385;
                        player.vy = -270;
                        player.onGround = false; player.groundPlat = null;
                        st.x = Math.max(-175, player.x - 260);
                        st.graceTimer = 0.75;
                        SoundFX.shieldBreak();
                        addShake(6, 0.18);
                        addCamImpulse(-8, 0);
                        spawnRing(player.x + player.w * 0.5, player.y + player.h * 0.5, '#7dd3fc', 64);
                        addFloatText(player.x + player.w * 0.5, player.y - 16, tr('platformerStormPush', '护盾击退风暴！', 'Shield Pushed Storm!'), '#7dd3fc');
                        updateHud(true);
                    } else {
                        st.x = Math.max(-175, player.x - 270);
                        st.graceTimer = 0.75;
                        damagePlayer(false, 1);
                        return;
                    }
                }
            }
        }

        // 7c. Ghost Replay Trajectory Recording (10 Hz) & Live Split Delta
        ghostSampleTimer += dt;
        if (ghostSampleTimer >= 0.10) {
            ghostSampleTimer -= 0.10;
            if (currentGhostRun.length < 650) {
                currentGhostRun.push([
                    Number(stageElapsed.toFixed(2)),
                    Math.round(player.x),
                    Math.round(player.y),
                    player.facing,
                    player.dashTimer > 0 ? 1 : 0
                ]);
            }
            if (activeGhost) {
                ghostSplitDelta = computeGhostSplitDelta(activeGhost, player.x, stageElapsed);
            }
        }

        // Goal Beacon -> Rank Report & Star Relic Draft!
        if (rectsOverlap(player, { x: level.goal.x - 6, y: level.goal.y, w: level.goal.w + 12, h: level.goal.h })) {
            levelClear = true; running = false; level.goal.litAnim = 1;
            currentGhostRun.push([Number(stageElapsed.toFixed(2)), Math.round(player.x), Math.round(player.y), player.facing, 0]);
            if (activeGhost) ghostSplitDelta = computeGhostSplitDelta(activeGhost, level.goal.x, stageElapsed);
            const beatGhost = saveGhostForStage(levelIndex, true);

            const gotStars = level.stars.filter(s => s.got).length;
            const totalStars = level.stars.length;
            const gotShards = level.shards.filter(s => s.got).length;
            const stormBonus = level.isChase ? 180 : 0;
            const clearBonus = 100 + stormBonus + (gotStars === totalStars ? 120 : 0) + (gotShards === 3 ? 250 : 0) + (!stageDamaged ? 80 : 0);
            if (levelIndex % 2 === 0 && lives < maxLives) lives += 1;

            if (beatGhost) SoundFX.ghostBeat();
            SoundFX.clear(); addShake(4.5, 0.22);
            spawnRing(level.goal.x + level.goal.w * 0.5, level.goal.y + 24, '#ffe885', 86);
            spawnParticles(level.goal.x + level.goal.w * 0.5, level.goal.y + 24, '#ffe066', 32, 260, 0.2);
            spawnParticles(level.goal.x + level.goal.w * 0.5, level.goal.y + 42, '#99f3ff', 20, 210, 0.18);
            const allTag = tr('platformerAllStars', '全收集', 'ALL');
            if (level.isChase) {
                addFloatText(level.goal.x + 20, level.goal.y - 36, tr('platformerStormBonus', '风暴逃逸 +180', 'Storm Escape +180'), '#fda4af');
            }
            addScore(clearBonus, level.goal.x + 20, level.goal.y - 12, (gotStars === totalStars || gotShards === 3) ? `+${clearBonus} ★${allTag}` : `+${clearBonus}`);
            updateButtons(); updateStatus();

            nextLevelTimer = setTimeout(() => { openRelicDraft(gotStars, totalStars, gotShards); }, 900);
            return;
        }

        // Scarf physics
        const anchorX = player.x + player.w * 0.5 - player.facing * 5;
        const anchorY = player.y + 17;
        player.scarf[0].x = anchorX; player.scarf[0].y = anchorY;
        const segLen = 6.5;
        for (let i = 1; i < player.scarf.length; i++) {
            const prevNode = player.scarf[i - 1], node = player.scarf[i];
            const flutter = Math.sin(worldTime * 11 + i * 1.4) * (Math.abs(player.vx) > 40 ? 24 : 6);
            node.x += (-player.facing * 42 - player.vx * 0.08) * dt;
            node.y += (22 + flutter) * dt;
            const dx = node.x - prevNode.x, dy = node.y - prevNode.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            if (dist > segLen) { node.x = prevNode.x + (dx / dist) * segLen; node.y = prevNode.y + (dy / dist) * segLen; }
        }

        const targetCamX = clamp(player.x - WORLD_W * 0.35 + player.facing * 68, 0, Math.max(0, level.width - WORLD_W));
        cameraX += (targetCamX - cameraX) * Math.min(1, dt * 6.8);
    }

    function updateVisualEffects(dt) {
        if (shakeTime > 0) { shakeTime = Math.max(0, shakeTime - dt); if (shakeTime === 0) shakeMag = 0; }
        camRecoilX = lerp(camRecoilX, 0, Math.min(1, dt * 16));
        camRecoilY = lerp(camRecoilY, 0, Math.min(1, dt * 16));
        if (Math.abs(camRecoilX) < 0.05) camRecoilX = 0;
        if (Math.abs(camRecoilY) < 0.05) camRecoilY = 0;
        player.blinkTimer -= dt;
        if (player.blinkTimer <= -0.14) player.blinkTimer = 2.4 + Math.random() * 2.8;

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.vy += PHYSICS.GRAVITY * p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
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
            ft.y += ft.vy * dt; ft.vy *= Math.pow(0.25, dt); ft.life -= dt;
            if (ft.life <= 0) floatTexts.splice(i, 1);
        }
        for (let i = dashGhosts.length - 1; i >= 0; i--) {
            dashGhosts[i].life -= dt;
            if (dashGhosts[i].life <= 0) dashGhosts.splice(i, 1);
        }

        if (level && (level.weather.id === 'meteor' || level.theme >= 2) && Math.random() < (level.weather.id === 'meteor' ? 0.08 : 0.015)) {
            shootingStars.push({ x: 200 + Math.random() * WORLD_W, y: 20 + Math.random() * 160, vx: -360 - Math.random() * 180, vy: 120 + Math.random() * 80, life: 0.65, maxLife: 0.65 });
        }
        for (let i = shootingStars.length - 1; i >= 0; i--) {
            const s = shootingStars[i];
            s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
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
    // 8. Illustrated 2D Canvas Renderer (Biomes, Landmarks, Portals, Rings)
    // =========================================================================
    function drawCloudShape(x, y, scale, color) {
        ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 10, 20, 0, Math.PI * 2); ctx.arc(24, 2, 28, 0, Math.PI * 2);
        ctx.arc(54, 8, 22, 0, Math.PI * 2); ctx.arc(74, 15, 15, 0, Math.PI * 2);
        ctx.roundRect(-16, 10, 102, 20, 10); ctx.fill(); ctx.restore();
    }

    function drawTiledMountains(parallax, baseY, color, seedOffset, jagged) {
        const tileW = 480;
        const offset = -((cameraX * parallax) % tileW);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(offset - tileW, WORLD_H);
        for (let tx = offset - tileW; tx <= WORLD_W + tileW; tx += tileW) {
            if (jagged) {
                ctx.lineTo(tx, baseY); ctx.lineTo(tx + 95, baseY - 125); ctx.lineTo(tx + 175, baseY - 45);
                ctx.lineTo(tx + 285, baseY - 155); ctx.lineTo(tx + 380, baseY - 60); ctx.lineTo(tx + 435, baseY - 95); ctx.lineTo(tx + tileW, baseY);
            } else {
                ctx.lineTo(tx, baseY);
                ctx.quadraticCurveTo(tx + 120, baseY - 110 - seedOffset, tx + 240, baseY - 10);
                ctx.quadraticCurveTo(tx + 360, baseY - 125 + seedOffset, tx + tileW, baseY);
            }
        }
        ctx.lineTo(WORLD_W + tileW, WORLD_H); ctx.closePath(); ctx.fill();
    }

    function drawBackground(biome) {
        const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
        sky.addColorStop(0, biome.skyTop); sky.addColorStop(0.58, biome.skyMid); sky.addColorStop(1, biome.skyBot);
        ctx.fillStyle = sky; ctx.fillRect(0, 0, WORLD_W, WORLD_H);

        // Diagonal golden sunbeams in Sunlit Meadow!
        if (biome.type === 'meadow') {
            ctx.save();
            const beam = ctx.createLinearGradient(WORLD_W - 220, 0, WORLD_W - 420, WORLD_H);
            beam.addColorStop(0, 'rgba(255, 250, 220, 0.18)');
            beam.addColorStop(1, 'rgba(255, 250, 220, 0)');
            ctx.fillStyle = beam;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.moveTo(WORLD_W - 90 - i * 110, 0);
                ctx.lineTo(WORLD_W - 20 - i * 110, 0);
                ctx.lineTo(WORLD_W - 240 - i * 110, WORLD_H);
                ctx.lineTo(WORLD_W - 350 - i * 110, WORLD_H);
                ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        }

        if (biome.type === 'aurora' || biome.type === 'ruins' || biome.type === 'crimson') {
            for (let i = 0; i < 46; i++) {
                const sx = (i * 193 + 47) % WORLD_W, sy = (i * 97 + 23) % 235;
                const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(worldTime * 1.4 + i * 0.9));
                ctx.fillStyle = `rgba(255, 250, 235, ${twinkle * 0.72})`;
                ctx.beginPath(); ctx.arc(sx, sy, (i % 3 === 0) ? 1.8 : 1.1, 0, Math.PI * 2); ctx.fill();
            }
        }

        ctx.save();
        for (const s of shootingStars) {
            ctx.strokeStyle = `rgba(255, 245, 200, ${clamp(s.life / s.maxLife, 0, 1) * 0.85})`;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.08, s.y - s.vy * 0.08); ctx.stroke();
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
                ctx.beginPath(); ctx.moveTo(0, 260);
                for (let x = 0; x <= WORLD_W; x += 40) ctx.lineTo(x, 110 + band * 36 + Math.sin(x * 0.008 + worldTime * (0.55 + band * 0.2) + band * 2) * 28);
                ctx.lineTo(WORLD_W, 260); ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        }

        const celestialX = WORLD_W - 145 - (cameraX * 0.03) % 90;
        const celestialY = biome.type === 'canyon' || biome.type === 'crimson' ? 162 : 102;
        ctx.fillStyle = biome.sunHalo; ctx.beginPath(); ctx.arc(celestialX, celestialY, 72, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = biome.sunColor; ctx.beginPath(); ctx.arc(celestialX, celestialY, 35, 0, Math.PI * 2); ctx.fill();
        if (biome.type === 'ruins') {
            ctx.fillStyle = biome.skyTop; ctx.beginPath(); ctx.arc(celestialX + 12, celestialY - 6, 29, 0, Math.PI * 2); ctx.fill();
        }

        if (biome.type === 'crimson') {
            for (let i = 0; i < 8; i++) {
                const lx = ((i * 145 + 70 - cameraX * 0.22) % (WORLD_W + 140) + (WORLD_W + 140)) % (WORLD_W + 140) - 70;
                const ly = 130 + (i % 3) * 65 + Math.sin(worldTime * 1.4 + i) * 10;
                ctx.fillStyle = 'rgba(255, 198, 122, 0.22)'; ctx.beginPath(); ctx.arc(lx, ly, 16, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#ffd584'; ctx.beginPath(); ctx.roundRect(lx - 4, ly - 6, 8, 11, 3); ctx.fill();
            }
        }

        const cloudWrap = 1280;
        for (let i = 0; i < 6; i++) {
            const rawX = (i * 220 + 60 - cameraX * 0.12 - worldTime * 6) % cloudWrap;
            drawCloudShape(rawX < -140 ? rawX + cloudWrap : rawX, 62 + (i % 3) * 44, 0.58 + (i % 3) * 0.18, biome.cloudColor);
        }

        drawTiledMountains(0.16, 445, biome.farMountain, 15, biome.type === 'aurora' || biome.type === 'canyon');
        drawTiledMountains(0.32, 485, biome.midHills, -10, biome.type === 'canyon' || biome.type === 'crimson');
        drawTiledMountains(0.5, 520, biome.nearHills, 12, false);

        if (level && level.weather.id === 'tailwind') {
            ctx.save(); ctx.strokeStyle = 'rgba(255, 248, 220, 0.26)'; ctx.lineWidth = 1.6;
            for (let i = 0; i < 7; i++) {
                const wx = ((worldTime * 280 + i * 190) % (WORLD_W + 160)) - 80;
                const wy = 90 + (i * 63) % 360;
                ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + 70, wy); ctx.stroke();
            }
            ctx.restore();
        }

        ctx.fillStyle = biome.moteColor;
        for (const m of ambientMotes) { ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill(); }
    }

    function drawPlatformLandmark(p, biome) {
        if (!p.landmark) return;
        const cx = p.x + Math.min(72, p.w * 0.3);
        const y = p.y + p.dipY;
        ctx.save();
        if (p.landmark === 'torii' || biome.type === 'crimson') {
            // Vermilion Sanctuary Gate silhouette
            ctx.fillStyle = 'rgba(182, 46, 42, 0.85)';
            ctx.fillRect(cx - 24, y - 58, 7, 58);
            ctx.fillRect(cx + 17, y - 58, 7, 58);
            ctx.fillRect(cx - 32, y - 62, 64, 7);
            ctx.fillRect(cx - 26, y - 48, 52, 5);
            // Swaying lantern
            const sw = Math.sin(worldTime * 3 + p.id) * 3;
            ctx.fillStyle = '#ffe08a';
            ctx.beginPath(); ctx.arc(cx + sw, y - 34, 5, 0, Math.PI * 2); ctx.fill();
        } else if (p.landmark === 'pillars' || biome.type === 'ruins') {
            // Broken Arcane Marble Pillars with glowing rune ring
            ctx.fillStyle = 'rgba(196, 184, 232, 0.55)';
            ctx.fillRect(cx - 22, y - 56, 10, 56);
            ctx.fillRect(cx + 12, y - 40, 10, 40);
            ctx.strokeStyle = 'rgba(255, 224, 130, 0.65)';
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(cx, y - 48, 9, 0, Math.PI * 2); ctx.stroke();
        } else if (p.landmark === 'signpost') {
            // Wooden Trail Signpost pointing forward
            ctx.fillStyle = '#6b472b';
            ctx.fillRect(cx - 2, y - 38, 5, 38);
            ctx.fillStyle = '#c98e53';
            ctx.beginPath();
            ctx.moveTo(cx - 10, y - 34); ctx.lineTo(cx + 18, y - 34); ctx.lineTo(cx + 25, y - 28);
            ctx.lineTo(cx + 18, y - 22); ctx.lineTo(cx - 10, y - 22); ctx.closePath(); ctx.fill();
        } else {
            // Mossy Stone Archway
            ctx.strokeStyle = 'rgba(125, 118, 108, 0.72)';
            ctx.lineWidth = 9;
            ctx.beginPath();
            ctx.arc(cx, y - 20, 24, Math.PI, 0);
            ctx.moveTo(cx - 24, y - 20); ctx.lineTo(cx - 24, y);
            ctx.moveTo(cx + 24, y - 20); ctx.lineTo(cx + 24, y);
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawUpdraft(u) {
        ctx.save();
        const grad = ctx.createLinearGradient(u.x, u.y + u.h, u.x, u.y);
        grad.addColorStop(0, 'rgba(180, 248, 242, 0.04)');
        grad.addColorStop(0.5, 'rgba(180, 248, 242, 0.24)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.roundRect(u.x, u.y, u.w, u.h, 16); ctx.fill();
        ctx.strokeStyle = 'rgba(224, 255, 250, 0.68)';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 3; i++) {
            const t = ((worldTime * 1.45 + i * 0.33 + u.phase) % 1);
            const ry = u.y + u.h - t * u.h;
            const rx = u.x + u.w * (0.25 + i * 0.25) + Math.sin(worldTime * 6 + i) * 4;
            ctx.globalAlpha = Math.sin(t * Math.PI) * 0.85;
            ctx.beginPath(); ctx.moveTo(rx, ry + 16); ctx.quadraticCurveTo(rx + 4, ry + 8, rx - 2, ry); ctx.stroke();
        }
        ctx.restore();
    }

    function drawPlatform(p, biome) {
        drawPlatformLandmark(p, biome);

        if (p.kind === 'crumble' && p.crumbleState === 'broken') {
            ctx.save(); ctx.strokeStyle = 'rgba(255, 224, 150, 0.28)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.roundRect(p.x, p.y, p.w, p.h, 7); ctx.stroke(); ctx.restore(); return;
        }

        const shakeX = (p.kind === 'crumble' && p.crumbleState === 'shaking') ? Math.sin(worldTime * 55) * 3 : 0;
        const y = p.y + p.dipY, x = p.x + shakeX, w = p.w, h = p.h;

        if (p.kind === 'moving') {
            ctx.save(); ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'; ctx.lineWidth = 2; ctx.setLineDash([5, 7]);
            ctx.beginPath();
            if (p.moveAxis === 'x') { ctx.moveTo(p.baseX - p.moveAmp + w * 0.5, p.baseY + h * 0.5); ctx.lineTo(p.baseX + p.moveAmp + w * 0.5, p.baseY + h * 0.5); }
            else { ctx.moveTo(p.baseX + w * 0.5, p.baseY - p.moveAmp + h * 0.5); ctx.lineTo(p.baseX + w * 0.5, p.baseY + p.moveAmp + h * 0.5); }
            ctx.stroke(); ctx.restore();

            const grad = ctx.createLinearGradient(x, y, x, y + h);
            grad.addColorStop(0, biome.ferryTop); grad.addColorStop(1, biome.ferryBot);
            ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.roundRect(x + 6, y + 3, w - 12, 4, 2); ctx.fill();
            ctx.fillStyle = biome.ferryGlow; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(worldTime * 6 + p.movePhase);
            ctx.beginPath(); ctx.moveTo(x + w * 0.5 - 10, y + h); ctx.lineTo(x + w * 0.5, y + h + 11); ctx.lineTo(x + w * 0.5 + 10, y + h); ctx.closePath(); ctx.fill();
            ctx.globalAlpha = 1; return;
        }

        if (p.kind === 'crumble') {
            const grad = ctx.createLinearGradient(x, y, x, y + h);
            grad.addColorStop(0, p.crumbleState === 'shaking' ? '#f59e0b' : '#b88856'); grad.addColorStop(1, '#5c3c28');
            ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.fill();
            ctx.strokeStyle = p.crumbleState === 'shaking' ? '#fef08a' : 'rgba(255, 224, 150, 0.65)'; ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x + w * 0.3, y + 3); ctx.lineTo(x + w * 0.36, y + 11); ctx.lineTo(x + w * 0.32, y + h - 3);
            ctx.moveTo(x + w * 0.68, y + 3); ctx.lineTo(x + w * 0.63, y + 12); ctx.lineTo(x + w * 0.7, y + h - 3);
            ctx.stroke(); return;
        }

        if (p.kind === 'cloud') {
            const grad = ctx.createLinearGradient(x, y, x, y + h + 8);
            grad.addColorStop(0, biome.cloudTop); grad.addColorStop(1, biome.cloudBot);
            ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
            const puffs = Math.max(3, Math.floor(w / 28));
            for (let i = 0; i < puffs; i++) {
                const px = x + 14 + (i * (w - 28)) / Math.max(1, puffs - 1);
                ctx.beginPath(); ctx.arc(px, y + h - 3, 10 + (i % 2) * 2, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.roundRect(x + 6, y + 2, w - 12, 4, 2); ctx.fill(); return;
        }

        const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
        bodyGrad.addColorStop(0, biome.platBodyTop); bodyGrad.addColorStop(1, biome.platBodyBot);
        ctx.fillStyle = bodyGrad; ctx.beginPath(); ctx.roundRect(x, y + 5, w, h - 5, [4, 4, 10, 10]); ctx.fill();

        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        for (let sx = x + 28; sx < x + w - 20; sx += 44) ctx.fillRect(sx, y + 11, 2, Math.min(12, h - 14));

        // Kinetic Boost-Strip Runway top with scrolling glowing chevrons!
        if (p.kind === 'boost') {
            ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.roundRect(x - 2, y, w + 4, 10, [7, 7, 4, 4]); ctx.fill();
            ctx.save();
            ctx.beginPath(); ctx.roundRect(x, y, w, 10, 4); ctx.clip();
            ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.2;
            const shift = (worldTime * 95) % 24;
            for (let cx = x - 24 + shift; cx < x + w + 24; cx += 24) {
                ctx.beginPath(); ctx.moveTo(cx, y + 2); ctx.lineTo(cx + 6, y + 5); ctx.lineTo(cx, y + 8); ctx.stroke();
            }
            ctx.restore();
            return;
        }

        ctx.fillStyle = biome.platCap; ctx.beginPath(); ctx.roundRect(x - 2, y, w + 4, 9, [7, 7, 4, 4]); ctx.fill();
        ctx.fillStyle = biome.platCapHighlight; ctx.beginPath(); ctx.roundRect(x + 4, y + 1.5, w - 8, 3, 2); ctx.fill();
        ctx.fillStyle = biome.platTrim;
        for (let tx = x + 10; tx < x + w - 14; tx += 22) { ctx.beginPath(); ctx.arc(tx, y + 9, 4, 0, Math.PI); ctx.fill(); }

        // Biome-specific surface details (icicles in Aurora, wildflowers in Meadow, runes in Ruins)
        if (biome.type === 'aurora' && p.kind !== 'ground') {
            ctx.fillStyle = 'rgba(205, 240, 255, 0.72)';
            for (let ix = x + 18; ix < x + w - 18; ix += 32) {
                ctx.beginPath(); ctx.moveTo(ix - 4, y + h - 1); ctx.lineTo(ix, y + h + 11 + (ix % 5)); ctx.lineTo(ix + 4, y + h - 1); ctx.closePath(); ctx.fill();
            }
        } else if (biome.type === 'meadow' && w >= 120) {
            for (let fx = x + 28; fx < x + w - 26; fx += 52) {
                ctx.fillStyle = (fx % 2 === 0) ? '#ffe066' : '#ff8c7a';
                ctx.beginPath(); ctx.arc(fx, y - 3, 2.4, 0, Math.PI * 2); ctx.fill();
            }
        }
    }

    function drawSkyRing(rg) {
        ctx.save();
        ctx.translate(rg.x, rg.y + Math.sin(worldTime * 3.5 + rg.phase) * 4);
        ctx.rotate(-0.22);
        ctx.globalAlpha = rg.cooldown > 0 ? 0.32 : 1;
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.ellipse(0, 0, 12, 22, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, 7, 15, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
    }

    function drawPortalPair(pt) {
        // Subtle glowing dotted warp tether linking Entry -> Exit
        ctx.save();
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 8]);
        ctx.beginPath();
        ctx.moveTo(pt.ax, pt.ay);
        ctx.quadraticCurveTo((pt.ax + pt.bx) * 0.5, Math.min(pt.ay, pt.by) - 55, pt.bx, pt.by);
        ctx.stroke();
        ctx.setLineDash([]);

        const drawGate = (gx, gy, outerCol, innerCol) => {
            ctx.save();
            ctx.translate(gx, gy);
            const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
            halo.addColorStop(0, outerCol + '88');
            halo.addColorStop(1, outerCol + '00');
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();

            ctx.rotate(worldTime * 2.2);
            ctx.strokeStyle = outerCol;
            ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.ellipse(0, 0, 14, 21, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = innerCol;
            ctx.globalAlpha = 0.65;
            ctx.beginPath(); ctx.ellipse(0, 0, 8, 13, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        };

        drawGate(pt.ax, pt.ay, '#38bdf8', '#e0f2fe');
        drawGate(pt.bx, pt.by, '#fbbf24', '#fef3c7');
        ctx.restore();
    }

    function drawDashCrystal(cr) {
        const cy = cr.y + Math.sin(worldTime * 3.6 + cr.phase) * 5;
        ctx.save(); ctx.translate(cr.x, cy);
        if (cr.cooldown > 0) {
            ctx.strokeStyle = 'rgba(94, 234, 212, 0.32)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(9, 0); ctx.lineTo(0, 11); ctx.lineTo(-9, 0); ctx.closePath(); ctx.stroke();
            ctx.restore(); return;
        }
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
        halo.addColorStop(0, 'rgba(94, 234, 212, 0.62)'); halo.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2dd4bf'; ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(10, 0); ctx.lineTo(0, 13); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ccfbf1'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(5, -1); ctx.lineTo(0, 3); ctx.lineTo(-4, -1); ctx.closePath(); ctx.fill();
        ctx.restore();
    }

    function drawPowerup(pu) {
        if (pu.got) return;
        const meta = POWERUP_META[pu.type];
        const y = pu.baseY + Math.sin(worldTime * 3.2 + pu.phase) * 6;
        ctx.save(); ctx.translate(pu.x, y);
        const halo = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
        halo.addColorStop(0, meta.color + '88'); halo.addColorStop(1, meta.color + '00');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#141925'; ctx.strokeStyle = meta.color; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = meta.color; ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(pu.type === 'magnet' ? '◎' : (pu.type === 'shield' ? '◈' : (pu.type === 'feather' ? '✦' : '⚡')), 0, 0.5);
        ctx.restore();
    }

    function drawChest(ch) {
        ctx.save(); ctx.translate(ch.x, ch.y);
        if (!ch.opened) {
            const halo = ctx.createRadialGradient(ch.w * 0.5, ch.h * 0.4, 4, ch.w * 0.5, ch.h * 0.4, 30);
            halo.addColorStop(0, 'rgba(255, 224, 120, 0.55)'); halo.addColorStop(1, 'rgba(255, 224, 120, 0)');
            ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ch.w * 0.5, ch.h * 0.4, 30, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#7c4a26'; ctx.beginPath(); ctx.roundRect(0, 9, ch.w, ch.h - 9, 4); ctx.fill();
        ctx.fillStyle = ch.opened ? '#5c3419' : '#9c5d2f'; ctx.beginPath(); ctx.roundRect(-1, ch.opened ? -3 : 2, ch.w + 2, 10, [6, 6, 2, 2]); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.fillRect(2, 10, ch.w - 4, 2.5); ctx.fillRect(ch.w * 0.5 - 3, 9, 6, 7);
        ctx.restore();
    }

    function drawShard(sh) {
        if (sh.got) return;
        const y = sh.baseY + Math.sin(worldTime * 2.8 + sh.phase) * 6;
        ctx.save(); ctx.translate(sh.x, y);
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
        halo.addColorStop(0, 'rgba(232, 121, 249, 0.65)'); halo.addColorStop(1, 'rgba(232, 121, 249, 0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(Math.sin(worldTime * 2.2 + sh.phase) * 0.22);
        ctx.fillStyle = '#d946ef'; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(11, 0); ctx.lineTo(0, 15); ctx.lineTo(-11, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fae8ff'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(5, 0); ctx.lineTo(0, 5); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
    }

    function drawSpring(s) {
        const comp = s.compress * 6, baseY = s.y + s.h, topY = s.y + comp, cx = s.x + s.w * 0.5;
        ctx.fillStyle = '#536273'; ctx.beginPath(); ctx.roundRect(s.x + 2, baseY - 5, s.w - 4, 5, 2); ctx.fill();
        ctx.strokeStyle = '#ffd666'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(cx - 8, baseY - 4); ctx.lineTo(cx + 8, lerp(baseY - 4, topY + 5, 0.35));
        ctx.lineTo(cx - 8, lerp(baseY - 4, topY + 5, 0.72)); ctx.lineTo(cx + 7, topY + 5); ctx.stroke();
        const padGrad = ctx.createLinearGradient(s.x, topY, s.x, topY + 7);
        padGrad.addColorStop(0, '#ff9f43'); padGrad.addColorStop(1, '#e15f41');
        ctx.fillStyle = padGrad; ctx.beginPath(); ctx.roundRect(s.x - 1, topY, s.w + 2, 7, 4); ctx.fill();
        ctx.fillStyle = '#fff2cc'; ctx.fillRect(s.x + 5, topY + 1.5, s.w - 10, 2);
    }

    function drawHazard(hz, biome) {
        const sw = hz.w / 3;
        for (let i = 0; i < 3; i++) {
            const sx = hz.x + i * sw;
            ctx.fillStyle = biome.thornColor; ctx.beginPath(); ctx.moveTo(sx + 1, hz.y + hz.h); ctx.lineTo(sx + sw * 0.5, hz.y); ctx.lineTo(sx + sw - 1, hz.y + hz.h); ctx.closePath(); ctx.fill();
            ctx.fillStyle = biome.thornRim; ctx.beginPath(); ctx.moveTo(sx + sw * 0.5, hz.y + 1); ctx.lineTo(sx + sw * 0.5 - 2.5, hz.y + hz.h - 2); ctx.lineTo(sx + sw * 0.5 + 1, hz.y + hz.h - 2); ctx.closePath(); ctx.fill();
        }
    }

    function drawStar(star) {
        const y = star.y || (star.baseY + Math.sin(worldTime * 3.4 + star.phase) * 5);
        const pulse = 1 + 0.1 * Math.sin(worldTime * 5 + star.phase);
        ctx.save(); ctx.translate(star.x, y);
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 20 * pulse);
        halo.addColorStop(0, 'rgba(255, 232, 118, 0.52)'); halo.addColorStop(1, 'rgba(255, 232, 118, 0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, 20 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(Math.sin(worldTime * 2 + star.phase) * 0.16); ctx.scale(pulse, pulse);
        ctx.fillStyle = '#ffd94a'; ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 5.2 : 12.2;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff9d6'; ctx.beginPath(); ctx.arc(-2, -2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function drawEnemy(e) {
        if (e.dead && e.squish <= 0) return;
        const w = e.w, h = e.h, cx = e.x + w * 0.5, bottom = e.y + h;
        ctx.save(); ctx.translate(cx, bottom);
        if (e.dead) { ctx.scale(1.45, 0.25 * e.squish); ctx.globalAlpha = e.squish; }

        if (e.archetype === 'wisp') {
            const flap = Math.sin(worldTime * 14 + e.walkPhase) * 7;
            ctx.fillStyle = '#7c3aed';
            ctx.beginPath(); ctx.moveTo(-8, -12); ctx.lineTo(-22, -16 + flap); ctx.lineTo(-14, -6); ctx.closePath();
            ctx.moveTo(8, -12); ctx.lineTo(22, -16 + flap); ctx.lineTo(14, -6); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#5b21b6'; ctx.beginPath(); ctx.arc(0, -12, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(-4, -13, 2.5, 0, Math.PI * 2); ctx.arc(4, -13, 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.restore(); return;
        }
        if (e.archetype === 'hopper') {
            const charge = (e.y >= e.baseY - 1 && e.hopTimer < 0.28) ? 1.18 : 1;
            ctx.scale(charge, 1 / charge);
            const g = ctx.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, '#34d399'); g.addColorStop(1, '#047857');
            ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-w * 0.5, -h + 4, w, h - 4, [15, 15, 6, 6]); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5, -13, 3.8, 0, Math.PI * 2); ctx.arc(5, -13, 3.8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#064e3b'; ctx.beginPath(); ctx.arc(-5 + e.dir * 1.5, -13, 1.8, 0, Math.PI * 2); ctx.arc(5 + e.dir * 1.5, -13, 1.8, 0, Math.PI * 2); ctx.fill();
            ctx.restore(); return;
        }
        if (!e.dead) { ctx.translate(0, -Math.abs(Math.sin(e.walkPhase)) * 2.5); const sq = 1 + Math.sin(e.walkPhase * 2) * 0.06; ctx.scale(sq, 1 / sq); }
        const footShift = Math.sin(e.walkPhase) * 3;
        ctx.fillStyle = '#3b242c'; ctx.beginPath(); ctx.ellipse(-7 + footShift, -2, 5, 3, 0, 0, Math.PI * 2); ctx.ellipse(7 - footShift, -2, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
        const bodyGrad = ctx.createLinearGradient(0, -h, 0, 0); bodyGrad.addColorStop(0, '#e06354'); bodyGrad.addColorStop(1, '#a63434');
        ctx.fillStyle = bodyGrad; ctx.beginPath(); ctx.roundRect(-w * 0.5, -h + 2, w, h - 4, [13, 13, 8, 8]); ctx.fill();
        ctx.fillStyle = '#ffd18c'; ctx.beginPath();
        ctx.moveTo(-9, -h + 4); ctx.lineTo(-12, -h - 3); ctx.lineTo(-4, -h + 2);
        ctx.moveTo(9, -h + 4); ctx.lineTo(12, -h - 3); ctx.lineTo(4, -h + 2); ctx.fill();
        const look = e.dir * 2.2;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5 + look, -14, 4.2, 0, Math.PI * 2); ctx.arc(5 + look, -14, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e272e'; ctx.beginPath(); ctx.arc(-5 + look * 1.4, -14, 2, 0, Math.PI * 2); ctx.arc(5 + look * 1.4, -14, 2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function drawCheckpoint(cp) {
        const x = cp.x, y = cp.y;
        ctx.fillStyle = '#5c5368'; ctx.beginPath(); ctx.roundRect(x + 9, y + 12, 6, 44, 3); ctx.fill();
        ctx.fillStyle = '#40394a'; ctx.beginPath(); ctx.roundRect(x + 2, y + 50, 20, 6, 3); ctx.fill();
        if (cp.activated) {
            const wave = Math.sin(worldTime * 6) * 3;
            ctx.fillStyle = '#ff8c66'; ctx.beginPath(); ctx.moveTo(x + 15, y + 18); ctx.lineTo(x + 38, y + 24 + wave); ctx.lineTo(x + 15, y + 32); ctx.closePath(); ctx.fill();
            const glow = ctx.createRadialGradient(x + 12, y + 10, 2, x + 12, y + 10, 26);
            glow.addColorStop(0, 'rgba(255, 232, 130, 0.75)'); glow.addColorStop(1, 'rgba(255, 232, 130, 0)');
            ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x + 12, y + 10, 26, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = cp.activated ? '#ffe57f' : '#8b95a5';
        ctx.beginPath(); ctx.moveTo(x + 12, y); ctx.lineTo(x + 21, y + 10); ctx.lineTo(x + 12, y + 20); ctx.lineTo(x + 3, y + 10); ctx.closePath(); ctx.fill();
    }

    function drawGoalBeacon(goal) {
        const cx = goal.x + goal.w * 0.5, bottom = goal.y + goal.h;
        const beamGrad = ctx.createLinearGradient(cx, goal.y - 120, cx, bottom);
        beamGrad.addColorStop(0, 'rgba(255, 236, 153, 0)');
        beamGrad.addColorStop(0.6, levelClear ? 'rgba(255, 236, 153, 0.45)' : 'rgba(255, 236, 153, 0.18)');
        beamGrad.addColorStop(1, 'rgba(255, 236, 153, 0.04)');
        ctx.fillStyle = beamGrad; ctx.fillRect(cx - 22, goal.y - 120, 44, goal.h + 120);
        ctx.fillStyle = '#48566a'; ctx.beginPath(); ctx.roundRect(cx - 24, bottom - 12, 48, 12, 4); ctx.fill();
        ctx.fillStyle = '#62738c'; ctx.beginPath(); ctx.roundRect(cx - 17, bottom - 22, 34, 10, 3); ctx.fill();
        const pillarGrad = ctx.createLinearGradient(cx - 7, 0, cx + 7, 0);
        pillarGrad.addColorStop(0, '#c89b3c'); pillarGrad.addColorStop(0.45, '#ffe58f'); pillarGrad.addColorStop(1, '#9f7222');
        ctx.fillStyle = pillarGrad; ctx.beginPath(); ctx.roundRect(cx - 6, goal.y + 28, 12, goal.h - 48, 4); ctx.fill();
        const topY = goal.y + 18 + Math.sin(worldTime * 3.5) * 4;
        const halo = ctx.createRadialGradient(cx, topY, 3, cx, topY, 38);
        halo.addColorStop(0, 'rgba(255, 240, 165, 0.88)'); halo.addColorStop(0.5, 'rgba(130, 235, 255, 0.28)'); halo.addColorStop(1, 'rgba(255, 240, 165, 0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, topY, 38, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(cx, topY); ctx.rotate(worldTime * 0.9); ctx.fillStyle = '#fff4b8'; ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4, r = i % 2 === 0 ? 17 : 7;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill(); ctx.restore();
    }

    function drawGhostRunner() {
        if (!activeGhost || !level || activeGhost.seed !== level.seed) return;
        const sample = sampleGhostAtTime(activeGhost, stageElapsed);
        if (!sample) return;
        const cx = sample.x + player.w * 0.5;
        const bottom = sample.y + player.h;
        if (cx < cameraX - 60 || cx > cameraX + WORLD_W + 60) return;

        ctx.save();
        ctx.translate(cx, bottom);
        const pulse = 0.44 + Math.sin(worldTime * 6) * 0.08;
        ctx.globalAlpha = sample.done ? 0.25 : pulse;

        // Spectral aura
        const halo = ctx.createRadialGradient(0, -18, 3, 0, -18, 26);
        halo.addColorStop(0, 'rgba(103, 232, 249, 0.55)');
        halo.addColorStop(1, 'rgba(103, 232, 249, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(0, -18, 26, 0, Math.PI * 2); ctx.fill();

        // Translucent silhouette matching player proportions
        ctx.save();
        ctx.scale(sample.facing || 1, 1);
        ctx.fillStyle = sample.dash ? '#67e8f9' : '#fde68a';
        // Spectral scarf flare
        ctx.beginPath();
        ctx.moveTo(-4, -22);
        ctx.quadraticCurveTo(-18, -24 + Math.sin(worldTime * 11) * 3, -24, -18);
        ctx.quadraticCurveTo(-16, -15, -4, -18);
        ctx.closePath();
        ctx.fill();
        // Cloak & head silhouette
        ctx.beginPath();
        ctx.roundRect(-10, -24, 20, 19, [8, 8, 5, 5]);
        ctx.roundRect(-9, -36, 18, 13, 6);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();

        // Tiny floating GHOST tag
        ctx.globalAlpha = 0.85;
        ctx.font = '800 10px ui-monospace, system-ui, "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#cffafe';
        ctx.fillText(tr('platformerGhostLabel', '残影', 'GHOST'), 0, -45);
        ctx.restore();
    }

    function drawStardustStorm() {
        if (!level || !level.storm || !level.storm.active) return;
        const st = level.storm;
        const frontX = st.x;
        if (frontX < cameraX - 180) return;

        ctx.save();
        const wallLeft = Math.min(cameraX - 60, frontX - 380);
        const wallW = Math.max(40, frontX - wallLeft);
        const wallGrad = ctx.createLinearGradient(wallLeft, 0, frontX + 26, 0);
        wallGrad.addColorStop(0, 'rgba(38, 10, 28, 0.94)');
        wallGrad.addColorStop(0.68, 'rgba(136, 19, 55, 0.82)');
        wallGrad.addColorStop(0.92, 'rgba(234, 88, 12, 0.65)');
        wallGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');

        ctx.fillStyle = wallGrad;
        ctx.beginPath();
        ctx.moveTo(wallLeft, 0);
        for (let y = 0; y <= WORLD_H; y += 22) {
            const wave = Math.sin(y * 0.032 - worldTime * 9.5) * 16 + Math.cos(y * 0.068 + worldTime * 6.2) * 8;
            ctx.lineTo(frontX + wave, y);
        }
        ctx.lineTo(wallLeft, WORLD_H);
        ctx.closePath();
        ctx.fill();

        // Glowing golden-crimson plasma edge filament
        ctx.strokeStyle = 'rgba(253, 186, 116, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let y = 0; y <= WORLD_H; y += 18) {
            const wave = Math.sin(y * 0.032 - worldTime * 9.5) * 16 + Math.cos(y * 0.068 + worldTime * 6.2) * 8;
            if (y === 0) ctx.moveTo(frontX + wave, y);
            else ctx.lineTo(frontX + wave, y);
        }
        ctx.stroke();

        // Swirling sparks leaping forward off the storm wall
        for (let i = 0; i < 16; i++) {
            const prog = ((worldTime * 1.4 + i * 0.27) % 1);
            const sx = frontX - 24 + prog * 92;
            const sy = ((i * 89 + worldTime * 75) % (WORLD_H - 20)) + 10;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(251, 113, 133, 0.85)';
            ctx.globalAlpha = Math.sin(prog * Math.PI);
            ctx.beginPath();
            ctx.arc(sx, sy, 1.8 + (i % 3) * 0.9, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    function drawPlayer() {
        for (const g of dashGhosts) {
            const alpha = (g.life / g.maxLife) * 0.5;
            ctx.save();
            ctx.translate(g.x + player.w * 0.5, g.y + player.h);
            ctx.scale(g.facing || 1, 1);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = g.color;
            // Stylized character silhouette (scarf tail + cloak + head + visor cap)
            ctx.beginPath();
            ctx.moveTo(-4, -22);
            ctx.lineTo(-20, -19);
            ctx.lineTo(-4, -15);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.roundRect(-10, -24, 20, 19, [8, 8, 5, 5]);
            ctx.roundRect(-9, -36, 18, 13, 6);
            ctx.fill();
            ctx.restore();
        }
        if (player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0) return;

        const cx = player.x + player.w * 0.5, bottom = player.y + player.h;
        if (activePowers.magnet > 0) {
            ctx.save(); ctx.strokeStyle = 'rgba(92, 225, 230, 0.35)'; ctx.lineWidth = 1.6; ctx.setLineDash([6, 8]);
            ctx.beginPath(); ctx.arc(cx, bottom - 18, 42 + Math.sin(worldTime * 6) * 4, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        }
        if (activePowers.comet > 0) {
            const aura = ctx.createRadialGradient(cx, bottom - 18, 4, cx, bottom - 18, 34);
            aura.addColorStop(0, 'rgba(251, 191, 36, 0.55)'); aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(cx, bottom - 18, 34, 0, Math.PI * 2); ctx.fill();
        }

        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = player.dashTimer > 0 ? '#38bdf8' : (activePowers.comet > 0 ? '#f59e0b' : '#ff6b6b');
        ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(player.scarf[0].x, player.scarf[0].y);
        for (let i = 1; i < player.scarf.length; i++) ctx.lineTo(player.scarf[i].x, player.scarf[i].y);
        ctx.stroke(); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();

        const tilt = clamp(player.vx / PHYSICS.MOVE_SPEED, -1, 1) * 0.08;
        ctx.save(); ctx.translate(cx, bottom); ctx.rotate(tilt); ctx.scale(player.scaleX * player.facing, player.scaleY);

        if (player.gliding || player.inUpdraft) {
            const powered = player.empoweredGlide || player.inUpdraft;
            const flap = Math.sin(worldTime * (powered ? 16 : 11)) * (powered ? 5.5 : 3.2);
            const span = powered ? 32 : 24;
            ctx.save();
            ctx.fillStyle = player.inUpdraft
                ? 'rgba(103, 232, 249, 0.78)'
                : (player.empoweredGlide ? 'rgba(110, 231, 183, 0.86)' : 'rgba(254, 240, 138, 0.76)');
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
            ctx.lineWidth = 1.2;
            // Left wing
            ctx.beginPath();
            ctx.moveTo(-7, -21);
            ctx.quadraticCurveTo(-span, -34 + flap, -span + 6, -13 + flap * 0.4);
            ctx.quadraticCurveTo(-14, -15, -7, -18);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            // Right wing
            ctx.beginPath();
            ctx.moveTo(5, -21);
            ctx.quadraticCurveTo(span - 4, -34 + flap, span - 9, -13 + flap * 0.4);
            ctx.quadraticCurveTo(12, -15, 5, -18);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.restore();
        }
        const stride = player.onGround ? Math.sin(player.runCycle * 2) * 5.5 : (player.vy < 0 ? -3 : 3);
        ctx.fillStyle = '#253244'; ctx.beginPath(); ctx.roundRect(-9 + stride, -7, 8, 7, 3); ctx.roundRect(1 - stride, -7, 8, 7, 3); ctx.fill();
        const cloakGrad = ctx.createLinearGradient(0, -24, 0, -5); cloakGrad.addColorStop(0, '#3a5985'); cloakGrad.addColorStop(1, '#253957');
        ctx.fillStyle = cloakGrad; ctx.beginPath(); ctx.roundRect(-11, -24, 22, 19, [8, 8, 5, 5]); ctx.fill();
        ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(2, -14, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.roundRect(-11, -25, 22, 5, 2.5); ctx.fill();
        ctx.fillStyle = '#fce0bd'; ctx.beginPath(); ctx.roundRect(-10, -37, 20, 14, 7); ctx.fill();
        ctx.fillStyle = '#2f4b73'; ctx.beginPath(); ctx.arc(0, -33, 11.5, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.roundRect(-2, -35, 14, 4, 2); ctx.fill();

        ctx.fillStyle = '#1b2636';
        if (player.blinkTimer < 0) { ctx.fillRect(1, -30, 4, 1.5); ctx.fillRect(6, -30, 3, 1.5); }
        else {
            ctx.beginPath(); ctx.arc(3, -30, 2.1, 0, Math.PI * 2); ctx.arc(8, -30, 1.8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.fillRect(3.4, -31.2, 1, 1); ctx.fillRect(8.3, -31.2, 0.9, 0.9);
        }
        if (!player.onGround && player.airJumps > 0) {
            ctx.strokeStyle = 'rgba(255, 232, 133, 0.68)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.ellipse(0, -42, 7, 2.4, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();

        if (activePowers.shield) {
            ctx.save(); ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)'; ctx.fillStyle = 'rgba(125, 211, 252, 0.14)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, bottom - 19, 25 + Math.sin(worldTime * 5) * 1.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
        }
    }

    function drawCanvasHud() {
        const barW = 240, barH = 6, bx = (WORLD_W - barW) * 0.5, by = 16;
        ctx.save();

        // Subtle kinetic edge glow while boosting / dashing, or crimson proximity warning during Storm Chase
        if (level.storm && level.storm.active) {
            const lead = player.x - level.storm.x;
            if (lead < 290) {
                const danger = clamp((290 - lead) / 230, 0, 1);
                const pulse = 0.72 + 0.28 * Math.sin(worldTime * 11);
                const warnGrad = ctx.createLinearGradient(0, 0, 145, 0);
                warnGrad.addColorStop(0, `rgba(220, 38, 38, ${(0.34 * danger * pulse).toFixed(3)})`);
                warnGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
                ctx.fillStyle = warnGrad;
                ctx.fillRect(0, 0, 145, WORLD_H);
            }
        }
        if (player.dashTimer > 0 || player.boostTimer > 0 || activePowers.comet > 0) {
            const vig = ctx.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.34, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.62);
            vig.addColorStop(0, 'rgba(0,0,0,0)');
            vig.addColorStop(1, player.dashTimer > 0 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(251, 191, 36, 0.15)');
            ctx.fillStyle = vig; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
        }

        ctx.fillStyle = 'rgba(15, 23, 42, 0.50)';
        ctx.beginPath(); ctx.roundRect(bx - 16, by - 7, barW + 32, 20, 10); ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath(); ctx.roundRect(bx, by, barW, barH, 3); ctx.fill();

        const maxX = Math.max(1, level.goal.x - level.spawn.x);
        const prog = clamp((player.x - level.spawn.x) / maxX, 0, 1);
        ctx.fillStyle = '#ffd966'; ctx.beginPath(); ctx.roundRect(bx, by, barW * prog, barH, 3); ctx.fill();

        // Storm front indicator sweeping behind player on progress bar
        if (level.storm && level.storm.active) {
            const sProg = clamp((level.storm.x - level.spawn.x) / maxX, 0, 1);
            if (sProg > 0) {
                ctx.fillStyle = '#ef4444';
                ctx.beginPath(); ctx.roundRect(bx, by, barW * sProg, barH, 3); ctx.fill();
            }
            ctx.fillStyle = '#fda4af';
            ctx.beginPath(); ctx.arc(bx + barW * sProg, by + barH * 0.5, 4.5, 0, Math.PI * 2); ctx.fill();
        }

        // Ghost runner diamond marker on progress bar
        if (activeGhost && activeGhost.seed === level.seed) {
            const gSample = sampleGhostAtTime(activeGhost, stageElapsed);
            if (gSample) {
                const gProg = clamp((gSample.x - level.spawn.x) / maxX, 0, 1);
                const gx = bx + barW * gProg;
                const gy = by + barH * 0.5;
                ctx.fillStyle = '#67e8f9';
                ctx.beginPath();
                ctx.moveTo(gx, gy - 5); ctx.lineTo(gx + 4.5, gy); ctx.lineTo(gx, gy + 5); ctx.lineTo(gx - 4.5, gy);
                ctx.closePath(); ctx.fill();
            }
        }

        const cpProg = clamp((level.checkpoint.x - level.spawn.x) / maxX, 0.1, 0.9);
        ctx.fillStyle = level.checkpoint.activated ? '#ffe066' : '#cbd5e1';
        ctx.beginPath(); ctx.arc(bx + barW * cpProg, by + barH * 0.5, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff1a8'; ctx.beginPath(); ctx.arc(bx + barW, by + barH * 0.5, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx + barW * prog, by + barH * 0.5, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // Top-Left: Dash Ready + Speedrun Timer + Live Ghost Split Delta
        const lang = getLang();
        const dashReady = player.dashReady && player.dashCooldown <= 0;
        const hasSplit = ghostSplitDelta != null && Number.isFinite(ghostSplitDelta);
        const hudW = hasSplit ? 244 : 188;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
        ctx.beginPath(); ctx.roundRect(16, 11, hudW, 24, 9); ctx.fill();
        ctx.fillStyle = dashReady ? '#5eead4' : '#64748b';
        ctx.font = '800 12px ui-monospace, system-ui, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(dashReady ? (lang === 'zh' ? '⚡ 冲刺就绪' : '⚡ DASH READY') : (lang === 'zh' ? '⚡ 充能中…' : '⚡ CHARGING'), 26, 23);
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'right';
        ctx.fillText(`${stageElapsed.toFixed(1)}s`, 194, 23);
        if (hasSplit) {
            const ahead = ghostSplitDelta <= 0;
            ctx.fillStyle = ahead ? '#4ade80' : '#fca5a5';
            ctx.textAlign = 'right';
            ctx.fillText(`${ahead ? '-' : '+'}${Math.abs(ghostSplitDelta).toFixed(1)}s`, 16 + hudW - 10, 23);
        }

        // Top-Right: Active Power-up Bars
        let py = 12;
        for (const key of ['magnet', 'feather', 'comet']) {
            if (activePowers[key] <= 0) continue;
            const meta = POWERUP_META[key], frac = clamp(activePowers[key] / meta.dur, 0, 1);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.56)'; ctx.beginPath(); ctx.roundRect(WORLD_W - 148, py, 132, 22, 8); ctx.fill();
            ctx.fillStyle = meta.color; ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.roundRect(WORLD_W - 148, py, 132 * frac, 22, 8); ctx.fill();
            ctx.globalAlpha = 1; ctx.fillStyle = '#fffaf0'; ctx.font = '700 11px system-ui, "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
            ctx.fillText(`${lang === 'zh' ? meta.nameZh : meta.nameEn} ${activePowers[key].toFixed(1)}s`, WORLD_W - 138, py + 11.5);
            py += 26;
        }

        if (combo > 1 && comboTimer > 0) {
            ctx.fillStyle = 'rgba(255, 217, 102, 0.95)';
            ctx.font = '800 13px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(formatStr(tr('platformerCombo', '连击 ×{combo}', 'COMBO ×{combo}'), { combo }), bx + barW + 24, by + 3);
        }

        if (running && stageIntroTimer > 0) {
            const biome = BIOMES[level.theme % BIOMES.length];
            const introDur = level.isChase ? 3.1 : 2.6;
            const a = clamp(Math.min(stageIntroTimer, introDur - stageIntroTimer) * 2.4, 0, 1);
            ctx.globalAlpha = a;
            ctx.fillStyle = level.isChase ? 'rgba(92, 16, 30, 0.88)' : 'rgba(14, 19, 32, 0.78)';
            ctx.strokeStyle = level.isChase ? 'rgba(251, 146, 60, 0.85)' : 'rgba(255, 255, 255, 0.14)';
            ctx.lineWidth = 1.5;
            const pillW = level.isChase ? 480 : 430;
            ctx.beginPath(); ctx.roundRect(WORLD_W * 0.5 - pillW * 0.5, 48, pillW, 34, 17); ctx.fill(); ctx.stroke();
            ctx.fillStyle = level.isChase ? '#fde68a' : '#fff8e1'; ctx.font = '700 13px system-ui, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const txt = level.isChase
                ? (lang === 'zh'
                    ? `⚡ 第 ${levelIndex} 关 · 星尘风暴追逐！极速奔向星光信标`
                    : `⚡ Stage ${levelIndex} · STARDUST STORM CHASE! Outrun the storm!`)
                : (lang === 'zh'
                    ? `第 ${levelIndex} 关 · ${biome.nameZh} · ${level.archetype.nameZh} · 「${level.weather.nameZh}」`
                    : `Stage ${levelIndex} · ${biome.nameEn} · ${level.archetype.nameEn} · ${level.weather.nameEn}`);
            ctx.fillText(txt, WORLD_W * 0.5, 65);
        }
        ctx.restore();
    }

    function drawOverlayBanner(title, subtitle, subBadge) {
        ctx.save();
        ctx.fillStyle = 'rgba(13, 21, 36, 0.34)'; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
        const cardW = 520, cardH = subBadge ? 138 : 118;
        const cx = (WORLD_W - cardW) * 0.5, cy = (WORLD_H - cardH) * 0.5 - 10;

        ctx.fillStyle = 'rgba(18, 28, 46, 0.88)';
        ctx.strokeStyle = 'rgba(255, 230, 153, 0.45)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(cx, cy, cardW, cardH, 16); ctx.fill(); ctx.stroke();

        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (subBadge) {
            ctx.fillStyle = '#f6c95e'; ctx.font = '700 12.5px ui-monospace, system-ui, sans-serif';
            ctx.fillText(subBadge, WORLD_W * 0.5, cy + 28);
            ctx.fillStyle = '#fffaf0'; ctx.font = '800 26px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.fillText(title, WORLD_W * 0.5, cy + 64);
            ctx.fillStyle = '#d7e3f4'; ctx.font = '600 14.5px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.fillText(subtitle, WORLD_W * 0.5, cy + 104);
        } else {
            ctx.fillStyle = '#fffaf0'; ctx.font = '800 26px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.fillText(title, WORLD_W * 0.5, cy + 42);
            ctx.fillStyle = '#d7e3f4'; ctx.font = '600 14.5px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.fillText(subtitle, WORLD_W * 0.5, cy + 82);
        }
        ctx.restore();
    }

    function draw() {
        if (!level) return;
        const biome = BIOMES[level.theme % BIOMES.length];
        ctx.save();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        const jitterX = shakeTime > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
        const jitterY = shakeTime > 0 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
        if (jitterX || jitterY || camRecoilX || camRecoilY) {
            ctx.translate(jitterX + camRecoilX, jitterY + camRecoilY);
        }

        drawBackground(biome);

        ctx.save();
        ctx.translate(-Math.round(cameraX), 0);

        for (const u of level.updrafts) drawUpdraft(u);
        for (const p of level.platforms) {
            if (p.x + p.w < cameraX - 100 || p.x > cameraX + WORLD_W + 100) continue;
            drawPlatform(p, biome);
        }
        for (const s of level.springs) drawSpring(s);
        for (const hz of level.hazards) drawHazard(hz, biome);
        for (const ch of level.chests) drawChest(ch);
        for (const pt of level.portals) drawPortalPair(pt);
        for (const rg of level.rings) drawSkyRing(rg);

        drawCheckpoint(level.checkpoint);
        drawGoalBeacon(level.goal);

        for (const cr of level.crystals) drawDashCrystal(cr);
        for (const pu of level.powerups) drawPowerup(pu);
        for (const sh of level.shards) drawShard(sh);
        for (const star of level.stars) { if (!star.got && star.x > cameraX - 40 && star.x < cameraX + WORLD_W + 40) drawStar(star); }
        for (const sf of level.starfalls) drawStar({ x: sf.x, y: sf.y, baseY: sf.y, phase: 0 });
        for (const e of level.enemies) drawEnemy(e);

        for (const sw of shockwaves) {
            ctx.save(); ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
            ctx.strokeStyle = sw.color; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        }
        for (const pt of particles) {
            ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1); ctx.fillStyle = pt.color;
            ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;

        drawGhostRunner();
        drawPlayer();
        drawStardustStorm();

        for (const ft of floatTexts) {
            ctx.save(); ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
            ctx.font = '800 14.5px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)'; ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
            ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y); ctx.restore();
        }
        ctx.restore();

        drawCanvasHud();

        const lang = getLang();
        if (!running && !finished && !levelClear && !choosingRelic) {
            const dailyPrefix = gameMode === 'daily'
                ? (lang === 'zh' ? `每日星途 ${dailyDateKey.slice(5)} · ` : `DAILY ${dailyDateKey.slice(5)} · `)
                : '';
            const ghostCue = (gameMode === 'daily' && activeGhost && activeGhost.seed === level.seed)
                ? (lang === 'zh' ? ' · 幽灵残影已就位' : ' · Ghost Ready')
                : '';
            const badge = lang === 'zh'
                ? `${dailyPrefix}${biome.nameZh} · ${level.archetype.nameZh} · ${level.weather.nameZh}${ghostCue}`
                : `${dailyPrefix}${biome.nameEn} · ${level.archetype.nameEn} · ${level.weather.nameEn}${ghostCue}`;
            drawOverlayBanner(
                tr('platformerTitle', '星光冲刺', 'Starbound Sprint'),
                tr('platformerStartPrompt', '空格跳跃 · Shift 冲刺 · 点击画面开启随机征程', 'Space to Jump · Shift to Star-Dash · Click to Begin'),
                badge
            );
        } else if (paused) {
            drawOverlayBanner(tr('pausedStatus', '已暂停', 'Paused'), tr('platformerPausedPrompt', '已暂停 · 按 P 或点击继续', 'Paused · Press P or Resume to continue'));
        } else if (levelClear && !choosingRelic) {
            drawOverlayBanner(tr('platformerWin', '抵达星光信标！', 'Beacon reached!'), tr('platformerLevelClear', '信标已点亮！即将揭晓评级与赐福…', 'Beacon lit! Rank & Relic draft incoming…'));
        } else if (finished) {
            drawOverlayBanner(tr('gameOver', '游戏结束', 'Game Over'), tr('platformerGameOverPrompt', '按回车或点击“新游戏”开启全新随机世界', 'Press Enter or New Game for a fresh random world'));
        }

        ctx.restore();
    }

    // =========================================================================
    // 9. Main Loop & Controls
    // =========================================================================
    function syncDirectionInput() {
        input.left = keyMap.has('ArrowLeft') || keyMap.has('KeyA') || Boolean(touchLeftBtn && touchLeftBtn.classList.contains('active')) || gpState.left;
        input.right = keyMap.has('ArrowRight') || keyMap.has('KeyD') || Boolean(touchRightBtn && touchRightBtn.classList.contains('active')) || gpState.right;
    }

    function pollGamepad() {
        if (!navigator.getGamepads) return;
        const pads = navigator.getGamepads();
        let pad = null;
        for (let i = 0; i < pads.length; i++) {
            if (pads[i] && pads[i].connected) { pad = pads[i]; break; }
        }
        const wasConnected = gpState.connected;
        gpState.connected = Boolean(pad);
        if (wasConnected !== gpState.connected) updateHud(true);
        if (!pad) {
            if (gpState.left || gpState.right) { gpState.left = false; gpState.right = false; syncDirectionInput(); }
            return;
        }

        const ax0 = pad.axes && pad.axes.length > 0 ? pad.axes[0] : 0;
        const b = pad.buttons || [];
        const pressed = (idx) => Boolean(b[idx] && b[idx].pressed);

        const nextLeft = ax0 < -0.28 || pressed(14);
        const nextRight = ax0 > 0.28 || pressed(15);
        const nextJump = pressed(0) || pressed(1);
        const nextDash = pressed(2) || pressed(5) || pressed(7);
        const nextStart = pressed(9);

        if (choosingRelic) {
            const cards = relicGridEl ? relicGridEl.querySelectorAll('.relic-choice-card') : [];
            if (nextLeft && !gpState.dpadL && cards.length) {
                gpState.relicIdx = (gpState.relicIdx + cards.length - 1) % cards.length;
                cards[gpState.relicIdx].focus();
            }
            if (nextRight && !gpState.dpadR && cards.length) {
                gpState.relicIdx = (gpState.relicIdx + 1) % cards.length;
                cards[gpState.relicIdx].focus();
            }
            if (nextJump && !gpState.jump) selectRelicChoice(gpState.relicIdx);
        } else {
            if (nextLeft !== gpState.left || nextRight !== gpState.right) {
                gpState.left = nextLeft;
                gpState.right = nextRight;
                syncDirectionInput();
                if ((nextLeft || nextRight) && !running && !finished && !levelClear) {
                    running = true; paused = false; updateButtons(); updateStatus();
                }
            }
            if (nextJump && !gpState.jump) triggerJumpPress();
            else if (!nextJump && gpState.jump) triggerJumpRelease();
            if (nextDash && !gpState.dash) triggerDashPress();
            if (nextStart && !gpState.start) startOrTogglePause();
        }

        gpState.dpadL = nextLeft;
        gpState.dpadR = nextRight;
        gpState.jump = nextJump;
        gpState.dash = nextDash;
        gpState.start = nextStart;
    }

    window.addEventListener('gamepadconnected', () => { gpState.connected = true; updateHud(true); });
    window.addEventListener('gamepaddisconnected', () => { gpState.connected = false; gpState.left = false; gpState.right = false; syncDirectionInput(); updateHud(true); });

    function frame(ts) {
        if (!lastFrameTs) lastFrameTs = ts;
        const rawDt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000));
        lastFrameTs = ts;

        pollGamepad();

        if (running && !paused && !finished && !levelClear && !choosingRelic) {
            if (hitstopTimer > 0) hitstopTimer = Math.max(0, hitstopTimer - rawDt);
            else {
                accumulator += rawDt;
                while (accumulator >= FIXED_DT) {
                    stepPhysics(FIXED_DT);
                    accumulator -= FIXED_DT;
                    if (!running || finished || levelClear || choosingRelic) { accumulator = 0; break; }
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
    if (modeVoyageBtn) modeVoyageBtn.addEventListener('click', () => setGameMode('voyage'));
    if (modeBlitzBtn) modeBlitzBtn.addEventListener('click', () => setGameMode('blitz'));
    if (modeDailyBtn) modeDailyBtn.addEventListener('click', () => setGameMode('daily'));
    if (muteBtn) muteBtn.addEventListener('click', () => { SoundFX.toggleMute(); updateButtons(); });

    function openPlatformerPoster() {
        if (!window.GameVerse || !window.GameVerse.poster || !level) return;
        if (running && !paused && !finished && !levelClear && !choosingRelic) {
            paused = true;
            updateButtons();
            updateStatus();
        }
        const lang = getLang();
        const biome = BIOMES[level.theme % BIOMES.length];
        const gotStars = level.stars.filter(s => s.got).length;
        const totalStars = level.stars.length;
        const gotShards = level.shards.filter(s => s.got).length;
        const modeName = gameMode === 'daily'
            ? (lang === 'zh' ? `每日星途 ${dailyDateKey.slice(5)}` : `Daily ${dailyDateKey.slice(5)}`)
            : (gameMode === 'blitz' ? (lang === 'zh' ? '疾风 ×1.5' : 'Blitz ×1.5') : (lang === 'zh' ? '探索模式' : 'Voyage'));
        const rankSeal = lastStageRank || (totalSRanks > 0 ? 'S' : '星');
        const relicNames = Object.keys(runRelics).filter(id => runRelics[id] > 0).map(id => {
            const m = RELIC_POOL.find(r => r.id === id);
            return m ? `${m.icon}${lang === 'zh' ? m.nameZh : m.nameEn}` : '';
        }).filter(Boolean);

        window.GameVerse.poster.open({
            slug: 'starbound-sprint',
            kicker: `${lang === 'zh' ? '星光冲刺' : 'STARBOUND SPRINT'} · ${modeName}`,
            title: lang === 'zh' ? '星途战绩实录' : 'Starbound Record',
            subtitle: lang === 'zh'
                ? `第 ${levelIndex} 关 · ${biome.nameZh} · ${level.archetype.nameZh}`
                : `Stage ${levelIndex} · ${biome.nameEn} · ${level.archetype.nameEn}`,
            seal: rankSeal,
            heroLabel: lang === 'zh' ? '本局得分 / 历史最高' : 'RUN SCORE / BEST',
            heroValue: String(Math.max(score, bestScore)),
            heroUnit: lastStageRank ? (lang === 'zh' ? `${lastStageRank} 级评价` : `RANK ${lastStageRank}`) : (lang === 'zh' ? `S评×${totalSRanks}` : `S×${totalSRanks}`),
            stats: [
                { label: lang === 'zh' ? '最高关卡' : 'Best Stage', value: lang === 'zh' ? `第 ${bestStage} 关` : `Stage ${bestStage}`, accent: bestStage >= 3 },
                { label: lang === 'zh' ? '本关用时' : 'Stage Time', value: `${stageElapsed.toFixed(1)}s` },
                { label: lang === 'zh' ? '星光 / 星核' : 'Stars / Cores', value: `★${gotStars}/${totalStars} ◆${gotShards}/3`, accent: gotShards === 3 }
            ],
            note: relicNames.length
                ? (lang === 'zh' ? `携行赐福：${relicNames.slice(0, 4).join(' · ')}` : `Relics: ${relicNames.slice(0, 4).join(' · ')}`)
                : (lang === 'zh' ? `赐福图鉴 ${discoveredRelics.size}/${RELIC_POOL.length} · 累计 S 评 ${totalSRanks} 次` : `Codex ${discoveredRelics.size}/${RELIC_POOL.length} · ${totalSRanks} S-Ranks`)
        });
    }

    if (posterToolbarBtn) posterToolbarBtn.addEventListener('click', openPlatformerPoster);
    if (relicPosterBtn) relicPosterBtn.addEventListener('click', openPlatformerPoster);
    document.addEventListener('gameverseMuteChanged', updateButtons);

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
                    running = true; paused = false; updateButtons(); updateStatus();
                }
                if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') triggerJumpPress();
            }
        } else if (['ShiftLeft', 'ShiftRight', 'KeyK', 'KeyX'].includes(e.code) && !e.repeat) {
            e.preventDefault(); triggerDashPress();
        } else if ((e.key === 'p' || e.key === 'P') && !e.repeat) {
            if (running && !finished && !levelClear) { paused = !paused; updateButtons(); updateStatus(); }
        } else if (e.key === 'Enter' && finished) {
            e.preventDefault(); newGame(true);
        } else if ((e.key === 'r' || e.key === 'R') && !e.repeat && !e.ctrlKey && !e.metaKey) {
            newGame(true);
        }
    });

    window.addEventListener('keyup', (e) => {
        keyMap.delete(e.code); syncDirectionInput();
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            const stillHeld = keyMap.has('Space') || keyMap.has('ArrowUp') || keyMap.has('KeyW') || gpState.jump;
            if (!stillHeld) triggerJumpRelease();
        }
    });

    window.addEventListener('blur', () => {
        keyMap.clear(); input.left = false; input.right = false; input.jumpHeld = false;
        [touchLeftBtn, touchRightBtn, touchJumpBtn, touchDashBtn].forEach(b => b && b.classList.remove('active'));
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
        const release = (e) => { if (e) e.preventDefault(); if (!btn.classList.contains('active')) return; btn.classList.remove('active'); onRelease(); };
        btn.addEventListener('pointerdown', press);
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('pointerleave', release);
    }

    bindHoldButton(touchLeftBtn, () => { if (!running && !finished && !levelClear && !choosingRelic) startOrTogglePause(); syncDirectionInput(); }, syncDirectionInput);
    bindHoldButton(touchRightBtn, () => { if (!running && !finished && !levelClear && !choosingRelic) startOrTogglePause(); syncDirectionInput(); }, syncDirectionInput);
    bindHoldButton(touchJumpBtn, triggerJumpPress, triggerJumpRelease);
    bindHoldButton(touchDashBtn, triggerDashPress, () => {});

    // =========================================================================
    // 6c. First-Visit Spotlight Onboarding Tour (Auto-scroll + Click-to-Open)
    // =========================================================================
    let guideTourActive = false;
    let tourRafId = 0;

    function updateTourSpotlightPosition() {
        if (!guideTourActive || !guideDrawerEl || !tourHoleEl || !tourRingEl || !tourBubbleEl) return;
        const rect = guideDrawerEl.getBoundingClientRect();
        const pad = 6;
        const x = Math.max(4, rect.left - pad);
        const y = Math.max(4, rect.top - pad);
        const w = Math.max(40, rect.width + pad * 2);
        const h = Math.max(40, rect.height + pad * 2);

        tourHoleEl.setAttribute('x', x.toFixed(1));
        tourHoleEl.setAttribute('y', y.toFixed(1));
        tourHoleEl.setAttribute('width', w.toFixed(1));
        tourHoleEl.setAttribute('height', h.toFixed(1));

        tourRingEl.style.left = `${x.toFixed(1)}px`;
        tourRingEl.style.top = `${y.toFixed(1)}px`;
        tourRingEl.style.width = `${w.toFixed(1)}px`;
        tourRingEl.style.height = `${h.toFixed(1)}px`;

        const bw = tourBubbleEl.offsetWidth || 380;
        const bh = tourBubbleEl.offsetHeight || 156;
        const bx = clamp(rect.left + rect.width * 0.5 - bw * 0.5, 12, window.innerWidth - bw - 12);
        const spaceAbove = rect.top - 16;
        let by;
        if (spaceAbove >= bh + 18) {
            by = rect.top - bh - 18;
            tourBubbleEl.classList.remove('is-below');
        } else {
            by = Math.min(window.innerHeight - bh - 12, rect.bottom + 18);
            tourBubbleEl.classList.add('is-below');
        }
        tourBubbleEl.style.left = `${bx.toFixed(1)}px`;
        tourBubbleEl.style.top = `${by.toFixed(1)}px`;
    }

    function finishGuideTour(playedChime) {
        if (!guideTourActive) return;
        guideTourActive = false;
        if (tourRafId) {
            cancelAnimationFrame(tourRafId);
            tourRafId = 0;
        }
        try { localStorage.setItem(GUIDE_TOUR_KEY, '1'); } catch (_) {}
        if (tourLayerEl) {
            tourLayerEl.classList.remove('is-active');
            tourLayerEl.setAttribute('aria-hidden', 'true');
        }
        if (playedChime) SoundFX.crystal();
    }

    function startFirstVisitGuideTour() {
        if (!guideDrawerEl || !tourLayerEl) return;
        let seen = false;
        try { seen = localStorage.getItem(GUIDE_TOUR_KEY) === '1'; } catch (_) {}
        if (seen) return;

        // Smoothly scroll the guide drawer into view so even small 1280x720 screens see it immediately!
        setTimeout(() => {
            if (guideDrawerEl.open) {
                try { localStorage.setItem(GUIDE_TOUR_KEY, '1'); } catch (_) {}
                return;
            }
            guideDrawerEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            guideTourActive = true;
            tourLayerEl.classList.add('is-active');
            tourLayerEl.setAttribute('aria-hidden', 'false');

            const track = () => {
                if (!guideTourActive) return;
                updateTourSpotlightPosition();
                tourRafId = requestAnimationFrame(track);
            };
            updateTourSpotlightPosition();
            tourRafId = requestAnimationFrame(track);
        }, 380);
    }

    if (tourSkipBtn) {
        tourSkipBtn.addEventListener('click', () => finishGuideTour(false));
    }

    if (guideJumpBtn && guideDrawerEl) {
        guideJumpBtn.addEventListener('click', () => {
            if (guideTourActive) finishGuideTour(true);
            guideDrawerEl.open = true;
            if (running && !paused && !finished && !levelClear && !choosingRelic) {
                paused = true;
                updateButtons();
                updateStatus();
            }
            guideDrawerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    if (guideDrawerEl) {
        guideDrawerEl.addEventListener('toggle', () => {
            if (guideDrawerEl.open) {
                if (guideTourActive) finishGuideTour(true);
                if (running && !paused && !finished && !levelClear && !choosingRelic) {
                    paused = true;
                    updateButtons();
                    updateStatus();
                }
            }
        });
    }

    window.addEventListener('keydown', (e) => {
        if (guideTourActive && e.key === 'Escape') {
            e.preventDefault();
            finishGuideTour(false);
        }
    });

    document.addEventListener('languageChanged', () => { updateHud(true); updateButtons(); updateStatus(); renderFieldGuide(); draw(); });

    initAmbientMotes();
    renderFieldGuide();
    newGame(false);
    startFirstVisitGuideTour();
    requestAnimationFrame(frame);
})(typeof window !== 'undefined' ? window : globalThis);
