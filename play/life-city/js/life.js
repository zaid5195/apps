// City life: people controlled by the game who live in the city. Each has a home, a job
// and a day plan (work, lunch, errands, home). Their position is computed from the shared
// game clock, so every player sees the same person in the same place without any server.
(function () {
  'use strict';
  const LC = window.LC;
  const DAY = 720; // real seconds per game day; the cycle starts at 12:00 (noon)
  const H = (h) => (((h - 12 + 24) % 24) / 24) * DAY;
  const P = LC.P, R = LC.R, MW = LC.MW;
  const roadC = (v) => Math.min(MW - R / 2, Math.max(R / 2, Math.round((v - R / 2) / P) * P + R / 2));

  const MEN = ['فيصل', 'ناصر', 'تركي', 'بدر', 'ماجد', 'عبدالله', 'يوسف', 'حمد', 'راشد', 'سلمان', 'وليد', 'منصور', 'عادل', 'زياد', 'مشعل', 'نواف'];
  const WOMEN = ['نوف', 'سارة', 'هيا', 'لمى', 'منيرة', 'دانة', 'العنود', 'جواهر', 'ريم', 'أمل'];
  const FAM = ['العتيبي', 'الشمري', 'القحطاني', 'الحربي', 'الزهراني', 'الدوسري', 'المطيري', 'الغامدي', 'السبيعي', 'العنزي', 'الرشيدي', 'البلوي'];
  // [workplace, title, uniform, woman?]
  const ROLES = [
    ['hospital', 'طبيب', 'medic'], ['hospital', 'ممرضة', 'medic', 1], ['hospital', 'طبيب أطفال', 'medic'],
    ['bank', 'موظف بنك'], ['bank', 'محاسبة', null, 1],
    ['police', 'ضابط شرطة', 'police'], ['police', 'شرطي مرور', 'police'], ['police', 'محققة', 'police', 1], ['police', 'موظف استقبال المركز', 'police'],
    ['hospital', 'صيدلي', 'medic'], ['hospital', 'موظفة استقبال', 'medic', 1],
    ['court', 'قاضي', 'judge'], ['court', 'محامية', 'lawyer', 1], ['court', 'محامي', 'lawyer'], ['court', 'كاتب المحكمة'],
    ['market', 'بائع خضار'], ['market', 'كاشيرة', null, 1],
    ['hall', 'موظف بلدية'], ['hall', 'سكرتيرة', null, 1],
    ['firestation', 'رجل إطفاء', 'fire'], ['garage', 'ميكانيكي', 'mechanic'], ['busstation', 'مشرف باصات', 'bus'],
    ['cleaning', 'عامل نظافة', 'garbage'], ['fishmarket', 'بائع سمك', 'fisher'], ['dealer', 'بائع سيارات'], ['estate', 'وسيطة عقار', null, 1],
    ['depot', 'مندوب توصيل', 'delivery'], ['taxi', 'موظفة حجوزات', null, 1],
  ];
  const CAR_COLORS = ['#ef4444', '#3b82f6', '#f8fafc', '#111827', '#eab308', '#22c55e', '#a855f7', '#94a3b8', '#f97316'];

  // ---------------- court cases (also used by the judge and lawyer jobs) ----------------
  const CASES = [
    { charge: 'سرقة محل جوالات', facts: ['صاحب المحل بلّغ عن سرقة 3 جوالات الساعة 9 بالليل.', 'المتهم كان قريب من المحل نفس الليلة.'],
      guilty: ['لقت الشرطة الجوالات المسروقة في سيارة المتهم.', 'كاميرا المحل صورت المتهم وهو يطلع والجوالات بيده.'],
      alibi: ['3 شهود يقولون المتهم كان معهم في عرس بالطرف الثاني من المدينة وقت السرقة.', 'المتهم كان منوّم في المستشفى وقت السرقة، وعنده تقرير طبي.'],
      flaw: ['الكاميرا صورت شخص طويل، والمتهم قصير بشكل واضح.', 'البصمات اللي على الباب ما تطابق بصمات المتهم.'] },
    { charge: 'شجار في السوق', facts: ['صار عراك قدام السوق وانكسرت طاولة الخضار.', 'أحد الشهود قال إن المتهم كان معصب ذاك اليوم.'],
      guilty: ['فيديو من جوال أحد الناس يبين المتهم وهو يبدأ الضرب.', 'المتهم اعترف لصاحب المحل واعتذر.'],
      alibi: ['المتهم كان يشتغل في الورشة وقت العراك، وصاحب الورشة يشهد.', 'تذكرة الباص تثبت إن المتهم كان بالطريق وقتها.'],
      flaw: ['الشاهد الوحيد اعترف إنه ما شاف الوجه زين بسبب الظلام.', 'الشخص اللي في الفيديو لابس لون غير لون المتهم.'] },
    { charge: 'قيادة متهورة وصدم سيارة', facts: ['سيارة صدمت سيارة واقفة وهربت.', 'لون السيارة الهاربة يشبه سيارة المتهم.'],
      guilty: ['فيه آثار صدمة وطلاء أحمر على سيارة المتهم.', 'كاميرا الإشارة صورت لوحة سيارة المتهم.'],
      alibi: ['سيارة المتهم كانت في الورشة للتصليح من يومين، وعندنا فاتورة.', 'المتهم كان مسافر برا المدينة ذاك اليوم.'],
      flaw: ['اللوحة اللي في الصورة تختلف عن لوحة المتهم برقم.', 'سيارة المتهم ما فيها ولا خدش.'] },
    { charge: 'احتيال في بيع سيارة', facts: ['المشتري يقول إنه دفع 5000$ وما استلم السيارة.', 'المتهم يبيع سيارات مستعملة.'],
      guilty: ['تحويل بنكي باسم المتهم بنفس المبلغ ونفس اليوم.', 'رسائل في جوال المتهم يعترف فيها إنه ما راح يسلم السيارة.'],
      alibi: ['المتهم كان مسجون ذاك الأسبوع بقضية ثانية، فما يقدر يقابل المشتري.', 'المتهم كان في المستشفى طول الأسبوع.'],
      flaw: ['التحويل راح لحساب باسم شخص ثاني، مو المتهم.', 'المشتري غيّر كلامه 3 مرات عن مكان اللقاء.'] },
    { charge: 'تكسير زجاج محل', facts: ['زجاج محل الحلويات انكسر بالليل.', 'المتهم كان عنده خلاف مع صاحب المحل.'],
      guilty: ['لقوا حجر عليه بصمات المتهم جنب المحل.', 'المتهم نشر في الدردشة إنه "بيعلّم صاحب المحل درس".'],
      alibi: ['المتهم كان في صلاة الفجر بالمسجد وقت الحادث، والإمام يشهد.', 'المتهم كان في الحفلة طول الليل، وفيه صور.'],
      flaw: ['خبير قال إن الزجاج انكسر من جوا المحل مو من برا.', 'الحارس قال الحادث صار الساعة 3، والمتهم كان عند الشرطة الساعة 3 بمخالفة.'] },
    { charge: 'سرقة صندوق سمك', facts: ['اختفى صندوق سمك من سوق السمك الصبح.', 'المتهم يشتغل صياد قريب من السوق.'],
      guilty: ['الصندوق المسروق لقوه في ثلاجة المتهم.', 'بائع شاف المتهم يشيل الصندوق للسيارة.'],
      alibi: ['المتهم كان في البحر بالقارب وقت السرقة، وصيادين معه يشهدون.', 'المتهم كان في المحكمة بقضية ثانية ذاك الصبح.'],
      flaw: ['الصندوق اللي في ثلاجة المتهم عليه ختم سوق ثاني.', 'كاميرا السوق كانت خربانة، والشاهد ما يعرف المتهم.'] },
  ];
  const NEUTRAL = ['المتهم ما عنده سوابق.', 'المتهم عنده مخالفة مرور قديمة.', 'جيران المتهم يقولون إنه شخص محترم.', 'المتهم كان متوتر وقت التحقيق.'];
  const SAYS = ['أنا بريء والله!', 'ظلموني… اسألوا الناس عني.', 'أبي محامي شاطر.', 'ما سويت شي، صدقوني.', 'هذي كلها غلطة.'];
  LC.CASES = CASES;
  LC.makeCase = function (rand, tplIdx, name) {
    const tpl = CASES[tplIdx != null ? tplIdx : (rand() * CASES.length) | 0];
    const roll = rand();
    const kind = roll < 0.45 ? 'guilty' : roll < 0.73 ? 'alibi' : 'flaw';
    const pool = tpl[kind];
    const facts = tpl.facts.concat([pool[(rand() * pool.length) | 0], NEUTRAL[(rand() * NEUTRAL.length) | 0]]);
    for (let i = facts.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [facts[i], facts[j]] = [facts[j], facts[i]]; }
    const nm = name || MEN[(rand() * MEN.length) | 0] + ' ' + FAM[(rand() * FAM.length) | 0];
    return { no: 100 + ((rand() * 900) | 0), name: nm, charge: tpl.charge, facts, kind, says: SAYS[(rand() * SAYS.length) | 0] };
  };

  // ---------------- the people ----------------
  const people = [];
  const parks = () => LC.lots.filter((l) => l.place && l.place.park);
  const food = () => LC.places.filter((p) => p.id === 'shop' || p.id === 'market');
  function spotNear(x, y, r, spread) { return { x: x + (r() - 0.5) * spread, y: y + 4 + r() * 16 }; }

  // how each resident talks and thinks, used when the player chats with them
  const TRAITS = [
    'مرح ويحب النكت والضحك', 'جدي ومختصر وما يحب كثرة الكلام', 'طيب وكريم ويحب يساعد الناس', 'فضولي ويحب السوالف وأخبار الناس',
    'متذمر دايم من الغلاء والزحمة بس قلبه طيب', 'متفائل ويشجع الكل', 'خجول ويتكلم بهدوء', 'فخور بشغله ويحب يتكلم عنه',
    'يحب الرياضة وكرة القدم', 'يحب الأكل ودايم يتكلم عن المطاعم', 'حكيم ويحب يعطي نصايح', 'عصبي شوي بس يحترم اللي يحترمه',
  ];
  const slots = {};
  function build() {
    const r = LC.rng(777);
    ROLES.forEach((role, i) => {
      const [place, title, uni, woman] = role;
      const work = LC.placeById[place];
      if (!work) return;
      const first = woman ? WOMEN[(r() * WOMEN.length) | 0] : MEN[(r() * MEN.length) | 0];
      const home = LC.houses[(r() * LC.houses.length) | 0];
      const ws = spotNear(work.x, work.y, r, 120);
      people.push({
        id: i, seed: 1000 + i * 37, name: first + ' ' + FAM[(r() * FAM.length) | 0], title, uni, woman: !!woman,
        age: 22 + ((r() * 38) | 0), skin: (r() * LC.SKINS.length) | 0, color: CAR_COLORS[(r() * CAR_COLORS.length) | 0],
        work: { x: ws.x, y: ws.y, door: work, label: work.name, kind: 'work', place },
        home: { x: home.x, y: home.y, label: 'البيت', kind: 'home', hidden: true },
        walk: 0, plans: new Map(), bubble: null, bubbleT: 0, sayT: 5 + r() * 15,
        persona: TRAITS[(i * 5) % TRAITS.length], slot: (slots[place] = (slots[place] || 0) + 1) - 1,
      });
    });
  }

  function dayPlan(n, day) {
    let p = n.plans.get(day);
    if (p) return p;
    if (n.plans.size > 3) n.plans.clear();
    const r = LC.rng(n.seed * 7919 + day * 104729);
    const fs = food().map((f) => ({ f, d: Math.hypot(f.x - n.work.x, f.y - n.work.y) })).sort((a, b) => a.d - b.d).slice(0, 3);
    const lf = fs.length ? fs[(r() * fs.length) | 0].f : LC.placeById.market;
    const ls = spotNear(lf.x, lf.y, r, 70);
    const lunch = { x: ls.x, y: ls.y, label: lf.name, kind: 'lunch' };
    let errand;
    const e = r();
    if (n.work.place !== 'court' && e < 0.2) {
      const c = LC.placeById.court, s = spotNear(c.x, c.y, r, 140);
      const tpl = (r() * CASES.length) | 0;
      errand = { x: s.x, y: s.y, label: 'المحكمة', kind: 'court', tpl, charge: CASES[tpl].charge };
    } else if (e < 0.5) {
      const ps = parks(), lot = ps[(r() * ps.length) | 0];
      const a = r() * Math.PI * 2, d = 55 + r() * 30;
      errand = { x: (lot.x0 + lot.x1) / 2 + Math.cos(a) * d, y: (lot.y0 + lot.y1) / 2 + Math.sin(a) * d, label: lot.place.name, kind: 'park' };
    } else if (e < 0.65) {
      const pr = LC.piers[(r() * LC.piers.length) | 0];
      errand = { x: pr.x, y: pr.y, label: 'البحر', kind: 'beach' };
    } else if (e < 0.8) {
      const m = LC.placeById.market, s = spotNear(m.x, m.y, r, 120);
      errand = { x: s.x, y: s.y, label: 'السوق', kind: 'shopping' };
    } else {
      const o = people[(r() * people.length) | 0] || n, h = o.home;
      errand = { x: h.x, y: h.y, label: 'بيت ' + o.name.split(' ')[0], kind: 'visit', hidden: true };
    }
    const late = r() < 0.3; // night owls stay out until after midnight
    const ev = [
      { t: H(12) + r() * 20, to: lunch },
      { t: H(13.2) + r() * 20, to: n.work },
      { t: H(17) + r() * 40, to: errand },
      { t: (late ? H(23.6) : H(21.5)) + r() * 30, to: n.home },
      { t: H(6) + r() * 30, to: n.work },
    ];
    p = { ev, routes: [] };
    n.plans.set(day, p);
    return p;
  }

  // a route: walk to the road, drive along the grid, walk to the door
  function route(a, b) {
    const segs = [];
    const add = (x0, y0, x1, y1, mode) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len > 0.5) segs.push({ x0, y0, x1, y1, len, mode, dur: len / (mode === 'car' ? 190 : 55) });
    };
    if (Math.hypot(b.x - a.x, b.y - a.y) < 260) add(a.x, a.y, b.x, b.y, 'walk');
    else {
      const la = LC.nearestLane(a.x, a.y), lb = LC.nearestLane(b.x, b.y);
      const ia = { x: roadC(la.x), y: roadC(la.y) }, ib = { x: roadC(lb.x), y: roadC(lb.y) };
      add(a.x, a.y, la.x, la.y, 'walk');
      add(la.x, la.y, ia.x, ia.y, 'car');
      add(ia.x, ia.y, ib.x, ia.y, 'car');
      add(ib.x, ia.y, ib.x, ib.y, 'car');
      add(ib.x, ib.y, lb.x, lb.y, 'car');
      add(lb.x, lb.y, b.x, b.y, 'walk');
    }
    let dur = 0;
    for (const s of segs) dur += s.dur;
    return { segs, dur };
  }

  function stateOf(n, nowMs) {
    const day = Math.floor(nowMs / (DAY * 1000)), s = (nowMs / 1000) % DAY;
    const p = dayPlan(n, day);
    let k = -1;
    for (let i = 0; i < p.ev.length; i++) if (p.ev[i].t <= s) k = i;
    if (k < 0) return { x: n.work.x, y: n.work.y, mode: 'stand', at: n.work };
    const to = p.ev[k].to, from = k > 0 ? p.ev[k - 1].to : n.work;
    if (!p.routes[k]) p.routes[k] = route(from, to);
    const rt = p.routes[k];
    let tt = s - p.ev[k].t;
    if (tt >= rt.dur) return { x: to.x, y: to.y, mode: to.hidden ? 'hidden' : 'stand', at: to };
    for (const g of rt.segs) {
      if (tt <= g.dur) {
        const f = tt / g.dur, a = Math.atan2(g.y1 - g.y0, g.x1 - g.x0);
        let x = g.x0 + (g.x1 - g.x0) * f, y = g.y0 + (g.y1 - g.y0) * f;
        if (g.mode === 'car') { x += -Math.sin(a) * 22; y += Math.cos(a) * 22; } // right-hand lane
        return { x, y, a, mode: g.mode, to, moved: tt * (g.mode === 'car' ? 190 : 55) };
      }
      tt -= g.dur;
    }
    return { x: to.x, y: to.y, mode: 'stand', at: to };
  }

  const g = (n, m, f) => (n.woman ? f : m);
  function activity(n, st) {
    const t = st.to || st.at;
    if (st.mode === 'hidden') return t.kind === 'home' ? g(n, 'في بيته يرتاح', 'في بيتها ترتاح') : g(n, 'في زيارة عند ', 'في زيارة عند ') + t.label.replace('بيت ', '');
    if (st.mode === 'stand') {
      if (t.kind === 'work') return g(n, 'يشتغل في ', 'تشتغل في ') + t.label;
      if (t.kind === 'lunch') return g(n, 'يتغدى في ', 'تتغدى في ') + t.label;
      if (t.kind === 'court') return g(n, 'متهم بـ«', 'متهمة بـ«') + t.charge + g(n, '» وينتظر الحكم', '» وتنتظر الحكم');
      if (t.kind === 'park') return g(n, 'يتمشى في ', 'تتمشى في ') + t.label;
      if (t.kind === 'beach') return g(n, 'يستانس على البحر', 'تستانس على البحر');
      return g(n, 'يتسوق في ', 'تتسوق في ') + t.label;
    }
    if (t.kind === 'work') return g(n, 'رايح للشغل في ', 'رايحة للشغل في ') + t.label;
    if (t.kind === 'home') return g(n, 'راجع للبيت', 'راجعة للبيت');
    if (t.kind === 'court') return g(n, 'رايح للمحكمة، عنده جلسة', 'رايحة للمحكمة، عندها جلسة');
    return g(n, 'رايح ', 'رايحة ') + (t.kind === 'lunch' ? 'يتغدى في ' : 'إلى ') + t.label;
  }
  const LINES = {
    work: ['يوم طويل اليوم…', 'الشغل كثير هالأيام 😮‍💨', 'الحمد لله على كل حال', 'متى ينتهي الدوام؟'],
    lunch: ['الأكل هنا لذيذ 😋', 'جوعان مرة', 'نص ساعة راحة بس'],
    court: ['أنا بريء! 😟', 'وين المحامي؟', 'الله يستر من الحكم…'],
    park: ['الجو حلو اليوم 🌤️', 'أحب أتمشى هنا', 'الحمام كثير اليوم 🕊️'],
    beach: ['البحر يريّح الأعصاب 🌊', 'ودي أصيد سمكة'],
    shopping: ['الأسعار غالية! 💸', 'نسيت وش أبي أشتري 🤔'],
    road: ['الزحمة!', '🎵🎶'],
  };

  LC.Life = {
    people,
    build,
    update(nowMs, dt, fx, fy) {
      const tp = performance.now();
      for (const n of people) {
        const st = stateOf(n, nowMs);
        n.st = st; n.x = st.x; n.y = st.y;
        // at work in a building with an inside: sit at their place in there
        const rm = st.mode === 'stand' && st.at && st.at.kind === 'work' && LC.roomByPlace && LC.roomByPlace[n.work.place];
        n.inside = rm && rm.staff[n.slot] ? rm : null;
        if (n.inside) { n.x = rm.staff[n.slot].x; n.y = rm.staff[n.slot].y; n.a = -Math.PI / 2; }
        else if (st.a != null) n.a = st.a;
        else if (n.a == null) n.a = Math.PI / 2;
        if (st.mode === 'walk') n.walk = st.moved * 0.09;
        n.sayT -= dt;
        if (n.sayT <= 0) {
          n.sayT = 10 + Math.random() * 14;
          if (st.mode === 'stand' && Math.hypot(n.x - fx, n.y - fy) < 500) {
            const L = LINES[(st.at && st.at.kind) || 'work'] || LINES.work;
            n.bubble = L[(Math.random() * L.length) | 0]; n.bubbleT = tp;
          }
        }
      }
    },
    activity,
    isDefendant: (n) => n.st && n.st.mode === 'stand' && n.st.at && n.st.at.kind === 'court',
  };
})();
