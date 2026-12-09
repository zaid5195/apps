// The army's technology and weapons development centre: a walled compound south of the base,
// joined to it by a bridge through the base's south gate. Research is shared by the whole army
// (kept on the server) and makes every weapon stronger, unlocks new machines, and adds the iron dome.
// Also here: the heavier army equipment (heavy tank, howitzer, air defence, bomber, scout...).
(function () {
  'use strict';
  const LC = window.LC, MW = LC.MW, Army = LC.Army;
  const { BX0, BX1, BY1, WALL, SG0, SG1 } = LC.BASE_DIM;
  const TY0 = BY1 + 160, TY1 = TY0 + 1300, TX0 = BX0 + 1300, TX1 = BX1;
  LC.WORLD = TY1 + 200;
  const T = (x, y) => ({ x: BX0 + x, y: TY0 + y });
  const rect = (x0, y0, x1, y1, extra) => Object.assign({ x0: BX0 + x0, y0: TY0 + y0, x1: BX0 + x1, y1: TY0 + y1 }, extra || {});
  const GC = (SG0 + SG1) / 2;

  const LAB = rect(1380, 90, 2000, 450, { label: 'مختبر الأبحاث', emoji: '🔬', roof: '#1e3a5f', glass: true });
  const FACTORY = rect(2080, 90, 2640, 450, { label: 'مصنع الأسلحة المتقدمة', emoji: '🏭', roof: '#3f4652', saw: true });
  const buildings = [LAB, FACTORY];
  const YARD = rect(2080, 690, 2640, 860);
  const TEST = rect(1380, 930, 2640, 1240);
  const RUNWAY = rect(2960, 80, 3120, 1230);
  const SILOS = [T(1480, 770), T(1680, 770), T(1880, 770)];
  const DOME = T(2790, 1010), BATTERY = T(2790, 1180);
  const solids = buildings.slice();
  for (const s of SILOS) solids.push({ cx: s.x, cy: s.y, r: 52 });
  solids.push({ cx: DOME.x, cy: DOME.y, r: 66 }, { x0: BATTERY.x - 60, y0: BATTERY.y - 34, x1: BATTERY.x + 60, y1: BATTERY.y + 34 });

  const addPlace = (id, name, emoji, hint, p) => { const pl = { id, name, emoji, hint, x: p.x, y: p.y, r: 38 }; LC.places.push(pl); LC.placeById[id] = pl; };
  addPlace('techlab', 'مختبر الأبحاث', '🔬', 'تطوير الأسلحة وأبحاث الجيش', T(1690, 490));
  addPlace('techfactory', 'مصنع الأسلحة المتقدمة', '🏭', 'الأسلحة المطوّرة: الليزر والروبوت والشبح', T(2360, 490));
  for (let y = 60; y < 1250; y += 220) LC.lamps.push({ x: SG0 - 20, y: TY0 + y }, { x: SG1 + 20, y: TY0 + y });
  for (let x = 1400; x < 2900; x += 260) LC.lamps.push(T(x, 545), T(x, 655));

  // ---------------- where you are ----------------
  const inTech = (x, y) => x > TX0 && x < TX1 && y > TY0 && y < TY1;
  const onBridge = (x, y) => y >= BY1 - 4 && y <= TY0 + 4 && x > SG0 && x < SG1;
  const oldIn = LC.inBase;
  LC.inBase = (x, y) => oldIn(x, y) || inTech(x, y) || onBridge(x, y);
  LC.inTech = inTech;
  const oldRunway = LC.onRunway;
  LC.onRunway = (x, y) => oldRunway(x, y) || (x > RUNWAY.x0 - 30 && x < RUNWAY.x1 + 30 && y > RUNWAY.y0 && y < RUNWAY.y1);

  const outerHits = LC.hits;
  LC.hits = function (x, y, r) {
    if (y > BY1 - 10 && y < TY0 + WALL + 10 && x > SG0 - 90 && x < SG1 + 90) return x - r < SG0 || x + r > SG1;
    if (!(x > TX0 - 60 && x < TX1 + 60 && y > TY0 - 60 && y < TY1 + 60)) return outerHits(x, y, r);
    if (x - r < TX0 + WALL || x + r > TX1 - WALL || y + r > TY1 - WALL) return true;
    if (y - r < TY0 + WALL && !(x - r > SG0 && x + r < SG1)) return true;
    for (const s of solids) {
      if (s.r) { if ((x - s.cx) ** 2 + (y - s.cy) ** 2 < (r + s.r) ** 2) return true; continue; }
      const nx = Math.max(s.x0, Math.min(x, s.x1)), ny = Math.max(s.y0, Math.min(y, s.y1));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
    return false;
  };

  // ---------------- static drawing ----------------
  function label(c, text, x, y, fs) {
    c.font = 'bold ' + fs + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
    const tw = c.measureText(text).width + 24;
    c.fillStyle = 'rgba(15,23,42,0.85)'; LC.roundRect(c, x - tw / 2, y - fs * 0.85, tw, fs * 1.7, 10); c.fill();
    c.fillStyle = '#e0f2fe'; c.fillText(text, x, y + 1); c.direction = 'ltr';
  }
  function drawTechStatic(c, x0, y0, S) {
    if (x0 + S < TX0 - 200 || x0 > TX1 + 200 || y0 + S < BY1 - 100 || y0 > TY1 + 200) return;
    // bridge from the base
    c.fillStyle = '#6b7280'; c.fillRect(SG0 - 14, BY1, SG1 - SG0 + 28, TY0 - BY1);
    c.fillStyle = '#2f343b'; c.fillRect(SG0, BY1 - 10, SG1 - SG0, TY0 - BY1 + 20);
    c.fillStyle = '#22d3ee'; for (let y = BY1 + 10; y < TY0; y += 40) c.fillRect(GC - 2, y, 4, 20);
    c.fillStyle = '#374151'; for (let y = BY1 + 10; y < TY0; y += 60) { c.fillRect(SG0 - 14, y, 14, 8); c.fillRect(SG1, y, 14, 8); }
    // ground: clean concrete with a grid
    c.fillStyle = '#9aa5b1'; c.fillRect(TX0 - 40, TY0 - 40, TX1 - TX0 + 80, TY1 - TY0 + 80);
    c.fillStyle = '#c8d0d9'; c.fillRect(TX0, TY0, TX1 - TX0, TY1 - TY0);
    c.strokeStyle = 'rgba(71,85,105,0.18)'; c.lineWidth = 2; c.beginPath();
    for (let x = TX0; x < TX1; x += 80) { c.moveTo(x, TY0); c.lineTo(x, TY1); }
    for (let y = TY0; y < TY1; y += 80) { c.moveTo(TX0, y); c.lineTo(TX1, y); }
    c.stroke();
    // roads
    c.fillStyle = '#2f343b';
    c.fillRect(SG0, TY0, SG1 - SG0, 900); c.fillRect(TX0 + 40, TY0 + 560, SG1 - TX0 - 40, 80); c.fillRect(SG1, TY0 + 600, RUNWAY.x0 - SG1, 60);
    c.fillStyle = 'rgba(34,211,238,0.75)';
    for (let y = TY0 + 20; y < TY0 + 880; y += 50) c.fillRect(GC - 2, y, 4, 24);
    for (let x = TX0 + 60; x < SG0; x += 50) c.fillRect(x, TY0 + 598, 24, 4);
    // yard where the new machines come out
    c.fillStyle = '#4b5563'; c.fillRect(YARD.x0, YARD.y0, YARD.x1 - YARD.x0, YARD.y1 - YARD.y0);
    c.strokeStyle = 'rgba(34,211,238,0.8)'; c.lineWidth = 2;
    for (let x = YARD.x0 + 20; x < YARD.x1 - 100; x += 130) c.strokeRect(x, YARD.y0 + 20, 110, YARD.y1 - YARD.y0 - 40);
    // test ground
    c.fillStyle = '#c9b27c'; c.fillRect(TEST.x0, TEST.y0, TEST.x1 - TEST.x0, TEST.y1 - TEST.y0);
    const r = LC.rng(777);
    for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(60,40,20,' + (0.15 + r() * 0.2).toFixed(2) + ')'; c.beginPath(); c.ellipse(TEST.x0 + 40 + r() * (TEST.x1 - TEST.x0 - 80), TEST.y0 + 60 + r() * (TEST.y1 - TEST.y0 - 100), 20 + r() * 30, 12 + r() * 18, r() * 3, 0, 7); c.fill(); }
    c.strokeStyle = '#ef4444'; c.setLineDash([18, 12]); c.lineWidth = 4; c.strokeRect(TEST.x0, TEST.y0, TEST.x1 - TEST.x0, TEST.y1 - TEST.y0); c.setLineDash([]);
    c.fillStyle = '#7f1d1d'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('💥 ميدان اختبار الأسلحة', (TEST.x0 + TEST.x1) / 2, TEST.y0 + 36);
    // test runway
    c.fillStyle = '#23272e'; c.fillRect(RUNWAY.x0, RUNWAY.y0, RUNWAY.x1 - RUNWAY.x0, RUNWAY.y1 - RUNWAY.y0);
    c.fillStyle = '#f8fafc'; for (let y = RUNWAY.y0 + 140; y < RUNWAY.y1 - 140; y += 90) c.fillRect((RUNWAY.x0 + RUNWAY.x1) / 2 - 3, y, 6, 50);
    c.fillStyle = '#22d3ee'; for (let y = RUNWAY.y0; y < RUNWAY.y1; y += 60) { c.fillRect(RUNWAY.x0 - 8, y, 5, 5); c.fillRect(RUNWAY.x1 + 3, y, 5, 5); }
    c.save(); c.translate((RUNWAY.x0 + RUNWAY.x1) / 2, (RUNWAY.y0 + RUNWAY.y1) / 2); c.rotate(-Math.PI / 2);
    c.fillStyle = 'rgba(34,211,238,0.85)'; c.font = 'bold 34px sans-serif'; c.fillText('مدرج الطائرات التجريبية', 0, 0); c.restore();
    // missile silos
    for (const s of SILOS) {
      c.fillStyle = '#1f2937'; c.beginPath(); c.arc(s.x, s.y, 52, 0, 7); c.fill();
      for (let k = 0; k < 16; k++) { c.fillStyle = k % 2 ? '#facc15' : '#111827'; c.beginPath(); c.arc(s.x, s.y, 52, (k / 16) * 6.283, ((k + 1) / 16) * 6.283); c.arc(s.x, s.y, 44, ((k + 1) / 16) * 6.283, (k / 16) * 6.283, true); c.fill(); }
      c.fillStyle = '#475569'; c.beginPath(); c.arc(s.x, s.y, 40, 0, 7); c.fill();
      c.strokeStyle = '#1e293b'; c.lineWidth = 3; c.beginPath(); c.moveTo(s.x - 40, s.y); c.lineTo(s.x + 40, s.y); c.stroke();
    }
    c.fillStyle = '#0f172a'; c.font = 'bold 22px sans-serif'; c.fillText('☢️ صوامع الصواريخ', SILOS[1].x, SILOS[1].y + 82);
    // radar dome
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(DOME.x + 10, DOME.y + 10, 66, 0, 7); c.fill();
    c.fillStyle = '#f1f5f9'; c.beginPath(); c.arc(DOME.x, DOME.y, 66, 0, 7); c.fill();
    c.strokeStyle = '#cbd5e1'; c.lineWidth = 2;
    for (let k = -2; k <= 2; k++) { c.beginPath(); c.ellipse(DOME.x, DOME.y, Math.abs(k) * 16 + 2, 66, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(DOME.x - 64, DOME.y + k * 24); c.lineTo(DOME.x + 64, DOME.y + k * 24); c.stroke(); }
    // walls with a cyan light strip
    c.fillStyle = '#334155';
    c.fillRect(TX0, TY0, SG0 - TX0, WALL); c.fillRect(SG1, TY0, TX1 - SG1, WALL);
    c.fillRect(TX0, TY1 - WALL, TX1 - TX0, WALL); c.fillRect(TX0, TY0, WALL, TY1 - TY0); c.fillRect(TX1 - WALL, TY0, WALL, TY1 - TY0);
    c.fillStyle = 'rgba(34,211,238,0.9)';
    c.fillRect(TX0, TY0 + 10, SG0 - TX0, 3); c.fillRect(SG1, TY0 + 10, TX1 - SG1, 3); c.fillRect(TX0, TY1 - 13, TX1 - TX0, 3);
    c.fillRect(TX0 + 10, TY0, 3, TY1 - TY0); c.fillRect(TX1 - 13, TY0, 3, TY1 - TY0);
    for (const [tx, ty] of [[TX0, TY0], [TX1 - 50, TY0], [TX0, TY1 - 50], [TX1 - 50, TY1 - 50], [SG0 - 60, TY0 - 14], [SG1 + 10, TY0 - 14]]) {
      c.fillStyle = '#1e293b'; c.fillRect(tx, ty, 50, 50); c.fillStyle = '#0e7490'; c.fillRect(tx + 8, ty + 8, 34, 34); c.fillStyle = '#67e8f9'; c.fillRect(tx + 20, ty + 20, 10, 10);
    }
    c.fillStyle = '#22d3ee'; for (let x = SG0; x < SG1; x += 24) c.fillRect(x, TY0 + 6, 12, 6);
    c.fillStyle = 'rgba(8,47,73,0.9)'; LC.roundRect(c, GC - 330, TY0 - 120, 660, 62, 12); c.fill();
    c.strokeStyle = '#22d3ee'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#a5f3fc'; c.font = 'bold 28px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
    c.fillText('🔬 مركز التكنولوجيا وتطوير الأسلحة', GC, TY0 - 88); c.direction = 'ltr';
    // buildings
    for (const b of buildings) {
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(b.x0 + 12, b.y0 + 12, w, h);
      c.fillStyle = LC.shade(b.roof, -0.25); c.fillRect(b.x0, b.y0, w, h);
      c.fillStyle = b.roof; c.fillRect(b.x0 + 6, b.y0 + 6, w - 12, h - 12);
      if (b.glass) {
        for (let x = b.x0 + 16; x < b.x1 - 30; x += 46) for (let y = b.y0 + 16; y < b.y1 - 30; y += 46) {
          c.fillStyle = ((x + y) / 46) % 3 < 1 ? 'rgba(125,211,252,0.55)' : 'rgba(56,189,248,0.35)'; c.fillRect(x, y, 40, 40);
        }
      } else if (b.saw) {
        c.fillStyle = 'rgba(0,0,0,0.25)';
        for (let x = b.x0 + 12; x < b.x1 - 30; x += 40) { c.beginPath(); c.moveTo(x, b.y0 + 8); c.lineTo(x + 30, b.y0 + 8); c.lineTo(x + 30, b.y1 - 8); c.closePath(); c.fill(); }
        c.fillStyle = '#facc15'; c.fillRect(b.x0 + 40, b.y1 - 8, w - 80, 8);
      }
      label(c, b.emoji + ' ' + b.label, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 26);
    }
    // solar panels between the silos and the road
    for (let x = TX0 + 60; x < TX0 + 640; x += 64) { c.fillStyle = '#1e3a8a'; c.fillRect(x, TY0 + 680, 56, 30); c.strokeStyle = 'rgba(191,219,254,0.6)'; c.lineWidth = 1; c.strokeRect(x, TY0 + 680, 56, 30); }
  }
  LC.chunkDrawers.push(drawTechStatic);
  LC.EXTRA_BUILDINGS.push(Object.assign({}, LAB, { h: 95, wall: '#bae6fd', glass: true }), Object.assign({}, FACTORY, { h: 75, wall: '#94a3b8' }));
  LC.WALLS.push({ x0: TX0, y0: TY0, x1: SG0, y1: TY0 + WALL, c: '#334155' }, { x0: SG1, y0: TY0, x1: TX1, y1: TY0 + WALL, c: '#334155' }, { x0: TX0, y0: TY1 - WALL, x1: TX1, y1: TY1, c: '#334155' },
    { x0: TX0, y0: TY0, x1: TX0 + WALL, y1: TY1, c: '#334155' }, { x0: TX1 - WALL, y0: TY0, x1: TX1, y1: TY1, c: '#334155' });
  LC.mapDrawers.push(function (c, s) {
    c.fillStyle = '#6b7280'; c.fillRect(SG0 * s, BY1 * s, (SG1 - SG0) * s, (TY0 - BY1) * s);
    c.fillStyle = '#c8d0d9'; c.fillRect(TX0 * s, TY0 * s, (TX1 - TX0) * s, (TY1 - TY0) * s);
    c.fillStyle = '#1e3a5f'; for (const b of buildings) c.fillRect(b.x0 * s, b.y0 * s, (b.x1 - b.x0) * s, (b.y1 - b.y0) * s);
    c.fillStyle = '#23272e'; c.fillRect(RUNWAY.x0 * s, RUNWAY.y0 * s, (RUNWAY.x1 - RUNWAY.x0) * s, (RUNWAY.y1 - RUNWAY.y0) * s);
    c.strokeStyle = '#22d3ee'; c.lineWidth = 2; c.strokeRect(TX0 * s, TY0 * s, (TX1 - TX0) * s, (TY1 - TY0) * s);
  });

  // targets on the test ground and the people who work here
  {
    const r = LC.rng(2024);
    for (let i = 0; i < 9; i++) Army.targets.push({ x: TEST.x0 + 120 + r() * (TEST.x1 - TEST.x0 - 240), y: TEST.y0 + 110 + r() * (TEST.y1 - TEST.y0 - 170), kind: 1 + (i % 2), alive: true, back: 0 });
    Army.addSoldier('guard', 'حارس مركز التكنولوجيا', { hx: SG0 - 30, hy: TY0 + 50 });
    Army.addSoldier('guard', 'حارس مركز التكنولوجيا', { hx: SG1 + 30, hy: TY0 + 50 });
    Army.addSoldier('sci', 'عالمة فيزياء', { hx: LAB.x0 + 200, hy: LAB.y1 + 40, look: 'medic' });
    Army.addSoldier('sci', 'مهندس أسلحة', { hx: LAB.x0 + 480, hy: LAB.y1 + 40, look: 'medic' });
    Army.addSoldier('sci', 'خبير الصواريخ', { hx: SILOS[2].x + 90, hy: SILOS[2].y, look: 'medic' });
    Army.addSoldier('sci', 'مهندس روبوتات', { hx: FACTORY.x0 + 140, hy: FACTORY.y1 + 40, look: 'mechanic' });
    Army.addSoldier('post', 'ضابط مركز التكنولوجيا', { hx: FACTORY.x1 - 120, hy: FACTORY.y1 + 40 });
  }

  // ---------------- the new equipment ----------------
  const M = (o) => Object.assign({ job: 'army' }, o);
  Object.assign(LC.VEH, {
    scout: M({ name: 'مركبة استطلاع سريعة', emoji: '🏎️', color: '#65704a', L: 52, Wd: 28, max: 265, acc: 240, turn: 2.9, mil: 'scout', weapon: 'mg', rank: 0 }),
    howitzer: M({ name: 'مدفع هاوتزر ذاتي الحركة', emoji: '💣', color: '#5b6236', L: 82, Wd: 40, max: 105, acc: 80, turn: 1.6, mil: 'howitzer', weapon: 'artillery', rank: 2 }),
    sam: M({ name: 'منظومة دفاع جوي', emoji: '📡', color: '#4b5320', L: 78, Wd: 34, max: 125, acc: 95, turn: 1.8, mil: 'sam', weapon: 'sam', rank: 2 }),
    heavy_tank: M({ name: 'دبابة ثقيلة', emoji: '⚔️', color: '#3f4a2a', L: 86, Wd: 48, max: 100, acc: 75, turn: 1.5, mil: 'heavy', weapon: 'heavy', rank: 3 }),
    bomber: M({ name: 'قاذفة استراتيجية', emoji: '🛩️', color: '#475569', L: 98, Wd: 92, max: 430, acc: 120, turn: 1.1, mil: 'bomber', air: 'jet', weapon: 'bomb', rank: 4 }),
    laser_tank: M({ name: 'دبابة الليزر', emoji: '⚡', color: '#334155', L: 76, Wd: 44, max: 130, acc: 100, turn: 1.9, mil: 'laser', weapon: 'laser', rank: 1, tech: 'laser' }),
    mech: M({ name: 'روبوت قتالي', emoji: '🤖', color: '#475569', L: 52, Wd: 56, max: 120, acc: 140, turn: 3.0, mil: 'mech', weapon: 'minigun', rank: 1, tech: 'mech' }),
    hyper: M({ name: 'منصة صواريخ فرط صوتية', emoji: '☄️', color: '#1f2937', L: 98, Wd: 36, max: 95, acc: 70, turn: 1.4, mil: 'hyper', weapon: 'hyper', rank: 3, tech: 'hyper' }),
    stealth: M({ name: 'مقاتلة شبح', emoji: '🦇', color: '#1e293b', L: 80, Wd: 62, max: 640, acc: 220, turn: 1.9, mil: 'stealth', air: 'jet', weapon: 'missile2', rank: 3, tech: 'stealth' }),
  });
  Object.assign(LC.WEAPONS, {
    artillery: { name: 'قذائف مدفعية', sp: 650, range: 1700, cd: 2.2, dmg: 3, r: 95, width: 5 },
    sam: { name: 'صواريخ أرض-جو', sp: 1300, range: 1600, cd: 1.1, dmg: 3, r: 50, color: 'rgba(186,230,253,0.95)' },
    heavy: { name: 'قذيفة ثقيلة', sp: 800, range: 900, cd: 1.6, dmg: 3.2, r: 85, width: 5 },
    bomb: { name: 'قنابل', sp: 320, range: 300, cd: 1.8, dmg: 3, r: 100, multi: 5, color: 'rgba(148,163,184,0.7)' },
    laser: { name: 'شعاع ليزر', sp: 4200, range: 950, cd: 0.22, dmg: 0.9, r: 22, color: 'rgba(34,211,238,0.95)', width: 6 },
    minigun: { name: 'رشاش دوّار', sp: 1300, range: 620, cd: 0.06, dmg: 0.3, r: 14, color: 'rgba(254,240,138,0.9)', width: 2 },
    hyper: { name: 'صاروخ فرط صوتي', sp: 2400, range: 2800, cd: 4.5, dmg: 8, r: 160, color: 'rgba(244,114,182,0.95)', width: 6 },
    missile2: { name: 'صواريخ موجهة مزدوجة', sp: 1100, range: 1400, cd: 0.8, dmg: 2.4, r: 64, multi: 2 },
  });
  LC.ARMY_GROUND = ['scout', 'army_jeep', 'army_truck', 'apc', 'tank', 'howitzer', 'sam', 'launcher', 'heavy_tank'];
  LC.ARMY_AIR = ['drone', 'heli', 'jet', 'bomber'];
  LC.ARMY_TECH = ['laser_tank', 'mech', 'hyper', 'stealth'];
  const oldSpawn = LC.spawnMil;
  LC.spawnMil = function (type) {
    const v = LC.VEH[type];
    if (v.tech && v.air) return { x: (RUNWAY.x0 + RUNWAY.x1) / 2, y: RUNWAY.y1 - 80, a: -Math.PI / 2 };
    if (v.tech) return { x: YARD.x0 + 80 + Math.random() * (YARD.x1 - YARD.x0 - 160), y: YARD.y0 + 85, a: 0 };
    return oldSpawn(type);
  };

  // ---------------- drawing the new machines ----------------
  const rr = (c, x, y, w, h, r) => LC.roundRect(c, x, y, w, h, r);
  const NEW = { scout: 1, howitzer: 1, sam: 1, heavy: 1, bomber: 1, laser: 1, mech: 1, hyper: 1, stealth: 1 };
  const oldDraw = LC.drawMil;
  function tracks(c, L, W) {
    c.fillStyle = '#1c1917'; c.fillRect(-L / 2, -W / 2, L, 10); c.fillRect(-L / 2, W / 2 - 10, L, 10);
    c.fillStyle = '#44403c'; for (let k = -L / 2 + 3; k < L / 2; k += 7) { c.fillRect(k, -W / 2 + 1, 3, 8); c.fillRect(k, W / 2 - 9, 3, 8); }
  }
  function wheels(c, L, W, xs) { c.fillStyle = '#0b0b0b'; for (const wx of xs) for (const wy of [-W / 2 - 2, W / 2 - 3]) { rr(c, wx - 7, wy, 14, 5, 2); c.fill(); } }
  function star(c, x, y) { c.fillStyle = '#facc15'; c.font = '9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', x, y); }
  LC.drawMil = function (c, x, y, a, type, o) {
    const d = LC.VEH[type];
    if (!d || !NEW[d.mil]) return oldDraw(c, x, y, a, type, o);
    const L = d.L, W = d.Wd, alt = (o && o.alt) || 0, t = (o && o.t) || performance.now() / 1000, col = (o && o.color) || d.color;
    const tur = (o && o.turret != null ? o.turret : a) - a;
    c.save();
    const sh = alt * 46;
    c.save(); c.translate(x + 4 + sh, y + 5 + sh); c.rotate(a); c.globalAlpha = 0.32 - alt * 0.12; c.fillStyle = '#000';
    if (d.mil === 'bomber' || d.mil === 'stealth') { c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(-L / 2, -W / 2); c.lineTo(-L * 0.3, 0); c.lineTo(-L / 2, W / 2); c.closePath(); c.fill(); }
    else if (d.mil === 'mech') { c.beginPath(); c.arc(0, 0, W / 2, 0, 7); c.fill(); }
    else { rr(c, -L / 2, -W / 2, L, W, 6); c.fill(); }
    c.restore();
    c.translate(x, y); const sc = 1 + alt * 0.25; c.scale(sc, sc); c.rotate(a);
    if (d.mil === 'scout') {
      wheels(c, L, W, [L * 0.3, -L * 0.3]);
      c.fillStyle = col; c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(L / 2 - 10, -W / 2); c.lineTo(-L / 2, -W / 2); c.lineTo(-L / 2, W / 2); c.lineTo(L / 2 - 10, W / 2); c.closePath(); c.fill();
      c.strokeStyle = '#1c1917'; c.lineWidth = 2; c.strokeRect(-L * 0.3, -W / 2 + 3, L * 0.45, W - 6);
      c.fillStyle = '#292524'; c.beginPath(); c.arc(-L * 0.08, 0, 5, 0, 7); c.fill();
      c.save(); c.translate(-L * 0.08, 0); c.rotate(tur); c.fillRect(0, -1.5, 18, 3); c.restore();
      c.fillStyle = '#fef9c3'; c.fillRect(L / 2 - 5, -W / 2 + 3, 3, 5); c.fillRect(L / 2 - 5, W / 2 - 8, 3, 5);
    } else if (d.mil === 'howitzer') {
      tracks(c, L, W);
      c.fillStyle = col; rr(c, -L / 2 + 4, -W / 2 + 8, L - 8, W - 16, 4); c.fill();
      c.save(); c.translate(-L * 0.1, 0); c.rotate(tur);
      c.fillStyle = '#292524'; c.fillRect(10, -3.5, L * 0.85, 7); c.fillRect(L * 0.85 + 6, -5, 8, 10);
      c.fillStyle = LC.shade(col, 0.1); rr(c, -22, -15, 40, 30, 5); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.stroke();
      c.restore(); star(c, -L * 0.36, 0);
    } else if (d.mil === 'sam') {
      wheels(c, L, W, [L * 0.34, L * 0.1, -L * 0.18, -L * 0.36]);
      c.fillStyle = col; rr(c, -L / 2, -W / 2, L, W, 5); c.fill();
      c.fillStyle = LC.shade(col, -0.15); c.fillRect(L / 2 - 18, -W / 2 + 2, 16, W - 4); c.fillStyle = '#0c4a6e'; c.fillRect(L / 2 - 7, -W / 2 + 4, 4, W - 8);
      c.save(); c.translate(-L * 0.12, 0); c.rotate(tur);
      c.fillStyle = '#e5e7eb'; for (let i = 0; i < 4; i++) { rr(c, -18, -14 + i * 7.5, 40, 6, 3); c.fill(); }
      c.fillStyle = '#dc2626'; for (let i = 0; i < 4; i++) c.fillRect(20, -13 + i * 7.5, 4, 4);
      c.restore();
      c.save(); c.translate(L * 0.18, 0); c.rotate(t * 2.5); c.fillStyle = '#94a3b8'; c.fillRect(-2, -12, 4, 24); c.restore();
    } else if (d.mil === 'heavy') {
      tracks(c, L, W);
      c.fillStyle = col; rr(c, -L / 2 + 4, -W / 2 + 9, L - 8, W - 18, 4); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = 'rgba(0,0,0,0.2)'; for (let k = -L / 2 + 10; k < L / 2 - 10; k += 12) c.fillRect(k, -W / 2 + 11, 6, 4);
      c.save(); c.rotate(tur);
      c.fillStyle = '#1c1917'; c.fillRect(10, -4, L * 0.7, 8); c.fillRect(L * 0.7 + 6, -6, 9, 12);
      c.fillStyle = LC.shade(col, 0.15); c.beginPath(); c.moveTo(22, -12); c.lineTo(-8, -18); c.lineTo(-24, -12); c.lineTo(-24, 12); c.lineTo(-8, 18); c.lineTo(22, 12); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#1f2937'; c.beginPath(); c.arc(-10, -7, 4.5, 0, 7); c.fill(); c.beginPath(); c.arc(-10, 7, 3.5, 0, 7); c.fill();
      c.restore();
    } else if (d.mil === 'laser') {
      tracks(c, L, W);
      c.fillStyle = col; rr(c, -L / 2 + 4, -W / 2 + 8, L - 8, W - 16, 6); c.fill();
      c.strokeStyle = 'rgba(34,211,238,0.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-L / 2 + 8, -W / 2 + 10); c.lineTo(L / 2 - 8, -W / 2 + 10); c.moveTo(-L / 2 + 8, W / 2 - 10); c.lineTo(L / 2 - 8, W / 2 - 10); c.stroke();
      c.save(); c.rotate(tur);
      c.fillStyle = '#0f172a'; c.fillRect(8, -4, L * 0.55, 8);
      const glow = 0.5 + 0.5 * Math.sin(t * 6);
      c.fillStyle = 'rgba(34,211,238,' + (0.5 + glow * 0.5).toFixed(2) + ')'; c.beginPath(); c.arc(L * 0.55 + 10, 0, 5, 0, 7); c.fill();
      c.fillStyle = '#1e293b'; c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill();
      c.fillStyle = 'rgba(34,211,238,' + (0.4 + glow * 0.5).toFixed(2) + ')'; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill();
      c.restore();
    } else if (d.mil === 'mech') {
      const st = Math.sin(t * 9) * 8;
      c.fillStyle = '#1f2937';
      rr(c, -10 + st, -W / 2, 22, 12, 4); c.fill(); rr(c, -10 - st, W / 2 - 12, 22, 12, 4); c.fill();
      c.fillStyle = col; c.beginPath(); c.arc(0, 0, 20, 0, 7); c.fill(); c.strokeStyle = '#0f172a'; c.lineWidth = 2; c.stroke();
      c.save(); c.rotate(tur);
      c.fillStyle = '#334155'; rr(c, -6, -W / 2 + 2, 30, 10, 3); c.fill(); rr(c, -6, W / 2 - 12, 30, 10, 3); c.fill();
      c.fillStyle = '#111827'; for (const s of [-1, 1]) { c.save(); c.translate(26, s * (W / 2 - 7)); c.rotate(t * 30); c.fillRect(-1, -4, 10, 2); c.fillRect(-1, 2, 10, 2); c.restore(); }
      c.fillStyle = '#ef4444'; c.beginPath(); c.arc(10, 0, 4, 0, 7); c.fill();
      c.fillStyle = '#94a3b8'; c.fillRect(-14, -6, 8, 12);
      c.restore();
    } else if (d.mil === 'hyper') {
      wheels(c, L, W, [L * 0.38, L * 0.16, -L * 0.06, -L * 0.28, -L * 0.42]);
      c.fillStyle = col; rr(c, -L / 2, -W / 2, L, W, 5); c.fill();
      c.fillStyle = '#334155'; c.fillRect(L / 2 - 18, -W / 2 + 2, 16, W - 4); c.fillStyle = '#0c4a6e'; c.fillRect(L / 2 - 7, -W / 2 + 4, 4, W - 8);
      c.save(); c.translate(-L * 0.12, 0); c.rotate(tur);
      c.fillStyle = '#e2e8f0'; rr(c, -30, -7, 64, 14, 7); c.fill();
      c.fillStyle = '#f472b6'; c.beginPath(); c.moveTo(34, 0); c.lineTo(26, -6); c.lineTo(26, 6); c.closePath(); c.fill();
      c.fillStyle = '#1f2937'; c.fillRect(-30, -9, 6, 18);
      c.restore();
      c.fillStyle = '#f472b6'; c.font = '10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('☢', -L * 0.4, 0);
    } else if (d.mil === 'bomber' || d.mil === 'stealth') {
      if (alt > 0.2 || (o && o.boost)) {
        c.fillStyle = d.mil === 'stealth' ? 'rgba(56,189,248,0.7)' : 'rgba(251,146,60,0.85)';
        for (const s of d.mil === 'bomber' ? [-W * 0.22, -W * 0.1, W * 0.1, W * 0.22] : [-6, 6]) { c.beginPath(); c.moveTo(-L * 0.3, s - 3); c.lineTo(-L * 0.3 - 14 - Math.random() * 8, s); c.lineTo(-L * 0.3, s + 3); c.fill(); }
      }
      if (d.mil === 'bomber') {
        c.fillStyle = col; c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(L * 0.1, -6); c.lineTo(-L * 0.12, -W / 2); c.lineTo(-L * 0.26, -W / 2); c.lineTo(-L * 0.1, -6); c.lineTo(-L / 2, -8); c.lineTo(-L / 2, 8); c.lineTo(-L * 0.1, 6); c.lineTo(-L * 0.26, W / 2); c.lineTo(-L * 0.12, W / 2); c.lineTo(L * 0.1, 6); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.stroke();
        c.fillStyle = '#1f2937'; for (const s of [-W * 0.22, -W * 0.1, W * 0.1, W * 0.22]) c.fillRect(-L * 0.16, s - 3, 12, 6);
        c.fillStyle = '#38bdf8'; c.beginPath(); c.ellipse(L * 0.36, 0, 7, 3.5, 0, 0, 7); c.fill();
      } else {
        c.fillStyle = col; c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(-L / 2, -W / 2); c.lineTo(-L * 0.32, 0); c.lineTo(-L / 2, W / 2); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(148,163,184,0.5)'; c.lineWidth = 1; c.stroke();
        c.fillStyle = 'rgba(148,163,184,0.25)'; c.beginPath(); c.moveTo(L * 0.2, 0); c.lineTo(-L * 0.25, -W * 0.3); c.lineTo(-L * 0.25, W * 0.3); c.closePath(); c.fill();
        c.fillStyle = '#facc15'; c.beginPath(); c.ellipse(L * 0.18, 0, 8, 3, 0, 0, 7); c.fill();
      }
    }
    c.restore();
  };

  // ---------------- research (shared by the army, kept on the server) ----------------
  const TECHS = {
    dmg: { name: 'تطوير الذخيرة', em: '💥', desc: 'كل أسلحة الجيش تضرب أقوى +20% لكل مستوى', max: 3, cost: [6000, 15000, 30000], min: [4, 8, 15] },
    reload: { name: 'التلقيم الآلي', em: '⚙️', desc: 'الأسلحة تعيد التلقيم أسرع 15% لكل مستوى', max: 3, cost: [6000, 15000, 30000], min: [4, 8, 15] },
    armor: { name: 'الدروع المركّبة', em: '🛡️', desc: 'مركباتك تتضرر أقل من نيران العدو -22% لكل مستوى', max: 3, cost: [5000, 12000, 25000], min: [4, 8, 15] },
    radar: { name: 'الرادار المتقدم', em: '📡', desc: 'مدى أبعد للأسلحة +15%، والمستوى الأول يكشف العدو على الخريطة', max: 2, cost: [8000, 20000], min: [5, 12] },
    laser: { name: 'سلاح الليزر', em: '⚡', desc: 'يفتح «دبابة الليزر»: شعاع سريع جداً', max: 1, cost: [25000], min: [12], req: { dmg: 1 } },
    mech: { name: 'الروبوتات القتالية', em: '🤖', desc: 'يفتح «الروبوت القتالي» برشاشين دوّارين', max: 1, cost: [30000], min: [15], req: { armor: 1 } },
    stealth: { name: 'تقنية الشبح', em: '🦇', desc: 'يفتح «المقاتلة الشبح»: أسرع طيارة وصواريخ مزدوجة', max: 1, cost: [45000], min: [20], req: { radar: 1 } },
    dome: { name: 'القبة الحديدية', em: '🛡️', desc: 'تعترض قذائف وصواريخ العدو في الجو وقت الحرب', max: 1, cost: [40000], min: [20], req: { armor: 2 } },
    hyper: { name: 'الصواريخ فرط الصوتية', em: '☄️', desc: 'يفتح «منصة الصواريخ فرط الصوتية»: أقوى سلاح بالجيش', max: 1, cost: [60000], min: [25], req: { dmg: 2, reload: 1 } },
  };
  const Tech = LC.Tech = { TECHS, st: { lv: {}, res: null }, skew: 0 };
  let A = null, lastPoll = 0, seenDone = null;
  Tech.lv = (k) => ((Tech.st.lv && Tech.st.lv[k]) | 0);
  Tech.has = (k) => Tech.lv(k) > 0;
  Tech.reloadMult = () => 1 - 0.15 * Tech.lv('reload');
  Tech.armorMult = () => 1 - 0.22 * Tech.lv('armor');
  Army.dmgMult = () => 1 + 0.2 * Tech.lv('dmg');
  Army.rangeMult = () => 1 + 0.15 * Tech.lv('radar');
  const nowS = () => Date.now() / 1000 + Tech.skew;
  function apply(r, quiet) {
    if (!r || !r.tech) return;
    const before = JSON.stringify(Tech.st.lv || {});
    Tech.st = { lv: r.tech.lv || {}, res: r.tech.res || null };
    if (r.now) Tech.skew = r.now - Date.now() / 1000;
    if (!quiet && seenDone !== null && before !== JSON.stringify(Tech.st.lv) && A) {
      for (const k in Tech.st.lv) if (((JSON.parse(before)[k]) | 0) < Tech.st.lv[k] && TECHS[k]) A.toast('🔬 اكتمل تطوير «' + TECHS[k].name + '» — الجيش صار أقوى! 💪', 'good', 6000);
    }
    seenDone = true;
  }
  Tech.refresh = async function (quiet) {
    lastPoll = Date.now();
    try { apply(await A.net.rpc('rp_army_tech', {}), quiet); } catch (e) { /* offline */ }
  };
  async function research(id, fund) {
    try {
      const r = await A.net.rpc('rp_army_research', { p_tech: id, p_fund: fund });
      if (r.me) A.setMe(r.me);
      apply(r, true);
      A.net.send('e', { k: 'tech' });
      if (fund === 'admin') { A.toast('⚡ اكتمل «' + TECHS[id].name + '» فوراً', 'good'); A.addChat(null, '🔬 الجيش طوّر «' + TECHS[id].name + '»', true); }
      else { A.toast('🔬 بدأ تطوير «' + TECHS[id].name + '» — يخلص بعد ' + TECHS[id].min[Tech.lv(id)] + ' دقايق', 'good', 5000); A.addChat(null, '🔬 ' + A.me().name + ' بدأ تطوير «' + TECHS[id].name + '»', true); }
      labMenu();
    } catch (e) {
      const m = String(e && (e.message || e));
      if (/busy/.test(m)) A.toast('⏳ فيه مشروع شغّال الحين، انتظر يخلص', 'bad');
      else if (/needs_tech/.test(m)) A.toast('🔒 لازم تطوّر المتطلبات أول', 'bad');
      else if (/low_rank/.test(m)) A.toast('🔒 الأبحاث من رتبة «رقيب» وفوق، أو القائد', 'bad');
      else A.fail(e);
    }
  }
  function fmtLeft(s) { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); }
  function labMenu() {
    const me = A.me(), el = A.el;
    const boss = me.is_admin || me.seat === 'army_commander';
    const canRes = boss || (me.job === 'army' && LC.rankLevel && LC.rankLevel('army') >= 2);
    const nodes = [el('div', { class: 'note' }, '🔬 هنا يطوّر الجيش أسلحته. التطوير لكل الجيش: أي مشروع يخلص يقوّي كل العسكريين. ' + (canRes ? 'تقدر تموّل المشاريع من فلوسك' + (boss ? ' أو من خزينة المدينة.' : '.') : '🔒 تمويل الأبحاث من رتبة «رقيب» وفوق.'))];
    const res = Tech.st.res;
    if (res && TECHS[res.id]) {
      const left = res.until - nowS();
      nodes.push(el('div', { class: 'item on', style: 'display:block' }, el('div', { style: 'font-weight:800' }, '⏳ قيد التطوير: ' + TECHS[res.id].em + ' ' + TECHS[res.id].name),
        el('div', { class: 'note', style: 'margin:4px 0 0' }, 'بدأه ' + (res.by || '؟') + ' · باقي ' + fmtLeft(left))));
    }
    const list = el('div', { class: 'list' });
    for (const id in TECHS) {
      const T0 = TECHS[id], lv = Tech.lv(id), maxed = lv >= T0.max;
      const reqOk = !T0.req || Object.keys(T0.req).every((k) => Tech.lv(k) >= T0.req[k]);
      const stars = '★'.repeat(lv) + '☆'.repeat(T0.max - lv);
      let sub = T0.desc;
      if (!reqOk) sub += ' · 🔒 يحتاج: ' + Object.keys(T0.req).map((k) => TECHS[k].name + ' ' + T0.req[k]).join('، ');
      else if (!maxed) sub += ' · ⏱️ ' + T0.min[lv] + ' دقيقة';
      list.append(A.item({ em: T0.em, title: T0.name + ' ' + stars, sub, cls: maxed ? 'on' : reqOk ? '' : 'dim', price: maxed ? '✅' : A.money(T0.cost[lv]),
        onClick: () => {
          if (maxed) return A.toast('✅ هذا مطوّر لآخر مستوى', 'good');
          if (!reqOk) return A.toast('🔒 طوّر المتطلبات أول', 'bad');
          if (!canRes) return A.toast('🔒 الأبحاث من رتبة «رقيب» وفوق، أو القائد', 'bad');
          const btns = [el('button', { class: 'btn big green', onclick: () => research(id, 'me') }, '💵 موّل من فلوسك — ' + A.money(T0.cost[lv]))];
          if (boss) btns.push(el('button', { class: 'btn big blue', onclick: () => research(id, 'treasury') }, '🏛️ موّل من خزينة المدينة'));
          if (me.is_admin) btns.push(el('button', { class: 'btn big', style: 'background:#7c3aed', onclick: () => research(id, 'admin') }, '⚡ أدمن: طوّره فوراً ومجاناً'));
          btns.push(el('button', { class: 'btn', onclick: labMenu }, '↩️ رجوع'));
          A.openSheet(T0.em + ' ' + T0.name, [el('div', { class: 'note' }, T0.desc + '. المستوى الجاي: ' + (lv + 1) + ' من ' + T0.max + ' · المدة ' + T0.min[lv] + ' دقيقة.'), ...btns]);
        } }));
    }
    nodes.push(list);
    A.openSheet('🔬 مختبر الأبحاث العسكرية', nodes);
    Tech.refresh(true).then(() => { /* fresh numbers next time */ });
  }
  Tech.labMenu = () => labMenu();

  // ---------------- the iron dome ----------------
  const intercepts = [];
  Tech.update = function (dt) {
    if (!A) return;
    if (Date.now() - lastPoll > 60000 || (Tech.st.res && nowS() > Tech.st.res.until + 2 && Date.now() - lastPoll > 4000)) Tech.refresh();
    const war = Army.war();
    if (Tech.has('dome') && war) {
      for (const s of Army.shots) {
        if (!s.enemy || s.domeSeen) continue;
        s.domeSeen = true;
        if (Math.random() < 0.65) intercepts.push({ s, t: 0, at: 0.15 + Math.random() * 0.25, fx: s.x + (Math.random() - 0.5) * 500, fy: s.y + 420 });
      }
    }
    for (let i = intercepts.length - 1; i >= 0; i--) {
      const it = intercepts[i]; it.t += dt;
      if (it.t >= it.at && !it.hit) {
        it.hit = true;
        const k = Army.shots.indexOf(it.s);
        if (k >= 0) { Army.shots.splice(k, 1); Army.boom(it.s.x, it.s.y, 26); }
      }
      if (it.t > it.at + 0.3) intercepts.splice(i, 1);
    }
  };
  Tech.intercepts = intercepts;
  Tech.drawAir = function (c, t, vis) {
    if (LC.R3 && LC.R3.active) return;
    for (const it of intercepts) {
      if (it.hit) continue;
      const k = Math.min(1, it.t / it.at), x = it.fx + (it.s.x - it.fx) * k, y = it.fy + (it.s.y - it.fy) * k;
      c.strokeStyle = 'rgba(103,232,249,0.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(it.fx, it.fy); c.lineTo(x, y); c.stroke();
      c.fillStyle = '#ecfeff'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill();
    }
  };
  // dynamic bits of the compound: dome battery, a missile in its silo, the radar sweep
  Tech.draw = function (c, t, vis) {
    if (vis(DOME.x, DOME.y, 300)) {
      c.save(); c.translate(DOME.x, DOME.y); c.rotate(t * 0.8);
      c.fillStyle = 'rgba(34,211,238,0.18)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 160, -0.3, 0.3); c.closePath(); c.fill(); c.restore();
    }
    if (vis(BATTERY.x, BATTERY.y, 120)) {
      const on = Tech.has('dome');
      c.fillStyle = '#334155'; LC.roundRect(c, BATTERY.x - 60, BATTERY.y - 34, 120, 68, 8); c.fill();
      for (let i = 0; i < 3; i++) {
        c.save(); c.translate(BATTERY.x - 38 + i * 38, BATTERY.y); c.rotate(-Math.PI / 2 + Math.sin(t + i) * 0.3);
        c.fillStyle = on ? '#e2e8f0' : '#64748b'; LC.roundRect(c, -12, -12, 30, 24, 3); c.fill();
        c.fillStyle = on ? '#22d3ee' : '#475569'; for (let j = 0; j < 3; j++) c.fillRect(14, -9 + j * 7, 4, 4);
        c.restore();
      }
      c.fillStyle = on ? '#a5f3fc' : '#94a3b8'; c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(on ? '🛡️ القبة الحديدية — جاهزة' : '🛡️ القبة الحديدية — تحتاج تطوير', BATTERY.x, BATTERY.y + 52);
    }
    if (Tech.has('hyper') && vis(SILOS[1].x, SILOS[1].y, 80)) {
      const s = SILOS[1], open = (Math.sin(t * 0.5) + 1) / 2;
      c.fillStyle = '#0f172a'; c.fillRect(s.x - 40, s.y - 40 * open, 80, 80 * open);
      c.fillStyle = '#f1f5f9'; c.beginPath(); c.arc(s.x, s.y, 14 * open, 0, 7); c.fill(); c.fillStyle = '#f472b6'; c.beginPath(); c.arc(s.x, s.y, 5 * open, 0, 7); c.fill();
    }
  };
  // the radar shows the enemy on the minimap
  Tech.drawMinimap = function (mctx, pt) {
    const war = Army.war();
    if (!war || !Tech.has('radar')) return;
    mctx.fillStyle = '#ef4444';
    for (const e of war.units) if (!e.dead) { const [x, y] = pt(e.x, e.y); mctx.beginPath(); mctx.arc(x, y, 3, 0, 7); mctx.fill(); }
  };
  Tech.onEvent = function (e) { if (e.k === 'tech') { Tech.refresh(); return true; } return false; };
  Tech.init = function (api) { A = api; regMock(); Tech.refresh(true); };

  // offline test server (?mock=1); city.js makes LC.mockFns after this file loads
  function regMock() {
    if (!LC.mockFns || LC.mockFns.rp_army_tech) return;
    const st = (db) => (db.armyTech = db.armyTech || { lv: {}, res: null });
    const settle = (db) => { const s = st(db); if (s.res && s.res.until <= Date.now() / 1000) { s.lv[s.res.id] = (s.lv[s.res.id] | 0) + 1; s.res = null; } return s; };
    LC.mockFns.rp_army_tech = (a, db) => ({ tech: settle(db), now: Date.now() / 1000 });
    LC.mockFns.rp_army_research = function (a, db, prof, fail) {
      const d = TECHS[a.p_tech]; if (!d) fail('bad_item');
      const s = settle(db), lv = s.lv[a.p_tech] | 0;
      if (s.res && a.p_fund !== 'admin') fail('busy');
      if (lv >= d.max) fail('owned');
      if (d.req) for (const k in d.req) if ((s.lv[k] | 0) < d.req[k]) fail('needs_tech');
      if (a.p_fund === 'me') { if (db.me.money < d.cost[lv]) fail('no_money'); db.me.money -= d.cost[lv]; }
      s.res = { id: a.p_tech, until: Date.now() / 1000 + (a.p_fund === 'admin' ? 0 : d.min[lv] * 60), by: db.me.name };
      return { tech: settle(db), now: Date.now() / 1000, me: prof() };
    };
  }
})();
