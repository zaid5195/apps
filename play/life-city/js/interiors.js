// Building interiors. Each room is a pocket of the world placed out in the sea east of the
// city, so positions, collisions and other players work exactly like outside.
(function () {
  'use strict';
  const LC = window.LC;
  const MW = LC.MW, RW = 960, RH = 640, WALL = 16;

  function room(id, place, name, oy, layout) {
    const x0 = MW + 1400, y0 = oy;
    const R = { id, place, name, x0, y0, x1: x0 + RW, y1: y0 + RH, solids: [], deco: [], spots: [], staff: [], floor: layout.floor };
    const L = (x, y) => ({ x: x0 + x, y: y0 + y });
    const box = (x, y, w, h, kind, extra) => { const b = Object.assign({ x0: x0 + x, y0: y0 + y, x1: x0 + x + w, y1: y0 + y + h, kind }, extra || {}); R.deco.push(b); if (kind !== 'rug' && kind !== 'sign') R.solids.push(b); return b; };
    layout.build(box, L, R);
    R.door = L(RW / 2, RH - 50);
    R.spots.push(Object.assign(L(RW / 2, RH - 34), { id: 'exit', label: '🚪 اطلع برا', r: 34 }));
    return R;
  }
  // offices on the right: a partition with a doorway
  function office(box) {
    box(620, 16, 16, 214, 'wall'); box(620, 300, 16, 30, 'wall');
    box(636, 314, 104, 16, 'wall'); box(820, 314, 124, 16, 'wall');
  }

  const police = room('police_in', 'police', 'مركز الشرطة', 300, {
    floor: ['#cbd5e1', '#b8c2cf'],
    build(box, L, R) {
      // officers' desks
      for (const [x, y] of [[90, 110], [290, 110], [90, 250], [290, 250]]) { box(x, y, 120, 46, 'desk'); box(x + 40, y + 54, 36, 22, 'chair'); }
      R.staff.push(L(148, 175), L(348, 175), L(148, 315), L(348, 315), L(480, 400), L(792, 72));
      office(box);
      box(710, 90, 160, 54, 'desk', { boss: true }); box(772, 60, 40, 24, 'chair');
      box(900, 40, 26, 26, 'plant'); box(650, 40, 26, 26, 'plant');
      box(700, 180, 180, 80, 'rug');
      R.spots.push(Object.assign(L(790, 210), { id: 'boss', label: '🎖️ مكتب الرئيس', r: 40 }));
      // reception
      box(380, 420, 200, 34, 'counter');
      R.spots.push(Object.assign(L(480, 490), { id: 'reception', label: '🛎️ الاستقبال', r: 40 }));
      // wanted board and lockers
      box(900, 400, 26, 90, 'board');
      R.spots.push(Object.assign(L(870, 445), { id: 'board', label: '📋 لوحة المطلوبين', r: 40 }));
      for (let i = 0; i < 5; i++) box(660 + i * 46, 590, 40, 34, 'locker');
      box(40, 560, 26, 26, 'plant'); box(40, 40, 26, 26, 'plant');
      box(430, 520, 100, 70, 'rug');
    },
  });

  const hospital = room('hospital_in', 'hospital', 'المستشفى', 1300, {
    floor: ['#e2e8f0', '#d7dee8'],
    build(box, L, R) {
      // ward
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
        const x = 50 + c * 260, y = 50 + r * 120;
        box(x, y, 110, 54, 'bed'); box(x + 120, y + 8, 30, 30, 'cabinet');
      }
      R.staff.push(L(480, 400), L(220, 130), L(480, 250), L(220, 370), L(860, 455), L(792, 72));
      R.spots.push(Object.assign(L(250, 470), { id: 'bed', label: '🛏️ العلاج', r: 44 }));
      office(box);
      box(710, 90, 160, 54, 'desk', { boss: true }); box(772, 60, 40, 24, 'chair');
      box(900, 40, 26, 26, 'plant');
      box(700, 180, 180, 80, 'rug');
      R.spots.push(Object.assign(L(790, 210), { id: 'boss', label: '🏥 مكتب المدير', r: 40 }));
      box(380, 420, 200, 34, 'counter');
      R.spots.push(Object.assign(L(480, 490), { id: 'reception', label: '🛎️ الاستقبال', r: 40 }));
      box(760, 470, 180, 30, 'counter', { pharmacy: true });
      R.spots.push(Object.assign(L(850, 540), { id: 'pharmacy', label: '💊 الصيدلية', r: 40 }));
      box(40, 570, 26, 26, 'plant');
      box(430, 520, 100, 70, 'rug');
    },
  });

  const ROOMS = [police, hospital];
  LC.ROOMS = ROOMS;
  LC.roomByPlace = { police, hospital };
  LC.roomAt = function (x, y) {
    for (const r of ROOMS) if (x > r.x0 - 80 && x < r.x1 + 80 && y > r.y0 - 80 && y < r.y1 + 80) return r;
    return null;
  };

  // collisions: rooms first, then the city
  const cityHits = LC.hits;
  LC.hits = function (x, y, r) {
    const rm = LC.roomAt(x, y);
    if (!rm) return cityHits(x, y, r);
    if (x - r < rm.x0 + WALL || y - r < rm.y0 + WALL || x + r > rm.x1 - WALL || y + r > rm.y1 - WALL) return true;
    for (const s of rm.solids) {
      const nx = Math.max(s.x0, Math.min(x, s.x1)), ny = Math.max(s.y0, Math.min(y, s.y1));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
    return false;
  };

  LC.drawRoom = function (c, rm, t) {
    // floor tiles
    const T = 48;
    for (let y = rm.y0; y < rm.y1; y += T) for (let x = rm.x0; x < rm.x1; x += T) {
      c.fillStyle = ((x - rm.x0) / T + (y - rm.y0) / T) % 2 ? rm.floor[0] : rm.floor[1];
      c.fillRect(x, y, T, Math.min(T, rm.y1 - y));
    }
    for (const d of rm.deco) {
      const w = d.x1 - d.x0, h = d.y1 - d.y0;
      if (d.kind === 'wall') { c.fillStyle = '#334155'; c.fillRect(d.x0, d.y0, w, h); }
      else if (d.kind === 'rug') { c.fillStyle = rm.place === 'police' ? '#1e3a8a' : '#0f766e'; c.globalAlpha = 0.35; LC.roundRect(c, d.x0, d.y0, w, h, 10); c.fill(); c.globalAlpha = 1; }
      else if (d.kind === 'desk' || d.kind === 'counter') {
        c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(d.x0 + 4, d.y0 + 5, w, h);
        c.fillStyle = d.kind === 'desk' ? (d.boss ? '#78350f' : '#a16207') : d.pharmacy ? '#0e7490' : '#475569';
        LC.roundRect(c, d.x0, d.y0, w, h, 5); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(d.x0 + 3, d.y0 + 3, w - 6, 4);
        if (d.kind === 'desk') { c.fillStyle = '#0f172a'; c.fillRect(d.x0 + w / 2 - 14, d.y0 + 8, 28, 18); c.fillStyle = '#38bdf8'; c.fillRect(d.x0 + w / 2 - 12, d.y0 + 10, 24, 13); c.fillStyle = '#f8fafc'; c.fillRect(d.x0 + 12, d.y0 + 14, 16, 20); }
        if (d.boss) { c.font = '20px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(rm.place === 'police' ? '🎖️' : '🩺', d.x1 - 22, d.y0 + 26); }
      } else if (d.kind === 'chair') { c.fillStyle = '#1f2937'; LC.roundRect(c, d.x0, d.y0, w, h, 6); c.fill(); }
      else if (d.kind === 'plant') { c.fillStyle = '#92400e'; c.beginPath(); c.arc(d.x0 + w / 2, d.y0 + h / 2, w / 2, 0, 7); c.fill(); c.fillStyle = '#16a34a'; c.beginPath(); c.arc(d.x0 + w / 2, d.y0 + h / 2, w / 2.6, 0, 7); c.fill(); }
      else if (d.kind === 'bed') {
        c.fillStyle = '#94a3b8'; LC.roundRect(c, d.x0, d.y0, w, h, 6); c.fill();
        c.fillStyle = '#f8fafc'; LC.roundRect(c, d.x0 + 3, d.y0 + 3, w - 6, h - 6, 5); c.fill();
        c.fillStyle = '#fff'; LC.roundRect(c, d.x0 + 6, d.y0 + 8, 22, h - 16, 6); c.fill();
        c.fillStyle = '#60a5fa'; c.fillRect(d.x0 + 36, d.y0 + 4, w - 40, h - 8);
      } else if (d.kind === 'cabinet') { c.fillStyle = '#cbd5e1'; c.fillRect(d.x0, d.y0, w, h); c.fillStyle = '#ef4444'; c.fillRect(d.x0 + w / 2 - 2, d.y0 + 6, 4, h - 12); c.fillRect(d.x0 + 6, d.y0 + h / 2 - 2, w - 12, 4); }
      else if (d.kind === 'locker') { c.fillStyle = '#64748b'; c.fillRect(d.x0, d.y0, w, h); c.fillStyle = '#334155'; c.fillRect(d.x0 + w / 2 - 1, d.y0 + 4, 2, h - 8); }
      else if (d.kind === 'board') { c.fillStyle = '#a16207'; c.fillRect(d.x0, d.y0, w, h); c.fillStyle = '#fef3c7'; for (let i = 0; i < 3; i++) c.fillRect(d.x0 + 4, d.y0 + 8 + i * 27, w - 8, 20); }
    }
    // outer walls
    c.fillStyle = '#1e293b';
    c.fillRect(rm.x0, rm.y0, rm.x1 - rm.x0, WALL); c.fillRect(rm.x0, rm.y1 - WALL, rm.x1 - rm.x0, WALL);
    c.fillRect(rm.x0, rm.y0, WALL, rm.y1 - rm.y0); c.fillRect(rm.x1 - WALL, rm.y0, WALL, rm.y1 - rm.y0);
    // the way out
    c.fillStyle = '#92400e'; c.fillRect(rm.x0 + RW / 2 - 40, rm.y1 - WALL, 80, WALL);
    // service points
    for (const s of rm.spots) {
      const p = 0.5 + 0.5 * Math.sin(t * 3);
      c.strokeStyle = 'rgba(250,204,21,' + (0.4 + p * 0.4) + ')'; c.lineWidth = 3;
      c.beginPath(); c.arc(s.x, s.y, 20 + p * 4, 0, 7); c.stroke();
    }
  };
})();
