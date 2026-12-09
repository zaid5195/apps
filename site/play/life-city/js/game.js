// Life City: the game loop, the player, cars, traffic, jobs and every menu.
(function () {
  'use strict';
  if (window.LC_REDIRECT) return; // the app is opening the live game instead
  const LC = window.LC;
  const $ = (id) => document.getElementById(id);
  const MW = LC.MW, P = LC.P, R = LC.R, N = LC.N;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const money = (n) => '$' + Math.floor(n).toLocaleString('en-US');
  const rand = Math.random;

  // ---------------- app settings (from the Android app, or defaults in a browser) ----------------
  const params = new URLSearchParams(location.search);
  const MOCK = params.has('mock');
  let appCfg = { official: true, version: 'web', block: '', online: true, chat: true, news: '' };
  try { if (window.AndroidApp) appCfg = Object.assign(appCfg, JSON.parse(window.AndroidApp.config())); } catch (e) { /* browser */ }
  window.onAppConfig = function (cfg) { appCfg = Object.assign(appCfg, cfg); applyCfg(); };

  const net = LC.createNet(MOCK);

  // ---------------- canvas ----------------
  const cv = $('game'), hud = cv.getContext('2d');
  let ctx = hud, R3ON = false, slowTold = false; // in 3D, ctx is the floor layer and hud is the screen
  const dark = document.createElement('canvas'), dctx = dark.getContext('2d');
  let DPR = 1, VW = 0, VH = 0;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.75);
    VW = window.innerWidth; VH = window.innerHeight;
    cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
    dark.width = Math.round(VW / 2); dark.height = Math.round(VH / 2);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------- state ----------------
  let mode = 'login';
  let me = null;
  const player = { x: MW / 2, y: MW / 2, a: 0, walk: 0, moving: false };
  let inCar = false, myCar = null, siren = false;
  const cam = { x: MW / 2, y: MW / 2, z: 1, shake: 0 };
  const remotes = new Map();
  let onlineList = [];
  let mission = null, waypoint = null;
  let jailUntil = 0, salaryAt = 0, salaryBusy = false, payBusy = false, lastPay = 0;
  const needs = JSON.parse(localStorage.getItem('lc_needs') || 'null') || { hunger: 100, thirst: 100, rest: 0 };
  const settings = JSON.parse(localStorage.getItem('lc_settings') || 'null') || { sound: true, night: true };
  let skinSel = (localStorage.getItem('lc_skin') | 0) % LC.SKINS.length;
  let gameTime = 0;
  let robbery = null, lastCrimeAt = 0, wantedUntil = 0, doubleUntil = 0, lastNewsAt = 0, kickBase = null;
  const stars = (n) => (n > 0 ? '⭐'.repeat(n) : '');

  const JOBS = {
    none: { name: 'بدون وظيفة', emoji: '🚶' },
    taxi: { name: 'سواق تاكسي', emoji: '🚕', desc: 'وصّل الزبائن لوجهاتهم. المشوار: 60$ وأكثر حسب المسافة.', place: 'taxi' },
    delivery: { name: 'مندوب توصيل', emoji: '📦', desc: 'استلم الطلب من شركة التوصيل ووصّله للبيت.', place: 'depot' },
    police: { name: 'شرطي', emoji: '👮', desc: 'دوريات بالمدينة، وتقدر تخالف وتسجن اللاعبين. راتب 250$.', place: 'police' },
    medic: { name: 'مسعف', emoji: '🚑', desc: 'أسعف المصابين ووصّلهم المستشفى. راتب 250$.', place: 'hospital', gov: true },
    fire: { name: 'إطفائي', emoji: '🚒', desc: 'اطفِ الحرائق بالمدينة بسيارة الإطفاء. راتب 250$.', place: 'firestation', gov: true },
    bus: { name: 'سواق باص', emoji: '🚌', desc: 'وقّف عند محطات الباص ونزّل الركاب. راتب 200$.', place: 'busstation', gov: true },
    garbage: { name: 'عامل نظافة', emoji: '🧹', desc: 'اجمع الزبالة من الحاويات وفرّغها بالشركة. راتب 200$.', place: 'cleaning', gov: true },
    mechanic: { name: 'ميكانيكي', emoji: '🔧', desc: 'صلّح السيارات الخربانة بالشوارع بسيارة السحب.', place: 'garage' },
    fisher: { name: 'صياد', emoji: '🎣', desc: 'صِد السمك من أرصفة البحر وبيعه بسوق السمك.', place: 'fishmarket' },
    lawyer: { name: 'محامي', emoji: '💼', desc: 'دافع عن المتهمين في المحكمة: اقرأ الملف واختر خطة الدفاع الصح. راتب 200$.', place: 'court' },
    judge: { name: 'قاضي', emoji: '⚖️', desc: 'احكم في القضايا بالعدل، وفي قضايا اللاعبين المسجونين. راتب 350$. يحتاج رتبة «محامي أول».', place: 'court', gov: true },
  };
  const RANKS = {
    police: ['شرطي', 'عريف', 'رقيب', 'ملازم', 'نقيب'],
    medic: ['مسعف متدرب', 'مسعف', 'مسعف أول', 'طبيب طوارئ', 'استشاري'],
    lawyer: ['محامي متدرب', 'محامي', 'محامي أول', 'مستشار قانوني', 'كبير المحامين'],
    judge: ['قاضي متدرب', 'قاضي', 'قاضي أول', 'رئيس محكمة', 'قاضي القضاة'],
    fire: ['إطفائي متدرب', 'إطفائي', 'رقيب إطفاء', 'ملازم إطفاء', 'قائد الإطفاء'],
    taxi: ['سواق جديد', 'سواق', 'سواق محترف', 'سواق VIP', 'أسطورة التاكسي'],
    fisher: ['صياد مبتدئ', 'صياد', 'صياد ماهر', 'ريّس قارب', 'شيخ الصيادين'],
    mechanic: ['صبي ورشة', 'ميكانيكي', 'ميكانيكي أول', 'خبير محركات', 'معلّم الورشة'],
    default: ['متدرب', 'موظف', 'موظف أول', 'خبير', 'أسطورة'],
  };
  const LV = [0, 10, 30, 60, 100];
  const SEATS = { police_chief: { title: 'رئيس مركز الشرطة', job: 'police', em: '🎖️' }, hospital_director: { title: 'مدير المستشفى', job: 'medic', em: '🏥' } };
  function rankOf(job, p) {
    const xp = ((p || me).xp || {})[job] || 0;
    let l = 0;
    while (l < 4 && xp >= LV[l + 1]) l++;
    return { l, xp, next: LV[l + 1], title: (RANKS[job] || RANKS.default)[l] };
  }
  function titleOf(p) {
    if (p.seat && SEATS[p.seat]) return SEATS[p.seat].em + ' ' + SEATS[p.seat].title;
    if (!p.job || p.job === 'none') return JOBS.none.name;
    const t = rankOf(p.job, p).title;
    return JOBS[p.job].name === t ? t : JOBS[p.job].name + ' · ' + t;
  }
  JOBS.police.gov = true;
  JOBS.army = { name: 'جندي', emoji: '🪖', desc: 'احمِ المدينة: تدريب ودوريات وقوافل، ودبابات وهليكوبترات وطيارات حسب رتبتك. راتب 280$.', place: 'army', gov: true };
  RANKS.army = ['جندي', 'عريف', 'رقيب', 'ملازم', 'نقيب'];
  SEATS.army_commander = { title: 'قائد الجيش', job: 'army', em: '⭐' };

  // ---------------- sound (generated, no files) ----------------
  let audio = null, sirenOsc = null;
  function au() {
    if (!settings.sound) return null;
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function beep(freq, dur, type, vol, when) {
    const a = au(); if (!a) return;
    const t = a.currentTime + (when || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
  }
  const sfx = {
    cash() { beep(988, 0.12, 'square', 0.08); beep(1319, 0.3, 'square', 0.08, 0.1); },
    click() { beep(660, 0.05, 'triangle', 0.08); },
    bad() { beep(220, 0.25, 'sawtooth', 0.08); },
    horn(vol) { beep(370, 0.35, 'square', vol || 0.1); beep(466, 0.35, 'square', (vol || 0.1) * 0.7); },
    chat() { beep(880, 0.08, 'sine', 0.06); },
    hit() { beep(90, 0.2, 'sawtooth', 0.12); },
    shoot() { beep(150, 0.14, 'sawtooth', 0.1); beep(80, 0.2, 'square', 0.06, 0.03); },
    boom(vol) {
      const a = au(); if (!a || vol < 0.01) return;
      const len = 0.7, buf = a.createBuffer(1, (a.sampleRate * len) | 0, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.5);
      const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = Math.min(0.5, vol);
      src.connect(f).connect(g).connect(a.destination); src.start();
    },
  };
  LC.sfx = sfx;
  function setSiren(on) {
    const a = au();
    if (on && a && !sirenOsc) {
      const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain();
      o.type = 'sawtooth'; o.frequency.value = 700; lfo.frequency.value = 1.6; lg.gain.value = 260; g.gain.value = 0.035;
      lfo.connect(lg).connect(o.frequency); o.connect(g).connect(a.destination); o.start(); lfo.start();
      sirenOsc = { o, lfo };
    } else if (!on && sirenOsc) { sirenOsc.o.stop(); sirenOsc.lfo.stop(); sirenOsc = null; }
  }

  // ---------------- UI helpers ----------------
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'onclick') e.addEventListener('click', (ev) => { sfx.click(); attrs[k](ev); });
      else if (k === 'class') e.className = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    for (const k of kids) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  }
  function item(o) {
    return el('button', { class: 'item ' + (o.cls || ''), onclick: o.onClick || (() => {}) },
      el('span', { class: 'em' }, o.em || ''),
      el('span', { class: 'tx' }, el('b', null, o.title), o.sub ? el('span', null, o.sub) : null),
      o.price != null ? el('span', { class: 'pr' }, o.price) : null);
  }
  function toast(text, cls, ms) {
    const t = el('div', { class: 'toast ' + (cls || '') }, text);
    $('toasts').append(t);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => t.remove(), ms || 2600);
  }
  function fail(e) { toast(LC.errorText(e), 'bad'); sfx.bad(); }

  function openSheet(title, nodes) {
    $('sheet-title').textContent = title;
    const b = $('sheet-body'); b.innerHTML = '';
    for (const n of nodes) if (n) b.append(n);
    $('sheet').classList.remove('hidden');
  }
  function closeSheet() { $('sheet').classList.add('hidden'); }
  $('sheet-close').onclick = closeSheet;
  $('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

  const phoneStack = [];
  function phoneShow(title, nodes, push) {
    if (push !== false) phoneStack.push([title, nodes]);
    $('phone-title').textContent = title;
    const b = $('phone-body'); b.innerHTML = '';
    for (const n of (typeof nodes === 'function' ? nodes() : nodes)) if (n) b.append(n);
    $('phone').classList.remove('hidden');
    $('phone-back').style.visibility = phoneStack.length > 1 ? 'visible' : 'hidden';
  }
  function phoneBack() {
    if (phoneStack.length <= 1) return closePhone();
    phoneStack.pop();
    const [t, n] = phoneStack[phoneStack.length - 1];
    phoneShow(t, n, false);
  }
  function closePhone() { phoneStack.length = 0; $('phone').classList.add('hidden'); }
  $('phone-back').onclick = phoneBack;
  $('phone-close').onclick = closePhone;

  window.onAndroidBack = function () {
    if (!$('sheet').classList.contains('hidden')) { closeSheet(); return true; }
    if (!$('chatbox').classList.contains('hidden')) { closeChat(); return true; }
    if (!$('phone').classList.contains('hidden')) { phoneBack(); return true; }
    return false;
  };

  // ---------------- input ----------------
  const keys = new Set();
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      if (e.key === 'Enter' && document.activeElement.id === 'chatin') sendChat();
      if (e.key === 'Escape') closeChat();
      return;
    }
    keys.add(e.key.toLowerCase());
    if (mode !== 'play') return;
    const k = e.key.toLowerCase();
    if (k === 'e') $('btn-action').click();
    if (k === 'f') $('btn-car').click();
    if (k === 'h') $('btn-horn').click();
    if (k === 't') { e.preventDefault(); openChat(); }
    if (k === 'p') $('btn-phone').click();
    if (k === 'g' || k === ' ') { e.preventDefault(); fireWeapon(); }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  const jz = $('joyzone'), jb = $('joy'), kn = $('knob');
  jz.addEventListener('pointerdown', (e) => {
    if (joy.id !== null) return;
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    jb.style.left = e.clientX + 'px'; jb.style.top = e.clientY + 'px'; jb.classList.remove('hidden');
    kn.style.transform = 'translate(0,0)';
    jz.setPointerCapture(e.pointerId);
    au();
  });
  jz.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const m = Math.hypot(dx, dy), max = 55;
    if (m > max) { dx = (dx / m) * max; dy = (dy / m) * max; }
    joy.x = dx / max; joy.y = dy / max;
    kn.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  });
  const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; jb.classList.add('hidden'); };
  jz.addEventListener('pointerup', joyEnd); jz.addEventListener('pointercancel', joyEnd);

  // driving pedals and steering buttons (held down)
  const pedal = { gas: false, brake: false, left: false, right: false };
  for (const [id, k] of [['btn-gas', 'gas'], ['btn-brake', 'brake'], ['btn-left', 'left'], ['btn-right', 'right']]) {
    const b = $(id);
    const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} pedal[k] = true; b.classList.add('on'); };
    const off = () => { pedal[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function inputVec() {
    let x = joy.x, y = joy.y, kb = false;
    if (keys.has('arrowleft') || keys.has('a')) { x = -1; kb = true; }
    if (keys.has('arrowright') || keys.has('d')) { x = 1; kb = true; }
    if (keys.has('arrowup') || keys.has('w')) { y = -1; kb = true; }
    if (keys.has('arrowdown') || keys.has('s')) { y = 1; kb = true; }
    const m = Math.min(1, Math.hypot(x, y));
    return { x, y, m, kb };
  }

  // camera behind the player (3D): where it looks, and dragging on the screen turns it
  let camYaw = -Math.PI / 2, camDrag = null;
  const behindView = () => LC.R3 && LC.R3.active && LC.R3.tp && settings.tp !== false;
  cv.addEventListener('pointerdown', (e) => { if (behindView()) { camDrag = { id: e.pointerId, x: e.clientX, moved: 0 }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} } });
  cv.addEventListener('pointermove', (e) => {
    if (!camDrag || camDrag.id !== e.pointerId) return;
    const dx = e.clientX - camDrag.x; camDrag.x = e.clientX; camDrag.moved += Math.abs(dx);
    camYaw += dx * 0.0075;
  });
  const dragEnd = (e) => { if (camDrag && camDrag.id === e.pointerId) camDrag = null; };
  cv.addEventListener('pointerup', dragEnd); cv.addEventListener('pointercancel', dragEnd);

  // tap a player on the map to open their card
  cv.addEventListener('pointerdown', (e) => {
    if (mode !== 'play') return;
    let wx = cam.x + (e.clientX - VW / 2) / cam.z, wy = cam.y + (e.clientY - VH / 2) / cam.z;
    if (LC.R3 && LC.R3.active) { const w = LC.R3.toWorld(e.clientX, e.clientY); if (w) { wx = w.x; wy = w.y; } }
    let best = null, bd = 40;
    for (const r of remotes.values()) { const d = Math.hypot(r.x - wx, r.y - wy); if (d < bd) { bd = d; best = r; } }
    if (best) playerCard(best);
  });

  // ---------------- traffic and people (local decoration) ----------------
  const ai = [], peds = [];
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], DA = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const laneOff = (dir, center) => (dir === 0 ? center + 24 : dir === 2 ? center - 24 : dir === 1 ? center - 24 : center + 24);

  function spawnAI(c, near) {
    for (let k = 0; k < 30; k++) {
      const horiz = rand() < 0.5, road = (rand() * (N + 1)) | 0, seg = (rand() * N) | 0;
      const along = seg * P + R + 20 + rand() * (P - R - 40);
      const dir = horiz ? (rand() < 0.5 ? 0 : 2) : (rand() < 0.5 ? 1 : 3);
      const center = road * P + R / 2;
      const x = horiz ? along : laneOff(dir, center), y = horiz ? laneOff(dir, center) : along;
      if (near) { const d = Math.hypot(x - near.x, y - near.y); if (d < 520 || d > 1300) continue; }
      Object.assign(c, { x, y, dir, a: DA[dir], v: 0, max: 70 + rand() * 40, color: LC.AI_COLORS[(rand() * LC.AI_COLORS.length) | 0], lastK: '', plan: null, type: rand() < 0.12 ? 'van' : rand() < 0.1 ? 'taxi' : 'car_city' });
      return c;
    }
    return c;
  }
  for (let i = 0; i < 16; i++) ai.push(spawnAI({}, null));

  function obstacleAhead(c, ax, ay) {
    const check = (ox, oy) => {
      const rx = ox - c.x, ry = oy - c.y;
      const fw = rx * ax + ry * ay, lat = Math.abs(rx * ay - ry * ax);
      return fw > 0 && fw < 70 && lat < 20;
    };
    if (myCar && check(myCar.x, myCar.y)) return true;
    if (!inCar && check(player.x, player.y)) return true;
    for (const o of ai) if (o !== c && check(o.x, o.y)) return true;
    for (const r of remotes.values()) if (check(r.x, r.y)) return true;
    return false;
  }

  function updateAI(c, dt) {
    const s = c.dir === 0 || c.dir === 1 ? 1 : -1;
    const horiz = c.dir % 2 === 0;
    let p = horiz ? c.x : c.y;
    const perp = horiz ? c.y : c.x;
    const onSeg = ((p % P) + P) % P >= R;
    if (onSeg && !c.plan) {
      const k = s > 0 ? Math.floor(p / P) + 1 : Math.floor(p / P);
      const entry = s > 0 ? k * P : k * P + R;
      const key = (horiz ? 'h' : 'v') + k + ':' + Math.round(perp);
      if (Math.abs(p - entry) < 12 && c.lastK !== key) {
        c.lastK = key;
        const m = Math.round((perp - R / 2) / P);
        const opts = [];
        if (s > 0 ? k < N : k > 0) opts.push(c.dir, c.dir);
        for (const nd of [(c.dir + 1) % 4, (c.dir + 3) % 4]) {
          const ns = nd === 0 || nd === 1 ? 1 : -1;
          if (ns > 0 ? m < N : m > 0) opts.push(nd);
        }
        const nd = opts.length ? opts[(rand() * opts.length) | 0] : (c.dir + 2) % 4;
        if (nd !== c.dir) c.plan = { dir: nd, at: laneOff(nd, k * P + R / 2) };
      }
    }
    const target = obstacleAhead(c, DX[c.dir], DY[c.dir]) ? 0 : c.max;
    c.v += clamp(target - c.v, -320 * dt, 120 * dt);
    p += s * c.v * dt;
    if (c.plan && (s > 0 ? p >= c.plan.at : p <= c.plan.at)) {
      p = c.plan.at; c.dir = c.plan.dir; c.plan = null;
    }
    if (horiz) c.x = p; else c.y = p;
    if (c.dir % 2 !== (horiz ? 0 : 1)) { /* just turned: keep the new axis */ }
    c.a += angDiff(DA[c.dir], c.a) * Math.min(1, dt * 8);
    if (c.x < -50 || c.y < -50 || c.x > MW + 50 || c.y > MW + 50) spawnAI(c, focus());
  }

  function spawnPed(pd, near) {
    for (let k = 0; k < 20; k++) {
      const li = (rand() * LC.lots.length) | 0, L = LC.lots[li];
      const cx = (L.x0 + L.x1) / 2, cy = (L.y0 + L.y1) / 2;
      if (near && Math.hypot(cx - near.x, cy - near.y) > 1000) continue;
      return Object.assign(pd, { li, t: rand() * 4, dir: rand() < 0.5 ? 1 : -1, sp: 28 + rand() * 22, skin: (rand() * 12) | 0, walk: 0, x: cx, y: cy, a: 0, run: 0 });
    }
    return Object.assign(pd, { li: 24, t: 0, dir: 1, sp: 35, skin: 0, walk: 0, x: MW / 2, y: MW / 2, a: 0, run: 0 });
  }
  for (let i = 0; i < 26; i++) peds.push(spawnPed({}, null));

  function pedPos(pd) {
    const L = LC.lots[pd.li];
    const x0 = L.x0 - 12, y0 = L.y0 - 12, w = L.x1 - L.x0 + 24, h = L.y1 - L.y0 + 24;
    const per = 2 * (w + h);
    let d = ((pd.t % 1) + 1) % 1 * per;
    if (d < w) return [x0 + d, y0, 0];
    d -= w; if (d < h) return [x0 + w, y0 + d, Math.PI / 2];
    d -= h; if (d < w) return [x0 + w - d, y0 + h, Math.PI];
    d -= w; return [x0, y0 + h - d, -Math.PI / 2];
  }
  function updatePed(pd, dt) {
    const L = LC.lots[pd.li];
    const per = 2 * (L.x1 - L.x0 + 24 + L.y1 - L.y0 + 24);
    const car = inCar ? myCar : null;
    if (car && Math.abs(car.v) > 60 && Math.hypot(car.x - pd.x, car.y - pd.y) < 60) pd.run = 1.2;
    pd.run = Math.max(0, pd.run - dt);
    const sp = pd.sp * (pd.run > 0 ? 3 : 1);
    pd.t += (pd.dir * sp * dt) / per;
    const [x, y, a] = pedPos(pd);
    pd.x = x; pd.y = y; pd.a = pd.dir > 0 ? a : a + Math.PI;
    pd.walk += sp * dt * 0.09;
  }

  function focus() { return inCar && myCar ? myCar : player; }

  // ---------------- player and car ----------------
  function placeCarNear(type) {
    const f = focus();
    const lane = LC.nearestLane(f.x, f.y);
    // move along the lane a bit so it doesn't stand inside an intersection
    let x = lane.x, y = lane.y;
    for (let k = 0; k < 8; k++) {
      const inX = ((x % P) + P) % P < R && ((y % P) + P) % P < R;
      if (!inX) break;
      x += Math.cos(lane.a) * 40; y += Math.sin(lane.a) * 40;
    }
    return { type, x, y, a: lane.a, v: 0, dmg: myCar && myCar.type === type ? myCar.dmg : 0, brake: false };
  }
  function spawnCar(type) {
    if (inCar) exitCar(true);
    const inRm = LC.roomAt(player.x, player.y);
    if (inRm) exitRoom(inRm, true);
    myCar = LC.VEH[type].mil ? Object.assign({ type, v: 0, dmg: 0, alt: 0, brake: false }, LC.spawnMil(type)) : placeCarNear(type);
    if (!jailed()) { inCar = true; player.moving = false; }
    toast(LC.VEH[type].emoji + ' ' + LC.VEH[type].name + ' — أنت داخلها، يلا!', 'good');
  }
  function enterCar() {
    if (!myCar || jailed()) return;
    inCar = true; player.moving = false;
    sfx.click();
  }
  function exitCar(force) {
    if (!inCar) return;
    const av = myCar && LC.VEH[myCar.type].air;
    if (av && !force && myCar.alt > 0.02) {
      if (av === 'jet' && !LC.onRunway(myCar.x, myCar.y)) return toast('✈️ عشان تنزل، روح لمدرج القاعدة العسكرية واضغط 🚶 فوقه', 'bad', 3500);
      myCar.land = true; toast('🛬 جاري الهبوط…'); return;
    }
    if (myCar) { myCar.alt = 0; myCar.land = false; }
    inCar = false; myCar.v = 0;
    if (siren) toggleSiren();
    const d = LC.VEH[myCar.type];
    for (const side of [1, -1, 2, -2]) {
      const px = myCar.x + Math.cos(myCar.a + side * Math.PI / 2) * (d.Wd / 2 + 14);
      const py = myCar.y + Math.sin(myCar.a + side * Math.PI / 2) * (d.Wd / 2 + 14);
      if (!LC.hits(px, py, 9)) { player.x = px; player.y = py; return; }
    }
    player.x = myCar.x; player.y = myCar.y;
  }
  function toggleSiren() {
    siren = !siren;
    $('btn-siren').classList.toggle('on', siren);
    setSiren(siren);
  }

  function carHits(c, x, y, a) {
    const d = LC.VEH[c.type], r = d.Wd / 2;
    const fx = Math.cos(a) * (d.L / 2 - r), fy = Math.sin(a) * (d.L / 2 - r);
    return LC.hits(x + fx, y + fy, r) || LC.hits(x - fx, y - fy, r) || LC.hits(x, y, r);
  }

  function updateCar(c, dt, iv) {
    const d = LC.VEH[c.type];
    if (d.air) return updateAir(c, dt, iv);
    const maxV = d.max * (c.dmg > 0.75 ? 0.6 : 1) * (needsLow() ? 0.8 : 1);
    const { throttle, steer } = driveInput(c, iv);
    applyDrive(c, d, dt, throttle, steer, maxV);
  }
  function driveInput(c, iv) {
    let throttle = 0, steer = 0;
    if (pedal.gas || pedal.brake || pedal.left || pedal.right) {
      steer = (pedal.right ? 1 : 0) - (pedal.left ? 1 : 0);
      if (pedal.gas) throttle = 1;
      else if (pedal.brake) throttle = -1;
    } else if (iv.kb) {
      throttle = -iv.y; steer = iv.x;
      if (throttle < 0 && c.v > 0) steer = iv.x;
    } else if (iv.m > 0.18) {
      const ta = Math.atan2(iv.y, iv.x);
      const diff = angDiff(ta, c.a);
      if (Math.abs(diff) > 2.25 && c.v < 70) {
        throttle = -iv.m * 0.6;
        steer = -clamp(angDiff(ta, c.a + Math.PI) * 2.2, -1, 1);
      } else {
        throttle = iv.m * (1 - Math.min(Math.abs(diff) / Math.PI, 1) * 0.55);
        steer = clamp(diff * 2.4, -1, 1);
      }
    }
    return { throttle, steer };
  }
  function updateAir(c, dt, iv) {
    const d = LC.VEH[c.type], jet = d.air === 'jet';
    let { throttle, steer } = driveInput(c, iv);
    if (c.land) throttle = Math.min(throttle, 0);
    if (throttle > 0) c.v += d.acc * throttle * dt;
    else if (throttle < 0) c.v -= (jet ? 170 : 320) * dt;
    else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), (jet ? 30 : 140) * dt);
    const airborne = c.alt > 0.5;
    c.v = clamp(c.v, jet ? 0 : -90, d.max * (c.dmg > 0.75 ? 0.7 : 1));
    if (jet && airborne && !c.land) c.v = Math.max(c.v, 200);
    // climb and descend
    let want = c.land ? 0 : jet ? (c.v > 230 || airborne ? 1 : 0) : 1;
    if (!jet && c.land && c.alt < 0.35 && carHits(c, c.x, c.y, c.a)) { c.land = false; want = 1; toast('🚁 ما تقدر تنزل هنا، دوّر مكان فاضي', 'bad'); }
    c.alt = clamp(c.alt + clamp(want - c.alt, -dt * 0.55, dt * 0.5), 0, 1);
    if (jet && c.land && c.alt < 0.5) c.v = Math.max(0, c.v - 220 * dt);
    c.a += steer * d.turn * dt * (jet ? (c.alt > 0.3 ? 1 : clamp(c.v / 110, -1, 1)) : 1);
    const nx = c.x + Math.cos(c.a) * c.v * dt, ny = c.y + Math.sin(c.a) * c.v * dt;
    if (c.alt > 0.25) { c.x = clamp(nx, -1400, MW + 1400); c.y = clamp(ny, -1400, LC.WORLD + 300); }
    else if (!carHits(c, nx, ny, c.a)) { c.x = nx; c.y = ny; }
    else c.v *= 0.3;
    c.brake = throttle < 0;
    if (c.land && c.alt <= 0.001 && (!jet || c.v < 25)) { c.v = 0; exitCar(true); toast('🛬 هبطت بسلام', 'good'); }
  }
  function applyDrive(c, d, dt, throttle, steer, maxV) {
    c.brake = false;
    if (!d.air) { const k = LC.City.drive(c); maxV *= k.max; steer *= k.turn; }
    if (throttle > 0) { c.v += (c.v < 0 ? 600 : d.acc) * throttle * dt; }
    else if (throttle < 0) {
      if (c.v > 5) { c.v -= 560 * dt; c.brake = true; }
      else c.v += d.acc * 0.7 * throttle * dt;
    } else {
      c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 170 * dt);
    }
    c.v = clamp(c.v, -maxV * 0.35, maxV);
    c.a += steer * d.turn * dt * clamp(c.v / 110, -1, 1);
    const nx = c.x + Math.cos(c.a) * c.v * dt, ny = c.y + Math.sin(c.a) * c.v * dt;
    if (!carHits(c, nx, ny, c.a)) { c.x = nx; c.y = ny; }
    else if (!carHits(c, nx, c.y, c.a)) { c.x = nx; c.v *= 0.9; }
    else if (!carHits(c, c.x, ny, c.a)) { c.y = ny; c.v *= 0.9; }
    else crash(c);
    // bump into traffic
    for (const o of ai) {
      if (Math.hypot(o.x - c.x, o.y - c.y) < (d.L / 2 + 14)) {
        const ang = Math.atan2(c.y - o.y, c.x - o.x);
        c.x += Math.cos(ang) * 4; c.y += Math.sin(ang) * 4;
        if (Math.abs(c.v) > 80) crash(c); else c.v *= 0.5;
      }
    }
  }
  function crash(c) {
    if (Math.abs(c.v) > 110) { c.dmg = Math.min(1, c.dmg + Math.abs(c.v) / 2600); cam.shake = 0.3; sfx.hit(); }
    c.v = -c.v * 0.25;
  }

  let fireCd = 0, firing = false, warKills = 0;
  function fireWeapon() {
    if (!inCar || !myCar || fireCd > 0) return;
    const d = LC.VEH[myCar.type];
    if (!d.weapon) return;
    const f = myCar;
    if (!LC.Army.canFire(f.x, f.y)) { fireCd = 1.5; return toast('🚫 السلاح يشتغل بس داخل القاعدة العسكرية أو وقت الحرب', 'bad'); }
    const W = LC.WEAPONS[d.weapon];
    fireCd = W.cd * LC.Tech.reloadMult();
    const tg = LC.Army.aim(f.x, f.y, f.a, d.weapon);
    const sx = f.x + Math.cos(f.a) * d.L / 2, sy = f.y + Math.sin(f.a) * d.L / 2;
    if (!d.air) myCar.turret = Math.atan2(tg.y - f.y, tg.x - f.x);
    const n = W.multi || 1;
    for (let k = 0; k < n; k++) {
      const ox = (k - (n - 1) / 2) * 40 * Math.cos(f.a + Math.PI / 2), oy = (k - (n - 1) / 2) * 40 * Math.sin(f.a + Math.PI / 2);
      LC.Army.fireH = d.air ? 6 + (myCar.alt || 0) * (d.air === 'jet' ? 230 : 170) : d.L > 60 ? 20 : 14;
      LC.Army.fire(sx, sy, tg.x + ox, tg.y + oy, d.weapon, true, tg.obj);
      LC.Army.fireH = 14;
      net.send('e', { k: 'fx', x: Math.round(sx), y: Math.round(sy), tx: Math.round(tg.x + ox), ty: Math.round(tg.y + oy), w: d.weapon });
    }
    sfx.shoot();
    if (d.weapon === 'shell') cam.shake = Math.max(cam.shake, 0.15);
  }
  {
    const b = $('btn-fire');
    const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} firing = true; b.classList.add('on'); fireWeapon(); };
    const off = () => { firing = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  LC.Army.onBoom = function (x, y, size) {
    const f = focus(), d = Math.hypot(x - f.x, y - f.y);
    if (d < 1000) sfx.boom(0.3 * (1 - d / 1000));
    if (d < 320) cam.shake = Math.max(cam.shake, 0.25);
  };
  LC.Army.onEnemyHit = function (x, y, r) {
    const f = focus();
    if (Math.hypot(x - f.x, y - f.y) > r + 30) return;
    if (inCar && myCar) { myCar.dmg = Math.min(1, myCar.dmg + 0.12 * LC.Tech.armorMult()); toast('💥 انصبت مركبتك! ' + Math.round((1 - myCar.dmg) * 100) + '%', 'bad'); }
    else toast('💥 الانفجار قريب منك! احتمِ', 'bad');
  };
  LC.Army.onKill = function (k) {
    if (k.kind === 'enemy' && k.ai) {
      net.send('e', { k: 'kill', i: k.i });
      toast('🪖 جنودك دمّروا ' + (k.type === 'heli' ? 'هليكوبتر' : k.type === 'tank' ? 'دبابة' : 'زورق') + ' للعدو!', 'good');
      addChat(null, '🪖 جنود ' + me.name + ' دمّروا وحدة للعدو', true);
    } else if (k.kind === 'enemy') {
      net.send('e', { k: 'kill', i: k.i });
      warKills++;
      toast('💥 دمّرت ' + (k.type === 'heli' ? 'هليكوبتر' : k.type === 'tank' ? 'دبابة' : 'زورق') + ' للعدو!', 'good');
      addChat(null, '💥 ' + me.name + ' دمّر وحدة للعدو', true);
    } else if (mission && mission.stage === 'range') {
      mission.kills++; toast('🎯 إصابة! ' + mission.kills + '/5', 'good'); renderMission();
      if (mission.kills >= 5) { toast('🏅 خلصت تدريب الرماية!', 'good'); finishTrip(1500); }
    } else toast('🎯 إصابة!', 'good');
  };
  LC.Army.onWarWon = function () {
    if (me.seat === 'army_commander' || me.is_admin) net.rpc('rp_army_event', { p_kind: 'won' }).catch(() => {});
    toast('🎉 انتصر الجيش! العدو انهزم والمدينة آمنة', 'good', 7000); sfx.cash();
    addChat(null, '🎉 الجيش صدّ الهجوم وحمى المدينة!', true);
    setTimeout(() => LC.Army.endWar(), 3000);
  };
  LC.Army.onWarOver = function () { toast('🏳️ انسحب العدو… انتهت الحرب', 'good', 5000); };
  async function payWar() {
    payBusy = true;
    const n = warKills; warKills = 0;
    try { const r = await net.rpc('rp_job_pay', { p_dist: Math.min(4000, n * 900) }); lastPay = Date.now(); setMe(r.me); toast('+' + money(r.pay) + '  🪖 مكافأة القتال', 'money'); sfx.cash(); } catch (e) { lastPay = Date.now(); }
    payBusy = false;
  }

  function needsLow() { return needs.hunger < 12 || needs.thirst < 12; }
  function jailed() { return Date.now() < jailUntil; }

  function updatePlayer(dt) {
    const iv = inputVec();
    if (jailed()) {
      if (inCar) exitCar(true);
      const j = LC.jail;
      player.x = clamp(player.x, j.x0 + 12, j.x1 - 12); player.y = clamp(player.y, j.y0 + 12, j.y1 - 12);
    }
    if (inCar && myCar) {
      updateCar(myCar, dt, iv);
      player.x = myCar.x; player.y = myCar.y;
      return;
    }
    if (iv.m > 0.15) {
      const sp = 150 * (needsLow() ? 0.6 : 1) * Math.min(1, iv.m * 1.3);
      let a = Math.atan2(iv.y, iv.x);
      if (behindView()) { // up on the stick = forward, where the camera looks
        const fw = -iv.y, rt = iv.x, c = Math.cos(camYaw), s = Math.sin(camYaw);
        a = Math.atan2(fw * s + rt * c, fw * c - rt * s);
      }
      const nx = player.x + Math.cos(a) * sp * dt, ny = player.y + Math.sin(a) * sp * dt;
      const inJail = jailed(), j = LC.jail;
      const ok = (x, y) => !LC.hits(x, y, 9) && (!inJail || (x > j.x0 + 10 && x < j.x1 - 10 && y > j.y0 + 10 && y < j.y1 - 10));
      if (ok(nx, ny)) { player.x = nx; player.y = ny; }
      else if (ok(nx, player.y)) player.x = nx;
      else if (ok(player.x, ny)) player.y = ny;
      player.a = a; player.walk += sp * dt * 0.09; player.moving = true;
    } else player.moving = false;
    if (myCar && myCar.v) { myCar.v = 0; }
  }

  // ---------------- jobs ----------------
  function setMission(m) { mission = m; renderMission(); }

  // ---------------- court ----------------
  function explainCase(cs) {
    return cs.kind === 'guilty' ? 'الأدلة كانت ضده وكان مذنب.' : cs.kind === 'alibi' ? 'كان عنده حجة غياب: ما كان في المكان.' : 'الأدلة كان فيها غلط واضح.';
  }
  function openCase() {
    const m = mission;
    if (!m || !m.cs) return;
    const cs = m.cs;
    const facts = el('div', { class: 'list' });
    cs.facts.forEach((f, i) => facts.append(el('div', { class: 'fact' }, (i + 1) + '. ' + f)));
    const nodes = [
      el('div', { class: 'npcsay' }, '📁 القضية رقم ' + cs.no + ': ' + cs.name + ' — متهم بـ«' + cs.charge + '»'),
      el('div', { class: 'note' }, '🗣️ المتهم يقول: «' + cs.says + '»'),
      el('div', { class: 'note', style: 'font-weight:700' }, '🔎 الأدلة والشهود:'), facts,
    ];
    if (m.job === 'judge') {
      const decide = (guilty) => {
        closeSheet();
        const right = guilty === (cs.kind === 'guilty');
        m.stage = 'wait';
        toast(right ? '✅ حكم عادل! ' + explainCase(cs) : '❌ الحكم كان غلط… ' + explainCase(cs), right ? 'good' : 'bad', 5000);
        addChat(null, '⚖️ حكمت المحكمة على ' + cs.name + ' بـ' + (guilty ? 'الإدانة' : 'البراءة'), true);
        finishTrip(right ? 2000 : 0);
      };
      nodes.push(el('div', { class: 'row2' },
        el('button', { class: 'btn big green', onclick: () => decide(false) }, '🕊️ بريء'),
        el('button', { class: 'btn big red', onclick: () => decide(true) }, '🔨 مذنب')));
    } else {
      const plan = (k) => { closeSheet(); m.pick = k; m.stage = 'plead'; m.hold = 0; toast('🗣️ بدأت المرافعة، خلك عند المحكمة', 'good'); };
      nodes.push(el('div', { class: 'note', style: 'font-weight:700' }, '💼 اختر خطة الدفاع:'), el('div', { class: 'list' },
        item({ em: '🕐', title: 'حجة غياب', sub: 'موكّلي كان في مكان ثاني وقت الحادث', onClick: () => plan('alibi') }),
        item({ em: '🔍', title: 'الأدلة فيها غلط', sub: 'أثبت إن الدليل ما يخص موكّلي', onClick: () => plan('flaw') }),
        item({ em: '🙏', title: 'اعتراف وتخفيف', sub: 'الأدلة قوية… نطلب حكم مخفف', onClick: () => plan('guilty') })));
    }
    openSheet(m.job === 'judge' ? '⚖️ جلسة المحكمة' : '💼 ملف الموكّل', nodes);
  }
  function courtMenu() {
    if (mission && mission.cs && mission.stage === 'case') return openCase();
    const nodes = [el('div', { class: 'note' }, 'هنا تنعقد الجلسات. المحامي يدافع، والقاضي يحكم. والمسجون يقدر يطلب محاكمة من الجوال ← ⚖️ المحكمة.')];
    nodes.push(el('div', { class: 'list' },
      item({ em: '💼', title: 'اشتغل محامي', sub: 'أجر حسب نجاحك في القضايا', onClick: () => workHere('lawyer') }),
      item({ em: '⚖️', title: 'اشتغل قاضي', sub: 'يحتاج رتبة «محامي أول» (30 قضية محاماة)', onClick: () => workHere('judge') }),
      item({ em: '📋', title: 'القضايا والمحاكمات', onClick: () => { closeSheet(); phoneShow('⚖️ المحكمة', courtNodes); } })));
    openSheet('⚖️ المحكمة', nodes);
  }
  function judgeOnline() { for (const r of remotes.values()) if (r.job === 'judge' && !r.jail) return true; return false; }
  function courtNodes() {
    const nodes = [];
    if (jailed()) {
      if (me.trial_asked) nodes.push(el('div', { class: 'note', style: 'font-weight:700' }, '⏳ طلبك عند القاضي، انتظر الحكم.'));
      else nodes.push(el('div', { class: 'note' }, 'تقدر تطلب محاكمة مرة وحدة في كل سجنة. إذا فيه قاضي متصل يحكم فيك، وإذا ما فيه يحكم القاضي الآلي.'),
        el('button', { class: 'btn big blue', onclick: async () => {
          try {
            if (judgeOnline()) { setMe(await net.rpc('rp_request_trial')); net.send('e', { k: 'trial', by: me.name }); toast('⚖️ طلبك وصل للقاضي', 'good'); }
            else {
              const r = await net.rpc('rp_ai_trial'); setMe(r.me);
              toast(r.free ? '⚖️ القاضي الآلي حكم ببراءتك! 🎉' : '⚖️ الحكم: مذنب… كمّل مدتك', r.free ? 'good' : 'bad', 5000);
              addChat(null, '⚖️ ' + me.name + ': ' + (r.free ? 'براءة' : 'إدانة'), true);
            }
            closePhone();
          } catch (e) { fail(e); }
        } }, '⚖️ اطلب محاكمة'));
    }
    if (me.job === 'judge') {
      const list = el('div', { class: 'list' }, el('div', { class: 'note' }, '⏳ نجيب القضايا…'));
      nodes.push(el('div', { class: 'note', style: 'font-weight:700' }, '👥 قضايا اللاعبين المسجونين:'), list);
      net.rpc('rp_trials').then((rows) => {
        list.innerHTML = '';
        if (!rows.length) list.append(el('div', { class: 'note' }, 'ما فيه أحد طالب محاكمة الحين.'));
        for (const t of rows) {
          const v = async (free) => {
            try { setMe(await net.rpc('rp_verdict', { p_to: t.id, p_free: free })); net.send('e', { k: 'verdict', to: t.id, free, by: me.name }); sfx.cash(); toast('⚖️ حكمت: ' + (free ? 'براءة' : 'إدانة') + ' (+$150)', 'good'); addChat(null, '⚖️ القاضي ' + me.name + ' حكم على ' + t.name + ' بـ' + (free ? 'البراءة' : 'الإدانة'), true); phoneShow('⚖️ المحكمة', courtNodes, false); } catch (e) { fail(e); }
          };
          list.append(el('div', { class: 'item' }, el('b', null, '🔒 ' + t.name + ' — باقي ' + t.jailed_for + ' ث'), el('div', { class: 'row2' }, el('button', { class: 'btn green', onclick: () => v(true) }, '🕊️ بريء'), el('button', { class: 'btn red', onclick: () => v(false) }, '🔨 مذنب (+60ث)'))));
        }
      }).catch((e) => { list.innerHTML = ''; list.append(el('div', { class: 'note' }, LC.errorText(e))); });
      if (mission && mission.cs && mission.stage === 'case') nodes.push(el('button', { class: 'btn big', onclick: () => { closePhone(); openCase(); } }, '📁 ملف قضيتك الحالية'));
    }
    if (!nodes.length) nodes.push(el('div', { class: 'note' }, 'ما عندك شي في المحكمة. تبي تصير محامي أو قاضي؟ روح ⚖️ المحكمة.'),
      el('button', { class: 'btn big blue', onclick: () => { const p = LC.placeById.court; waypoint = { x: p.x, y: p.y, label: 'المحكمة' }; closePhone(); } }, '📍 دلّني على المحكمة'));
    return nodes;
  }

  // ---------------- leadership seats ----------------
  function seatSection(box) {
    const job = me.job, seat = Object.keys(SEATS).find((k) => SEATS[k].job === job);
    if (!seat) return;
    box.append(el('div', { class: 'note' }, '⏳'));
    (net.seats ? net.seats() : Promise.resolve([])).then((rows) => {
      box.innerHTML = '';
      const row = rows.find((x) => x.seat === seat) || {};
      const mine = me.seat === seat;
      box.append(el('div', { class: 'note', style: 'font-weight:700' }, SEATS[seat].em + ' ' + SEATS[seat].title + ': ' + (row.name ? row.name + (row.away ? ' (غايب)' : '') : 'المنصب فاضي!')));
      if (mine) box.append(el('button', { class: 'btn red', onclick: async () => { try { setMe(await net.rpc('rp_leave_seat')); toast('استقلت من المنصب'); closePhone(); } catch (e) { fail(e); } } }, 'استقالة من المنصب'));
      else if (seat === 'army_commander') box.append(el('div', { class: 'note' }, '⭐ قائد الجيش يعيّنه الأدمن.'));
      else if (rankOf(job).l >= 3) box.append(el('button', { class: 'btn big green', onclick: async () => {
        try { setMe(await net.rpc('rp_claim_seat', { p_seat: seat })); toast('🎖️ مبروك! صرت ' + SEATS[seat].title, 'good', 5000); sfx.cash(); addChat(null, '🎖️ ' + me.name + ' صار ' + SEATS[seat].title, true); net.send('e', { k: 'dept', job: 'all', by: 'المدينة', msg: me.name + ' صار ' + SEATS[seat].title + ' 🎖️' }); closePhone(); } catch (e) { fail(e); }
      } }, '🎖️ ترشّح للمنصب'));
      else box.append(el('div', { class: 'note' }, 'توصل للمنصب من رتبة «' + (RANKS[job] || RANKS.default)[3] + '» (60 مهمة). المنصب يعطيك راتب أعلى وصلاحيات.'));
    }).catch(() => { box.innerHTML = ''; });
  }
  function chiefNodes() {
    const isChief = me.seat === 'police_chief';
    const inp = el('input', { class: 'field', maxlength: '100', placeholder: isChief ? 'تعميم لكل الشرطة…' : 'تعميم لكل المسعفين…' });
    const nodes = [
      el('div', { class: 'note' }, isChief ? 'أنت المسؤول عن أمن المدينة: تصدر أوامر قبض، تعفو، وتفرج عن المسجونين. وتاخذ 25$ على كل قبض يسويه شرطي.' : 'أنت مدير المستشفى: تاخذ 15$ على كل مهمة يسويها أي مسعف، وتقدر توجه المسعفين.'),
      inp,
      el('button', { class: 'btn big blue', onclick: () => { const t = inp.value.trim(); if (!t) return; net.send('e', { k: 'dept', job: isChief ? 'police' : 'medic', by: me.name, msg: t }); inp.value = ''; toast('📢 انرسل التعميم', 'good'); } }, '📢 أرسل تعميم'),
    ];
    const sjob = isChief ? 'police' : 'medic', dept = isChief ? 'الشرطة' : 'المستشفى';
    const staff = el('div', { class: 'list' });
    const team = [...remotes.values()].filter((r) => r.name && r.name !== '…');
    if (!team.length) staff.append(el('div', { class: 'note' }, 'ما فيه لاعبين متصلين الحين.'));
    for (const r of team) {
      const inDept = r.job === sjob;
      staff.append(el('div', { class: 'item' }, el('b', null, (JOBS[r.job] || JOBS.none).emoji + ' ' + r.name + (r.rk ? ' · ' + r.rk : '')),
        inDept
          ? el('button', { class: 'btn red', onclick: async () => {
            try { setMe(await net.rpc('rp_boss_staff', { p_to: r.id, p_hire: false })); net.send('e', { k: 'fired', to: r.id, by: me.name, msg: '📄 ' + me.name + ' طردك من ' + dept }); addChat(null, '📄 ' + me.name + ' طرد ' + r.name + ' من ' + dept, true); toast('📄 طردت ' + r.name, 'good'); closeSheet(); } catch (e) { fail(e); }
          } }, '📄 اطرده')
          : el('button', { class: 'btn green', onclick: async () => {
            try { setMe(await net.rpc('rp_boss_staff', { p_to: r.id, p_hire: true })); net.send('e', { k: 'hire', to: r.id, job: sjob, by: me.name, dept }); toast('📨 أرسلت عرض توظيف لـ' + r.name, 'good'); } catch (e) { fail(e); }
          } }, '🤝 وظّفه')));
    }
    nodes.push(el('div', { class: 'note', style: 'font-weight:700;margin-top:8px' }, '👔 التوظيف والطرد في ' + dept + ':'),
      el('div', { class: 'note' }, 'لما يكون فيه ' + (isChief ? 'رئيس مركز' : 'مدير') + '، ما أحد يقدر يدخل القسم إلا اللي توظفه أنت. والمطرود يرجع بدون وظيفة.'), staff);
    if (isChief) {
      const list = el('div', { class: 'list' });
      const others = [...remotes.values()].filter((r) => r.name && r.name !== '…' && r.job !== 'police');
      if (!others.length) list.append(el('div', { class: 'note' }, 'ما فيه مواطنين متصلين الحين.'));
      const order = async (r, kind, st, msg) => {
        try { setMe(await net.rpc('rp_chief_order', { p_to: r.id, p_kind: kind, p_stars: st })); net.send('e', { k: 'admin', to: r.id, msg }); toast('✅ تم تنفيذ الأمر', 'good'); } catch (e) { fail(e); }
      };
      for (const r of others) {
        list.append(el('div', { class: 'item' }, el('b', null, (JOBS[r.job] || JOBS.none).emoji + ' ' + r.name + (r.wanted ? ' ' + stars(r.wanted) : '') + (r.jail ? ' 🔒' : '')),
          el('div', { class: 'row2' },
            el('button', { class: 'btn red', onclick: () => order(r, 'warrant', 3, '🎖️ رئيس الشرطة أصدر أمر قبض عليك! ⭐⭐⭐') }, '⭐⭐⭐ قبض'),
            el('button', { class: 'btn green', onclick: () => order(r, 'warrant', 0, '🎖️ رئيس الشرطة عفا عنك') }, '✨ عفو'),
            el('button', { class: 'btn', onclick: () => order(r, 'release', 0, '🎖️ رئيس الشرطة أفرج عنك') }, '🔓 إفراج'))));
      }
      nodes.push(el('div', { class: 'note', style: 'font-weight:700;margin-top:8px' }, '👥 المواطنين:'), list);
    }
    return nodes;
  }

  // ---------------- crime ----------------
  function startRobbery(kind, pl) {
    if (me.job === 'police') return toast('أنت شرطي! 👮 ما تسرق', 'bad');
    if (inCar) return toast('انزل من السيارة أول', 'bad');
    if (jailed() || robbery) return;
    if (kind === 'shop' && Date.now() - lastCrimeAt < 90000) return toast('🚔 الشرطة منتبهة، انتظر ' + Math.ceil((90000 - (Date.now() - lastCrimeAt)) / 1000) + ' ثانية', 'bad');
    closeSheet();
    robbery = { kind, pl, t: 0, dur: kind === 'bank' ? 15 : 8 };
    sfx.bad();
    net.send('e', { k: 'alarm', x: Math.round(pl.x), y: Math.round(pl.y), place: pl.name, by: me.name });
    toast(kind === 'bank' ? '💰 بدأت سرقة البنك! خلك جوا ' + robbery.dur + ' ثانية' : '🔫 بدأت السرقة! خلك جوا المحل ' + robbery.dur + ' ثواني', 'bad', 3000);
    renderMission();
  }
  function updateRobbery(dt) {
    const r = robbery;
    if (!r || r.busy) return;
    if (inCar || jailed() || dist(player, r.pl) > r.pl.r + 30) { robbery = null; toast('❌ فشلت السرقة، طلعت بدري', 'bad'); renderMission(); return; }
    const before = Math.ceil(r.dur - r.t);
    r.t += dt;
    if (Math.ceil(r.dur - r.t) !== before) renderMission();
    if (r.t >= r.dur) { r.busy = true; finishRobbery(r); }
  }
  async function finishRobbery(r) {
    try {
      const res = await net.rpc('rp_crime', { p_kind: r.kind });
      lastCrimeAt = Date.now();
      setMe(res.me); sfx.cash();
      toast('💰 سرقت ' + money(res.loot) + '! صرت مطلوب ' + stars(res.me.wanted) + ' اهرب من الشرطة!', 'money', 5000);
      addChat(null, '🚨 ' + me.name + ' سرق ' + r.pl.name + '! مطلوب ' + stars(res.me.wanted), true);
    } catch (e) { fail(e); }
    robbery = null; renderMission();
  }
  function startMission() {
    if (!me || me.job === 'none') return setMission(null);
    const f = focus();
    if (me.job === 'taxi') setMission({ job: 'taxi', stage: 'pick', target: LC.randomSidewalk(rand, f.x, f.y, 450), npc: (rand() * 12) | 0 });
    else if (me.job === 'delivery') setMission({ job: 'delivery', stage: 'load', target: LC.placeById.depot });
    else if (me.job === 'medic') setMission({ job: 'medic', stage: 'call', target: LC.randomSidewalk(rand, f.x, f.y, 500), npc: (rand() * 12) | 0, treat: 0 });
    else if (me.job === 'police') setMission({ job: 'police', stage: 'patrol', target: LC.randomSidewalk(rand, f.x, f.y, 600) });
    else if (me.job === 'fire') setMission({ job: 'fire', stage: 'fire', target: LC.randomSidewalk(rand, f.x, f.y, 700), hold: 0, from: LC.placeById.firestation });
    else if (me.job === 'bus') {
      const stops = []; let px = f.x, py = f.y;
      for (let i = 0; i < 4; i++) { const t = LC.randomSidewalk(rand, px, py, 600); stops.push(t); px = t.x; py = t.y; }
      setMission({ job: 'bus', stage: 'stop', stops, i: 0, target: stops[0], hold: 0, route: 0, last: { x: f.x, y: f.y } });
    }
    else if (me.job === 'garbage') {
      const bins = []; let px = f.x, py = f.y;
      for (let i = 0; i < 3; i++) { const t = LC.randomSidewalk(rand, px, py, 450); bins.push(t); px = t.x; py = t.y; }
      setMission({ job: 'garbage', stage: 'bin', bins, i: 0, target: bins[0], hold: 0, route: 0, last: { x: f.x, y: f.y } });
    }
    else if (me.job === 'mechanic') setMission({ job: 'mechanic', stage: 'broken', target: LC.randomSidewalk(rand, f.x, f.y, 600), hold: 0, from: { x: f.x, y: f.y }, color: ['#ef4444', '#3b82f6', '#eab308', '#a855f7', '#10b981'][(rand() * 5) | 0] });
    else if (me.job === 'judge' || me.job === 'lawyer') setMission({ job: me.job, stage: 'go', target: LC.placeById.court, cs: LC.makeCase(rand) });
    else if (me.job === 'army') startArmyMission();
    else if (me.job === 'fisher') { const pr = LC.piers[(rand() * LC.piers.length) | 0]; setMission({ job: 'fisher', stage: 'pier', target: { x: pr.x, y: pr.y, a: pr.a }, hold: 0, fish: 0 }); }
  }
  function needVehicle() {
    if (mission && mission.veh) return !(inCar && myCar && mission.veh.indexOf(myCar.type) >= 0);
    const want = me && LC.JOB_VEH[me.job];
    if (!want) return false;
    return !(inCar && myCar && myCar.type === want);
  }
  function renderMission() {
    const m = mission, box = $('mission');
    if (robbery) { box.textContent = (robbery.kind === 'bank' ? '💰 تسرق البنك… ' : '🔫 تسرق المحل… ') + Math.max(0, Math.ceil(robbery.dur - robbery.t)) + ' ث — لا تطلع!'; box.classList.remove('hidden'); return; }
    if (!m) { box.classList.add('hidden'); return; }
    let t = '';
    const vt = LC.VEH[LC.JOB_VEH[m.job]];
    if (m.veh && needVehicle()) t = 'اركب ' + m.veh.map((v) => LC.VEH[v].emoji + ' ' + LC.VEH[v].name).join(' أو ') + ' (من القاعدة العسكرية)';
    else if (m.stage === 'drill') t = m.hold > 0 ? '🫡 تمام… ' + Math.ceil(3 - m.hold) + ' ث' : '🎖️ روح ساحة العرض في القاعدة للتمام';
    else if (m.stage === 'range') t = '🎯 دمّر الأهداف في ميدان الرماية: ' + m.kills + '/5 (اضغط 🔥)';
    else if (m.stage === 'apatrol') t = '🪖 دورية عسكرية: نقطة ' + (m.i + 1) + ' من ' + m.pts.length;
    else if (m.stage === 'convoy') t = '🚛 وصّل الإمدادات العسكرية إلى ' + m.dest;
    else if (vt && needVehicle()) t = 'اركب ' + vt.emoji + ' ' + vt.name + ' عشان تشتغل';
    else if (m.stage === 'pick') t = '🙋 روح للزبون اللي ينتظرك';
    else if (m.stage === 'drop') t = '🚕 وصّل الزبون لوجهته';
    else if (m.stage === 'load') t = '📦 استلم الطلب من شركة التوصيل';
    else if (m.stage === 'deliver') t = '🏠 وصّل الطلب للبيت';
    else if (m.stage === 'call') t = '🚨 بلاغ: شخص مصاب يحتاج إسعاف';
    else if (m.stage === 'treat') t = '🩺 جاري الإسعاف… ' + Math.ceil(2.5 - m.treat) + ' ث';
    else if (m.stage === 'hospital') t = '🏥 وصّل المصاب للمستشفى';
    else if (m.stage === 'patrol') t = '🚓 دورية: روح للنقطة المحددة';
    else if (m.stage === 'fire') t = m.hold > 0 ? '💦 جاري الإطفاء… ' + Math.ceil(4 - m.hold) + ' ث' : '🔥 حريق! روح اطفيه';
    else if (m.stage === 'stop') t = m.hold > 0 ? '🚏 الركاب ينزلون ويركبون…' : '🚌 روح للمحطة ' + (m.i + 1) + ' من ' + m.stops.length + ' ووقّف';
    else if (m.stage === 'bin') t = m.hold > 0 ? '🗑️ جاري تفريغ الحاوية…' : '🗑️ اجمع الزبالة: حاوية ' + (m.i + 1) + ' من ' + m.bins.length;
    else if (m.stage === 'dump') t = '🏭 فرّغ الزبالة بشركة النظافة';
    else if (m.stage === 'broken') t = m.hold > 0 ? '🔧 جاري التصليح… ' + Math.ceil(3 - m.hold) + ' ث' : '🚗 سيارة خربانة تحتاج تصليح';
    else if (m.stage === 'pier') t = m.hold > 0 ? '🎣 تصطاد… ' + Math.ceil(6 - m.hold) + ' ث' : '🎣 روح لرصيف الصيد على البحر (مشي)';
    else if (m.stage === 'sell') t = '🐟 معك ' + m.fish + ' سمكات، بعهم بسوق السمك';
    else if (m.stage === 'go') t = m.job === 'judge' ? '⚖️ عندك جلسة: روح المحكمة' : '💼 موكّلك ينتظرك في المحكمة';
    else if (m.stage === 'case') t = m.job === 'judge' ? '⚖️ افتح ملف القضية من باب المحكمة واحكم' : '💼 افتح ملف موكّلك من باب المحكمة';
    else if (m.stage === 'plead') t = '🗣️ تترافع قدام القاضي… ' + Math.max(0, Math.ceil(4 - m.hold)) + ' ث';
    const f = focus();
    if (m.target && !needVehicle() && m.stage !== 'treat' && !(m.hold > 0)) t += ' — ' + Math.round(dist(f, m.target) / 10) + 'م';
    box.textContent = t; box.classList.remove('hidden');
  }
  function arrived(r) {
    return inCar && myCar && dist(myCar, mission.target) < (r || 64) && Math.abs(myCar.v) < 45;
  }
  function updateMission(dt) {
    const m = mission;
    if (!m || jailed()) return;
    if (needVehicle()) return;
    if (m.stage === 'pick' && arrived()) { m.stage = 'drop'; m.from = { x: m.target.x, y: m.target.y }; m.target = LC.randomSidewalk(rand, m.from.x, m.from.y, 900); toast('🙋 الزبون ركب! وصّله', 'good'); }
    else if (m.stage === 'drop' && arrived()) finishTrip(dist(m.from, m.target));
    else if (m.stage === 'load' && arrived(80)) { m.stage = 'deliver'; m.from = { x: m.target.x, y: m.target.y }; const hs = LC.houses.filter((h) => dist(h, m.from) > 700 && dist(h, m.from) < 2400); m.target = hs[(rand() * hs.length) | 0]; toast('📦 استلمت الطلب', 'good'); }
    else if (m.stage === 'deliver' && arrived(80)) finishTrip(dist(m.from, m.target));
    else if (m.stage === 'call' && arrived()) { m.stage = 'treat'; m.treat = 0; }
    else if (m.stage === 'treat') {
      if (arrived(90)) { m.treat += dt; if (m.treat >= 2.5) { m.stage = 'hospital'; m.from = { x: m.target.x, y: m.target.y }; m.target = LC.placeById.hospital; toast('🚑 المصاب معك، روح المستشفى', 'good'); } }
      else m.stage = 'call';
    }
    else if (m.stage === 'hospital' && arrived(90)) finishTrip(dist(m.from, m.target));
    else if (m.stage === 'patrol' && arrived(80)) finishTrip(0);
    else if (m.stage === 'fire') {
      if (arrived(110)) { m.hold += dt; if (m.hold >= 4) { toast('🔥 طفيت الحريق!', 'good'); finishTrip(dist(m.from, m.target)); } }
      else m.hold = 0;
    }
    else if (m.stage === 'stop' || m.stage === 'bin') {
      if (arrived(80) && Math.abs(myCar.v) < 20) {
        m.hold += dt;
        if (m.hold >= 1.5) {
          m.route += dist(m.last, m.target); m.last = { x: m.target.x, y: m.target.y }; m.hold = 0; m.i++;
          const list = m.stops || m.bins;
          if (m.i < list.length) { m.target = list[m.i]; toast(m.job === 'bus' ? '🚏 ركاب جدد ركبوا' : '🗑️ تم', 'good'); }
          else if (m.job === 'bus') finishTrip(m.route);
          else { m.stage = 'dump'; m.target = LC.placeById.cleaning; toast('🚛 الشاحنة مليانة، روح الشركة', 'good'); }
        }
      } else m.hold = 0;
    }
    else if (m.stage === 'dump' && arrived(100)) finishTrip(m.route + dist(m.last, m.target));
    else if (m.stage === 'broken') {
      if (arrived(90)) { m.hold += dt; if (m.hold >= 3) { toast('🔧 صلّحت السيارة!', 'good'); finishTrip(dist(m.from, m.target)); } }
      else m.hold = 0;
    }
    else if (m.stage === 'pier') {
      if (!inCar && dist(player, m.target) < 40) { m.hold += dt; if (m.hold >= 6) { m.fish = 2 + ((rand() * 4) | 0); m.stage = 'sell'; m.hold = 0; m.from = { x: m.target.x, y: m.target.y }; m.target = LC.placeById.fishmarket; toast('🐟 صدت ' + m.fish + ' سمكات!', 'good'); } }
      else m.hold = 0;
    }
    else if (m.stage === 'drill') {
      if (dist(focus(), m.target) < 120) { m.hold += dt; if (m.hold >= 3) { toast('🫡 تمام يا قائد!', 'good'); finishTrip(400); } }
      else m.hold = 0;
    }
    else if (m.stage === 'apatrol' && arrived(90)) {
      m.route += dist(m.last, m.target); m.last = { x: m.target.x, y: m.target.y }; m.i++;
      if (m.i < m.pts.length) { m.target = m.pts[m.i]; toast('✅ النقطة آمنة', 'good'); } else finishTrip(m.route);
    }
    else if (m.stage === 'convoy' && arrived(100)) { toast('📦 وصلت الإمدادات', 'good'); finishTrip(dist(m.from, m.target)); }
    else if (m.stage === 'sell' && dist(focus(), m.target) < 100) finishTrip(dist(m.from, m.target) + m.fish * 300);
    else if (m.stage === 'go' && dist(focus(), m.target) < 90 && (!inCar || Math.abs(myCar.v) < 40)) { m.stage = 'case'; openCase(); }
    else if (m.stage === 'plead') {
      if (dist(focus(), m.target) < 120) { m.hold += dt; if (m.hold >= 4) { m.stage = 'wait'; const win = m.pick === m.cs.kind; toast(win ? '🏆 كسبت القضية! ' + m.cs.name + ' يشكرك' : '😞 خسرت القضية… ' + explainCase(m.cs), win ? 'good' : 'bad', 5000); finishTrip(win ? 2000 : 300); } }
      else m.hold = 0;
    }
  }
  function startArmyMission() {
    const lvl = rankOf('army').l, f = focus();
    const opts = ['drill', 'patrol', 'patrol', 'convoy'];
    if (lvl >= 1 || me.is_admin) opts.push('range', 'range');
    const k = opts[(rand() * opts.length) | 0];
    if (k === 'drill') setMission({ job: 'army', stage: 'drill', target: LC.PARADE_C, hold: 0 });
    else if (k === 'range') setMission({ job: 'army', stage: 'range', target: LC.placeById.range, kills: 0, veh: ['tank', 'heli', 'jet'] });
    else if (k === 'patrol') {
      const pts = []; let px = MW / 2, py = MW / 2;
      for (let i = 0; i < 3; i++) { const t = LC.randomSidewalk(rand, px, py, 700); pts.push(t); px = t.x; py = t.y; }
      setMission({ job: 'army', stage: 'apatrol', pts, i: 0, target: pts[0], veh: ['army_jeep', 'tank'], route: 0, last: { x: f.x, y: f.y } });
    } else {
      const ids = ['police', 'hospital', 'firestation', 'hall'], id = ids[(rand() * ids.length) | 0];
      setMission({ job: 'army', stage: 'convoy', target: LC.placeById[id], dest: LC.placeById[id].name, from: LC.placeById.armory, veh: ['army_truck'] });
    }
  }
  async function finishTrip(d) {
    if (payBusy) return;
    payBusy = true;
    const job = mission.job;
    mission.stage = 'wait'; mission.target = null;
    const wait = Math.max(0, 12500 - (Date.now() - lastPay));
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const r = await net.rpc('rp_job_pay', { p_dist: Math.round(d) });
      lastPay = Date.now();
      setMe(r.me);
      toast('+' + money(r.pay) + '  ' + JOBS[job].emoji, 'money');
      sfx.cash();
      if (r.level_up) setTimeout(() => { toast('🎉 ترقية! صرت «' + rankOf(job).title + '» — راتبك وأجرك زادوا', 'good', 5000); sfx.cash(); addChat(null, '🎖️ ' + me.name + ' ترقّى إلى ' + rankOf(job).title, true); }, 900);
    } catch (e) { fail(e); }
    payBusy = false;
    if (me.job === job) setTimeout(startMission, 1200); else setMission(null);
  }

  async function chooseJob(job) {
    try {
      const p = await net.rpc('rp_set_job', { p_job: job });
      setMe(p);
      net.updatePresence(me);
      closeSheet(); closePhone();
      if (job === 'none') { setMission(null); toast('تركت الوظيفة'); return; }
      toast('🎉 صرت ' + JOBS[job].name + '!', 'good');
      if (LC.JOB_VEH[job]) spawnCar(LC.JOB_VEH[job]);
      startMission();
    } catch (e) { fail(e); }
  }

  // ---------------- profile ----------------
  function setMe(p) {
    const jobChanged = me && me.job !== p.job;
    const wantedChanged = me && ((me.wanted || 0) !== (p.wanted || 0) || me.rankTitle !== titleOf(p) || (me.gang || null) !== (p.gang || null) || (me.spouse || null) !== (p.spouse || null));
    p.rankTitle = titleOf(p);
    if (kickBase != null && p.kicked_at > kickBase) return kicked();
    me = p;
    wantedUntil = p.wanted > 0 ? Date.now() + p.wanted_for * 1000 : 0;
    doubleUntil = p.double_for > 0 ? Date.now() + p.double_for * 1000 : 0;
    salaryAt = Date.now() + p.salary_in * 1000;
    const wasJailed = jailed();
    jailUntil = p.jailed_for > 0 ? Date.now() + p.jailed_for * 1000 : 0;
    if (jailed() && !wasJailed) { const j = LC.jail; player.x = (j.x0 + j.x1) / 2; player.y = (j.y0 + j.y1) / 2; if (inCar) exitCar(); toast('🔒 انقبض عليك! ' + p.jailed_for + ' ثانية في السجن', 'bad', 4000); }
    if (jobChanged || wantedChanged) net.updatePresence(me);
    renderHud();
  }
  async function refreshMe() {
    try { setMe(await net.rpc('rp_me')); } catch (e) { if (String(e.message || '').indexOf('banned') >= 0) kicked(); }
  }
  function kicked() {
    try { sessionStorage.setItem('lc_kicked', '1'); } catch (e) { /* ignore */ }
    location.reload();
  }
  function myHouse() {
    if (!me) return null;
    const hi = LC.City.homeIdx();
    if (hi != null) return LC.houses[hi];
    let h = 0;
    for (const ch of me.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return LC.houses[h % LC.houses.length];
  }

  function renderHud() {
    if (!me) return;
    $('money').textContent = money(me.money);
    const j = JOBS[me.job] || JOBS.none;
    $('jobline').textContent = j.emoji + ' ' + me.name + ' · ' + me.rankTitle + (me.wanted > 0 ? ' ' + stars(me.wanted) : '');
    $('hunger').style.transform = 'scaleX(' + clamp(needs.hunger / 100, 0, 1) + ')';
    $('thirst').style.transform = 'scaleX(' + clamp(needs.thirst / 100, 0, 1) + ')';
    $('hunger').style.background = needs.hunger < 25 ? '#ef4444' : '#f59e0b';
    $('thirst').style.background = needs.thirst < 25 ? '#ef4444' : '#38bdf8';
  }

  // ---------------- network ----------------
  let lastSend = 0, lastSent = '', knownCount = 0;
  function sendState(now) {
    const f = focus();
    const interval = (inCar && Math.abs(myCar.v) > 5) || player.moving || cops.length ? 160 : 2000;
    if (now - lastSend < interval) return;
    const st = {
      i: me.id, x: Math.round(f.x), y: Math.round(f.y), a: +(inCar ? myCar.a : player.a).toFixed(2),
      v: inCar ? myCar.type : '', sp: inCar ? Math.round(myCar.v) : 0, s: siren ? 1 : 0, w: player.moving ? 1 : 0,
      c: myCar && !inCar ? [myCar.type, Math.round(myCar.x), Math.round(myCar.y), +myCar.a.toFixed(2)] : 0,
      j: jailed() ? 1 : 0,
      h: inCar && myCar.alt ? +myCar.alt.toFixed(2) : 0,
      md: inCar ? LC.City.myMd(myCar.type) : 0,
      tu: inCar && myCar.turret != null ? +myCar.turret.toFixed(2) : undefined,
      cp: cops.length ? cops.map((c) => [Math.round(c.x), Math.round(c.y), +c.a.toFixed(1)]) : 0,
    };
    const key = JSON.stringify(st);
    if (key === lastSent && now - lastSend < 4000) return;
    lastSend = now; lastSent = key;
    net.send('s', st);
  }
  net.onPlayers = function (list) {
    onlineList = list.filter((p) => p && p.id);
    const ids = new Set(onlineList.map((p) => p.id));
    for (const p of onlineList) {
      if (me && p.id === me.id) continue;
      let r = remotes.get(p.id);
      if (!r) { r = { id: p.id, x: -999, y: -999, tx: -999, ty: -999, a: 0, ta: 0, walk: 0, v: '', car: 0, seen: 0 }; remotes.set(p.id, r); }
      Object.assign(r, { name: p.name, skin: p.skin, job: p.job, admin: p.admin, wanted: p.wanted | 0, rk: p.rk || '', seat: p.seat || '', g: p.g || null, sp: p.sp || null });
    }
    for (const id of [...remotes.keys()]) if (!ids.has(id)) remotes.delete(id);
    // someone new arrived: send our position right away so they see us
    if (onlineList.length > knownCount) { lastSend = 0; lastSent = ''; }
    knownCount = onlineList.length;
    $('netdot').textContent = '🟢 ' + onlineList.length + ' متصل';
  };
  net.onState = function (s) {
    if (!s || !me || s.i === me.id) return;
    let r = remotes.get(s.i);
    if (!r) { r = { id: s.i, name: '…', skin: 0, job: 'none', x: s.x, y: s.y, tx: s.x, ty: s.y, a: s.a, ta: s.a, walk: 0 }; remotes.set(s.i, r); }
    if (r.x < -900 || Math.hypot(s.x - r.x, s.y - r.y) > 400) { r.x = s.x; r.y = s.y; r.a = s.a; }
    r.tx = s.x; r.ty = s.y; r.ta = s.a; r.v = s.v || ''; r.sp = s.sp; r.s = s.s; r.w = s.w; r.car = s.c || 0; r.jail = s.j; r.cops = s.cp || 0; r.h = s.h || 0; r.tu = s.tu; r.md = s.md || 0; r.seen = performance.now();
  };
  net.onChat = function (m) {
    if (!m || !m.m) return;
    const r = remotes.get(m.i);
    const name = r ? r.name : m.n || '؟';
    addChat(name, String(m.m).slice(0, 90));
    if (r) { r.bubble = String(m.m).slice(0, 60); r.bubbleT = performance.now(); }
    sfx.chat();
  };
  net.onEvent = function (e) {
    if (!e || !me) return;
    if (LC.City.onEvent(e)) return;
    if (LC.Scenes.onEvent(e)) return;
    if (LC.Tech.onEvent(e)) return;
    if (e.k === 'sq' && Array.isArray(e.ids) && e.o) { LC.Army.order(e.ids.slice(0, 40), e.o); return; }
    if (e.k === 'sqf') { LC.Army.barrage(e.x, e.y, false); return; }
    if (e.k === 'horn') { const f = focus(); const d = Math.hypot(e.x - f.x, e.y - f.y); if (d < 700) sfx.horn(0.1 * (1 - d / 700)); return; }
    if (e.k === 'alarm') {
      addChat(null, '🚨 بلاغ: سرقة في ' + e.place + '!', true);
      if (me.job === 'police') { toast('🚨 بلاغ: سرقة في ' + e.place + '! روح بسرعة', 'bad', 5000); sfx.bad(); waypoint = { x: e.x, y: e.y, label: '🚨 ' + e.place }; }
      else { const f = focus(); if (Math.hypot(e.x - f.x, e.y - f.y) < 600) toast('🚨 فيه سرقة قريبة منك!', 'bad'); }
      return;
    }
    if (e.k === 'news') { checkNews(true); return; }
    if (e.k === 'fx') { LC.Army.remoteShot(e); return; }
    if (e.k === 'kill') { LC.Army.killUnit(e.i); return; }
    if (e.k === 'war') {
      LC.Army.startWar(e.seed, e.t0, e.until);
      toast(me.job === 'army' ? '🚨 هجوم على المدينة! يا جندي، روح القاعدة وخذ دبابة أو طيارة ودافع!' : '🚨 هجوم على المدينة! ابعد عن الشوارع، الجيش يتصدى', 'bad', 8000);
      addChat(null, '🚨 ' + (e.by || 'القائد') + ': هجوم على المدينة!', true); sfx.bad(); setTimeout(() => sfx.bad(), 400);
      if (me.job === 'army') waypoint = { x: LC.placeById.armory.x, y: LC.placeById.armory.y, label: 'مستودع الأسلحة' };
      return;
    }
    if (e.k === 'war_end') { LC.Army.endWar(); toast('🏳️ القائد أوقف الحرب', 'good'); return; }
    if (e.k === 'airshow') { LC.Army.startAirshow(e.t0); toast('✈️ عرض جوي فوق المدينة! طالع السما 👀', 'good', 6000); return; }
    if (e.k === 'rally') { if (me.job === 'army') { waypoint = { x: e.x, y: e.y, label: '⭐ القائد' }; toast('⭐ القائد ' + e.by + ' يستدعيك! اتبع السهم', 'good', 5000); sfx.chat(); } return; }
    if (e.k === 'trial') { if (me.job === 'judge') { toast('⚖️ ' + e.by + ' طلب محاكمة! افتح الجوال ← المحكمة', 'good', 5000); sfx.chat(); } return; }
    if (e.k === 'dept') { if (e.job === 'all' || me.job === e.job) { toast('📢 ' + e.by + ': ' + String(e.msg).slice(0, 100), 'good', 6000); sfx.chat(); } return; }
    if (e.to !== me.id) return;
    if (e.k === 'promo') { toast((e.up ? '🎖️ مبروك! القائد رقّاك إلى «' : '⬇️ القائد نزّل رتبتك إلى «') + e.title + '»', e.up ? 'good' : 'bad', 5000); if (e.up) sfx.cash(); setTimeout(refreshMe, 400); return; }
    if (e.k === 'hire') {
      sfx.chat();
      openSheet('📨 عرض توظيف', [
        el('div', { class: 'npcsay' }, '«' + e.by + ' يبيك تشتغل معه في ' + (e.dept || '') + '»'),
        el('div', { class: 'row2' },
          el('button', { class: 'btn green', onclick: () => chooseJob(e.job) }, '✅ أقبل'),
          el('button', { class: 'btn', onclick: closeSheet }, '❌ لا شكرًا'))]);
      return;
    }
    if (e.msg) toast(String(e.msg).slice(0, 80), 'bad', 4000);
    if (e.k === 'pay') { toast('💸 ' + e.by + ' حوّل لك ' + money(e.amt), 'money', 3500); sfx.cash(); }
    if (e.k === 'fine') { toast('👮 ' + e.by + ' خالفك ' + money(e.amt), 'bad', 4000); sfx.bad(); }
    if (e.k === 'arrest') { toast('👮 ' + e.by + ' قبض عليك!', 'bad', 4000); }
    if (e.k === 'verdict') { toast('⚖️ القاضي ' + e.by + ' حكم: ' + (e.free ? 'براءة! 🎉' : 'مذنب (+60 ثانية)'), e.free ? 'good' : 'bad', 5000); }
    setTimeout(refreshMe, 400);
  };
  net.onStatus = function (st) {
    if (st === 'SUBSCRIBED') { $('netdot').textContent = '🟢 متصل'; }
    else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') $('netdot').textContent = '🔴 يعيد الاتصال…';
  };

  // ---------------- chat ----------------
  let lastChat = 0;
  function addChat(name, text, sys) {
    const box = $('chatlog');
    const d = el('div', sys ? { class: 'sys' } : null);
    if (name) { d.append(el('b', null, name + ': ')); }
    d.append(text);
    box.append(d);
    while (box.children.length > 6) box.firstChild.remove();
    setTimeout(() => d.remove(), 25000);
  }
  function openChat() {
    if (!appCfg.chat) return toast('الدردشة متوقفة مؤقتًا', 'bad');
    $('chatbox').classList.remove('hidden');
    $('chatin').focus();
  }
  function closeChat() { $('chatbox').classList.add('hidden'); $('chatin').blur(); }
  function sendChat() {
    const t = $('chatin').value.trim();
    if (!t) return closeChat();
    if (Date.now() - lastChat < 2000) return toast('شوي شوي على الدردشة', 'bad');
    lastChat = Date.now();
    net.send('c', { i: me.id, n: me.name, m: t.slice(0, 90) });
    addChat(me.name, t.slice(0, 90));
    player.bubble = t.slice(0, 60); player.bubbleT = performance.now();
    $('chatin').value = '';
    closeChat();
  }
  $('btn-chat').onclick = openChat;
  $('chatsend').onclick = sendChat;
  $('chatclose').onclick = closeChat;

  // ---------------- buttons ----------------
  let action = null;
  $('btn-action').onclick = () => { if (action) { sfx.click(); action.fn(); } };
  $('btn-car').onclick = () => { if (inCar) exitCar(); else if (myCar && dist(player, myCar) < 60) enterCar(); };
  $('btn-horn').onclick = () => { sfx.horn(); const f = focus(); net.send('e', { k: 'horn', x: Math.round(f.x), y: Math.round(f.y) }); };
  $('btn-siren').onclick = toggleSiren;
  $('btn-phone').onclick = () => { if ($('phone').classList.contains('hidden')) phoneHome(); else closePhone(); };

  function updateButtons() {
    const f = focus();
    action = null;
    const slow = !inCar || Math.abs(myCar.v) < 40;
    if (slow) {
      const rm = curRoom();
      if (rm) for (const s of rm.spots) if (dist(f, s) < s.r) { action = { label: s.label, fn: () => roomSpot(rm, s) }; break; }
      if (!action) action = LC.Scenes.action(f, inCar);
      if (!action) action = LC.City.action(f, inCar);
      if (!action) for (const pl of LC.places) if (dist(f, pl) < pl.r + (inCar ? 26 : 0)) { action = { label: pl.emoji + ' ' + pl.name, fn: () => openPlace(pl) }; break; }
      const h = myHouse();
      if (!action && me && me.house && h && dist(f, h) < 40) action = { label: '🏠 بيتي', fn: openHouse };
      if (!action && !inCar) for (const n of npcs) if (dist(f, n) < 46) { action = { label: '💬 ' + n.name, fn: () => talkTo(n) }; break; }
      if (!action && !inCar) { const so = LC.Army.nearSoldier(f.x, f.y, 40); if (so) action = { label: '💬 ' + so.name.split(' ')[0], fn: () => talkSoldier(so) }; }
      if (!action && !inCar) for (const n of LC.Life.people) if (n.st && (n.st.mode === 'stand' || n.st.mode === 'walk') && dist(f, n) < 40) { action = { label: '💬 ' + n.name.split(' ')[0], fn: () => talkLife(n) }; break; }
      if (!action && !inCar) {
        for (const r of remotes.values()) if (Math.hypot(r.x - player.x, r.y - player.y) < 46) { action = { label: '👤 ' + r.name, fn: () => playerCard(r) }; break; }
      }
    }
    const ab = $('btn-action');
    if (action) { ab.textContent = action.label; ab.classList.remove('hidden'); } else ab.classList.add('hidden');
    const cb = $('btn-car');
    const canEnter = !inCar && myCar && dist(player, myCar) < 60 && !jailed();
    cb.classList.toggle('hidden', !(inCar || canEnter));
    cb.textContent = inCar ? '🚶' : '🚗';
    $('btn-horn').classList.toggle('hidden', !inCar);
    document.body.classList.toggle('driving', inCar);
    $('steer').classList.toggle('hidden', !inCar);
    $('pedals').classList.toggle('hidden', !inCar);
    if (!inCar) for (const k in pedal) pedal[k] = false; else { joy.x = joy.y = 0; joy.id = null; }
    $('btn-siren').classList.toggle('hidden', !(inCar && LC.VEH[myCar.type].lights));
    $('btn-fire').classList.toggle('hidden', !(inCar && LC.VEH[myCar.type].weapon));
    if (inCar && LC.VEH[myCar.type].air) $('btn-car').textContent = myCar.alt > 0.02 ? '🛬' : '🚶';
  }

  // ---------------- places ----------------
  function openPlace(pl) {
    if (pl.id === 'hall') { jobMenu(); return $('sheet-body').append(...LC.City.hallExtra()); }
    if (pl.id === 'bank') return openSheet('🏦 البنك', bankNodes().concat(me.job === 'police' ? [] : [el('button', { class: 'btn big red', style: 'margin-top:10px', onclick: () => startRobbery('bank', pl) }, '💰 اسرق البنك (+4 ⭐)')], LC.City.bankExtra()));
    if (pl.id === 'market' || pl.id === 'shop') return foodMenu(pl);
    if (pl.id === 'dealer') return dealerMenu();
    if (pl.id === 'garage') { garageMenu(); return $('sheet-body').append(...LC.City.garageExtra()); }
    if (pl.id === 'estate') return LC.City.estateMenu();
    if (pl.id === 'taxi') return workHere('taxi');
    if (pl.id === 'depot') return workHere('delivery');
    if (pl.id === 'police') return policeMenu();
    if (pl.id === 'hospital') return hospitalMenu();
    if (pl.id === 'firestation') return workHere('fire');
    if (pl.id === 'busstation') return workHere('bus');
    if (pl.id === 'cleaning') return workHere('garbage');
    if (pl.id === 'fishmarket') return workHere('fisher');
    if (pl.id === 'court') { if (mission && mission.cs && mission.stage === 'case') return openCase(); courtMenu(); return $('sheet-body').append(...LC.City.courtExtra()); }
    if (pl.id === 'army') return openSheet('⭐ قيادة الجيش', armyNodes(true));
    if (pl.id === 'armory') return armoryMenu('ground');
    if (pl.id === 'airbase') return armoryMenu('air');
    if (pl.id === 'range') return rangeMenu();
    if (pl.id === 'techlab') return LC.Tech.labMenu();
    if (pl.id === 'techfactory') return armoryMenu('tech');
  }
  function jobMenu() {
    const nodes = [el('div', { class: 'note' }, 'اختر وظيفتك. بعد ما تختار تطلع لك مركبة العمل جنبك وتبدأ المهمات. الراتب يوصل كل 10 دقايق.')];
    const add = (title, keys) => {
      const list = el('div', { class: 'list' });
      for (const k of keys) list.append(item({ em: JOBS[k].emoji, title: JOBS[k].name + (me.job === k ? ' ✅' : ''), sub: JOBS[k].desc, cls: me.job === k ? 'on' : '', onClick: () => chooseJob(k) }));
      nodes.push(el('div', { class: 'note', style: 'font-weight:700;margin-top:8px' }, title), list);
    };
    const keys = Object.keys(JOBS).filter((k) => k !== 'none');
    add('🏛️ وظائف حكومية', keys.filter((k) => JOBS[k].gov));
    add('🧰 وظائف مدنية', keys.filter((k) => !JOBS[k].gov));
    if (me.job !== 'none') nodes.push(el('div', { class: 'list' }, item({ em: '🚫', title: 'اترك الوظيفة', onClick: () => chooseJob('none') })));
    openSheet('🏛️ البلدية — الوظائف', nodes);
  }
  function workHere(job) {
    const j = JOBS[job], vt = LC.JOB_VEH[job];
    openSheet(j.emoji + ' ' + j.name, [
      el('div', { class: 'note' }, j.desc),
      me.job !== job
        ? el('button', { class: 'btn big green', onclick: () => chooseJob(job) }, '💼 اشتغل هنا')
        : vt
          ? el('button', { class: 'btn big green', onclick: () => { closeSheet(); spawnCar(vt); if (!mission) startMission(); } }, LC.VEH[vt].emoji + ' طلّع مركبة العمل')
          : el('button', { class: 'btn big green', onclick: () => { closeSheet(); startMission(); } }, '🔄 مهمة جديدة'),
    ]);
  }
  function foodMenu(pl) {
    const buy = async (it) => {
      try {
        setMe(await net.rpc('rp_buy', { p_item: it }));
        if (it === 'food') needs.hunger = Math.min(100, needs.hunger + 45);
        else needs.thirst = Math.min(100, needs.thirst + 45);
        renderHud(); sfx.cash(); toast(it === 'food' ? '😋 لذيذ!' : '🥤 ارتويت', 'good');
      } catch (e) { fail(e); }
    };
    openSheet(pl.emoji + ' ' + pl.name, [el('div', { class: 'list' },
      item({ em: '🍔', title: 'وجبة', sub: 'تشبعك +45', price: '$25', onClick: () => buy('food') }),
      item({ em: '🥤', title: 'مشروب بارد', sub: 'يرويك +45', price: '$10', onClick: () => buy('drink') }),
      me.job === 'police' ? null : item({ em: '🔫', title: 'اسرق المحل', sub: 'فلوس سريعة… بس تصير مطلوب ⭐⭐ والشرطة تدورك', cls: 'dim', onClick: () => startRobbery('shop', pl) }))].concat(pl.id === 'shop' ? LC.City.bizNodes(pl) : []));
  }
  function dealerMenu() {
    const list = el('div', { class: 'list' });
    for (const k of ['car_city', 'car_sport', 'car_jeep', 'car_super']) {
      const v = LC.VEH[k], owned = me.cars.indexOf(k) >= 0;
      list.append(item({
        em: v.emoji, title: v.name + (owned ? ' ✅' : ''), sub: 'السرعة ' + Math.round(v.max / 2) + ' كم/س', price: owned ? 'طلّعها' : money(v.price),
        onClick: async () => {
          if (owned) { closeSheet(); return spawnCar(k); }
          try { setMe(await net.rpc('rp_buy', { p_item: k })); sfx.cash(); toast('🎉 مبروك السيارة الجديدة!', 'good', 3500); closeSheet(); spawnCar(k); }
          catch (e) { fail(e); }
        },
      }));
    }
    openSheet('🚗 معرض السيارات', [el('div', { class: 'note' }, 'السيارة تبقى لك للأبد. طلّعها أي وقت من الجوال ← سياراتي.'), list]);
  }
  function garageMenu() {
    const dmg = myCar ? Math.round(myCar.dmg * 100) : 0;
    openSheet('🔧 الورشة', [
      el('div', { class: 'note' }, myCar ? 'حالة سيارتك: ' + (100 - dmg) + '%' : 'ما معك سيارة.'),
      el('button', { class: 'btn big green', onclick: async () => {
        if (!myCar || dmg < 1) return toast('سيارتك سليمة 👌');
        try { setMe(await net.rpc('rp_buy', { p_item: 'repair' })); myCar.dmg = 0; sfx.cash(); toast('🔧 صارت مثل الجديدة', 'good'); closeSheet(); } catch (e) { fail(e); }
      } }, '🔧 تصليح — $150'),
      el('button', { class: 'btn big blue', onclick: () => { closeSheet(); workHere('mechanic'); } }, me.job === 'mechanic' ? '🔧 شغلي كميكانيكي' : '🧰 اشتغل ميكانيكي'),
    ]);
  }
  function estateMenu() {
    const h = myHouse();
    const nodes = [el('div', { class: 'note' }, 'البيت يعطيك مكان ترتاح فيه (يرجّع الجوع والعطش)، ونقطة بداية، و+50$ على كل راتب.')];
    if (me.house) nodes.push(el('button', { class: 'btn big blue', onclick: () => { waypoint = { x: h.x, y: h.y, label: 'بيتي' }; closeSheet(); toast('📍 حددنا بيتك على الخريطة'); } }, '📍 وين بيتي؟'));
    else nodes.push(el('button', { class: 'btn big green', onclick: async () => {
      try { setMe(await net.rpc('rp_buy', { p_item: 'house' })); sfx.cash(); toast('🏠 مبروك البيت!', 'good', 3500); waypoint = { x: h.x, y: h.y, label: 'بيتي' }; closeSheet(); } catch (e) { fail(e); }
    } }, '🏠 اشتر بيت — $15,000'));
    openSheet('🏠 العقارات', nodes);
  }
  function openHouse() {
    const ready = Date.now() - (needs.rest || 0) > 5 * 60 * 1000;
    openSheet('🏠 بيتي', [
      el('div', { class: 'note' }, 'ارتاح في بيتك: يرجع الجوع والعطش 100%. (مرة كل 5 دقايق)'),
      el('button', { class: 'btn big green', onclick: () => {
        if (!ready) return toast('ارتحت قبل شوي 😴', 'bad');
        needs.hunger = needs.thirst = 100; needs.rest = Date.now(); renderHud(); closeSheet(); toast('😴 ارتحت، صحتك تمام', 'good');
      } }, '😴 استرح'),
    ]);
  }
  function policeMenu() {
    const nodes = [];
    const inside = !!curRoom();
    if (!inside) nodes.push(el('button', { class: 'btn big blue', onclick: () => enterRoom('police') }, '🚪 ادخل المركز'));
    if (me.wanted > 0 && me.job !== 'police') nodes.push(el('button', { class: 'btn big red', onclick: surrender }, '🙌 سلّم نفسك ' + stars(me.wanted)));
    if (me.job === 'police') {
      nodes.push(el('div', { class: 'note' }, 'أنت شرطي 👮. اضغط على أي لاعب قريب منك تقدر تخالفه أو تقبض عليه (يدخل السجن 60 ثانية).'));
      nodes.push(el('button', { class: 'btn big blue', onclick: () => { closeSheet(); spawnCar('police'); } }, '🚓 طلّع الدورية'));
    } else nodes.push(el('div', { class: 'note' }, 'مركز شرطة المدينة. تبي تصير شرطي؟ قدّم هنا. (إذا فيه رئيس مركز، هو اللي يوظفك)'), el('button', { class: 'btn big green', onclick: () => chooseJob('police') }, '👮 قدّم على الشرطة'));
    openSheet('🚓 مركز الشرطة', nodes);
  }
  function hospitalMenu() {
    const nodes = [el('div', { class: 'note' }, 'مستشفى المدينة.')];
    if (!curRoom()) nodes.push(el('button', { class: 'btn big blue', onclick: () => enterRoom('hospital') }, '🚪 ادخل المستشفى'));
    nodes.push(el('button', { class: 'btn big green', onclick: treat }, '🩺 علاج كامل — $35'));
    if (me.job !== 'medic') nodes.push(el('button', { class: 'btn big green', onclick: () => chooseJob('medic') }, '🚑 اشتغل مسعف'));
    else nodes.push(el('button', { class: 'btn big blue', onclick: () => { closeSheet(); spawnCar('ambulance'); } }, '🚑 طلّع الإسعاف'));
    openSheet('🏥 المستشفى', nodes);
  }

  // ---------------- the army ----------------
  const isCommander = () => me.seat === 'army_commander';
  LC.rankLevel = (job) => rankOf(job).l;
  function armyAllowed(type) {
    if (LC.VEH[type].tech && !LC.Tech.has(LC.VEH[type].tech)) return false;
    if (me.is_admin || isCommander()) return true;
    return me.job === 'army' && rankOf('army').l >= LC.VEH[type].rank;
  }
  function armoryMenu(kind) {
    const title = kind === 'air' ? '✈️ القاعدة الجوية' : kind === 'tech' ? '🏭 مصنع الأسلحة المتقدمة' : '🔫 مستودع الأسلحة';
    if (me.job !== 'army' && !me.is_admin) return openSheet(title, [el('div', { class: 'note' }, '⛔ هذا للعسكريين بس. انضم للجيش من مبنى قيادة الجيش ⭐')]);
    const list = el('div', { class: 'list' });
    for (const t of kind === 'air' ? LC.ARMY_AIR : kind === 'tech' ? LC.ARMY_TECH : LC.ARMY_GROUND) {
      const v = LC.VEH[t], ok = armyAllowed(t), noTech = v.tech && !LC.Tech.has(v.tech);
      list.append(item({ em: v.emoji, title: v.name + (v.weapon ? ' · ' + LC.WEAPONS[v.weapon].name : ''),
        sub: ok ? 'السرعة ' + Math.round(v.max / 2) + ' كم/س' + (v.air ? ' · تطير' : '') : noTech ? '🔬 تحتاج تطوير «' + LC.Tech.TECHS[v.tech].name + '» في مختبر الأبحاث' : '🔒 تحتاج رتبة «' + RANKS.army[v.rank] + '»', cls: ok ? '' : 'dim', price: ok ? 'طلّعها' : '🔒',
        onClick: () => {
          if (noTech) return toast('🔬 لازم الجيش يطوّر «' + LC.Tech.TECHS[v.tech].name + '» في مختبر الأبحاث أول', 'bad');
          if (!ok) return toast('🔒 لازم توصل رتبة «' + RANKS.army[v.rank] + '» أو القائد يرقّيك', 'bad');
          closeSheet(); spawnCar(t);
          if (v.air === 'jet') toast('✈️ اضغط بنزين على المدرج لين تطير. 🔥 للصواريخ، 🚶 للهبوط على المدرج', 'good', 6000);
          else if (v.air) toast('🚁 أنت طاير! 🔥 للصواريخ، 🚶 للهبوط', 'good', 5000);
          else if (v.weapon) toast('🪖 اضغط 🔥 للإطلاق — التصويب تلقائي على أقرب هدف قدامك', 'good', 5000);
        } }));
    }
    openSheet(title, [el('div', { class: 'note' }, kind === 'tech' ? 'أسلحة المستقبل: كل وحدة تنفتح لما الجيش يطوّرها في مختبر الأبحاث 🔬. الطيارات تطلع على المدرج التجريبي.' : kind === 'air' ? 'الهليكوبتر تطير من المهبط، والطيارة تقلع من المدرج. السلاح يشتغل داخل القاعدة أو وقت الحرب.' : 'المركبات العسكرية. كل ما ارتفعت رتبتك فتحت مركبات أقوى.'), list]);
  }
  function rangeMenu() {
    const nodes = [el('div', { class: 'note' }, '🎯 ادخل الميدان بدبابة أو هليكوبتر أو طيارة واضغط 🔥. التصويب تلقائي على أقرب هدف قدامك. الأهداف ترجع بعد شوي.')];
    if (me.job === 'army') nodes.push(el('button', { class: 'btn big green', onclick: () => {
      if (rankOf('army').l < 1 && !me.is_admin) return toast('🔒 تدريب الرماية من رتبة «عريف»', 'bad');
      closeSheet(); setMission({ job: 'army', stage: 'range', target: LC.placeById.range, kills: 0, veh: ['tank', 'heli', 'jet'] });
    } }, '🎯 ابدأ تدريب الرماية'));
    openSheet('🎯 ميدان الرماية', nodes);
  }
  async function takeCommand() {
    try {
      await net.rpc('rp_admin_seat', { p_seat: 'army_commander', p_to: me.id });
      await refreshMe(); net.updatePresence(me);
      toast('⭐ أنت الحين قائد الجيش!', 'good', 5000); sfx.cash();
      net.send('e', { k: 'dept', job: 'all', by: 'المدينة', msg: me.name + ' صار قائد الجيش ⭐' });
      closeSheet(); closePhone(); startMission();
    } catch (e) { fail(e); }
  }
  function armyNodes(sheet) {
    const close = () => { closeSheet(); closePhone(); };
    const box = el('div', { class: 'note', style: 'font-weight:700' }, '⏳');
    (net.seats ? net.seats() : Promise.resolve([])).then((rows) => { const r = rows.find((x) => x.seat === 'army_commander') || {}; box.textContent = '⭐ قائد الجيش: ' + (r.name || 'ما فيه قائد'); }).catch(() => box.remove());
    const nodes = [el('div', { class: 'note' }, 'جيش مدينة الحياة يحمي المدينة من أي هجوم. عنده دبابات وهليكوبترات هجومية وطيارات مقاتلة، وميدان رماية ومدرج طائرات.'), box];
    if (me.job !== 'army') {
      nodes.push(el('div', { class: 'note' }, 'إذا فيه قائد، هو اللي يوظفك ويرقّيك.'), el('button', { class: 'btn big green', onclick: () => chooseJob('army') }, '🪖 انضم للجيش'));
    } else {
      const rk = rankOf('army');
      nodes.push(el('div', { class: 'note' }, '🎖️ رتبتك: ' + (isCommander() ? 'قائد الجيش' : rk.title) + (rk.next ? ' · ' + rk.xp + '/' + rk.next + ' للترقية' : '')),
        el('div', { class: 'note' }, '🔓 همر وشاحنة ومدرعة: جندي · 🪖 دبابة ومسيّرة: عريف · 🚁 هليكوبتر وراجمة صواريخ: رقيب · ✈️ مقاتلة: ملازم'),
        el('button', { class: 'btn big blue', onclick: () => { close(); startMission(); } }, '🎯 مهمة عسكرية جديدة'));
    }
    if (canOrder()) nodes.push(el('button', { class: 'btn big', style: 'background:#3f6212', onclick: () => { closePhone(); orderSheet(null); } }, '📻 لاسلكي الجيش — أعط أوامر للجنود'));
    if (isCommander()) nodes.push(el('button', { class: 'btn big', style: 'background:#a16207', onclick: () => (sheet ? openSheet('⭐ مكتب القائد', commanderNodes()) : phoneShow('⭐ مكتب القائد', commanderNodes)) }, '⭐ مكتب القائد'));
    else if (me.is_admin) nodes.push(el('button', { class: 'btn big', style: 'background:#a16207', onclick: takeCommand }, '⭐ استلم قيادة الجيش'));
    if (!sheet) nodes.push(el('button', { class: 'btn', onclick: () => { waypoint = { x: LC.placeById.army.x, y: LC.placeById.army.y, label: 'قيادة الجيش' }; closePhone(); toast('📍 الطريق للقاعدة العسكرية'); } }, '📍 دلّني على القاعدة'));
    return nodes;
  }
  function startWarNow() {
    const t0 = Date.now(), seed = (t0 % 100000) | 0, until = t0 + 6 * 60000;
    LC.Army.startWar(seed, t0, until); net.send('e', { k: 'war', seed, t0, until, by: me.name }); net.rpc('rp_army_event', { p_kind: 'war' }).then(() => LC.City.load(true)).catch(() => {});
    addChat(null, '🚨 هجوم على المدينة! الجيش يتصدى', true); toast('🚨 بدأ الهجوم! خذ دبابة أو طيارة ودافع', 'bad', 5000); sfx.bad();
  }
  function stopWarNow() { LC.Army.endWar(); net.send('e', { k: 'war_end', by: me.name }); toast('🏳️ أوقفت الحرب'); }
  function startAirshowNow() { const t0 = Date.now(); LC.Army.startAirshow(t0); net.send('e', { k: 'airshow', t0 }); net.rpc('rp_army_event', { p_kind: 'show' }).catch(() => {}); toast('✈️ بدأ العرض الجوي', 'good'); }
  function commanderNodes() {
    const close = () => { closeSheet(); closePhone(); };
    const ord = el('input', { class: 'field', maxlength: '100', placeholder: 'أمر لكل الجنود…' });
    const pub = el('input', { class: 'field', maxlength: '100', placeholder: 'بيان لكل المدينة…' });
    const w = LC.Army.war();
    const nodes = [
      el('div', { class: 'note' }, 'أنت القائد ⭐: توظف وتطرد وترقّي الجنود، وتعلن الحرب والعروض الجوية.'),
      ord, el('button', { class: 'btn blue', onclick: () => { const t = ord.value.trim(); if (!t) return; net.send('e', { k: 'dept', job: 'army', by: '⭐ القائد ' + me.name, msg: t }); ord.value = ''; toast('📢 وصل الأمر للجنود', 'good'); } }, '📢 أرسل أمر للجيش'),
      pub, el('button', { class: 'btn blue', onclick: () => { const t = pub.value.trim(); if (!t) return; net.send('e', { k: 'dept', job: 'all', by: '⭐ قائد الجيش', msg: t }); addChat(null, '⭐ بيان الجيش: ' + t, true); pub.value = ''; toast('📢 انرسل البيان', 'good'); } }, '📢 بيان للمدينة'),
      w ? el('button', { class: 'btn big', onclick: () => { stopWarNow(); close(); } }, '🏳️ أوقف الحرب')
        : el('button', { class: 'btn big red', onclick: () => { startWarNow(); close(); } }, '🚨 هجوم على المدينة (حرب 6 دقايق)'),
      el('div', { class: 'row2' },
        el('button', { class: 'btn', onclick: () => { startAirshowNow(); close(); } }, '✈️ عرض جوي'),
        el('button', { class: 'btn', onclick: () => { const f = focus(); net.send('e', { k: 'rally', x: Math.round(f.x), y: Math.round(f.y), by: me.name }); toast('📍 استدعيت الجنود لمكانك', 'good'); close(); } }, '📍 استدعِ الجنود')),
    ];
    const list = el('div', { class: 'list' });
    const team = [...remotes.values()].filter((r) => r.name && r.name !== '…');
    if (!team.length) list.append(el('div', { class: 'note' }, 'ما فيه لاعبين متصلين الحين.'));
    for (const r of team) {
      const soldier = r.job === 'army';
      const promote = async (up) => {
        try { const res = await net.rpc('rp_army_promote', { p_to: r.id, p_up: up }); setMe(res.me); const title = RANKS.army[res.level]; net.send('e', { k: 'promo', to: r.id, up, by: me.name, title }); toast((up ? '⬆️ رقّيت ' : '⬇️ نزّلت ') + r.name + ' إلى ' + title, 'good'); if (up) addChat(null, '🎖️ ' + r.name + ' ترقّى إلى ' + title, true); } catch (e) { fail(e); }
      };
      list.append(el('div', { class: 'item' }, el('b', null, (JOBS[r.job] || JOBS.none).emoji + ' ' + r.name + (r.rk ? ' · ' + r.rk : '')),
        soldier
          ? el('div', { class: 'row2' },
            el('button', { class: 'btn green', onclick: () => promote(true) }, '⬆️ ترقية'),
            el('button', { class: 'btn', onclick: () => promote(false) }, '⬇️ تنزيل'),
            el('button', { class: 'btn red', onclick: async () => { try { setMe(await net.rpc('rp_boss_staff', { p_to: r.id, p_hire: false })); net.send('e', { k: 'fired', to: r.id, by: me.name, msg: '📄 ' + me.name + ' طردك من الجيش' }); addChat(null, '📄 ' + r.name + ' انطرد من الجيش', true); toast('📄 طردت ' + r.name, 'good'); close(); } catch (e) { fail(e); } } }, '📄 طرد'))
          : el('button', { class: 'btn green', onclick: async () => { try { setMe(await net.rpc('rp_boss_staff', { p_to: r.id, p_hire: true })); net.send('e', { k: 'hire', to: r.id, job: 'army', by: me.name, dept: 'الجيش' }); toast('📨 أرسلت عرض تجنيد لـ' + r.name, 'good'); } catch (e) { fail(e); } } }, '🤝 جنّده')));
    }
    nodes.push(el('div', { class: 'note', style: 'font-weight:700;margin-top:8px' }, '👥 اللاعبين:'), list);
    return nodes;
  }
  function talkSoldier(s) {
    const sci = s.role === 'sci';
    const act = sci ? 'يشتغل على تطوير الأسلحة في مركز التكنولوجيا العسكرية' : s.role === 'march' ? 'يتدرب على المشي العسكري في ساحة العرض' : s.role === 'guard' ? 'يحرس بوابة القاعدة' : 'في مناوبته بالقاعدة';
    openSheet((sci ? '🔬 ' : '🪖 ') + s.name, [
      el('div', { class: 'npcsay' }, '«' + (s.bubble && performance.now() - s.bubbleT < 8000 ? s.bubble : 'تحية عسكرية 🫡') + '»'),
      el('div', { class: 'note' }, '👤 ' + s.title + ' · ' + s.age + ' سنة · ' + act),
      el('div', { class: 'list' },
        canOrder() && !sci ? item({ em: '🎖️', title: 'أعطه أمر', sub: 'اكتب أي أمر ويسويه (هو أو الفرقة)', onClick: () => orderSheet(s) }) : null,
        item({ em: '💬', title: 'دردش معه', sub: 'يرد عليك بشخصيته', onClick: () => chatWith({ id: 'S' + s.id, name: s.name, title: s.title + (sci ? ' في مركز التكنولوجيا العسكرية' : ' في الجيش'), age: s.age, woman: false, persona: s.persona, activity: act }, s) }),
        item({ em: '👋', title: 'مع السلامة', onClick: closeSheet })),
    ]);
  }
  // ---------------- giving orders to the soldiers (AI) ----------------
  const canOrder = () => me.job === 'army' || me.is_admin;
  const bigBoss = () => isCommander() || me.is_admin;
  const orderLog = [];
  const VEH_WORDS = [['heavy_tank', /ثقيل/], ['laser_tank', /ليزر/], ['mech', /روبوت/], ['howitzer', /هاوتزر|مدافع|مدفع/], ['sam', /دفاع جوي|باتريوت/], ['scout', /استطلاع/], ['tank', /دباب/], ['apc', /مدرع/], ['army_jeep', /همر|جيب/], ['army_truck', /شاحن/], ['heli', /هليكو|هيلي/], ['drone', /درون|مسير/], ['launcher', /راجم/]];
  // a simple reader for when the AI is not available
  function parseOrder(t) {
    const has = (re) => re.test(t);
    let action = 'none';
    if (has(/قصف|اضربو|اضرب |مدفع|ارمو/)) action = 'fire';
    else if (has(/هاجم|اهجم|دمّر|دمر|العدو|قاتلو/)) action = 'attack';
    else if (has(/انزل|نزلو/)) action = 'dismount';
    else if (has(/اركب|ركبو/)) action = 'mount';
    else if (has(/ساعد|بلاغ|الشرطة/)) action = 'help';
    else if (has(/دوري|دوّر/)) action = 'patrol';
    else if (has(/اصطف|طابور|صفّو|صفو/)) action = 'line';
    else if (has(/تحية|تحيّة|سلام|سلّمو/)) action = 'salute';
    else if (has(/احرس|حراس|أمّن|امنو|أمنو/)) action = 'guard';
    else if (has(/ارجع|انصرف|انصراف|استريح|استريحو/)) action = 'base';
    else if (has(/وقف|اثبت|مكانك/)) action = 'stop';
    else if (has(/اتبع|ورا|وراي|معي|لحقو|الحقو/)) action = 'follow';
    else if (has(/تعال|عندي/)) action = 'come';
    else if (has(/روح|اذهب|توجه/)) action = 'goto';
    let place = '';
    for (const pl of LC.places) if (pl.name && t.indexOf(pl.name.replace(/^ال/, '')) >= 0) { place = pl.id; break; }
    let vehicle = '';
    for (const [k, re] of VEH_WORDS) if (re.test(t)) { vehicle = k; break; }
    const who = /كلكم|الكل|شباب|الفرقة|الجنود|جماعة|يا جيش/.test(t) ? 'all' : /أنت|انت\b/.test(t) ? 'one' : 'all';
    const replies = { none: 'تحت أمرك 🫡', follow: 'أمرك! وراك على طول 🫡', come: 'جايينك الحين!', goto: 'تمام، متوجهين!', guard: 'عُلم! بنحرس المكان', patrol: 'دورية في المدينة، تمام', attack: 'هجوم! على العدو 💥', mount: 'نركب المركبات! 🪖', dismount: 'نازلين!', line: 'اصطفاف! 🫡', salute: '🫡 تحية عسكرية!', base: 'راجعين القاعدة', stop: 'ثابتين مكاننا!', help: 'متوجهين للبلاغ!', fire: 'جاري القصف! 💥' };
    return { action, place, vehicle, who, reply: replies[action] };
  }
  function orderPlaces() { return LC.places.filter((p) => p.id !== 'shop').map((p) => ({ id: p.id, name: p.name })); }
  async function giveOrder(text, soldier) {
    let res = null;
    try { res = await net.armyOrder(text, { places: orderPlaces(), commander: bigBoss(), soldier: soldier ? { name: soldier.name, title: soldier.title, persona: soldier.persona } : null }); } catch (e) { res = null; }
    if (!res || res.reason || !res.action) { const slow = res && res.reason === 'slow_down'; res = parseOrder(text); if (slow) res.reply = 'خفّ علينا شوي يا قائد 😅 — ' + res.reply; }
    return execOrder(res, soldier);
  }
  function execOrder(res, soldier) {
    const f = focus(), a = inCar && myCar ? myCar.a : player.a;
    let reply = res.reply || 'أمرك!';
    if (res.action === 'none') return reply;
    let ids;
    if (res.who === 'one' && soldier) ids = [soldier.id];
    else ids = LC.Army.pickSquad(f.x, f.y, bigBoss() ? 0 : 4);
    if (soldier && ids.indexOf(soldier.id) < 0) ids.unshift(soldier.id);
    const pl = res.place && LC.placeById[res.place];
    const spot = pl ? { x: pl.x, y: pl.y } : { x: f.x, y: f.y };
    let o = null;
    switch (res.action) {
      case 'follow': o = { act: 'follow', by: me.id }; break;
      case 'come': o = { act: 'guard', x: f.x, y: f.y }; break;
      case 'goto': o = pl ? { act: 'goto', x: pl.x, y: pl.y } : { act: 'guard', x: f.x, y: f.y }; break;
      case 'guard': o = { act: 'guard', x: spot.x, y: spot.y }; break;
      case 'patrol': o = { act: 'patrol', seed: (Math.random() * 1e6) | 0 }; break;
      case 'attack':
        if (!LC.Army.war()) { reply += ' — ما فيه عدو الحين، بنحرس مكانك'; o = { act: 'guard', x: f.x, y: f.y }; }
        else o = { act: 'attack', x: f.x, y: f.y };
        break;
      case 'mount':
        if (res.vehicle && LC.VEH[res.vehicle] && LC.VEH[res.vehicle].tech && !LC.Tech.has(LC.VEH[res.vehicle].tech)) return '🔬 هذي لسه ما طوّرناها يا قائد! طوّرها في مختبر الأبحاث';
        o = { act: 'mount', veh: res.vehicle || '' }; break;
      case 'dismount': o = { act: 'dismount' }; break;
      case 'line': o = { act: 'line', x: f.x + Math.cos(a) * 110, y: f.y + Math.sin(a) * 110, a }; break;
      case 'salute': o = { act: 'salute' }; break;
      case 'base': o = { act: 'base' }; break;
      case 'stop': o = { act: 'hold' }; break;
      case 'help': {
        const sc = LC.Scenes.nearestOpen(f.x, f.y, ['police', 'medic', 'mechanic']);
        if (!sc) { reply += ' — ما فيه بلاغات قريبة الحين، بنمشي معك'; o = { act: 'follow', by: me.id }; }
        else o = { act: 'help', sc: sc.id, x: sc.focus.x, y: sc.focus.y };
        break;
      }
      case 'fire': {
        const tg = pl ? spot : waypoint ? { x: waypoint.x, y: waypoint.y } : { x: f.x + Math.cos(a) * 380, y: f.y + Math.sin(a) * 380 };
        if (!LC.Army.canFire(tg.x, tg.y)) return reply = '🚫 القصف مسموح بس داخل القاعدة أو وقت الحرب يا قائد';
        if (!bigBoss() && rankOf('army').l < 2) return '🔒 القصف المدفعي من رتبة «رقيب» أو بأمر القائد';
        LC.Army.barrage(tg.x, tg.y, true);
        net.send('e', { k: 'sqf', x: Math.round(tg.x), y: Math.round(tg.y) });
        addChat(null, '💥 ' + me.name + ' أمر بقصف مدفعي', true);
        return reply;
      }
      default: return reply;
    }
    if (o.act === 'mount' && o.veh && LC.VEH[o.veh] && !bigBoss() && LC.VEH[o.veh].rank > rankOf('army').l) { o.veh = 'army_jeep'; reply += ' (رتبتك تسمح بالهمر بس)'; }
    LC.Army.order(ids, Object.assign({ mine: true }, o));
    net.send('e', { k: 'sq', ids, o: Object.assign({}, o, { mine: false }) });
    const s0 = LC.Army.soldiers[ids[0]];
    if (s0) { s0.bubble = reply.slice(0, 60); s0.bubbleT = performance.now(); }
    sfx.chat();
    return reply + ' (' + ids.length + (ids.length === 1 ? ' جندي' : ' جنود') + ')';
  }
  function orderSheet(soldier) {
    if (!canOrder()) return toast('⛔ الجنود ياخذون أوامر من العسكريين بس', 'bad');
    const box = el('div', { class: 'npcchat' });
    const draw = () => {
      box.innerHTML = '';
      if (!orderLog.length) box.append(el('div', { class: 'cm sys' }, 'اكتب أي أمر بكلامك: «اتبعوني»، «احرسوا المستشفى»، «اركبوا الدبابات وهاجموا العدو»…'));
      for (let i = orderLog.length - 1; i >= 0; i--) box.append(el('div', { class: 'cm ' + orderLog[i].who }, orderLog[i].t));
    };
    const inp = el('input', { class: 'field', maxlength: '160', placeholder: soldier ? 'أمر لـ' + soldier.name.split(' ')[0] + ' أو للكل…' : 'أمر للفرقة…' });
    let busy = false;
    const send = async (txt) => {
      const t = (txt || inp.value).trim();
      if (!t || busy) return;
      busy = true; inp.value = '';
      orderLog.push({ who: 'me', t }, { who: 'them', t: '📻 …' }); draw();
      const r = await giveOrder(t, soldier);
      orderLog.pop(); orderLog.push({ who: 'them', t: '🪖 ' + r });
      if (orderLog.length > 30) orderLog.splice(0, orderLog.length - 30);
      busy = false; draw();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    const Q = ['اتبعوني', 'تعالوا عندي', 'احرسوا هنا', 'اركبوا الدبابات', 'هاجموا العدو', 'سووا دورية في المدينة', 'ساعدوا الشرطة في البلاغات', 'اصطفوا قدامي', 'تحية عسكرية', 'ارجعوا القاعدة'];
    const chips = el('div', { class: 'adm-wrap', style: 'margin-top:6px' }, ...Q.map((q) => el('button', { class: 'btn', style: 'flex:1 1 45%;font-size:12px;padding:7px 4px', onclick: () => send(q) }, q)));
    draw();
    openSheet(soldier ? '🎖️ أوامر لـ' + soldier.name.split(' ')[0] : '📻 لاسلكي الجيش', [
      el('div', { class: 'note' }, (bigBoss() ? '⭐ أنت القائد: أوامرك لكل الجنود.' : '🪖 أوامرك توصل لأقرب 4 جنود منك.') + ' اكتب بكلامك العادي، الذكاء الاصطناعي يفهمك.'),
      el('div', { class: 'chatrow' }, inp, el('button', { class: 'btn green', onclick: () => send() }, '📻 أرسل')),
      chips, box,
    ]);
  }

  // ---------------- inside buildings ----------------
  function curRoom() { return inCar ? null : LC.roomAt(player.x, player.y); }
  function enterRoom(place) {
    const rm = LC.roomByPlace[place];
    if (!rm) return;
    if (robbery) return toast('مو وقته! 😅', 'bad');
    if (inCar) exitCar();
    closeSheet(); closePhone();
    cops.length = 0;
    player.x = rm.door.x; player.y = rm.door.y - 40; player.a = -Math.PI / 2;
    cam.x = player.x; cam.y = player.y;
    sfx.click(); toast('🚪 دخلت ' + rm.name);
  }
  function exitRoom(rm, quiet) {
    const pl = LC.placeById[rm.place];
    let x = pl.x, y = pl.y;
    for (let i = 0; i < 24 && LC.hits(x, y, 10); i++) { x = pl.x + Math.cos(i) * (12 + i * 4); y = pl.y + Math.sin(i) * (12 + i * 4); }
    player.x = x; player.y = y;
    cam.x = x; cam.y = y;
    closeSheet();
    if (!quiet) { sfx.click(); toast('🚪 طلعت برا'); }
  }
  function roomSpot(rm, s) {
    if (s.id === 'exit') return exitRoom(rm);
    if (s.id === 'board') return openSheet('📋 لوحة المطلوبين', wantedNodes());
    if (s.id === 'boss') return bossOffice(rm.place === 'police' ? 'police_chief' : 'hospital_director');
    if (s.id === 'reception') return rm.place === 'police' ? policeMenu() : hospitalMenu();
    if (s.id === 'bed') return openSheet('🛏️ العلاج', [el('div', { class: 'note' }, 'استلقِ على السرير والدكتور يفحصك ويعطيك أكل وسوائل. يرجع جوعك وعطشك 100%.'), el('button', { class: 'btn big green', onclick: treat }, '🩺 تعالج — $35')]);
    if (s.id === 'pharmacy') {
      return openSheet('💊 الصيدلية', [el('div', { class: 'list' },
        item({ em: '💧', title: 'محلول وفيتامينات', sub: 'العطش +45', price: '$10', onClick: async () => { try { setMe(await net.rpc('rp_buy', { p_item: 'drink' })); needs.thirst = Math.min(100, needs.thirst + 45); renderHud(); sfx.cash(); toast('💊 الله يعافيك', 'good'); } catch (e) { fail(e); } } }),
        item({ em: '🩺', title: 'علاج كامل', sub: 'الجوع والعطش 100%', price: '$35', onClick: treat }))]);
    }
  }
  async function treat() {
    try {
      setMe(await net.rpc('rp_buy', { p_item: 'food' }));
      setMe(await net.rpc('rp_buy', { p_item: 'drink' }));
      needs.hunger = needs.thirst = 100; renderHud(); sfx.cash(); closeSheet();
      toast('🩺 الدكتور: صحتك تمام، الله يعافيك!', 'good', 3500);
    } catch (e) { fail(e); }
  }
  function bossOffice(seat) {
    const S = SEATS[seat];
    if (me.seat === seat) return openSheet(S.em + ' مكتب ' + S.title, chiefNodes());
    const box = el('div');
    const nodes = [el('div', { class: 'note' }, 'هذا مكتب ' + S.title + '. منه يوظّف ويطرد، ويرسل تعاميم للقسم.')];
    if (me.job === S.job) { nodes.push(box); seatSection(box); }
    else nodes.push(el('div', { class: 'note' }, 'المنصب لموظفي القسم بس.'));
    openSheet(S.em + ' مكتب ' + S.title, nodes);
  }

  function bankNodes() {
    const nodes = [el('div', { class: 'big-money' }, money(me.money))];
    const sec = Math.max(0, Math.round((salaryAt - Date.now()) / 1000));
    nodes.push(el('div', { class: 'note' }, '⏱ راتبك الجاي بعد ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') + ' (لازم تكون داخل اللعبة)'));
    nodes.push(el('div', { class: 'row2' },
      el('button', { class: 'btn green', onclick: () => transferPicker() }, '💸 تحويل للاعب'),
      el('button', { class: 'btn', onclick: () => topList() }, '🏆 الأغنى')));
    return nodes;
  }
  function transferPicker() {
    const others = [...remotes.values()];
    const list = el('div', { class: 'list' });
    if (!others.length) list.append(el('div', { class: 'note' }, 'ما فيه لاعبين متصلين الحين.'));
    for (const r of others) list.append(item({ em: (JOBS[r.job] || JOBS.none).emoji, title: r.name, onClick: () => transferTo(r) }));
    openSheet('💸 حوّل لمين؟', [list]);
  }
  function transferTo(r) {
    const inp = el('input', { class: 'field', type: 'number', inputmode: 'numeric', placeholder: 'المبلغ', min: '1' });
    openSheet('💸 تحويل إلى ' + r.name, [
      el('div', { class: 'note' }, 'رصيدك: ' + money(me.money)), inp,
      el('button', { class: 'btn big green', onclick: async () => {
        const amt = parseInt(inp.value, 10);
        if (!(amt > 0)) return toast('اكتب المبلغ', 'bad');
        try { setMe(await net.rpc('rp_transfer', { p_to: r.id, p_amount: amt })); net.send('e', { k: 'pay', to: r.id, by: me.name, amt }); sfx.cash(); toast('✅ حوّلت ' + money(amt) + ' إلى ' + r.name, 'good'); closeSheet(); }
        catch (e) { fail(e); }
      } }, 'تحويل'),
    ]);
    setTimeout(() => inp.focus(), 50);
  }
  async function topList() {
    try {
      const rows = await net.top();
      const list = el('div', { class: 'list' });
      rows.forEach((r, i) => list.append(item({ em: ['🥇', '🥈', '🥉'][i] || '#' + (i + 1), title: r.name, sub: r.jobs_done + ' مهمة', price: money(r.money) })));
      openSheet('🏆 أغنى ناس بالمدينة', [list]);
    } catch (e) { fail(e); }
  }

  function playerCard(r) {
    const near = Math.hypot(r.x - focus().x, r.y - focus().y) < 120;
    const nodes = [el('div', { class: 'note' }, (JOBS[r.job] || JOBS.none).emoji + ' ' + (r.rk || (JOBS[r.job] || JOBS.none).name) + (r.jail ? ' · 🔒 في السجن' : ''))];
    const row = el('div', { class: 'list' });
    row.append(item({ em: '💸', title: 'حوّل له فلوس', onClick: () => transferTo(r) }));
    row.append(item({ em: '📍', title: 'حدد مكانه على الخريطة', onClick: () => { waypoint = { x: r.x, y: r.y, label: r.name, follow: r.id }; closeSheet(); } }));
    if (me.job === 'police' && r.job !== 'police') {
      for (const amt of [100, 300, 1000]) row.append(item({ em: '📝', title: 'مخالفة', price: money(amt), cls: near ? '' : 'dim', onClick: () => police('fine', r, amt, near) }));
      row.append(item({ em: '🔒', title: r.wanted ? 'اقبض عليه — مطلوب ' + stars(r.wanted) : 'اقبض عليه (60 ثانية سجن)', sub: r.wanted ? 'مكافأة ' + money(100 + r.wanted * 150) : '', cls: near ? '' : 'dim', onClick: () => police('arrest', r, 0, near) }));
    }
    for (const it of LC.City.playerItems(r)) row.append(it);
    if (me.is_admin) {
      row.append(item({ em: '🛡️', title: 'أدوات الأدمن', onClick: () => { closeSheet(); phoneShow('🛡️ ' + r.name, () => adminPlayerNodes(r)); } }));
    }
    nodes.push(row);
    openSheet('👤 ' + r.name, nodes);
  }
  async function police(kind, r, amt, near) {
    if (!near) return toast('لازم تكون قريب منه', 'bad');
    try {
      if (kind === 'fine') { const res = await net.rpc('rp_fine', { p_to: r.id, p_amount: amt }); setMe(res.me); toast('📝 خالفته ' + money(res.taken) + ' (لك 20%)', 'good'); net.send('e', { k: 'fine', to: r.id, by: me.name, amt: res.taken }); }
      else { const before = me.money; setMe(await net.rpc('rp_arrest', { p_to: r.id })); toast('🔒 قبضت على ' + r.name + ' (+' + money(me.money - before) + ')', 'good'); net.send('e', { k: 'arrest', to: r.id, by: me.name }); addChat(null, '👮 ' + me.name + ' قبض على ' + r.name, true); }
      sfx.cash(); closeSheet();
    } catch (e) { fail(e); }
  }
  // ---------------- admin ----------------
  async function adminCall(fn, args, ok) {
    try { await net.rpc(fn, args); toast(ok || '✅ تم', 'good'); return true; } catch (e) { fail(e); return false; }
  }
  // ---------------- admin control room (tabs: home, players, city, economy, events) ----------------
  let admTab = 'home', admStats = null, admAll = null;
  async function adminGet(action, args) {
    try { return await net.rpc('rp_admin_city', { p_action: action, p_args: args || {} }); } catch (e) { fail(e); return null; }
  }
  async function adminDo(action, args, ok, cityMsg) {
    try { await net.rpc('rp_admin_city', { p_action: action, p_args: args || {} }); } catch (e) { fail(e); return false; }
    toast(ok || '✅ تم', 'good');
    net.send('e', cityMsg ? { k: 'city', msg: cityMsg } : { k: 'city' });
    LC.City.load(true);
    return true;
  }
  const admRefresh = () => phoneShow('🛡️ لوحة الأدمن', adminHomeNodes, false);
  const admAfter = async (p) => { if (await p) { admStats = await adminGet('stats') || admStats; admRefresh(); } };
  const askNum = (q, def) => {
    const v = prompt(q, def != null ? String(def) : '');
    if (v == null || v.trim() === '') return null;
    const n = Math.round(Number(String(v).replace(/[^\d.-]/g, '')));
    if (!Number.isFinite(n)) { toast('رقم غير صحيح', 'bad'); return null; }
    return n;
  };
  const admH = (t, sub) => el('div', { class: 'adm-h' }, t, sub ? el('small', null, sub) : null);
  const tile = (em, v, label) => el('div', { class: 'adm-tile' }, el('b', null, em + ' ' + v), el('span', null, label));
  const abtn = (txt, cls, fn) => el('button', { class: 'btn ' + (cls || ''), onclick: fn }, txt);
  const ASEATS = { police_chief: ['👮', 'رئيس مركز الشرطة'], hospital_director: ['🏥', 'مدير المستشفى'], army_commander: ['⭐', 'قائد الجيش'] };
  const WXN = { clear: '☀️ صحو', rain: '🌧️ مطر', fog: '🌫️ ضباب', dust: '🌪️ غبار', storm: '⛈️ عاصفة' };
  const DISN = { fire: '🔥 حريق', crash: '💥 حادث', quake: '🌋 زلزال' };
  const ago = (s) => (s < 120 ? 'الحين' : s < 7200 ? 'قبل ' + Math.round(s / 60) + ' دقيقة' : s < 172800 ? 'قبل ' + Math.round(s / 3600) + ' ساعة' : 'قبل ' + Math.round(s / 86400) + ' يوم');

  function adminHomeNodes() {
    const TABS = [['home', '🏠', 'الرئيسية'], ['players', '👥', 'اللاعبين'], ['city', '🏛️', 'المدينة'], ['eco', '💹', 'الاقتصاد'], ['events', '🌩️', 'الأحداث']];
    const tabs = el('div', { class: 'adm-tabs' }, ...TABS.map(([k, em, t]) => el('button', { class: admTab === k ? 'on' : '', onclick: () => { admTab = k; admRefresh(); $('phone-body').scrollTop = 0; } }, el('i', null, em), t)));
    const body = el('div', { class: 'adm-body' });
    const draw = () => { body.innerHTML = ''; for (const n of admTabNodes(admStats || {})) if (n) body.append(n); };
    if (admStats || admTab === 'players' || admTab === 'events') draw(); else body.append(el('div', { class: 'note' }, '⏳ جاري التحميل…'));
    const tab = admTab;
    adminGet('stats').then((s) => { if (!s) return; const first = !admStats; admStats = s; if (body.isConnected && admTab === tab && (first || tab === 'home')) draw(); });
    return [tabs, body];
  }
  function admTabNodes(s) {
    if (admTab === 'players') return admPlayersTab();
    if (admTab === 'city') return admCityTab(s);
    if (admTab === 'eco') return admEcoTab(s);
    if (admTab === 'events') return admEventsTab(s);
    return admHomeTab(s);
  }

  function admHomeTab(s) {
    const g = s.gov || {}, online = [...remotes.values()].filter((r) => r.name && r.name !== '…').length + 1;
    const inp = el('input', { class: 'field', maxlength: '160', placeholder: 'اكتب إعلان يوصل لكل اللاعبين…' });
    const dbl = (mn) => abtn(mn ? mn + ' د' : 'إيقاف', mn ? 'green' : 'red', async () => {
      if (await adminCall('rp_admin_double', { p_minutes: mn }, mn ? '💰 شغّلت الراتب المضاعف ' + mn + ' دقيقة' : 'وقفت المضاعف')) { net.send('e', { k: 'news' }); await checkNews(true); admRefresh(); }
    });
    return [
      el('div', { class: 'adm-grid' },
        tile('🟢', s.online != null ? Math.max(s.online, online) : online, 'متصل الحين'),
        tile('👥', s.players != null ? s.players : '…', 'كل الحسابات'),
        tile('📅', s.today != null ? s.today : '…', 'لعبوا اليوم'),
        tile('🆕', s.new_today != null ? s.new_today : '…', 'جدد اليوم'),
        tile('💰', s.money != null ? money(s.money) : '…', 'فلوس اللاعبين'),
        tile('🏦', money(g.treasury || 0), 'خزينة البلدية'),
        tile('🏛️', g.mayor_name || '—', 'رئيس البلدية'),
        tile('🏴', s.gangs ? s.gangs.length : '…', 'عصابات'),
        tile('🏘️', s.props != null ? s.props : '…', 'أملاك مملوكة'),
        tile('⭐', (s.wanted || 0) + ' / 🔒 ' + (s.jailed || 0), 'مطلوبين / مساجين'),
        tile('💍', s.married != null ? s.married : '…', 'متزوجين'),
        tile('⛔', s.banned != null ? s.banned : '…', 'محظورين')),
      s.richest ? el('div', { class: 'note' }, '👑 أغنى لاعب: ' + s.richest.name + ' (' + money(s.richest.money) + ')') : null,
      admH('📢 إعلان للمدينة'), inp,
      abtn('📢 أرسل الإعلان', 'big blue', async () => {
        const t = inp.value.trim();
        if (!t) return toast('اكتب الإعلان أول', 'bad');
        if (await adminCall('rp_admin_announce', { p_text: t }, '📢 انرسل الإعلان')) { inp.value = ''; net.send('e', { k: 'news' }); checkNews(true); }
      }),
      admH('💰 راتب مضاعف', doubleUntil > Date.now() ? '✅ شغّال (' + Math.ceil((doubleUntil - Date.now()) / 60000) + ' د)' : 'كل المهمات ×2'),
      el('div', { class: 'row2' }, dbl(10), dbl(30), dbl(60), dbl(0)),
      admH('⚡ أوامر سريعة'),
      el('div', { class: 'row2' },
        abtn('🔓 أفرج عن الكل', '', () => confirm('تمسح النجوم وتطلّع كل المساجين؟') && admAfter(adminDo('free_all', {}, '🔓 أفرجت عن الكل وانمسحت النجوم'))),
        abtn('🔄 تحديث', '', async () => { admStats = await adminGet('stats') || admStats; admRefresh(); })),
    ];
  }

  // pick a player: the online ones first, then every account
  async function admPick(title, cb) {
    const list = el('div', { class: 'list' });
    const seen = new Set();
    const add = (id, name, sub, em) => { if (seen.has(id)) return; seen.add(id); list.append(item({ em, title: name, sub, onClick: () => { phoneBack(); cb({ id, name }); } })); };
    add(me.id, me.name + ' (أنت)', 'متصل', '🛡️');
    for (const r of remotes.values()) if (r.name && r.name !== '…') add(r.id, r.name, '🟢 متصل', (JOBS[r.job] || JOBS.none).emoji);
    phoneShow(title, [list]);
    try { const rows = admAll = await net.rpc('rp_admin_players'); for (const p of rows) if (!p.banned) add(p.id, p.name, '⚫ ' + ago(p.seen_ago), (JOBS[p.job] || JOBS.none).emoji); } catch (e) { /* online list is enough */ }
  }

  function admPlayersTab() {
    const q = el('input', { class: 'field', placeholder: '🔍 ابحث باسم اللاعب…' });
    const onl = el('div', { class: 'list' }), all = el('div', { class: 'list' });
    const others = [...remotes.values()].filter((r) => r.name && r.name !== '…');
    if (!others.length) onl.append(el('div', { class: 'note' }, 'ما فيه لاعبين متصلين غيرك الحين.'));
    for (const r of others) onl.append(item({ em: (JOBS[r.job] || JOBS.none).emoji, title: r.name + (r.wanted ? ' ' + stars(r.wanted) : ''), sub: (JOBS[r.job] || JOBS.none).name + (r.jail ? ' · 🔒' : ''), onClick: () => openAdminPlayer(r) }));
    const fill = () => {
      all.innerHTML = '';
      if (!admAll) return all.append(el('div', { class: 'note' }, '⏳ جاري التحميل…'));
      const t = q.value.trim();
      const rows = admAll.filter((p) => p.id !== me.id && (!t || p.name.indexOf(t) >= 0));
      if (!rows.length) all.append(el('div', { class: 'note' }, 'ما فيه نتائج.'));
      for (const p of rows.slice(0, 60)) {
        all.append(item({ em: p.banned ? '⛔' : p.is_admin ? '🛡️' : (JOBS[p.job] || JOBS.none).emoji, title: p.name, sub: ago(p.seen_ago) + (p.banned ? ' · محظور' : ''), price: money(p.money),
          onClick: () => { const r = remotes.get(p.id) || { id: p.id, name: p.name, offline: true }; r.banned = p.banned; r.money = p.money; openAdminPlayer(r); } }));
      }
    };
    q.oninput = fill;
    fill();
    net.rpc('rp_admin_players').then((rows) => { admAll = rows; if (all.isConnected) fill(); }).catch(fail);
    return [q, admH('🟢 المتصلين الحين (' + others.length + ')'), onl, admH('📋 كل الحسابات'), all];
  }
  const openAdminPlayer = (r) => phoneShow('🛡️ ' + r.name, () => adminPlayerNodes(r));

  function admCityTab(s) {
    const g = s.gov || {}, e = s.elect;
    const post = el('input', { class: 'field', maxlength: '200', placeholder: 'خبر عاجل يظهر بقناة الأخبار…' });
    const seats = el('div', { class: 'list' });
    for (const k of Object.keys(ASEATS)) {
      const st = (s.seats || []).find((x) => x.seat === k) || {};
      seats.append(item({ em: ASEATS[k][0], title: ASEATS[k][1], sub: st.name ? '👤 ' + st.name : 'فاضي', onClick: () => openSheet(ASEATS[k][0] + ' ' + ASEATS[k][1], [
        abtn('👤 عيّن لاعب', 'big blue', () => { closeSheet(); admPick('اختر ' + ASEATS[k][1], async (p) => { if (await adminCall('rp_admin_seat', { p_seat: k, p_to: p.id }, '🎖️ تم التعيين')) { net.send('e', { to: p.id, k: 'admin', by: 'الأدمن', msg: '🎖️ الأدمن عيّنك ' + ASEATS[k][1] + '!' }); admAfter(true); } }); }),
        st.name ? abtn('❌ فضّي المنصب', 'big red', () => { closeSheet(); admAfter(adminDo('seat_clear', { seat: k }, 'فضّيت المنصب')); }) : null].filter(Boolean)) }));
    }
    const feed = el('div', { class: 'list' });
    for (const f of (s.feed || [])) feed.append(item({ em: f.em, title: f.txt, sub: ago(Math.max(0, Date.now() / 1000 - f.at)) + ' · اضغط للحذف', onClick: () => confirm('تحذف هذا الخبر؟') && admAfter(adminDo('feed_del', { id: f.id }, '🗑️ انحذف')) }));
    if (!feed.childNodes.length) feed.append(el('div', { class: 'note' }, 'ما فيه أخبار.'));
    return [
      admH('🏛️ رئيس البلدية'),
      el('div', { class: 'note' }, g.mayor_name ? '👑 ' + g.mayor_name + (g.term_end ? ' · تنتهي فترته ' + new Date(g.term_end * 1000).toLocaleDateString('ar') : '') : 'ما فيه رئيس حالياً'),
      el('div', { class: 'note' }, e ? '🗳️ فيه انتخابات شغّالة (' + (Date.now() / 1000 < e.run_end ? 'الترشيح' : 'التصويت') + ')' : 'ما فيه انتخابات الحين'),
      el('div', { class: 'row2' },
        abtn('👑 عيّن رئيس', 'blue', () => admPick('اختر رئيس البلدية', (p) => admAfter(adminDo('mayor', { to: p.id }, '👑 صار ' + p.name + ' رئيس البلدية', '🏛️ الأدمن عيّن ' + p.name + ' رئيساً للبلدية')))),
        g.mayor_name ? abtn('❌ شيل الرئيس', 'red', () => confirm('تشيل الرئيس؟ بتبدأ انتخابات جديدة تلقائياً') && admAfter(adminDo('mayor', {}, 'انشال الرئيس'))) : null),
      ...LC.City.adminNodes(),
      admH('🏦 خزينة البلدية', money(g.treasury || 0) + ' · الضريبة ' + (g.tax || 0) + '%'),
      abtn('✏️ حدد مبلغ الخزينة', '', () => { const n = askNum('كم تبي الخزينة؟', g.treasury || 0); if (n != null) admAfter(adminDo('treasury', { amount: n }, '🏦 تعدلت الخزينة')); }),
      admH('🎖️ المناصب'), seats,
      admH('📰 الأخبار'), post,
      el('div', { class: 'row2' },
        abtn('📰 انشر خبر', 'blue', () => { const t = post.value.trim(); if (!t) return toast('اكتب الخبر أول', 'bad'); admAfter(adminDo('feed_post', { txt: t, em: '📰' }, '📰 انتشر الخبر', '📰 ' + t)); }),
        abtn('🗑️ امسح الكل', 'red', () => confirm('تمسح كل الأخبار؟') && admAfter(adminDo('feed_clear', {}, '🗑️ انمسحت الأخبار')))),
      feed,
    ];
  }

  function admEcoTab(s) {
    const mk = el('div', { class: 'list' });
    for (const [sym, p] of Object.entries(s.market || {})) {
      mk.append(el('div', { class: 'adm-row' }, el('b', null, sym), el('span', null, '$' + Number(p).toFixed(2)),
        abtn('▲ 10%', 'green', () => admAfter(adminDo('market_bump', { sym, pct: 10 }, '📈 ' + sym + ' ارتفع'))),
        abtn('▼ 10%', 'red', () => admAfter(adminDo('market_bump', { sym, pct: -10 }, '📉 ' + sym + ' نزل')))));
    }
    const gangs = el('div', { class: 'list' });
    for (const g of (s.gangs || [])) {
      gangs.append(item({ em: '🏴', title: g.name, sub: '👤 ' + (g.leader || '—') + ' · ' + g.members + ' أعضاء · ' + g.zones + ' مناطق', price: money(g.bank), onClick: () => openSheet('🏴 ' + g.name, [
        abtn('🏦 حدد رصيد العصابة', 'big', () => { const n = askNum('رصيد بنك العصابة؟', g.bank); closeSheet(); if (n != null) admAfter(adminDo('gang_bank', { id: g.id, amount: n }, '🏦 تعدل الرصيد')); }),
        abtn('💣 احذف العصابة', 'big red', () => { closeSheet(); if (confirm('تحذف عصابة ' + g.name + '؟ الأعضاء يطلعون والمناطق ترجع فاضية')) admAfter(adminDo('gang_del', { id: g.id }, '💣 انحذفت العصابة', '🏴 الإدارة حلّت عصابة ' + g.name)); })]) }));
    }
    if (!gangs.childNodes.length) gangs.append(el('div', { class: 'note' }, 'ما فيه عصابات.'));
    const h = s.heist;
    return [
      admH('📈 سوق الأسهم'), mk,
      abtn('♻️ رجّع الأسعار للأساس', 'big', () => confirm('ترجع كل الأسهم لسعرها الأساسي؟') && admAfter(adminDo('market_reset', {}, '♻️ رجعت الأسعار'))),
      admH('🏴 العصابات', (s.turf || 0) + ' مناطق محتلة'), gangs,
      abtn('🗺️ صفّر كل المناطق', 'big', () => confirm('ترجع كل المناطق محايدة؟') && admAfter(adminDo('turf_reset', {}, '🗺️ صارت كل المناطق محايدة'))),
      admH('🏦 سرقة البنك', h ? 'آخر سرقة ' + ago(Math.max(0, Date.now() / 1000 - h.start)) : 'ما فيه'),
      abtn('🔄 صفّر السرقة (يقدرون يسرقون الحين)', 'big', () => admAfter(adminDo('heist_reset', {}, '🔄 تصفّرت السرقة'))),
      admH('🏁 السباقات'),
      abtn('🗑️ امسح كل الأرقام القياسية', 'big red', () => confirm('تمسح لوحة الأرقام لكل المسارات؟') && admAfter(adminDo('races_reset', {}, '🗑️ انمسحت الأرقام'))),
    ];
  }

  function admEventsTab(s) {
    const o = (s && s.over) || {}, now = Date.now() / 1000;
    const wx = o.admin_wx && o.admin_wx.until > now ? o.admin_wx : null;
    const ds = o.admin_dis && o.admin_dis.t1 > now ? o.admin_dis : null;
    const war = LC.Army.war();
    return [
      admH('🌦️ الطقس', 'الحين: ' + LC.City.weatherIcon() + (wx ? ' (من الأدمن ' + Math.ceil((wx.until - now) / 60) + ' د)' : '')),
      el('div', { class: 'adm-wrap' }, ...Object.keys(WXN).map((k) => abtn(WXN[k], wx && wx.k === k ? 'blue' : '', () => admAfter(adminDo('weather', { k, min: 30 }, 'الطقس صار ' + WXN[k] + ' لمدة 30 دقيقة', '🌦️ تغيّر الطقس: ' + WXN[k]))))),
      wx ? abtn('🔁 رجّع الطقس طبيعي', 'big', () => admAfter(adminDo('weather', {}, 'رجع الطقس طبيعي'))) : null,
      admH('🚨 كوارث وطوارئ', ds ? 'شغّال: ' + DISN[ds.kind] : 'الإطفاء والإسعاف والشرطة ياخذون مكافأة'),
      el('div', { class: 'adm-wrap' }, ...Object.keys(DISN).map((k) => abtn(DISN[k], 'red', () => admAfter(adminDo('disaster', { kind: k }, 'بدأ ' + DISN[k], DISN[k] + ' في المدينة!'))))),
      ds ? abtn('✅ أنهِ الكارثة', 'big', () => admAfter(adminDo('disaster', {}, 'انتهت الكارثة'))) : null,
      admH('🪖 الجيش'),
      war ? abtn('🏳️ أوقف الحرب', 'big', () => { stopWarNow(); admRefresh(); }) : abtn('🚨 هجوم على المدينة (حرب 6 دقايق)', 'big red', () => { startWarNow(); closePhone(); }),
      abtn('✈️ عرض جوي', 'big', () => { startAirshowNow(); closePhone(); }),
    ];
  }

  function adminPlayerNodes(r) {
    const info = el('div', { class: 'adm-info' }, el('div', { class: 'note' }, '⏳ جاري تحميل بيانات اللاعب…'));
    const reload = () => phoneShow('🛡️ ' + r.name, () => adminPlayerNodes(r), false);
    const act = (em, title, fn, args, ev, ok) => item({ em, title, onClick: async () => {
      if (await adminCall(fn, Object.assign({ p_to: r.id }, args), ok)) { if (ev) net.send('e', Object.assign({ to: r.id, by: 'الأدمن' }, ev)); if (args && args.p_ban !== undefined) r.banned = args.p_ban; reload(); }
    } });
    const cact = (em, title, action, args, msg, ok, ask) => item({ em, title, onClick: async () => {
      if (ask && !confirm(ask)) return;
      if (await adminDo(action, Object.assign({ to: r.id }, args), ok)) { if (msg) net.send('e', { to: r.id, k: 'admin', by: 'الأدمن', msg }); reload(); }
    } });
    adminGet('player', { to: r.id }).then((p) => {
      if (!p || !info.isConnected) return;
      const j = JOBS[p.job] || JOBS.none, st = p.stocks ? Object.entries(p.stocks).filter(([, q]) => q > 0) : [];
      info.innerHTML = '';
      info.append(el('div', { class: 'adm-grid' },
        tile('💵', money(p.money), 'فلوس'), tile(j.emoji, j.name, 'الوظيفة'), tile('✅', p.jobs_done, 'مهمات'),
        tile('⭐', p.wanted || 0, 'نجوم'), tile('🔒', p.jail ? Math.ceil(p.jail / 60) + ' د' : 'لا', 'سجن'), tile('🕒', ago(p.seen_ago), 'آخر ظهور')),
        el('div', { class: 'note' }, [
          p.mayor ? '👑 رئيس البلدية' : '', p.seat && ASEATS[p.seat] ? ASEATS[p.seat][0] + ' ' + ASEATS[p.seat][1] : '',
          p.gang ? '🏴 ' + p.gang.name + (p.gang.leader ? ' (زعيم)' : '') : '', p.spouse ? '💍 متزوج من ' + p.spouse : '',
          '🏘️ ' + p.props.length + ' أملاك', '🚗 ' + (p.cars || []).length + ' سيارات', st.length ? '📈 ' + st.map(([k, q]) => k + '×' + q).join(' ') : '',
          '📆 حسابه من ' + ago(p.created).replace('قبل ', ''),
        ].filter(Boolean).join(' · ')));
    });
    const money1 = el('div', { class: 'list' },
      act('💵', 'أعطه $1,000', 'rp_admin_give', { p_amount: 1000 }, { k: 'pay', amt: 1000 }),
      act('💵', 'أعطه $10,000', 'rp_admin_give', { p_amount: 10000 }, { k: 'pay', amt: 10000 }),
      act('➖', 'اسحب منه $1,000', 'rp_admin_give', { p_amount: -1000 }, { k: 'admin', msg: '🛡️ الأدمن سحب منك $1,000' }),
      item({ em: '✏️', title: 'حدد فلوسه بالضبط', onClick: async () => { const n = askNum('كم تبي فلوس ' + r.name + '؟', r.money); if (n != null && await adminDo('set_money', { to: r.id, amount: n }, '✏️ صارت فلوسه ' + money(n))) { r.money = n; net.send('e', { to: r.id, k: 'admin', by: 'الأدمن', msg: '🛡️ الأدمن عدّل فلوسك' }); reload(); } } }));
    const law = el('div', { class: 'list' });
    if (!r.offline) {
      law.append(
        act('⭐', 'خله مطلوب ⭐⭐⭐⭐⭐', 'rp_admin_set', { p_field: 'wanted', p_val: 5 }, { k: 'admin', msg: '🛡️ الأدمن خلاك مطلوب للشرطة!' }),
        act('✨', 'امسح نجومه', 'rp_admin_set', { p_field: 'wanted', p_val: 0 }, { k: 'admin', msg: '🛡️ الأدمن مسح نجومك' }),
        act('🔒', 'سجن 3 دقايق', 'rp_admin_set', { p_field: 'jail', p_val: 180 }, { k: 'admin', msg: '🛡️ الأدمن سجنك' }),
        act('🔓', 'طلّعه من السجن', 'rp_admin_set', { p_field: 'jail', p_val: 0 }, { k: 'admin' }),
        item({ em: '🧭', title: 'روح عنده', onClick: () => {
          closePhone();
          if (inCar && myCar) { myCar.x = r.x; myCar.y = r.y + 40; myCar.v = 0; if (carHits(myCar, myCar.x, myCar.y, myCar.a)) { exitCar(); player.x = r.x; player.y = r.y; } }
          else { player.x = r.x; player.y = r.y; }
          toast('🧭 وصلت عند ' + r.name);
        } }));
    }
    const work = el('div', { class: 'list' },
      item({ em: '💼', title: 'غيّر وظيفته', onClick: () => openSheet('💼 وظيفة ' + r.name, [el('div', { class: 'list' }, ...Object.keys(JOBS).concat(['army']).filter((k, i, a) => a.indexOf(k) === i).map((k) => {
        const j = k === 'army' ? { emoji: '🪖', name: 'جندي' } : JOBS[k];
        return item({ em: j.emoji, title: j.name, onClick: async () => { closeSheet(); if (await adminDo('set_job', { to: r.id, job: k }, '💼 صار ' + j.name)) { net.send('e', { to: r.id, k: 'admin', by: 'الأدمن', msg: '💼 الأدمن غيّر وظيفتك إلى ' + j.name }); reload(); } } });
      }))]) }),
      ...Object.keys(ASEATS).map((k) => act(ASEATS[k][0], 'عيّنه ' + ASEATS[k][1], 'rp_admin_seat', { p_seat: k }, { k: 'admin', msg: ASEATS[k][0] + ' الأدمن عيّنك ' + ASEATS[k][1] + '!' }, '🎖️ تم التعيين')),
      cact('👑', 'عيّنه رئيس البلدية', 'mayor', {}, '👑 الأدمن عيّنك رئيس البلدية!', '👑 صار رئيس البلدية'));
    const city = el('div', { class: 'list' },
      cact('💔', 'طلّقه (فك الزواج)', 'divorce', {}, '💔 الأدمن فك زواجك', '💔 انفك الزواج', 'تفك زواجه؟'),
      cact('🏴', 'طلّعه من العصابة', 'gang_kick', {}, '🏴 الأدمن طلّعك من العصابة', '🏴 طلع من العصابة', 'تطلّعه من عصابته؟'),
      cact('🏚️', 'صادر كل أملاكه', 'props_clear', {}, '🏚️ الأدمن صادر أملاكك', '🏚️ انصادرت الأملاك', 'تصادر كل بيوته ومحلاته؟'),
      cact('📉', 'صفّر أسهمه', 'stocks_clear', {}, '📉 الأدمن صفّر أسهمك', '📉 تصفّرت الأسهم', 'تمسح كل أسهمه؟'),
      cact('⏱️', 'صفّر كل أوقات الانتظار عنده', 'reset_cd', {}, '⏱️ الأدمن صفّر أوقات الانتظار عندك', '⏱️ تصفّرت'));
    const danger = el('div', { class: 'list' });
    if (!r.offline) danger.append(act('👢', 'اطرده من السيرفر', 'rp_admin_kick', {}, { k: 'kick' }, '👢 طردته'));
    danger.append(r.banned
      ? act('✅', 'فك الحظر', 'rp_admin_ban', { p_ban: false }, null, '✅ فكيت الحظر')
      : act('⛔', 'احظره', 'rp_admin_ban', { p_ban: true }, { k: 'kick' }, '⛔ حظرته'));
    return [el('div', { class: 'note', style: 'font-weight:700' }, (r.offline ? '⚫ غير متصل' : '🟢 متصل') + (r.money != null ? ' · ' + money(r.money) : '')), info,
      admH('💵 الفلوس'), money1,
      law.childNodes.length ? admH('👮 الشرطة والسجن') : null, law.childNodes.length ? law : null,
      admH('💼 الوظيفة والمناصب'), work,
      admH('🏙️ المدينة'), city,
      admH('⚠️ عقوبات'), danger];
  }


  // ---------------- news / double pay ----------------
  async function checkNews(show) {
    try {
      const n = await net.news();
      if (!n) return;
      const was = doubleUntil > Date.now();
      doubleUntil = n.double_for > 0 ? Date.now() + n.double_for * 1000 : 0;
      if (show && !was && doubleUntil > Date.now()) { toast('💰 بدأ الراتب المضاعف! كل المهمات ×2 لمدة ' + Math.ceil(n.double_for / 60) + ' دقيقة', 'money', 6000); sfx.cash(); }
      if (show && n.txt && n.at > lastNewsAt) announce(n.txt, n.by);
      lastNewsAt = Math.max(lastNewsAt, n.at || 0);
      renderHud();
    } catch (e) { /* ignore */ }
  }
  function announce(txt, by) {
    const b = $('announce');
    b.innerHTML = '';
    b.append(el('b', null, '📢 إعلان من ' + (by || 'الإدارة')), el('div', null, txt));
    b.classList.remove('hidden');
    sfx.chat();
    clearTimeout(announce.t);
    announce.t = setTimeout(() => b.classList.add('hidden'), 10000);
    addChat(null, '📢 ' + txt, true);
  }

  // ---------------- daily reward ----------------
  function dailyNodes(inPhone) {
    const ready = me.daily_ready, streak = me.daily_streak || 0;
    const cur = Math.min(7, ready ? streak + 1 : Math.max(1, streak));
    const strip = el('div', { class: 'daily' });
    for (let i = 1; i <= 7; i++) {
      const got = i < cur || (!ready && i === cur && streak > 0);
      strip.append(el('div', { class: 'dday' + (got ? ' got' : '') + (ready && i === cur ? ' now' : '') }, el('b', null, (got ? '✅ ' : '') + 'يوم ' + i), money(200 + (i - 1) * 100) + (i === 7 ? '+' : '')));
    }
    const close = () => (inPhone ? closePhone() : closeSheet());
    return [
      el('div', { class: 'note' }, 'ادخل كل يوم وخذ مكافأة. كل ما دخلت أيام ورا بعض تكبر المكافأة، وإذا فوّت يوم ترجع من البداية.'),
      strip,
      ready
        ? el('button', { class: 'btn big green', style: 'margin-top:10px', onclick: async () => {
          try { const res = await net.rpc('rp_daily'); setMe(res.me); sfx.cash(); toast('🎁 +' + money(res.reward) + ' — يوم ' + res.streak + ' ورا بعض!', 'money', 4000); close(); }
          catch (e) { fail(e); }
        } }, '🎁 خذ مكافأة اليوم — ' + money(200 + (cur - 1) * 100))
        : el('div', { class: 'note', style: 'text-align:center;font-weight:700;margin-top:10px' }, '✅ أخذت مكافأة اليوم، تعال بكرة 👋'),
    ];
  }

  // ---------------- wanted list (police) ----------------
  function wantedNodes() {
    const list = el('div', { class: 'list' });
    const ws = [...remotes.values()].filter((r) => r.wanted > 0).sort((a, b) => b.wanted - a.wanted);
    if (!ws.length) list.append(el('div', { class: 'note' }, '😇 ما فيه مطلوبين الحين. المدينة آمنة.'));
    for (const r of ws) list.append(item({ em: '🦹', title: r.name + ' ' + stars(r.wanted), sub: 'مكافأة القبض ' + money(100 + r.wanted * 150), price: '📍', onClick: () => { waypoint = { x: r.x, y: r.y, label: r.name, follow: r.id }; closePhone(); closeSheet(); toast('📍 تتبع ' + r.name); } }));
    return [el('div', { class: 'note' }, 'اللاعبين اللي سرقوا. اقرب منهم واضغط عليهم عشان تقبض عليهم.'), list];
  }

  // ---------------- the phone ----------------
  function phoneHome() {
    phoneStack.length = 0;
    const app = (em, name, color, fn) => el('button', { class: 'app', onclick: fn }, el('span', { class: 'ic', style: 'background:' + color }, em), name);
    const grid = el('div', { class: 'apps' },
      app('🏦', 'البنك', '#15803d', () => phoneShow('🏦 البنك', bankNodes())),
      app('🗺️', 'الخريطة', '#0369a1', phoneMap),
      app('🚗', 'سياراتي', '#b91c1c', phoneCars),
      app('💼', 'وظيفتي', '#a16207', phoneJob),
      app('👥', 'اللاعبين', '#6d28d9', phonePlayers),
      app('🏆', 'الأغنى', '#ca8a04', topList),
      app('💬', 'الدردشة', '#0e7490', () => { closePhone(); openChat(); }),
      app('🎁', 'اليومية', '#db2777', () => phoneShow('🎁 المكافأة اليومية', () => dailyNodes(true))),
      app('⚖️', 'المحكمة', '#78716c', () => phoneShow('⚖️ المحكمة', courtNodes)),
      ...LC.City.apps(app),
      me.seat ? app(SEATS[me.seat].em, 'مكتبي', '#ca8a04', () => phoneShow(SEATS[me.seat].em + ' ' + SEATS[me.seat].title, me.seat === 'army_commander' ? commanderNodes : chiefNodes)) : null,
      me.job === 'army' || me.is_admin ? app('🪖', 'الجيش', '#4b5320', () => phoneShow('⭐ الجيش', () => armyNodes(false))) : null,
      me.job === 'police' ? app('🚨', 'المطلوبين', '#dc2626', () => phoneShow('🚨 المطلوبين', wantedNodes)) : null,
      me.is_admin ? app('🛡️', 'الأدمن', '#7c3aed', () => phoneShow('🛡️ لوحة الأدمن', adminHomeNodes)) : null,
      app('⚙️', 'الإعدادات', '#475569', phoneSettings),
      app('ℹ️', 'عن اللعبة', '#334155', aboutApp));
    phoneShow('📱 الجوال', [grid, el('div', { class: 'note' }, '🕐 ' + clockText())]);
  }
  function phoneMap() {
    const box = el('div', { class: 'mapbox' });
    const c = el('canvas', { width: 360, height: 360 });
    box.append(c);
    const g = c.getContext('2d');
    g.drawImage(mapImg, 0, 0, 360, 360);
    const s = 360 / LC.WORLD;
    g.font = '15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const pl of LC.places) if (pl.id !== 'shop') g.fillText(pl.emoji, pl.x * s, pl.y * s - 10);
    const f = focus();
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.arc(f.x * s, f.y * s, 5, 0, 7); g.fill(); g.stroke();
    c.addEventListener('click', (e) => {
      const rc = c.getBoundingClientRect();
      const x = ((e.clientX - rc.left) / rc.width) * LC.WORLD, y = ((e.clientY - rc.top) / rc.height) * LC.WORLD;
      waypoint = { x, y, label: 'وجهتي' }; toast('📍 حددت وجهة'); closePhone();
    });
    const list = el('div', { class: 'list' });
    for (const pl of LC.places) if (pl.id !== 'shop') list.append(item({ em: pl.emoji, title: pl.name, sub: pl.hint, onClick: () => { waypoint = { x: pl.x, y: pl.y, label: pl.name }; toast('📍 الطريق إلى ' + pl.name); closePhone(); } }));
    if (me.house) { const h = myHouse(); list.prepend(item({ em: '🏠', title: 'بيتي', onClick: () => { waypoint = { x: h.x, y: h.y, label: 'بيتي' }; closePhone(); } })); }
    if (waypoint) list.prepend(item({ em: '❌', title: 'إلغاء الوجهة', onClick: () => { waypoint = null; closePhone(); } }));
    phoneShow('🗺️ الخريطة', [box, el('div', { class: 'note' }, 'اضغط على الخريطة أو اختر مكان:'), list]);
  }
  function phoneCars() {
    const list = el('div', { class: 'list' });
    const types = me.cars.slice();
    if (LC.JOB_VEH[me.job]) types.unshift(LC.JOB_VEH[me.job]);
    if (!types.length) list.append(el('div', { class: 'note' }, 'ما عندك سيارة. اشتغل واجمع فلوس، واشتر من معرض السيارات 🚗 (أرخص سيارة $1,500)'));
    for (const t of types) {
      const v = LC.VEH[t];
      list.append(item({ em: v.emoji, title: v.name, sub: v.job ? 'مركبة العمل' : 'ملكك', price: myCar && myCar.type === t ? 'معك' : 'طلّعها', onClick: () => { closePhone(); spawnCar(t); } }));
    }
    if (myCar) list.append(item({ em: '📍', title: 'وين سيارتي؟', onClick: () => { waypoint = { x: myCar.x, y: myCar.y, label: 'سيارتي' }; closePhone(); } }));
    phoneShow('🚗 سياراتي', [list]);
  }
  function phoneJob() {
    const j = JOBS[me.job] || JOBS.none;
    const nodes = [el('div', { class: 'big-money', style: 'font-size:40px' }, j.emoji), el('div', { class: 'note', style: 'text-align:center;font-size:15px' }, me.rankTitle + ' · ' + me.jobs_done + ' مهمة منجزة')];
    if (me.job === 'none') nodes.push(el('div', { class: 'note' }, 'تبي وظيفة؟ روح 🏛️ البلدية في وسط المدينة.'), el('button', { class: 'btn big blue', onclick: () => { const p = LC.placeById.hall; waypoint = { x: p.x, y: p.y, label: 'البلدية' }; closePhone(); } }, '📍 دلّني على البلدية'));
    else {
      const rk = rankOf(me.job);
      nodes.push(el('div', { class: 'npcsay', style: 'text-align:center' }, '🎖️ رتبتك: ' + rk.title + (rk.l < 4 ? ' — باقي ' + (rk.next - rk.xp) + ' مهمة للرتبة الجاية' : ' — أعلى رتبة! 👑')),
        el('div', { class: 'xpbar' }, el('i', { style: 'width:' + (rk.l < 4 ? Math.round(((rk.xp - LV[rk.l]) / (rk.next - LV[rk.l])) * 100) : 100) + '%' })),
        el('div', { class: 'note' }, 'كل رتبة تزيد أجر المهمات 10% وتزيد راتبك 25$.'));
      const sb = el('div');
      nodes.push(sb); seatSection(sb);
      nodes.push(el('div', { class: 'note' }, j.desc));
      if (LC.JOB_VEH[me.job]) nodes.push(el('button', { class: 'btn big green', onclick: () => { closePhone(); spawnCar(LC.JOB_VEH[me.job]); if (!mission) startMission(); } }, '🚗 طلّع مركبة العمل'));
      nodes.push(el('div', { class: 'row2' }, el('button', { class: 'btn', onclick: () => { closePhone(); startMission(); toast('🔄 مهمة جديدة'); } }, '🔄 مهمة ثانية'), el('button', { class: 'btn red', onclick: () => chooseJob('none') }, 'اترك الوظيفة')));
    }
    phoneShow('💼 وظيفتي', nodes);
  }
  function phonePlayers() {
    const list = el('div', { class: 'list' });
    list.append(item({ em: (JOBS[me.job] || JOBS.none).emoji, title: me.name + ' (أنت)', sub: (JOBS[me.job] || JOBS.none).name, cls: 'on' }));
    for (const r of remotes.values()) list.append(item({ em: (JOBS[r.job] || JOBS.none).emoji, title: r.name + (r.admin ? ' 🛡️' : ''), sub: (JOBS[r.job] || JOBS.none).name, onClick: () => { closePhone(); playerCard(r); } }));
    phoneShow('👥 اللاعبين (' + (remotes.size + 1) + ')', [list]);
  }
  function phoneSettings() {
    const tg = (label, key) => item({ em: settings[key] ? '✅' : '⬜', title: label, onClick: () => { settings[key] = !settings[key]; localStorage.setItem('lc_settings', JSON.stringify(settings)); if (key === 'sound' && !settings.sound) setSiren(false); phoneStack.pop(); phoneSettings(); } });
    const tg3 = (label, key) => item({ em: settings[key] !== false ? '✅' : '⬜', title: label, onClick: () => { settings[key] = settings[key] === false; localStorage.setItem('lc_settings', JSON.stringify(settings)); phoneStack.pop(); phoneSettings(); } });
    const skins = el('div', { class: 'skins' });
    LC.SKINS.forEach((s, i) => {
      const c = skinCanvas(i);
      if (i === me.skin) c.classList.add('sel');
      c.addEventListener('click', async () => { try { setMe(await net.rpc('rp_join', { p_name: me.name, p_skin: i })); net.updatePresence(me); phoneStack.pop(); phoneSettings(); } catch (e) { fail(e); } });
      skins.append(c);
    });
    phoneShow('⚙️ الإعدادات', [
      el('div', { class: 'list' }, tg('🔊 الأصوات', 'sound'), tg('🌙 الليل والنهار', 'night'), tg3('🧊 عرض ثلاثي الأبعاد 3D', 'd3'), tg3('🎥 الكاميرا ورا ظهرك (3D)', 'tp'), tg('⚡ وضع خفيف (للجوالات الضعيفة)', 'lite'), tg('🌑 ظلال 3D (أبطأ)', 'shadows')),
      el('div', { class: 'label' }, '👕 غيّر شكلك'), skins,
      el('div', { class: 'label' }, '🔑 رمز حسابك (احفظه عشان ترجّع حسابك لو حذفت اللعبة — لا تعطيه أحد)'),
      el('div', { class: 'code' }, LC.token()),
    ]);
  }
  function aboutApp() {
    if (window.AndroidApp) { closePhone(); window.AndroidApp.about(); return; }
    phoneShow('ℹ️ عن اللعبة', [el('div', { class: 'note' }, 'مدينة الحياة — لعبة حياة واقعية أونلاين. صنعها @uryon29 بمساعدة Claude. اللعبة ورسوماتها أصلية.')]);
  }

  // ---------------- drawing ----------------
  const mapImg = LC.mapImage(600);
  function clockText() {
    const ph = ((Date.now() / 1000) % 720) / 720;
    const mins = Math.floor(((ph * 24 + 12) % 24) * 60);
    return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  }
  function darkness() {
    if (!settings.night) return 0;
    const ph = ((Date.now() / 1000) % 720) / 720;
    return clamp((-Math.cos(ph * 2 * Math.PI) + 0.15) / 1.0, 0, 1) * 0.62;
  }

  function drawMarker(x, y, color, t, r) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.fillStyle = color + '33'; ctx.beginPath(); ctx.arc(x, y, (r || 30) + pulse * 6, 0, 7); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, (r || 30), 0, 7); ctx.stroke();
  }
  // in 3D, names and bubbles go on the screen above the 3D point
  function onHud(x, y, fn) {
    const p = LC.R3.anchor(x, y); if (!p) return;
    const o = ctx; ctx = hud; R3ON = false;
    const k = clamp(cam.z, 1, 1.6);
    hud.save(); hud.setTransform(DPR * k, 0, 0, DPR * k, 0, 0);
    try { fn(p[0] / k, p[1] / k); } finally { hud.restore(); ctx = o; R3ON = true; }
  }
  function label(text, x, y, color, size) {
    if (R3ON) return onHud(x, y, (px, py) => label(text, px, py, color, size));
    ctx.font = 'bold ' + (size || 12) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 10;
    ctx.fillStyle = 'rgba(15,23,42,0.7)';
    LC.roundRect(ctx, x - w / 2, y - 9, w, 18, 8); ctx.fill();
    ctx.fillStyle = color || '#fff'; ctx.fillText(text, x, y + 1);
  }
  function emo(e, x, y, size) {
    ctx.font = (size || 20) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, x, y);
  }
  function drawJobProps(m, t) {
    const x = m.target.x, y = m.target.y;
    if (m.stage === 'fire') {
      const k = Math.max(0.25, 1 - m.hold / 4);
      ctx.fillStyle = 'rgba(40,40,40,0.35)'; ctx.beginPath(); ctx.arc(x + 10, y - 14, 26 * k, 0, 7); ctx.fill();
      if (LC.R3 && LC.R3.active) { LC.R3.fire(x, y, 1.6 * k + 0.4, 0); LC.R3.fire(x + 14, y + 6, k, 0); } else
      for (let i = 0; i < 5; i++) {
        const fx = x + Math.cos(i * 1.3) * 12, fy = y + Math.sin(i * 1.7) * 8, fl = 1 + Math.sin(t * 12 + i) * 0.25;
        ctx.fillStyle = i % 2 ? 'rgba(249,115,22,0.9)' : 'rgba(250,204,21,0.9)';
        ctx.beginPath(); ctx.arc(fx, fy, 9 * k * fl, 0, 7); ctx.fill();
      }
      if (m.hold > 0 && myCar) {
        ctx.strokeStyle = 'rgba(125,211,252,0.85)'; ctx.lineWidth = 5; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 60;
        ctx.beginPath(); ctx.moveTo(myCar.x, myCar.y); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
      }
      bubble('🔥 حريق!', x, y - 22);
    } else if (m.stage === 'stop') {
      ctx.fillStyle = '#1e40af'; ctx.fillRect(x - 3, y - 26, 6, 26); emo('🚏', x, y - 30, 22);
      for (let i = 0; i < 3; i++) LC.drawPerson(ctx, x + 14 + i * 12, y - 4, Math.PI / 2, (m.i * 3 + i) % 12, 0);
    } else if (m.stage === 'bin') {
      ctx.fillStyle = '#166534'; ctx.fillRect(x - 10, y - 12, 20, 22); ctx.fillStyle = '#14532d'; ctx.fillRect(x - 12, y - 14, 24, 5);
      emo('🗑️', x, y - 26, 18);
    } else if (m.stage === 'broken') {
      LC.drawCar(ctx, x, y, 0.2, 'car_city', { color: m.color });
      if (((t * 3) | 0) % 2) { ctx.fillStyle = 'rgba(251,191,36,0.9)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + 14 * s, y + 6 * s, 4, 0, 7); ctx.fill(); } }
      ctx.fillStyle = 'rgba(120,120,120,' + (0.3 + Math.sin(t * 5) * 0.15) + ')'; ctx.beginPath(); ctx.arc(x + 12, y - 12 - (t * 10 % 10), 9, 0, 7); ctx.fill();
      bubble(m.hold > 0 ? '🔧…' : '🚗 خربانة', x, y - 24);
    } else if ((m.stage === 'case' || m.stage === 'plead' || m.stage === 'go') && m.cs) {
      LC.drawPerson(ctx, x + 46, y + 8, Math.PI / 2, m.cs.no % 12, 0);
      bubble(m.stage === 'plead' ? '🙏' : '😟', x + 46, y - 6);
    } else if (m.stage === 'pier') {
      const pa = m.target.a || 0; emo('🐟', x + Math.cos(pa) * 70 + Math.sin(t * 2) * 12, y + Math.sin(pa) * 70 + Math.cos(t * 2) * 12, 16);
      if (m.hold > 0) bubble('🎣 ' + Math.ceil(6 - m.hold), player.x, player.y - 26);
    }
  }
  function bubble(text, x, y) {
    if (R3ON) return onHud(x, y, (px, py) => bubble(text, px, py));
    ctx.font = '13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = Math.min(220, ctx.measureText(text).width + 16);
    ctx.fillStyle = '#f8fafc';
    LC.roundRect(ctx, x - w / 2, y - 30, w, 22, 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 5, y - 9); ctx.lineTo(x + 5, y - 9); ctx.lineTo(x, y - 3); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.fillText(text, x, y - 19, 210);
  }

  function render(t) {
    const f = mode === 'play' ? focus() : null;
    // camera
    let tx, ty, tz;
    const base = Math.min(VW, VH) / 460;
    if (f) {
      const sp = inCar ? Math.abs(myCar.v) : 0;
      tx = f.x + (inCar ? Math.cos(myCar.a) * sp * 0.35 : 0); ty = f.y + (inCar ? Math.sin(myCar.a) * sp * 0.35 : 0);
      tz = base * (inCar ? 1 - Math.min(sp / 460, 1) * 0.3 : 1.05);
    } else {
      tx = MW / 2 + Math.cos(t * 0.04) * 900; ty = MW / 2 + Math.sin(t * 0.05) * 700; tz = base * 0.85;
    }
    cam.x += (tx - cam.x) * 0.12; cam.y += (ty - cam.y) * 0.12; cam.z += (tz - cam.z) * 0.05;
    if (!f) { cam.x = tx; cam.y = ty; cam.z = tz; }
    let sx = 0, sy = 0;
    if (cam.shake > 0) { sx = (rand() - 0.5) * 10; sy = (rand() - 0.5) * 10; }

    const vroom = LC.roomAt(cam.x, cam.y);
    // 3D view (falls back to the flat map inside rooms, when off in settings, or when the phone can't do 3D)
    const use3d = settings.d3 !== false && !vroom && LC.R3 && LC.R3.ready();
    if (!use3d && LC.R3) LC.R3.hide();
    let vis;
    if (use3d) {
      hud.setTransform(1, 0, 0, 1, 0, 0); hud.clearRect(0, 0, cv.width, cv.height);
      const flying = inCar && myCar && (myCar.alt || 0) > 0.1;
      let view = null, px = cam.x, py = cam.y;
      if (settings.tp !== false && f) {
        const d = inCar && myCar ? LC.VEH[myCar.type] || {} : {};
        const kind = inCar && myCar ? (d.air || (myCar.alt || 0) > 0.05 ? 'air' : 'car') : 'walk';
        const moving = inCar ? Math.abs(myCar.v) > 25 : player.moving;
        if (!camDrag && moving) {
          const head = inCar ? myCar.a + (myCar.v < 0 ? 0 : 0) : player.a;
          const fw = inCar ? 1 : Math.max(0, Math.cos(angDiff(head, camYaw)));
          camYaw += angDiff(head, camYaw) * (inCar ? 0.07 : 0.03 * (0.3 + fw));
        }
        view = { tp: true, yaw: camYaw, kind, alt: inCar && myCar ? myCar.alt || 0 : 0, speed: inCar && myCar ? Math.abs(myCar.v) : 0 };
        px = f.x + sx * 0.3; py = f.y + sy * 0.3;
      }
      ctx = LC.R3.begin(px + (view ? 0 : sx), py + (view ? 0 : sy), cam.z / base, darkness(), flying, view);
      R3ON = true;
      vis = LC.R3.vis;
    } else {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#1e6f8f'; ctx.fillRect(0, 0, VW, VH);
    ctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (VW / 2 - cam.x * cam.z + sx), DPR * (VH / 2 - cam.y * cam.z + sy));
    const vx0 = cam.x - VW / 2 / cam.z, vy0 = cam.y - VH / 2 / cam.z, vx1 = cam.x + VW / 2 / cam.z, vy1 = cam.y + VH / 2 / cam.z;
    vis = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
    LC.drawStatic(ctx, vx0, vy0, vx1, vy1);
    }
    const finish3d = () => {
      if (!R3ON) return; R3ON = false; LC.R3.lite = settings.lite === true; LC.R3.end(settings.shadows === true); ctx = hud;
      if (LC.R3.slow && !slowTold && mode === 'play') { slowTold = true; toast(settings.lite ? '📱 جوالك يتعب مع 3D — تقدر تطفيه من ⚙️ الإعدادات' : '📱 اللعبة ثقيلة؟ شغّل «⚡ وضع خفيف» من ⚙️ الإعدادات'); }
    };
    if (vroom) {
      ctx.fillStyle = '#0b1020'; ctx.fillRect(vx0 - 20, vy0 - 20, vx1 - vx0 + 40, vy1 - vy0 + 40);
      LC.drawRoom(ctx, vroom, t);
      for (const s of vroom.spots) label(s.label, s.x, s.y - 30, '#fde68a', 11);
    }

    if (mode === 'play') {
      for (const pl of LC.places) if (vis(pl.x, pl.y, 40)) drawMarker(pl.x, pl.y, pl.id === 'shop' ? '#f472b6' : '#facc15', t, pl.r - 6);
      const h = myHouse();
      if (me && me.house && h && vis(h.x, h.y, 40)) { drawMarker(h.x, h.y, '#22c55e', t, 24); label('🏠 بيتي', h.x, h.y - 34, '#bbf7d0'); }
      LC.City.drawWorld(ctx, t, vis, label);
      if (mission && mission.target && !needVehicle()) drawMarker(mission.target.x, mission.target.y, '#f97316', t, 46);
      if (waypoint) drawMarker(waypoint.x, waypoint.y, '#38bdf8', t, 30);
      if (mission && mission.target && (mission.stage === 'pick' || mission.stage === 'call' || mission.stage === 'treat')) {
        const m = mission;
        if (m.stage === 'pick') { LC.drawPerson(ctx, m.target.x, m.target.y, Math.PI / 2, m.npc, 0); bubble('🙋 تاكسي!', m.target.x, m.target.y - 8); }
        else { LC.drawPerson(ctx, m.target.x, m.target.y, 0.3, m.npc, 0); ctx.fillStyle = 'rgba(220,38,38,0.5)'; ctx.beginPath(); ctx.arc(m.target.x + 8, m.target.y + 6, 8, 0, 7); ctx.fill(); bubble('🤕 ساعدوني', m.target.x, m.target.y - 8); }
      }
      if (mission && mission.target && vis(mission.target.x, mission.target.y, 80)) drawJobProps(mission, t);
    }
    for (const pd of peds) if (vis(pd.x, pd.y, 20)) LC.drawPerson(ctx, pd.x, pd.y, pd.a, pd.skin, pd.walk);
    for (const c of ai) if (vis(c.x, c.y, 40)) LC.drawCar(ctx, c.x, c.y, c.a, c.type, { color: c.type === 'car_city' ? c.color : null, brake: c.v < c.max * 0.5 });
    if (mode === 'play') {
      for (const n of npcs) if (vis(n.x, n.y, 30)) {
        LC.drawPerson(ctx, n.x, n.y, n.a, n.skin, n.walk, n.job);
        label('💬 ' + n.name, n.x, n.y - 24, '#fde68a', 11);
        if (n.bubble && performance.now() - n.bubbleT < 4500) bubble(n.bubble, n.x, n.y - 36);
      }
      for (const n of LC.Life.people) {
        const st = n.st;
        if (!st || st.mode === 'hidden' || !vis(n.x, n.y, 40)) continue;
        if (st.mode === 'car') LC.drawCar(ctx, n.x, n.y, n.a, 'car_city', { color: n.color });
        else {
          LC.drawPerson(ctx, n.x, n.y, n.a, n.skin, st.mode === 'walk' ? n.walk : 0, n.uni);
          if (cam.z > 0.7) label((LC.Life.isDefendant(n) ? '😟 ' : '') + n.name.split(' ')[0], n.x, n.y - 22, '#e2e8f0', 10);
          if (n.bubble && performance.now() - n.bubbleT < 4500) bubble(n.bubble, n.x, n.y - 34);
        }
      }
      drawCopsAt(cops, t);
      LC.Army.draw(ctx, t, vis, label, bubble);
      LC.Scenes.draw(ctx, t, vis, label, bubble);
      LC.Tech.draw(ctx, t, vis);
      for (const r of remotes.values()) if (r.cops) drawCopsAt(r.cops.map((q) => ({ x: q[0], y: q[1], a: q[2] })), t);
    }

    if (mode === 'play') {
      // other players
      for (const r of remotes.values()) {
        if (r.car && !r.v && vis(r.car[1], r.car[2], 40)) LC.drawCar(ctx, r.car[1], r.car[2], r.car[3], r.car[0], {});
        if (!vis(r.x, r.y, 60)) continue;
        if (r.v) LC.drawCar(ctx, r.x, r.y, r.a, r.v, Object.assign({ siren: r.s, t, alt: r.h || 0, turret: r.tu }, LC.City.look(r.v, r.md)));
        else LC.drawPerson(ctx, r.x, r.y, r.a, r.skin, r.walk, r.job);
      }
      // me
      const myLook = myCar ? LC.City.look(myCar.type, LC.City.myMd(myCar.type)) : {};
      if (myCar && !inCar) LC.drawCar(ctx, myCar.x, myCar.y, myCar.a, myCar.type, Object.assign({ dmg: myCar.dmg, t }, myLook));
      if (inCar) LC.drawCar(ctx, myCar.x, myCar.y, myCar.a, myCar.type, Object.assign({ brake: myCar.brake, siren, t, dmg: myCar.dmg, alt: myCar.alt, turret: myCar.turret, boost: myCar.v > 300 }, myLook));
      else LC.drawPerson(ctx, player.x, player.y, player.a, me.skin, player.walk, me.job);
    }

    // night
    const dk = vroom ? 0 : darkness();
    if (dk > 0.02 && !use3d) {
      const s = 0.5;
      dctx.setTransform(1, 0, 0, 1, 0, 0);
      dctx.globalCompositeOperation = 'source-over';
      dctx.clearRect(0, 0, dark.width, dark.height);
      dctx.fillStyle = 'rgba(8,12,38,' + dk + ')';
      dctx.fillRect(0, 0, dark.width, dark.height);
      dctx.setTransform(cam.z * s, 0, 0, cam.z * s, s * (VW / 2 - cam.x * cam.z), s * (VH / 2 - cam.y * cam.z));
      dctx.globalCompositeOperation = 'destination-out';
      for (const l of LC.lamps) if (vis(l.x, l.y, 110)) {
        const g = dctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 120);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = g; dctx.beginPath(); dctx.arc(l.x, l.y, 120, 0, 7); dctx.fill();
      }
      for (const c of ai) if (vis(c.x, c.y, 200)) LC.carLight(dctx, c.x, c.y, c.a, c.type);
      for (const c of cops) if (vis(c.x, c.y, 200)) LC.carLight(dctx, c.x, c.y, c.a, 'police');
      if (mode === 'play') {
        if (inCar) LC.carLight(dctx, myCar.x, myCar.y, myCar.a, myCar.type);
        for (const r of remotes.values()) if (r.v && vis(r.x, r.y, 200)) LC.carLight(dctx, r.x, r.y, r.a, r.v);
        const g = dctx.createRadialGradient(player.x, player.y, 2, player.x, player.y, 70);
        g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = g; dctx.beginPath(); dctx.arc(player.x, player.y, 70, 0, 7); dctx.fill();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(dark, 0, 0, cv.width, cv.height);
      ctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (VW / 2 - cam.x * cam.z + sx), DPR * (VH / 2 - cam.y * cam.z + sy));
    }

    if (mode === 'play') {
      // explosions, aircraft and smoke on top of the night
      LC.Army.drawAir(ctx, t, vis, label);
      LC.Tech.drawAir(ctx, t, vis);
      LC.Army.warLabel(ctx, vis, label);
      // names and chat bubbles on top of the night
      const now = performance.now();
      for (const r of remotes.values()) {
        if (!vis(r.x, r.y, 60)) continue;
        const j = JOBS[r.job] || JOBS.none;
        if (r.seat && SEATS[r.seat]) label(SEATS[r.seat].em + ' ' + SEATS[r.seat].title, r.x, r.y - (r.v ? 50 : 40), '#fde047', 10);
        label(j.emoji + ' ' + r.name + (r.admin ? ' 🛡️' : '') + (r.wanted ? ' ' + stars(r.wanted) : ''), r.x, r.y - (r.v ? 34 : 24), r.wanted ? '#fca5a5' : r.job === 'police' ? '#93c5fd' : '#fff');
        if (r.bubble && now - r.bubbleT < 6000) bubble(r.bubble, r.x, r.y - (r.v ? 44 : 34));
        const tg = LC.City.tag(r.id, r.g, r.sp);
        if (tg) label(tg.text, r.x, r.y + (r.v ? 32 : 24), tg.color, 10);
      }
      const mtg = LC.City.tag(me.id, me.gang, me.spouse);
      if (mtg) label(mtg.text, player.x, player.y + (inCar ? 32 : 24), mtg.color, 10);
      label((JOBS[me.job] || JOBS.none).emoji + ' ' + me.name + (me.wanted ? ' ' + stars(me.wanted) : ''), player.x, player.y - (inCar ? 34 : 24), '#bbf7d0');
      if (player.bubble && now - player.bubbleT < 6000) bubble(player.bubble, player.x, player.y - (inCar ? 44 : 34));
      for (const pl of LC.places) if (vis(pl.x, pl.y, 60) && pl.id !== 'shop') label(pl.emoji + ' ' + pl.name, pl.x, pl.y + pl.r + 6, '#fde68a', 13);

      // GPS arrow
      const tgt = (mission && mission.target && !needVehicle() && mission.target) || waypoint;
      if (tgt) {
        const f2 = focus();
        const d = dist(f2, tgt);
        if (d > 90) {
          const a = Math.atan2(tgt.y - f2.y, tgt.x - f2.x);
          const ax = f2.x + Math.cos(a) * 56, ay = f2.y + Math.sin(a) * 56;
          ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
          ctx.fillStyle = tgt === waypoint ? '#38bdf8' : '#f97316'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
          if (tgt === waypoint && !mission) label('📍 ' + (waypoint.label || '') + ' ' + Math.round(d / 10) + 'م', f2.x, f2.y + 40, '#bae6fd');
        } else if (tgt === waypoint && !LC.City.racing()) { waypoint = null; toast('📍 وصلت'); }
      }
      finish3d();
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      LC.City.drawScreen(ctx, VW, VH, t, !!vroom);
    }
    finish3d();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  const mm = $('minimap'), mctx = mm.getContext('2d');
  function renderMinimap() {
    const S = 140, view = 1500, s = S / view, f = focus();
    mctx.save();
    mctx.clearRect(0, 0, S, S);
    mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2, 0, 7); mctx.clip();
    mctx.fillStyle = '#1e6f8f'; mctx.fillRect(0, 0, S, S);
    const k = 600 / LC.WORLD;
    mctx.drawImage(mapImg, (f.x - view / 2) * k, (f.y - view / 2) * k, view * k, view * k, 0, 0, S, S);
    const pt = (x, y) => [S / 2 + (x - f.x) * s, S / 2 + (y - f.y) * s];
    mctx.font = '11px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
    for (const pl of LC.places) if (pl.id !== 'shop') { const [x, y] = pt(pl.x, pl.y); mctx.fillText(pl.emoji, x, y); }
    if (((performance.now() / 300) | 0) % 2) for (const c of cops) { const [x, y] = pt(c.x, c.y); mctx.fillStyle = '#ef4444'; mctx.beginPath(); mctx.arc(x, y, 4, 0, 7); mctx.fill(); }
    for (const r of remotes.values()) { const [x, y] = pt(r.x, r.y); mctx.fillStyle = r.job === 'police' ? '#3b82f6' : '#e879f9'; mctx.beginPath(); mctx.arc(x, y, 3.5, 0, 7); mctx.fill(); }
    const tgt = (mission && mission.target && !needVehicle() && mission.target) || waypoint;
    if (tgt) {
      let [x, y] = pt(tgt.x, tgt.y);
      const dx = x - S / 2, dy = y - S / 2, d = Math.hypot(dx, dy);
      if (d > S / 2 - 8) { x = S / 2 + (dx / d) * (S / 2 - 8); y = S / 2 + (dy / d) * (S / 2 - 8); }
      mctx.fillStyle = tgt === waypoint ? '#38bdf8' : '#f97316'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 2;
      mctx.beginPath(); mctx.arc(x, y, 5, 0, 7); mctx.fill(); mctx.stroke();
    }
    if (myCar && !inCar) { const [x, y] = pt(myCar.x, myCar.y); mctx.fillText('🚗', x, y); }
    LC.City.drawMinimap(mctx, pt);
    LC.Scenes.drawMinimap(mctx, pt);
    LC.Tech.drawMinimap(mctx, pt);
    const a = inCar ? myCar.a : player.a;
    mctx.translate(S / 2, S / 2); mctx.rotate(a);
    mctx.fillStyle = '#fff'; mctx.strokeStyle = '#0f172a'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.moveTo(8, 0); mctx.lineTo(-5, -5); mctx.lineTo(-2, 0); mctx.lineTo(-5, 5); mctx.closePath(); mctx.fill(); mctx.stroke();
    mctx.restore();
  }
  mm.addEventListener('click', () => { if (mode === 'play') phoneMap(); });


  // ---------------- AI police: chase robbers when no real police is online ----------------
  const cops = [];
  let copArrest = 0, copBusy = false, copMsgAt = 0, lastCopSpawn = 0, copBeep = 0;
  function realPolice() {
    const t = performance.now();
    for (const r of remotes.values()) if (r.job === 'police' && !r.jail && t - (r.seen || 0) < 30000) return true;
    return false;
  }
  function wantCops() {
    if (!me || !(me.wanted > 0) || jailed() || realPolice()) return 0;
    return Math.min(3, 1 + (me.wanted >= 3 ? 1 : 0) + (me.wanted >= 5 ? 1 : 0));
  }
  function spawnCop() {
    const f = focus();
    for (let k = 0; k < 30; k++) {
      const a = rand() * Math.PI * 2, d = 650 + rand() * 300;
      const L = LC.nearestLane(clamp(f.x + Math.cos(a) * d, R, MW - R), clamp(f.y + Math.sin(a) * d, R, MW - R));
      if (!L || LC.hits(L.x, L.y, 14) || Math.hypot(L.x - f.x, L.y - f.y) < 450) continue;
      cops.push({ x: L.x, y: L.y, a: L.a, v: 0, foot: null, stuck: 0 });
      return true;
    }
    return false;
  }
  const roadC = (v) => Math.round((v - R / 2) / P) * P + R / 2;
  function copWaypoint(c, t) {
    if (Math.hypot(t.x - c.x, t.y - c.y) < 200) return { x: t.x, y: t.y, direct: true };
    const hy = roadC(c.y), vx = roadC(c.x), ty = roadC(t.y), tx = roadC(t.x);
    const onH = Math.abs(c.y - hy) < R / 2 + 6, onV = Math.abs(c.x - vx) < R / 2 + 6;
    const lim = (v) => clamp(v, R / 2, MW - R / 2);
    let wp;
    if (onH && hy === ty) wp = { x: lim(t.x), y: hy, h: true };
    else if (onV && vx === tx) wp = { x: vx, y: lim(t.y), h: false };
    else if (onH) wp = { x: tx, y: hy, h: true };
    else if (onV) wp = { x: vx, y: ty, h: false };
    else { const L = LC.nearestLane(c.x, c.y); return { x: L.x, y: L.y }; }
    // keep to the right-hand lane
    if (wp.h) wp.y += 24 * Math.sign(wp.x - c.x || 1); else wp.x -= 24 * Math.sign(wp.y - c.y || 1);
    return wp;
  }
  function stepTo(o, tx, ty, sp, dt, r) {
    const a = Math.atan2(ty - o.y, tx - o.x), d = Math.hypot(tx - o.x, ty - o.y);
    const st = Math.min(d, sp * dt);
    const nx = o.x + Math.cos(a) * st, ny = o.y + Math.sin(a) * st;
    if (!LC.hits(nx, ny, r)) { o.x = nx; o.y = ny; }
    else if (!LC.hits(nx, o.y, r)) o.x = nx;
    else if (!LC.hits(o.x, ny, r)) o.y = ny;
    o.a = a;
    return st;
  }
  function updateCop(c, dt) {
    const f = focus();
    if (!inCar && !c.foot && Math.hypot(f.x - c.x, f.y - c.y) < 230) c.foot = { x: c.x, y: c.y, a: c.a, walk: 0 };
    if (c.foot) {
      c.v = Math.max(0, c.v - 500 * dt);
      const o = c.foot, d = Math.hypot(f.x - o.x, f.y - o.y);
      if ((inCar && d > 200) || d > 520) {
        // back to the car (straight line: an officer never gets stuck behind a wall)
        const dc = Math.hypot(c.x - o.x, c.y - o.y);
        if (dc < 22) c.foot = null;
        else { const st = Math.min(dc, 230 * dt); o.a = Math.atan2(c.y - o.y, c.x - o.x); o.x += Math.cos(o.a) * st; o.y += Math.sin(o.a) * st; o.walk += st * 0.09; }
      } else o.walk += stepTo(o, f.x, f.y, 162, dt, 7) * 0.09;
      return;
    }
    const wp = copWaypoint(c, f);
    const ta = Math.atan2(wp.y - c.y, wp.x - c.x), diff = angDiff(ta, c.a);
    c.a += clamp(diff, -3.4 * dt, 3.4 * dt);
    const maxV = 190 * (1 - Math.min(Math.abs(diff), 1.3) / 1.8);
    const want = wp.direct && Math.hypot(wp.x - c.x, wp.y - c.y) < 70 ? (inCar && myCar ? Math.abs(myCar.v) : 0) : maxV;
    c.v += clamp(want - c.v, -520 * dt, 240 * dt);
    const nx = c.x + Math.cos(c.a) * c.v * dt, ny = c.y + Math.sin(c.a) * c.v * dt;
    if (!LC.hits(nx, ny, 13)) { c.x = nx; c.y = ny; c.stuck = Math.max(0, c.stuck - dt); }
    else if (!LC.hits(nx, c.y, 13)) { c.x = nx; c.v *= 0.8; }
    else if (!LC.hits(c.x, ny, 13)) { c.y = ny; c.v *= 0.8; }
    else { c.v *= 0.3; c.stuck += dt; }
    // ram the robber's car
    if (inCar && myCar && Math.hypot(myCar.x - c.x, myCar.y - c.y) < 52) {
      const ang = Math.atan2(myCar.y - c.y, myCar.x - c.x);
      myCar.x += Math.cos(ang) * 3; myCar.y += Math.sin(ang) * 3; myCar.v *= 0.94; c.v *= 0.7;
    }
  }
  function updateCops(dt) {
    if (!cops.length) { copArrest = 0; return; }
    const f = focus();
    let close = false;
    for (let i = cops.length - 1; i >= 0; i--) {
      const c = cops[i];
      updateCop(c, dt);
      if (c.stuck > 2.5 || Math.hypot(c.x - f.x, c.y - f.y) > 2600) { cops.splice(i, 1); continue; }
      if (c.foot && !inCar && Math.hypot(c.foot.x - player.x, c.foot.y - player.y) < 26) close = true;
      if (!inCar && Math.hypot(c.x - player.x, c.y - player.y) < 42) close = true;
      if (inCar && myCar && Math.hypot(c.x - myCar.x, c.y - myCar.y) < 72 && Math.abs(myCar.v) < 35) close = true;
    }
    copArrest = close ? copArrest + dt : Math.max(0, copArrest - dt * 0.6);
    const t = performance.now();
    if (close && t - copMsgAt > 2500) { copMsgAt = t; toast('👮 قف! لا تتحرك!', 'bad', 1500); }
    copBeep -= dt;
    if (copBeep <= 0) {
      copBeep = 0.55;
      const d = Math.min(...cops.map((c) => Math.hypot(c.x - f.x, c.y - f.y)));
      if (d < 700) beep(copBeep2 = !copBeep2 ? 960 : 720, 0.4, 'square', 0.03 * (1 - d / 700));
    }
    if (copArrest > 1.4 && !copBusy) {
      copBusy = true;
      net.rpc('rp_npc_arrest').then((p) => {
        cops.length = 0;
        setMe(p);
        addChat(null, '👮 الشرطة قبضت على ' + me.name, true);
      }).catch(fail).finally(() => { copBusy = false; copArrest = 0; });
    }
  }
  let copBeep2 = false;
  function manageCops() {
    const want = wantCops();
    if (!want) { cops.length = 0; return; }
    if (curRoom()) return;
    const t = performance.now();
    if (cops.length < want && t - lastCopSpawn > 2500 && spawnCop()) {
      if (!lastCopSpawn || t - lastCopSpawn > 60000) { toast('🚓 الشرطة جاية! اهرب أو اركب سيارة', 'bad', 3500); sfx.bad(); }
      lastCopSpawn = t;
    }
  }
  function drawCopsAt(list, t) {
    for (const c of list) {
      LC.drawCar(ctx, c.x, c.y, c.a, 'police', { siren: true, t });
      if (c.foot) LC.drawPerson(ctx, c.foot.x, c.foot.y, c.foot.a, 2, c.foot.walk, 'police');
    }
  }

  // ---------------- city characters (NPCs) ----------------
  const NPC_DEFS = [
    { name: 'أبو سعيد', place: 'hall', dx: 72, skin: 4, say: ['حياك! تبي شغل؟ كلمني', 'المدينة كبرت، الله يبارك!', 'لا تنسى تاخذ مكافأتك اليومية 🎁'],
      hi: () => 'هلا وغلا! أنا أبو سعيد، أعرف كل شبر بالمدينة. وش تبي؟',
      tips: ['كل ما دخلت يوم ورا يوم تكبر مكافأتك اليومية.', 'الإطفائي والشرطي والمسعف رواتبهم أعلى.', 'السرقة فلوسها حلوة… بس الشرطة ما ترحم 👮', 'إذا جعت روح السوق قبل لا تتعب.'],
      opts: () => [['💼 أبي وظيفة', jobMenu], ['🗺️ دلّني على مكان', npcDirections]] },
    { name: 'العم صالح', place: 'market', dx: -72, skin: 7, say: ['خبز حار! 🥖', 'تفضل يا ولدي', 'عندنا عصير بارد 🥤'],
      hi: () => (robbery && robbery.pl.id === 'market' ? 'يا ساتر! حرامي! حرامي! 😱' : 'حياك الله يا ولدي، عندنا أكل وشرب طازج.'),
      tips: ['الأكل يرجّع لك الشبع، والعطش أخطر لا تنساه.', 'أمس واحد سرق المحل… الشرطة مسكته بالشارع الثاني.'],
      opts: () => [['🛒 أبي أشتري', () => foodMenu(LC.placeById.market)]] },
    { name: 'الملازم فهد', place: 'police', dx: 72, skin: 2, job: 'police', say: ['المدينة آمنة 👮', 'عيني عليك…', 'لا تسرع بالسيارة!'],
      hi: () => (me.wanted > 0 ? 'أنت مطلوب ' + stars(me.wanted) + '! سلّم نفسك أحسن لك.' : 'السلام عليكم. المدينة آمنة بفضل الله ثم رجالنا.'),
      tips: ['إذا ما فيه شرطي لاعب، دوريات الشرطة تلاحق الحرامية بنفسها.', 'كل ما زادت نجومك زادت الدوريات اللي تلاحقك.', 'الشرطي ياخذ مكافأة على كل حرامي يمسكه.'],
      opts: () => (me.wanted > 0 ? [['🙌 أسلّم نفسي', surrender]] : me.job === 'police' ? [] : [['👮 أبي أصير شرطي', () => chooseJob('police')]]) },
    { name: 'الممرضة مريم', place: 'hospital', dx: -72, skin: 9, job: 'medic', say: ['صحتك تهمنا 🩺', 'اشرب ماء كثير!'],
      hi: () => 'أهلًا، كيف صحتك اليوم؟', tips: ['إذا تعبت من الجوع والعطش تمشي أبطأ.'], opts: () => [['🏥 أبي علاج', hospitalMenu]] },
    { name: 'سالم', place: 'garage', dx: 72, skin: 5, job: 'mechanic', say: ['أي سيارة خربانة؟ 🔧', 'الزيت يبيله تغيير…'],
      hi: () => 'هلا! سيارتك تشكي من شي؟', tips: ['السيارة الخربانة تمشي أبطأ، صلّحها عندي.', 'الشغل ميكانيكي يجيب فلوس حلوة.'], opts: () => [['🔧 صلّح سيارتي', garageMenu]] },
    { name: 'الشايب حمدان', place: 'fishmarket', dx: -72, skin: 11, job: 'fisher', say: ['السمك اليوم طازج 🐟', 'البحر هادي اليوم'],
      hi: () => 'يا هلا بالشباب! تبي تتعلم الصيد؟', tips: ['الأرصفة الخشب على البحر حول المدينة كلها.', 'كل ما صدت أكثر بعت بسعر أعلى.'],
      opts: () => [['🎣 وين أقرب رصيف؟', () => { const f = focus(); let b = null; for (const pr of LC.piers) if (!b || dist(pr, f) < dist(b, f)) b = pr; waypoint = { x: b.x, y: b.y, label: 'رصيف الصيد' }; closeSheet(); toast('📍 حددت لك أقرب رصيف'); }]] },
    { name: 'الأستاذ ماجد', place: 'bank', dx: -72, skin: 1, say: ['وفّر فلوسك 💰', 'البنك آمن… أغلب الوقت'],
      hi: () => (robbery && robbery.pl.id === 'bank' ? 'لا تأذيني! خذ الفلوس وروح 😰' : 'مرحبًا بك في البنك، كيف أخدمك؟'),
      tips: ['تقدر تحوّل فلوس لأي لاعب من الجوال.'], opts: () => [['🏦 حسابي', () => openSheet('🏦 البنك', bankNodes())]] },
    { name: 'أبو خالد', place: 'dealer', dx: 72, skin: 6, say: ['سيارات جديدة وصلت! 🚗', 'عندي لك عرض ما يتفوت'],
      hi: () => 'حياك! عندنا أحلى السيارات بالمدينة.', tips: ['السوبر أسرع سيارة… والشرطة ما تلحقها 😉'], opts: () => [['🚗 وريني السيارات', dealerMenu]] },
    { name: 'أبو علي', park: 'park3', skin: 10, say: ['يا محسنين… 🙏', 'الدنيا دوارة يا ولدي'],
      hi: () => 'السلام عليكم يا طيب… عندك شي لله؟', tips: ['الحياة تعلّم يا ولدي، اشتغل وتعب على نفسك.'],
      opts: () => [['🥤 اشتر له مشروب ($10)', async () => { try { setMe(await net.rpc('rp_buy', { p_item: 'drink' })); sfx.cash(); toast('🙏 أبو علي: الله يرزقك ويوفقك', 'good', 3000); closeSheet(); } catch (e) { fail(e); } }]] },
    { name: 'سعود', park: 'park', skin: 8, walker: true, say: ['شفت سيارتي الجديدة؟ 🚗', 'أبي أصير شرطي إذا كبرت!', 'هههه 😂'],
      hi: () => 'هلا! تلعب معي؟', tips: ['سمعت فيه أرصفة صيد على البحر!', 'أبوي يقول السرقة حرام 😇'], opts: () => [] },
  ];
  const npcs = [];
  function talkLife(n) {
    const st = n.st || {};
    const nodes = [
      el('div', { class: 'npcsay' }, '«' + (n.bubble && performance.now() - n.bubbleT < 8000 ? n.bubble : LC.Life.isDefendant(n) ? 'أنا بريء… الله يستر 😟' : 'هلا والله! ' + (n.woman ? 'تفضلي' : 'تفضل') + '.') + '»'),
      el('div', { class: 'note' }, '👤 ' + n.name + ' · ' + n.age + ' سنة · ' + n.title),
      el('div', { class: 'note', style: 'font-weight:700' }, '📍 الحين: ' + LC.Life.activity(n, st)),
    ];
    const list = el('div', { class: 'list' });
    if (LC.Life.isDefendant(n) && (me.job === 'lawyer' || me.job === 'judge')) {
      list.append(item({ em: me.job === 'lawyer' ? '💼' : '⚖️', title: me.job === 'lawyer' ? 'خذ قضيته' : 'احكم في قضيته', sub: st.at.charge, onClick: () => {
        closeSheet();
        const cs = LC.makeCase(rand, LC.CASES.findIndex((c) => c.charge === st.at.charge), n.name);
        setMission({ job: me.job, stage: 'case', target: LC.placeById.court, cs });
        openCase();
      } }));
    }
    list.append(item({ em: '💬', title: n.woman ? 'دردش معها' : 'دردش معه', sub: 'اكتب أي شي، ' + (n.woman ? 'ترد عليك بشخصيتها' : 'يرد عليك بشخصيته'), onClick: () => chatWith(lifeInfo(n), n) }));
    list.append(item({ em: '👋', title: 'مع السلامة', onClick: closeSheet }));
    nodes.push(list);
    openSheet('💬 ' + n.name, nodes);
  }
  function lifeInfo(n) {
    return { id: 'L' + n.id, name: n.name, title: n.title, age: n.age, woman: n.woman, persona: n.persona, activity: LC.Life.activity(n, n.st || {}) };
  }
  function npcInfo(n) {
    const pl = n.place && LC.placeById[n.place];
    return { id: 'N' + npcs.indexOf(n), name: n.name, title: n.title || (pl ? 'في ' + pl.name : 'من سكان المدينة'), age: n.age || 45, woman: /مريم/.test(n.name),
      persona: n.persona || ('كلامك المعتاد مثل: ' + n.say.join(' / ')), activity: pl ? 'واقف عند ' + pl.name : 'في الحديقة' };
  }

  // ---------------- talking with residents (AI) ----------------
  const chatLogs = new Map();
  const SMALLTALK = ['هههه والله؟ 😄', 'إيه والله صادق', 'الله يسعدك', 'ما أدري والله 🤔', 'سولف لي أكثر!', 'الدنيا زحمة اليوم', 'زين زين 👍'];
  function chatWith(info, n) {
    const log = chatLogs.get(info.id) || [];
    chatLogs.set(info.id, log);
    const box = el('div', { class: 'npcchat' });
    const draw = () => {
      box.innerHTML = '';
      if (!log.length) box.append(el('div', { class: 'cm sys' }, 'قل له أي شي… سلام، سؤال، سالفة 🙂'));
      for (let i = log.length - 1; i >= 0; i--) box.append(el('div', { class: 'cm ' + (log[i].who || 'them') }, log[i].t));
    };
    const inp = el('input', { class: 'field', maxlength: '200', placeholder: 'اكتب لـ' + info.name.split(' ')[0] + '…' });
    let busy = false;
    const send = async () => {
      const t = inp.value.trim();
      if (!t || busy) return;
      busy = true; inp.value = '';
      log.push({ who: 'me', t }); log.push({ who: 'them', t: '… يكتب' }); draw();
      let res;
      try { res = await net.npcChat(info, t); } catch (e) { res = null; }
      log.pop();
      let reply = res && res.reply;
      if (!reply) {
        if (res && res.reason === 'slow_down') reply = 'خفّ علينا شوي 😅 تعبت من السوالف، كلمني بعد شوي.';
        else reply = (n.say && Math.random() < 0.5 ? n.say[(Math.random() * n.say.length) | 0] : SMALLTALK[(Math.random() * SMALLTALK.length) | 0]);
      }
      log.push({ who: 'them', t: reply });
      if (!(res && res.reply) && res && res.reason === 'no_key' && !log.noted) { log.noted = true; log.push({ who: 'sys', t: 'ℹ️ الذكاء الاصطناعي لسا ما تفعّل في السيرفر، هذا رد بسيط مؤقت.' }); }
      if (log.length > 40) log.splice(0, log.length - 40);
      n.bubble = reply.slice(0, 60); n.bubbleT = performance.now();
      busy = false; draw();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    draw();
    openSheet('💬 ' + info.name, [
      el('div', { class: 'note' }, '👤 ' + info.title + ' · ' + info.age + ' سنة'),
      el('div', { class: 'chatrow' }, inp, el('button', { class: 'btn green', onclick: send }, 'أرسل')),
      box,
    ]);
  }
  function buildNpcs() {
    for (const d of NPC_DEFS) {
      let x, y;
      if (d.place) { const pl = LC.placeById[d.place]; if (!pl) continue; x = pl.x + d.dx; y = pl.y; }
      else { const lot = LC.lots.find((l) => l.place && l.place.id === d.park); if (!lot) continue; x = (lot.x0 + lot.x1) / 2 + 60; y = (lot.y0 + lot.y1) / 2 + 2; }
      npcs.push(Object.assign({ x, y, hx: x, hy: y, a: Math.PI / 2, walk: 0, sayT: 4 + Math.random() * 10, tx: x, ty: y }, d));
    }
  }
  function updateNpcs(dt) {
    const f = focus(), t = performance.now();
    for (const n of npcs) {
      const d = Math.hypot(n.x - f.x, n.y - f.y);
      if (d > 900) continue;
      if (n.walker) {
        if (Math.hypot(n.tx - n.x, n.ty - n.y) < 4) { n.tx = n.hx + (Math.random() - 0.5) * 120; n.ty = n.hy + (Math.random() - 0.5) * 60; }
        n.walk += stepTo(n, n.tx, n.ty, 40, dt, 7) * 0.09;
      } else if (d < 140 && !inCar) n.a += angDiff(Math.atan2(player.y - n.y, player.x - n.x), n.a) * Math.min(1, dt * 5);
      n.sayT -= dt;
      if (robbery && dist(n, robbery.pl) < 500 && n.sayT < 8) { n.bubble = '🚨 حرامي! حرامي!'; n.bubbleT = t; n.sayT = 3; }
      else if (n.sayT <= 0) { n.sayT = 9 + Math.random() * 10; if (d < 500) { n.bubble = n.say[(Math.random() * n.say.length) | 0]; n.bubbleT = t; } }
    }
  }
  function talkTo(n) {
    const opts = [['💬 دردش معه', () => chatWith(npcInfo(n), n)]].concat(n.opts(), [['👋 مع السلامة', closeSheet]]);
    const list = el('div', { class: 'list' });
    for (const [title, fn] of opts) list.append(item({ em: title.split(' ')[0], title: title.split(' ').slice(1).join(' '), onClick: fn }));
    const tip = n.tips[(Math.random() * n.tips.length) | 0];
    openSheet('💬 ' + n.name, [el('div', { class: 'npcsay' }, '«' + n.hi() + '»'), el('div', { class: 'note' }, '💡 ' + tip), list]);
  }
  function npcDirections() {
    const list = el('div', { class: 'list' });
    for (const pl of LC.places) if (pl.id !== 'shop') list.append(item({ em: pl.emoji, title: pl.name, sub: pl.hint || '', onClick: () => { waypoint = { x: pl.x, y: pl.y, label: pl.name }; closeSheet(); toast('📍 أبو سعيد: امشِ ورا السهم'); } }));
    openSheet('🗺️ وين تبي تروح؟', [list]);
  }
  async function surrender() {
    try { cops.length = 0; setMe(await net.rpc('rp_npc_arrest')); closeSheet(); addChat(null, '🙌 ' + me.name + ' سلّم نفسه للشرطة', true); } catch (e) { fail(e); }
  }

  // ---------------- main loop ----------------
  let last = performance.now(), slowTick = 0, posSave = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; gameTime += dt;
    const t = now / 1000;
    if (cam.shake > 0) cam.shake -= dt;
    const f = mode === 'play' ? focus() : { x: cam.x, y: cam.y };
    if (!LC.roomAt(f.x, f.y) && !LC.inBase(f.x, f.y)) {
      for (const c of ai) { updateAI(c, dt); if (Math.hypot(c.x - f.x, c.y - f.y) > 1500) spawnAI(c, f); }
      for (const pd of peds) { updatePed(pd, dt); if (Math.hypot(pd.x - f.x, pd.y - f.y) > 1300) spawnPed(pd, f); }
    }

    if (mode === 'play') {
      updatePlayer(dt);
      for (const r of remotes.values()) {
        const k = Math.min(1, dt * 9);
        const ox = r.x, oy = r.y;
        r.x += (r.tx - r.x) * k; r.y += (r.ty - r.y) * k; r.a += angDiff(r.ta, r.a) * k;
        if (Math.hypot(r.x - ox, r.y - oy) > 0.3) r.walk += Math.hypot(r.x - ox, r.y - oy) * 0.09;
      }
      if (waypoint && waypoint.follow) { const r = remotes.get(waypoint.follow); if (r) { waypoint.x = r.x; waypoint.y = r.y; } }
      updateMission(dt);
      updateRobbery(dt);
      updateCops(dt);
      updateNpcs(dt);
      LC.Life.update(Date.now(), dt, focus().x, focus().y);
      LC.Army.update(dt, Date.now(), focus().x, focus().y);
      LC.City.update(dt);
      LC.Scenes.update(dt);
      LC.Tech.update(dt);
      fireCd = Math.max(0, fireCd - dt);
      if (firing) fireWeapon();
      if (warKills > 0 && !payBusy && Date.now() - lastPay > 12600) payWar();
      updateButtons();
      sendState(now);
      needs.hunger = Math.max(0, needs.hunger - dt * 0.07);
      needs.thirst = Math.max(0, needs.thirst - dt * 0.1);

      slowTick += dt;
      if (slowTick > 0.5) {
        slowTick = 0;
        renderHud(); renderMission(); renderMinimap(); manageCops();
        const sec = Math.max(0, Math.round((salaryAt - Date.now()) / 1000));
        $('salary').textContent = '🕐 ' + clockText() + ' · ' + LC.City.weather().em + ' · 💵 راتبك بعد ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') + (doubleUntil > Date.now() ? ' · 💰×2' : '');
        if (me.wanted > 0 && Date.now() > wantedUntil) { me.wanted = 0; net.updatePresence(me); toast('😮‍💨 الشرطة نستك، ما عدت مطلوب', 'good'); }
        if (sec <= 0 && !salaryBusy) paySalary();
        const jb2 = $('jailbar');
        if (jailed()) { jb2.textContent = '🔒 في السجن: ' + Math.ceil((jailUntil - Date.now()) / 1000) + ' ث'; jb2.classList.remove('hidden'); }
        else if (!jb2.classList.contains('hidden')) {
          jb2.classList.add('hidden');
          const p = LC.placeById.police; player.x = p.x; player.y = p.y + 20; toast('🔓 طلعت من السجن', 'good');
        }
        if (needs.hunger < 12 && rand() < 0.02) toast('🍔 جوعان! روح السوق أو مطعم', 'bad');
        if (needs.thirst < 12 && rand() < 0.02) toast('🥤 عطشان! اشرب شي', 'bad');
      }
      posSave += dt;
      if (posSave > 5) { posSave = 0; localStorage.setItem('lc_pos2', JSON.stringify({ x: Math.round(player.x), y: Math.round(player.y) })); localStorage.setItem('lc_needs', JSON.stringify(needs)); }
    }
    render(t);
    requestAnimationFrame(frame);
  }

  async function paySalary() {
    salaryBusy = true;
    try { const r = await net.rpc('rp_salary'); setMe(r.me); toast('💵 الراتب نزل: +' + money(r.pay), 'money', 3500); sfx.cash(); }
    catch (e) { await refreshMe(); }
    salaryBusy = false;
  }

  // ---------------- start screen ----------------
  function skinCanvas(i) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.scale(2, 2);
    LC.drawPerson(g, 16, 17, -Math.PI / 2, i, 0);
    return c;
  }
  function buildSkins() {
    const box = $('skins'); box.innerHTML = '';
    LC.SKINS.forEach((s, i) => {
      const c = skinCanvas(i);
      if (i === skinSel) c.classList.add('sel');
      c.addEventListener('click', () => { skinSel = i; localStorage.setItem('lc_skin', i); sfx.click(); buildSkins(); });
      box.append(c);
    });
  }
  function applyCfg() {
    $('unofficial').classList.toggle('hidden', !!appCfg.official);
    $('news').textContent = appCfg.news || '';
    $('news').classList.toggle('hidden', !appCfg.news);
    if (mode === 'login') {
      if (appCfg.block) { $('login-msg').textContent = appCfg.block; $('enter').disabled = true; }
      else if (!appCfg.online) { $('login-msg').textContent = '🛠️ اللعب أونلاين متوقف مؤقتًا، جرّب بعد شوي'; $('enter').disabled = true; }
      else { $('enter').disabled = false; if ($('login-msg').textContent.indexOf('متوقف') >= 0) $('login-msg').textContent = ''; }
    }
  }
  let known = null;
  async function checkAccount() {
    if (!LC.hasToken()) return showNew();
    try {
      known = await net.rpc('rp_me');
      $('back-name').textContent = known.name;
      $('back-money').textContent = '💰 ' + money(known.money) + ' · ' + (JOBS[known.job] || JOBS.none).emoji + ' ' + (JOBS[known.job] || JOBS.none).name;
      $('login-new').classList.add('hidden'); $('login-back').classList.remove('hidden');
    } catch (e) {
      const m = String(e.message || '');
      if (m.indexOf('no_player') >= 0) return showNew();
      if (m.indexOf('banned') >= 0) { $('login-msg').textContent = LC.errorText(e); $('enter').disabled = true; return; }
      $('login-msg').textContent = LC.errorText(e);
      showNew();
    }
  }
  function showNew() { known = null; $('login-new').classList.remove('hidden'); $('login-back').classList.add('hidden'); }

  $('enter').onclick = async () => {
    au();
    const btn = $('enter');
    btn.disabled = true; $('login-msg').textContent = '';
    try {
      const p = known
        ? await net.rpc('rp_me')
        : await net.rpc('rp_join', { p_name: $('name').value.trim(), p_skin: skinSel });
      startGame(p);
    } catch (e) { $('login-msg').textContent = LC.errorText(e); }
    btn.disabled = false;
  };
  $('restore').onclick = () => {
    const inp = el('input', { class: 'field', placeholder: 'الصق رمز حسابك هنا', dir: 'ltr' });
    openSheet('🔑 استرجاع حساب', [
      el('div', { class: 'note' }, 'الرمز موجود في الجوال ← الإعدادات داخل اللعبة على جهازك القديم.'), inp,
      el('button', { class: 'btn big green', onclick: async () => {
        const v = inp.value.trim();
        if (!/^[0-9a-f]{24,}$/i.test(v)) return toast('الرمز غير صحيح', 'bad');
        const old = LC.hasToken() ? LC.token() : null;
        LC.setToken(v);
        try { await net.rpc('rp_me'); closeSheet(); toast('✅ رجع حسابك', 'good'); checkAccount(); }
        catch (e) { if (old) LC.setToken(old); toast(LC.errorText(e), 'bad'); }
      } }, 'استرجاع'),
    ]);
  };
  $('about').onclick = () => { if (window.AndroidApp) window.AndroidApp.about(); else openSheet('ℹ️ عن اللعبة', [el('div', { class: 'note' }, 'مدينة الحياة — لعبة حياة واقعية أونلاين. صنعها @uryon29 بمساعدة Claude.')]); };

  function startGame(p) {
    mode = 'play';
    $('login').classList.add('hidden');
    $('hud').classList.remove('hidden');
    kickBase = p.kicked_at || 0;
    setMe(p);
    LC.Army.leaderPos = (id) => {
      if (id === me.id) return inCar && myCar ? { x: myCar.x, y: myCar.y, a: myCar.a } : { x: player.x, y: player.y, a: player.a };
      const r = remotes.get(id);
      return r ? { x: r.x, y: r.y, a: r.a || 0 } : null;
    };
    const api = {
      me: () => me, setMe, net, toast, fail, sfx, el, item, openSheet, closeSheet, phoneShow, closePhone, money, focus, addChat, drawMarker, remotes, refreshMe, openHouse,
      setWaypoint: (x, y, label) => { waypoint = { x, y, label }; }, clearWaypoint: () => { waypoint = null; },
      shake: (s) => { cam.shake = Math.max(cam.shake, s); }, zoom: () => cam.z, myCar: () => myCar, inCar: () => inCar, playing: () => mode === 'play',
    };
    LC.City.init(api);
    LC.Scenes.init(api);
    LC.Tech.init(api);
    const saved = JSON.parse(localStorage.getItem('lc_pos2') || 'null');
    const h = myHouse();
    let spawn = saved && !LC.hits(saved.x, saved.y, 9) ? saved : me.house ? h : { x: LC.placeById.hall.x + (rand() - 0.5) * 80, y: LC.placeById.hall.y + 40 };
    if (LC.hits(spawn.x, spawn.y, 9)) spawn = { x: LC.placeById.hall.x, y: LC.placeById.hall.y + 40 };
    player.x = spawn.x; player.y = spawn.y; player.a = -Math.PI / 2;
    cam.x = player.x; cam.y = player.y;
    net.connect(me);
    if (me.job !== 'none') { if (LC.JOB_VEH[me.job]) spawnCar(LC.JOB_VEH[me.job]); startMission(); }
    else if (me.cars.length) spawnCar(me.cars[me.cars.length - 1]);
    addChat(null, '👋 أهلًا ' + me.name + '! ' + (me.job === 'none' ? 'روح 🏛️ البلدية عشان تختار وظيفة.' : 'بالتوفيق في شغلك.'), true);
    if (me.job === 'none') waypoint = { x: LC.placeById.hall.x, y: LC.placeById.hall.y, label: 'البلدية' };
    setInterval(refreshMe, 60000);
    checkNews(false);
    if (me.daily_ready) setTimeout(() => { if (!$('sheet').classList.contains('hidden')) return; openSheet('🎁 المكافأة اليومية', dailyNodes(false)); }, 1800);
  }

  try { if (sessionStorage.getItem('lc_kicked')) { sessionStorage.removeItem('lc_kicked'); $('login-msg').textContent = '👢 الأدمن طلّعك من السيرفر. تقدر ترجع تدخل.'; } } catch (e) { /* ignore */ }
  buildNpcs();
  LC.Life.build();
  buildSkins();
  applyCfg();
  checkAccount();
  requestAnimationFrame(frame);
  window.LCdebug = { player, get me() { return me; }, get myCar() { return myCar; }, remotes, spawnCar, enterCar, exitCar, get inCar() { return inCar; }, startMission, get mission() { return mission; }, cops, npcs, orderSheet, giveOrder };
})();
