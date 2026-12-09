// The city: a grid of blocks separated by two-way roads. Everything here is generated
// from a fixed seed, so every player has exactly the same map.
(function () {
  'use strict';
  const W = (window.LC = window.LC || {});

  const P = 512;          // one block + one road
  const R = 96;           // road width (two lanes of 48)
  const SW = 24;          // sidewalk width
  const N = 11;           // blocks per side
  const MW = N * P + R;   // map size in px
  W.P = P; W.R = R; W.SW = SW; W.N = N; W.MW = MW;

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  W.rng = rng;

  // ---------------- places ----------------
  const SPECIAL = {
    '5,5': { id: 'hall', name: 'البلدية', emoji: '🏛️', roof: '#e7dcc0', hint: 'الوظائف' },
    '4,5': { id: 'bank', name: 'البنك', emoji: '🏦', roof: '#cbd5e1', hint: 'حسابك والتحويلات' },
    '6,5': { id: 'police', name: 'الشرطة', emoji: '🚓', roof: '#93c5fd', hint: 'مركز الشرطة والسجن' },
    '5,4': { id: 'hospital', name: 'المستشفى', emoji: '🏥', roof: '#f8fafc', hint: 'العلاج والإسعاف' },
    '5,6': { id: 'market', name: 'السوق', emoji: '🛒', roof: '#fca5a5', hint: 'أكل وشرب' },
    '3,3': { id: 'dealer', name: 'معرض السيارات', emoji: '🚗', roof: '#a5b4fc', hint: 'اشتر سيارتك' },
    '7,3': { id: 'taxi', name: 'مكتب التاكسي', emoji: '🚕', roof: '#fde047', hint: 'اشتغل سواق تاكسي' },
    '3,7': { id: 'depot', name: 'شركة التوصيل', emoji: '📦', roof: '#d9b48a', hint: 'اشتغل مندوب توصيل' },
    '7,7': { id: 'garage', name: 'الورشة', emoji: '🔧', roof: '#a8a29e', hint: 'صلّح سيارتك' },
    '7,5': { id: 'estate', name: 'العقارات', emoji: '🏠', roof: '#86efac', hint: 'اشتر بيت' },
    '3,5': { id: 'firestation', name: 'الدفاع المدني', emoji: '🚒', roof: '#f87171', hint: 'اشتغل إطفائي' },
    '5,3': { id: 'busstation', name: 'محطة الباصات', emoji: '🚌', roof: '#93c5fd', hint: 'اشتغل سواق باص' },
    '5,7': { id: 'cleaning', name: 'شركة النظافة', emoji: '🗑️', roof: '#86efac', hint: 'اشتغل عامل نظافة' },
    '6,4': { id: 'fishmarket', name: 'سوق السمك', emoji: '🐟', roof: '#67e8f9', hint: 'اشتغل صياد وبيع صيدك' },
    '4,6': { id: 'court', name: 'المحكمة', emoji: '⚖️', roof: '#d6d3d1', hint: 'القضايا والمحاماة' },
    '4,4': { id: 'park', name: 'الحديقة', emoji: '🌳', park: true },
    '6,6': { id: 'park2', name: 'حديقة البحر', emoji: '⛲', park: true },
    '2,8': { id: 'park3', name: 'حديقة الغرب', emoji: '🌲', park: true },
    '8,2': { id: 'park4', name: 'حديقة الشرق', emoji: '🌳', park: true },
    '5,9': { id: 'park5', name: 'الساحة', emoji: '⛲', park: true },
  };
  const SHOPS = [
    { name: 'مطعم', emoji: '🍔', color: '#ef4444', food: true },
    { name: 'مقهى', emoji: '☕', color: '#a16207', food: true },
    { name: 'بقالة', emoji: '🥤', color: '#16a34a', food: true },
    { name: 'صالون', emoji: '💈', color: '#7c3aed' },
    { name: 'صيدلية', emoji: '💊', color: '#0891b2' },
    { name: 'ملابس', emoji: '👕', color: '#db2777' },
    { name: 'جوالات', emoji: '📱', color: '#2563eb' },
    { name: 'حلويات', emoji: '🍩', color: '#f472b6', food: true },
  ];
  const ROOFS = ['#94a3b8', '#a8a29e', '#cbd5e1', '#9ca3af', '#b7a99a', '#8fa3b8', '#c4b5a5'];
  const HOUSE_ROOFS = ['#b45309', '#9a3412', '#7f1d1d', '#475569', '#365314', '#1e3a8a', '#78350f', '#7c2d12'];

  const lots = [];       // 49 lots
  const solids = [];     // per lot: [{x0,y0,x1,y1}] or {cx,cy,r}
  const places = [];     // interaction points
  const houses = [];     // purchasable homes
  const trees = [];
  const lamps = [];
  const placeById = {};

  function lotRect(bx, by) {
    const x0 = bx * P + R + SW, y0 = by * P + R + SW;
    return { x0, y0, x1: x0 + P - R - 2 * SW, y1: y0 + P - R - 2 * SW };
  }
  W.lotRect = lotRect;

  const r0 = rng(20261208);
  for (let by = 0; by < N; by++) {
    for (let bx = 0; bx < N; bx++) {
      const L = lotRect(bx, by);
      const lot = { bx, by, ...L, buildings: [], kind: 'empty' };
      const sol = [];
      const sp = SPECIAL[bx + ',' + by];
      const cx = (L.x0 + L.x1) / 2, cy = (L.y0 + L.y1) / 2;
      if (sp && sp.park) {
        lot.kind = 'park'; lot.place = sp;
        sol.push({ cx, cy, r: 34 });
        const rr = rng(bx * 31 + by * 7 + 3);
        for (let i = 0; i < 26; i++) {
          const tx = L.x0 + 18 + rr() * (L.x1 - L.x0 - 36), ty = L.y0 + 18 + rr() * (L.y1 - L.y0 - 36);
          if (Math.abs(tx - cx) < 46 || Math.abs(ty - cy) < 46) continue; // keep the paths free
          const t = { x: tx, y: ty, r: 12 + rr() * 8, c: rr() };
          trees.push(t); sol.push({ cx: tx, cy: ty, r: 9 });
        }
      } else if (sp) {
        lot.kind = 'civic'; lot.place = sp;
        const b = { x0: L.x0 + 34, y0: L.y0 + 30, x1: L.x1 - 34, y1: L.y1 - 128, roof: sp.roof, label: sp.name, emoji: sp.emoji, big: true, id: sp.id };
        lot.buildings.push(b); sol.push(b);
        const door = { x: cx, y: b.y1 + 30 };
        const pl = { id: sp.id, name: sp.name, emoji: sp.emoji, hint: sp.hint, x: door.x, y: door.y, r: 34 };
        places.push(pl); placeById[sp.id] = pl;
        if (sp.id === 'police') {
          lot.jail = { x0: L.x0 + 12, y0: L.y1 - 112, x1: L.x0 + 104, y1: L.y1 - 12 };
          W.jail = lot.jail;
        }
      } else {
        const edge = bx === 0 || by === 0 || bx === N - 1 || by === N - 1;
        const roll = r0();
        if (edge || roll < 0.45) {
          lot.kind = 'houses';
          const q = (L.x1 - L.x0) / 2;
          for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
            const hx0 = L.x0 + qx * q, hy0 = L.y0 + qy * q;
            const b = { x0: hx0 + 34, y0: hy0 + (qy === 0 ? 46 : 26), x1: hx0 + q - 34, y1: hy0 + q - (qy === 0 ? 26 : 46), roof: HOUSE_ROOFS[(r0() * HOUSE_ROOFS.length) | 0], house: true, ridgeH: r0() < 0.5 };
            lot.buildings.push(b); sol.push(b);
            const door = { x: (b.x0 + b.x1) / 2, y: qy === 0 ? b.y0 - 18 : b.y1 + 18 };
            houses.push({ idx: houses.length, x: door.x, y: door.y, b });
            b.houseIdx = houses.length - 1;
          }
        } else if (roll < 0.75) {
          lot.kind = 'tower';
          const b = { x0: L.x0 + 26, y0: L.y0 + 26, x1: L.x1 - 26, y1: L.y1 - 26, roof: ROOFS[(r0() * ROOFS.length) | 0], tower: true, seed: (r0() * 1e9) | 0 };
          lot.buildings.push(b); sol.push(b);
        } else {
          lot.kind = 'shops';
          const half = (L.x1 - L.x0) / 2;
          for (let i = 0; i < 2; i++) {
            const s = SHOPS[(r0() * SHOPS.length) | 0];
            const b = { x0: L.x0 + i * half + 20, y0: L.y0 + 30, x1: L.x0 + (i + 1) * half - 20, y1: L.y1 - 110, roof: ROOFS[(r0() * ROOFS.length) | 0], shop: s, label: s.name, emoji: s.emoji };
            lot.buildings.push(b); sol.push(b);
            if (s.food) {
              const pl = { id: 'shop', shop: s, name: s.name, emoji: s.emoji, hint: 'أكل وشرب', x: (b.x0 + b.x1) / 2, y: b.y1 + 26, r: 30 };
              places.push(pl);
            }
          }
        }
      }
      lots.push(lot); solids.push(sol);
    }
  }
  // street lamps on the corners of every intersection
  for (let iy = 0; iy <= N; iy++) for (let ix = 0; ix <= N; ix++) {
    const x = ix * P, y = iy * P;
    lamps.push({ x: x - 10, y: y - 10 }, { x: x + R + 10, y: y + R + 10 });
  }
  // fishing piers on the beach around the city; the spot is where the sand meets the pier
  const piers = [];
  for (const f of [0.18, 0.5, 0.82]) {
    const k = Math.round((f * MW) / P) * P + 300; // mid-block, away from road ends
    piers.push({ x: k, y: -42, a: -Math.PI / 2 }, { x: k - 80, y: MW + 42, a: Math.PI / 2 });
    piers.push({ x: -42, y: k + 40, a: Math.PI }, { x: MW + 42, y: k - 120, a: 0 });
  }
  W.piers = piers;
  W.lots = lots; W.places = places; W.houses = houses; W.trees = trees; W.lamps = lamps; W.placeById = placeById;

  // ---------------- geometry helpers ----------------
  W.lotAt = function (x, y) {
    const bx = Math.floor((x - R) / P), by = Math.floor((y - R) / P);
    if (bx < 0 || by < 0 || bx >= N || by >= N) return -1;
    return by * N + bx;
  };
  W.onRoad = function (x, y) {
    if (x < 0 || y < 0 || x > MW || y > MW) return false;
    return (x % P) < R || (y % P) < R;
  };

  // Does a circle hit a building, tree or fountain?
  W.hits = function (x, y, r) {
    if (x < -54 + r || y < -54 + r || x > MW + 54 - r || y > MW + 54 - r) return true;
    const seen = new Set();
    for (const dx of [-r, r]) for (const dy of [-r, r]) {
      const li = W.lotAt(x + dx, y + dy);
      if (li < 0 || seen.has(li)) continue;
      seen.add(li);
      for (const s of solids[li]) {
        if (s.r) {
          const ex = x - s.cx, ey = y - s.cy, rr = r + s.r;
          if (ex * ex + ey * ey < rr * rr) return true;
        } else {
          const nx = Math.max(s.x0, Math.min(x, s.x1)), ny = Math.max(s.y0, Math.min(y, s.y1));
          const ex = x - nx, ey = y - ny;
          if (ex * ex + ey * ey < r * r) return true;
        }
      }
    }
    return false;
  };

  // Nearest point in the middle of a driving lane, with the heading of that lane.
  W.nearestLane = function (x, y) {
    let best = null;
    const consider = (px, py, a) => {
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (!best || d < best.d) best = { x: px, y: py, a, d };
    };
    const hy = Math.round((y - R / 2) / P) * P + R / 2;  // horizontal road center
    const vx = Math.round((x - R / 2) / P) * P + R / 2;  // vertical road center
    const cx = Math.max(R, Math.min(MW - R, x)), cy = Math.max(R, Math.min(MW - R, y));
    consider(cx, hy + 24, 0); consider(cx, hy - 24, Math.PI);
    consider(vx + 24, cy, -Math.PI / 2); consider(vx - 24, cy, Math.PI / 2);
    return best;
  };

  // A random point on a sidewalk (customers, emergencies), at least minD from (x,y).
  W.randomSidewalk = function (rand, x, y, minD, maxD) {
    if (!maxD) maxD = minD + 1500;
    for (let k = 0; k < 160; k++) {
      if (k === 100) maxD = 1e9;
      const li = (rand() * lots.length) | 0;
      const L = lots[li];
      const side = (rand() * 4) | 0, t = 30 + rand() * (L.x1 - L.x0 - 60);
      let p;
      if (side === 0) p = { x: L.x0 + t, y: L.y0 - SW / 2 };
      else if (side === 1) p = { x: L.x0 + t, y: L.y1 + SW / 2 };
      else if (side === 2) p = { x: L.x0 - SW / 2, y: L.y0 + t };
      else p = { x: L.x1 + SW / 2, y: L.y0 + t };
      const d = Math.hypot(p.x - x, p.y - y);
      if (d >= minD && d <= maxD) return p;
    }
    return { x: MW / 2, y: MW / 2 + 200 };
  };

  // ---------------- static drawing (cached in chunks) ----------------
  const CH = 512;
  const chunkCache = new Map();
  const COLORS = {
    grass: '#3f7d3a', grass2: '#4a8c43', asphalt: '#3a3f47', asphalt2: '#41464f', walk: '#a9adb4', walkLine: '#979ba3',
    lane: '#f8fafc', center: '#facc15', sea: '#1e6f8f', sand: '#e9d8a6', plaza: '#c8c2b4',
  };

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  W.roundRect = roundRect;

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  W.shade = shade;

  function drawGround(c, x0, y0) {
    // sea and beach around the city
    c.fillStyle = COLORS.sea; c.fillRect(x0, y0, CH, CH);
    c.fillStyle = COLORS.sand; c.fillRect(-60, -60, MW + 120, MW + 120);
    c.fillStyle = COLORS.grass; c.fillRect(-14, -14, MW + 28, MW + 28);
    // roads
    c.fillStyle = COLORS.asphalt;
    for (let i = 0; i <= N; i++) { c.fillRect(i * P, 0, R, MW); c.fillRect(0, i * P, MW, R); }
    // wooden piers into the sea
    for (const p of W.piers) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.a);
      c.fillStyle = '#7c4a1e'; c.fillRect(-14, -12, 120, 24);
      c.strokeStyle = '#5b3412'; c.lineWidth = 1.5;
      c.beginPath(); for (let k = -6; k < 120; k += 10) { c.moveTo(k, -12); c.lineTo(k, 12); } c.stroke();
      c.fillStyle = '#3f2a14'; for (const k of [20, 60, 100]) { c.fillRect(k, -15, 5, 5); c.fillRect(k, 10, 5, 5); }
      c.restore();
    }
  }

  function drawRoadMarks(c) {
    for (let i = 0; i <= N; i++) {
      const o = i * P;
      for (let j = 0; j < N; j++) {
        const s = j * P + R, e = (j + 1) * P;
        // horizontal road segment (between intersections)
        c.fillStyle = COLORS.center;
        c.fillRect(s, o + R / 2 - 2, e - s, 1.5); c.fillRect(s, o + R / 2 + 0.5, e - s, 1.5);
        c.fillStyle = COLORS.center;
        c.fillRect(o + R / 2 - 2, s, 1.5, e - s); c.fillRect(o + R / 2 + 0.5, s, 1.5, e - s);
        c.fillStyle = 'rgba(248,250,252,0.85)';
        // edge lines
        c.fillRect(s, o + 4, e - s, 2); c.fillRect(s, o + R - 6, e - s, 2);
        c.fillRect(o + 4, s, 2, e - s); c.fillRect(o + R - 6, s, 2, e - s);
        // crosswalks at both ends
        for (const cx of [s + 6, e - 26]) for (let k = 0; k < 8; k++) c.fillRect(cx, o + 10 + k * 10, 20, 5);
        for (const cy of [s + 6, e - 26]) for (let k = 0; k < 8; k++) c.fillRect(o + 10 + k * 10, cy, 5, 20);
      }
    }
  }

  function drawLot(c, lot) {
    const { x0, y0, x1, y1 } = lot;
    // sidewalk ring
    c.fillStyle = COLORS.walk; c.fillRect(x0 - SW, y0 - SW, x1 - x0 + 2 * SW, y1 - y0 + 2 * SW);
    c.strokeStyle = COLORS.walkLine; c.lineWidth = 1;
    c.beginPath();
    for (let x = x0 - SW; x <= x1 + SW; x += 24) { c.moveTo(x, y0 - SW); c.lineTo(x, y0); c.moveTo(x, y1); c.lineTo(x, y1 + SW); }
    for (let y = y0 - SW; y <= y1 + SW; y += 24) { c.moveTo(x0 - SW, y); c.lineTo(x0, y); c.moveTo(x1, y); c.lineTo(x1 + SW, y); }
    c.stroke();
    c.fillStyle = '#d1d5db'; // curb
    c.fillRect(x0 - SW, y0 - SW, x1 - x0 + 2 * SW, 2); c.fillRect(x0 - SW, y1 + SW - 2, x1 - x0 + 2 * SW, 2);
    c.fillRect(x0 - SW, y0 - SW, 2, y1 - y0 + 2 * SW); c.fillRect(x1 + SW - 2, y0 - SW, 2, y1 - y0 + 2 * SW);

    const rr = rng(lot.bx * 977 + lot.by * 131);
    c.fillStyle = lot.kind === 'park' ? '#4b9a45' : COLORS.grass2;
    c.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = rr() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
      c.fillRect(x0 + rr() * (x1 - x0 - 6), y0 + rr() * (y1 - y0 - 6), 3 + rr() * 6, 3 + rr() * 6);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;

    if (lot.kind === 'park') {
      c.fillStyle = '#d6c7a1';
      c.fillRect(cx - 18, y0, 36, y1 - y0); c.fillRect(x0, cy - 18, x1 - x0, 36);
      c.beginPath(); c.arc(cx, cy, 62, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#94a3b8'; c.beginPath(); c.arc(cx, cy, 36, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#38bdf8'; c.beginPath(); c.arc(cx, cy, 30, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e0f2fe'; c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2); c.fill();
      // benches
      c.fillStyle = '#7c4a1e';
      for (const [bx, by, w, h] of [[cx - 70, cy - 30, 8, 22], [cx + 62, cy + 8, 8, 22], [cx - 11, cy - 72, 22, 8], [cx - 11, cy + 64, 22, 8]]) c.fillRect(bx, by, w, h);
      return;
    }
    if (lot.kind === 'civic' || lot.kind === 'shops') {
      // front plaza with parking spaces
      const py0 = lot.buildings[0].y1;
      c.fillStyle = COLORS.plaza; c.fillRect(x0 + 8, py0, x1 - x0 - 16, y1 - py0);
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2;
      c.beginPath();
      for (let x = x0 + 120; x < x1 - 20; x += 34) { c.moveTo(x, y1 - 4); c.lineTo(x, y1 - 54); }
      c.stroke();
      if (lot.jail) {
        const j = lot.jail;
        c.fillStyle = '#6b7280'; c.fillRect(j.x0, j.y0, j.x1 - j.x0, j.y1 - j.y0);
        c.strokeStyle = '#1f2937'; c.lineWidth = 3; c.strokeRect(j.x0, j.y0, j.x1 - j.x0, j.y1 - j.y0);
        c.lineWidth = 1.5; c.beginPath();
        for (let x = j.x0 + 8; x < j.x1; x += 8) { c.moveTo(x, j.y0); c.lineTo(x, j.y0 + 6); c.moveTo(x, j.y1); c.lineTo(x, j.y1 - 6); }
        c.stroke();
        c.fillStyle = '#f8fafc'; c.font = 'bold 13px sans-serif'; c.textAlign = 'center';
        c.fillText('🔒 السجن', (j.x0 + j.x1) / 2, (j.y0 + j.y1) / 2 + 4);
      }
    }
    if (lot.kind === 'houses') {
      for (const b of lot.buildings) {
        // driveway + garden path
        c.fillStyle = '#b8b2a7';
        const top = b.y0 - lot.y0 < 40;
        if (top) c.fillRect((b.x0 + b.x1) / 2 - 8, y0, 16, b.y0 - y0);
        else c.fillRect((b.x0 + b.x1) / 2 - 8, b.y1, 16, y1 - b.y1);
        c.fillStyle = 'rgba(30,80,30,0.5)';
        c.beginPath(); c.arc(b.x0 - 14, b.y0 + 12, 9, 0, 7); c.arc(b.x1 + 14, b.y1 - 12, 9, 0, 7); c.fill();
      }
    }
    for (const b of lot.buildings) drawBuilding(c, b);
  }

  function drawBuilding(c, b) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.fillRect(b.x0 + 10, b.y0 + 10, w, h);
    if (b.house) {
      c.fillStyle = b.roof; c.fillRect(b.x0, b.y0, w, h);
      c.fillStyle = shade(b.roof, -0.25);
      if (b.ridgeH) c.fillRect(b.x0, b.y0 + h / 2, w, h / 2); else c.fillRect(b.x0 + w / 2, b.y0, w / 2, h);
      c.strokeStyle = shade(b.roof, -0.45); c.lineWidth = 2;
      c.beginPath();
      if (b.ridgeH) { c.moveTo(b.x0 + 6, b.y0 + h / 2); c.lineTo(b.x1 - 6, b.y0 + h / 2); } else { c.moveTo(b.x0 + w / 2, b.y0 + 6); c.lineTo(b.x0 + w / 2, b.y1 - 6); }
      c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; c.strokeRect(b.x0 + 0.5, b.y0 + 0.5, w - 1, h - 1);
      c.fillStyle = '#57534e'; c.fillRect(b.x1 - 22, b.y0 + 8, 10, 12); // chimney
      return;
    }
    c.fillStyle = shade(b.roof, -0.18); c.fillRect(b.x0, b.y0, w, h);
    c.fillStyle = b.roof; c.fillRect(b.x0 + 6, b.y0 + 6, w - 12, h - 12);
    c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = 1; c.strokeRect(b.x0 + 6.5, b.y0 + 6.5, w - 13, h - 13);
    const rr = rng(b.seed || (b.x0 * 7 + b.y0));
    // rooftop details
    for (let i = 0; i < (b.tower ? 7 : 3); i++) {
      const ux = b.x0 + 16 + rr() * (w - 50), uy = b.y0 + 16 + rr() * (h - 50);
      if (b.big && uy > b.y0 + h / 2 - 30 && uy < b.y0 + h / 2 + 30) continue;
      if (rr() < 0.5) {
        c.fillStyle = '#e5e7eb'; c.fillRect(ux, uy, 22, 16);
        c.fillStyle = '#9ca3af'; c.beginPath(); c.arc(ux + 11, uy + 8, 5, 0, 7); c.fill();
      } else {
        c.fillStyle = '#64748b'; c.beginPath(); c.arc(ux + 10, uy + 10, 10, 0, 7); c.fill();
        c.fillStyle = '#94a3b8'; c.beginPath(); c.arc(ux + 10, uy + 10, 6, 0, 7); c.fill();
      }
    }
    if (b.tower) {
      c.fillStyle = 'rgba(14,165,233,0.25)';
      c.fillRect(b.x0 + w * 0.55, b.y0 + h * 0.55, w * 0.3, h * 0.3);
    }
    if (b.id === 'hospital') {
      c.fillStyle = '#e2e8f0'; c.beginPath(); c.arc(b.x0 + w - 60, b.y0 + 56, 36, 0, 7); c.fill();
      c.strokeStyle = '#ef4444'; c.lineWidth = 4; c.beginPath(); c.arc(b.x0 + w - 60, b.y0 + 56, 30, 0, 7); c.stroke();
      c.fillStyle = '#ef4444'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('H', b.x0 + w - 60, b.y0 + 57);
    }
    if (b.shop) {
      // striped awning above the door
      const ay = b.y1 - 4;
      for (let x = b.x0; x < b.x1; x += 12) {
        c.fillStyle = ((x - b.x0) / 12) % 2 ? '#f8fafc' : b.shop.color;
        c.fillRect(x, ay, Math.min(12, b.x1 - x), 14);
      }
    }
    if (b.label) {
      const fs = b.big ? 26 : 18;
      c.font = 'bold ' + fs + 'px sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
      const text = b.emoji + ' ' + b.label;
      const tw = c.measureText(text).width + 24;
      const lx = (b.x0 + b.x1) / 2, ly = (b.y0 + b.y1) / 2 + (b.shop ? 6 : 0);
      c.fillStyle = 'rgba(15,23,42,0.82)';
      roundRect(c, lx - tw / 2, ly - fs * 0.85, tw, fs * 1.7, 10); c.fill();
      c.fillStyle = '#f8fafc'; c.fillText(text, lx, ly + 1);
      c.direction = 'ltr';
    }
  }

  function drawTree(c, t) {
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(t.x + 5, t.y + 5, t.r, 0, 7); c.fill();
    c.fillStyle = t.c < 0.5 ? '#166534' : '#15803d'; c.beginPath(); c.arc(t.x, t.y, t.r, 0, 7); c.fill();
    c.fillStyle = t.c < 0.5 ? '#22a04a' : '#2fb45a'; c.beginPath(); c.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, 7); c.fill();
  }

  function renderChunk(ix, iy) {
    const cv = document.createElement('canvas');
    cv.width = CH; cv.height = CH;
    const c = cv.getContext('2d');
    const x0 = ix * CH, y0 = iy * CH;
    c.translate(-x0, -y0);
    drawGround(c, x0, y0);
    drawRoadMarks(c);
    for (const lot of lots) {
      if (lot.x1 + SW + 20 < x0 || lot.x0 - SW - 20 > x0 + CH || lot.y1 + SW + 20 < y0 || lot.y0 - SW - 20 > y0 + CH) continue;
      drawLot(c, lot);
    }
    for (const t of trees) if (t.x > x0 - 30 && t.x < x0 + CH + 30 && t.y > y0 - 30 && t.y < y0 + CH + 30) drawTree(c, t);
    // lamp posts
    c.fillStyle = '#1f2937';
    for (const l of lamps) if (l.x > x0 - 10 && l.x < x0 + CH + 10 && l.y > y0 - 10 && l.y < y0 + CH + 10) { c.beginPath(); c.arc(l.x, l.y, 3.5, 0, 7); c.fill(); }
    for (const fn of W.chunkDrawers) fn(c, x0, y0, CH);
    return cv;
  }

  // Draws the part of the city inside the camera rectangle.
  W.chunkDrawers = [];   // extra map parts (the army base) draw themselves into the chunks
  W.chunkCanvas = renderChunk; W.CH = CH;
  W.EXTRA_BUILDINGS = []; W.WALLS = []; // for the 3D view: {x0,y0,x1,y1,h,roof,wall,glass}
  W.mapDrawers = [];
  W.WORLD = MW;          // size of the square the map pictures cover
  W.drawStatic = function (ctx, vx0, vy0, vx1, vy1) {
    const ix0 = Math.floor(vx0 / CH), iy0 = Math.floor(vy0 / CH), ix1 = Math.floor(vx1 / CH), iy1 = Math.floor(vy1 / CH);
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const key = ix + ',' + iy;
      let cv = chunkCache.get(key);
      if (!cv) {
        cv = renderChunk(ix, iy);
        chunkCache.set(key, cv);
        if (chunkCache.size > 24) chunkCache.delete(chunkCache.keys().next().value);
      } else { chunkCache.delete(key); chunkCache.set(key, cv); }
      ctx.drawImage(cv, ix * CH, iy * CH);
    }
  };

  // Small picture of the whole city for the minimap and the GPS.
  W.mapImage = function (size) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const c = cv.getContext('2d');
    const s = size / W.WORLD;
    c.fillStyle = '#1e6f8f'; c.fillRect(0, 0, size, size);
    c.fillStyle = '#3f7d3a'; c.fillRect(0, 0, MW * s, MW * s);
    c.fillStyle = '#4b5563';
    for (let i = 0; i <= N; i++) { c.fillRect(i * P * s, 0, R * s, MW * s); c.fillRect(0, i * P * s, MW * s, R * s); }
    for (const lot of lots) {
      if (lot.kind === 'park') { c.fillStyle = '#22c55e'; c.fillRect(lot.x0 * s, lot.y0 * s, (lot.x1 - lot.x0) * s, (lot.y1 - lot.y0) * s); }
      for (const b of lot.buildings) {
        c.fillStyle = b.big ? '#e2e8f0' : b.house ? '#a16207' : '#94a3b8';
        c.fillRect(b.x0 * s, b.y0 * s, (b.x1 - b.x0) * s, (b.y1 - b.y0) * s);
      }
    }
    for (const fn of W.mapDrawers) fn(c, s);
    return cv;
  };
})();
