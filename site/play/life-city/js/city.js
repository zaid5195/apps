// City life systems: elections and the mayor, houses and businesses, gangs and turf, the
// big bank heist, emergencies (fire, crash, quake), the news channel, car tuning and races,
// marriage, the stock market and the weather. Money and ownership live on the server
// (rp_* functions); weather and emergencies come from the clock, so every player sees the same.
(function () {
  'use strict';
  const LC = window.LC;
  const C = (LC.City = {});
  const P = LC.P, R = LC.R;
  let A = null;                       // helpers handed over by game.js
  let city = null, off = 0, lastLoad = 0, loading = null, seenFeed = null;
  const own = new Map(), gangs = new Map();
  let turf = new Array(9).fill(null);
  const now = () => Date.now() + off;
  const sec = () => now() / 1000;
  const fmtT = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? h + ' س ' + m + ' د' : m ? m + ' د ' + (s % 60) + ' ث' : s + ' ث'; };
  const ago = (t) => { const s = Math.max(0, sec() - t); return s < 60 ? 'الحين' : s < 3600 ? 'قبل ' + Math.floor(s / 60) + ' د' : s < 86400 ? 'قبل ' + Math.floor(s / 3600) + ' س' : 'قبل ' + Math.floor(s / 86400) + ' يوم'; };
  const isect = (i, j) => ({ x: i * P + R / 2, y: j * P + R / 2 });
  const me = () => (A ? A.me() : null);
  const lawful = (job) => job === 'police' || job === 'army' || job === 'judge';

  // ---------------- data ----------------
  const BIZ = [];
  for (const lot of LC.lots) if (lot.kind === 'shops') for (const b of lot.buildings) {
    BIZ.push({ i: BIZ.length, id: 'b:' + BIZ.length, x: (b.x0 + b.x1) / 2, y: b.y1 + 26, name: b.shop.name, em: b.shop.emoji, food: !!b.shop.food });
  }
  C.BIZ = BIZ;
  const housePrice = (i) => 15000 + (i % 5) * 5000;
  const bizPrice = (i) => 20000 + (i % 4) * 10000;
  const priceOf = (id) => (id[0] === 'h' ? housePrice(+id.slice(2)) : bizPrice(+id.slice(2)));
  const rateOf = (id, l, rented) => (id[0] === 'b' ? Math.round(priceOf(id) * 0.006 * l) : rented ? Math.round(priceOf(id) * 0.004 * l) : 0);
  const posOf = (id) => (id[0] === 'h' ? LC.houses[+id.slice(2)] : BIZ[+id.slice(2)]);
  const nameOf = (id) => (id[0] === 'h' ? 'بيت رقم ' + (+id.slice(2) + 1) : posOf(id).em + ' ' + posOf(id).name + ' رقم ' + (+id.slice(2) + 1));

  const ZONES = ['الشمال الغربي', 'الشمال', 'الشمال الشرقي', 'الغرب', 'الوسط', 'الشرق', 'الجنوب الغربي', 'الجنوب', 'الجنوب الشرقي'];
  const ZI = [2, 6, 9];
  const flags = ZONES.map((n, z) => ({ z, name: n, x: ZI[z % 3] * P - 14, y: ZI[(z / 3) | 0] * P - 14 }));
  const GANG_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#111827', '#f8fafc'];

  const SYMS = { BNK: ['🏦', 'بنك المدينة'], DEF: ['🛡️', 'الدفاع الوطنية'], MED: ['💊', 'الحياة الطبية'], OIL: ['🛢️', 'نفط المدينة'], FOOD: ['🍔', 'مطاعم الحارة'], TRN: ['🚌', 'نقل المدينة'] };
  const COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f8fafc', '#111827', '#9ca3af', '#a16207'];
  const NEON = [null, '#22d3ee', '#a855f7', '#f43f5e', '#22c55e', '#facc15', '#f8fafc'];
  const NEON_N = ['بدون', 'سماوي', 'بنفسجي', 'وردي', 'أخضر', 'ذهبي', 'أبيض'];
  const TRACKS = [
    { name: 'حلبة الوسط', pts: [[3, 3], [7, 3], [7, 7], [3, 7], [3, 3]] },
    { name: 'دائرة المدينة', pts: [[1, 1], [9, 1], [9, 9], [1, 9], [1, 1]] },
    { name: 'الماراثون الكبير', pts: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 5], [10, 5]] },
  ].map((t) => Object.assign(t, { cps: t.pts.map(([i, j]) => isect(i, j)) }));
  C.TRACKS = TRACKS;

  // ---------------- loading the city ----------------
  async function load(force) {
    if (loading) return loading;
    if (!force && city && Date.now() - lastLoad < 25000) return city;
    loading = (async () => {
      try { apply(await A.net.rpc('rp_city')); } catch (e) { /* keep the old copy */ }
      loading = null;
      return city;
    })();
    return loading;
  }
  C.load = load;
  function apply(c) {
    if (!c) return;
    city = c; lastLoad = Date.now(); off = c.now * 1000 - Date.now();
    own.clear(); for (const p of c.props || []) own.set(p.id, p);
    gangs.clear(); for (const g of c.gangs || []) gangs.set(g.id, g);
    turf = new Array(9).fill(null); for (const t of c.turf || []) turf[t.zone] = t.gang;
    const top = (c.feed || [])[0];
    if (top) {
      if (seenFeed != null && top.at > seenFeed) { A.toast('📰 ' + top.em + ' ' + top.txt.slice(0, 90), 'good', 5000); A.sfx.chat(); }
      seenFeed = Math.max(seenFeed || 0, top.at);
    } else if (seenFeed == null) seenFeed = 0;
    const m = me();
    if (m && m.gang_invite && c.invite && askedInvite !== m.gang_invite) { askedInvite = m.gang_invite; askInvite(c.invite); }
    if (m && m.proposal && c.proposal_name && askedProposal !== m.proposal) { askedProposal = m.proposal; askProposal(m.proposal, c.proposal_name); }
  }
  let askedInvite = null, askedProposal = null;
  const refresh = async (msg) => { A.net.send('e', { k: 'city', msg: msg || null }); await load(true); };

  C.init = function (api) {
    A = api;
    load(true).then(() => legacyHouse());
    setInterval(() => { if (A.playing()) load(false); }, 30000);
  };
  async function legacyHouse() {
    const m = me();
    if (!m || !m.house || m.home) return;
    let h = 0;
    for (const ch of m.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const idx = h % LC.houses.length;
    try { A.setMe(await A.net.rpc('rp_prop_legacy', { p_id: 'h:' + idx })); load(true); } catch (e) { /* someone has it; they keep the old bonus */ }
  }
  C.homeIdx = function () {
    const m = me();
    if (m && m.home && m.home[0] === 'h') return +m.home.slice(2);
    return null;
  };

  // ---------------- events from other players ----------------
  C.onEvent = function (e) {
    const m = me();
    if (e.k === 'city') { if (e.msg) A.toast(String(e.msg).slice(0, 100), 'good', 4500); load(true); return true; }
    if (e.k === 'heist') {
      load(true);
      if (m.job === 'police') { A.toast('🚨 سرقة كبرى في البنك! ' + e.by + ' وعصابته يحفرون الخزنة! روح بسرعة', 'bad', 7000); A.sfx.bad(); A.setWaypoint(LC.placeById.bank.x, LC.placeById.bank.y, '🚨 البنك'); }
      else if (!lawful(m.job)) {
        A.openSheet('💣 سرقة كبرى!', [el('div', { class: 'npcsay' }, '«' + e.by + ' يجمع عصابة لسرقة خزنة البنك! عندك 45 ثانية تنضم — لازم تكون عند البنك»'),
          el('div', { class: 'row2' },
            el('button', { class: 'btn green', onclick: () => { A.closeSheet(); A.setWaypoint(LC.placeById.bank.x, LC.placeById.bank.y, '🏦 البنك'); } }, '📍 وين البنك'),
            el('button', { class: 'btn', onclick: A.closeSheet }, '❌ لا'))]);
      }
      return true;
    }
    if (e.k === 'turf') {
      load(true);
      if (m.job === 'police') { A.toast('🏴 عصابة «' + e.g + '» تسيطر على حي ' + ZONES[e.z] + '!', 'bad', 5000); A.setWaypoint(flags[e.z].x, flags[e.z].y, '🏴 ' + ZONES[e.z]); }
      else A.addChat(null, '🏴 عصابة «' + e.g + '» سيطرت على حي ' + ZONES[e.z], true);
      return true;
    }
    if (e.k === 'wed') { A.toast('💍 ألف مبروك! ' + e.a + ' و ' + e.b + ' تزوجوا 🎉', 'good', 6000); A.addChat(null, '💍 ' + e.a + ' و ' + e.b + ' تزوجوا! 🎉', true); A.sfx.cash(); load(true); return true; }
    if (e.k === 'race') { A.toast('🏁 ' + e.by + ' يتحداك في سباق «' + TRACKS[e.t].name + '»! روح لنقطة البداية', 'good', 6000); const s = TRACKS[e.t].cps[0]; A.setWaypoint(s.x, s.y, '🏁 ' + TRACKS[e.t].name); return true; }
    if (e.k === 'raced') { A.addChat(null, '🏁 ' + e.by + ' خلّص «' + TRACKS[e.t].name + '» في ' + (e.ms / 1000).toFixed(2) + ' ث', true); return true; }
    if (e.to !== m.id) return false;
    if (e.k === 'propose') { askedProposal = null; A.refreshMe().then(() => load(true)); return true; }
    if (e.k === 'ginvite') { askedInvite = null; A.refreshMe().then(() => load(true)); return true; }
    if (e.k === 'gkick') { A.toast('🏴 انطردت من العصابة', 'bad', 4000); A.refreshMe(); load(true); return true; }
    if (e.k === 'gpay') { A.toast('🏴 زعيم العصابة عطاك ' + A.money(e.amt), 'money', 4000); A.sfx.cash(); A.refreshMe(); return true; }
    return false;
  };
  const el = (...a) => A.el(...a);
  const item = (o) => A.item(o);
  const call = async (fn, args) => { try { const r = await A.net.rpc(fn, args); return r; } catch (e) { A.fail(e); return null; } };
  const meOf = (r) => (r && r.me ? r.me : r);

  // ---------------- weather ----------------
  const WX = {
    clear: { em: '☀️', name: 'صحو', grip: 1, speed: 1 },
    rain: { em: '🌧️', name: 'مطر', grip: 0.8, speed: 0.93 },
    fog: { em: '🌫️', name: 'ضباب', grip: 1, speed: 0.95 },
    dust: { em: '🌪️', name: 'عاصفة غبار', grip: 0.9, speed: 0.9 },
    storm: { em: '⛈️', name: 'عاصفة رعدية', grip: 0.7, speed: 0.85 },
  };
  let wxKey = null;
  function weather() {
    const o = city && city.over && city.over.admin_wx;
    if (o && WX[o.k] && sec() < o.until) return Object.assign({ k: o.k, admin: true }, WX[o.k]);
    const r = LC.rng(Math.floor(sec() / 1200) * 31 + 7); r();
    const x = r(), k = x < 0.55 ? 'clear' : x < 0.75 ? 'rain' : x < 0.85 ? 'fog' : x < 0.95 ? 'dust' : 'storm';
    return Object.assign({ k }, WX[k]);
  }
  C.weather = weather;
  C.weatherIcon = () => { const w = weather(); return w.em + ' ' + w.name; };
  C.drive = function (c) {
    const w = weather(), m = me();
    let max = w.speed, turn = w.grip;
    if (m && m.mods && m.mods[c.type] && m.cars.indexOf(c.type) >= 0) max *= 1 + 0.08 * (m.mods[c.type].t || 0);
    return { max, turn };
  };
  C.drawScreen = function (c, VW, VH, t, indoor) {
    if (indoor) return;
    const w = weather();
    if (w.k === 'rain' || w.k === 'storm') {
      const n = w.k === 'storm' ? 220 : 130;
      c.strokeStyle = 'rgba(190,210,255,0.45)'; c.lineWidth = 1.2; c.beginPath();
      for (let i = 0; i < n; i++) {
        const x = ((i * 977 + t * 260) % (VW + 100)) - 50, y = ((i * 613 + t * 900 * (1 + (i % 3) * 0.2)) % (VH + 60)) - 30;
        c.moveTo(x, y); c.lineTo(x - 6, y + 16);
      }
      c.stroke();
      c.fillStyle = 'rgba(30,50,80,0.12)'; c.fillRect(0, 0, VW, VH);
      if (w.k === 'storm') {
        const s = Math.floor(t * 2), r = LC.rng(s)();
        if (r < 0.04) { c.fillStyle = 'rgba(255,255,255,' + (0.5 - (t * 2 - s) * 0.5) + ')'; c.fillRect(0, 0, VW, VH); }
      }
    } else if (w.k === 'fog') {
      const g = c.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.18, VW / 2, VH / 2, Math.max(VW, VH) * 0.7);
      g.addColorStop(0, 'rgba(215,222,230,0.15)'); g.addColorStop(1, 'rgba(215,222,230,0.85)');
      c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    } else if (w.k === 'dust') {
      c.fillStyle = 'rgba(194,140,60,0.32)'; c.fillRect(0, 0, VW, VH);
      c.fillStyle = 'rgba(160,110,50,0.5)';
      for (let i = 0; i < 90; i++) { const x = ((i * 389 + t * 420) % (VW + 40)) - 20, y = (i * 211 + Math.sin(t + i) * 20) % VH; c.fillRect(x, y, 3, 1.5); }
    }
  };

  // ---------------- emergencies ----------------
  const RESP = ['fire', 'medic', 'police', 'army', 'mechanic'];
  const DIS = { fire: { em: '🔥', name: 'حريق' }, crash: { em: '💥', name: 'حادث مروري كبير' }, quake: { em: '🌋', name: 'زلزال' } };
  const disCache = new Map();
  function disaster(slot) {
    if (disCache.has(slot)) return disCache.get(slot);
    const r = LC.rng(slot * 7919 + 17);
    let d = null;
    if (r() < 0.7) {
      const roll = r(), kind = roll < 0.5 ? 'fire' : roll < 0.85 ? 'crash' : 'quake';
      d = buildDis(r, slot, kind, slot * 600 + 45, slot * 600 + 405, 's' + slot);
    }
    disCache.set(slot, d);
    return d;
  }
  // an emergency the admin started: same shape, its own seed and times
  function adminDis() {
    const o = city && city.over && city.over.admin_dis, t = sec();
    if (!o || !DIS[o.kind] || t < o.t0 || t >= o.t1) return null;
    const key = 'a' + o.seed + o.kind;
    if (!disCache.has(key)) disCache.set(key, buildDis(LC.rng(o.seed), Math.floor(o.t0 / 600), o.kind, o.t0, o.t1, key));
    return disCache.get(key);
  }
  function buildDis(r, slot, kind, t0, t1, id) {
      const sites = [];
      for (let k = 0; k < (kind === 'quake' ? 3 : 1); k++) {
        if (kind === 'crash') { const p = isect(1 + ((r() * 9) | 0), 1 + ((r() * 9) | 0)); sites.push({ x: p.x, y: p.y }); }
        else {
          let lot = null;
          for (let tries = 0; tries < 50 && !lot; tries++) { const l = LC.lots[(r() * LC.lots.length) | 0]; if (l.buildings.length && (l.kind === 'houses' || l.kind === 'tower' || l.kind === 'shops')) lot = l; }
          const b = lot.buildings[(r() * lot.buildings.length) | 0];
          const hd = b.houseIdx != null ? LC.houses[b.houseIdx] : null;
          sites.push({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, b, door: hd ? { x: hd.x, y: hd.y } : { x: (b.x0 + b.x1) / 2, y: b.y1 + 22 } });
        }
      }
      return { id, slot, kind, t0, t1, sites };
  }
  function activeDis() {
    const ad = adminDis();
    if (ad) return ad;
    const s = Math.floor(sec() / 600), d = disaster(s), t = sec();
    return d && t >= d.t0 && t < d.t1 ? d : null;
  }
  C.activeDis = activeDis;
  const spotOf = (s) => s.door || s;
  let disSeen = null;
  const claimed = new Set();
  function disNotify(d) {
    if (!d || disSeen === d.id) return;
    disSeen = d.id;
    const m = me(), info = DIS[d.kind], p = spotOf(d.sites[0]);
    A.addChat(null, info.em + ' ' + info.name + ' في المدينة!', true);
    if (d.kind === 'quake') { A.shake(3); A.sfx.boom(0.5); }
    if (RESP.indexOf(m.job) >= 0) { A.toast(info.em + ' ' + info.name + '! روح بسرعة وساعد — مكافأة', 'bad', 6000); A.sfx.bad(); A.setWaypoint(p.x, p.y, info.em + ' ' + info.name); }
    else A.toast(info.em + ' ' + info.name + ' في المدينة! خلك بعيد', 'bad', 4500);
  }
  function respLabel(kind, job) {
    if (job === 'fire') return kind === 'fire' ? '🧯 أطفئ الحريق' : '🚒 ساعد بالموقع';
    if (job === 'medic') return '🚑 أسعف المصابين';
    if (job === 'mechanic') return kind === 'crash' ? '🔧 اسحب السيارات' : '🔧 أصلح الأضرار';
    return '🚧 أمّن الموقع';
  }

  // ---------------- long actions (hold your ground for N seconds) ----------------
  let work = null;
  function startWork(label, need, x, y, done) {
    if (work) return;
    work = { label, need, t: 0, x, y, done };
    A.toast('⏳ ' + label + '… خلك بمكانك', 'good');
  }
  function updateWork(dt) {
    if (!work) return;
    const f = A.focus();
    if (Math.hypot(f.x - work.x, f.y - work.y) > 110) { A.toast('❌ ابتعدت، انقطع الشغل', 'bad'); work = null; return; }
    work.t += dt;
    if (work.t >= work.need) { const w = work; work = null; w.done(); }
  }

  // ---------------- the heist ----------------
  function heist() {
    const h = city && city.heist;
    if (!h) return null;
    const el2 = sec() - h.start;
    const phase = el2 < 45 ? 'join' : el2 < 75 ? 'drill' : el2 < 300 ? 'loot' : 'over';
    const m = me();
    return Object.assign({}, h, { el: el2, phase, mine: h.crew.indexOf(m.id) >= 0, looted2: h.looted.indexOf(m.id) >= 0, cool: Math.max(0, h.start + 1200 - sec()) });
  }
  C.bankExtra = function () {
    const m = me(), h = heist(), nodes = [];
    nodes.push(el('button', { class: 'btn big blue', style: 'margin-top:10px', onclick: () => { A.closeSheet(); stocksApp(true); } }, '📈 سوق الأسهم'));
    if (lawful(m.job)) {
      if (h && h.phase !== 'over') nodes.push(el('div', { class: 'note' }, '🚨 فيه سرقة كبرى شغّالة الحين! ' + h.names.join('، ')));
      return nodes;
    }
    const box = el('div', { class: 'note', style: 'margin-top:10px' });
    if (!h || h.phase === 'over') {
      if (h && h.cool > 0) { box.textContent = '💣 السرقة الكبرى: الخزنة تتعبّى… جرّب بعد ' + fmtT(h.cool); nodes.push(box); return nodes; }
      box.textContent = '💣 السرقة الكبرى: اجمع عصابة (حتى 6). تشتري أدوات بـ $800، أصحابك ينضمون خلال 45 ثانية، بعدها تحفرون الخزنة 30 ثانية وأنتم عند البنك، وبعدها كل واحد ياخذ نصيبه. كل ما زادت العصابة زاد النصيب! وتصير مطلوب ⭐⭐⭐⭐⭐';
      nodes.push(box, el('button', { class: 'btn big red', onclick: startHeist }, '💣 ابدأ السرقة الكبرى ($800)'));
    } else if (h.phase === 'join' && !h.mine) {
      nodes.push(el('button', { class: 'btn big red', style: 'margin-top:10px', onclick: joinHeist }, '🤝 انضم لعصابة ' + h.names[0] + ' (' + Math.ceil(45 - h.el) + ' ث)'));
    } else {
      box.textContent = '💣 السرقة الشغالة: ' + h.names.join('، ') + (h.mine ? (h.phase === 'join' ? ' — انتظر الباقين…' : h.phase === 'drill' ? ' — الحفر ' + Math.round(((h.el - 45) / 30) * 100) + '%' : h.looted2 ? ' — أخذت نصيبك، اهرب!' : ' — الخزنة مفتوحة! خذ نصيبك') : '');
      nodes.push(box);
      if (h.mine && h.phase === 'loot' && !h.looted2) nodes.push(el('button', { class: 'btn big green', onclick: lootHeist }, '💰 افتح الخزنة'));
    }
    return nodes;
  };
  async function startHeist() {
    const r = await call('rp_heist_start');
    if (!r) return;
    A.setMe(r); A.closeSheet(); await load(true);
    A.net.send('e', { k: 'heist', by: me().name });
    A.net.send('e', { k: 'alarm', place: 'البنك — سرقة كبرى!', x: LC.placeById.bank.x, y: LC.placeById.bank.y });
    A.toast('💣 بدأت السرقة! أصحابك عندهم 45 ثانية ينضمون — خلك عند البنك', 'bad', 6000); A.sfx.bad();
  }
  async function joinHeist() {
    const b = LC.placeById.bank, f = A.focus();
    if (Math.hypot(f.x - b.x, f.y - b.y) > 300) return A.toast('لازم تكون عند البنك 🏦', 'bad');
    const r = await call('rp_heist_join');
    if (!r) return;
    A.setMe(r); A.closeSheet(); await load(true); A.net.send('e', { k: 'city' });
    A.toast('🤝 صرت من العصابة! خلك عند البنك', 'good');
  }
  async function lootHeist() {
    const r = await call('rp_heist_loot');
    if (!r) return;
    A.setMe(r.me); A.closeSheet(); A.sfx.cash();
    A.toast('💰 أخذت ' + A.money(r.loot) + '! اهرب الحين — الشرطة كلها وراك ⭐⭐⭐⭐⭐', 'money', 6000);
    A.net.updatePresence(me()); refresh();
  }

  // ---------------- actions next to the player ----------------
  C.action = function (f, inCar) {
    const m = me();
    if (work) return { label: '⏳ ' + work.label + ' ' + Math.round((work.t / work.need) * 100) + '%', fn: () => {} };
    const d = activeDis();
    if (d && RESP.indexOf(m.job) >= 0 && !claimed.has(d.slot)) {
      for (const s of d.sites) { const p = spotOf(s); if (Math.hypot(f.x - p.x, f.y - p.y) < 90) return { label: respLabel(d.kind, m.job), fn: () => startWork(respLabel(d.kind, m.job), 6, f.x, f.y, () => payEvent(d)) }; }
    }
    if (race && race.go) return null;
    if (inCar) {
      for (let k = 0; k < TRACKS.length; k++) { const s = TRACKS[k].cps[0]; if (Math.hypot(f.x - s.x, f.y - s.y) < 70) return { label: '🏁 ' + TRACKS[k].name, fn: () => raceMenu(k) }; }
      return null;
    }
    const h = heist(), b = LC.placeById.bank;
    if (h && h.mine && h.phase === 'loot' && !h.looted2 && Math.hypot(f.x - b.x, f.y - b.y) < 60) return { label: '💰 افتح الخزنة', fn: lootHeist };
    if (m.gang) for (const fl of flags) if (Math.hypot(f.x - fl.x, f.y - fl.y) < 50 && turf[fl.z] !== m.gang) {
      return { label: '🏴 سيطر على ' + fl.name, fn: () => startWork('السيطرة على ' + fl.name, 20, f.x, f.y, () => capture(fl)) };
    }
    for (const hs of LC.houses) if (Math.abs(f.x - hs.x) < 34 && Math.abs(f.y - hs.y) < 34) {
      const id = 'h:' + hs.idx, p = own.get(id);
      if (p && p.o === m.id) return { label: p.r ? '🏠 بيتك المؤجَّر' : '🏠 بيتي', fn: () => houseMenu(hs.idx) };
      if (p) return { label: '🏠 بيت ' + p.on, fn: () => othersProp(id) };
      return { label: '🏷️ للبيع ' + A.money(housePrice(hs.idx)), fn: () => buyMenu(id) };
    }
    for (const b2 of BIZ) if (!b2.food && Math.abs(f.x - b2.x) < 30 && Math.abs(f.y - b2.y) < 30) return { label: b2.em + ' ' + b2.name, fn: () => bizMenu(b2.i) };
    return null;
  };
  async function payEvent(d) {
    claimed.add(d.slot);
    const r = await call('rp_event_pay', { p_slot: d.slot });
    if (!r) return;
    A.setMe(r.me); A.sfx.cash(); A.toast('🎖️ شكرًا يا بطل! +' + A.money(r.pay), 'money', 4000);
  }
  async function capture(fl) {
    const r = await call('rp_turf_capture', { p_zone: fl.z });
    if (!r) return;
    A.setMe(r); A.net.updatePresence(me());
    const g = gangs.get(me().gang);
    A.sfx.cash(); A.toast('🏴 الحي صار لعصابتكم! (+$120 كل 10 دقايق لصندوق العصابة) — بس صرت مطلوب ⭐', 'good', 5000);
    A.net.send('e', { k: 'turf', z: fl.z, g: g ? g.name : '' });
    await load(true);
  }

  // ---------------- updates and drawing ----------------
  let lastWx = null;
  C.update = function (dt) {
    updateWork(dt);
    updateRace(dt);
    const d = activeDis();
    if (d) disNotify(d);
    const w = weather();
    if (lastWx && lastWx !== w.k) A.toast(w.em + ' تغيّر الجو: ' + w.name + (w.grip < 1 ? ' — انتبه، الطريق يزلق!' : ''), w.grip < 1 ? 'bad' : 'good', 4500);
    lastWx = w.k;
    const h = heist();
    if (h && h.mine && h.phase === 'drill') {
      const b = LC.placeById.bank, f = A.focus();
      if (Math.hypot(f.x - b.x, f.y - b.y) > 260 && Math.random() < dt) A.toast('⚠️ ارجع للبنك! الحفر يبيك هناك', 'bad');
    }
  };
  C.drawWorld = function (c, t, vis, label) {
    const m = me(), f = A.focus(), near = A.zoom() > 0.75;
    // owned houses and shops
    if (near) {
      for (const hs of LC.houses) if (vis(hs.x, hs.y, 40)) {
        const p = own.get('h:' + hs.idx);
        if (!p) { c.fillStyle = '#7c2d12'; c.fillRect(hs.x + 20, hs.y - 16, 2, 16); c.fillStyle = '#fef3c7'; c.fillRect(hs.x + 12, hs.y - 26, 20, 11); c.fillStyle = '#b91c1c'; c.font = 'bold 7px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('للبيع', hs.x + 22, hs.y - 20); }
        else if (p.o !== m.id) label('🏠 ' + p.on, hs.x, hs.y - 30, '#e2e8f0', 9);
        else if (p.r) label('🏠 مؤجَّر', hs.x, hs.y - 30, '#bbf7d0', 9);
      }
      for (const b of BIZ) if (vis(b.x, b.y, 50)) {
        const p = own.get(b.id);
        label(p ? '🏪 ' + p.on : '🏷️ للبيع', b.x, b.y + 22, p ? (p.o === m.id ? '#bbf7d0' : '#e2e8f0') : '#fde68a', 9);
      }
    }
    // turf flags
    for (const fl of flags) if (vis(fl.x, fl.y, 60)) {
      const g = gangs.get(turf[fl.z]), col = g ? g.color : '#94a3b8';
      c.fillStyle = '#334155'; c.fillRect(fl.x - 1.5, fl.y - 34, 3, 34);
      const wv = Math.sin(t * 4 + fl.z) * 2;
      c.fillStyle = col; c.beginPath(); c.moveTo(fl.x + 1.5, fl.y - 34); c.lineTo(fl.x + 24, fl.y - 28 + wv); c.lineTo(fl.x + 1.5, fl.y - 21); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1; c.stroke();
      label('🏴 ' + fl.name + (g ? ' · ' + g.name : ''), fl.x, fl.y + 12, g ? col : '#cbd5e1', 10);
    }
    // emergencies
    const d = activeDis();
    if (d) for (const s of d.sites) {
      const p = spotOf(s);
      if (!vis(s.x, s.y, 220)) continue;
      if (d.kind === 'fire' || d.kind === 'quake') {
        const b = s.b;
        if (d.kind === 'quake') { c.fillStyle = 'rgba(68,64,60,0.8)'; for (let k = 0; k < 9; k++) { const r2 = LC.rng(k + d.slot)(); c.fillRect(p.x - 30 + k * 7, p.y - 8 + r2 * 12, 6 + r2 * 6, 5); } }
        if (LC.R3 && LC.R3.active) { for (let k = 0; k < 5; k++) LC.R3.fire(b.x0 + ((k + 0.5) / 5) * (b.x1 - b.x0), (b.y0 + b.y1) / 2 + Math.sin(k * 3) * (b.y1 - b.y0) * 0.25, 1.6, d.kind === 'fire' ? b.h3 || 0 : 0); } else
        for (let k = 0; k < 7; k++) {
          const fx = b.x0 + ((k + 0.5) / 7) * (b.x1 - b.x0), fy = (b.y0 + b.y1) / 2 + Math.sin(k * 3) * (b.y1 - b.y0) * 0.25;
          const h = 20 + Math.sin(t * 9 + k * 1.7) * 8;
          c.fillStyle = 'rgba(239,68,68,0.75)'; c.beginPath(); c.ellipse(fx, fy - h / 2, 13, h * 1.1, 0, 0, 7); c.fill();
          c.fillStyle = 'rgba(249,115,22,0.9)'; c.beginPath(); c.ellipse(fx, fy - h / 2, 9, h, 0, 0, 7); c.fill();
          c.fillStyle = 'rgba(253,224,71,0.9)'; c.beginPath(); c.ellipse(fx, fy - h / 3, 4, h * 0.55, 0, 0, 7); c.fill();
          c.fillStyle = 'rgba(55,55,55,0.35)'; c.beginPath(); c.arc(fx + Math.sin(t + k) * 10, fy - 30 - ((t * 30 + k * 13) % 60), 10 + ((t * 10 + k * 5) % 12), 0, 7); c.fill();
        }
      } else {
        LC.drawCar(c, p.x - 40, p.y - 22, 0.6, 'car_city', { color: '#64748b', dmg: 0.9 });
        LC.drawCar(c, p.x + 34, p.y + 26, 2.4, 'car_sport', { dmg: 0.9 });
        c.fillStyle = 'rgba(15,23,42,0.5)'; c.beginPath(); c.ellipse(p.x - 5, p.y + 2, 22, 9, 0.4, 0, 7); c.fill();
        c.fillStyle = 'rgba(55,55,55,0.35)'; c.beginPath(); c.arc(p.x, p.y - 20 - ((t * 25) % 40), 14, 0, 7); c.fill();
        c.fillStyle = '#f97316'; for (const k of [-40, 40]) { c.beginPath(); c.moveTo(p.x + k, p.y + 30); c.lineTo(p.x + k - 6, p.y + 42); c.lineTo(p.x + k + 6, p.y + 42); c.fill(); }
      }
      A.drawMarker(p.x, p.y, '#ef4444', t, 40);
      label(DIS[d.kind].em + ' ' + DIS[d.kind].name, p.x, p.y - 48, '#fca5a5', 13);
    }
    // the bank during a heist
    const h = heist(), b = LC.placeById.bank;
    if (h && h.phase !== 'over' && vis(b.x, b.y, 200)) {
      const pc = h.phase === 'join' ? 0 : h.phase === 'drill' ? (h.el - 45) / 30 : 1;
      c.fillStyle = 'rgba(15,23,42,0.8)'; c.fillRect(b.x - 50, b.y - 70, 100, 10);
      c.fillStyle = pc >= 1 ? '#22c55e' : '#f59e0b'; c.fillRect(b.x - 49, b.y - 69, 98 * pc, 8);
      label(h.phase === 'join' ? '💣 العصابة تتجمع…' : h.phase === 'drill' ? '🔩 الحفر في الخزنة' : '💰 الخزنة مفتوحة!', b.x, b.y - 80, '#fde047', 12);
      if (((t * 3) | 0) % 2) { c.fillStyle = 'rgba(239,68,68,0.35)'; c.beginPath(); c.arc(b.x, b.y - 40, 60, 0, 7); c.fill(); }
    }
    // races: the start lines and the next checkpoint
    for (let k = 0; k < TRACKS.length; k++) {
      const s = TRACKS[k].cps[0];
      if (!vis(s.x, s.y, 80) || (race && race.k === k)) continue;
      checker(c, s.x, s.y, 40);
      if (near) label('🏁 ' + TRACKS[k].name, s.x, s.y - 30, '#fef08a', 11);
    }
    if (race) {
      const cp = TRACKS[race.k].cps[race.i];
      if (cp) { A.drawMarker(cp.x, cp.y, race.i === TRACKS[race.k].cps.length - 1 ? '#22c55e' : '#e879f9', t, 52); label(race.i === TRACKS[race.k].cps.length - 1 ? '🏁 خط النهاية' : '🚩 ' + race.i + '/' + (TRACKS[race.k].cps.length - 1), cp.x, cp.y - 62, '#f5d0fe', 12); }
      const txt = race.go ? '⏱️ ' + ((performance.now() - race.t0) / 1000).toFixed(1) : String(Math.ceil((race.t0 - performance.now()) / 1000));
      label(txt, f.x, f.y - 58, '#fff', race.go ? 16 : 30);
    }
    if (work) {
      c.fillStyle = 'rgba(15,23,42,0.85)'; c.fillRect(f.x - 30, f.y + 26, 60, 8);
      c.fillStyle = '#22c55e'; c.fillRect(f.x - 29, f.y + 27, 58 * Math.min(1, work.t / work.need), 6);
    }
  };
  function checker(c, x, y, w) {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#f8fafc'; c.fillRect(x - w + i * (w / 4), y - 6 + j * 6, w / 4, 6); }
  }
  C.drawMinimap = function (mctx, pt) {
    const d = activeDis();
    if (d) for (const s of d.sites) { const [x, y] = pt(spotOf(s).x, spotOf(s).y); mctx.fillText(DIS[d.kind].em, x, y); }
    const m = me();
    if (m && m.spouse) { const r = A.remotes.get(m.spouse); if (r) { const [x, y] = pt(r.x, r.y); mctx.fillText('💍', x, y); } }
    const h = heist();
    if (h && h.phase !== 'over') { const [x, y] = pt(LC.placeById.bank.x, LC.placeById.bank.y); mctx.fillText('🚨', x, y - 10); }
  };
  // a small line under a player's name: gang, marriage, mayor
  C.tag = function (id, gang, spouse) {
    const parts = [];
    let color = '#e2e8f0';
    if (city && city.gov && city.gov.mayor === id) { parts.push('🏛️ رئيس البلدية'); color = '#fde047'; }
    const g = gang && gangs.get(gang);
    if (g) { parts.push('🏴 ' + g.name); color = g.color === '#111827' ? '#cbd5e1' : g.color; }
    if (spouse) parts.push('💍');
    return parts.length ? { text: parts.join(' · '), color } : null;
  };

  // ---------------- player card: marriage and gang invites ----------------
  C.playerItems = function (r) {
    const m = me(), out = [];
    if (!m.spouse && !r.sp) out.push(item({ em: '💍', title: 'اطلب الزواج', sub: 'إذا وافق تصيرون زوجين في المدينة', onClick: () => propose(r) }));
    if (m.spouse === r.id) out.push(item({ em: '💍', title: 'زوجك/زوجتك ❤️', sub: 'راتب +30 لكم الاثنين، وتشوفون بعض على الخريطة', cls: 'dim' }));
    const g = m.gang && gangs.get(m.gang);
    if (g && g.leader === m.id && !r.g && !lawful(r.job)) out.push(item({ em: '🏴', title: 'ادعه لعصابة «' + g.name + '»', onClick: () => invite(r) }));
    return out;
  };
  async function propose(r) {
    const res = await call('rp_propose', { p_to: r.id });
    if (!res) return;
    A.net.send('e', { k: 'propose', to: r.id, by: me().name });
    A.closeSheet(); A.toast('💍 أرسلت طلب الزواج لـ ' + r.name + '، انتظر رده', 'good');
  }
  function askProposal(from, name) {
    A.sfx.chat();
    A.openSheet('💍 طلب زواج', [el('div', { class: 'npcsay' }, '«' + name + ' يطلب الزواج منك! توافق؟»'),
      el('div', { class: 'row2' },
        el('button', { class: 'btn green', onclick: () => marry(from, true, name) }, '💍 موافق'),
        el('button', { class: 'btn', onclick: () => marry(from, false, name) }, '❌ لا'))]);
  }
  async function marry(from, yes, name) {
    A.closeSheet();
    const r = await call('rp_marry', { p_from: from, p_yes: yes });
    if (!r) return;
    A.setMe(r); A.net.updatePresence(me());
    if (yes) { A.net.send('e', { k: 'wed', a: name, b: me().name }); A.toast('💍 ألف مبروك! 🎉', 'good', 5000); A.sfx.cash(); }
    load(true);
  }
  async function invite(r) {
    const res = await call('rp_gang_invite', { p_to: r.id });
    if (!res) return;
    A.net.send('e', { k: 'ginvite', to: r.id });
    A.closeSheet(); A.toast('🏴 أرسلت الدعوة لـ ' + r.name, 'good');
  }
  function askInvite(name) {
    A.sfx.chat();
    A.openSheet('🏴 دعوة عصابة', [el('div', { class: 'npcsay' }, '«عصابة ' + name + ' تبيك معهم!»'),
      el('div', { class: 'note' }, 'العصابة تسيطر على أحياء المدينة وتجمع فلوس في صندوقها. الشرطة بتطاردكم!'),
      el('div', { class: 'row2' },
        el('button', { class: 'btn green', onclick: () => answerInvite(true) }, '✅ أنضم'),
        el('button', { class: 'btn', onclick: () => answerInvite(false) }, '❌ لا'))]);
  }
  async function answerInvite(yes) {
    A.closeSheet();
    const r = await call('rp_gang_answer', { p_yes: yes });
    if (!r) return;
    A.setMe(r); A.net.updatePresence(me());
    if (yes && r.gang) { A.toast('🏴 صرت من العصابة!', 'good'); refresh(); }
  }

  // ---------------- elections and the mayor ----------------
  C.hallExtra = () => [el('button', { class: 'btn big blue', style: 'margin-top:10px', onclick: () => { A.closeSheet(); govApp(true); } }, '🗳️ الانتخابات ورئيس البلدية')];
  async function govApp(fresh) {
    await load(true);
    A.phoneShow('🏛️ البلدية', govNodes, fresh);
  }
  function govNodes() {
    const m = me(), g = (city && city.gov) || {}, e = city && city.elect, out = [];
    const b = g.budget || {};
    out.push(el('div', { class: 'note', style: 'font-weight:700' }, '🏛️ رئيس البلدية: ' + (g.mayor_name || 'ما فيه رئيس للحين')));
    if (g.term_end && g.mayor_name) out.push(el('div', { class: 'note' }, '⏳ تنتهي ولايته بعد ' + fmtT(g.term_end - sec())));
    out.push(el('div', { class: 'note' }, '💰 خزينة البلدية: ' + A.money(g.treasury || 0) + ' · 🧾 الضريبة: ' + (g.tax || 0) + '%'));
    out.push(el('div', { class: 'note' }, '🎁 مكافأة الأقسام مع كل راتب: 👮 ' + (b.police || 0) + ' · 🚑 ' + (b.medic || 0) + ' · 🚒 ' + (b.fire || 0) + ' · 🪖 ' + (b.army || 0)));
    if (e) {
      const voting = sec() >= e.run_end;
      out.push(el('div', { class: 'note', style: 'font-weight:700;margin-top:10px' }, '🗳️ الانتخابات رقم ' + e.n + ' — ' + (voting ? 'التصويت شغّال، يخلص بعد ' + fmtT(e.vote_end - sec()) : 'الترشيح مفتوح، يخلص بعد ' + fmtT(e.run_end - sec()))));
      const list = el('div', { class: 'list' });
      if (!e.cands.length) list.append(el('div', { class: 'note' }, 'ما ترشّح أحد للحين — كن أول واحد!'));
      for (const cd of e.cands) list.append(item({ em: e.my_vote === cd.id ? '✅' : '🙋', title: cd.name + ' — ' + cd.votes + ' صوت', sub: '«' + cd.slogan + '»', price: voting && !e.my_vote ? 'صوّت' : '', onClick: voting && !e.my_vote ? () => vote(cd) : null }));
      out.push(list);
      if (!voting && !e.cands.some((cd) => cd.id === m.id)) {
        const inp = el('input', { class: 'field', maxlength: '60', placeholder: 'شعار حملتك… مثلًا: مدينة أنظف ورواتب أعلى' });
        out.push(inp, el('button', { class: 'btn big green', onclick: async () => {
          const r = await call('rp_candidate', { p_slogan: inp.value });
          if (r) { apply(r); A.refreshMe(); A.net.send('e', { k: 'city' }); A.toast('🙋 ترشّحت! اقنع الناس يصوتون لك', 'good'); A.phoneShow('🏛️ البلدية', govNodes, false); }
        } }, '🙋 ترشّح ($1,000)'), el('div', { class: 'note' }, 'لازم تكون مخلص 5 مهمات على الأقل. التصويت يحتاج 3 مهمات.'));
      }
    }
    if (m.mayor || m.is_admin) out.push(...mayorNodes(g));
    if (m.is_admin) out.push(...adminElection());
    return out;
  }
  async function vote(cd) {
    const r = await call('rp_vote', { p_cand: cd.id });
    if (r) { apply(r); A.toast('✅ صوّت لـ ' + cd.name, 'good'); A.net.send('e', { k: 'city' }); A.phoneShow('🏛️ البلدية', govNodes, false); }
  }
  function mayorNodes(g) {
    const sel = (cur, opts) => { const s = el('select', { class: 'field' }); for (const o of opts) { const op = el('option', { value: o }, String(o)); if (o === cur) op.selected = true; s.append(op); } return s; };
    const b = g.budget || {};
    const tax = sel(g.tax || 0, [0, 2, 5, 8, 10, 15, 20]);
    const pol = sel(b.police || 0, [0, 50, 100, 150, 200]), med = sel(b.medic || 0, [0, 50, 100, 150, 200]);
    const fir = sel(b.fire || 0, [0, 50, 100, 150, 200]), arm = sel(b.army || 0, [0, 50, 100, 150, 200]);
    const say = el('input', { class: 'field', maxlength: '140', placeholder: 'بيان رسمي للمدينة…' });
    const row = (t, s) => el('div', { class: 'row2', style: 'align-items:center' }, el('div', { class: 'note' }, t), s);
    return [
      el('div', { class: 'note', style: 'font-weight:700;margin-top:12px' }, '🏛️ مكتب رئيس البلدية'),
      el('div', { class: 'note' }, 'الضريبة تنخصم من رواتب الكل ودخل المحلات وتروح للخزينة. من الخزينة تنصرف مكافأة الأقسام مع كل راتب، وراتبك كرئيس.'),
      row('🧾 الضريبة %', tax), row('👮 مكافأة الشرطة', pol), row('🚑 مكافأة المسعفين', med), row('🚒 مكافأة الإطفاء', fir), row('🪖 مكافأة الجيش', arm),
      el('button', { class: 'btn big green', onclick: async () => {
        const r = await call('rp_mayor_set', { p_tax: +tax.value, p_budget: { police: +pol.value, medic: +med.value, fire: +fir.value, army: +arm.value } });
        if (r) { apply(r); A.net.send('e', { k: 'city', msg: '🏛️ رئيس البلدية غيّر الضريبة إلى ' + tax.value + '%' }); A.toast('✅ اعتمدنا القرار', 'good'); }
      } }, '✅ اعتمد القرار'),
      say,
      el('button', { class: 'btn big blue', onclick: async () => {
        const r = await call('rp_feed_post', { p_text: say.value });
        if (r) { apply(r); say.value = ''; A.net.send('e', { k: 'city' }); A.toast('📢 نزل البيان في الأخبار', 'good'); }
      } }, '📢 انشر بيان'),
    ];
  }
  function adminElection() {
    const b = (mn, t) => el('button', { class: 'btn ' + (mn ? 'blue' : 'red'), onclick: async () => {
      const r = await call('rp_admin_election', { p_minutes: mn });
      if (r) { apply(r); A.net.send('e', { k: 'city' }); A.toast(mn ? '🗳️ بدأت انتخابات جديدة' : '🗳️ سكّرنا الانتخابات وأعلنا الفايز', 'good'); A.phoneShow('🏛️ البلدية', govNodes, false); }
    } }, t);
    return [el('div', { class: 'note', style: 'font-weight:700;margin-top:12px' }, '🛡️ الأدمن: انتخابات جديدة (نص المدة ترشيح ونصها تصويت)'),
      el('div', { class: 'row2' }, b(20, '20 د'), b(60, 'ساعة'), b(1440, 'يوم')), el('div', { class: 'row2' }, b(0, '⏹️ أنهِ الانتخابات الحين'))];
  }
  C.adminNodes = () => [el('button', { class: 'btn big blue', style: 'margin-top:8px', onclick: () => govApp(false) }, '🗳️ الانتخابات والبلدية')];

  // ---------------- houses, shops, the estate office ----------------
  function myProps() { const m = me(); return [...own.values()].filter((p) => p.o === m.id); }
  C.estateMenu = async function () {
    await load(true);
    const f = A.focus(), m = me();
    const mine = myProps();
    const nodes = [el('div', { class: 'note' }, 'البيت مكان ترتاح فيه (+50 على الراتب) وتقدر تأجّره. المحل يجيب دخل كل 10 دقايق. تقدر تملك حتى 6 أملاك. الشراء يكون عند باب البيت أو المحل.')];
    if (mine.length) nodes.push(el('button', { class: 'btn big green', onclick: () => { A.closeSheet(); propsApp(true); } }, '🏘️ أملاكي (' + mine.length + ')'));
    const near = (arr) => arr.map((o) => [o, Math.hypot(o.x - f.x, o.y - f.y)]).sort((a, b) => a[1] - b[1]).slice(0, 6);
    const list = el('div', { class: 'list' });
    list.append(el('div', { class: 'note', style: 'font-weight:700' }, '🏠 بيوت للبيع قريبة منك'));
    for (const [h, d] of near(LC.houses.filter((h) => !own.has('h:' + h.idx)))) list.append(item({ em: '🏠', title: 'بيت رقم ' + (h.idx + 1), sub: Math.round(d / 10) + 'م · إيجار حتى ' + A.money(rateOf('h:' + h.idx, 3, true)) + '/10د', price: A.money(housePrice(h.idx)), onClick: () => { A.setWaypoint(h.x, h.y, 'بيت رقم ' + (h.idx + 1)); A.closeSheet(); } }));
    list.append(el('div', { class: 'note', style: 'font-weight:700' }, '🏪 محلات للبيع'));
    for (const [b, d] of near(BIZ.filter((b) => !own.has(b.id)))) list.append(item({ em: b.em, title: b.name + ' رقم ' + (b.i + 1), sub: Math.round(d / 10) + 'م · دخل ' + A.money(rateOf(b.id, 1)) + '/10د', price: A.money(bizPrice(b.i)), onClick: () => { A.setWaypoint(b.x, b.y, b.name); A.closeSheet(); } }));
    nodes.push(list);
    if (!m.house) nodes.push(el('div', { class: 'note' }, '📍 اضغط على أي بيت أو محل يحدد لك مكانه.'));
    A.openSheet('🏠 العقارات', nodes);
  };
  function buyMenu(id) {
    const pr = priceOf(id), isH = id[0] === 'h';
    A.openSheet('🏷️ ' + nameOf(id), [
      el('div', { class: 'note' }, isH ? '🏠 بيت للبيع. ترتاح فيه، و+50 على راتبك، أو تأجّره ويجيب لك ' + A.money(rateOf(id, 1, true)) + ' كل 10 دقايق (ويزيد مع التطوير).' : '🏪 محل للبيع. يجيب لك ' + A.money(rateOf(id, 1)) + ' كل 10 دقايق (يتجمع لين ساعتين)، ويزيد مع التطوير.'),
      el('button', { class: 'btn big green', onclick: async () => {
        const r = await call('rp_prop_buy', { p_id: id });
        if (!r) return;
        A.setMe(r); A.sfx.cash(); A.closeSheet(); A.toast('🎉 مبروك! ' + nameOf(id) + ' صار لك', 'good', 4000); refresh();
      } }, '💰 اشتر — ' + A.money(pr))]);
  }
  function othersProp(id) {
    const p = own.get(id), m = me();
    const nodes = [el('div', { class: 'note' }, 'هذا ' + nameOf(id) + ' ملك ' + p.on + (p.r ? ' (مؤجَّر)' : '') + ' — مستوى ' + p.l)];
    if (m.spouse && p.o === m.spouse && id[0] === 'h') nodes.push(el('button', { class: 'btn big green', onclick: () => { A.closeSheet(); A.openHouse(); } }, '😴 بيت العائلة — استرح'));
    A.openSheet('🏠 ' + p.on, nodes);
  }
  function propNodes(id, inPhone) {
    const p = own.get(id), m = me(), isH = id[0] === 'h';
    if (!p) return [el('div', { class: 'note' }, 'ما عاد ملكك.')];
    const up = p.l < 3 ? Math.round(priceOf(id) * 0.5 * p.l) : 0, back = Math.round(priceOf(id) * 0.7 * (1 + 0.5 * (p.l - 1)));
    const after = async (r, msg) => { if (!r) return; A.setMe(meOf(r)); A.sfx.cash(); if (msg) A.toast(msg, 'good'); await load(true); if (inPhone) A.phoneShow(nameOf(id), () => propNodes(id, true), false); else A.closeSheet(); };
    const nodes = [el('div', { class: 'note' }, '⭐ المستوى ' + p.l + '/3' + (isH ? (p.r ? ' · مؤجَّر: ' + A.money(rateOf(id, p.l, true)) + '/10د' : m.home === id ? ' · 🏠 بيتك الأساسي' : ' · فاضي') : ' · الدخل ' + A.money(rateOf(id, p.l)) + '/10د') + (p.due ? ' · 💰 جاهز: ' + A.money(p.due) : ''))];
    if (isH && !p.r) nodes.push(el('button', { class: 'btn big green', onclick: () => { A.closeSheet(); A.openHouse(); } }, '😴 استرح'));
    if (isH && !p.r && m.home !== id) nodes.push(el('button', { class: 'btn big', onclick: async () => after(await call('rp_prop_home', { p_id: id }), '🏠 صار بيتك الأساسي') }, '🏠 خلّه بيتي الأساسي'));
    if (isH) nodes.push(el('button', { class: 'btn big blue', onclick: async () => after(await call('rp_prop_rent', { p_id: id, p_on: !p.r }), p.r ? '🔑 رجع البيت لك' : '🔑 أجّرته! الإيجار يتجمع كل 10 دقايق') }, p.r ? '🔑 وقّف التأجير' : '🔑 أجّر البيت (' + A.money(rateOf(id, p.l, true)) + '/10د)'));
    if (p.due > 0) nodes.push(el('button', { class: 'btn big green', onclick: collectAll }, '💰 استلم الدخل'));
    if (up) nodes.push(el('button', { class: 'btn big', onclick: async () => after(await call('rp_prop_upgrade', { p_id: id }), '⭐ طوّرته للمستوى ' + (p.l + 1)) }, (isH ? '🛋️ أثّث وطوّر' : '🏗️ وسّع المحل') + ' للمستوى ' + (p.l + 1) + ' — ' + A.money(up)));
    nodes.push(el('button', { class: 'btn big red', onclick: async () => { if (!confirm('تبيع ' + nameOf(id) + ' بـ ' + A.money(back) + '؟')) return; const r = await call('rp_prop_sell', { p_id: id }); if (r) { await after(r, '💵 بعته بـ ' + A.money(r.back)); refresh(); } } }, '💵 بيع (' + A.money(back) + ')'));
    return nodes;
  }
  function houseMenu(idx) { A.openSheet('🏠 ' + nameOf('h:' + idx), propNodes('h:' + idx, false)); }
  function bizMenu(i) {
    const id = 'b:' + i, p = own.get(id), m = me();
    if (p && p.o === m.id) return A.openSheet(nameOf(id), propNodes(id, false));
    if (p) return othersProp(id);
    buyMenu(id);
  }
  // extra lines in a food shop's menu
  C.bizNodes = function (pl) {
    const b = BIZ.find((x) => Math.abs(x.x - pl.x) < 2 && Math.abs(x.y - pl.y) < 2);
    if (!b) return [];
    const p = own.get(b.id), m = me();
    if (p && p.o === m.id) return [el('button', { class: 'btn big green', style: 'margin-top:8px', onclick: () => { A.closeSheet(); bizMenu(b.i); } }, '🏪 محلك — الإدارة')];
    if (p) return [el('div', { class: 'note' }, '🏪 المحل ملك ' + p.on)];
    return [el('button', { class: 'btn big', style: 'margin-top:8px', onclick: () => { A.closeSheet(); buyMenu(b.id); } }, '🏷️ المحل للبيع — ' + A.money(bizPrice(b.i)))];
  };
  async function collectAll() {
    const r = await call('rp_prop_collect');
    if (!r) return;
    A.setMe(r.me);
    if (r.got > 0) { A.sfx.cash(); A.toast('💰 استلمت ' + A.money(r.got) + (r.tax ? ' (ضريبة ' + A.money(r.tax) + ')' : ''), 'money', 4000); }
    else A.toast('ما فيه دخل جاهز للحين، تعال بعد شوي');
    await load(true);
    A.phoneShow('🏘️ أملاكي', propsNodes, false);
  }
  async function propsApp(fresh) { await load(true); A.phoneShow('🏘️ أملاكي', propsNodes, fresh); }
  function propsNodes() {
    const mine = myProps(), list = el('div', { class: 'list' });
    let due = 0;
    if (!mine.length) list.append(el('div', { class: 'note' }, 'ما عندك أملاك. روح مكتب العقارات 🏠 أو دوّر على لوحة «للبيع» عند البيوت والمحلات.'));
    for (const p of mine) {
      due += p.due || 0;
      const pos = posOf(p.id);
      list.append(item({ em: p.id[0] === 'h' ? '🏠' : pos.em, title: nameOf(p.id) + ' ⭐' + p.l, sub: p.id[0] === 'h' ? (p.r ? 'مؤجَّر · ' + A.money(rateOf(p.id, p.l, true)) + '/10د' : me().home === p.id ? 'بيتك الأساسي' : 'فاضي') : 'دخل ' + A.money(rateOf(p.id, p.l)) + '/10د', price: p.due ? A.money(p.due) : '', onClick: () => A.phoneShow(nameOf(p.id), () => propNodes(p.id, true)) }));
    }
    return [el('button', { class: 'btn big green', onclick: collectAll }, '💰 استلم كل الدخل' + (due ? ' (' + A.money(due) + ')' : '')), list,
      el('button', { class: 'btn big', onclick: () => { A.closePhone(); C.estateMenu(); } }, '🏷️ أملاك للبيع')];
  }

  // ---------------- gangs ----------------
  async function gangApp(fresh) { await load(true); A.phoneShow('🏴 العصابة', gangNodes, fresh); }
  function gangNodes() {
    const m = me(), out = [];
    const g = m.gang && gangs.get(m.gang);
    const reload = () => A.phoneShow('🏴 العصابة', gangNodes, false);
    if (!g) {
      if (lawful(m.job)) out.push(el('div', { class: 'note' }, '👮 أنت من الجهات الرسمية، ما تقدر تدخل عصابة. شغلك تطاردهم!'));
      else {
        const name = el('input', { class: 'field', maxlength: '16', placeholder: 'اسم العصابة' });
        let col = GANG_COLORS[0];
        const sw = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0' });
        for (const c of GANG_COLORS) {
          const b = el('button', { style: 'width:30px;height:30px;border-radius:50%;border:3px solid ' + (c === col ? '#fff' : 'transparent') + ';background:' + c, onclick: () => { col = c; for (const x of sw.children) x.style.borderColor = 'transparent'; b.style.borderColor = '#fff'; } });
          sw.append(b);
        }
        out.push(el('div', { class: 'note' }, 'أسس عصابتك ($5,000): تسيطرون على أحياء المدينة 🏴، كل حي يجيب $120 كل 10 دقايق لصندوق العصابة. الشرطة بتطاردكم!'), name, sw,
          el('button', { class: 'btn big red', onclick: async () => {
            const r = await call('rp_gang_create', { p_name: name.value, p_color: col });
            if (r) { A.setMe(r); A.net.updatePresence(me()); A.toast('🏴 تأسست العصابة!', 'good'); await refresh(); reload(); }
          } }, '🏴 أسس عصابة ($5,000)'));
      }
    } else {
      const leader = g.leader === m.id;
      out.push(el('div', { class: 'note', style: 'font-weight:700;color:' + g.color }, '🏴 ' + g.name + (leader ? ' — أنت الزعيم 👑' : '')));
      out.push(el('div', { class: 'note' }, '🗺️ الأحياء: ' + g.zones + '/9 · 💰 الصندوق: ' + A.money(g.bank || 0)));
      out.push(el('button', { class: 'btn big green', onclick: async () => {
        const r = await call('rp_gang_collect');
        if (r) { A.toast(r.got ? '💰 دخل الأحياء: +' + A.money(r.got) + ' للصندوق' : 'ما فيه دخل جديد للحين', r.got ? 'money' : ''); await load(true); reload(); }
      } }, '💰 اجمع دخل الأحياء'));
      const zl = el('div', { class: 'list' });
      flags.forEach((fl) => { const og = gangs.get(turf[fl.z]); zl.append(item({ em: og ? (og.id === g.id ? '✅' : '⚔️') : '⚪', title: 'حي ' + fl.name, sub: og ? og.name : 'ما أحد مسيطر', onClick: () => { A.setWaypoint(fl.x, fl.y, '🏴 ' + fl.name); A.closePhone(); } })); });
      out.push(el('div', { class: 'note' }, 'روح لعلَم أي حي واضغط «سيطر» وخلك 20 ثانية. (يخليك مطلوب ⭐)'), zl);
      const ml = el('div', { class: 'list' });
      for (const mb of g.members) ml.append(item({ em: mb.id === g.leader ? '👑' : '🧑', title: mb.name, onClick: leader && mb.id !== m.id ? () => memberNodes(g, mb) : null }));
      out.push(el('div', { class: 'note', style: 'font-weight:700' }, '👥 الأعضاء (' + g.members.length + '/10)'), ml);
      if (leader) out.push(el('div', { class: 'note' }, '➕ تدعو أحد: اضغط عليه في المدينة ← «ادعه لعصابتك».'), el('button', { class: 'btn big', onclick: () => withdraw(g, { id: m.id, name: m.name }) }, '💸 اسحب من الصندوق لنفسك'));
      out.push(el('button', { class: 'btn big red', onclick: async () => {
        if (!confirm('متأكد تطلع من العصابة؟')) return;
        const r = await call('rp_gang_leave');
        if (r) { A.setMe(r); A.net.updatePresence(me()); await refresh(); reload(); }
      } }, '🚪 اطلع من العصابة'));
    }
    const all = el('div', { class: 'list' });
    for (const x of gangs.values()) all.append(item({ em: '🏴', title: x.name, sub: x.members.length + ' عضو · ' + x.zones + ' حي', cls: '' }));
    if (gangs.size) out.push(el('div', { class: 'note', style: 'font-weight:700;margin-top:10px' }, '🏴 عصابات المدينة'), all);
    return out;
  }
  function memberNodes(g, mb) {
    A.phoneShow('🧑 ' + mb.name, () => [
      el('button', { class: 'btn big green', onclick: () => withdraw(g, mb) }, '💸 أعطه من الصندوق'),
      el('button', { class: 'btn big red', onclick: async () => {
        const r = await call('rp_gang_kick', { p_to: mb.id });
        if (r) { A.net.send('e', { k: 'gkick', to: mb.id }); A.toast('🚪 طردته', 'good'); await refresh(); A.phoneShow('🏴 العصابة', gangNodes, false); }
      } }, '🚪 اطرده')]);
  }
  async function withdraw(g, mb) {
    const v = parseInt(prompt('كم تعطي ' + mb.name + '؟ (الصندوق ' + (g.bank || 0) + ')', String(Math.min(1000, g.bank || 0))) || '0', 10);
    if (!(v > 0)) return;
    const r = await call('rp_gang_withdraw', { p_to: mb.id, p_amount: v });
    if (!r) return;
    A.setMe(r); A.sfx.cash();
    if (mb.id !== me().id) A.net.send('e', { k: 'gpay', to: mb.id, amt: v });
    A.toast('💸 تم', 'good'); await load(true); A.phoneShow('🏴 العصابة', gangNodes, false);
  }

  // ---------------- stocks ----------------
  async function stocksApp(fresh) { await load(true); A.phoneShow('📈 سوق الأسهم', stockNodes, fresh); }
  function spark(h, w, hgt) {
    const cv = el('canvas', { width: w * 2, height: hgt * 2, style: 'width:' + w + 'px;height:' + hgt + 'px' });
    const c = cv.getContext('2d'), mn = Math.min(...h), mx = Math.max(...h), up = h[h.length - 1] >= h[0];
    c.strokeStyle = up ? '#22c55e' : '#ef4444'; c.lineWidth = 3; c.beginPath();
    h.forEach((v, i) => { const x = (i / Math.max(1, h.length - 1)) * w * 2, y = hgt * 2 - 4 - ((v - mn) / Math.max(0.01, mx - mn)) * (hgt * 2 - 8); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.stroke();
    return cv;
  }
  function stockNodes() {
    const mk = city && city.market, m = me(), st = m.stocks || {};
    if (!mk) return [el('div', { class: 'note' }, '📡 ما قدرنا نجيب الأسعار')];
    let worth = 0;
    const list = el('div', { class: 'list' });
    for (const s in SYMS) {
      const p = mk.p[s], h = mk.h[s] || [p], ref = h[Math.max(0, h.length - 13)], ch = ((p - ref) / ref) * 100, have = st[s] || 0;
      worth += have * p;
      const row = item({ em: SYMS[s][0], title: SYMS[s][1] + ' — ' + p.toFixed(2), sub: (ch >= 0 ? '🟢 +' : '🔴 ') + ch.toFixed(1) + '% (ساعة)' + (have ? ' · عندك ' + have + ' سهم' : ''), onClick: () => A.phoneShow(SYMS[s][0] + ' ' + SYMS[s][1], () => tradeNodes(s)) });
      row.append(spark(h, 70, 26));
      list.append(row);
    }
    return [el('div', { class: 'note' }, 'الأسعار تتحرك كل 5 دقايق وتتأثر بأحداث المدينة: الحروب ترفع الدفاع، السرقات تنزّل البنك، الكوارث ترفع الطبي… اشتر رخيص وبع غالي! (عمولة 1%)'),
      el('div', { class: 'note', style: 'font-weight:700' }, '💼 قيمة أسهمك: ' + A.money(Math.floor(worth))), list];
  }
  function tradeNodes(s) {
    const mk = city.market, p = mk.p[s], have = (me().stocks || {})[s] || 0;
    const big = spark(mk.h[s] || [p], 280, 90);
    const tr = (q) => async () => {
      const r = await call('rp_stock_trade', { p_sym: s, p_qty: q });
      if (!r) return;
      A.setMe(r); A.sfx.cash(); A.toast(q > 0 ? '📈 اشتريت ' + q + ' سهم' : '📉 بعت ' + -q + ' سهم', 'good');
      await load(true); A.phoneShow(SYMS[s][0] + ' ' + SYMS[s][1], () => tradeNodes(s), false);
    };
    return [big, el('div', { class: 'note', style: 'font-weight:700' }, 'السعر: ' + p.toFixed(2) + ' · عندك ' + have + ' سهم (' + A.money(Math.floor(have * p)) + ')'),
      el('div', { class: 'row2' }, el('button', { class: 'btn green', onclick: tr(1) }, 'اشتر 1'), el('button', { class: 'btn green', onclick: tr(10) }, 'اشتر 10'), el('button', { class: 'btn green', onclick: tr(100) }, 'اشتر 100')),
      el('div', { class: 'row2' }, el('button', { class: 'btn red', onclick: tr(-1) }, 'بع 1'), el('button', { class: 'btn red', onclick: tr(-10) }, 'بع 10'), el('button', { class: 'btn red', onclick: have ? tr(-Math.min(have, 1000)) : () => {} }, 'بع الكل'))];
  }

  // ---------------- news ----------------
  let bulletin = null;
  async function newsApp(fresh) {
    await load(true);
    A.phoneShow('📺 قناة المدينة', newsNodes, fresh);
    if (!bulletin || sec() - (bulletin.at || 0) > 600) {
      try { bulletin = await A.net.cityNews(); } catch (e) { /* no news */ }
      A.phoneShow('📺 قناة المدينة', newsNodes, false);
    }
  }
  function newsNodes() {
    const out = [], m = me();
    const tv = el('div', { style: 'background:linear-gradient(135deg,#1e3a8a,#7c3aed);border-radius:14px;padding:12px;color:#fff;margin-bottom:8px' },
      el('div', { style: 'font-weight:800;margin-bottom:6px' }, '🎙️ نشرة الأخبار' + (bulletin && bulletin.at ? ' · ' + ago(bulletin.at) : '')),
      el('div', { style: 'line-height:1.7' }, bulletin ? bulletin.txt || 'ما فيه أخبار للحين… المدينة هادية 😌' : '⏳ المذيع يجهز النشرة…'));
    out.push(tv);
    if (bulletin && bulletin.txt && window.speechSynthesis) out.push(el('button', { class: 'btn big blue', onclick: () => {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(bulletin.txt); u.lang = 'ar-SA'; u.rate = 1;
      speechSynthesis.speak(u);
    } }, '🔊 اسمع النشرة'));
    if (m.mayor || m.seat || m.is_admin) {
      const inp = el('input', { class: 'field', maxlength: '140', placeholder: 'انشر بيان رسمي…' });
      out.push(inp, el('button', { class: 'btn big', onclick: async () => {
        const r = await call('rp_feed_post', { p_text: inp.value });
        if (r) { apply(r); A.net.send('e', { k: 'city' }); A.phoneShow('📺 قناة المدينة', newsNodes, false); }
      } }, '📢 انشر'));
    }
    const list = el('div', { class: 'list' });
    const feed = (city && city.feed) || [];
    if (!feed.length) list.append(el('div', { class: 'note' }, 'ما صار شي للحين.'));
    for (const f of feed) list.append(item({ em: f.em, title: f.txt, sub: ago(f.at) }));
    out.push(el('div', { class: 'note', style: 'font-weight:700' }, '📰 آخر الأخبار'), list);
    return out;
  }

  // ---------------- tuning ----------------
  C.garageExtra = () => [el('button', { class: 'btn big', style: 'margin-top:8px', onclick: () => { A.closeSheet(); tuneMenu(); } }, '🎨 تعديل وتزويد السيارات')];
  function tuneMenu(type) {
    const m = me();
    if (!m.cars.length) return A.openSheet('🎨 التعديل', [el('div', { class: 'note' }, 'ما عندك سيارة. اشتر من معرض السيارات 🚗')]);
    type = type || (A.myCar() && m.cars.indexOf(A.myCar().type) >= 0 ? A.myCar().type : m.cars[0]);
    const md = (m.mods || {})[type] || {};
    const buy = (part, val) => async () => {
      const r = await call('rp_mod_buy', { p_car: type, p_part: part, p_val: val });
      if (r) { A.setMe(r); A.sfx.cash(); A.toast('✨ تم التعديل', 'good'); tuneMenu(type); }
    };
    const tabs = el('div', { class: 'row2' });
    for (const t of m.cars) tabs.append(el('button', { class: 'btn' + (t === type ? ' blue' : ''), onclick: () => tuneMenu(t) }, LC.VEH[t].emoji + ' ' + LC.VEH[t].name));
    const sw = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0' });
    COLORS.forEach((c, i) => sw.append(el('button', { style: 'width:32px;height:32px;border-radius:8px;border:3px solid ' + (md.c === i ? '#fff' : 'transparent') + ';background:' + c, onclick: buy('c', i) })));
    const nn = el('div', { class: 'row2', style: 'flex-wrap:wrap' });
    NEON.forEach((c, i) => nn.append(el('button', { class: 'btn' + ((md.n || 0) === i ? ' blue' : ''), style: c ? 'box-shadow:0 0 10px ' + c : '', onclick: buy('n', i) }, NEON_N[i])));
    const t = md.t || 0;
    return A.openSheet('🎨 الورشة — التعديل', [tabs,
      el('div', { class: 'note', style: 'font-weight:700' }, '🎨 اللون ($500)'), sw,
      el('div', { class: 'note', style: 'font-weight:700' }, '💡 نيون تحت السيارة ($1,200)'), nn,
      el('div', { class: 'note', style: 'font-weight:700' }, '🚀 تيربو: ' + '🟩'.repeat(t) + '⬜'.repeat(3 - t) + ' (+8% سرعة لكل مستوى)'),
      t < 3 ? el('button', { class: 'btn big green', onclick: buy('t', t + 1) }, '🚀 تيربو مستوى ' + (t + 1) + ' — ' + A.money(3000 * (t + 1))) : el('div', { class: 'note' }, '🔥 التيربو كامل!')]);
  }
  // how a car looks: my own mods, or the ones another player sent
  C.look = function (type, md) {
    if (!md) return {};
    return { color: md[0] != null && md[0] >= 0 ? COLORS[md[0]] : null, neon: NEON[md[1] || 0] || null };
  };
  C.myMd = function (type) {
    const m = me(), md = m && m.mods && m.mods[type];
    if (!md || m.cars.indexOf(type) < 0) return 0;
    return [md.c != null ? md.c : -1, md.n || 0];
  };

  // ---------------- races ----------------
  let race = null;
  async function raceMenu(k) {
    const tr = TRACKS[k];
    let top = [];
    try { top = await A.net.rpc0('rp_race_top', { p_track: k }); } catch (e) { /* offline */ }
    const list = el('div', { class: 'list' });
    if (!top.length) list.append(el('div', { class: 'note' }, 'ما أحد سجّل وقت للحين — كن الأول!'));
    top.forEach((x, i) => list.append(item({ em: ['🥇', '🥈', '🥉'][i] || '🏁', title: x.name, price: (x.ms / 1000).toFixed(2) + ' ث' })));
    A.openSheet('🏁 ' + tr.name, [el('div', { class: 'note' }, (tr.cps.length - 1) + ' نقاط تفتيش. عدّي عليها بالترتيب بأسرع وقت. الرقم الشخصي الجديد = $250، وغيره $80.'),
      el('button', { class: 'btn big green', onclick: () => { A.closeSheet(); startRace(k); } }, '🏁 ابدأ السباق'),
      el('button', { class: 'btn big', onclick: () => { A.net.send('e', { k: 'race', t: k, by: me().name }); A.toast('📣 تحديت كل اللاعبين!', 'good'); } }, '📣 تحدَّ اللاعبين'),
      el('div', { class: 'note', style: 'font-weight:700' }, '🏆 أفضل 10'), list]);
  }
  function startRace(k) {
    if (!A.inCar()) return A.toast('لازم تكون في سيارة 🚗', 'bad');
    race = { k, i: 1, t0: performance.now() + 3000, go: false };
    A.sfx.chat();
  }
  function updateRace() {
    if (!race) return;
    if (!A.inCar()) { race = null; return A.toast('🏁 طلعت من السيارة، انلغى السباق', 'bad'); }
    if (!race.go) { if (performance.now() >= race.t0) { race.go = true; A.toast('🏁 انطلق!', 'good', 1200); A.sfx.cash(); } return; }
    const tr = TRACKS[race.k], cp = tr.cps[race.i], f = A.focus();
    A.setWaypoint(cp.x, cp.y, race.i === tr.cps.length - 1 ? '🏁 النهاية' : '🚩 ' + race.i);
    if (Math.hypot(f.x - cp.x, f.y - cp.y) < 80) {
      race.i++; A.sfx.chat();
      if (race.i >= tr.cps.length) finishRace(Math.round(performance.now() - race.t0));
    }
  }
  async function finishRace(ms) {
    const k = race.k; race = null; A.clearWaypoint();
    A.toast('🏁 خلّصت في ' + (ms / 1000).toFixed(2) + ' ثانية!', 'good', 4000);
    const r = await call('rp_race_finish', { p_track: k, p_ms: ms });
    if (!r) return;
    A.setMe(r.me); A.sfx.cash();
    A.toast((r.pb ? '🏆 رقم شخصي جديد! ' : '👏 ') + '+' + A.money(r.prize), 'money', 4000);
    A.net.send('e', { k: 'raced', t: k, ms, by: me().name });
  }
  C.racing = () => !!race;

  // ---------------- marriage at the court ----------------
  C.courtExtra = function () {
    const m = me();
    if (!m.spouse) return [el('div', { class: 'note', style: 'margin-top:8px' }, '💍 الزواج: اضغط على أي لاعب في المدينة ← «اطلب الزواج».')];
    return [el('div', { class: 'note', style: 'margin-top:8px' }, '💍 أنت متزوج من ' + ((city && city.spouse_name) || '…')),
      el('button', { class: 'btn big red', onclick: async () => {
        if (!confirm('متأكد تبي الطلاق؟ ($1,000)')) return;
        const r = await call('rp_divorce');
        if (r) { A.setMe(r); A.net.updatePresence(me()); A.closeSheet(); A.toast('💔 تم الطلاق', 'bad'); refresh(); }
      } }, '💔 طلاق ($1,000)')];
  };

  // ---------------- phone apps ----------------
  C.apps = function (app) {
    const m = me();
    return [
      app('📺', 'الأخبار', '#1e3a8a', () => newsApp(false)),
      app('🏛️', 'البلدية', '#b45309', () => govApp(false)),
      app('🏘️', 'أملاكي', '#15803d', () => propsApp(false)),
      app('📈', 'الأسهم', '#0f766e', () => stocksApp(false)),
      !lawful(m.job) || m.gang ? app('🏴', 'العصابة', '#991b1b', () => gangApp(false)) : null,
      app('🏁', 'السباقات', '#7c3aed', () => A.phoneShow('🏁 السباقات', () => TRACKS.map((t, k) => item({ em: '🏁', title: t.name, sub: (t.cps.length - 1) + ' نقاط تفتيش', onClick: () => { A.setWaypoint(t.cps[0].x, t.cps[0].y, '🏁 ' + t.name); A.closePhone(); A.toast('📍 روح لنقطة البداية بسيارتك'); } })))),
    ];
  };

  // ---------------- offline test server (?mock=1) ----------------
  const mk = (db) => {
    if (db.city) return db.city;
    const p0 = { BNK: 120, DEF: 90, MED: 70, OIL: 60, FOOD: 40, TRN: 30 }, h = {};
    for (const s in p0) { h[s] = []; let v = p0[s]; for (let i = 0; i < 30; i++) { v = +(v * (1 + (Math.random() - 0.5) * 0.06)).toFixed(2); h[s].push(v); } p0[s] = v; }
    db.city = { gov: { mayor: null, tax: 5, budget: { police: 0, medic: 0, fire: 0, army: 0 }, treasury: 2500, term_end: null },
      elect: { n: 1, run_end: Date.now() / 1000 + 600, vote_end: Date.now() / 1000 + 1200, cands: [{ id: 'bot1', name: 'نورة', slogan: 'مدينة أجمل للجميع', votes: 2 }], my_vote: null },
      props: { 'b:1': { o: 'bot0', on: 'سلطان', l: 2, r: false } }, gangs: { 1: { id: 1, name: 'الصقور', color: '#8b5cf6', leader: 'bot4', bank: 0, members: [{ id: 'bot4', name: 'خالد' }] } },
      turf: { 4: 1 }, market: { at: Date.now() / 1000, p: p0, h }, feed: [{ em: '🗳️', txt: 'بدأت انتخابات رئيس البلدية!', at: Date.now() / 1000 - 300 }], heist: null, races: {}, gid: 2 };
    return db.city;
  };
  let feedId = 100;
  const feedAdd = (c, em, txt) => c.feed.unshift({ id: feedId++, em, txt, at: Date.now() / 1000 });
  LC.mockProf = function (db) {
    const p = db.me, c = db.city;
    return { gang: p.gang || null, gang_invite: null, spouse: p.spouse || null, proposal: null, stocks: p.stocks || {}, mods: p.mods || {}, home: p.home || null, mayor: !!(c && c.gov.mayor === p.id) };
  };
  LC.mockFns = {
    rp_city(a, db) {
      const c = mk(db), p = db.me;
      return { now: Math.floor(Date.now() / 1000), gov: Object.assign({}, c.gov, { mayor_name: c.gov.mayor === p.id ? p.name : null }), elect: c.elect,
        props: Object.entries(c.props).map(([id, x]) => ({ id, o: x.o, on: x.on, l: x.l, r: x.r, due: x.o === p.id ? rateOf(id, x.l, x.r) * 2 : null })),
        gangs: Object.values(c.gangs).map((g) => Object.assign({}, g, { zones: Object.values(c.turf).filter((z) => z === g.id).length })),
        turf: Object.entries(c.turf).map(([z, g]) => ({ zone: +z, gang: g })), invite: null, market: c.market, feed: c.feed.slice(0, 30), heist: c.heist,
        spouse_name: p.spouse ? 'ريم' : null, proposal_name: null, over: c.over || {} };
    },
    rp_candidate(a, db, prof) { const c = mk(db); c.elect.cands.push({ id: db.me.id, name: db.me.name, slogan: a.p_slogan || 'صوتك أمانة', votes: 0 }); db.me.money -= 1000; feedAdd(c, '🗳️', db.me.name + ' ترشّح'); return LC.mockFns.rp_city(a, db); },
    rp_vote(a, db) { const c = mk(db); c.elect.my_vote = a.p_cand; c.elect.cands.find((x) => x.id === a.p_cand).votes++; return LC.mockFns.rp_city(a, db); },
    rp_admin_election(a, db) {
      const c = mk(db);
      if (a.p_minutes <= 0) { const w = c.elect.cands.slice().sort((x, y) => y.votes - x.votes)[0]; if (w) { c.gov.mayor = w.id; feedAdd(c, '🏛️', 'فاز ' + w.name + ' بالانتخابات!'); } c.gov.term_end = Date.now() / 1000 + 7 * 86400; c.elect = null; }
      else c.elect = { n: (c.elect ? c.elect.n : 1) + 1, run_end: Date.now() / 1000 + a.p_minutes * 30, vote_end: Date.now() / 1000 + a.p_minutes * 60, cands: [], my_vote: null };
      return LC.mockFns.rp_city(a, db);
    },
    rp_mayor_set(a, db) { const c = mk(db); c.gov.tax = a.p_tax; c.gov.budget = a.p_budget; feedAdd(c, '🏛️', 'رئيس البلدية حدد الضريبة ' + a.p_tax + '%'); return LC.mockFns.rp_city(a, db); },
    rp_feed_post(a, db) { const c = mk(db); feedAdd(c, '📢', db.me.name + ': ' + a.p_text); return LC.mockFns.rp_city(a, db); },
    rp_prop_buy(a, db, prof, fail) {
      const c = mk(db), pr = priceOf(a.p_id);
      if (c.props[a.p_id]) fail('owned_other'); if (db.me.money < pr) fail('no_money');
      db.me.money -= pr; c.props[a.p_id] = { o: db.me.id, on: db.me.name, l: 1, r: false };
      if (a.p_id[0] === 'h') { db.me.house = true; if (!db.me.home) db.me.home = a.p_id; }
      return prof();
    },
    rp_prop_sell(a, db, prof) { const c = mk(db), x = c.props[a.p_id], back = Math.round(priceOf(a.p_id) * 0.7 * (1 + 0.5 * (x.l - 1))); delete c.props[a.p_id]; db.me.money += back; if (db.me.home === a.p_id) db.me.home = null; return { back, me: prof() }; },
    rp_prop_upgrade(a, db, prof, fail) { const x = mk(db).props[a.p_id], cost = Math.round(priceOf(a.p_id) * 0.5 * x.l); if (db.me.money < cost) fail('no_money'); db.me.money -= cost; x.l++; return prof(); },
    rp_prop_collect(a, db, prof) { const c = mk(db); let got = 0; for (const [id, x] of Object.entries(c.props)) if (x.o === db.me.id) got += rateOf(id, x.l, x.r) * 2; const tax = Math.floor((got * c.gov.tax) / 100); db.me.money += got - tax; return { got: got - tax, tax, me: prof() }; },
    rp_prop_rent(a, db, prof) { const x = mk(db).props[a.p_id]; x.r = a.p_on; if (a.p_on && db.me.home === a.p_id) db.me.home = null; return prof(); },
    rp_prop_home(a, db, prof) { db.me.home = a.p_id; return prof(); },
    rp_prop_legacy(a, db, prof) { const c = mk(db); c.props[a.p_id] = { o: db.me.id, on: db.me.name, l: 1, r: false }; db.me.home = a.p_id; return prof(); },
    rp_gang_create(a, db, prof, fail) { const c = mk(db); if (db.me.money < 5000) fail('no_money'); const id = c.gid++; c.gangs[id] = { id, name: a.p_name, color: a.p_color, leader: db.me.id, bank: 0, members: [{ id: db.me.id, name: db.me.name }] }; db.me.gang = id; db.me.money -= 5000; feedAdd(c, '🏴', 'تأسست عصابة ' + a.p_name); return prof(); },
    rp_gang_invite(a, db, prof) { return prof(); },
    rp_gang_answer(a, db, prof) { return prof(); },
    rp_gang_leave(a, db, prof) { const c = mk(db); delete c.gangs[db.me.gang]; db.me.gang = null; return prof(); },
    rp_gang_kick(a, db, prof) { return prof(); },
    rp_gang_collect(a, db, prof) { const c = mk(db), g = c.gangs[db.me.gang], z = Object.values(c.turf).filter((x) => x === g.id).length; g.bank += z * 120; return { got: z * 120, me: prof() }; },
    rp_gang_withdraw(a, db, prof, fail) { const g = mk(db).gangs[db.me.gang]; if (g.bank < a.p_amount) fail('no_money'); g.bank -= a.p_amount; if (a.p_to === db.me.id) db.me.money += a.p_amount; return prof(); },
    rp_turf_capture(a, db, prof) { const c = mk(db); c.turf[a.p_zone] = db.me.gang; db.me.wanted = Math.min(5, (db.me.wanted || 0) + 1); db.me.wanted_until = Date.now() / 1000 + 240; return prof(); },
    rp_heist_start(a, db, prof) { const c = mk(db); db.me.money -= 800; c.heist = { leader: db.me.id, crew: [db.me.id], looted: [], start: Math.floor(Date.now() / 1000), names: [db.me.name] }; return prof(); },
    rp_heist_join(a, db, prof) { return prof(); },
    rp_heist_loot(a, db, prof, fail) { const c = mk(db), h = c.heist; if (!h || Date.now() / 1000 - h.start < 75) fail('too_fast'); h.looted.push(db.me.id); const loot = 3200 + Math.floor(Math.random() * 800); db.me.money += loot; db.me.wanted = 5; db.me.wanted_until = Date.now() / 1000 + 420; feedAdd(c, '🏦', 'سرقة كبرى في البنك!'); return { loot, me: prof() }; },
    rp_event_pay(a, db, prof) { db.me.money += 300; return { pay: 300, me: prof() }; },
    rp_stock_trade(a, db, prof, fail) {
      const c = mk(db), p = c.market.p[a.p_sym], st = (db.me.stocks = db.me.stocks || {}), have = st[a.p_sym] || 0;
      if (a.p_qty > 0) { const cost = Math.ceil(p * a.p_qty * 1.01); if (db.me.money < cost) fail('no_money'); db.me.money -= cost; } else { if (have < -a.p_qty) fail('bad_amount'); db.me.money += Math.floor(p * -a.p_qty * 0.99); }
      st[a.p_sym] = have + a.p_qty; return prof();
    },
    rp_mod_buy(a, db, prof, fail) {
      const cost = a.p_part === 'c' ? 500 : a.p_part === 'n' ? (a.p_val ? 1200 : 0) : 3000 * a.p_val;
      if (db.me.money < cost) fail('no_money');
      db.me.money -= cost; const mods = (db.me.mods = db.me.mods || {}); mods[a.p_car] = Object.assign({}, mods[a.p_car], { [a.p_part]: a.p_val }); return prof();
    },
    rp_race_top(a, db) { const c = mk(db); return [{ name: 'سلطان', ms: 41230 }].concat(c.races[a.p_track] ? [{ name: db.me.name, ms: c.races[a.p_track] }] : []).sort((x, y) => x.ms - y.ms); },
    rp_race_finish(a, db, prof) { const c = mk(db), old = c.races[a.p_track], pb = !old || a.p_ms < old; if (pb) c.races[a.p_track] = a.p_ms; const prize = pb ? 250 : 80; db.me.money += prize; return { pb, prize, top: LC.mockFns.rp_race_top(a, db), me: prof() }; },
    rp_propose(a, db, prof) { return prof(); },
    rp_marry(a, db, prof) { return prof(); },
    rp_divorce(a, db, prof) { db.me.spouse = null; db.me.money -= 1000; return prof(); },
    rp_admin_city(a, db, prof, fail) {
      const c = mk(db), x = a.p_args || {}, t = Math.floor(Date.now() / 1000), base = { BNK: 120, DEF: 90, MED: 70, OIL: 60, FOOD: 40, TRN: 30 };
      c.over = c.over || {};
      const nm = (id) => ({ bot0: 'سلطان', bot1: 'نورة', bot4: 'خالد' }[id] || 'لاعب');
      switch (a.p_action) {
        case 'stats': return { players: 7, online: 3, today: 5, new_today: 1, banned: 1, money: 152000, richest: { name: 'سلطان', money: 48200 }, jailed: 0, wanted: 1,
          props: Object.keys(c.props).length, gangs: Object.values(c.gangs).map((g) => ({ id: g.id, name: g.name, color: g.color, bank: g.bank, leader: nm(g.leader), members: g.members.length, zones: Object.values(c.turf).filter((z) => z === g.id).length })),
          turf: Object.keys(c.turf).length, gov: Object.assign({}, c.gov, { mayor_name: c.gov.mayor ? (c.gov.mayor === db.me.id ? db.me.name : nm(c.gov.mayor)) : null }), elect: c.elect, heist: c.heist, market: c.market.p, over: c.over,
          seats: [{ seat: 'police_chief', name: 'سلطان' }, { seat: 'hospital_director', name: null }, { seat: 'army_commander', name: null }], married: 1, feed: c.feed.slice(0, 15) };
        case 'player': return { id: x.to, name: nm(x.to), money: 48200, job: 'police', jobs_done: 41, cars: ['sedan'], licenses: ['police'], stocks: { BNK: 5 }, home: null, banned: false, is_admin: false,
          wanted: 0, jail: 0, created: 3 * 86400, seen_ago: 20, gang: null, spouse: null, seat: 'police_chief', mayor: c.gov.mayor === x.to, props: [{ id: 'b:1', l: 2, r: false }] };
        case 'weather': if (x.k) c.over.admin_wx = { k: x.k, until: t + (x.min || 30) * 60 }; else delete c.over.admin_wx; break;
        case 'disaster': if (x.kind) { c.over.admin_dis = { kind: x.kind, seed: (Math.random() * 1e6) | 0, t0: t + 3, t1: t + 363 }; feedAdd(c, DIS[x.kind].em, DIS[x.kind].name + ' في المدينة!'); } else delete c.over.admin_dis; break;
        case 'mayor': c.gov.mayor = x.to || null; c.gov.term_end = x.to ? t + 7 * 86400 : null; c.elect = null; break;
        case 'treasury': c.gov.treasury = x.amount; break;
        case 'heist_reset': c.heist = null; break;
        case 'gang_del': delete c.gangs[x.id]; for (const z in c.turf) if (c.turf[z] === x.id) delete c.turf[z]; break;
        case 'gang_bank': c.gangs[x.id].bank = x.amount; break;
        case 'turf_reset': c.turf = {}; break;
        case 'market_reset': c.market.p = Object.assign({}, base); break;
        case 'market_bump': c.market.p[x.sym] = +(c.market.p[x.sym] * (1 + x.pct / 100)).toFixed(2); break;
        case 'feed_del': c.feed = c.feed.filter((f) => f.id !== x.id); break;
        case 'feed_clear': c.feed = []; break;
        case 'feed_post': feedAdd(c, x.em || '📰', x.txt); break;
        case 'races_reset': c.races = {}; break;
        case 'set_money': case 'set_job': case 'seat_clear': case 'divorce': case 'gang_kick': case 'props_clear': case 'stocks_clear': case 'reset_cd': case 'free_all': break;
        default: fail('bad_item');
      }
      return { ok: true };
    },
    rp_army_event(a, db) { const c = mk(db); feedAdd(c, a.p_kind === 'war' ? '🚨' : '🎖️', a.p_kind === 'war' ? 'هجوم على المدينة!' : 'الجيش صد الهجوم'); return { ok: true }; },
  };
})();
