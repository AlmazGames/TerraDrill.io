(() => {
  'use strict';

  const WORLD_RADIUS = 1350;
  const WORLD_SIZE = WORLD_RADIUS * 2;
  const CELL_SIZE = 32;
  const GRID_DIM = Math.floor(WORLD_SIZE / CELL_SIZE);
  const CHUNK_WORLD = 540;
  const CHUNK_SCALE = 0.5;
  const CHUNK_PX = Math.round(CHUNK_WORLD * CHUNK_SCALE);

  const BOT_NAMES = [
    'MoleKing', 'ViperTank', 'BurrowX', 'SlateBite',
    'GoldRush', 'CoreHunter', 'DiggyPro', 'IronWorm'
  ];

  const CLASS_POOL = ['digger', 'twin_drill', 'sniper_worm', 'machine_worm', 'mega_borer'];

  const CLASSES = {
    digger:       { name: 'Digger',       zoom: 1.0,  drillType: 'single',  turretInterval: 4, headWeapon: 'cannon',     segmentWeapon: 'turret',         speed: 175, reload: 0.62, bSpeed: 390, bRad: 6.0, dmg: 14, drillWidth: 1.15 },
    twin_drill:   { name: 'Twin-Drill',   zoom: 0.92, drillType: 'twin',    turretInterval: 3, headWeapon: 'twin',       segmentWeapon: 'turret',         speed: 185, reload: 0.52, bSpeed: 410, bRad: 6.2, dmg: 13, drillWidth: 1.75 },
    sniper_worm:  { name: 'Sniper-Worm',  zoom: 0.80, drillType: 'pointed', turretInterval: 3, headWeapon: 'sniper',     segmentWeapon: 'sniper_turret',  speed: 170, reload: 0.90, bSpeed: 560, bRad: 6.0, dmg: 24, drillWidth: 1.12 },
    machine_worm: { name: 'Machine-Worm', zoom: 0.90, drillType: 'broad',   turretInterval: 3, headWeapon: 'machine',    segmentWeapon: 'machine_turret', speed: 180, reload: 0.28, bSpeed: 440, bRad: 5.0, dmg: 10, drillWidth: 1.20 },
    mega_borer:   { name: 'Mega-Borer',   zoom: 0.84, drillType: 'triple',  turretInterval: 3, headWeapon: 'heavy_twin', segmentWeapon: 'heavy_turret',   speed: 162, reload: 0.64, bSpeed: 430, bRad: 8.8, dmg: 21, drillWidth: 2.15 }
  };

  const VEIN_TYPES = {
    amber:    { r: 14, color: '#f59f2a', glow: '#ffd080', sides: 4, hp: 90,  mass: 24 },
    crystal:  { r: 21, color: '#39dcf2', glow: '#9cf5ff', sides: 6, hp: 170, mass: 45 },
    amethyst: { r: 27, color: '#c45af5', glow: '#eba8ff', sides: 5, hp: 260, mass: 75 },
    gold:     { r: 34, color: '#ffd13b', glow: '#fff099', sides: 7, hp: 380, mass: 120 },
    royal:    { r: 44, color: '#ffba1a', glow: '#ffe980', sides: 8, hp: 620, mass: 210 }
  };

  const BOT_COLORS = ['#e64a4a', '#24a8e6', '#42d674', '#b46bff', '#ff9a2e', '#2ee6d6'];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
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
    const num = parseInt(hex.slice(1), 16);
    const r = clamp(((num >> 16) & 255) + Math.round(2.55 * pct), 0, 255);
    const g = clamp(((num >> 8) & 255) + Math.round(2.55 * pct), 0, 255);
    const b = clamp((num & 255) + Math.round(2.55 * pct), 0, 255);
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
  let camera = { x: 0, y: 0, zoom: 0.92, targetId: 0 };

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
    carveGridOnly(0, 0, 190);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + randRange(-0.2, 0.2);
      const r = randRange(320, WORLD_RADIUS - 260);
      carveGridOnly(Math.cos(a) * r, Math.sin(a) * r, randRange(80, 125));
    }
  }

  function carveGridOnly(wx, wy, rad) {
    const minX = clamp(Math.floor((wx - rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const maxX = clamp(Math.floor((wx + rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const minY = clamp(Math.floor((wy - rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const maxY = clamp(Math.floor((wy + rad + WORLD_RADIUS) / CELL_SIZE), 0, GRID_DIM - 1);
    const r2 = rad * rad;
    for (let gy = minY; gy <= maxY; gy++) {
      const dy = (gy + 0.5) * CELL_SIZE - WORLD_RADIUS - wy;
      for (let gx = minX; gx <= maxX; gx++) {
        const dx = (gx + 0.5) * CELL_SIZE - WORLD_RADIUS - wx;
        if (dx * dx + dy * dy <= r2) grid[gy * GRID_DIM + gx] = 0;
      }
    }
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
    carveGridOnly(wx, wy, rad);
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
  }

  function spawnVein(forcedType) {
    const type = forcedType || (() => {
      const r = Math.random();
      if (r < 0.35) return 'amber';
      if (r < 0.62) return 'crystal';
      if (r < 0.80) return 'amethyst';
      if (r < 0.93) return 'gold';
      return 'royal';
    })();
    const def = VEIN_TYPES[type];
    let x = 0, y = 0;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = randRange(120, WORLD_RADIUS - 160);
      x = Math.cos(a) * d;
      y = Math.sin(a) * d;
      let ok = true;
      for (const v of veins) {
        if (Math.hypot(x - v.x, y - v.y) < def.r + v.r + 55) { ok = false; break; }
      }
      if (ok) break;
    }
    veins.push({
      id: nextId++,
      type,
      def,
      x, y,
      r: def.r,
      hp: def.hp,
      maxHp: def.hp,
      angle: Math.random() * Math.PI * 2,
      spin: randRange(-0.15, 0.15),
      flash: 0,
      po: Math.random() * Math.PI * 2
    });
  }

  function spawnBot(forcedClass, colorIdx) {
    const classId = forcedClass || CLASS_POOL[randInt(0, CLASS_POOL.length - 1)];
    const color = BOT_COLORS[colorIdx % BOT_COLORS.length];
    const ang = Math.random() * Math.PI * 2;
    const dist = randRange(180, WORLD_RADIUS - 300);
    const x = Math.cos(dist + ang) * dist * 0.45 + Math.cos(ang) * 280;
    const y = Math.sin(ang) * Math.min(WORLD_RADIUS - 320, dist);
    const headR = classId === 'mega_borer' ? 24 : 20;
    const segCount = randInt(8, 12);
    const bot = {
      id: nextId++,
      name: '[bot] ' + BOT_NAMES[randInt(0, BOT_NAMES.length - 1)],
      classId,
      color,
      outline: shadeHex(color, -36),
      highlight: shadeHex(color, 26),
      x: clamp(x, -WORLD_RADIUS + 260, WORLD_RADIUS - 260),
      y: clamp(y, -WORLD_RADIUS + 260, WORLD_RADIUS - 260),
      angle: Math.random() * Math.PI * 2,
      targetAngle: Math.random() * Math.PI * 2,
      turretAngle: 0,
      drillPhase: 0,
      headR,
      hp: classId === 'mega_borer' ? 260 : 180,
      maxHp: classId === 'mega_borer' ? 260 : 180,
      reload: randRange(0.2, 0.7),
      recoil: 0,
      aiTimer: 0,
      aiTx: 0,
      aiTy: 0,
      segments: []
    };
    for (let i = 0; i < segCount; i++) {
      const r = i === 0 ? headR : (i >= segCount - 3 ? headR * (0.44 + (segCount - i) * 0.13) : headR * 0.86);
      bot.segments.push({
        x: bot.x - Math.cos(bot.angle) * i * headR * 0.9,
        y: bot.y - Math.sin(bot.angle) * i * headR * 0.9,
        r,
        angle: bot.angle,
        turretAngle: bot.angle,
        reload: randRange(0.3, 1.0),
        recoil: 0,
        flash: 0
      });
    }
    carve(bot.x, bot.y, headR * 2.1);
    bots.push(bot);
    return bot;
  }

  function spawnOrb(x, y, color, r) {
    if (orbs.length > 90) orbs.shift();
    const a = Math.random() * Math.PI * 2;
    const sp = randRange(18, 65);
    orbs.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      color,
      r: r || randRange(5, 8.5),
      pulse: Math.random() * 6.28,
      life: 24
    });
  }

  function fireBullet(owner, x, y, ang, radius, speed, dmg) {
    if (bullets.length > 120) bullets.shift();
    bullets.push({
      ownerId: owner.id,
      x, y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      r: radius,
      dmg,
      life: 1.25,
      color: owner.color,
      outline: owner.outline
    });
  }

  function findTarget(owner, ox, oy, range) {
    let bestD = range;
    let tx = 0, ty = 0, found = false;
    for (const b of bots) {
      if (b.id === owner.id) continue;
      const d = Math.hypot(b.x - ox, b.y - oy);
      if (d < bestD) { bestD = d; tx = b.x; ty = b.y; found = true; }
    }
    for (const v of veins) {
      const d = Math.hypot(v.x - ox, v.y - oy) * 1.1;
      if (d < bestD) { bestD = d; tx = v.x; ty = v.y; found = true; }
    }
    return { found, tx, ty };
  }

  function damageVein(idx, dmg) {
    const v = veins[idx];
    v.hp -= dmg;
    v.flash = 1;
    if (v.hp <= 0) {
      veins.splice(idx, 1);
      carve(v.x, v.y, v.r * 1.4);
      const count = v.type === 'royal' ? 7 : v.type === 'gold' ? 5 : 3;
      for (let i = 0; i < count; i++) {
        spawnOrb(v.x + randRange(-12, 12), v.y + randRange(-12, 12), v.def.color, randRange(5.5, 9.5));
      }
      spawnVein();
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
    else if (w === 'machine') { flareBar(c, x + r * 0.06, r * 0.26, r * 0.46, r * 1.18, '#99a4b0'); }
    else rectBar(c, x, 0, r * 1.24, r * 0.29);
    c.beginPath(); c.arc(0, 0, r * 0.52, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.lineWidth = 2.5; c.strokeStyle = out; c.stroke();
    c.restore();
  }

  function drawSegTurret(c, id, r, rec, col, out, ang) {
    const w = CLASSES[id].segmentWeapon;
    c.save(); c.rotate(ang); const x = -(rec || 0);
    if (w === 'sniper_turret') rectBar(c, x, 0, r * 1.38, r * 0.22);
    else if (w === 'heavy_turret') rectBar(c, x + r * 0.12, 0, r * 0.76, r * 0.3, '#838f9b');
    else if (w === 'machine_turret') flareBar(c, x + r * 0.06, r * 0.22, r * 0.38, r * 1.04, '#99a4b0');
    else rectBar(c, x, 0, r * 1.05, r * 0.25);
    c.beginPath(); c.arc(0, 0, w === 'heavy_turret' ? r * 0.42 : r * 0.48, 0, Math.PI * 2);
    c.fillStyle = col; c.fill(); c.lineWidth = 2.2; c.strokeStyle = out; c.stroke();
    c.restore();
  }

  function step(dt) {
    worldTime += dt;

    for (let i = bots.length - 1; i >= 0; i--) {
      const b = bots[i];
      const cls = CLASSES[b.classId];
      b.aiTimer -= dt;
      const dc = Math.hypot(b.x, b.y);
      if (dc > WORLD_RADIUS - 240) {
        b.targetAngle = Math.atan2(-b.y, -b.x);
      } else if (b.aiTimer <= 0) {
        b.aiTimer = randRange(0.4, 0.9);
        const tgt = findTarget(b, b.x, b.y, 700);
        if (tgt.found) {
          b.aiTx = tgt.tx + randRange(-80, 80);
          b.aiTy = tgt.ty + randRange(-80, 80);
          b.targetAngle = Math.atan2(b.aiTy - b.y, b.aiTx - b.x);
        } else {
          b.targetAngle = b.angle + randRange(-1.1, 1.1);
        }
      }

      b.angle = lerpAngle(b.angle, b.targetAngle, Math.min(1, dt * 3.8));
      b.x += Math.cos(b.angle) * cls.speed * dt;
      b.y += Math.sin(b.angle) * cls.speed * dt;
      b.drillPhase += dt * 16;
      if (b.recoil > 0) b.recoil = Math.max(0, b.recoil - dt * 26);

      const maxD = WORLD_RADIUS - b.headR - 8;
      const curD = Math.hypot(b.x, b.y);
      if (curD > maxD) { b.x = (b.x / curD) * maxD; b.y = (b.y / curD) * maxD; }

      carve(b.x + Math.cos(b.angle) * b.headR * 1.1, b.y + Math.sin(b.angle) * b.headR * 1.1, b.headR * cls.drillWidth);
      carve(b.x, b.y, b.headR * 1.02);

      // Segments follow
      b.segments[0].x = b.x; b.segments[0].y = b.y; b.segments[0].angle = b.angle;
      if (b.segments[0].flash > 0) b.segments[0].flash = Math.max(0, b.segments[0].flash - dt);
      for (let s = 1; s < b.segments.length; s++) {
        const pr = b.segments[s - 1];
        const sg = b.segments[s];
        const sd = (pr.r + sg.r) * 0.57;
        const dir = Math.atan2(pr.y - sg.y, pr.x - sg.x);
        sg.angle = dir;
        sg.x = pr.x - Math.cos(dir) * sd;
        sg.y = pr.y - Math.sin(dir) * sd;
        if (sg.recoil > 0) sg.recoil = Math.max(0, sg.recoil - dt * 22);
        if (sg.flash > 0) sg.flash = Math.max(0, sg.flash - dt);
      }

      // Head turret
      b.reload -= dt;
      const hTgt = findTarget(b, b.x, b.y, 480);
      if (hTgt.found) {
        b.turretAngle = lerpAngle(b.turretAngle, Math.atan2(hTgt.ty - b.y, hTgt.tx - b.x), Math.min(1, dt * 8));
        if (b.reload <= 0) {
          b.reload = cls.reload;
          b.recoil = 5;
          const ba = b.turretAngle;
          const md = b.headR + 12;
          fireBullet(b, b.x + Math.cos(ba) * md, b.y + Math.sin(ba) * md, ba, cls.bRad, cls.bSpeed, cls.dmg);
        }
      } else {
        b.turretAngle = lerpAngle(b.turretAngle, b.angle, Math.min(1, dt * 4));
      }

      // Segment turrets
      for (let s = cls.turretInterval; s < b.segments.length; s += cls.turretInterval) {
        const sg = b.segments[s];
        sg.reload -= dt;
        const sTgt = findTarget(b, sg.x, sg.y, 380);
        if (sTgt.found) {
          sg.turretAngle = lerpAngle(sg.turretAngle, Math.atan2(sTgt.ty - sg.y, sTgt.tx - sg.x), Math.min(1, dt * 8));
          if (sg.reload <= 0) {
            sg.reload = cls.reload * 1.65;
            sg.recoil = 3.5;
            fireBullet(b, sg.x + Math.cos(sg.turretAngle) * (sg.r + 6), sg.y + Math.sin(sg.turretAngle) * (sg.r + 6), sg.turretAngle, cls.bRad * 0.8, cls.bSpeed * 0.95, cls.dmg * 0.65);
          }
        } else {
          sg.turretAngle = lerpAngle(sg.turretAngle, sg.angle, Math.min(1, dt * 4));
        }
      }

      // Drill veins
      const dxT = b.x + Math.cos(b.angle) * b.headR * 1.15;
      const dyT = b.y + Math.sin(b.angle) * b.headR * 1.15;
      for (let vi = veins.length - 1; vi >= 0; vi--) {
        const v = veins[vi];
        if (Math.hypot(dxT - v.x, dyT - v.y) < b.headR * cls.drillWidth + v.r * 0.85) {
          damageVein(vi, 95 * dt);
        }
      }

      // Die & respawn if HP <= 0
      if (b.hp <= 0) {
        for (let k = 0; k < 6; k++) {
          spawnOrb(b.x + randRange(-18, 18), b.y + randRange(-18, 18), k % 2 ? '#ffe066' : b.highlight, randRange(6, 10));
        }
        const deadId = b.id;
        bots.splice(i, 1);
        spawnBot(null, i);
        if (camera.targetId === deadId && bots.length > 0) {
          camera.targetId = bots[0].id;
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
      let hit = false;
      for (let vi = veins.length - 1; vi >= 0; vi--) {
        const v = veins[vi];
        if (Math.hypot(bl.x - v.x, bl.y - v.y) < bl.r + v.r) {
          damageVein(vi, bl.dmg);
          hit = true;
          break;
        }
      }
      if (hit) { bullets.splice(i, 1); continue; }
      for (const b of bots) {
        if (b.id === bl.ownerId) continue;
        for (let s = 0; s < b.segments.length; s++) {
          const sg = b.segments[s];
          if (Math.hypot(bl.x - sg.x, bl.y - sg.y) < bl.r + sg.r) {
            sg.flash = 0.14;
            b.hp -= bl.dmg;
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
      if (hit) bullets.splice(i, 1);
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
      o.vx *= decay; o.vy *= decay;
      o.x += o.vx * dt; o.y += o.vy * dt;
      for (const b of bots) {
        const d = Math.hypot(b.x - o.x, b.y - o.y);
        if (d < b.headR + 55) {
          const p = (1 - d / (b.headR + 55)) * 420 + 120;
          if (d > 0.01) { o.x += ((b.x - o.x) / d) * p * dt; o.y += ((b.y - o.y) / d) * p * dt; }
          if (d < b.headR + o.r) { orbs.splice(i, 1); break; }
        }
      }
    }

    // Camera follow
    let target = bots.find(b => b.id === camera.targetId);
    if (!target && bots.length > 0) {
      target = bots[0];
      camera.targetId = target.id;
    }
    if (target) {
      camera.x = lerp(camera.x, target.x, Math.min(1, dt * 5.5));
      camera.y = lerp(camera.y, target.y, Math.min(1, dt * 5.5));
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const vw = canvas.width / dpr;
      const vh = canvas.height / dpr;
      const bs = clamp(Math.sqrt((vw * vh) / (1280 * 720)), 0.72, 1.25);
      camera.zoom = lerp(camera.zoom, bs * CLASSES[target.classId].zoom * 0.92, Math.min(1, dt * 3));
    }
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
      ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.r * 1.25, 0, Math.PI * 2);
      ctx.fillStyle = bl.color; ctx.fill();
      ctx.lineWidth = 2.2; ctx.strokeStyle = bl.outline; ctx.stroke();
    }

    for (const b of bots) {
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
      buildFloor();
      genTerrain();
      for (let i = 0; i < 18; i++) spawnVein();
      CLASS_POOL.forEach((cls, idx) => spawnBot(cls, idx));
      spawnBot('digger', 5);
      camera.targetId = bots[0].id;
      camera.x = bots[0].x;
      camera.y = bots[0].y;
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
    }
  };
})();
