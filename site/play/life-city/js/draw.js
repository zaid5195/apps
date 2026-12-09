// Characters and vehicles, drawn from above with plain canvas shapes.
(function () {
  'use strict';
  const LC = (window.LC = window.LC || {});

  // 12 looks: shirt, skin tone, head (0 hair, 1 long hair, 2 cap, 3 white ghutra, 4 red shemagh, 5 hijab), hair/cover colour
  LC.SKINS = [
    { shirt: '#2563eb', skin: '#e0ac69', head: 0, hair: '#1f1300' },
    { shirt: '#f8fafc', skin: '#c68642', head: 3, hair: '#ffffff' },
    { shirt: '#dc2626', skin: '#f1c27d', head: 4, hair: '#b91c1c' },
    { shirt: '#db2777', skin: '#e0ac69', head: 5, hair: '#111827' },
    { shirt: '#16a34a', skin: '#8d5524', head: 2, hair: '#0f172a' },
    { shirt: '#7c3aed', skin: '#f1c27d', head: 1, hair: '#6b3e1e' },
    { shirt: '#f59e0b', skin: '#c68642', head: 0, hair: '#111827' },
    { shirt: '#0f172a', skin: '#e0ac69', head: 5, hair: '#7c2d12' },
    { shirt: '#0891b2', skin: '#ffdbac', head: 1, hair: '#e3b04b' },
    { shirt: '#f8fafc', skin: '#8d5524', head: 3, hair: '#ffffff' },
    { shirt: '#65a30d', skin: '#ffdbac', head: 2, hair: '#b91c1c' },
    { shirt: '#be123c', skin: '#c68642', head: 4, hair: '#b91c1c' },
  ];
  const UNIFORM = { police: '#1e3a8a', medic: '#f8fafc', taxi: null, delivery: '#c2410c', fire: '#7f1d1d', garbage: '#f97316', bus: '#1e40af', mechanic: '#475569', fisher: '#0e7490', judge: '#111827', lawyer: '#334155', army: '#4b5320' };
  LC.UNIFORM = UNIFORM;

  LC.drawPerson = function (c, x, y, a, skinIdx, walk, job) {
    const s = LC.SKINS[(skinIdx | 0) % LC.SKINS.length];
    const shirt = (job && UNIFORM[job]) || s.shirt;
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.beginPath(); c.ellipse(3, 4, 11, 11, 0, 0, 7); c.fill();
    c.rotate(a);
    const sw = Math.sin(walk) * 5;
    // feet
    c.fillStyle = '#1f2937';
    c.beginPath(); c.ellipse(sw, -4.5, 4, 2.6, 0, 0, 7); c.ellipse(-sw, 4.5, 4, 2.6, 0, 0, 7); c.fill();
    // arms
    c.fillStyle = s.skin;
    c.beginPath(); c.arc(-sw * 0.8, -10, 2.8, 0, 7); c.arc(sw * 0.8, 10, 2.8, 0, 7); c.fill();
    // body
    c.fillStyle = shirt;
    c.beginPath(); c.ellipse(0, 0, 6.5, 10.5, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; c.stroke();
    if (job === 'police') { c.fillStyle = '#facc15'; c.beginPath(); c.arc(2, -5, 1.6, 0, 7); c.fill(); }
    if (job === 'medic') { c.fillStyle = '#ef4444'; c.fillRect(-1, -4, 2, 8); c.fillRect(-4, -1, 8, 2); }
    if (job === 'army') { c.fillStyle = '#2f3a16'; c.beginPath(); c.arc(-2, -4, 2.2, 0, 7); c.arc(2, 5, 2.4, 0, 7); c.arc(-3, 4, 1.6, 0, 7); c.fill(); }
    if (job === 'fire' || job === 'garbage') { c.fillStyle = '#facc15'; c.fillRect(-6, -9, 2, 18); c.fillRect(3, -9, 2, 18); }
    // head
    c.fillStyle = s.skin;
    c.beginPath(); c.arc(1.5, 0, 6.2, 0, 7); c.fill();
    if (s.head === 0) { c.fillStyle = s.hair; c.beginPath(); c.arc(0, 0, 6.2, Math.PI * 0.55, Math.PI * 1.45); c.fill(); }
    else if (s.head === 1) { c.fillStyle = s.hair; c.beginPath(); c.arc(0, 0, 6.6, Math.PI * 0.45, Math.PI * 1.55); c.fill(); c.beginPath(); c.ellipse(-6, 0, 4, 5, 0, 0, 7); c.fill(); }
    else if (s.head === 2) { c.fillStyle = s.hair; c.beginPath(); c.arc(0.5, 0, 6.4, 0, 7); c.fill(); c.fillRect(4, -4, 5, 8); }
    else if (s.head === 3 || s.head === 4) {
      c.fillStyle = s.head === 3 ? '#ffffff' : '#ffffff';
      c.beginPath(); c.ellipse(-1, 0, 8, 8.5, 0, 0, 7); c.fill();
      if (s.head === 4) { c.fillStyle = '#dc2626'; for (let i = -6; i <= 4; i += 3) for (let j = -6; j <= 6; j += 3) if ((i + j) % 2 === 0 && i * i + j * j < 50) c.fillRect(i, j, 1.6, 1.6); }
      c.fillStyle = '#111827'; c.beginPath(); c.arc(-1, 0, 4.2, 0, 7); c.lineWidth = 1.6; c.strokeStyle = '#111827'; c.stroke();
    } else if (s.head === 5) { c.fillStyle = s.hair; c.beginPath(); c.ellipse(0, 0, 7.6, 8, 0, Math.PI * 0.35, Math.PI * 1.65); c.fill(); c.beginPath(); c.ellipse(-4, 0, 5, 8.5, 0, 0, 7); c.fill(); }
    if (job === 'army') { c.fillStyle = '#4b5320'; c.beginPath(); c.arc(0.5, 0, 7, 0, 7); c.fill(); c.strokeStyle = '#2f3a16'; c.lineWidth = 1.2; c.stroke(); c.fillStyle = '#2f3a16'; c.fillRect(-3, -1, 3, 2); }
    c.restore();
  };

  // Speeds in px/s (10 px ≈ 1 m). Kept moderate so the city stays drivable on a phone.
  LC.VEH = {
    car_city: { name: 'سيدان صغيرة', emoji: '🚙', price: 1500, color: '#3b82f6', L: 46, Wd: 22, max: 150, acc: 140, turn: 2.6 },
    car_sport: { name: 'سيارة رياضية', emoji: '🏎️', price: 7000, color: '#dc2626', L: 48, Wd: 22, max: 205, acc: 200, turn: 2.8, sport: true },
    car_jeep: { name: 'جيب صحراوي', emoji: '🚙', price: 12000, color: '#4d7c0f', L: 54, Wd: 27, max: 180, acc: 165, turn: 2.5, jeep: true },
    car_super: { name: 'سوبر كار', emoji: '🏎️', price: 20000, color: '#f59e0b', L: 50, Wd: 23, max: 250, acc: 250, turn: 3.0, sport: true },
    taxi: { name: 'تاكسي', emoji: '🚕', color: '#facc15', L: 46, Wd: 22, max: 160, acc: 150, turn: 2.7, job: 'taxi', taxi: true },
    van: { name: 'فان التوصيل', emoji: '🚚', color: '#ea580c', L: 56, Wd: 27, max: 145, acc: 130, turn: 2.3, job: 'delivery', van: true },
    police: { name: 'دورية شرطة', emoji: '🚓', color: '#f8fafc', L: 48, Wd: 23, max: 205, acc: 200, turn: 2.9, job: 'police', lights: true },
    ambulance: { name: 'إسعاف', emoji: '🚑', color: '#f8fafc', L: 58, Wd: 27, max: 185, acc: 165, turn: 2.5, job: 'medic', lights: true, van: true, cross: true },
    firetruck: { name: 'سيارة إطفاء', emoji: '🚒', color: '#dc2626', L: 66, Wd: 28, max: 170, acc: 140, turn: 2.2, job: 'fire', lights: true, kind: 'fire' },
    bus: { name: 'باص', emoji: '🚌', color: '#f8fafc', L: 86, Wd: 28, max: 140, acc: 110, turn: 1.9, job: 'bus', kind: 'bus' },
    garbage: { name: 'سيارة النظافة', emoji: '🚛', color: '#15803d', L: 62, Wd: 28, max: 130, acc: 110, turn: 2.1, job: 'garbage', kind: 'garbage' },
    tow: { name: 'سطحة', emoji: '🛻', color: '#f59e0b', L: 60, Wd: 27, max: 170, acc: 145, turn: 2.3, job: 'mechanic', kind: 'tow' },
  };
  LC.JOB_VEH = { taxi: 'taxi', delivery: 'van', police: 'police', medic: 'ambulance', fire: 'firetruck', bus: 'bus', garbage: 'garbage', mechanic: 'tow' };
  const AI_COLORS = ['#e5e7eb', '#111827', '#9ca3af', '#7f1d1d', '#1e3a8a', '#065f46', '#f5f5f4', '#92400e', '#334155'];
  LC.AI_COLORS = AI_COLORS;

  const rr = (c, x, y, w, h, r) => LC.roundRect(c, x, y, w, h, r);

  // o: {color, brake, t (time, for flashing lights), siren, dmg 0..1}
  LC.drawCar = function (c, x, y, a, type, o) {
    const d = LC.VEH[type] || LC.VEH.car_city;
    if (d.mil) return LC.drawMil(c, x, y, a, type, o);
    const L = d.L, W = d.Wd, col = (o && o.color) || d.color;
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.32)';
    c.save(); c.rotate(a); rr(c, -L / 2 + 4, -W / 2 + 5, L, W, 7); c.fill(); c.restore();
    if (o && o.neon) {
      c.save(); c.rotate(a); c.globalAlpha = 0.55 + Math.sin(Date.now() / 200) * 0.15;
      c.fillStyle = o.neon; c.shadowColor = o.neon; c.shadowBlur = 18;
      rr(c, -L / 2 - 3, -W / 2 - 4, L + 6, W + 8, 10); c.fill(); c.restore();
    }
    c.rotate(a);
    // wheels
    c.fillStyle = '#0b0b0b';
    for (const wx of [L * 0.3, -L * 0.3]) for (const wy of [-W / 2 - 1.5, W / 2 - 3]) c.fillRect(wx - 5, wy, 10, 4.5);
    // body
    c.fillStyle = col; rr(c, -L / 2, -W / 2, L, W, d.van ? 4 : 7); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.stroke();
    if (type === 'police') { c.fillStyle = '#1e3a8a'; c.fillRect(-L * 0.18, -W / 2, L * 0.36, W); }
    if (d.kind) {
      drawSpecial(c, d, L, W, o);
    } else if (d.van) {
      // cab in front, cargo box behind
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(-L / 2 + 2, -W / 2 + 2, L * 0.62, W - 4);
      c.fillStyle = '#7dd3fc'; rr(c, L * 0.2, -W / 2 + 3, 7, W - 6, 2); c.fill();
      if (d.cross) { c.fillStyle = '#ef4444'; c.fillRect(-L * 0.2 - 2, -7, 4, 14); c.fillRect(-L * 0.2 - 7, -2, 14, 4); c.fillStyle = '#ef4444'; c.fillRect(-L / 2, -W / 2, L * 0.7, 2); c.fillRect(-L / 2, W / 2 - 2, L * 0.7, 2); }
      else { c.fillStyle = '#fff7ed'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.rotate(Math.PI / 2); c.fillText('📦', 0, L * 0.15); c.restore(); }
    } else {
      c.fillStyle = 'rgba(255,255,255,0.14)'; rr(c, L * 0.18, -W / 2 + 3, L * 0.28, W - 6, 4); c.fill(); // hood shine
      c.fillStyle = '#0c4a6e'; // glass
      c.beginPath(); c.moveTo(L * 0.16, -W / 2 + 3); c.lineTo(L * 0.05, -W / 2 + 4); c.lineTo(L * 0.05, W / 2 - 4); c.lineTo(L * 0.16, W / 2 - 3); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(-L * 0.24, -W / 2 + 4); c.lineTo(-L * 0.3, -W / 2 + 5); c.lineTo(-L * 0.3, W / 2 - 5); c.lineTo(-L * 0.24, W / 2 - 4); c.closePath(); c.fill();
      c.fillStyle = col; c.fillRect(-L * 0.24, -W / 2 + 4, L * 0.29, W - 8); // roof
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(-L * 0.24, -W / 2 + 4, L * 0.29, W - 8);
      if (d.sport) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(-L / 2 + 1, -2.5, L - 2, 1.6); c.fillRect(-L / 2 + 1, 1, L - 2, 1.6); }
      if (d.jeep) { c.fillStyle = '#1c1917'; c.fillRect(-L / 2 - 3, -5, 4, 10); }
    }
    if (d.taxi) { c.fillStyle = '#111827'; rr(c, -L * 0.14, -6, 8, 12, 2); c.fill(); c.fillStyle = '#facc15'; c.font = 'bold 5px sans-serif'; c.textAlign = 'center'; c.save(); c.translate(-L * 0.1, 0); c.rotate(Math.PI / 2); c.fillText('TAXI', 0, 2); c.restore(); }
    if (d.lights) {
      const t = (o && o.t) || 0, on = o && o.siren;
      const f = on ? Math.floor(t * 8) % 2 : -1;
      c.fillStyle = f === 0 ? '#ef4444' : '#7f1d1d'; c.fillRect(-L * 0.08, -W / 2 + 3, 5, W / 2 - 3);
      c.fillStyle = f === 1 ? '#3b82f6' : '#1e3a8a'; c.fillRect(-L * 0.08, 0, 5, W / 2 - 3);
      if (on) {
        c.globalAlpha = 0.25; c.fillStyle = f === 0 ? '#ef4444' : '#3b82f6';
        c.beginPath(); c.arc(-L * 0.05, f === 0 ? -6 : 6, 22, 0, 7); c.fill(); c.globalAlpha = 1;
      }
    }
    // lights
    c.fillStyle = '#fef9c3'; c.fillRect(L / 2 - 3, -W / 2 + 2, 3, 5); c.fillRect(L / 2 - 3, W / 2 - 7, 3, 5);
    c.fillStyle = o && o.brake ? '#ff2d2d' : '#991b1b'; c.fillRect(-L / 2, -W / 2 + 2, 3, 5); c.fillRect(-L / 2, W / 2 - 7, 3, 5);
    if (o && o.dmg > 0.6) {
      c.fillStyle = 'rgba(60,60,60,' + (0.3 + 0.3 * Math.sin((o.t || 0) * 9)) + ')';
      c.beginPath(); c.arc(L * 0.38, 0, 9, 0, 7); c.fill();
    }
    c.restore();
  };

  // fire truck, bus, garbage truck and tow truck (front is +x)
  function drawSpecial(c, d, L, W, o) {
    const cab = d.kind === 'bus' ? 0 : L * 0.24;
    if (d.kind === 'bus') {
      c.fillStyle = '#1d4ed8'; c.fillRect(-L / 2, -W / 2, L, 4); c.fillRect(-L / 2, W / 2 - 4, L, 4);
      c.fillStyle = '#7dd3fc'; for (let x = -L / 2 + 8; x < L / 2 - 14; x += 12) { c.fillRect(x, -W / 2 + 1, 9, 3); c.fillRect(x, W / 2 - 4, 9, 3); }
      c.fillStyle = '#0c4a6e'; rr(c, L / 2 - 9, -W / 2 + 3, 6, W - 6, 2); c.fill();
      c.fillStyle = '#e2e8f0'; c.fillRect(-L * 0.3, -6, 14, 12); c.fillRect(L * 0.05, -6, 14, 12); // roof vents
      return;
    }
    // cab
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(L / 2 - cab, -W / 2 + 2, cab - 2, W - 4);
    c.fillStyle = '#7dd3fc'; rr(c, L / 2 - 9, -W / 2 + 3, 6, W - 6, 2); c.fill();
    const bx = -L / 2 + 2, bw = L - cab - 6;
    if (d.kind === 'fire') {
      c.fillStyle = '#9ca3af'; c.fillRect(bx, -4, bw, 8);
      c.strokeStyle = '#e5e7eb'; c.lineWidth = 1.5; c.beginPath();
      for (let x = bx + 4; x < bx + bw; x += 6) { c.moveTo(x, -4); c.lineTo(x, 4); }
      c.stroke();
      c.fillStyle = '#fef08a'; c.fillRect(bx, -W / 2, bw, 2); c.fillRect(bx, W / 2 - 2, bw, 2);
    } else if (d.kind === 'garbage') {
      c.fillStyle = '#166534'; c.fillRect(bx, -W / 2 + 2, bw, W - 4);
      c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; c.beginPath();
      for (let x = bx + 6; x < bx + bw; x += 7) { c.moveTo(x, -W / 2 + 3); c.lineTo(x, W / 2 - 3); }
      c.stroke();
      c.fillStyle = '#f8fafc'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♻', bx + bw / 2, 0);
    } else if (d.kind === 'tow') {
      c.fillStyle = '#57534e'; c.fillRect(bx, -W / 2 + 2, bw, W - 4);
      c.fillStyle = '#1c1917'; c.fillRect(bx - 4, -2, bw * 0.6, 4);
      c.fillStyle = '#facc15'; for (let x = bx + 2; x < bx + bw; x += 10) c.fillRect(x, -W / 2 + 2, 5, 2);
      c.fillStyle = '#fb923c'; c.beginPath(); c.arc(L / 2 - cab / 2, 0, 3, 0, 7); c.fill();
    }
  }

  // headlight cones for the night (drawn with 'destination-out' on the dark layer)
  LC.carLight = function (c, x, y, a, type) {
    const d = LC.VEH[type] || LC.VEH.car_city;
    const fx = x + Math.cos(a) * d.L / 2, fy = y + Math.sin(a) * d.L / 2;
    const g = c.createRadialGradient(fx, fy, 4, fx, fy, 170);
    g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(fx, fy); c.arc(fx, fy, 170, a - 0.42, a + 0.42); c.closePath(); c.fill();
  };
})();
