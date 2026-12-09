// Street scenes: small stories the city plays by itself, with no real players needed.
// A robber runs out of a shop, two men fight, someone faints, a wedding convoy honks…
// A scene starts near a player and is shared with the players around (seed + place + time),
// so everyone nearby sees the same story. Police, medics and mechanics can step in for a reward;
// if nobody does, the city's own police, ambulance or tow truck handle it.
(function () {
  'use strict';
  const LC = window.LC;
  const S = (LC.Scenes = {});
  const P = LC.P, R = LC.R, MW = LC.MW;
  let A = null;
  const me = () => (A && A.me()) || null;
  const scenes = [];
  S.list = scenes;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const roadC = (v) => clamp(Math.round((v - R / 2) / P) * P + R / 2, R / 2, MW - R / 2);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // ---------------- paths along the roads ----------------
  function mkPath(pts) {
    const p = [pts[0]];
    for (const q of pts) if (dist(q, p[p.length - 1]) > 1) p.push({ x: q.x, y: q.y });
    const cum = [0];
    for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + dist(p[i], p[i - 1]));
    return { p, cum, len: cum[cum.length - 1] };
  }
  function roadPath(a, b) {
    const la = LC.nearestLane(a.x, a.y), lb = LC.nearestLane(b.x, b.y);
    const ia = { x: roadC(la.x), y: roadC(la.y) }, ib = { x: roadC(lb.x), y: roadC(lb.y) };
    return mkPath([a, ia, { x: ib.x, y: ia.y }, ib, b]);
  }
  // position after d px along the path; off = sideways (right of travel)
  function at(path, d, off) {
    d = clamp(d, 0, path.len);
    const { p, cum } = path;
    let i = 1;
    while (i < p.length - 1 && cum[i] < d) i++;
    if (p.length < 2) return { x: p[0].x, y: p[0].y, a: 0 };
    const s = cum[i] - cum[i - 1] || 1, f = (d - cum[i - 1]) / s, a = Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x);
    let x = p[i - 1].x + (p[i].x - p[i - 1].x) * f, y = p[i - 1].y + (p[i].y - p[i - 1].y) * f;
    if (off) { x += -Math.sin(a) * off; y += Math.cos(a) * off; }
    return { x, y, a };
  }
  // a random spot on a road near (x,y), between r0 and r1 away
  function spotNear(r, x, y, r0, r1) {
    for (let k = 0; k < 12; k++) {
      const ang = r() * 6.283, d = r0 + r() * (r1 - r0);
      const px = clamp(x + Math.cos(ang) * d, R * 1.5, MW - R * 1.5), py = clamp(y + Math.sin(ang) * d, R * 1.5, MW - R * 1.5);
      const l = LC.nearestLane(px, py);
      if (!LC.hits(l.x, l.y, 10)) return { x: l.x, y: l.y, a: l.a };
    }
    const l = LC.nearestLane(x, y);
    return { x: l.x, y: l.y, a: l.a };
  }
  const walkOff = (pt, a, d) => ({ x: pt.x + Math.cos(a) * d, y: pt.y + Math.sin(a) * d });

  // ---------------- the kinds of scene ----------------
  // jobs: who gets paid for stepping in; help: anyone may help (small reward)
  const SAY = {
    shop: ['حرامي! حرامي! 😱', 'امسكوه!! سرق الصندوق!', 'تكفون أحد يوقفه!'],
    run: ['وخّروا!!', '💨', 'ما أحد بيمسكني!'],
    victim: ['شنطتي!! 😭', 'امسكوه! أخذ شنطتي!', 'الحقوه!'],
    fight: ['💢 تعال لو أنت رجال!', 'أنت اللي بديت! 😠', 'وخّر عني!', '💢💢'],
    crowd: ['خلاص يا جماعة! 😟', 'اذكروا الله!', 'أحد يتصل بالشرطة!', 'فكّوهم!'],
    faint: ['طاح فجأة! 😨', 'أحد يتصل بالإسعاف!', 'وسّعوا له خلوه يتنفس!', 'فيه أحد دكتور هنا؟'],
    crash: ['أنت ما تشوف الإشارة؟! 😡', 'السيارة جديدة!! 😭', 'خلنا نتفاهم بهدوء', 'اتصلوا بالمرور'],
    broke: ['تكفون أحد يساعدني! 🙏', 'السيارة طفت فجأة 😩', 'وين أقرب ورشة؟'],
    wed: ['🎉 مبروك!', 'يا هلا بالعرسان 💍', 'ليلة العمر 🎶', '🎊🎊'],
    demo: ['نبي حدائق أكثر! 🌳', 'خفّضوا الضريبة!', 'نبي ملعب للعيال ⚽', 'الشوارع زحمة!'],
    music: ['🎵🎶', '🎸 لالالا', 'صفّقوا معي! 👏'],
    watch: ['👏👏', 'الله الله!', 'عاد مرة ثانية!', '😍'],
    kid: ['وين أمي؟ 😭', 'ضعت… 😢', 'ماما!!'],
    mom: ['أحد شاف ولدي؟ 😰', 'ولدي ضايع!! لابس أحمر', 'يا رب ألقاه…'],
    cop: ['قف! شرطة! 👮', 'ارفع يدينك!', 'لا تتحرك!'],
    medic: ['تنفّس بهدوء 🩺', 'وسّعوا الطريق!', 'نبض كويس'],
  };
  const pick = (r, a) => a[(r() * a.length) | 0];
  const KINDS = {
    rob: { em: '🏪', name: 'سطو على محل', dur: 75, jobs: ['police'], help: true, w: 3 },
    snatch: { em: '👜', name: 'نشل شنطة', dur: 45, jobs: ['police'], help: true, w: 2 },
    fight: { em: '👊', name: 'هوشة في الشارع', dur: 70, jobs: ['police'], help: true, w: 3 },
    faint: { em: '🤕', name: 'شخص مغمى عليه', dur: 80, jobs: ['medic'], help: true, w: 3 },
    crash: { em: '💥', name: 'حادث مروري', dur: 90, jobs: ['police', 'medic', 'mechanic'], help: false, w: 3 },
    chase: { em: '🚓', name: 'مطاردة شرطة', dur: 50, jobs: ['police'], help: false, w: 2 },
    broke: { em: '🚗', name: 'سيارة خربانة', dur: 80, jobs: ['mechanic'], help: true, w: 2 },
    kid: { em: '🧒', name: 'طفل ضايع', dur: 70, jobs: ['police'], help: true, w: 2 },
    wed: { em: '💍', name: 'زفة عرس', dur: 60, jobs: [], help: false, w: 2 },
    demo: { em: '🪧', name: 'مظاهرة سلمية', dur: 80, jobs: [], help: false, w: 1 },
    music: { em: '🎸', name: 'فنان شارع', dur: 75, jobs: [], help: false, w: 1 },
  };
  S.KINDS = KINDS;

  // build the fixed plan of a scene from its seed; every client gets the same plan
  function plan(sc) {
    const r = LC.rng(sc.seed), c = { x: sc.x, y: sc.y }, k = sc.kind;
    const ped = (x, y, a, extra) => Object.assign({ t: 'p', x, y, a, skin: (r() * 10) | 0 }, extra || {});
    sc.r = r;
    if (k === 'rob' || k === 'snatch') {
      let from = c;
      if (k === 'rob' && LC.City && LC.City.BIZ) {
        let best = null;
        for (const b of LC.City.BIZ) { const d = dist(b, c); if (d < 700 && (!best || d < best.d)) best = { b, d }; }
        if (best) { from = { x: best.b.x, y: best.b.y }; sc.shop = best.b.name; }
      }
      sc.from = from;
      const to = spotNear(r, from.x, from.y, 650, 900);
      sc.run = roadPath(from, to);
      sc.runSp = k === 'rob' ? 88 : 95;
      if (k === 'rob') { const src = spotNear(r, from.x, from.y, 600, 800), pre = roadPath(src, from); sc.copPath = mkPath(pre.p.concat(sc.run.p)); sc.copL0 = pre.len; }
      sc.copStart = 7;
      sc.victim = ped(from.x + 18, from.y + 4, Math.PI / 2, { woman: k === 'snatch' });
      sc.robber = { skin: (r() * 10) | 0 };
    } else if (k === 'fight' || k === 'faint' || k === 'kid' || k === 'music') {
      const a = r() * 6.28;
      sc.crowd = [];
      const n = k === 'fight' ? 5 : k === 'music' ? 6 : k === 'faint' ? 3 : 0;
      for (let i = 0; i < n; i++) { const ang = a + (i / n) * 6.28 + 0.3, rad = k === 'music' ? 62 : 46; sc.crowd.push(ped(c.x + Math.cos(ang) * rad, c.y + Math.sin(ang) * rad, ang + Math.PI)); }
      if (k === 'fight') { sc.f1 = ped(c.x - 13, c.y, 0); sc.f2 = ped(c.x + 13, c.y, Math.PI); }
      if (k === 'faint') sc.sick = ped(c.x, c.y, r() * 6, {});
      if (k === 'music') sc.star = ped(c.x, c.y, Math.PI / 2, {});
      if (k === 'kid') { sc.kidP = ped(c.x, c.y, Math.PI / 2); const m = spotNear(r, c.x, c.y, 380, 520); sc.momPath = roadPath(m, c); sc.mom = { skin: (r() * 10) | 0 }; }
      if (k === 'fight' || k === 'kid') { const s0 = spotNear(r, c.x, c.y, 420, 560); sc.copPath = roadPath(s0, walkOff(c, 0, 26)); sc.copStart = k === 'fight' ? 30 : 99; }
      if (k === 'faint') { const s0 = spotNear(r, c.x, c.y, 800, 1000); sc.ambPath = roadPath(s0, LC.nearestLane(c.x, c.y)); }
    } else if (k === 'crash' || k === 'broke') {
      const l = LC.nearestLane(c.x, c.y);
      sc.c1 = { x: l.x, y: l.y, a: l.a + 0.35, color: pick(r, LC.AI_COLORS) };
      if (k === 'crash') sc.c2 = { x: l.x + Math.cos(l.a) * 46, y: l.y + Math.sin(l.a) * 46, a: l.a + 2.2, color: pick(r, LC.AI_COLORS) };
      sc.d1 = ped(l.x - Math.sin(l.a) * 40, l.y + Math.cos(l.a) * 40, l.a);
      if (k === 'crash') sc.d2 = ped(sc.d1.x + Math.cos(l.a) * 30, sc.d1.y + Math.sin(l.a) * 30, l.a + Math.PI);
      const s0 = spotNear(r, c.x, c.y, 800, 1000);
      sc.towPath = roadPath(s0, { x: l.x - Math.cos(l.a) * 70, y: l.y - Math.sin(l.a) * 70 });
    } else if (k === 'chase') {
      const to = spotNear(r, c.x, c.y, 1300, 1700);
      sc.run = roadPath(c, to);
      sc.color = pick(r, ['#111827', '#7f1d1d', '#f8fafc', '#1e3a8a']);
    } else if (k === 'wed' || k === 'demo') {
      const to = spotNear(r, c.x, c.y, 900, 1200);
      sc.run = roadPath(c, to);
      sc.n = k === 'wed' ? 5 : 8;
      sc.skins = []; for (let i = 0; i < 9; i++) sc.skins.push((r() * 10) | 0);
      sc.colors = ['#f8fafc', '#f8fafc', '#fde68a', '#f8fafc', '#fbcfe8'];
    }
    sc.lines = {};
  }

  // ---------------- what is on screen at time e (seconds since the scene started) ----------------
  // returns a list of things to draw; also fills sc.focus = the spot an action is done at
  function frame(sc, e) {
    const out = [], k = sc.kind, res = sc.res, tp = performance.now();
    const say = (who, key, every) => { // a speech bubble that changes every few seconds
      const slot = Math.floor((e + (who.length * 1.7)) / (every || 3.2));
      if (slot < 0) return null;
      const arr = SAY[key];
      return arr[(slot * 7 + who.length) % arr.length];
    };
    const P_ = (x, y, a, skin, o) => out.push(Object.assign({ t: 'p', x, y, a, skin }, o || {}));
    const C_ = (x, y, a, type, o) => out.push(Object.assign({ t: 'c', x, y, a, type }, o || {}));
    sc.focus = null;
    if (k === 'rob' || k === 'snatch') {
      const st = 2, rd = Math.max(0, (e - st) * sc.runSp);
      // the city's police car comes from behind and follows the robber's route (only for a shop robbery)
      const copD = k === 'rob' ? Math.max(0, (e - sc.copStart) * 140) : -1;
      let robD = Math.min(rd, sc.run.len);
      if (res) robD = Math.min(robD, res.d != null ? res.d : robD);
      if (!res && k === 'rob' && copD - sc.copL0 >= robD - 40 && robD > 0) { sc.res = { by: '👮 الشرطة', npc: true, d: robD, e }; }
      const rp = at(sc.run, (sc.res && sc.res.d != null) ? sc.res.d : robD, 34);
      const caught = !!sc.res;
      const escaped = !caught && k === 'snatch' && rd > sc.run.len + 30;
      sc.state = caught ? 'caught' : escaped ? 'gone' : 'run';
      if (!escaped) P_(rp.x, rp.y, rp.a, sc.robber.skin, { walk: caught ? 0 : rd * 0.09, em: caught ? '🙌' : '💰', say: caught ? (e - (sc.res.e || e) < 5 ? 'خلاص خلاص! 🙌' : null) : say('run', 'run', 2.5), label: caught ? 'الحرامي' : '🦹 حرامي' });
      if (!caught && !escaped) sc.focus = { x: rp.x, y: rp.y, r: 70 };
      // shopkeeper / victim
      if (k === 'rob') P_(sc.victim.x, sc.victim.y, sc.victim.a, sc.victim.skin, { say: caught ? 'الله يجزاكم خير 🙏' : e < 30 ? say('shop', 'shop') : null, label: 'صاحب المحل' });
      else {
        const vd = Math.min(Math.max(0, (e - 3) * 62), sc.run.len - 40), vp = at(sc.run, vd, 30);
        P_(vp.x, vp.y, vp.a, sc.victim.skin, { walk: vd * 0.09, say: caught ? 'شكراً شكراً! 😭🙏' : say('victim', 'victim', 2.6), label: '👩 صاحبة الشنطة' });
      }
      if (k === 'rob' && copD > 0) {
        const cp = at(sc.copPath, Math.min(copD, sc.copL0 + (sc.res ? sc.res.d : robD) - 50), 22);
        C_(cp.x, cp.y, cp.a, 'police', { siren: true });
        if (caught) P_(rp.x + 22, rp.y - 6, Math.atan2(rp.y - cp.y, rp.x - cp.x), 3, { job: 'police', say: say('cop', 'cop', 3), label: 'شرطي' });
      }
    } else if (k === 'fight') {
      const copD = Math.max(0, (e - sc.copStart) * 55), arrived = copD >= sc.copPath.len;
      if (!sc.res && arrived) sc.res = { by: '👮 الشرطة', npc: true, e };
      const calm = !!sc.res, wob = calm ? 0 : Math.sin(e * 9) * 5;
      sc.state = calm ? 'calm' : 'fight';
      P_(sc.f1.x - (calm ? 14 : 0) + wob, sc.f1.y, 0, sc.f1.skin, { em: calm ? '😤' : '💢', say: calm ? null : say('f1', 'fight', 2.4), label: '😠' });
      P_(sc.f2.x + (calm ? 14 : 0) - wob, sc.f2.y, Math.PI, sc.f2.skin, { em: calm ? '😒' : '👊', say: calm ? null : say('f2xx', 'fight', 2.9), label: '😡' });
      for (let i = 0; i < sc.crowd.length; i++) { const p = sc.crowd[i]; P_(p.x, p.y, p.a, p.skin, { say: !calm && i < 2 ? say('crowd' + i, 'crowd', 4) : null }); }
      if (copD > 0) { const cp = at(sc.copPath, copD, 0); P_(cp.x, cp.y, cp.a, 3, { job: 'police', walk: copD * 0.09, say: arrived ? 'تفرّقوا! كل واحد لحاله 👮' : null, label: 'شرطي' }); }
      if (!calm) sc.focus = { x: sc.x, y: sc.y, r: 80 };
    } else if (k === 'faint') {
      const ad = Math.max(0, (e - 38) * 150), arrived = ad >= sc.ambPath.len;
      if (!sc.res && arrived && e > 52) sc.res = { by: '🚑 الإسعاف', npc: true, e };
      const ok = !!sc.res && e - sc.res.e > 4;
      sc.state = sc.res ? 'helped' : 'down';
      if (!ok) P_(sc.sick.x, sc.sick.y, sc.sick.a, sc.sick.skin, { lie: true, em: sc.res ? '🩹' : '💫', label: '🤕' });
      else P_(sc.sick.x, sc.sick.y, Math.PI / 2, sc.sick.skin, { say: 'الحمد لله صرت أحسن 🙏', label: '🙂' });
      for (let i = 0; i < sc.crowd.length; i++) { const p = sc.crowd[i]; P_(p.x, p.y, p.a, p.skin, { say: !sc.res && i < 2 ? say('cr' + i, 'faint', 3.6) : null }); }
      if (e > 38) {
        const ap = at(sc.ambPath, ad, 22);
        C_(ap.x, ap.y, ap.a, 'ambulance', { siren: !arrived || !sc.res });
        if (arrived) P_(sc.sick.x + 20, sc.sick.y - 10, Math.PI, 0, { job: 'medic', say: say('md', 'medic', 3), label: 'مسعف' });
      }
      if (!sc.res) sc.focus = { x: sc.x, y: sc.y, r: 70 };
    } else if (k === 'crash' || k === 'broke') {
      const td = Math.max(0, (e - (k === 'crash' ? 50 : 45)) * 140), arrived = td >= sc.towPath.len;
      if (!sc.res && arrived && e > (k === 'crash' ? 66 : 60)) sc.res = { by: '🔧 الورشة', npc: true, e };
      const gone = sc.res && e - sc.res.e > 6;
      sc.state = sc.res ? 'clear' : 'wreck';
      if (!gone) {
        C_(sc.c1.x, sc.c1.y, sc.c1.a, 'car_city', { color: sc.c1.color, dmg: k === 'crash' ? 0.8 : 0.3, smoke: !sc.res });
        if (sc.c2) C_(sc.c2.x, sc.c2.y, sc.c2.a, 'car_city', { color: sc.c2.color, dmg: 0.7, smoke: !sc.res });
      }
      P_(sc.d1.x, sc.d1.y, sc.d1.a, sc.d1.skin, { say: sc.res ? null : say('d1', k === 'crash' ? 'crash' : 'broke', 3.1), em: k === 'broke' && !sc.res ? '🙋' : null });
      if (sc.d2) P_(sc.d2.x, sc.d2.y, sc.d2.a, sc.d2.skin, { say: sc.res ? null : say('d2xx', 'crash', 3.7) });
      if (td > 0) { const tp2 = at(sc.towPath, td, 22); C_(tp2.x, tp2.y, tp2.a, 'tow', { siren: !arrived }); }
      if (!sc.res) sc.focus = { x: sc.c1.x, y: sc.c1.y, r: 90 };
    } else if (k === 'chase') {
      const d = Math.max(0, e * 175), end = sc.run.len;
      let fd = Math.min(d, end);
      if (sc.res && sc.res.d != null) fd = sc.res.d;
      if (!sc.res && d >= end + 140) sc.res = { by: '👮 الشرطة', npc: true, d: end, e };
      const fp = at(sc.run, fd, 22), cp = at(sc.run, Math.min(Math.max(0, d - 130), fd - 60), 22);
      sc.state = sc.res ? 'stopped' : 'run';
      C_(fp.x, fp.y, fp.a, 'car_sport', { color: sc.color, label: sc.res ? '🙌' : '🏎️ هارب' });
      C_(cp.x, cp.y, cp.a, 'police', { siren: true });
      if (sc.res) P_(fp.x - Math.sin(fp.a) * 34, fp.y + Math.cos(fp.a) * 34, fp.a, 5, { em: '🙌', label: 'السائق' });
      if (!sc.res) sc.focus = { x: fp.x, y: fp.y, r: 80, car: true };
    } else if (k === 'wed') {
      const d = Math.max(0, e * 70);
      for (let i = 0; i < sc.n; i++) {
        const p = at(sc.run, d - i * 70, 22);
        if (d - i * 70 < 0) continue;
        C_(p.x, p.y, p.a, i === 0 ? 'car_super' : 'car_city', { color: sc.colors[i], ribbon: true, say: i % 2 === 0 ? say('w' + i, 'wed', 3) : null });
      }
      sc.state = 'go';
    } else if (k === 'demo') {
      const d = Math.max(0, e * 26);
      for (let i = 0; i < sc.n; i++) {
        const p = at(sc.run, d - (i >> 1) * 28, (i & 1) ? 26 : 52);
        P_(p.x, p.y, p.a, sc.skins[i], { walk: d * 0.09, sign: SAY.demo[i % SAY.demo.length].replace(/[^؀-ۿ ]/g, '').trim(), say: i === 0 ? say('dm', 'demo', 3.4) : null });
      }
      const cp = at(sc.run, d + 50, 52); P_(cp.x, cp.y, cp.a, 3, { job: 'police', walk: d * 0.09, label: 'شرطي' });
      sc.state = 'go';
    } else if (k === 'music') {
      P_(sc.star.x, sc.star.y, sc.star.a + Math.sin(e * 3) * 0.3, sc.star.skin, { em: '🎸', say: say('st', 'music', 3), label: '🎤 فنان' });
      for (let i = 0; i < sc.crowd.length; i++) { const p = sc.crowd[i]; P_(p.x, p.y, p.a, p.skin, { say: i % 3 === 0 ? say('wa' + i, 'watch', 3.8) : null }); }
      sc.notes = true; sc.state = 'play';
      sc.focus = { x: sc.x, y: sc.y, r: 90, fun: true };
    } else if (k === 'kid') {
      const md = Math.max(0, (e - 8) * 30), found = md >= sc.momPath.len;
      if (!sc.res && found) sc.res = { by: '👩 أمه', npc: true, e };
      sc.state = sc.res ? 'found' : 'lost';
      P_(sc.kidP.x, sc.kidP.y, sc.kidP.a, sc.kidP.skin, { kid: true, say: sc.res ? 'ماما! 🥹' : say('kd', 'kid', 2.8), label: '🧒' });
      const mp = sc.res && !sc.res.npc ? { x: sc.kidP.x + 18, y: sc.kidP.y, a: Math.PI } : at(sc.momPath, md, 38);
      if (e > 8 || sc.res) P_(mp.x, mp.y, mp.a, sc.mom.skin, { walk: sc.res ? 0 : md * 0.09, say: sc.res ? 'الحمد لله! 😭 شكراً' : say('mm', 'mom', 3.3), label: '👩 الأم' });
      if (!sc.res) sc.focus = { x: sc.kidP.x, y: sc.kidP.y, r: 60 };
    }
    void tp;
    return out;
  }

  // ---------------- life cycle ----------------
  let nextSpawn = 25, lastNote = 0;
  const idOf = (s) => s.kind + ':' + s.seed;
  function add(s, mine) {
    if (scenes.some((x) => x.id === idOf(s))) return null;
    const sc = { id: idOf(s), kind: s.kind, seed: s.seed, x: s.x, y: s.y, t0: s.t0, mine, res: null };
    try { plan(sc); } catch (e) { return null; }
    scenes.push(sc);
    notify(sc);
    return sc;
  }
  function notify(sc) {
    const m = me(), K = KINDS[sc.kind];
    if (!m || !A) return;
    const f = A.focus(), d = dist(f, sc);
    if (d > 1600) return;
    const mineJob = K.jobs.indexOf(m.job) >= 0;
    if (mineJob) {
      A.toast('📻 بلاغ: ' + K.em + ' ' + K.name + ' قريب منك! روح وساعد — مكافأة', 'bad', 5500); A.sfx.chat();
      A.setWaypoint(sc.x, sc.y, K.em + ' ' + K.name);
    } else if (Date.now() - lastNote > 30000 && d < 1100) { lastNote = Date.now(); A.addChat(null, K.em + ' ' + K.name + ' قريب منك', true); }
  }
  function chooseKind(r) {
    const m = me(), job = m ? m.job : 'none';
    const keys = Object.keys(KINDS);
    if (r() < 0.55) { const mine = keys.filter((k) => KINDS[k].jobs.indexOf(job) >= 0); if (mine.length) return mine[(r() * mine.length) | 0]; }
    let tot = 0; for (const k of keys) tot += KINDS[k].w;
    let x = r() * tot;
    for (const k of keys) { x -= KINDS[k].w; if (x <= 0) return k; }
    return 'rob';
  }
  S.spawn = function (kind, near) {
    const f = near || A.focus(), seed = (Math.random() * 1e9) | 0, r = LC.rng(seed);
    const p = spotNear(r, f.x, f.y, near ? 0 : 420, near ? 60 : 760);
    const s = { kind: kind || chooseKind(r), seed, x: Math.round(p.x), y: Math.round(p.y), t0: Date.now() };
    const sc = add(s, true);
    if (sc) A.net.send('e', { k: 'scn', s });
    return sc;
  };
  S.update = function (dt) {
    if (!A || !A.playing()) return;
    const now = Date.now(), f = A.focus();
    for (let i = scenes.length - 1; i >= 0; i--) {
      const sc = scenes[i], e = (now - sc.t0) / 1000;
      if (e > KINDS[sc.kind].dur || dist(f, sc) > 3500) { scenes.splice(i, 1); continue; }
      sc.items = frame(sc, e);
      if (sc.kind === 'wed' && dist(f, sc.items[0] || sc) < 600 && Math.floor(e / 2.6) !== sc.lastHonk) { sc.lastHonk = Math.floor(e / 2.6); if (sc.lastHonk % 2 === 0) A.sfx.horn(0.05); }
    }
    nextSpawn -= dt;
    if (nextSpawn <= 0) {
      nextSpawn = 35 + Math.random() * 35;
      const indoor = LC.roomAt && LC.roomAt(f.x, f.y), base = LC.inBase && LC.inBase(f.x, f.y);
      const near = scenes.filter((s) => dist(s, f) < 1400).length;
      if (!indoor && !base && near < 2 && f.x > 0 && f.y > 0 && f.x < MW && f.y < MW) S.spawn();
    }
  };

  // ---------------- the player steps in ----------------
  const ACT = {
    rob: { police: '👮 اقبض على الحرامي', help: '🛑 أوقف الحرامي' },
    snatch: { police: '👮 اقبض على النشال', help: '🛑 امسك النشال' },
    fight: { police: '👮 فك الهوشة', help: '🤝 فك الهوشة' },
    faint: { medic: '🚑 أسعف المريض', help: '🩺 ساعده' },
    crash: { police: '🚧 نظّم السير', medic: '🚑 افحص المصابين', mechanic: '🔧 اسحب السيارات' },
    chase: { police: '👮 أوقف السيارة الهاربة' },
    broke: { mechanic: '🔧 صلّح السيارة', help: '🚗 ادفع السيارة معه' },
    kid: { police: '👮 رجّع الطفل لأمه', help: '🤝 ساعده يلقى أمه' },
  };
  S.action = function (f, inCar) {
    const m = me();
    if (!m) return null;
    for (const sc of scenes) {
      const fo = sc.focus;
      if (!fo || sc.res) continue;
      if (dist(f, fo) > fo.r + (inCar ? 30 : 0)) continue;
      if (fo.fun) return { label: '👏 صفّق للفنان', fn: () => { A.toast('👏👏 الفنان: شكراً يا ' + m.name + '! 🎶', 'good'); A.sfx.cash(); } };
      const acts = ACT[sc.kind] || {};
      const job = KINDS[sc.kind].jobs.indexOf(m.job) >= 0 && acts[m.job] ? m.job : null;
      const label = job ? acts[job] : acts.help;
      if (!label) continue;
      if (inCar && !fo.car && sc.kind !== 'crash') continue;
      return { label, fn: () => resolve(sc, job) };
    }
    return null;
  };
  async function resolve(sc, job) {
    if (sc.res || sc.busy) return;
    const m = me(), e = (Date.now() - sc.t0) / 1000;
    sc.busy = true;
    // do it on screen first, the money comes after
    const d = sc.run ? currentD(sc, e) : null;
    sc.res = { by: m.name, e, d };
    A.net.send('e', { k: 'scnr', id: sc.id, by: m.name, e, d });
    A.sfx.cash();
    try {
      const r = await A.net.rpc('rp_scene_reward', { p_id: sc.id, p_job: job || 'help' });
      if (r && r.me) A.setMe(r.me);
      A.toast((job ? '🏅 ' : '🤝 ') + doneText(sc.kind, job) + (r && r.pay ? '  +' + A.money(r.pay) : ''), 'money', 4500);
      A.addChat(null, KINDS[sc.kind].em + ' ' + m.name + ' ' + doneText(sc.kind, job), true);
    } catch (err) { A.toast('👍 ' + doneText(sc.kind, job), 'good'); if (err && /too_fast/.test(String(err.message || err))) A.toast('⏱️ المكافأة الجاية بعد شوي', 'bad'); }
    sc.busy = false;
  }
  function currentD(sc, e) {
    if (sc.kind === 'chase') return Math.min(e * 175, sc.run.len);
    return Math.min(Math.max(0, (e - 2) * sc.runSp), sc.run.len);
  }
  function doneText(kind, job) {
    return ({ rob: 'قبض على حرامي المحل', snatch: 'رجّع الشنطة لصاحبتها', fight: 'فك هوشة بالشارع', faint: 'أسعف شخص مغمى عليه', crash: 'ساعد في حادث مروري',
      chase: 'أوقف سيارة هاربة', broke: 'ساعد سيارة خربانة', kid: 'رجّع طفل ضايع لأمه' })[kind] || 'ساعد';
  }
  S.onEvent = function (e) {
    if (e.k === 'scn' && e.s) {
      const f = A.focus();
      if (dist(f, e.s) < 2600 && Date.now() - e.s.t0 < 30000) add(e.s, false);
      return true;
    }
    if (e.k === 'scnr') {
      const sc = scenes.find((s) => s.id === e.id);
      if (sc && !sc.res) sc.res = { by: e.by, e: e.e, d: e.d };
      return true;
    }
    return false;
  };
  // the army squad (or anyone) can settle the nearest open scene that needs police
  S.nearestOpen = function (x, y, jobs) {
    let best = null;
    for (const sc of scenes) if (!sc.res && sc.focus && KINDS[sc.kind].jobs.some((j) => !jobs || jobs.indexOf(j) >= 0)) { const d = Math.hypot(sc.focus.x - x, sc.focus.y - y); if (!best || d < best.d) best = { sc, d }; }
    return best && best.sc;
  };
  S.settle = function (sc, by) {
    if (!sc || sc.res) return;
    const e = (Date.now() - sc.t0) / 1000;
    sc.res = { by, e, d: sc.run ? currentD(sc, e) : null };
    A.net.send('e', { k: 'scnr', id: sc.id, by, e: sc.res.e, d: sc.res.d });
  };

  // ---------------- drawing ----------------
  function lying(c, x, y, a, skin) {
    const s = LC.SKINS[(skin | 0) % LC.SKINS.length];
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(3, 3, 20, 9, 0, 0, 7); c.fill();
    c.fillStyle = s.shirt; c.beginPath(); c.ellipse(-2, 0, 14, 8, 0, 0, 7); c.fill();
    c.fillStyle = '#334155'; c.fillRect(-20, -5, 8, 4); c.fillRect(-20, 1, 8, 4);
    c.fillStyle = s.skin || '#d6a77a'; c.beginPath(); c.arc(14, 0, 6.5, 0, 7); c.fill();
    c.restore();
  }
  S.draw = function (c, t, vis, label, bubble) {
    const tp = performance.now();
    for (const sc of scenes) {
      if (!sc.items) continue;
      for (const o of sc.items) {
        if (!vis(o.x, o.y, 80)) continue;
        if (o.t === 'c') {
          LC.drawCar(c, o.x, o.y, o.a, o.type, { color: o.color, siren: o.siren, t, dmg: o.dmg || 0 });
          if (o.ribbon) { c.save(); c.translate(o.x, o.y); c.rotate(o.a); c.fillStyle = '#f472b6'; c.fillRect(-4, -12, 8, 24); c.fillStyle = '#fde047'; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); c.restore(); }
          if (o.smoke && !(LC.R3 && LC.R3.active)) for (let k = 0; k < 4; k++) { const ph = (t * 0.6 + k / 4) % 1; c.fillStyle = 'rgba(80,80,80,' + (0.45 * (1 - ph)).toFixed(2) + ')'; c.beginPath(); c.arc(o.x + Math.cos(o.a) * 16 + ph * 14, o.y + Math.sin(o.a) * 16 - ph * 40, 8 + ph * 14, 0, 7); c.fill(); }
          if (o.label && label) label(o.label, o.x, o.y - 32, '#fde68a', 11);
          if (o.say && bubble) bubble(o.say, o.x, o.y - 40);
        } else {
          if (o.lie) lying(c, o.x, o.y, o.a, o.skin);
          else if (o.kid) { c.save(); c.translate(o.x, o.y); c.scale(0.72, 0.72); LC.drawPerson(c, 0, 0, o.a, o.skin, 0, null); c.restore(); }
          else LC.drawPerson(c, o.x, o.y, o.a, o.skin, o.walk || 0, o.job || null);
          if (o.sign) {
            c.fillStyle = '#78350f'; c.fillRect(o.x - 1, o.y - 30, 2, 16);
            c.fillStyle = '#fefce8'; c.fillRect(o.x - 30, o.y - 46, 60, 17); c.strokeStyle = '#a16207'; c.lineWidth = 1; c.strokeRect(o.x - 30, o.y - 46, 60, 17);
            c.fillStyle = '#7f1d1d'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.sign.slice(0, 16), o.x, o.y - 37.5);
          }
          if (o.em) { c.font = '15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.em, o.x + 12, o.y - 16); }
          if (o.label && label) label(o.label, o.x, o.y - (o.sign ? 54 : 22), o.job === 'police' ? '#93c5fd' : '#fde68a', 10);
          if (o.say && bubble) bubble(o.say, o.x, o.y - (o.sign ? 62 : 34));
        }
      }
      if (sc.notes && vis(sc.x, sc.y, 120)) {
        c.font = '16px sans-serif'; c.textAlign = 'center';
        for (let k = 0; k < 3; k++) { const ph = (t * 0.5 + k / 3) % 1; c.globalAlpha = 1 - ph; c.fillText(k % 2 ? '🎵' : '🎶', sc.x - 20 + k * 20, sc.y - 30 - ph * 50); }
        c.globalAlpha = 1;
      }
      if (sc.res && !sc.res.npc && label && tp && vis(sc.x, sc.y, 200) && (Date.now() - sc.t0) / 1000 - sc.res.e < 8) {
        const fo = (sc.items[0]) || sc;
        label('✅ ' + sc.res.by, fo.x, fo.y - 62, '#86efac', 12);
      }
    }
  };
  S.drawMinimap = function (mctx, pt) {
    mctx.font = '11px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
    for (const sc of scenes) if (!sc.res && KINDS[sc.kind].jobs.length) { const fo = sc.focus || sc; const [x, y] = pt(fo.x, fo.y); mctx.fillText(KINDS[sc.kind].em, x, y); }
  };
  S.init = function (api) { A = api; };
  // offline test server (?mock=1)
  if (LC.mockFns) LC.mockFns.rp_scene_reward = function (a, db, prof, fail) {
    const t = Date.now() / 1000;
    if (db.lastScene && t - db.lastScene < 20) fail('too_fast');
    db.lastScene = t;
    const pay = a.p_job === 'help' ? 40 : 160;
    db.me.money += pay; db.me.jobs_done += a.p_job === 'help' ? 0 : 1;
    return { pay, me: prof() };
  };
})();
