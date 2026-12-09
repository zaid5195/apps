// Talking to the game server (Supabase): accounts and money go through database
// functions that check every action; positions and chat go over a realtime channel.
(function () {
  'use strict';
  const LC = (window.LC = window.LC || {});

  const URL_ = 'https://bdlsybbrbbmwstesqnoz.supabase.co';
  const KEY = 'sb_publishable_QaJ7OOVeHqK_i6Geb_aedA_Dp0VMkRD';
  const CHANNEL = 'life-city-1';

  const ERRORS = {
    bad_token: 'مشكلة في حسابك، أعد تشغيل اللعبة',
    no_player: 'ما لقينا حسابك',
    banned: '⛔ حسابك محظور من المدينة',
    bad_name: 'الاسم لازم يكون من 2 إلى 16 حرف',
    name_taken: 'هذا الاسم مأخوذ، اختر اسم ثاني',
    bad_job: 'وظيفة غير معروفة',
    jailed: 'أنت في السجن 🔒',
    no_job: 'ما عندك وظيفة',
    too_fast: 'شوي شوي! انتظر لحظة',
    bad_item: 'غرض غير معروف',
    owned: 'عندك هذا من قبل',
    no_money: '💸 فلوسك ما تكفي',
    bad_amount: 'المبلغ غير صحيح',
    no_target: 'اللاعب غير موجود',
    not_police: 'هذا للشرطة بس',
    is_police: 'ما تقدر تقبض على شرطي',
    not_admin: 'هذا للأدمن بس',
    police_crime: 'أنت شرطي! 👮 ما تسرق',
    bank_cooldown: '🏦 خزنة البنك فاضية، جرّب بعد 10 دقايق',
    daily_taken: '🎁 أخذت مكافأة اليوم، تعال بكرة',
    need_rank: '🎖️ لازم توصل رتبة أعلى أول',
    seat_taken: '🎖️ المنصب مشغول، صاحبه نشيط',
    trial_used: '⚖️ استخدمت حقك في المحاكمة لهالمرة',
    not_judge: 'هذا للقاضي بس ⚖️',
    not_chief: 'هذا لرئيس مركز الشرطة بس',
    not_jailed: 'هذا اللاعب مو في السجن',
    commander_only: '⭐ قائد الجيش يعيّنه الأدمن بس',
    need_hire: '🎖️ لازم رئيس القسم يوظفك أول، كلّمه أو انتظر عرض توظيف',
    not_running: '🗳️ الترشيح مقفل الحين',
    not_voting: '🗳️ التصويت ما بدأ أو خلص',
    need_exp: '💼 لازم تشتغل أكثر أول (خلّص مهمات أكثر)',
    voted: '✅ صوّتت قبل',
    not_mayor: '🏛️ هذا لرئيس البلدية بس',
    max_props: '🏘️ وصلت الحد: 6 أملاك',
    owned_other: '🏷️ أحد اشتراه قبلك!',
    not_owner: 'هذا مو ملكك',
    lawful_job: '👮 الشرطة والجيش والقضاة ما يدخلون عصابات',
    not_leader: '👑 هذا لزعيم العصابة بس',
    gang_full: '👥 العدد مكتمل',
    no_gang: 'ما عندك عصابة',
    heist_cooldown: '🏦 الخزنة الكبيرة تتعبّى، جرّب بعدين',
    heist_closed: '💣 ما فيه سرقة تقدر تدخلها الحين',
    too_late: '⏰ فات الوقت',
    married: '💍 واحد منكم متزوج',
  };
  LC.errorText = function (e) {
    const m = (e && (e.message || e.code || String(e))) || '';
    for (const k in ERRORS) if (m.indexOf(k) >= 0) return ERRORS[k];
    return '📡 مشكلة في الاتصال بالسيرفر، حاول مرة ثانية';
  };

  // The account key lives in the app when there is one (it survives moving between the
  // copy inside the APK and the live game on the website), else in this browser.
  const app = () => (window.AndroidApp && window.AndroidApp.getToken ? window.AndroidApp : null);
  function stored() {
    let t = '';
    try { if (app()) t = app().getToken() || ''; } catch (e) { /* old app */ }
    return t || localStorage.getItem('lc_token') || '';
  }
  function token() {
    let t = stored();
    if (!t) {
      const a = new Uint8Array(24);
      crypto.getRandomValues(a);
      t = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    LC.setToken(t);
    return t;
  }
  LC.token = token;
  LC.hasToken = () => !!stored();
  LC.setToken = function (t) {
    localStorage.setItem('lc_token', t);
    try { if (app()) app().setToken(t); } catch (e) { /* old app */ }
  };

  // ---------------- real server ----------------
  function OnlineNet() {
    const sb = window.supabase.createClient(URL_, KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
    let ch = null, me = null, joined = false;
    const net = {
      online: true,
      onPlayers: null, onState: null, onChat: null, onEvent: null, onStatus: null,
      async rpc(name, args) {
        const { data, error } = await sb.rpc(name, Object.assign({ p_token: token() }, args || {}));
        if (error) throw error;
        return data;
      },
      async top() {
        const { data, error } = await sb.rpc('rp_top');
        if (error) throw error;
        return data;
      },
      async seats() {
        const { data, error } = await sb.rpc('rp_seats');
        if (error) throw error;
        return data;
      },
      async npcChat(npc, message) {
        const { data, error } = await sb.functions.invoke('npc-chat', { body: { token: token(), npc, message } });
        if (error) return { reply: null, reason: 'net' };
        return data || { reply: null, reason: 'net' };
      },
      async rpc0(name, args) {
        const { data, error } = await sb.rpc(name, args || {});
        if (error) throw error;
        return data;
      },
      async armyOrder(message, ctx) {
        const { data, error } = await sb.functions.invoke('npc-chat', { body: Object.assign({ token: token(), mode: 'order', message }, ctx) });
        if (error) return { reason: 'net' };
        return data || { reason: 'net' };
      },
      async cityNews() {
        const { data, error } = await sb.functions.invoke('npc-chat', { body: { token: token(), mode: 'news' } });
        if (error) throw error;
        return data;
      },
      async news() {
        const { data, error } = await sb.rpc('rp_news');
        if (error) throw error;
        return data;
      },
      connect(profile) {
        me = profile;
        if (ch) sb.removeChannel(ch);
        ch = sb.channel(CHANNEL, { config: { broadcast: { self: false }, presence: { key: profile.id } } });
        ch.on('presence', { event: 'sync' }, () => {
          const st = ch.presenceState();
          const list = [];
          for (const k in st) if (st[k][0]) list.push(st[k][0]);
          net.onPlayers && net.onPlayers(list);
        });
        ch.on('broadcast', { event: 's' }, (m) => net.onState && net.onState(m.payload));
        ch.on('broadcast', { event: 'c' }, (m) => net.onChat && net.onChat(m.payload));
        ch.on('broadcast', { event: 'e' }, (m) => net.onEvent && net.onEvent(m.payload));
        ch.subscribe((status) => {
          joined = status === 'SUBSCRIBED';
          if (joined) ch.track(net.presence());
          net.onStatus && net.onStatus(status);
        });
      },
      presence() {
        return { id: me.id, name: me.name, skin: me.skin, job: me.job, admin: !!me.is_admin, wanted: me.wanted || 0, rk: me.rankTitle || '', seat: me.seat || '', g: me.gang || 0, sp: me.spouse || '' };
      },
      updatePresence(profile) {
        me = profile;
        if (ch && joined) ch.track(net.presence());
      },
      send(event, payload) {
        if (ch && joined) ch.send({ type: 'broadcast', event, payload });
      },
      isConnected: () => joined,
    };
    return net;
  }

  // ---------------- offline test server (?mock=1) ----------------
  // Same rules as the database functions, kept in this browser only. Used to try the
  // game without the network; a few fake players walk around so the city isn't empty.
  function MockNet() {
    const db = JSON.parse(localStorage.getItem('lc_mock') || 'null') || { me: null };
    const save = () => localStorage.setItem('lc_mock', JSON.stringify(db));
    const now = () => Date.now() / 1000;
    const prof = () => {
      const p = db.me;
      return {
        id: p.id, name: p.name, skin: p.skin, money: p.money, job: p.job, cars: p.cars, house: p.house,
        jobs_done: p.jobs_done, is_admin: true,
        jailed_for: Math.max(0, Math.round(p.jailed_until - now())),
        salary_in: Math.max(0, Math.round(600 - (now() - p.last_salary))),
        wanted: (p.wanted_until || 0) > now() ? p.wanted : 0, wanted_for: Math.max(0, Math.round((p.wanted_until || 0) - now())),
        daily_ready: p.last_daily !== today(), daily_streak: p.last_daily === today() || p.last_daily === today(-1) ? p.daily_streak : 0,
        double_for: Math.max(0, Math.round((db.double || 0) - now())), kicked_at: 0,
        xp: p.xp || {}, seat: db.seat === p.id ? db.seatName : null, trial_asked: !!p.trial_asked && p.jailed_until > now(),
        ...(LC.mockProf ? LC.mockProf(db) : {}),
      };
    };
    const fail = (code) => { throw new Error(code); };
    const today = (k) => new Date(Date.now() + (k || 0) * 86400000).toISOString().slice(0, 10);
    const PRICES = { car_city: 1500, car_sport: 7000, car_super: 20000, car_jeep: 12000, house: 15000, food: 25, drink: 10, fuel: 40, repair: 150 };
    const fns = {
      rp_join(a) {
        if (!db.me) {
          const n = (a.p_name || '').trim();
          if (n.length < 2 || n.length > 16) fail('bad_name');
          db.me = { id: 'me-' + token().slice(0, 8), name: n, skin: a.p_skin | 0, money: 500, job: 'none', cars: [], house: false, jobs_done: 0, last_salary: now(), last_pay: 0, jailed_until: 0 };
        } else db.me.skin = a.p_skin | 0;
        return prof();
      },
      rp_me() { if (!db.me) fail('no_player'); return prof(); },
      rp_set_job(a) { if (a.p_job === 'judge' && ((db.me.xp || {}).lawyer || 0) < 30) fail('need_rank'); db.me.job = a.p_job; if (db.seat === db.me.id) db.seat = null; return prof(); },
      rp_boss_staff(a) { if (db.seat !== db.me.id) fail('not_chief'); return prof(); },
      rp_claim_seat(a) { if (((db.me.xp || {})[db.me.job] || 0) < 60) fail('need_rank'); db.seat = db.me.id; db.seatName = a.p_seat; return prof(); },
      rp_leave_seat() { db.seat = null; return prof(); },
      rp_admin_seat(a) { if (a.p_to === db.me.id) { db.seat = db.me.id; db.seatName = a.p_seat; db.me.job = { police_chief: 'police', hospital_director: 'medic', army_commander: 'army' }[a.p_seat]; } return []; },
      rp_army_promote(a) { return { xp: 10, level: 1, me: prof() }; },
      rp_chief_order() { return prof(); },
      rp_request_trial() { db.me.trial_asked = true; return prof(); },
      rp_ai_trial() { const free = Math.random() < 0.35; if (free) db.me.jailed_until = now(); db.me.trial_asked = true; return { free, me: prof() }; },
      rp_trials() { return [{ id: 'bot3', name: 'ريم', jailed_for: 80 }]; },
      rp_verdict() { db.me.money += 150; return prof(); },
      rp_job_pay(a) {
        if (db.me.job === 'none') fail('no_job');
        if (now() - db.me.last_pay < 12) fail('too_fast');
        const d = Math.min(Math.max(a.p_dist || 0, 0), 4000);
        const pay = Math.floor({ taxi: 60 + d * 0.12, delivery: 50 + d * 0.1, medic: 120 + d * 0.08, police: 90, fire: 130 + d * 0.08, garbage: 80 + d * 0.06, bus: 90 + d * 0.06, mechanic: 80 + d * 0.10, fisher: 60 + d * 0.05, lawyer: 80 + d * 0.10, judge: 120 + d * 0.08, army: 110 + d * 0.08 }[db.me.job] || 0);
        const xp = (db.me.xp = db.me.xp || {})[db.me.job] || 0, lv = (x) => (x >= 100 ? 4 : x >= 60 ? 3 : x >= 30 ? 2 : x >= 10 ? 1 : 0);
        const pay2 = Math.round(pay * (1 + 0.1 * lv(xp)));
        db.me.xp[db.me.job] = xp + 1;
        db.me.money += pay2; db.me.last_pay = now(); db.me.jobs_done++;
        return { pay: pay2, level: lv(xp + 1), level_up: lv(xp + 1) > lv(xp), me: prof() };
      },
      rp_salary() {
        if (now() - db.me.last_salary < 590) fail('too_fast');
        const pay = ({ police: 250, medic: 250, fire: 250, garbage: 200, bus: 200, none: 100 }[db.me.job] || 150) + (db.me.house ? 50 : 0);
        db.me.money += pay; db.me.last_salary = now();
        return { pay, me: prof() };
      },
      rp_buy(a) {
        const price = PRICES[a.p_item];
        if (!price) fail('bad_item');
        if (a.p_item.startsWith('car_') && db.me.cars.includes(a.p_item)) fail('owned');
        if (a.p_item === 'house' && db.me.house) fail('owned');
        if (db.me.money < price) fail('no_money');
        db.me.money -= price;
        if (a.p_item.startsWith('car_')) db.me.cars.push(a.p_item);
        if (a.p_item === 'house') db.me.house = true;
        return prof();
      },
      rp_transfer(a) {
        if (db.me.money < a.p_amount) fail('no_money');
        db.me.money -= a.p_amount; return prof();
      },
      rp_fine(a) { if (db.me.job !== 'police') fail('not_police'); const t = Math.floor(a.p_amount / 5); db.me.money += t; return { taken: a.p_amount, me: prof() }; },
      rp_arrest() { if (db.me.job !== 'police') fail('not_police'); db.me.money += 100; return prof(); },
      rp_admin_give() { return prof(); },
      rp_admin_ban() { return prof(); },
      rp_admin_kick() { return prof(); },
      rp_npc_arrest() {
        const p = db.me, st = (p.wanted_until || 0) > now() ? p.wanted : 0;
        if (st) { p.money -= Math.min(p.money, st * 200); p.jailed_until = now() + 60 + st * 40; p.wanted = 0; p.wanted_until = 0; }
        return prof();
      },
      rp_admin_set() { return prof(); },
      rp_admin_players() { return [{ id: 'bot0', name: 'سلطان', money: 48200, job: 'police', banned: false, is_admin: false, seen_ago: 30 }, { id: 'x9', name: 'مخرب', money: 20, job: 'none', banned: true, is_admin: false, seen_ago: 90000 }]; },
      rp_admin_announce(a) { db.news = { txt: a.p_text, by: db.me.name, at: Math.floor(now()) }; return db.news; },
      rp_admin_double(a) { db.double = now() + a.p_minutes * 60; return {}; },
      rp_daily() {
        const p = db.me;
        if (p.last_daily === today()) fail('daily_taken');
        const st = p.last_daily === today(-1) ? (p.daily_streak || 0) + 1 : 1;
        const reward = 200 + Math.min(st - 1, 6) * 100;
        p.money += reward; p.last_daily = today(); p.daily_streak = st;
        return { reward, streak: st, me: prof() };
      },
      rp_crime(a) {
        const p = db.me;
        if (p.job === 'police') fail('police_crime');
        let loot, add;
        if (a.p_kind === 'shop') { if (now() - (p.last_crime || 0) < 90) fail('too_fast'); loot = 150 + Math.floor(Math.random() * 250); add = 2; }
        else if (a.p_kind === 'bank') { if (now() - (p.last_bank || 0) < 600) fail('bank_cooldown'); loot = 1000 + Math.floor(Math.random() * 1500); add = 4; p.last_bank = now(); }
        else fail('bad_item');
        const st = Math.min(5, ((p.wanted_until || 0) > now() ? p.wanted : 0) + add);
        p.money += loot; p.wanted = st; p.wanted_until = now() + 120 + st * 60; p.last_crime = now();
        return { loot, me: prof() };
      },
    };
    const bots = [];
    const net = {
      online: false,
      onPlayers: null, onState: null, onChat: null, onEvent: null, onStatus: null,
      async rpc(name, args) {
        await new Promise((r) => setTimeout(r, 60));
        const f = fns[name] || ((a) => LC.mockFns[name](a, db, prof, fail));
        const out = f(Object.assign({ p_token: token() }, args || {}));
        save();
        return JSON.parse(JSON.stringify(out));
      },
      async npcChat(npc, message) {
        await new Promise((r) => setTimeout(r, 500));
        if (/key|مفتاح/.test(message)) return { reply: null, reason: 'no_key' };
        return { reply: 'هلا ' + (db.me ? db.me.name : '') + '! أنا ' + npc.name + '، ' + npc.title + '. قلت: «' + message.slice(0, 30) + '»؟ والله سؤال حلو 😄' };
      },
      async rpc0(name, args) { return net.rpc(name, args); },
      async armyOrder() { await new Promise((r) => setTimeout(r, 300)); return { reason: 'mock' }; },
      async cityNews() { await new Promise((r) => setTimeout(r, 400)); return { at: Math.floor(Date.now() / 1000), txt: 'مساء الخير يا أهل مدينة الحياة! معكم نشرة الأخبار. الانتخابات على الأبواب والمرشحين يتنافسون، وعصابة الصقور مسيطرة على حي الوسط. والجو اليوم ' + LC.City.weather().name + '. تابعونا!' }; },
      async seats() { return [{ seat: 'police_chief', name: db.seat === (db.me && db.me.id) && db.seatName === 'police_chief' ? db.me.name : 'سلطان', away: false }, { seat: 'hospital_director', name: db.seat === (db.me && db.me.id) && db.seatName === 'hospital_director' ? db.me.name : null }, { seat: 'army_commander', name: db.seat === (db.me && db.me.id) && db.seatName === 'army_commander' ? db.me.name : null }]; },
      async news() { return Object.assign({ txt: null, by: null, at: 0 }, db.news || {}, { double_for: Math.max(0, Math.round((db.double || 0) - now())) }); },
      async top() {
        return [{ name: 'سلطان', money: 48200, jobs_done: 210 }, { name: 'نورة', money: 31050, jobs_done: 160 }, { name: db.me ? db.me.name : 'أنت', money: db.me ? db.me.money : 0, jobs_done: db.me ? db.me.jobs_done : 0 }];
      },
      connect(profile) {
        const names = ['سلطان', 'نورة', 'أبو فهد', 'ريم', 'خالد'];
        const jobs = ['police', 'taxi', 'none', 'medic', 'delivery', 'fire', 'bus', 'garbage', 'mechanic', 'fisher'];
        const r = LC.rng(7);
        for (let i = 0; i < names.length; i++) {
          const p = LC.randomSidewalk(r, LC.MW / 2, LC.MW / 2, 0, 900);
          bots.push({ id: 'bot' + i, name: names[i], skin: (i * 3) % 12, job: jobs[i], x: p.x, y: p.y, a: 0, tx: p.x, ty: p.y });
        }
        const list = () => [{ id: profile.id, name: profile.name, skin: profile.skin, job: profile.job }].concat(bots.map((b, i) => ({ id: b.id, name: b.name, skin: b.skin, job: b.job, wanted: i === 4 ? 3 : 0 })));
        setTimeout(() => { net.onStatus && net.onStatus('SUBSCRIBED'); net.onPlayers && net.onPlayers(list()); }, 300);
        setInterval(() => {
          for (const b of bots) {
            if (Math.hypot(b.tx - b.x, b.ty - b.y) < 6) { const p = LC.randomSidewalk(r, b.x, b.y, 0); if (Math.hypot(p.x - b.x, p.y - b.y) < 500) { b.tx = p.x; b.ty = p.y; } }
            const a = Math.atan2(b.ty - b.y, b.tx - b.x);
            const nx = b.x + Math.cos(a) * 12, ny = b.y + Math.sin(a) * 12;
            if (!LC.hits(nx, ny, 9)) { b.x = nx; b.y = ny; b.a = a; } else { b.tx = b.x; b.ty = b.y; }
            net.onState && net.onState({ i: b.id, x: b.x | 0, y: b.y | 0, a: +a.toFixed(2), v: '', sp: 0 });
          }
        }, 120);
        setTimeout(() => net.onChat && net.onChat({ i: 'bot1', m: 'هلا والله! أحد يبي تاكسي؟ 🚕' }), 4000);
        net._list = list;
      },
      presence() { return {}; },
      updatePresence() {},
      send() {},
      isConnected: () => true,
    };
    return net;
  }

  LC.createNet = function (forceMock) {
    if (forceMock || !window.supabase) return MockNet();
    return OnlineNet();
  };
})();
