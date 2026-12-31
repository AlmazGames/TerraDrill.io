(() => {
  'use strict';

  const WORLD_RADIUS = 2200;
  const WORLD_SIZE = WORLD_RADIUS * 2;
  const CELL_SIZE = 32;
  const GRID_DIM = Math.floor(WORLD_SIZE / CELL_SIZE);
  const CHUNK_WORLD = 540;
  const CHUNK_SCALE = 0.5;
  const CHUNK_PX = Math.round(CHUNK_WORLD * CHUNK_SCALE);

  const MIN_SEGMENTS = 6;
  const MAX_SEGMENTS = 38;
  const MAX_STAT_LVL = 7;
  const ENEMY_COLOR = '#e64a4a';
  const RAIL_BULLET_COLOR = '#ff7373';

  const BOT_NAMES = [
    'MoleKing', 'ViperTank', 'BurrowX', 'SlateBite',
    'GoldRush', 'CoreHunter', 'DiggyPro', 'IronWorm',
    'PrismFang', 'TunnelRat', 'GeoBorer', 'Quartz'
  ];

  const CLASSES = {
    digger:          { id: 'digger',          name: 'Digger',          tier: 0, zoom: 1.00, drillType: 'single',        drillWidth: 1.15, ignoreTerrainSlow: false, turretInterval: 4, headWeapon: 'cannon',     segmentWeapon: 'turret',         dmgMult: 1.00, reloadMult: 1.00, bSpeedMult: 1.00, rangeMult: 1.00, bRad: 6.0, pierce: 1, drillDmgMult: 1.00, armorMult: 1.00, spread: 0.00, evolvesTo: ['twin_drill', 'sniper_worm', 'machine_worm'] },
    twin_drill:      { id: 'twin_drill',      name: 'Twin-Drill',      tier: 1, zoom: 0.92, drillType: 'twin',          drillWidth: 1.84, ignoreTerrainSlow: false, turretInterval: 3, headWeapon: 'twin',       segmentWeapon: 'turret',         dmgMult: 0.92, reloadMult: 0.88, bSpeedMult: 1.05, rangeMult: 1.05, bRad: 6.5, pierce: 1, drillDmgMult: 1.45, armorMult: 0.92, spread: 0.00, evolvesTo: ['mega_borer'] },
    sniper_worm:     { id: 'sniper_worm',     name: 'Sniper-Worm',     tier: 1, zoom: 0.77, drillType: 'pointed',       drillWidth: 1.12, ignoreTerrainSlow: false, turretInterval: 3, headWeapon: 'sniper',     segmentWeapon: 'sniper_turret',  dmgMult: 1.55, reloadMult: 1.35, bSpeedMult: 1.42, rangeMult: 1.55, bRad: 6.2, pierce: 1, drillDmgMult: 1.10, armorMult: 1.00, spread: 0.00, evolvesTo: ['rail_serpent'] },
    machine_worm:    { id: 'machine_worm',    name: 'Machine-Worm',    tier: 1, zoom: 0.91, drillType: 'broad',         drillWidth: 1.20, ignoreTerrainSlow: false, turretInterval: 3, headWeapon: 'machine',    segmentWeapon: 'machine_turret', dmgMult: 0.72, reloadMult: 0.48, bSpeedMult: 1.14, rangeMult: 1.02, bRad: 5.2, pierce: 1, drillDmgMult: 1.10, armorMult: 1.00, spread: 0.12, evolvesTo: ['gatling_serpent'] },
    mega_borer:      { id: 'mega_borer',      name: 'Mega-Borer',      tier: 2, zoom: 0.84, drillType: 'triple',        drillWidth: 2.30, ignoreTerrainSlow: true,  turretInterval: 3, headWeapon: 'heavy_twin', segmentWeapon: 'heavy_turret',   dmgMult: 1.45, reloadMult: 0.95, bSpeedMult: 1.15, rangeMult: 1.18, bRad: 9.5, pierce: 1, drillDmgMult: 2.10, armorMult: 0.82, spread: 0.00, evolvesTo: [] },
    rail_serpent:    { id: 'rail_serpent',    name: 'Rail-Serpent',    tier: 2, zoom: 0.65, drillType: 'rail',          drillWidth: 1.25, ignoreTerrainSlow: false, turretInterval: 3, headWeapon: 'rail',       segmentWeapon: 'rail_turret',    dmgMult: 2.05, reloadMult: 1.48, bSpeedMult: 2.05, rangeMult: 1.90, bRad: 6.8, pierce: 4, drillDmgMult: 1.25, armorMult: 0.95, spread: 0.00, evolvesTo: [] },
    gatling_serpent: { id: 'gatling_serpent', name: 'Gatling-Serpent', tier: 2, zoom: 0.82, drillType: 'triple_narrow', drillWidth: 1.42, ignoreTerrainSlow: false, turretInterval: 3, headWeapon: 'gatling',    segmentWeapon: 'gatling_turret', dmgMult: 0.78, reloadMult: 0.34, bSpeedMult: 1.24, rangeMult: 1.15, bRad: 5.5, pierce: 1, drillDmgMult: 1.32, armorMult: 0.88, spread: 0.16, evolvesTo: [] }
  };

  const VEIN_TYPES = {
    amber:    { r: 14, color: '#f59f2a', glow: '#ffd080', sides: 4, hp: 20,  xp: 28,  mass: 22 },
    crystal:  { r: 21, color: '#39dcf2', glow: '#9cf5ff', sides: 6, hp: 58,  xp: 78,  mass: 58 },
    amethyst: { r: 27, color: '#c45af5', glow: '#eba8ff', sides: 5, hp: 115, xp: 155, mass: 110 },
    gold:     { r: 34, color: '#ffd13b', glow: '#fff099', sides: 7, hp: 185, xp: 270, mass: 190 },
    royal:    { r: 46, color: '#ffba1a', glow: '#ffe980', sides: 8, hp: 420, xp: 620, mass: 420 }
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clampInt = (v, a, b) => (v < a ? a : v > b ? b : v) | 0;
  const lerp = (a, b, t) => a + (b - a) * t;
  const distSq = (x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const randRange = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  function lerpAngle(a, b, t) { return a + angleDiff(a, b) * t; }

  function hash2D(x, y) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function shadeHex(hex, pct) {
    if (!hex || hex.length < 7 || hex[0] !== '#') return hex;
    const num = parseInt(hex.slice(1, 7), 16);
    const delta = Math.round(2.55 * pct);
    const r = clampInt(((num >> 16) & 255) + delta, 0, 255);
    const g = clampInt(((num >> 8) & 255) + delta, 0, 255);
    const b = clampInt((num & 255) + delta, 0, 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function poly(c, x, y, r, n, a) {
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const g = a + (i / n) * Math.PI * 2;
      const px = x + Math.cos(g) * r;
      const py = y + Math.sin(g) * r;
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.closePath();
  }

  // Exact formulas from main.go
  function xpForNextLevel(l) {
    return Math.round(45 + l * 28 + Math.pow(l, 1.55) * 14);
  }

  function getMaxHp(c) {
    return Math.round(110 + (c.level - 1) * 14 + c.stats.hp * 42 + CLASSES[c.classId].tier * 45);
  }

  function getTargetSegs(c) {
    return clampInt(
      MIN_SEGMENTS + 1 + Math.floor(Math.max(0, c.mass - 100) / 85) + Math.floor(c.stats.hp * 0.9),
      MIN_SEGMENTS,
      MAX_SEGMENTS
    );
  }

  function getHeadR(c) {
    return 19.5 + CLASSES[c.classId].tier * 2.5 + Math.min(c.level * 0.22, 5.5) + Math.min((c.mass - 100) / 1800, 4);
  }

  function getSegR(c, i, t) {
    if (i === 0) return c.headR;
    if (i >= t - 3) return c.headR * (0.44 + (t - i) * 0.13);
    return c.headR * (0.86 + Math.sin(i * 0.55) * 0.03);
  }

  function getSegMaxHp(c, i, t) {
    if (i < 3) return c.maxHp;
    const denom = Math.max(1, t - 1 - 3);
    const ratio = clamp((i - 3) / denom, 0, 1);
    return Math.max(18, Math.round(c.maxHp * (0.55 - 0.35 * ratio)));
  }

  function initSegHp(c, sg, i, t) {
    const m = getSegMaxHp(c, i, t);
    sg.maxHp = m;
    sg.hp = m;
    sg.lastDmg = -10;
    sg.flash = 0;
  }

  function syncCoreAndSegMaxHp(c, healDelta) {
    const t = c.segments.length;
    for (let i = 0; i < t; i++) {
      const sg = c.segments[i];
      let om = sg.maxHp;
      if (om <= 0) om = getSegMaxHp(c, i, t);
      const nm = getSegMaxHp(c, i, t);
      sg.maxHp = nm;
      if (nm > om) {
        sg.hp = Math.min(nm, sg.hp + (nm - om) + healDelta);
      } else {
        sg.hp = Math.min(nm, sg.hp);
      }
    }
  }

  function requiredLevelForTier(tier) {
    if (tier === 1) return 15;
    if (tier === 2) return 30;
    return 1;
  }

  function getVision(c) {
    return 560.0 / CLASSES[c.classId].zoom;
  }

  let running = false;
  let rafId = 0;
  let canvas = null;
  let ctx = null;
  let lastTime = 0;
  let worldTime = 0;
  let nextId = 1;

  let grid = new Uint8Array(GRID_DIM * GRID_DIM);
  let chunks = new Map();
  let floorPattern = null;

  let bots = [];
  let veins = [];
  let orbs = [];
  let bullets = [];
  let botRespawns = [];
  let camera = { x: 0, y: 0, zoom: 0.85, targetId: 0, switchCooldown: 0, panBlend: 1.0 };

  function sampleType(wx, wy) {
    const r = Math.hypot(wx, wy) / WORLD_RADIUS;
    const n = (Math.sin(wx * 0.0024 + Math.cos(wy * 0.0021) * 1.4) + Math.cos(wy * 0.0025 - Math.sin(wx * 0.0019) * 1.2)) * 0.45
      + Math.sin(wx * 0.0052 + wy * 0.0041) * 0.22;
    if (r > 0.72 && n > -0.25) return 3;
    if (r > 0.40 && n > 0.16) return 2;
    if (n > 0.55) return 3;
    if (n > 0.08) return 2;
    return 1;
  }

  function getCell(wx, wy) {
    const gx = Math.floor((wx + WORLD_RADIUS) / CELL_SIZE);
    const gy = Math.floor((wy + WORLD_RADIUS) / CELL_SIZE);
    if (gx < 0 || gx >= GRID_DIM || gy < 0 || gy >= GRID_DIM) return 3;
    return grid[gy * GRID_DIM + gx];
  }

  function sampleHardness(wx, wy, rad) {
    const pts = [
      [wx, wy],
      [wx + rad * 0.55, wy],
      [wx - rad * 0.55, wy],
      [wx, wy + rad * 0.55],
      [wx, wy - rad * 0.55]
    ];
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const c = getCell(pts[i][0], pts[i][1]);
      if (c === 1) s += 1;
      else if (c === 2) s += 1.9;
      else if (c >= 3) s += 2.7;
    }
    return s / 5.0;
  }

  function findOpenOrSoftDirection(c) {
    const rays = 12;
    let bestAngle = c.angle + Math.PI * 0.6;
    let bestScore = -999;
    const probeDists = [c.headR * 1.8, c.headR * 3.0, c.headR * 4.4];
    for (let i = 0; i < rays; i++) {
      const a = c.angle + (i / rays) * Math.PI * 2;
      let score = 0;
      for (let dIdx = 0; dIdx < probeDists.length; dIdx++) {
        const pd = probeDists[dIdx];
        const px = c.x + Math.cos(a) * pd;
        const py = c.y + Math.sin(a) * pd;
        if (Math.hypot(px, py) > WORLD_RADIUS - 180) {
          score -= 10;
          continue;
        }
        const cell = getCell(px, py);
        if (cell === 0) score += 3.5;
        else if (cell === 1) score += 1.8;
        else if (cell === 2) score -= 1.2;
        else score -= 3.0;
      }
      // Slight preference for smaller turn angle
      score -= Math.abs(angleDiff(c.angle, a)) * 0.35;
      if (score > bestScore) {
        bestScore = score;
        bestAngle = a;
      }
    }
    return bestAngle;
  }

  function buildFloor() {
    const p = document.createElement('canvas');
    p.width = 128; p.height = 128;
    const c = p.getContext('2d');
    c.fillStyle = '#28201b';
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = 'rgba(255,232,195,0.042)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, 0); c.lineTo(128, 0);
    c.moveTo(0, 64); c.lineTo(128, 64);
    c.moveTo(0, 0); c.lineTo(0, 128);
    c.moveTo(64, 0); c.lineTo(64, 128);
    c.stroke();
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,230,190,0.045)' : 'rgba(0,0,0,0.22)';
      c.beginPath();
      c.arc(hash2D(i * 3, 7) * 124 + 2, hash2D(i * 5, 19) * 124 + 2, 1.2 + hash2D(i, 31) * 2, 0, Math.PI * 2);
      c.fill();
    }
    floorPattern = ctx.createPattern(p, 'repeat');
  }

  function genTerrain() {
    chunks.clear();
    const outer2 = (WORLD_RADIUS + 30) * (WORLD_RADIUS + 30);
    for (let gy = 0; gy < GRID_DIM; gy++) {
      const wy = (gy + 0.5) * CELL_SIZE - WORLD_RADIUS;
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE - WORLD_RADIUS;
        if (wx * wx + wy * wy > outer2) {
          grid[gy * GRID_DIM + gx] = 3;
        } else {
          grid[gy * GRID_DIM + gx] = sampleType(wx, wy);
        }
      }
    }
    carveGridOnly(0, 0, 260);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + randRange(-0.2, 0.2);
      const r = randRange(420, WORLD_RADIUS - 320);
      carveGridOnly(Math.cos(a) * r, Math.sin(a) * r, randRange(95, 155));
    }
  }

  function carveGridOnly(wx, wy, rad) {
    const minX = clampInt(Math.floor((wx - rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const maxX = clampInt(Math.floor((wx + rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const minY = clampInt(Math.floor((wy - rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const maxY = clampInt(Math.floor((wy + rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const r2 = rad * rad;
    let count = 0;
    let maxType = 0;
    for (let gy = minY; gy <= maxY; gy++) {
      const dy = (gy + 0.5) * CELL_SIZE - WORLD_RADIUS - wy;
      for (let gx = minX; gx <= maxX; gx++) {
        const dx = (gx + 0.5) * CELL_SIZE - WORLD_RADIUS - wx;
        if (dx * dx + dy * dy <= r2) {
          const idx = gy * GRID_DIM + gx;
          const cell = grid[idx];
          if (cell !== 0) {
            grid[idx] = 0;
            count++;
            if (cell > maxType) maxType = cell;
          }
        }
      }
    }
    return { count, maxType };
  }

  function getChunk(cx, cy) {
    const key = cx + ',' + cy;
    let ch = chunks.get(key);
    if (ch) return ch;
    const cv = document.createElement('canvas');
    cv.width = CHUNK_PX;
    cv.height = CHUNK_PX;
    const c = cv.getContext('2d');
    const sx = cx * CHUNK_WORLD - WORLD_RADIUS;
    const sy = cy * CHUNK_WORLD - WORLD_RADIUS;

    c.fillStyle = '#7c6a46';
    c.fillRect(0, 0, CHUNK_PX, CHUNK_PX);
    for (let i = 0; i < 28; i++) {
      c.fillStyle = i % 2 ? 'rgba(146,127,84,.24)' : 'rgba(92,77,48,.24)';
      c.beginPath();
      c.arc(hash2D(cx * 37 + i, cy * 17 + 3) * CHUNK_PX, hash2D(cx * 13 + 7, cy * 41 + i) * CHUNK_PX, 12 + hash2D(i * 11 + cx, cy * 29 + i) * 24, 0, Math.PI * 2);
      c.fill();
    }

    const cpc = Math.ceil(CHUNK_WORLD / CELL_SIZE);
    const cp = CELL_SIZE * CHUNK_SCALE;
    const bgx = Math.floor((sx + WORLD_RADIUS) / CELL_SIZE);
    const bgy = Math.floor((sy + WORLD_RADIUS) / CELL_SIZE);

    for (const layer of [2, 3]) {
      c.fillStyle = layer === 2 ? '#525b66' : '#3b414f';
      c.beginPath();
      for (let ly = -1; ly <= cpc; ly++) {
        for (let lx = -1; lx <= cpc; lx++) {
          if (sampleType(sx + (lx + 0.5) * CELL_SIZE, sy + (ly + 0.5) * CELL_SIZE) >= layer) {
            const px = (lx + 0.5) * cp;
            const py = (ly + 0.5) * cp;
            c.moveTo(px + 12, py);
            c.arc(px, py, 12, 0, Math.PI * 2);
          }
        }
      }
      c.fill();
    }

    for (let i = 0; i < 40; i++) {
      const fx = hash2D(cx * 53 + i, cy * 19 + i * 2) * CHUNK_PX;
      const fy = hash2D(cx * 23 + i * 3, cy * 61 + i) * CHUNK_PX;
      const r = 1.6 + hash2D(i * 7 + cx * 3, cy * 5 + i) * 3.0;
      const t = sampleType(sx + fx / CHUNK_SCALE, sy + fy / CHUNK_SCALE);
      c.fillStyle = t === 1 ? (i % 3 ? 'rgba(170,148,96,.28)' : 'rgba(66,54,34,.35)') : t === 2 ? 'rgba(42,48,56,.42)' : 'rgba(22,26,36,.42)';
      c.beginPath();
      c.arc(fx, fy, r, 0, Math.PI * 2);
      c.fill();
    }

    const cleared = [];
    for (let ly = -1; ly <= cpc; ly++) {
      const gy = bgy + ly;
      if (gy < 0 || gy >= GRID_DIM) continue;
      for (let lx = -1; lx <= cpc; lx++) {
        const gx = bgx + lx;
        if (gx < 0 || gx >= GRID_DIM) continue;
        if (grid[gy * GRID_DIM + gx] === 0) cleared.push([(lx + 0.5) * cp, (ly + 0.5) * cp]);
      }
    }
    if (cleared.length) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(16,11,8,0.5)';
      c.beginPath();
      for (const p of cleared) { c.moveTo(p[0] + cp * 0.98, p[1]); c.arc(p[0], p[1], cp * 0.98, 0, Math.PI * 2); }
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000';
      c.beginPath();
      for (const p of cleared) { c.moveTo(p[0] + cp * 0.8, p[1]); c.arc(p[0], p[1], cp * 0.8, 0, Math.PI * 2); }
      c.fill();
      c.globalCompositeOperation = 'source-over';
    }

    ch = { canvas: cv, ctx: c, cx, cy, startX: sx, startY: sy };
    chunks.set(key, ch);
    return ch;
  }

  function carve(wx, wy, rad) {
    const res = carveGridOnly(wx, wy, rad);
    const pad = rad + 22;
    const minCx = Math.max(0, Math.floor((wx - pad + WORLD_RADIUS) / CHUNK_WORLD));
    const maxCx = Math.min(Math.ceil(WORLD_SIZE / CHUNK_WORLD) - 1, Math.floor((wx + pad + WORLD_RADIUS) / CHUNK_WORLD));
    const minCy = Math.max(0, Math.floor((wy - pad + WORLD_RADIUS) / CHUNK_WORLD));
    const maxCy = Math.min(Math.ceil(WORLD_SIZE / CHUNK_WORLD) - 1, Math.floor((wy + pad + WORLD_RADIUS) / CHUNK_WORLD));
    const rp = rad * CHUNK_SCALE;
    const rim = rp + 7;
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const ch = chunks.get(cx + ',' + cy);
        if (!ch) continue;
        const lx = (wx - ch.startX) * CHUNK_SCALE;
        const ly = (wy - ch.startY) * CHUNK_SCALE;
        const cc = ch.ctx;
        cc.globalCompositeOperation = 'source-atop';
        const gr = cc.createRadialGradient(lx, ly, Math.max(1, rp - 2), lx, ly, rim);
        gr.addColorStop(0, 'rgba(15,10,7,.44)');
        gr.addColorStop(1, 'rgba(15,10,7,0)');
        cc.fillStyle = gr;
        cc.beginPath();
        cc.arc(lx, ly, rim, 0, Math.PI * 2);
        cc.fill();
        cc.globalCompositeOperation = 'destination-out';
        const gh = cc.createRadialGradient(lx, ly, Math.max(1, rp * 0.8), lx, ly, rp + 1.5);
        gh.addColorStop(0, 'rgba(0,0,0,1)');
        gh.addColorStop(0.88, 'rgba(0,0,0,.96)');
        gh.addColorStop(1, 'rgba(0,0,0,0)');
        cc.fillStyle = gh;
        cc.beginPath();
        cc.arc(lx, ly, rp + 1.5, 0, Math.PI * 2);
        cc.fill();
        cc.globalCompositeOperation = 'source-over';
      }
    }
    return res;
  }

  function spawnVein(forcedType) {
    const type = forcedType || (() => {
      const r = Math.random();
      if (r < 0.36) return 'amber';
      if (r < 0.64) return 'crystal';
      if (r < 0.82) return 'amethyst';
      if (r < 0.955) return 'gold';
      return 'royal';
    })();
    const def = VEIN_TYPES[type];
    let x = 0, y = 0;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = randRange(150, WORLD_RADIUS - 200);
      x = Math.cos(a) * d;
      y = Math.sin(a) * d;
      let ok = true;
      for (const v of veins) {
        if (Math.hypot(x - v.x, y - v.y) < def.r + v.r + 58) { ok = false; break; }
      }
      if (ok) break;
    }
    const maxHp = def.hp * 5.0;
    veins.push({
      id: nextId++,
      type,
      def,
      x, y,
      r: def.r,
      hp: maxHp,
      maxHp,
      angle: Math.random() * Math.PI * 2,
      spin: randRange(-0.12, 0.12),
      flash: 0,
      po: Math.random() * Math.PI * 2
    });
  }

  function upgradeStat(c, key) {
    if (!c || c.dead || c.skillPoints <= 0) return false;
    if (c.stats[key] >= MAX_STAT_LVL) return false;
    c.stats[key]++;
    c.skillPoints--;
    if (key === 'hp') {
      const om = c.maxHp;
      c.maxHp = getMaxHp(c);
      c.hp = Math.min(c.maxHp, c.hp + (c.maxHp - om) + 25);
      syncCoreAndSegMaxHp(c, 25);
    }
    return true;
  }

  function evolve(c, nid) {
    if (!c || c.dead) return;
    const nc = CLASSES[nid];
    if (!nc) return;
    if (!CLASSES[c.classId].evolvesTo.includes(nid)) return;
    if (c.level < requiredLevelForTier(nc.tier)) return;
    c.classId = nid;
    c.maxHp = getMaxHp(c);
    c.hp = c.maxHp;
    c.headR = getHeadR(c);
    syncCoreAndSegMaxHp(c, c.maxHp);
    for (let i = 0; i < c.segments.length; i++) {
      c.segments[i].hp = c.segments[i].maxHp;
    }
  }

  function grantXP(c, xpAmt, massAmt) {
    if (!c || c.dead) return;
    if (massAmt > 0) {
      c.mass += massAmt;
      if (c.mass > c.peakMass) c.peakMass = c.mass;
    }
    c.xp += xpAmt;
    let lv = false;
    while (c.xp >= c.xpNeeded && c.level < 45) {
      c.xp -= c.xpNeeded;
      c.level++;
      c.xpNeeded = xpForNextLevel(c.level);
      if (c.level <= 36) c.skillPoints++;
      lv = true;
    }
    if (lv) {
      const om = c.maxHp;
      c.maxHp = getMaxHp(c);
      c.hp = Math.min(c.maxHp, c.hp + (c.maxHp - om) + 18);
      c.headR = getHeadR(c);
      syncCoreAndSegMaxHp(c, 18);
    }
  }

  function applyBotProgression(c) {
    if (c.level >= 15 && c.classId === 'digger') {
      evolve(c, c.aiBranch);
    } else if (c.level >= 30 && CLASSES[c.classId].tier === 1 && CLASSES[c.classId].evolvesTo.length > 0) {
      evolve(c, CLASSES[c.classId].evolvesTo[0]);
    }
    if (c.skillPoints > 0) {
      let pref = ['reload', 'damage', 'bulletSpeed', 'speed', 'drill', 'hp'];
      if (c.aiBranch === 'twin_drill') {
        pref = ['drill', 'hp', 'speed', 'damage', 'reload', 'bulletSpeed'];
      } else if (c.aiBranch === 'sniper_worm') {
        pref = ['damage', 'reload', 'bulletSpeed', 'drill', 'speed', 'hp'];
      }
      for (const k of pref) {
        if (upgradeStat(c, k)) break;
      }
    }
  }

  function syncSegmentsCount(c) {
    const tSegs = getTargetSegs(c);
    while (c.segments.length < tSegs) {
      const tl = c.segments[c.segments.length - 1];
      const ni = c.segments.length;
      const nsg = {
        x: tl.x,
        y: tl.y,
        r: getSegR(c, ni, tSegs),
        angle: tl.angle,
        turretAngle: tl.angle,
        reload: randRange(0.2, 0.8),
        recoil: 0,
        alt: 0,
        hp: 0,
        maxHp: 0,
        lastDmg: -10,
        flash: 0,
        targetX: 0,
        targetY: 0,
        hasTarget: false,
        scanTimer: 0
      };
      initSegHp(c, nsg, ni, tSegs);
      c.segments.push(nsg);
    }
    if (c.segments.length > tSegs && c.segments.length > MIN_SEGMENTS) {
      c.segments.length = tSegs;
    }
  }

  function spawnBot(aiBranch, initialXp) {
    const branches = ['twin_drill', 'sniper_worm', 'machine_worm'];
    const branch = aiBranch || branches[randInt(0, branches.length - 1)];
    const color = ENEMY_COLOR;
    const outline = shadeHex(ENEMY_COLOR, -38);
    const highlight = shadeHex(ENEMY_COLOR, 28);

    let x = 0, y = 0;
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = randRange(220, WORLD_RADIUS - 360);
      x = Math.cos(a) * d;
      y = Math.sin(a) * d;
      let ok = true;
      for (const k of bots) {
        if (!k.dead && distSq(x, y, k.x, k.y) < 420 * 420) { ok = false; break; }
      }
      if (ok) break;
    }
    const ang = Math.random() * Math.PI * 2;
    const bot = {
      id: nextId++,
      name: '[bot] ' + BOT_NAMES[randInt(0, BOT_NAMES.length - 1)],
      classId: 'digger',
      aiBranch: branch,
      color,
      outline,
      highlight,
      x: clamp(x, -WORLD_RADIUS + 320, WORLD_RADIUS - 320),
      y: clamp(y, -WORLD_RADIUS + 320, WORLD_RADIUS - 320),
      angle: ang,
      targetAngle: ang,
      turretAngle: ang,
      headTargetX: 0,
      headTargetY: 0,
      headHasTarget: false,
      headScanTimer: 0,
      drillPhase: 0,
      drillSpin: 10,
      level: 1,
      xp: 0,
      xpNeeded: xpForNextLevel(1),
      mass: 100,
      peakMass: 100,
      skillPoints: 0,
      stats: { drill: 0, speed: 0, hp: 0, damage: 0, reload: 0, bulletSpeed: 0 },
      hp: 110,
      maxHp: 110,
      lastDmg: -10,
      lastActionTime: -10,
      invuln: 1.5,
      flash: 0,
      boosting: false,
      boostAccum: 0,
      headR: 19.5,
      reload: randRange(0.2, 0.7),
      recoil: 0,
      twinAlt: 0,
      gatlingAlt: 0,
      tripletStage: 0,
      tripletSubTimer: 0,
      aiTimer: 0,
      aiTx: x,
      aiTy: y,
      aiBoost: false,
      lastHard: 0,
      dead: false,
      minX: x, maxX: x, minY: y, maxY: y,
      segments: []
    };

    bot.maxHp = getMaxHp(bot);
    bot.hp = bot.maxHp;
    bot.headR = getHeadR(bot);
    const n = getTargetSegs(bot);
    for (let i = 0; i < n; i++) {
      const sg = {
        x: bot.x - Math.cos(ang) * i * bot.headR,
        y: bot.y - Math.sin(ang) * i * bot.headR,
        r: getSegR(bot, i, n),
        angle: ang,
        turretAngle: ang,
        reload: randRange(0.2, 0.8),
        recoil: 0,
        alt: 0,
        hp: 0,
        maxHp: 0,
        lastDmg: -10,
        flash: 0,
        targetX: 0,
        targetY: 0,
        hasTarget: false,
        scanTimer: 0
      };
      initSegHp(bot, sg, i, n);
      bot.segments.push(sg);
    }

    if (initialXp > 0) {
      grantXP(bot, initialXp, Math.round(initialXp * 0.14));
      for (let k = 0; k < 45; k++) {
        applyBotProgression(bot);
      }
      bot.headR = getHeadR(bot);
      bot.maxHp = getMaxHp(bot);
      bot.hp = bot.maxHp;
      syncSegmentsCount(bot);
      const tot = bot.segments.length;
      for (let i = 0; i < tot; i++) {
        const sg = bot.segments[i];
        sg.r = getSegR(bot, i, tot);
        if (i > 0) {
          const pr = bot.segments[i - 1];
          const sd = (pr.r + sg.r) * 0.57;
          sg.x = pr.x - Math.cos(ang) * sd;
          sg.y = pr.y - Math.sin(ang) * sd;
        }
        initSegHp(bot, sg, i, tot);
      }
    }

    carve(bot.x, bot.y, bot.headR * 2.4);
    bots.push(bot);
    return bot;
  }

  function spawnOrb(x, y, val, color, r, noOwner, noTimer) {
    if (orbs.length > 160) orbs.shift();
    const a = Math.random() * Math.PI * 2;
    const sp = randRange(12, 55);
    const rad = r && r > 0 ? r : clamp(4.2 + Math.sqrt(val) * 0.72, 4, 13);
    orbs.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      value: val,
      xp: Math.round(val * 0.92),
      color,
      r: rad,
      pulse: Math.random() * 6.28,
      life: 32,
      noOwner: noOwner || 0,
      noTimer: noTimer || 0
    });
  }

  function fireBullet(owner, x, y, ang, kind, ds) {
    if (bullets.length > 200) bullets.shift();
    const cls = CLASSES[owner.classId];
    const spread = cls.spread > 0 ? randRange(-cls.spread, cls.spread) : 0;
    const shotAng = ang + spread;
    let sp = 400 * (1 + owner.stats.bulletSpeed * 0.13) * cls.bSpeedMult;
    let dmg = (14 + owner.stats.damage * 6.5) * cls.dmgMult * ds;
    let rad = cls.bRad;
    if (ds < 0.85) rad *= 0.8;
    let life = 1.12 * cls.rangeMult;
    let pierce = cls.pierce;
    let col = owner.color;
    let isRail = false;

    switch (kind) {
      case 'sniper_turret':
        sp *= 1.15;
        life *= 1.1;
        rad = 5.2;
        break;
      case 'heavy_turret':
        dmg *= 1.12;
        rad = 7.8;
        break;
      case 'rail':
        sp *= 1.25;
        dmg *= 1.3;
        pierce = 5;
        col = RAIL_BULLET_COLOR;
        isRail = true;
        break;
      case 'rail_turret':
        sp *= 1.08;
        dmg *= 0.85;
        pierce = 2;
        col = RAIL_BULLET_COLOR;
        isRail = true;
        rad = 5.4;
        break;
      case 'heavy_twin':
        dmg *= 1.15;
        rad = 9.2;
        break;
      case 'machine':
      case 'gatling':
        sp *= randRange(0.96, 1.06);
        break;
      case 'machine_turret':
      case 'gatling_turret':
        rad = 4.4;
        dmg *= 0.9;
        break;
    }

    owner.lastActionTime = worldTime;
    bullets.push({
      ownerId: owner.id,
      x, y,
      vx: Math.cos(shotAng) * sp,
      vy: Math.sin(shotAng) * sp,
      r: rad,
      dmg,
      life,
      pierce,
      hitIds: pierce > 1 ? new Set() : null,
      color: col,
      outline: '#4a0b0b',
      isRail
    });
  }

  function findTarget(owner, ox, oy, range) {
    const r2 = range * range;
    let bestScore = Infinity;
    let bx = 0, by = 0, found = false;
    for (const o of bots) {
      if (o.dead || o.id === owner.id) continue;
      const dx = Math.max(o.minX - ox, Math.max(0, ox - o.maxX));
      const dy = Math.max(o.minY - oy, Math.max(0, oy - o.maxY));
      if (dx * dx + dy * dy > r2) continue;
      let tx = o.x, ty = o.y, bd = distSq(ox, oy, o.x, o.y);
      for (let i = 2; i < o.segments.length; i += 2) {
        const d = distSq(ox, oy, o.segments[i].x, o.segments[i].y);
        if (d < bd) { bd = d; tx = o.segments[i].x; ty = o.segments[i].y; }
      }
      if (bd <= r2) {
        const sc = Math.sqrt(bd) * 0.52;
        if (sc < bestScore) { bestScore = sc; bx = tx; by = ty; found = true; }
      }
    }
    for (const v of veins) {
      const d2 = distSq(ox, oy, v.x, v.y);
      if (d2 <= r2) {
        let mult = 1.0;
        if (v.type === 'royal') mult = 0.72;
        else if (v.type === 'gold') mult = 0.8;
        const sc = Math.sqrt(d2) * mult;
        if (sc < bestScore) { bestScore = sc; bx = v.x; by = v.y; found = true; }
      }
    }
    return { found, tx: bx, ty: by };
  }

  function killBot(v, killer) {
    if (v.dead) return;
    v.dead = true;
    const drop = Math.max(80, v.mass * 0.72);
    const n = clampInt(Math.floor(v.segments.length * 1.4), 10, 40);
    const vp = drop / n;
    for (let i = 0; i < n; i++) {
      const idx = clampInt(Math.floor((i / n) * v.segments.length), 0, v.segments.length - 1);
      const sg = v.segments[idx];
      const col = i % 3 === 0 ? '#ffe066' : v.highlight;
      spawnOrb(sg.x + randRange(-16, 16), sg.y + randRange(-16, 16), vp, col, clamp(6.5 + Math.sqrt(vp) * 0.7, 6.5, 13.5), 0, 0);
    }
    if (killer && killer.id !== v.id && !killer.dead) {
      grantXP(killer, 60 + v.level * 28, 40);
      killer.lastActionTime = worldTime;
    }
    botRespawns.push(randRange(2.2, 4.0));
  }

  function severTail(v, segIdx, att) {
    if (v.dead || segIdx < 3 || segIdx >= v.segments.length) return;
    const totalBefore = v.segments.length;
    const severed = v.segments.splice(segIdx);
    const massPerSeg = Math.max(18, (v.mass - 100) / Math.max(1, totalBefore - MIN_SEGMENTS));
    v.mass = Math.max(100, v.mass - severed.length * massPerSeg * 0.92);
    for (let k = 0; k < severed.length; k++) {
      const sg = severed[k];
      const orbVal = clamp(massPerSeg * 0.65, 12, 48);
      const col = k % 2 === 0 ? '#ffe066' : v.highlight;
      spawnOrb(sg.x + randRange(-12, 12), sg.y + randRange(-12, 12), orbVal, col, clamp(6 + Math.sqrt(orbVal) * 0.65, 6, 13), 0, 0);
    }
    if (att && !att.dead && att.id !== v.id) {
      grantXP(att, 15 + severed.length * 14, 0);
      att.lastActionTime = worldTime;
    }
    syncCoreAndSegMaxHp(v, 0);
  }

  function applyDmg(v, amt, att, segIdx) {
    if (v.dead || v.invuln > 0) return;
    const dmg = amt * CLASSES[v.classId].armorMult;
    const idx = clampInt(segIdx, 0, v.segments.length - 1);
    const sg = v.segments[idx];
    v.lastActionTime = worldTime;
    if (att && !att.dead) att.lastActionTime = worldTime;
    if (idx < 3) {
      v.hp -= dmg;
      v.lastDmg = worldTime;
      sg.hp = Math.max(0, sg.hp - dmg);
      sg.lastDmg = worldTime;
      sg.flash = 0.14;
      if (v.hp <= 0 || sg.hp <= 0) {
        killBot(v, att);
      }
    } else {
      sg.hp -= dmg;
      sg.lastDmg = worldTime;
      sg.flash = 0.14;
      if (sg.hp <= 0) {
        severTail(v, idx, att);
      }
    }
  }

  function damageVein(idx, dmg, att) {
    const v = veins[idx];
    v.hp -= dmg;
    v.flash = 1;
    if (att && !att.dead) att.lastActionTime = worldTime;
    if (v.hp > 0) return;
    veins.splice(idx, 1);
    carve(v.x, v.y, v.r * 1.45);
    const xpMult = 10;
    const totalXp = v.def.xp * xpMult;
    const totalMass = v.def.mass * xpMult;
    if (att && !att.dead) {
      grantXP(att, totalXp * 0.65, totalMass * 0.35);
    }
    let count = 3;
    if (v.type === 'royal') count = 9;
    else if (v.type === 'gold') count = 6;
    else if (v.type === 'amethyst') count = 4;
    const ov = (totalMass * 0.68) / count;
    for (let i = 0; i < count; i++) {
      spawnOrb(v.x + randRange(-14, 14), v.y + randRange(-14, 14), ov, v.def.color, clamp(5.5 + ov * 0.14, 5.5, 11), 0, 0);
    }
    spawnVein();
  }

  function updateBotAI(c, dt) {
    applyBotProgression(c);
    const cls = CLASSES[c.classId];

    // Arena boundary steering
    const dc = Math.hypot(c.x, c.y);
    if (dc > WORLD_RADIUS - 300) {
      c.targetAngle = Math.atan2(-c.y, -c.x);
      c.aiBoost = c.mass > 160 && dc > WORLD_RADIUS - 180;
      return;
    }

    // Bullet dodging: perpendicular evasion + boost if enemy bullet within 220px heads straight for head
    let dodgeActive = false;
    let closestThreatDist = 220;
    let dodgeAngle = c.targetAngle;
    for (let i = 0; i < bullets.length; i++) {
      const bl = bullets[i];
      if (bl.ownerId === c.id) continue;
      const dx = c.x - bl.x;
      const dy = c.y - bl.y;
      const d = Math.hypot(dx, dy);
      if (d > closestThreatDist || d < 0.001) continue;
      const bSpeed = Math.hypot(bl.vx, bl.vy);
      if (bSpeed < 10) continue;
      const bDirX = bl.vx / bSpeed;
      const bDirY = bl.vy / bSpeed;
      const dot = dx * bDirX + dy * bDirY;
      if (dot <= 0) continue; // moving away
      // Perpendicular distance from bullet ray to bot head
      const perpDist = Math.abs(dx * -bDirY + dy * bDirX);
      if (perpDist < c.headR + bl.r + 22) {
        closestThreatDist = d;
        const sideSign = (dx * -bDirY + dy * bDirX) >= 0 ? 1 : -1;
        dodgeAngle = Math.atan2(bDirX * sideSign, -bDirY * sideSign);
        dodgeActive = true;
      }
    }
    if (dodgeActive) {
      c.targetAngle = dodgeAngle;
      c.aiBoost = c.mass > 125;
      return;
    }

    // Hard rock avoidance for non-Mega-Borer classes
    if (c.lastHard > 1.8 && !cls.ignoreTerrainSlow) {
      const escapeAngle = findOpenOrSoftDirection(c);
      c.targetAngle = escapeAngle;
      c.aiBoost = false;
      c.aiTimer = Math.min(c.aiTimer, 0.2);
      return;
    }

    c.aiTimer -= dt;
    if (c.aiTimer <= 0) {
      c.aiTimer = randRange(0.24, 0.50);
      c.aiBoost = false;

      let threat = null, prey = null;
      let td = Infinity, pd = Infinity;
      for (const o of bots) {
        if (o.dead || o.id === c.id) continue;
        const d = dist(c.x, c.y, o.x, o.y);
        if (d < 850) {
          if (o.mass > c.mass * 1.15) {
            if (d < td) { td = d; threat = o; }
          } else if (o.hp / o.maxHp < 0.48 || c.mass > o.mass * 1.15 || d < 520) {
            if (d < pd) { pd = d; prey = o; }
          }
        }
      }

      if (c.hp / c.maxHp < 0.36 && threat) {
        const a = Math.atan2(c.y - threat.y, c.x - threat.x);
        c.aiTx = c.x + Math.cos(a) * 520;
        c.aiTy = c.y + Math.sin(a) * 520;
        c.aiBoost = c.mass > 140;
      } else if (prey) {
        // Lead target: aim ahead of enemy head or at middle of body
        const useBody = prey.segments.length >= 6 && Math.random() < 0.45;
        if (useBody) {
          const midSeg = prey.segments[Math.floor(prey.segments.length * 0.45)];
          c.aiTx = midSeg.x;
          c.aiTy = midSeg.y;
        } else {
          const leadDist = clamp(pd * 0.28, 45, 130);
          c.aiTx = prey.x + Math.cos(prey.angle) * leadDist;
          c.aiTy = prey.y + Math.sin(prey.angle) * leadDist;
        }
        c.aiBoost = pd < 340 && c.mass > 145;
      } else {
        let bs = -1, bx = c.x, by = c.y, ok = false;
        for (const o of orbs) {
          const d = dist(c.x, c.y, o.x, o.y);
          if (d < 420) {
            const sc = (o.value * 4.2) / (d + 40);
            if (sc > bs) { bs = sc; bx = o.x; by = o.y; ok = true; }
          }
        }
        for (const v of veins) {
          const d = dist(c.x, c.y, v.x, v.y);
          if (d < 1300) {
            const sc = (v.def.xp * 1.45) / (d + 130);
            if (sc > bs) { bs = sc; bx = v.x; by = v.y; ok = true; }
          }
        }
        if (ok) {
          c.aiTx = bx; c.aiTy = by;
          c.aiBoost = c.mass > 220 && dist(c.x, c.y, bx, by) > 190 && Math.random() < 0.3;
        } else {
          const wa = c.angle + randRange(-0.9, 0.9);
          c.aiTx = clamp(c.x + Math.cos(wa) * 480, -WORLD_RADIUS + 360, WORLD_RADIUS - 360);
          c.aiTy = clamp(c.y + Math.sin(wa) * 480, -WORLD_RADIUS + 360, WORLD_RADIUS - 360);
        }
      }
    }
    c.targetAngle = Math.atan2(c.aiTy - c.y, c.aiTx - c.x);
  }

  function step(dt) {
    worldTime += dt;

    for (let i = botRespawns.length - 1; i >= 0; i--) {
      botRespawns[i] -= dt;
      if (botRespawns[i] <= 0) {
        botRespawns.splice(i, 1);
        spawnBot(null, randInt(800, 18000));
      }
    }

    const alive = [];
    for (let i = 0; i < bots.length; i++) {
      const c = bots[i];
      if (c.dead) continue;
      alive.push(c);

      const cls = CLASSES[c.classId];
      if (c.invuln > 0) c.invuln -= dt;
      if (c.flash > 0) c.flash -= dt;
      if (c.recoil > 0) c.recoil = Math.max(0, c.recoil - dt * 28);
      if (worldTime - c.lastDmg > 3 && c.hp < c.maxHp) {
        c.hp = Math.min(c.maxHp, c.hp + (5.5 + c.stats.hp * 2.4 + c.level * 0.35) * dt);
      }

      updateBotAI(c, dt);
      c.boosting = c.aiBoost && c.mass > 125;

      const turnRate = c.boosting ? 5.6 : 4.8;
      c.angle = lerpAngle(c.angle, c.targetAngle, Math.min(1, dt * turnRate));
      c.headR = getHeadR(c);

      const dReach = c.headR * 1.15;
      const dxT = c.x + Math.cos(c.angle) * dReach;
      const dyT = c.y + Math.sin(c.angle) * dReach;
      const tR = c.headR * cls.drillWidth;
      const hard = sampleHardness(dxT, dyT, tR);
      c.lastHard = hard;
      let slow = 1.0;
      if (hard > 0 && !cls.ignoreTerrainSlow) {
        const boostBonus = c.boosting ? 0.25 : 0;
        slow = clamp(1 / (1 + hard * 0.72 / (1 + c.stats.drill * 0.14 + boostBonus)), 0.34, 1);
      }
      let sp = (205 + c.stats.speed * 17) * slow;
      if (c.boosting) sp *= 1.56;
      c.x += Math.cos(c.angle) * sp * dt;
      c.y += Math.sin(c.angle) * sp * dt;

      const maxD = WORLD_RADIUS - c.headR - 6;
      const curD = Math.hypot(c.x, c.y);
      if (curD > maxD) { c.x = (c.x / curD) * maxD; c.y = (c.y / curD) * maxD; }

      if (c.boosting) {
        const dr = Math.max(11, 18 - c.stats.speed * 0.7) * dt;
        c.mass = Math.max(100, c.mass - dr);
        c.boostAccum += dr;
        if (c.boostAccum >= 11) {
          c.boostAccum -= 11;
          const tl = c.segments[c.segments.length - 1];
          spawnOrb(tl.x + randRange(-5, 5), tl.y + randRange(-5, 5), 7.5, c.highlight, 5.2, c.id, 0.9);
        }
      }

      const spinTarget = c.boosting ? 28 : (hard > 0 ? 22 : 10);
      c.drillSpin = lerp(c.drillSpin, spinTarget, Math.min(1, dt * 8));
      c.drillPhase += c.drillSpin * dt;

      const res = carve(dxT, dyT, tR);
      const rb = carve(c.x, c.y, c.headR * 1.04);
      let dug = res.count + rb.count;
      if (cls.drillType === 'twin' || cls.drillType === 'triple' || cls.drillType === 'triple_narrow') {
        let soMult = 0.65, rsMult = 0.72;
        if (cls.drillType === 'triple') { soMult = 0.95; rsMult = 0.85; }
        else if (cls.drillType === 'triple_narrow') { soMult = 0.62; rsMult = 0.55; }
        const so = c.headR * soMult;
        const px = -Math.sin(c.angle) * so, py = Math.cos(c.angle) * so;
        const rs = c.headR * rsMult;
        dug += carve(dxT + px, dyT + py, rs).count + carve(dxT - px, dyT - py, rs).count;
      }
      if (dug > 0) {
        let xpMult = 2.1, massMult = 0.85;
        if (res.maxType === 3) { xpMult = 6.5; massMult = 2.4; }
        else if (res.maxType === 2) { xpMult = 4.2; massMult = 1.5; }
        grantXP(c, dug * xpMult, dug * massMult);
      }

      syncSegmentsCount(c);

      c.segments[0].x = c.x;
      c.segments[0].y = c.y;
      c.segments[0].r = c.headR;
      c.segments[0].angle = c.angle;
      if (c.segments[0].flash > 0) c.segments[0].flash = Math.max(0, c.segments[0].flash - dt);

      let mnX = c.x - c.headR, mxX = c.x + c.headR;
      let mnY = c.y - c.headR, mxY = c.y + c.headR;
      const tot = c.segments.length;
      const maxBend = 0.42;
      for (let idx = 1; idx < tot; idx++) {
        const pr = c.segments[idx - 1];
        const sg = c.segments[idx];
        sg.r = getSegR(c, idx, tot);
        const sd = (pr.r + sg.r) * 0.57;
        const d = Math.hypot(sg.x - pr.x, sg.y - pr.y);
        let dir = d > 0.001 ? Math.atan2(pr.y - sg.y, pr.x - sg.x) : pr.angle;
        const diff = angleDiff(pr.angle, dir);
        if (diff > maxBend) dir = pr.angle + maxBend;
        else if (diff < -maxBend) dir = pr.angle - maxBend;
        sg.angle = dir;
        sg.x = pr.x - Math.cos(dir) * sd;
        sg.y = pr.y - Math.sin(dir) * sd;
        if (sg.recoil > 0) sg.recoil = Math.max(0, sg.recoil - dt * 24);
        if (sg.flash > 0) sg.flash = Math.max(0, sg.flash - dt);
        if (worldTime - sg.lastDmg > 3 && sg.hp < sg.maxHp) {
          sg.hp = Math.min(sg.maxHp, sg.hp + (4.5 + c.stats.hp * 1.8 + c.level * 0.25) * dt);
        }
        if (sg.x - sg.r < mnX) mnX = sg.x - sg.r;
        if (sg.x + sg.r > mxX) mxX = sg.x + sg.r;
        if (sg.y - sg.r < mnY) mnY = sg.y - sg.r;
        if (sg.y + sg.r > mxY) mxY = sg.y + sg.r;
      }
      c.minX = mnX; c.maxX = mxX; c.minY = mnY; c.maxY = mxY;

      // Head turret
      const vis = getVision(c) * 0.85;
      const rlB = Math.max(0.18, 0.58 * Math.pow(0.87, c.stats.reload)) * cls.reloadMult;
      c.reload -= dt;
      c.headScanTimer -= dt;
      if (c.headScanTimer <= 0) {
        const resT = findTarget(c, c.x, c.y, vis);
        c.headTargetX = resT.tx; c.headTargetY = resT.ty; c.headHasTarget = resT.found;
        c.headScanTimer = randRange(0.25, 0.5);
      }
      const headAim = c.headHasTarget ? Math.atan2(c.headTargetY - c.y, c.headTargetX - c.x) : c.angle;
      c.turretAngle = lerpAngle(c.turretAngle, headAim, Math.min(1, dt * 12));

      if (cls.headWeapon === 'heavy_twin' && c.tripletStage === 1) {
        c.tripletSubTimer -= dt;
        if (c.tripletSubTimer <= 0) {
          const ba = c.turretAngle;
          const md = c.headR + 12;
          const side = c.headR * 0.42;
          const px = -Math.sin(ba) * side, py = Math.cos(ba) * side;
          fireBullet(c, c.x + Math.cos(ba) * (md - 2) + px, c.y + Math.sin(ba) * (md - 2) + py, ba, cls.headWeapon, 0.92);
          fireBullet(c, c.x + Math.cos(ba) * (md - 2) - px, c.y + Math.sin(ba) * (md - 2) - py, ba, cls.headWeapon, 0.92);
          c.recoil = 7.5;
          c.tripletStage = 0;
        }
      }

      if (c.headHasTarget && c.reload <= 0) {
        c.reload = rlB;
        c.recoil = (cls.headWeapon === 'rail' || cls.headWeapon === 'heavy_twin') ? 8 : (cls.headWeapon === 'gatling' || cls.headWeapon === 'machine' ? 3.5 : 5);
        const ba = c.turretAngle;
        const md = (cls.headWeapon === 'sniper' || cls.headWeapon === 'rail') ? c.headR + 22 : c.headR + 12;
        if (cls.headWeapon === 'heavy_twin') {
          fireBullet(c, c.x + Math.cos(ba) * (md + 4), c.y + Math.sin(ba) * (md + 4), ba, cls.headWeapon, 1.0);
          const subTicks = clamp(rlB * 0.42, 0.25, 0.55);
          c.tripletStage = 1;
          c.tripletSubTimer = subTicks;
          c.reload = Math.max(rlB * 1.15, subTicks * 2.0);
        } else if (cls.headWeapon === 'twin') {
          c.twinAlt ^= 1;
          const side = c.twinAlt === 0 ? -7 : 7;
          const px = -Math.sin(ba) * side, py = Math.cos(ba) * side;
          fireBullet(c, c.x + Math.cos(ba) * md + px, c.y + Math.sin(ba) * md + py, ba, cls.headWeapon, 1.0);
          c.reload = rlB * 0.65;
        } else if (cls.headWeapon === 'gatling') {
          c.gatlingAlt = (c.gatlingAlt + 1) % 3;
          const off = (c.gatlingAlt - 1) * c.headR * 0.28;
          const px = -Math.sin(ba) * off, py = Math.cos(ba) * off;
          fireBullet(c, c.x + Math.cos(ba) * (md + 2) + px, c.y + Math.sin(ba) * (md + 2) + py, ba, cls.headWeapon, 1.0);
        } else {
          fireBullet(c, c.x + Math.cos(ba) * md, c.y + Math.sin(ba) * md, ba, cls.headWeapon, 1.0);
        }
      }

      // Segment turrets
      for (let idx = cls.turretInterval; idx < tot; idx += cls.turretInterval) {
        const sg = c.segments[idx];
        sg.reload -= dt;
        const sMult = cls.segmentWeapon === 'gatling_turret' ? 2.2 : (cls.segmentWeapon === 'machine_turret' ? 1.85 : 1.48);
        const rec = (cls.segmentWeapon === 'gatling_turret' || cls.segmentWeapon === 'machine_turret') ? 2.5 : 4.0;
        const sr = (cls.segmentWeapon === 'sniper_turret' || cls.segmentWeapon === 'rail_turret') ? vis * 0.85 : 360 * cls.rangeMult;
        sg.scanTimer -= dt;
        if (sg.scanTimer <= 0) {
          const st = findTarget(c, sg.x, sg.y, sr);
          sg.targetX = st.tx; sg.targetY = st.ty; sg.hasTarget = st.found;
          sg.scanTimer = randRange(0.25, 0.5);
        }
        if (sg.hasTarget) {
          sg.turretAngle = lerpAngle(sg.turretAngle, Math.atan2(sg.targetY - sg.y, sg.targetX - sg.x), Math.min(1, dt * 12));
          if (sg.reload <= 0) {
            sg.reload = rlB * sMult;
            sg.recoil = rec;
            fireBullet(c, sg.x + Math.cos(sg.turretAngle) * (sg.r * 0.9 + 6), sg.y + Math.sin(sg.turretAngle) * (sg.r * 0.9 + 6), sg.turretAngle, cls.segmentWeapon, 0.62);
          }
        } else {
          sg.turretAngle = lerpAngle(sg.turretAngle, sg.angle, dt * 4);
        }
      }

      // Drill veins
      const boostDps = c.boosting ? 35 : 0;
      const dDps = (68 + c.stats.drill * 26 + boostDps) * cls.drillDmgMult;
      for (let vi = veins.length - 1; vi >= 0; vi--) {
        const v = veins[vi];
        const mr = tR + v.r * 0.9;
        if (distSq(dxT, dyT, v.x, v.y) < mr * mr) {
          damageVein(vi, dDps * dt, c);
          const dd = dist(c.x, c.y, v.x, v.y) || 1;
          const ov = c.headR + v.r * 0.78 - dd;
          if (ov > 0) {
            c.x += ((c.x - v.x) / dd) * ov * 0.45;
            c.y += ((c.y - v.y) / dd) * ov * 0.45;
          }
        }
      }
    }
    bots = alive;

    // Creature collisions & drill combat (ported from main.go)
    for (let i = 0; i < bots.length; i++) {
      const a = bots[i];
      if (a.dead) continue;
      const ax = a.x + Math.cos(a.angle) * a.headR * 1.15;
      const ay = a.y + Math.sin(a.angle) * a.headR * 1.15;
      const aBoost = a.boosting ? 1.25 : 1.0;
      const aPow = (1 + a.stats.hp * 0.25 + a.stats.drill * 0.35) * CLASSES[a.classId].drillDmgMult * aBoost;

      for (let j = 0; j < bots.length; j++) {
        if (i === j) continue;
        const b = bots[j];
        if (b.dead || a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY) continue;
        const bPow = 1 + b.stats.hp * 0.32 + b.stats.drill * 0.22;

        // Drill vs enemy segments
        for (let idx = 0; idx < b.segments.length; idx++) {
          const sg = b.segments[idx];
          const hr = a.headR * 0.92 + sg.r * 0.85;
          if (distSq(ax, ay, sg.x, sg.y) < hr * hr) {
            const bMult = idx === 0 ? 1.15 : 1.3;
            const aMult = idx === 0 ? 1.15 : 0.82;
            applyDmg(b, 48 * aPow * dt * bMult, a, idx);
            applyDmg(a, (36 * bPow / Math.max(0.75, aPow * 0.65)) * dt * aMult, b, 0);
            if (aPow > bPow * 1.12 && b.mass > 110 && idx > 1 && Math.random() < dt * 7) {
              b.mass = Math.max(100, b.mass - 16);
              spawnOrb(sg.x + randRange(-12, 12), sg.y + randRange(-12, 12), 11, b.highlight, 6.2, 0, 0);
            }
            const d = dist(a.x, a.y, sg.x, sg.y) || 1;
            const nx = (a.x - sg.x) / d;
            const ny = (a.y - sg.y) / d;
            const ov = (a.headR + sg.r) - d;
            if (ov > 0) {
              if (idx === 0) {
                a.x += nx * ov * 0.5;
                a.y += ny * ov * 0.5;
                b.x -= nx * ov * 0.5;
                b.y -= ny * ov * 0.5;
                b.segments[0].x = b.x;
                b.segments[0].y = b.y;
              } else {
                a.x += nx * ov * 0.85;
                a.y += ny * ov * 0.85;
                sg.x -= nx * ov * 0.15;
                sg.y -= ny * ov * 0.15;
              }
              a.segments[0].x = a.x;
              a.segments[0].y = a.y;
            }
            a.x += nx * 105 * dt;
            a.y += ny * 105 * dt;
            if (idx === 0) {
              b.x -= nx * 105 * dt;
              b.y -= ny * 105 * dt;
              b.segments[0].x = b.x;
              b.segments[0].y = b.y;
            }
            a.segments[0].x = a.x;
            a.segments[0].y = a.y;
            break;
          }
        }

        // Segment-to-segment circle pushback
        if (!a.dead && !b.dead) {
          for (let sa = 0; sa < a.segments.length; sa++) {
            const sga = a.segments[sa];
            for (let sb = 0; sb < b.segments.length; sb++) {
              const sgb = b.segments[sb];
              const minD = sga.r + sgb.r;
              const dx = sga.x - sgb.x;
              const dy = sga.y - sgb.y;
              const d2 = dx * dx + dy * dy;
              if (d2 < minD * minD) {
                let d = Math.sqrt(d2);
                if (d < 0.001) d = 0.001;
                const ov = minD - d;
                const nx = dx / d;
                const ny = dy / d;
                let wa = 0.5, wb = 0.5;
                if (sa === 0 && sb !== 0) { wa = 0.85; wb = 0.15; }
                else if (sa !== 0 && sb === 0) { wa = 0.15; wb = 0.85; }
                if (sa === 0) {
                  a.x += nx * ov * wa;
                  a.y += ny * ov * wa;
                  sga.x = a.x;
                  sga.y = a.y;
                } else {
                  sga.x += nx * ov * wa;
                  sga.y += ny * ov * wa;
                }
                if (sb === 0) {
                  b.x -= nx * ov * wb;
                  b.y -= ny * ov * wb;
                  sgb.x = b.x;
                  sgb.y = b.y;
                } else {
                  sgb.x -= nx * ov * wb;
                  sgb.y -= ny * ov * wb;
                }
              }
            }
          }
        }
      }
    }

    // Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const bl = bullets[i];
      bl.x += bl.vx * dt;
      bl.y += bl.vy * dt;
      bl.life -= dt;
      if (bl.life <= 0 || Math.hypot(bl.x, bl.y) > WORLD_RADIUS) {
        bullets.splice(i, 1);
        continue;
      }
      const owner = bots.find(b => b.id === bl.ownerId) || null;
      let rem = false;
      for (let vi = veins.length - 1; vi >= 0; vi--) {
        const v = veins[vi];
        if (bl.hitIds && bl.hitIds.has(v.id)) continue;
        const rr = bl.r + v.r;
        if (distSq(bl.x, bl.y, v.x, v.y) <= rr * rr) {
          damageVein(vi, bl.dmg, owner);
          if (bl.hitIds) bl.hitIds.add(v.id);
          bl.pierce--;
          if (bl.pierce <= 0) {
            bullets.splice(i, 1);
            rem = true;
            break;
          }
        }
      }
      if (rem) continue;
      for (const c of bots) {
        if (c.dead || c.id === bl.ownerId || (bl.hitIds && bl.hitIds.has(c.id))) continue;
        if (bl.x + bl.r < c.minX || bl.x - bl.r > c.maxX || bl.y + bl.r < c.minY || bl.y - bl.r > c.maxY) continue;
        for (let idx = 0; idx < c.segments.length; idx++) {
          const sg = c.segments[idx];
          const rr = bl.r + sg.r;
          if (distSq(bl.x, bl.y, sg.x, sg.y) <= rr * rr) {
            const mult = idx === 0 ? 1.15 : 0.88;
            applyDmg(c, bl.dmg * mult, owner, idx);
            if (bl.hitIds) bl.hitIds.add(c.id);
            bl.pierce--;
            if (bl.pierce <= 0) {
              bullets.splice(i, 1);
              rem = true;
            }
            break;
          }
        }
        if (rem) break;
      }
    }

    // Veins spin & flash
    for (const v of veins) {
      v.angle += v.spin * dt;
      if (v.flash > 0) v.flash = Math.max(0, v.flash - dt * 5);
    }

    // Orbs
    const decay = Math.pow(0.08, dt);
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.life -= dt;
      if (o.life <= 0) { orbs.splice(i, 1); continue; }
      if (o.noTimer > 0) o.noTimer -= dt;
      o.vx *= decay; o.vy *= decay;
      o.x += o.vx * dt; o.y += o.vy * dt;
      for (const c of bots) {
        if (c.dead || (o.noTimer > 0 && o.noOwner === c.id)) continue;
        const mr = c.headR + 70;
        const d2 = distSq(o.x, o.y, c.x, c.y);
        if (d2 < mr * mr) {
          const d = Math.sqrt(d2) || 1;
          const p = (1 - d / mr) * 600 + 180;
          o.x += ((c.x - o.x) / d) * p * dt;
          o.y += ((c.y - o.y) / d) * p * dt;
          if (d < c.headR + o.r * 0.65) {
            grantXP(c, o.xp, o.value);
            orbs.splice(i, 1);
            break;
          }
        }
      }
    }

    // Spectacular camera: follow largest & most active bot, smoothly pan when switching
    camera.switchCooldown = Math.max(0, camera.switchCooldown - dt);
    let target = bots.find(b => b.id === camera.targetId && !b.dead);

    function scoreBotForCamera(b) {
      const activeCombat = (worldTime - b.lastActionTime < 2.2) ? 650 : 0;
      const tierBonus = CLASSES[b.classId].tier * 350;
      return b.mass + tierBonus + activeCombat;
    }

    let bestLeader = null;
    let bestScore = -1;
    for (const b of bots) {
      if (b.dead) continue;
      const sc = scoreBotForCamera(b);
      if (sc > bestScore) { bestScore = sc; bestLeader = b; }
    }

    if (!target && bestLeader) {
      target = bestLeader;
      camera.targetId = target.id;
      camera.panBlend = 0.0; // smooth fly-over from previous position
      camera.switchCooldown = 4.0;
    } else if (target && bestLeader && bestLeader.id !== target.id && camera.switchCooldown <= 0) {
      if (scoreBotForCamera(bestLeader) > scoreBotForCamera(target) * 1.25) {
        target = bestLeader;
        camera.targetId = target.id;
        camera.panBlend = 0.0;
        camera.switchCooldown = 4.5;
      }
    }

    if (target) {
      camera.panBlend = Math.min(1, camera.panBlend + dt * 0.55);
      const followRate = lerp(1.6, 5.0, camera.panBlend);
      camera.x = lerp(camera.x, target.x, Math.min(1, dt * followRate));
      camera.y = lerp(camera.y, target.y, Math.min(1, dt * followRate));
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const vw = canvas.width / dpr;
      const vh = canvas.height / dpr;
      const bs = clamp(Math.sqrt((vw * vh) / (1280 * 720)), 0.72, 1.25);
      camera.zoom = lerp(camera.zoom, bs * CLASSES[target.classId].zoom * 0.88, Math.min(1, dt * 2.2));
    }
  }

  function drawCone(c, x, y, len, hw, ph) {
    c.save(); c.translate(x, y);
    c.fillStyle = '#6f7985'; c.strokeStyle = '#252b32'; c.lineWidth = 2.5;
    c.fillRect(-5, -hw * 1.04, 8, hw * 2.08);
    c.strokeRect(-5, -hw * 1.04, 8, hw * 2.08);
    c.beginPath(); c.moveTo(0, -hw); c.lineTo(len, 0); c.lineTo(0, hw); c.closePath();
    c.fillStyle = '#a8b3bf'; c.fill();
    c.save(); c.clip();
    const sg = len / 4, off = ((ph * 0.42) % 1) * sg;
    c.strokeStyle = '#58636e'; c.lineWidth = Math.max(3, len * 0.14);
    for (let i = -1; i <= 4; i++) {
      c.beginPath(); c.moveTo(i * sg + off - 6, -hw - 4); c.lineTo(i * sg + off + 8, hw + 4); c.stroke();
    }
    c.restore();
    c.beginPath(); c.moveTo(0, -hw); c.lineTo(len, 0); c.lineTo(0, hw); c.closePath();
    c.strokeStyle = '#262d34'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke();
    c.restore();
  }

  function drawDrills(c, id, r, ph) {
    const dt = CLASSES[id].drillType;
    if (dt === 'twin') { drawCone(c, r * 0.48, -r * 0.62, r * 1.18, r * 0.46, ph); drawCone(c, r * 0.48, r * 0.62, r * 1.18, r * 0.46, -ph); }
    else if (dt === 'triple') { drawCone(c, r * 0.35, -r * 0.9, r * 1.25, r * 0.45, ph); drawCone(c, r * 0.35, r * 0.9, r * 1.25, r * 0.45, -ph); drawCone(c, r * 0.62, 0, r * 1.55, r * 0.62, ph); }
    else if (dt === 'triple_narrow') { drawCone(c, r * 0.45, -r * 0.56, r * 1.15, r * 0.34, ph); drawCone(c, r * 0.45, r * 0.56, r * 1.15, r * 0.34, -ph); drawCone(c, r * 0.58, 0, r * 1.38, r * 0.40, ph); }
    else if (dt === 'rail') { drawCone(c, r * 0.55, 0, r * 1.62, r * 0.36, ph); }
    else if (dt === 'pointed') drawCone(c, r * 0.52, 0, r * 1.48, r * 0.44, ph);
    else if (dt === 'broad') drawCone(c, r * 0.46, 0, r * 1.1, r * 0.64, ph);
    else drawCone(c, r * 0.5, 0, r * 1.22, r * 0.52, ph);
  }

  function rectBar(c, x, y, l, hw, f = '#99a4b0') {
    c.fillStyle = f; c.strokeStyle = '#2c333b'; c.lineWidth = 2.5;
    c.beginPath(); c.roundRect(x, y - hw, l, hw * 2, 2.5); c.fill(); c.stroke();
  }

  function flareBar(c, x, bh, th, l, f = '#99a4b0') {
    c.fillStyle = f; c.strokeStyle = '#2c333b'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(x, -bh); c.lineTo(x + l, -th); c.lineTo(x + l, th); c.lineTo(x, bh); c.closePath();
    c.lineJoin = 'round'; c.fill(); c.stroke();
  }

  function drawHeadTurret(c, id, r, rec, col, out, ang) {
    const w = CLASSES[id].headWeapon;
    c.save(); c.rotate(ang); const x = -(rec || 0);
    if (w === 'twin') { const hw = r * 0.22; rectBar(c, x + r * 0.06, -hw, r * 0.92, hw); rectBar(c, x + r * 0.06, hw, r * 0.92, hw); }
    else if (w === 'heavy_twin') { const hw = r * 0.21; rectBar(c, x - r * 0.08, -hw * 2, r * 0.92, hw, '#85909c'); rectBar(c, x - r * 0.08, hw * 2, r * 0.92, hw, '#85909c'); rectBar(c, x + r * 0.06, 0, r * 1.24, hw, '#99a4b0'); }
    else if (w === 'sniper') { rectBar(c, x, 0, r * 1.85, r * 0.24); c.fillStyle = '#4e5863'; c.fillRect(x + r * 1.25, -r * 0.26, r * 0.22, r * 0.52); }
    else if (w === 'rail') { rectBar(c, x, -r * 0.22, r * 2.05, r * 0.13, '#6e7c8a'); rectBar(c, x, r * 0.22, r * 2.05, r * 0.13, '#6e7c8a'); c.fillStyle = RAIL_BULLET_COLOR; c.fillRect(x + r * 0.35, -r * 0.09, r * 1.62, r * 0.18); }
    else if (w === 'machine') { flareBar(c, x + r * 0.06, r * 0.26, r * 0.46, r * 1.18, '#99a4b0'); }
    else if (w === 'gatling') { flareBar(c, x + r * 0.05, r * 0.32, r * 0.52, r * 1.26, '#85909c'); rectBar(c, x + r * 0.15, 0, r * 1.22, r * 0.18, '#a4b0bc'); }
    else rectBar(c, x, 0, r * 1.24, r * 0.29);
    c.beginPath(); c.arc(0, 0, r * 0.52, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.lineWidth = 2.5; c.strokeStyle = out; c.stroke();
    c.restore();
  }

  function drawSegTurret(c, id, r, rec, col, out, ang) {
    const w = CLASSES[id].segmentWeapon;
    c.save(); c.rotate(ang); const x = -(rec || 0);
    if (w === 'sniper_turret') rectBar(c, x, 0, r * 1.38, r * 0.22);
    else if (w === 'rail_turret') { rectBar(c, x, 0, r * 1.52, r * 0.18, '#6e7c8a'); c.fillStyle = RAIL_BULLET_COLOR; c.fillRect(x + r * 0.25, -r * 0.07, r * 1.18, r * 0.14); }
    else if (w === 'heavy_turret') rectBar(c, x + r * 0.12, 0, r * 0.76, r * 0.3, '#838f9b');
    else if (w === 'machine_turret') flareBar(c, x + r * 0.06, r * 0.22, r * 0.38, r * 1.04, '#99a4b0');
    else if (w === 'gatling_turret') flareBar(c, x + r * 0.06, r * 0.26, r * 0.42, r * 1.12, '#85909c');
    else rectBar(c, x, 0, r * 1.05, r * 0.25);
    c.beginPath(); c.arc(0, 0, w === 'heavy_turret' ? r * 0.42 : r * 0.48, 0, Math.PI * 2);
    c.fillStyle = col; c.fill(); c.lineWidth = 2.2; c.strokeStyle = out; c.stroke();
    c.restore();
  }

  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const vw = canvas.width / dpr;
    const vh = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1b1412';
    ctx.fillRect(0, 0, vw, vh);

    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    const hW = (vw / camera.zoom) * 0.5 + 80;
    const hH = (vh / camera.zoom) * 0.5 + 80;
    const mnX = camera.x - hW, mxX = camera.x + hW;
    const mnY = camera.y - hH, mxY = camera.y + hH;

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, WORLD_RADIUS, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = floorPattern || '#28201b';
    ctx.fillRect(mnX, mnY, mxX - mnX, mxY - mnY);

    const minCx = Math.max(0, Math.floor((mnX + WORLD_RADIUS) / CHUNK_WORLD));
    const maxCx = Math.min(Math.ceil(WORLD_SIZE / CHUNK_WORLD) - 1, Math.floor((mxX + WORLD_RADIUS) / CHUNK_WORLD));
    const minCy = Math.max(0, Math.floor((mnY + WORLD_RADIUS) / CHUNK_WORLD));
    const maxCy = Math.min(Math.ceil(WORLD_SIZE / CHUNK_WORLD) - 1, Math.floor((mxY + WORLD_RADIUS) / CHUNK_WORLD));
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const ch = getChunk(cx, cy);
        ctx.drawImage(ch.canvas, ch.startX, ch.startY, CHUNK_WORLD, CHUNK_WORLD);
      }
    }

    for (const o of orbs) {
      if (o.x < mnX || o.x > mxX || o.y < mnY || o.y > mxY) continue;
      const r = o.r * (1 + Math.sin(worldTime * 4.5 + o.pulse) * 0.1);
      ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, Math.PI * 2);
      ctx.fillStyle = o.color; ctx.fill();
      ctx.lineWidth = 1.8; ctx.strokeStyle = shadeHex(o.color, -36); ctx.stroke();
    }

    for (const v of veins) {
      if (v.x + v.r * 2 < mnX || v.x - v.r * 2 > mxX || v.y + v.r * 2 < mnY || v.y - v.r * 2 > mxY) continue;
      poly(ctx, v.x, v.y, v.r, v.def.sides, v.angle);
      ctx.fillStyle = v.flash > 0.2 ? '#ffffff' : v.def.color; ctx.fill();
      ctx.lineWidth = 3.0; ctx.strokeStyle = shadeHex(v.def.color, -38); ctx.lineJoin = 'round'; ctx.stroke();
    }

    for (const bl of bullets) {
      if (bl.x + 30 < mnX || bl.x - 30 > mxX || bl.y + 30 < mnY || bl.y - 30 > mxY) continue;
      ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.r * (bl.isRail ? 1.4 : 1.25), 0, Math.PI * 2);
      ctx.fillStyle = bl.color; ctx.fill();
      ctx.lineWidth = 2.2; ctx.strokeStyle = bl.outline; ctx.stroke();
    }

    for (const b of bots) {
      if (b.dead) continue;
      const cls = CLASSES[b.classId];
      const tot = b.segments.length;
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      for (let s = tot - 1; s >= 0; s--) {
        const sg = b.segments[s];
        ctx.beginPath(); ctx.arc(sg.x + 5, sg.y + 6, sg.r * 1.02, 0, Math.PI * 2); ctx.fill();
      }
      for (let s = tot - 1; s >= 1; s--) {
        const sg = b.segments[s];
        const segFill = s % 2 ? shadeHex(b.color, -8) : b.color;
        ctx.beginPath(); ctx.arc(sg.x, sg.y, sg.r, 0, Math.PI * 2);
        ctx.fillStyle = segFill; ctx.fill();
        if (sg.flash > 0) {
          ctx.globalAlpha = clamp((sg.flash / 0.14) * 0.45, 0, 0.45);
          ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.globalAlpha = 1;
        }
        ctx.lineWidth = 3; ctx.strokeStyle = b.outline; ctx.stroke();
        if (s % cls.turretInterval === 0) {
          ctx.save(); ctx.translate(sg.x, sg.y);
          drawSegTurret(ctx, b.classId, sg.r, sg.recoil, segFill, b.outline, sg.turretAngle);
          ctx.restore();
        }
      }
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.save(); ctx.rotate(b.angle); drawDrills(ctx, b.classId, b.headR, b.drillPhase); ctx.restore();
      if (b.classId === 'mega_borer') {
        poly(ctx, 0, 0, b.headR * 1.16, 8, b.angle);
        ctx.fillStyle = '#525d69'; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = '#1f252c'; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, b.headR, 0, Math.PI * 2);
      ctx.fillStyle = b.color; ctx.fill();
      if (b.segments[0] && b.segments[0].flash > 0) {
        ctx.globalAlpha = clamp((b.segments[0].flash / 0.14) * 0.45, 0, 0.45);
        ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.lineWidth = 3.4; ctx.strokeStyle = b.outline; ctx.stroke();
      drawHeadTurret(ctx, b.classId, b.headR, b.recoil, b.color, b.outline, b.turretAngle);
      ctx.restore();

      ctx.font = '700 13px "UbuntuSans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = 'rgba(0,0,0,.78)';
      ctx.strokeText(b.name, b.x, b.y - b.headR - 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.name, b.x, b.y - b.headR - 18);

      // HP bar under damaged bots
      if (b.hp < b.maxHp) {
        const bw = clamp(b.headR * 2.1, 38, 66);
        const bh = 6;
        const bx = b.x - bw / 2;
        const by = b.y + b.headR + 14;
        const pct = clamp(b.hp / Math.max(1, b.maxHp), 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.beginPath(); ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 3); ctx.fill();
        ctx.fillStyle = pct > 0.5 ? '#5ae07c' : (pct > 0.25 ? '#f5b93a' : '#ff5555');
        ctx.beginPath(); ctx.roundRect(bx, by, bw * pct, bh, 2.5); ctx.fill();
      }
    }

    ctx.restore();

    ctx.beginPath(); ctx.arc(0, 0, WORLD_RADIUS + 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#c94a4a'; ctx.lineWidth = 10; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, WORLD_RADIUS + 24, 0, Math.PI * 2);
    ctx.strokeStyle = '#2d1c1c'; ctx.lineWidth = 34; ctx.stroke();
    ctx.restore();
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    step(dt);
    draw();
    rafId = requestAnimationFrame(loop);
  }

  window.LiveBackground = {
    start(targetCanvas, targetCtx) {
      if (running) return;
      canvas = targetCanvas;
      ctx = targetCtx || canvas.getContext('2d');
      running = true;
      worldTime = 0;
      bots = [];
      veins = [];
      orbs = [];
      bullets = [];
      botRespawns = [];
      buildFloor();
      genTerrain();

      // 45 ore veins including 4 royal veins
      for (let i = 0; i < 41; i++) spawnVein();
      for (let i = 0; i < 4; i++) spawnVein('royal');

      // 8 bots with XP 800..18000 (spanning tier 0/1/2: 15+ and 30+ levels)
      const spawnConfigs = [
        ['twin_drill',   800],
        ['sniper_worm',  3800],
        ['machine_worm', 4600],
        ['twin_drill',   6200],
        ['sniper_worm',  9500],
        ['machine_worm', 13500],
        ['twin_drill',   16000],
        ['sniper_worm',  18000]
      ];
      for (const [branch, xp] of spawnConfigs) {
        spawnBot(branch, xp);
      }

      camera.targetId = bots[bots.length - 1].id;
      camera.x = bots[bots.length - 1].x;
      camera.y = bots[bots.length - 1].y;
      camera.panBlend = 1.0;
      camera.switchCooldown = 3.0;
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    },
    stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      chunks.clear();
      bots = [];
      veins = [];
      orbs = [];
      bullets = [];
      botRespawns = [];
    }
  };
})();
