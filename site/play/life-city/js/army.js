// The army: a walled base south of the city across a bridge, military vehicles that drive
// and fly, weapons, a firing range, AI soldiers, enemy attacks and air shows.
(function () {
  'use strict';
  const LC = window.LC;
  const MW = LC.MW;

  // ---------------- the base ----------------
  const BX0 = 1008, BX1 = 4208, BY0 = MW + 480, BY1 = BY0 + 2300, WALL = 24;
  const GX0 = 2548, GX1 = 2668;                      // gate and bridge, in line with a city road
  const BRIDGE = { x0: GX0, x1: GX1, y0: MW + 30, y1: BY0 + WALL };
  const BASE = { x0: BX0, y0: BY0, x1: BX1, y1: BY1 };
  LC.WORLD = BY1 + 200;
  const A = (x, y) => ({ x: BX0 + x, y: BY0 + y });
  const rect = (x0, y0, x1, y1, extra) => Object.assign({ x0: BX0 + x0, y0: BY0 + y0, x1: BX0 + x1, y1: BY0 + y1 }, extra || {});

  const buildings = [
    rect(140, 120, 700, 420, { label: 'قيادة الجيش', emoji: '⭐', roof: '#556b2f', hq: true }),
    rect(860, 120, 1380, 380, { label: 'مستودع الأسلحة', emoji: '🔫', roof: '#4b5320' }),
    rect(140, 560, 700, 690, { label: 'الثكنات', emoji: '🛏️', roof: '#6b705c' }),
    rect(140, 760, 700, 890, { label: 'الثكنات', emoji: '🛏️', roof: '#6b705c' }),
    rect(1800, 140, 2200, 420, { label: 'حظيرة الطائرات', emoji: '✈️', roof: '#64748b', hangar: true }),
    rect(2300, 140, 2700, 420, { label: 'حظيرة الطائرات', emoji: '✈️', roof: '#64748b', hangar: true }),
    rect(2600, 700, 2720, 820, { label: 'البرج', emoji: '📡', roof: '#94a3b8', small: true }),
  ];
  const parked = [ // decoration, also solid
    { type: 'tank', ...A(260, 1250), a: -Math.PI / 2 }, { type: 'tank', ...A(420, 1250), a: -Math.PI / 2 }, { type: 'tank', ...A(580, 1250), a: -Math.PI / 2 },
    { type: 'tank', ...A(740, 1250), a: -Math.PI / 2 }, { type: 'army_truck', ...A(940, 1260), a: -Math.PI / 2 }, { type: 'army_truck', ...A(1080, 1260), a: -Math.PI / 2 },
    { type: 'army_jeep', ...A(1220, 1260), a: -Math.PI / 2 },
    { type: 'jet', ...A(1950, 1280), a: -Math.PI / 2 }, { type: 'jet', ...A(2150, 1280), a: -Math.PI / 2 }, { type: 'jet', ...A(2350, 1280), a: -Math.PI / 2 },
    { type: 'heli', ...A(2560, 1280), a: -Math.PI / 2 },
  ];
  const solids = buildings.concat(parked.map((p) => ({ x0: p.x - 26, y0: p.y - 34, x1: p.x + 26, y1: p.y + 34 })));
  solids.push({ cx: BX0 + 2550, cy: BY0 + 880, r: 40 }); // radar dish
  const RUNWAY = rect(2880, 140, 3080, 2140);
  const HELIPADS = [A(1900, 620), A(2150, 620), A(2400, 620)];
  const PARADE = rect(860, 760, 1380, 960);
  const RANGE = rect(140, 1520, 2780, 2240);
  const YARD = rect(860, 440, 1380, 700);
  LC.BASE = BASE; LC.RUNWAY = RUNWAY;
  LC.PARADE_C = { x: (PARADE.x0 + PARADE.x1) / 2, y: (PARADE.y0 + PARADE.y1) / 2 + 60 };

  // places on the base
  const addPlace = (id, name, emoji, hint, p) => { const pl = { id, name, emoji, hint, x: p.x, y: p.y, r: 38 }; LC.places.push(pl); LC.placeById[id] = pl; };
  addPlace('army', 'قيادة الجيش', '⭐', 'انضم للجيش ومكتب القائد', A(420, 455));
  addPlace('armory', 'مستودع الأسلحة', '🔫', 'المركبات العسكرية والدبابات', A(1120, 415));
  addPlace('airbase', 'القاعدة الجوية', '✈️', 'الطائرات والهليكوبتر', A(2250, 470));
  addPlace('range', 'ميدان الرماية', '🎯', 'التدريب على الرماية', A(1600, 1470));

  // street lamps on the base
  for (let y = 80; y < 1500; y += 220) LC.lamps.push(A(1520, y), A(1700, y));
  for (let x = 160; x < 3100; x += 300) LC.lamps.push(A(x, 990), A(x, 1110));

  const inBase = (x, y) => x > BX0 - 60 && x < BX1 + 60 && y > BY0 - 60 && y < BY1 + 60;
  LC.inBase = (x, y) => x > BX0 && x < BX1 && y > BY0 && y < BY1;

  // collisions: the base and the bridge, then everything else
  const outerHits = LC.hits;
  LC.hits = function (x, y, r) {
    if (y > MW + 40 && y < BY0 + WALL + 10 && x > GX0 - 90 && x < GX1 + 90) return x - r < GX0 || x + r > GX1;
    if (!inBase(x, y)) return outerHits(x, y, r);
    // outer wall with the gate on top
    if (x - r < BX0 + WALL || x + r > BX1 - WALL || y + r > BY1 - WALL) return true;
    if (y - r < BY0 + WALL && !(x - r > GX0 && x + r < GX1)) return true;
    for (const s of solids) {
      if (s.r) { if ((x - s.cx) ** 2 + (y - s.cy) ** 2 < (r + s.r) ** 2) return true; continue; }
      const nx = Math.max(s.x0, Math.min(x, s.x1)), ny = Math.max(s.y0, Math.min(y, s.y1));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
    return false;
  };

  // ---------------- static drawing (into the city's cached chunks) ----------------
  function camo(c, x0, y0, w, h, seed) {
    const r = LC.rng(seed);
    for (let i = 0; i < (w * h) / 1400; i++) {
      c.fillStyle = ['rgba(60,70,30,0.35)', 'rgba(120,110,60,0.3)', 'rgba(30,40,20,0.3)'][(r() * 3) | 0];
      c.beginPath(); c.ellipse(x0 + r() * w, y0 + r() * h, 6 + r() * 14, 4 + r() * 9, r() * 3, 0, 7); c.fill();
    }
  }
  function drawBaseStatic(c, x0, y0, S) {
    if (x0 + S < BX0 - 200 || x0 > BX1 + 200 || y0 + S < MW || y0 > BY1 + 200) return;
    // bridge
    c.fillStyle = '#6b7280'; c.fillRect(GX0 - 14, MW + 30, GX1 - GX0 + 28, BY0 - MW);
    c.fillStyle = '#3a3f47'; c.fillRect(GX0, MW + 20, GX1 - GX0, BY0 - MW + 10);
    c.fillStyle = '#facc15'; for (let y = MW + 40; y < BY0; y += 40) c.fillRect((GX0 + GX1) / 2 - 2, y, 4, 20);
    c.fillStyle = '#374151'; for (let y = MW + 40; y < BY0; y += 60) { c.fillRect(GX0 - 14, y, 14, 8); c.fillRect(GX1, y, 14, 8); }
    // ground
    c.fillStyle = '#d6c69b'; c.fillRect(BX0 - 40, BY0 - 40, BX1 - BX0 + 80, BY1 - BY0 + 80);
    c.fillStyle = '#b9a878'; c.fillRect(BX0, BY0, BX1 - BX0, BY1 - BY0);
    const r = LC.rng(4242);
    for (let i = 0; i < 900; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)'; c.fillRect(BX0 + r() * (BX1 - BX0), BY0 + r() * (BY1 - BY0), 4 + r() * 10, 3 + r() * 8); }
    // roads
    c.fillStyle = '#3a3f47';
    c.fillRect(GX0, BY0, GX1 - GX0, 1500); c.fillRect(BX0 + 100, BY0 + 1000, 3000, 100);
    c.fillRect(BX0 + 860, BY0 + 400, 520, 40); c.fillRect(BX0 + 1700, BY0 + 420, 1100, 60);
    c.fillStyle = 'rgba(248,250,252,0.7)';
    for (let y = BY0 + 20; y < BY0 + 1480; y += 50) c.fillRect((GX0 + GX1) / 2 - 2, y, 4, 24);
    for (let x = BX0 + 120; x < BX0 + 3080; x += 50) c.fillRect(x, BY0 + 1048, 24, 4);
    // vehicle yard, parade ground, apron, tank yard
    c.fillStyle = '#6b7280'; c.fillRect(YARD.x0, YARD.y0, YARD.x1 - YARD.x0, YARD.y1 - YARD.y0);
    c.fillStyle = '#9ca3af'; c.fillRect(PARADE.x0, PARADE.y0, PARADE.x1 - PARADE.x0, PARADE.y1 - PARADE.y0);
    c.strokeStyle = '#f8fafc'; c.lineWidth = 3; c.strokeRect(PARADE.x0 + 20, PARADE.y0 + 20, PARADE.x1 - PARADE.x0 - 40, PARADE.y1 - PARADE.y0 - 40);
    c.fillStyle = '#6b7280'; c.fillRect(BX0 + 140, BY0 + 1160, 1240, 260); c.fillRect(BX0 + 1800, BY0 + 1160, 900, 260); c.fillRect(BX0 + 1760, BY0 + 520, 900, 200);
    c.strokeStyle = 'rgba(250,204,21,0.8)'; c.lineWidth = 2;
    for (let x = BX0 + 180; x < BX0 + 1380; x += 160) c.strokeRect(x, BY0 + 1180, 140, 220);
    // helipads
    for (const h of HELIPADS) {
      c.fillStyle = '#4b5563'; c.beginPath(); c.arc(h.x, h.y, 70, 0, 7); c.fill();
      c.strokeStyle = '#facc15'; c.lineWidth = 5; c.beginPath(); c.arc(h.x, h.y, 58, 0, 7); c.stroke();
      c.fillStyle = '#f8fafc'; c.font = 'bold 56px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', h.x, h.y + 2);
    }
    // runway
    c.fillStyle = '#2b2f36'; c.fillRect(RUNWAY.x0, RUNWAY.y0, RUNWAY.x1 - RUNWAY.x0, RUNWAY.y1 - RUNWAY.y0);
    c.fillStyle = '#f8fafc';
    for (let y = RUNWAY.y0 + 160; y < RUNWAY.y1 - 160; y += 90) c.fillRect((RUNWAY.x0 + RUNWAY.x1) / 2 - 3, y, 6, 50);
    for (const yy of [RUNWAY.y0 + 30, RUNWAY.y1 - 110]) for (let x = RUNWAY.x0 + 16; x < RUNWAY.x1 - 16; x += 22) c.fillRect(x, yy, 12, 80);
    c.fillStyle = '#facc15'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('36', (RUNWAY.x0 + RUNWAY.x1) / 2, RUNWAY.y1 - 150); c.fillText('18', (RUNWAY.x0 + RUNWAY.x1) / 2, RUNWAY.y0 + 150);
    c.fillStyle = '#ef4444'; for (let y = RUNWAY.y0; y < RUNWAY.y1; y += 60) { c.fillRect(RUNWAY.x0 - 8, y, 5, 5); c.fillRect(RUNWAY.x1 + 3, y, 5, 5); }
    // firing range
    c.fillStyle = '#c9b27c'; c.fillRect(RANGE.x0, RANGE.y0, RANGE.x1 - RANGE.x0, RANGE.y1 - RANGE.y0);
    c.fillStyle = '#a3895a';
    for (let x = RANGE.x0 + 60; x < RANGE.x1 - 60; x += 300) { c.beginPath(); c.ellipse(x + 100, RANGE.y0 + 120, 90, 22, 0, 0, 7); c.fill(); }
    c.strokeStyle = '#ef4444'; c.setLineDash([18, 12]); c.lineWidth = 4; c.strokeRect(RANGE.x0, RANGE.y0, RANGE.x1 - RANGE.x0, RANGE.y1 - RANGE.y0); c.setLineDash([]);
    c.fillStyle = '#7f1d1d'; c.font = 'bold 34px sans-serif'; c.fillText('🎯 ميدان الرماية — منطقة خطرة', (RANGE.x0 + RANGE.x1) / 2, RANGE.y0 + 44);
    // flag on the parade ground
    const fx = (PARADE.x0 + PARADE.x1) / 2, fy = (PARADE.y0 + PARADE.y1) / 2;
    c.fillStyle = '#1f2937'; c.beginPath(); c.arc(fx, fy, 8, 0, 7); c.fill();
    c.fillStyle = '#166534'; c.fillRect(fx, fy - 40, 56, 34); c.fillStyle = '#f8fafc'; c.fillRect(fx, fy - 29, 56, 12); c.fillStyle = '#111827'; c.fillRect(fx, fy - 18, 56, 12);
    c.fillStyle = '#dc2626'; c.beginPath(); c.moveTo(fx, fy - 40); c.lineTo(fx + 20, fy - 23); c.lineTo(fx, fy - 6); c.fill();
    c.fillStyle = '#f8fafc'; c.font = 'bold 22px sans-serif'; c.fillText('ساحة العرض', fx, PARADE.y1 - 36);
    // walls, watch towers, gate
    c.fillStyle = '#57534e';
    c.fillRect(BX0, BY0, GX0 - BX0, WALL); c.fillRect(GX1, BY0, BX1 - GX1, WALL);
    c.fillRect(BX0, BY1 - WALL, BX1 - BX0, WALL); c.fillRect(BX0, BY0, WALL, BY1 - BY0); c.fillRect(BX1 - WALL, BY0, WALL, BY1 - BY0);
    c.strokeStyle = '#a8a29e'; c.lineWidth = 2; c.setLineDash([6, 6]);
    c.strokeRect(BX0 + 4, BY0 + 4, BX1 - BX0 - 8, BY1 - BY0 - 8); c.setLineDash([]);
    for (const [tx, ty] of [[BX0, BY0], [BX1 - 50, BY0], [BX0, BY1 - 50], [BX1 - 50, BY1 - 50], [GX0 - 60, BY0 - 14], [GX1 + 10, BY0 - 14]]) {
      c.fillStyle = '#44403c'; c.fillRect(tx, ty, 50, 50); c.fillStyle = '#78716c'; c.fillRect(tx + 8, ty + 8, 34, 34);
    }
    c.fillStyle = '#dc2626'; for (let x = GX0; x < GX1; x += 24) c.fillRect(x, BY0 + 6, 12, 6);
    c.fillStyle = '#f8fafc'; c.fillRect(GX0 + 12, BY0 + 6, 0, 0);
    c.fillStyle = 'rgba(15,23,42,0.85)'; LC.roundRect(c, GX0 - 180, BY0 - 120, 480, 60, 12); c.fill();
    c.fillStyle = '#fde68a'; c.font = 'bold 30px sans-serif'; c.fillText('⭐ القاعدة العسكرية ⭐', (GX0 + GX1) / 2, BY0 - 88);
    // buildings
    for (const b of buildings) {
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(b.x0 + 12, b.y0 + 12, w, h);
      c.fillStyle = LC.shade(b.roof, -0.2); c.fillRect(b.x0, b.y0, w, h);
      c.fillStyle = b.roof; c.fillRect(b.x0 + 6, b.y0 + 6, w - 12, h - 12);
      if (b.hangar) { c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2; c.beginPath(); for (let x = b.x0 + 20; x < b.x1; x += 24) { c.moveTo(x, b.y0 + 6); c.lineTo(x, b.y1 - 6); } c.stroke(); c.fillStyle = '#1f2937'; c.fillRect(b.x0 + 40, b.y1 - 8, w - 80, 8); }
      else camo(c, b.x0 + 6, b.y0 + 6, w - 12, h - 12, b.x0 + b.y0);
      if (b.hq) { c.fillStyle = '#facc15'; c.font = '60px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⭐', b.x1 - 70, b.y0 + 70); }
      if (b.small) continue;
      const fs = 26; c.font = 'bold ' + fs + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
      const text = b.emoji + ' ' + b.label, tw = c.measureText(text).width + 24, lx = (b.x0 + b.x1) / 2, ly = (b.y0 + b.y1) / 2;
      c.fillStyle = 'rgba(15,23,42,0.82)'; LC.roundRect(c, lx - tw / 2, ly - fs * 0.85, tw, fs * 1.7, 10); c.fill();
      c.fillStyle = '#f8fafc'; c.fillText(text, lx, ly + 1); c.direction = 'ltr';
    }
    // radar
    c.fillStyle = '#e5e7eb'; c.beginPath(); c.arc(BX0 + 2550, BY0 + 880, 40, 0, 7); c.fill();
    c.strokeStyle = '#64748b'; c.lineWidth = 4; c.beginPath(); c.arc(BX0 + 2550, BY0 + 880, 28, 0, 7); c.stroke();
    for (const p of parked) LC.drawCar(c, p.x, p.y, p.a, p.type, {});
  }
  LC.chunkDrawers.push(drawBaseStatic);
  LC.mapDrawers.push(function (c, s) {
    c.fillStyle = '#6b7280'; c.fillRect(GX0 * s, MW * s, (GX1 - GX0) * s, (BY0 - MW) * s);
    c.fillStyle = '#b9a878'; c.fillRect(BX0 * s, BY0 * s, (BX1 - BX0) * s, (BY1 - BY0) * s);
    c.fillStyle = '#2b2f36'; c.fillRect(RUNWAY.x0 * s, RUNWAY.y0 * s, (RUNWAY.x1 - RUNWAY.x0) * s, (RUNWAY.y1 - RUNWAY.y0) * s);
    c.fillStyle = '#556b2f'; for (const b of buildings) c.fillRect(b.x0 * s, b.y0 * s, (b.x1 - b.x0) * s, (b.y1 - b.y0) * s);
    c.strokeStyle = '#57534e'; c.lineWidth = 2; c.strokeRect(BX0 * s, BY0 * s, (BX1 - BX0) * s, (BY1 - BY0) * s);
  });

  // ---------------- military vehicles ----------------
  Object.assign(LC.VEH, {
    army_jeep: { name: 'همر عسكري', emoji: '🚙', color: '#4b5320', L: 56, Wd: 28, max: 205, acc: 185, turn: 2.6, mil: 'jeep', rank: 0, job: 'army' },
    army_truck: { name: 'شاحنة عسكرية', emoji: '🚛', color: '#4b5320', L: 82, Wd: 30, max: 150, acc: 110, turn: 2.0, mil: 'truck', rank: 0, job: 'army' },
    tank: { name: 'دبابة', emoji: '🪖', color: '#556b2f', L: 72, Wd: 42, max: 115, acc: 90, turn: 1.7, mil: 'tank', weapon: 'shell', rank: 1, job: 'army' },
    heli: { name: 'هليكوبتر هجومية', emoji: '🚁', color: '#3f4a2a', L: 66, Wd: 18, max: 270, acc: 210, turn: 2.4, mil: 'heli', air: 'heli', weapon: 'rocket', rank: 2, job: 'army' },
    jet: { name: 'طائرة مقاتلة', emoji: '✈️', color: '#64748b', L: 74, Wd: 52, max: 540, acc: 170, turn: 1.6, mil: 'jet', air: 'jet', weapon: 'missile', rank: 3, job: 'army' },
    e_boat: { name: 'زورق معادي', emoji: '🚤', color: '#3b0d0d', L: 70, Wd: 26, max: 0, acc: 0, turn: 0, mil: 'boat' },
  });
  LC.WEAPONS = {
    shell: { name: 'قذيفة', sp: 720, range: 780, cd: 1.4, dmg: 2, r: 70 },
    rocket: { name: 'صواريخ', sp: 640, range: 820, cd: 0.45, dmg: 1, r: 46 },
    missile: { name: 'صاروخ موجّه', sp: 980, range: 1250, cd: 0.9, dmg: 2, r: 62 },
  };
  LC.spawnMil = function (type) {
    const v = LC.VEH[type];
    if (v.air === 'jet') return { x: (RUNWAY.x0 + RUNWAY.x1) / 2, y: RUNWAY.y1 - 80, a: -Math.PI / 2 };
    if (v.air === 'heli') { const h = HELIPADS[(Math.random() * HELIPADS.length) | 0]; return { x: h.x, y: h.y, a: -Math.PI / 2 }; }
    return { x: YARD.x0 + 80 + Math.random() * (YARD.x1 - YARD.x0 - 160), y: YARD.y0 + 140, a: -Math.PI / 2 };
  };
  LC.onRunway = (x, y) => x > RUNWAY.x0 - 30 && x < RUNWAY.x1 + 30 && y > RUNWAY.y0 && y < RUNWAY.y1;

  const rr = (c, x, y, w, h, r) => LC.roundRect(c, x, y, w, h, r);
  // o: {alt 0..1, t, color, turret (absolute angle), enemy, boost}
  LC.drawMil = function (c, x, y, a, type, o) {
    const d = LC.VEH[type], L = d.L, W = d.Wd, alt = (o && o.alt) || 0, t = (o && o.t) || performance.now() / 1000;
    const col = (o && o.color) || d.color;
    c.save();
    // shadow
    const sh = alt * 46;
    c.save(); c.translate(x + 4 + sh, y + 5 + sh); c.rotate(a); c.globalAlpha = 0.32 - alt * 0.12; c.fillStyle = '#000';
    if (d.mil === 'jet') { c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(-L * 0.25, -W / 2); c.lineTo(-L / 2, -W / 2.4); c.lineTo(-L / 2, W / 2.4); c.lineTo(-L * 0.25, W / 2); c.closePath(); c.fill(); }
    else if (d.mil === 'heli') { c.beginPath(); c.ellipse(0, 0, L / 2, W / 2 + 2, 0, 0, 7); c.fill(); c.beginPath(); c.arc(0, 0, 38, 0, 7); c.globalAlpha *= 0.4; c.fill(); }
    else { rr(c, -L / 2, -W / 2, L, W, 6); c.fill(); }
    c.restore();
    c.translate(x, y);
    const sc = 1 + alt * 0.25; c.scale(sc, sc);
    c.rotate(a);
    if (d.mil === 'tank') {
      c.fillStyle = '#1c1917'; c.fillRect(-L / 2, -W / 2, L, 10); c.fillRect(-L / 2, W / 2 - 10, L, 10);
      c.fillStyle = '#44403c'; for (let k = -L / 2 + 3; k < L / 2; k += 7) { c.fillRect(k, -W / 2 + 1, 3, 8); c.fillRect(k, W / 2 - 9, 3, 8); }
      c.fillStyle = col; rr(c, -L / 2 + 4, -W / 2 + 8, L - 8, W - 16, 4); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(-L / 2 + 6, -4, 12, 8);
      // turret
      c.save(); c.rotate((o && o.turret != null ? o.turret : a) - a);
      c.fillStyle = '#292524'; c.fillRect(8, -3, L * 0.62, 6); c.fillRect(L * 0.62 + 4, -4.5, 6, 9);
      c.fillStyle = LC.shade(col, 0.12); c.beginPath(); c.ellipse(-2, 0, 17, 14, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#1f2937'; c.beginPath(); c.arc(-6, -5, 4, 0, 7); c.fill();
      c.restore();
      if (o && o.enemy) { c.fillStyle = '#ef4444'; c.beginPath(); c.arc(-L / 2 + 10, 0, 4, 0, 7); c.fill(); }
    } else if (d.mil === 'jeep' || d.mil === 'truck') {
      c.fillStyle = '#0b0b0b';
      for (const wx of [L * 0.32, -L * 0.3]) for (const wy of [-W / 2 - 2, W / 2 - 3]) c.fillRect(wx - 6, wy, 12, 5);
      c.fillStyle = col; rr(c, -L / 2, -W / 2, L, W, 5); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1; c.stroke();
      if (d.mil === 'jeep') {
        c.fillStyle = '#0c4a6e'; c.fillRect(L * 0.1, -W / 2 + 4, 5, W - 8);
        c.fillStyle = LC.shade(col, -0.25); c.fillRect(-L * 0.3, -W / 2 + 4, L * 0.38, W - 8);
        c.fillStyle = '#292524'; c.beginPath(); c.arc(-L * 0.1, 0, 5, 0, 7); c.fill(); c.fillRect(-L * 0.1, -1.5, 16, 3); // roof gun
        c.fillStyle = '#1c1917'; c.beginPath(); c.arc(-L / 2 - 2, 0, 6, 0, 7); c.fill();
      } else {
        c.fillStyle = LC.shade(col, -0.15); c.fillRect(L / 2 - 20, -W / 2 + 2, 18, W - 4);
        c.fillStyle = '#0c4a6e'; c.fillRect(L / 2 - 8, -W / 2 + 4, 5, W - 8);
        c.fillStyle = '#5b6236'; rr(c, -L / 2 + 2, -W / 2 + 1, L - 26, W - 2, 6); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); for (let k = -L / 2 + 10; k < L / 2 - 26; k += 10) { c.moveTo(k, -W / 2 + 2); c.lineTo(k, W / 2 - 2); } c.stroke();
      }
      c.fillStyle = '#facc15'; c.font = '9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', -L * 0.1, W / 2 - 6);
      c.fillStyle = '#fef9c3'; c.fillRect(L / 2 - 3, -W / 2 + 2, 3, 5); c.fillRect(L / 2 - 3, W / 2 - 7, 3, 5);
    } else if (d.mil === 'heli') {
      c.fillStyle = col;
      c.fillRect(-L / 2, -2.5, L * 0.5, 5); // tail boom
      c.fillRect(-L / 2 - 2, -9, 5, 18); // tail fin
      c.beginPath(); c.ellipse(L * 0.08, 0, L * 0.34, W / 2, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = '#0c4a6e'; c.beginPath(); c.ellipse(L * 0.28, 0, 9, 6, 0, 0, 7); c.fill();
      c.fillStyle = LC.shade(col, -0.2); c.fillRect(-4, -W / 2 - 9, 10, W + 18); // stub wings
      c.fillStyle = '#1c1917'; c.fillRect(-2, -W / 2 - 10, 14, 4); c.fillRect(-2, W / 2 + 6, 14, 4);
      // rotors
      c.save(); c.rotate(t * 22); c.fillStyle = 'rgba(20,20,20,0.55)';
      for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.fillRect(0, -2, 40, 4); }
      c.restore();
      c.fillStyle = 'rgba(120,120,120,0.15)'; c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fill();
      c.save(); c.translate(-L / 2, 0); c.rotate(t * 30); c.fillStyle = 'rgba(20,20,20,0.6)'; c.fillRect(-1.5, -9, 3, 18); c.restore();
      c.fillStyle = '#1f2937'; c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill();
      if (o && o.enemy) { c.fillStyle = '#ef4444'; c.beginPath(); c.arc(-L * 0.2, 0, 3.5, 0, 7); c.fill(); }
    } else if (d.mil === 'jet') {
      if (alt > 0.2 || (o && o.boost)) {
        c.fillStyle = 'rgba(251,146,60,0.85)'; c.beginPath(); c.moveTo(-L / 2, -4); c.lineTo(-L / 2 - 16 - Math.random() * 8, 0); c.lineTo(-L / 2, 4); c.fill();
      }
      c.fillStyle = LC.shade(col, -0.15);
      c.beginPath(); c.moveTo(L * 0.1, 0); c.lineTo(-L * 0.25, -W / 2); c.lineTo(-L * 0.36, -W / 2); c.lineTo(-L * 0.2, 0); c.lineTo(-L * 0.36, W / 2); c.lineTo(-L * 0.25, W / 2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(-L * 0.36, 0); c.lineTo(-L / 2, -W / 4); c.lineTo(-L / 2 + 4, 0); c.lineTo(-L / 2, W / 4); c.closePath(); c.fill();
      c.fillStyle = col; c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(L * 0.2, -5); c.lineTo(-L / 2 + 2, -5); c.lineTo(-L / 2 + 2, 5); c.lineTo(L * 0.2, 5); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = '#38bdf8'; c.beginPath(); c.ellipse(L * 0.22, 0, 8, 3, 0, 0, 7); c.fill();
      c.fillStyle = '#1c1917'; c.fillRect(-L * 0.18, -W / 2 + 4, 10, 3); c.fillRect(-L * 0.18, W / 2 - 7, 10, 3);
      if (o && o.smoke) { /* trail drawn by the air show */ }
    } else if (d.mil === 'boat') {
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.moveTo(-L / 2, -W / 2); c.lineTo(-L / 2 - 30, -W / 2 - 10); c.lineTo(-L / 2 - 30, W / 2 + 10); c.lineTo(-L / 2, W / 2); c.fill();
      c.fillStyle = col; c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(L * 0.2, -W / 2); c.lineTo(-L / 2, -W / 2); c.lineTo(-L / 2, W / 2); c.lineTo(L * 0.2, W / 2); c.closePath(); c.fill();
      c.fillStyle = '#1c1917'; c.fillRect(-L * 0.2, -W / 2 + 5, L * 0.3, W - 10);
      c.fillStyle = '#292524'; c.fillRect(L * 0.1, -2, 20, 4);
      c.fillStyle = '#ef4444'; c.beginPath(); c.arc(-L * 0.35, 0, 4, 0, 7); c.fill();
    }
    c.restore();
  };

  // ---------------- effects: shots and explosions ----------------
  const shots = [], booms = [], smoke = [];
  LC.Army = {};
  const Army = LC.Army;
  Army.shots = shots;
  function boom(x, y, size) {
    booms.push({ x, y, t: 0, size: size || 60 });
    for (let i = 0; i < 6; i++) smoke.push({ x: x + (Math.random() - 0.5) * size * 0.6, y: y + (Math.random() - 0.5) * size * 0.6, t: 0, life: 1.6 + Math.random(), r: size * (0.25 + Math.random() * 0.25), c: 'rgba(60,60,60,' });
    if (Army.onBoom) Army.onBoom(x, y, size);
  }
  Army.boom = boom;
  // a shot from (x,y) toward (tx,ty); mine = this player fired it (it can damage things)
  Army.fire = function (x, y, tx, ty, w, mine, obj) {
    const W = LC.WEAPONS[w], a = Math.atan2(ty - y, tx - x), d = Math.min(W.range, Math.hypot(tx - x, ty - y));
    shots.push({ x, y, a, w, life: d / W.sp + (obj ? 0.8 : 0), mine, obj: obj || null, trail: [] });
  };
  // a guided shot: steer toward its target; mine shots blow up next to anything they can hurt
  function guide(s, W, st) {
    const o = s.obj;
    if (o && !o.dead && o.alive !== false) {
      let da = Math.atan2(o.y - s.y, o.x - s.x) - s.a;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const turn = (s.w === 'shell' ? 2.5 : 6) * st;
      s.a += Math.max(-turn, Math.min(turn, da));
    }
    if (!s.mine) return false;
    const near = (x, y, r) => Math.hypot(x - s.x, y - s.y) < r;
    if (war) for (const e of war.units) if (!e.dead && near(e.x, e.y, 34)) return true;
    for (const tg of targets) if (tg.alive && near(tg.x, tg.y, 26)) return true;
    return false;
  }
  // the best thing to aim at: enemies first, then range targets, inside a cone in front
  Army.aim = function (x, y, a, w) {
    const W = LC.WEAPONS[w];
    let best = null, bs = 1e9;
    const consider = (o, kind) => {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d > W.range || d < 30) return;
      let da = Math.atan2(o.y - y, o.x - x) - a;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      if (Math.abs(da) > 0.75) return;
      const s = d * (1 + Math.abs(da) * 2) * (kind === 'e' ? 0.6 : 1);
      if (s < bs) { bs = s; best = o; }
    };
    if (war) for (const e of war.units) if (!e.dead) consider(e, 'e');
    for (const tg of targets) if (tg.alive) consider(tg, 't');
    if (best) return { x: best.x, y: best.y, lock: true, obj: best };
    return { x: x + Math.cos(a) * W.range, y: y + Math.sin(a) * W.range, lock: false };
  };
  Army.canFire = (x, y) => (x > BX0 && x < BX1 && y > BY0 && y < BY1) || !!(war && Date.now() < war.until);

  function impact(s) {
    const W = LC.WEAPONS[s.w];
    boom(s.x, s.y, W.r);
    if (s.enemy && Army.onEnemyHit) Army.onEnemyHit(s.x, s.y, W.r);
    if (!s.mine) return;
    for (const tg of targets) if (tg.alive && Math.hypot(tg.x - s.x, tg.y - s.y) < W.r + 18) {
      tg.alive = false; tg.back = performance.now() + 9000;
      if (Army.onKill) Army.onKill({ kind: 'target' });
    }
    if (war) for (const e of war.units) if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < W.r + 24) {
      e.hp -= W.dmg; e.hit = performance.now();
      if (e.hp <= 0) { killUnit(e.i, true); }
    }
  }

  // ---------------- firing range targets ----------------
  const targets = [];
  {
    const r = LC.rng(99);
    for (let i = 0; i < 14; i++) targets.push({ x: RANGE.x0 + 260 + r() * (RANGE.x1 - RANGE.x0 - 520), y: RANGE.y0 + 260 + r() * (RANGE.y1 - RANGE.y0 - 360), kind: i % 3, alive: true, back: 0 });
  }
  Army.targets = targets;

  // ---------------- soldiers on the base (AI) ----------------
  const NAMES = ['سالم', 'فهد', 'ناصر', 'تركي', 'بندر', 'ماجد', 'عبدالله', 'حمد', 'خالد', 'سعد', 'راشد', 'مشاري', 'يوسف', 'عمر', 'زياد', 'هزاع'];
  const FAM = ['الشمري', 'العتيبي', 'المطيري', 'الدوسري', 'القحطاني', 'الحربي', 'الزهراني', 'الغامدي'];
  const SR = ['جندي', 'جندي أول', 'عريف', 'رقيب', 'رقيب أول', 'ملازم'];
  const TRAITS = ['منضبط وجدي، يحب النظام', 'مرح ويحب يمزح مع زملاءه', 'فخور بخدمة وطنه', 'يحب الدبابات ويتكلم عنها كثير', 'يحلم يصير طيار مقاتل', 'تعبان من التدريب بس ما يشتكي', 'حكيم وهادي، خدم سنين طويلة', 'متحمس ويحب المغامرة'];
  const soldiers = [];
  {
    const r = LC.rng(321);
    const mk = (role, title, extra) => {
      const i = soldiers.length;
      soldiers.push(Object.assign({ id: i, role, name: NAMES[(r() * NAMES.length) | 0] + ' ' + FAM[(r() * FAM.length) | 0], title: title || SR[(r() * 4) | 0],
        age: 19 + ((r() * 25) | 0), skin: [0, 2, 4, 6, 9, 10][(r() * 6) | 0], persona: TRAITS[i % TRAITS.length], x: 0, y: 0, a: Math.PI / 2, walk: 0, bubble: null, bubbleT: 0, sayT: 4 + r() * 14 }, extra || {}));
    };
    mk('guard', 'حارس البوابة', { hx: GX0 - 30, hy: BY0 + 50 }); mk('guard', 'حارس البوابة', { hx: GX1 + 30, hy: BY0 + 50 });
    for (let k = 0; k < 8; k++) mk('march', null, { k });
    mk('post', 'ضابط مناوب', { hx: BX0 + 360, hy: BY0 + 470 }); mk('post', 'مسؤول المستودع', { hx: BX0 + 1200, hy: BY0 + 430 });
    mk('post', 'مدرّب الرماية', { hx: BX0 + 1700, hy: BY0 + 1480 }); mk('post', 'فني طائرات', { hx: BX0 + 2120, hy: BY0 + 480 });
    mk('post', 'طيار', { hx: BX0 + 2380, hy: BY0 + 480 }); mk('post', 'مراقب البرج', { hx: BX0 + 2660, hy: BY0 + 850 });
  }
  Army.soldiers = soldiers;
  const LINES = {
    guard: ['البوابة مؤمّنة ✋', 'ممنوع الدخول إلا للعسكريين!', 'الهوية لو سمحت'],
    march: ['يمين… يسار… 🥁', 'واحد! اثنين!', 'الله… الوطن… 🇸🇦'],
    post: ['جاهزين للأوامر ⭐', 'التدريب اليوم شديد', 'ودي أطير بالمقاتلة ✈️', 'الدبابة الجديدة وحش 💪'],
  };
  function updateSoldiers(dt, nowMs, fx, fy) {
    const t = nowMs / 1000, tp = performance.now();
    const px0 = PARADE.x0 + 40, py0 = PARADE.y0 + 40, pw = PARADE.x1 - PARADE.x0 - 80, ph = PARADE.y1 - PARADE.y0 - 80, per = 2 * (pw + ph);
    for (const s of soldiers) {
      if (s.role === 'march') {
        let d = ((t * 38 - (s.k % 4) * 26 - Math.floor(s.k / 4) * 0) % per + per) % per;
        let x, y, a;
        if (d < pw) { x = px0 + d; y = py0; a = 0; } else if ((d -= pw) < ph) { x = px0 + pw; y = py0 + d; a = Math.PI / 2; }
        else if ((d -= ph) < pw) { x = px0 + pw - d; y = py0 + ph; a = Math.PI; } else { d -= pw; x = px0; y = py0 + ph - d; a = -Math.PI / 2; }
        const side = s.k < 4 ? -14 : 14;
        s.x = x + Math.cos(a + Math.PI / 2) * side; s.y = y + Math.sin(a + Math.PI / 2) * side; s.a = a; s.walk = t * 38 * 0.09; s.moving = true;
      } else {
        s.x = s.hx; s.y = s.hy;
        if (Math.hypot(fx - s.x, fy - s.y) < 160) s.a += (Math.atan2(fy - s.y, fx - s.x) - s.a) * Math.min(1, dt * 4);
      }
      s.sayT -= dt;
      if (s.sayT <= 0) { s.sayT = 9 + Math.random() * 12; if (Math.hypot(fx - s.x, fy - s.y) < 520) { const L = LINES[s.role]; s.bubble = L[(Math.random() * L.length) | 0]; s.bubbleT = tp; } }
    }
  }

  // ---------------- war: enemy attack on the city ----------------
  let war = null;
  Army.war = () => war;
  Army.startWar = function (seed, t0, until) {
    const r = LC.rng(seed | 0);
    const units = [];
    const add = (type, sx, sy, ex, ey, sp, hp) => units.push({ i: units.length, type, sx, sy, ex, ey, sp, hp, dead: false, x: sx, y: sy, a: Math.atan2(ey - sy, ex - sx), fireT: 2 + r() * 4, hit: 0 });
    // boats from the sea toward the beach
    for (let k = 0; k < 6; k++) {
      const side = k % 3, f = 0.15 + r() * 0.7;
      if (side === 0) add('e_boat', -900, MW * f, -70, MW * f, 70, 2);
      else if (side === 1) add('e_boat', MW + 900, MW * f, MW + 70, MW * f, 70, 2);
      else add('e_boat', MW * f, -900, MW * f, -70, 70, 2);
    }
    // tanks rolling in along the roads from the edges
    for (let k = 0; k < 5; k++) {
      const road = 1 + ((r() * (LC.N - 1)) | 0), c = road * LC.P + LC.R / 2 + 24;
      if (k % 2) add('tank', -60, c, 900 + r() * 1200, c, 45, 3);
      else add('tank', c, -60, c, 900 + r() * 1200, 45, 3);
    }
    // helicopters circling over the city
    for (let k = 0; k < 5; k++) {
      const cx = MW * (0.2 + r() * 0.6), cy = MW * (0.2 + r() * 0.6);
      add('heli', cx, cy, cx, cy, 0, 2);
      units[units.length - 1].orbit = { cx, cy, rad: 300 + r() * 300, w: (r() < 0.5 ? -1 : 1) * (0.18 + r() * 0.1), ph: r() * 6.28 };
    }
    war = { seed, t0, until, units, left: units.length };
  };
  function killUnit(i, mine) {
    if (!war) return;
    const e = war.units[i];
    if (!e || e.dead) return;
    e.dead = true; war.left--;
    boom(e.x, e.y, 110);
    if (mine && Army.onKill) Army.onKill({ kind: 'enemy', i, type: e.type });
    if (war.left <= 0 && Army.onWarWon) Army.onWarWon();
  }
  Army.killUnit = (i) => killUnit(i, false);
  Army.endWar = function () { war = null; };
  function updateWar(dt, nowMs, fx, fy) {
    if (!war) return;
    if (nowMs > war.until) { if (Army.onWarOver) Army.onWarOver(); war = null; return; }
    const el = (nowMs - war.t0) / 1000;
    for (const e of war.units) {
      if (e.dead) continue;
      if (e.orbit) {
        const o = e.orbit, ang = o.ph + el * o.w;
        const nx = o.cx + Math.cos(ang) * o.rad, ny = o.cy + Math.sin(ang) * o.rad;
        e.a = Math.atan2(ny - e.y, nx - e.x) || e.a; e.x = nx; e.y = ny;
      } else {
        const len = Math.hypot(e.ex - e.sx, e.ey - e.sy), f = Math.min(1, (el * e.sp) / len);
        e.x = e.sx + (e.ex - e.sx) * f; e.y = e.sy + (e.ey - e.sy) * f;
        e.moving = f < 1;
      }
      // enemy fire near the local player (visual, and it scratches vehicles)
      e.fireT -= dt;
      const d = Math.hypot(fx - e.x, fy - e.y);
      if (e.fireT <= 0) {
        e.fireT = 2.5 + Math.random() * 3.5;
        if (d < 950) {
          const tx = fx + (Math.random() - 0.5) * 320, ty = fy + (Math.random() - 0.5) * 320;
          e.ta = Math.atan2(ty - e.y, tx - e.x);
          shots.push({ x: e.x, y: e.y, a: e.ta, w: e.type === 'heli' ? 'rocket' : 'shell', life: Math.hypot(tx - e.x, ty - e.y) / 650, mine: false, enemy: true, trail: [] });
        }
      }
    }
  }

  // ---------------- air show ----------------
  let show = null;
  Army.startAirshow = function (t0) { show = { t0 }; };
  function showJets(nowMs) {
    if (!show) return [];
    const el = (nowMs - show.t0) / 1000;
    if (el > 46) { show = null; return []; }
    const out = [], pass = el < 23 ? 0 : 1, k = (el % 23) / 23;
    const sx = pass ? MW + 1200 : -1200, ex = pass ? -1200 : MW + 1200, sy = pass ? MW * 0.75 : MW * 0.25, ey = pass ? MW * 0.25 : MW * 0.75;
    const a = Math.atan2(ey - sy, ex - sx);
    const lx = sx + (ex - sx) * k, ly = sy + (ey - sy) * k;
    const colors = ['#16a34a', '#f8fafc', '#16a34a', '#f8fafc', '#16a34a'];
    for (let j = 0; j < 5; j++) {
      const row = Math.ceil(j / 2), side = j === 0 ? 0 : j % 2 ? -1 : 1;
      const back = row * 70, lat = side * row * 60;
      out.push({ x: lx - Math.cos(a) * back + Math.cos(a + Math.PI / 2) * lat, y: ly - Math.sin(a) * back + Math.sin(a + Math.PI / 2) * lat, a, c: colors[j] });
    }
    return out;
  }

  // ---------------- update and draw ----------------
  Army.update = function (dt, nowMs, fx, fy) {
    const tp = performance.now();
    for (const tg of targets) if (!tg.alive && tp > tg.back) tg.alive = true;
    updateSoldiers(dt, nowMs, fx, fy);
    updateWar(dt, nowMs, fx, fy);
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i], W = LC.WEAPONS[s.w];
      s.trail.push([s.x, s.y]); if (s.trail.length > 8) s.trail.shift();
      const st = Math.min(dt, s.life);
      const hit = guide(s, W, st);
      s.x += Math.cos(s.a) * W.sp * st; s.y += Math.sin(s.a) * W.sp * st; s.life -= dt;
      if (hit || s.life <= 0) { shots.splice(i, 1); impact(s); }
    }
    for (let i = booms.length - 1; i >= 0; i--) { booms[i].t += dt; if (booms[i].t > 0.6) booms.splice(i, 1); }
    for (let i = smoke.length - 1; i >= 0; i--) { const p = smoke[i]; p.t += dt; p.r += dt * 8; if (p.t > p.life) smoke.splice(i, 1); }
    if (show) for (const j of showJets(nowMs)) smoke.push({ x: j.x - Math.cos(j.a) * 40, y: j.y - Math.sin(j.a) * 40, t: 0, life: 3.5, r: 9, c: j.c === '#f8fafc' ? 'rgba(248,250,252,' : 'rgba(22,163,74,' });
    if (smoke.length > 600) smoke.splice(0, smoke.length - 600);
  };
  Army.nearSoldier = function (x, y, r) { for (const s of soldiers) if (Math.hypot(s.x - x, s.y - y) < r) return s; return null; };

  Army.draw = function (c, t, vis, label, bubble) {
    for (const tg of targets) if (vis(tg.x, tg.y, 40)) {
      if (!tg.alive) { c.fillStyle = 'rgba(30,30,30,0.6)'; c.beginPath(); c.arc(tg.x, tg.y, 20, 0, 7); c.fill(); continue; }
      if (tg.kind === 0) { for (const [rad, col] of [[22, '#f8fafc'], [16, '#ef4444'], [10, '#f8fafc'], [5, '#ef4444']]) { c.fillStyle = col; c.beginPath(); c.arc(tg.x, tg.y, rad, 0, 7); c.fill(); } }
      else if (tg.kind === 1) LC.drawMil(c, tg.x, tg.y, 0.8, 'tank', { color: '#7c6f57', t });
      else { c.fillStyle = '#78716c'; c.fillRect(tg.x - 24, tg.y - 18, 48, 36); c.fillStyle = '#1c1917'; c.fillRect(tg.x - 14, tg.y - 4, 28, 8); }
    }
    for (const s of soldiers) if (vis(s.x, s.y, 30)) {
      LC.drawPerson(c, s.x, s.y, s.a, s.skin, s.moving ? s.walk : 0, 'army');
      if (label && s.role !== 'march') label(s.name.split(' ')[0], s.x, s.y - 22, '#d9f99d', 10);
      if (bubble && s.bubble && performance.now() - s.bubbleT < 4500) bubble(s.bubble, s.x, s.y - 34);
    }
    if (war) for (const e of war.units) if (!e.dead && e.type !== 'heli' && vis(e.x, e.y, 60)) {
      LC.drawMil(c, e.x, e.y, e.a, e.type, { color: e.type === 'tank' ? '#5b1a1a' : null, enemy: true, t, turret: e.ta });
      if (performance.now() - e.hit < 200) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(e.x, e.y, 30, 0, 7); c.fill(); }
    }
  };
  Army.drawAir = function (c, t, vis, label) {
    for (const p of smoke) if (vis(p.x, p.y, 40)) {
      c.fillStyle = p.c + (0.45 * (1 - p.t / p.life)).toFixed(3) + ')'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
    }
    for (const s of shots) {
      c.strokeStyle = s.enemy ? 'rgba(248,113,113,0.7)' : 'rgba(253,224,71,0.8)'; c.lineWidth = s.w === 'shell' ? 4 : 3;
      c.beginPath(); s.trail.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineTo(s.x, s.y); c.stroke();
      c.fillStyle = '#fff7ed'; c.beginPath(); c.arc(s.x, s.y, 3.5, 0, 7); c.fill();
    }
    for (const b of booms) if (vis(b.x, b.y, b.size * 2)) {
      const k = b.t / 0.6, r = b.size * (0.4 + k * 0.9);
      const g = c.createRadialGradient(b.x, b.y, 2, b.x, b.y, r);
      g.addColorStop(0, 'rgba(255,255,220,' + (1 - k) + ')'); g.addColorStop(0.35, 'rgba(251,146,60,' + (0.9 - k * 0.8) + ')'); g.addColorStop(1, 'rgba(127,29,29,0)');
      c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, r, 0, 7); c.fill();
    }
    if (war) for (const e of war.units) if (!e.dead && e.type === 'heli' && vis(e.x, e.y, 80)) {
      LC.drawMil(c, e.x, e.y, e.a, 'heli', { alt: 0.8, color: '#4a1d1d', enemy: true, t });
      if (label) label('☠️ عدو', e.x, e.y - 50, '#fca5a5', 11);
    }
    for (const j of showJets(Date.now())) if (vis(j.x, j.y, 100)) LC.drawMil(c, j.x, j.y, j.a, 'jet', { alt: 1, t, color: '#94a3b8' });
  };
  Army.warLabel = function (c, vis, label) {
    if (!war) return;
    for (const e of war.units) if (!e.dead && e.type !== 'heli' && vis(e.x, e.y, 60)) label('☠️ عدو', e.x, e.y - 40, '#fca5a5', 11);
  };
  Army.remoteShot = function (e) { Army.fire(e.x, e.y, e.tx, e.ty, e.w, false); };
})();
