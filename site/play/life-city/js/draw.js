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
  const UNIFORM = { police: '#1e3a8a', medic: '#f8fafc', taxi: null, delivery: '#c2410c' };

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
    c.restore();
  };

  LC.VEH = {
    car_city: { name: 'سيدان صغيرة', emoji: '🚙', price: 1500, color: '#3b82f6', L: 46, Wd: 22, max: 250, acc: 230, turn: 2.7 },
    car_sport: { name: 'سيارة رياضية', emoji: '🏎️', price: 7000, color: '#dc2626', L: 48, Wd: 22, max: 360, acc: 330, turn: 3.0, sport: true },
    car_jeep: { name: 'جيب صحراوي', emoji: '🚙', price: 12000, color: '#4d7c0f', L: 54, Wd: 27, max: 310, acc: 270, turn: 2.6, jeep: true },
    car_super: { name: 'سوبر كار', emoji: '🏎️', price: 20000, color: '#f59e0b', L: 50, Wd: 23, max: 460, acc: 430, turn: 3.3, sport: true },
    taxi: { name: 'تاكسي', emoji: '🚕', color: '#facc15', L: 46, Wd: 22, max: 280, acc: 250, turn: 2.8, job: 'taxi', taxi: true },
    van: { name: 'فان التوصيل', emoji: '🚚', color: '#ea580c', L: 56, Wd: 27, max: 240, acc: 210, turn: 2.4, job: 'delivery', van: true },
    police: { name: 'دورية شرطة', emoji: '🚓', color: '#f8fafc', L: 48, Wd: 23, max: 360, acc: 340, turn: 3.0, job: 'police', lights: true },
    ambulance: { name: 'إسعاف', emoji: '🚑', color: '#f8fafc', L: 58, Wd: 27, max: 310, acc: 270, turn: 2.6, job: 'medic', lights: true, van: true, cross: true },
  };
  LC.JOB_VEH = { taxi: 'taxi', delivery: 'van', police: 'police', medic: 'ambulance' };
  const AI_COLORS = ['#e5e7eb', '#111827', '#9ca3af', '#7f1d1d', '#1e3a8a', '#065f46', '#f5f5f4', '#92400e', '#334155'];
  LC.AI_COLORS = AI_COLORS;

  const rr = (c, x, y, w, h, r) => LC.roundRect(c, x, y, w, h, r);

  // o: {color, brake, t (time, for flashing lights), siren, dmg 0..1}
  LC.drawCar = function (c, x, y, a, type, o) {
    const d = LC.VEH[type] || LC.VEH.car_city;
    const L = d.L, W = d.Wd, col = (o && o.color) || d.color;
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.32)';
    c.save(); c.rotate(a); rr(c, -L / 2 + 4, -W / 2 + 5, L, W, 7); c.fill(); c.restore();
    c.rotate(a);
    // wheels
    c.fillStyle = '#0b0b0b';
    for (const wx of [L * 0.3, -L * 0.3]) for (const wy of [-W / 2 - 1.5, W / 2 - 3]) c.fillRect(wx - 5, wy, 10, 4.5);
    // body
    c.fillStyle = col; rr(c, -L / 2, -W / 2, L, W, d.van ? 4 : 7); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.stroke();
    if (type === 'police') { c.fillStyle = '#1e3a8a'; c.fillRect(-L * 0.18, -W / 2, L * 0.36, W); }
    if (d.van) {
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
