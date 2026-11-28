// Channel analytics: pull the channel's videos + YouTube Analytics, then work out the best publishing
// slots, what performs, audience, comments and niche trends. Runs on the server or in the browser.
import { YT_DEFAULTS } from './youtube.js';

export const ANALYTICS_BASE = 'https://youtubeanalytics.googleapis.com/v2';
export const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const BLOCK_H = 3; // hours per slot block
const BLOCKS = 24 / BLOCK_H;

// ---------------------------------------------------------------- time helpers (IANA time zone, no libraries)
const fmtCache = new Map();
function parts(date, tz) {
  let f = fmtCache.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' }); fmtCache.set(tz, f); }
  const o = Object.fromEntries(f.formatToParts(date).map(p => [p.type, p.value]));
  return { weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday), hour: +o.hour % 24, ymd: `${o.year}-${o.month}-${o.day}` };
}
export const localSlot = (iso, tz) => { const p = parts(new Date(iso), tz); return { weekday: p.weekday, hour: p.hour, block: Math.floor(p.hour / BLOCK_H) }; };

/** Next moments (UTC Date) matching {weekday, hour} in tz, at least `minLeadMin` from now. */
export function nextSlotDate(slot, tz, from = new Date(), minLeadMin = 30) {
  const start = new Date(Math.ceil((from.getTime() + minLeadMin * 60000) / 3600000) * 3600000);
  for (let i = 0; i < 24 * 15; i++) {
    const d = new Date(start.getTime() + i * 3600000);
    const p = parts(d, tz);
    if (p.weekday === slot.weekday && p.hour === slot.hour) return d;
  }
  return null;
}
/** Spread `n` upcoming publish times over the best slots (one per day). */
export function planDates(best, tz, n, from = new Date()) {
  const out = [];
  const used = new Set();
  let cursor = from;
  for (let guard = 0; out.length < n && guard < 40; guard++) {
    const cands = best.map(s => ({ s, d: nextSlotDate({ weekday: s.weekday, hour: s.hour }, tz, cursor) })).filter(x => x.d).sort((a, b) => a.d - b.d);
    let pick = cands.find(c => !used.has(parts(c.d, tz).ymd));
    if (!pick) { cursor = new Date(cursor.getTime() + 86400000); continue; }
    used.add(parts(pick.d, tz).ymd);
    out.push({ date: pick.d.toISOString(), weekday: pick.s.weekday, hour: pick.s.hour });
    cursor = new Date(pick.d.getTime() + 3600000);
  }
  return out;
}
export const parseDuration = iso => { const m = String(iso || '').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const ymd = d => new Date(d).toISOString().slice(0, 10);

// ---------------------------------------------------------------- API calls
async function getJson(fetchImpl, url, token, what) {
  const res = await fetchImpl(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) {
    let msg = await res.text().catch(() => '');
    let reason = '';
    try { const j = JSON.parse(msg); reason = j.error?.errors?.[0]?.reason || j.error?.status || ''; msg = j.error?.message || msg; } catch {}
    const e = new Error(`${what} HTTP ${res.status}: ${String(msg).slice(0, 200)}`);
    e.status = res.status; e.reason = reason;
    throw e;
  }
  return res.json();
}

/** Collect everything (Data API + Analytics API + comments + niche search). */
export async function collectChannel({ token, fetchImpl = fetch, base = {}, maxVideos = 60, niche = '', tz = 'UTC', onStep = () => {} }) {
  const api = base.api || YT_DEFAULTS.api, an = base.analytics || ANALYTICS_BASE;
  onStep('القناة');
  const ch = await getJson(fetchImpl, `${api}/channels?part=snippet,statistics,contentDetails&mine=true`, token, 'channel');
  const c = ch.items?.[0];
  if (!c) throw Object.assign(new Error('ما لقيناش قناة يوتيوب فهاد الحساب'), { friendlyAr: 'ما لقيناش قناة يوتيوب فهاد الحساب.' });
  const channel = { id: c.id, title: c.snippet?.title, thumb: c.snippet?.thumbnails?.default?.url, country: c.snippet?.country || '', subs: +c.statistics?.subscriberCount || 0, views: +c.statistics?.viewCount || 0, videos: +c.statistics?.videoCount || 0, uploads: c.contentDetails?.relatedPlaylists?.uploads };

  onStep('الفيديوهات');
  const ids = [];
  let page = '';
  while (ids.length < maxVideos && channel.uploads) {
    const j = await getJson(fetchImpl, `${api}/playlistItems?part=contentDetails&maxResults=50&playlistId=${channel.uploads}${page ? '&pageToken=' + page : ''}`, token, 'uploads');
    ids.push(...(j.items || []).map(x => x.contentDetails?.videoId).filter(Boolean));
    page = j.nextPageToken; if (!page) break;
  }
  const videos = [];
  for (let i = 0; i < ids.length && i < maxVideos; i += 50) {
    const j = await getJson(fetchImpl, `${api}/videos?part=snippet,statistics,contentDetails&id=${ids.slice(i, i + 50).join(',')}`, token, 'videos');
    for (const v of j.items || []) videos.push({
      id: v.id, title: v.snippet?.title || '', publishedAt: v.snippet?.publishedAt, tags: v.snippet?.tags || [], lang: v.snippet?.defaultAudioLanguage || v.snippet?.defaultLanguage || '',
      durationSec: parseDuration(v.contentDetails?.duration), views: +v.statistics?.viewCount || 0, likes: +v.statistics?.likeCount || 0, comments: +v.statistics?.commentCount || 0,
    });
  }

  // ---- YouTube Analytics (optional scope / API)
  const report = (q) => getJson(fetchImpl, `${an}/reports?ids=channel==MINE&${new URLSearchParams(q)}`, token, 'analytics');
  const rows = r => { const h = (r.columnHeaders || []).map(x => x.name); return (r.rows || []).map(row => Object.fromEntries(h.map((k, i) => [k, row[i]]))); };
  const today = ymd(Date.now()), d90 = ymd(Date.now() - 90 * 86400000), since = ymd(videos.reduce((m, v) => Math.min(m, new Date(v.publishedAt).getTime()), Date.now() - 365 * 86400000));
  let analyticsOk = true, analyticsError = '';
  const audience = { weekdays: null, countries: [], traffic: [], ageGender: [] };
  try {
    onStep('الإحصائيات');
    const perVideo = rows(await report({ startDate: since, endDate: today, metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,subscribersGained,shares', dimensions: 'video', sort: '-views', maxResults: 200 }));
    const byId = new Map(perVideo.map(r => [r.video, r]));
    for (const v of videos) { const r = byId.get(v.id); if (r) Object.assign(v, { avgViewPct: +r.averageViewPercentage || 0, avgViewDur: +r.averageViewDuration || 0, subsGained: +r.subscribersGained || 0, shares: +r.shares || 0, minutes: +r.estimatedMinutesWatched || 0 }); }
    onStep('الجمهور');
    const daily = rows(await report({ startDate: d90, endDate: today, metrics: 'views', dimensions: 'day', sort: 'day' }));
    const wd = Array.from({ length: 7 }, () => ({ s: 0, n: 0 }));
    for (const r of daily) { const w = new Date(r.day + 'T12:00:00Z').getUTCDay(); wd[w].s += +r.views || 0; wd[w].n++; }
    audience.weekdays = wd.map(x => (x.n ? x.s / x.n : 0));
    audience.countries = rows(await report({ startDate: d90, endDate: today, metrics: 'views', dimensions: 'country', sort: '-views', maxResults: 8 })).map(r => ({ code: r.country, views: +r.views }));
    audience.traffic = rows(await report({ startDate: d90, endDate: today, metrics: 'views', dimensions: 'insightTrafficSourceType', sort: '-views' })).map(r => ({ type: r.insightTrafficSourceType, views: +r.views }));
    audience.ageGender = rows(await report({ startDate: d90, endDate: today, metrics: 'viewerPercentage', dimensions: 'ageGroup,gender', sort: '-viewerPercentage' })).slice(0, 6).map(r => ({ age: r.ageGroup, gender: r.gender, pct: +r.viewerPercentage }));
    // early views (publish day + next day) for the latest videos → fair comparison of publish slots
    onStep('أول 48 ساعة');
    for (const v of videos.slice(0, 30)) {
      if (Date.now() - new Date(v.publishedAt) < 2 * 86400000) continue;
      const d0 = ymd(v.publishedAt), d1 = ymd(new Date(v.publishedAt).getTime() + 86400000);
      const r = rows(await report({ startDate: d0, endDate: d1, metrics: 'views', dimensions: 'day', filters: `video==${v.id}` }));
      v.early48 = r.reduce((s, x) => s + (+x.views || 0), 0);
    }
  } catch (e) {
    analyticsOk = false;
    analyticsError = e.status === 403 ? 'YouTube Analytics API مش مفعّل أو الصلاحية ناقصة — فعّلو وعاود ربط القناة.' : e.message.slice(0, 160);
  }

  // ---- comments (what viewers ask)
  onStep('التعليقات');
  const comments = [];
  for (const v of [...videos].sort((a, b) => b.comments - a.comments).slice(0, 6)) {
    if (!v.comments) continue;
    try {
      const j = await getJson(fetchImpl, `${api}/commentThreads?part=snippet&videoId=${v.id}&maxResults=30&order=relevance&textFormat=plainText`, token, 'comments');
      for (const t of j.items || []) { const s = t.snippet?.topLevelComment?.snippet; if (s?.textDisplay) comments.push({ video: v.title, text: s.textDisplay.slice(0, 300), likes: +s.likeCount || 0 }); }
    } catch { /* comments disabled */ }
  }

  // ---- niche trends (most viewed recent Shorts on the channel's topic)
  let trending = [], nicheQuery = niche.trim();
  if (!nicheQuery) {
    const freq = new Map();
    for (const v of videos.slice(0, 30)) for (const t of v.tags.slice(0, 8)) freq.set(t.toLowerCase(), (freq.get(t.toLowerCase()) || 0) + 1);
    nicheQuery = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join(' ');
  }
  if (nicheQuery) {
    try {
      onStep('الرائج');
      const lang = /[؀-ۿ]/.test(nicheQuery + videos.map(v => v.title).join(' ')) ? 'ar' : 'es';
      const after = new Date(Date.now() - 30 * 86400000).toISOString();
      const s = await getJson(fetchImpl, `${api}/search?part=snippet&type=video&order=viewCount&videoDuration=short&maxResults=12&relevanceLanguage=${lang}&publishedAfter=${after}&q=${encodeURIComponent(nicheQuery)}`, token, 'search');
      const tIds = (s.items || []).map(x => x.id?.videoId).filter(Boolean);
      if (tIds.length) {
        const st = await getJson(fetchImpl, `${api}/videos?part=snippet,statistics&id=${tIds.join(',')}`, token, 'videos');
        trending = (st.items || []).filter(v => v.snippet?.channelId !== channel.id).map(v => ({ id: v.id, title: v.snippet?.title, channel: v.snippet?.channelTitle, views: +v.statistics?.viewCount || 0, publishedAt: v.snippet?.publishedAt })).sort((a, b) => b.views - a.views).slice(0, 10);
      }
    } catch { /* search quota / disabled */ }
  }
  return { channel, videos, audience, analyticsOk, analyticsError, comments, trending, nicheQuery, tz };
}

// ---------------------------------------------------------------- analysis (deterministic)
export function analyze(data) {
  const { videos, tz, audience } = data;
  const now = Date.now();
  const mature = videos.filter(v => now - new Date(v.publishedAt) > 2 * 86400000);
  // performance score: early views (best), else lifetime views (older videos only)
  const useEarly = mature.filter(v => Number.isFinite(v.early48)).length >= Math.min(5, mature.length) && mature.some(v => v.early48 > 0);
  const val = v => (useEarly ? v.early48 : v.views);
  const med = Math.max(1, median(mature.map(val).filter(x => x != null)));
  for (const v of videos) {
    const s = localSlot(v.publishedAt, tz);
    Object.assign(v, s, { score: val(v) != null ? +(val(v) / med).toFixed(2) : null, age: Math.round((now - new Date(v.publishedAt)) / 86400000) });
  }
  // slot grid (weekday × 3-hour block), log-lift shrunk toward 0 with a prior of 2 videos
  const grid = Array.from({ length: 7 }, () => Array.from({ length: BLOCKS }, () => ({ s: 0, n: 0 })));
  for (const v of mature) if (v.score > 0) { const g = grid[v.weekday][v.block]; g.s += Math.log2(v.score); g.n++; }
  const cells = [];
  grid.forEach((row, w) => row.forEach((g, b) => { g.mean = g.n ? g.s / (g.n + 2) : 0; g.lift = +Math.pow(2, g.mean).toFixed(2); if (g.n) cells.push({ weekday: w, block: b, ...g }); }));
  const n = mature.length;
  const confidence = n >= 20 ? 'high' : n >= 8 ? 'medium' : 'low';
  const wdAud = audience?.weekdays;
  // Main effects (more robust than single cells with few videos): best time block over all days,
  // best weekdays over all hours, plus the days the audience watches most (YouTube Analytics).
  const shrink = arr => (arr.n ? arr.s / (arr.n + 2) : 0);
  const blockEff = Array.from({ length: BLOCKS }, () => ({ s: 0, n: 0 })), dayEff = Array.from({ length: 7 }, () => ({ s: 0, n: 0 }));
  for (const v of mature) if (v.score > 0) { const l = Math.log2(v.score); blockEff[v.block].s += l; blockEff[v.block].n++; }
  // weekday effect on what's left after the time-of-day effect (so days aren't blamed for bad hours)
  for (const v of mature) if (v.score > 0) { const e = blockEff[v.block]; dayEff[v.weekday].s += Math.log2(v.score) - (e.n ? e.s / e.n : 0); dayEff[v.weekday].n++; }
  const audMean = wdAud ? wdAud.reduce((a, b) => a + b, 0) / 7 || 1 : 1;
  const audEff = w => (wdAud && wdAud[w] > 0 ? 0.5 * Math.log2(wdAud[w] / audMean) : 0);
  const blockRank = blockEff.map((e, b) => ({ b, m: shrink(e), n: e.n })).filter(x => x.n).sort((x, y) => y.m - x.m);
  const bestBlock = blockRank[0] && blockRank[0].m > 0 ? blockRank[0].b : Math.floor(20 / BLOCK_H);
  const dayRank = dayEff.map((e, w) => ({ w, m: shrink(e) + audEff(w), n: e.n })).sort((x, y) => y.m - x.m);
  const basis = n >= 8 && blockRank.length ? 'videos' : wdAud ? 'audience' : 'default';
  const best = dayRank.slice(0, 3).map(d => ({
    weekday: d.w, from: bestBlock * BLOCK_H, to: bestBlock * BLOCK_H + BLOCK_H, hour: bestBlock * BLOCK_H + 1,
    lift: basis === 'videos' ? +Math.pow(2, (blockRank[0]?.m || 0) + shrink(dayEff[d.w])).toFixed(2) : null, n: dayEff[d.w].n, basis,
  }));
  const blockLift = blockEff.map((e, b) => ({ from: b * BLOCK_H, to: b * BLOCK_H + BLOCK_H, n: e.n, lift: e.n ? +Math.pow(2, shrink(e)).toFixed(2) : null }));
  const dayLift = dayEff.map((e, w) => ({ weekday: w, n: e.n, lift: e.n ? +Math.pow(2, shrink(e)).toFixed(2) : null, audience: wdAud ? Math.round(wdAud[w]) : null }));
  // cadence
  const dates = videos.map(v => new Date(v.publishedAt).getTime()).sort((a, b) => b - a);
  const gaps = dates.slice(1).map((d, i) => (dates[i] - d) / 86400000);
  const cadence = { perWeek: dates.length ? +(videos.filter(v => now - new Date(v.publishedAt) < 28 * 86400000).length / 4).toFixed(1) : 0, avgGapDays: gaps.length ? +(gaps.slice(0, 10).reduce((a, b) => a + b, 0) / Math.min(10, gaps.length)).toFixed(1) : null, daysSinceLast: dates.length ? Math.round((now - dates[0]) / 86400000) : null };
  // duration buckets
  const buckets = [[0, 30, 'أقل من 30ث'], [30, 61, '30–60ث'], [61, 181, '1–3 دقايق'], [181, 1e9, 'أكثر من 3 دقايق']].map(([a, b, label]) => {
    const vs = mature.filter(v => v.durationSec >= a && v.durationSec < b);
    return { label, n: vs.length, avgScore: vs.length ? +(vs.reduce((s, v) => s + (v.score || 0), 0) / vs.length).toFixed(2) : null, avgRetention: vs.filter(v => v.avgViewPct).length ? Math.round(vs.reduce((s, v) => s + (v.avgViewPct || 0), 0) / vs.filter(v => v.avgViewPct).length) : null };
  }).filter(b => b.n);
  const ranked = [...mature].sort((a, b) => (b.score || 0) - (a.score || 0));
  // health checklist
  const health = [];
  const push = (ok, text) => health.push({ ok, text });
  push(cadence.perWeek >= 3, `النشر: ${cadence.perWeek} فيديو فالأسبوع (الأحسن 3+ للـ Shorts)`);
  if (cadence.daysSinceLast != null) push(cadence.daysSinceLast <= 3, `آخر فيديو من ${cadence.daysSinceLast} يوم`);
  const longTitles = videos.filter(v => v.title.length > 70).length;
  push(longTitles <= videos.length * 0.2, `العناوين الطويلة (أكثر من 70 حرف): ${longTitles}`);
  const retention = videos.filter(v => v.avgViewPct).map(v => v.avgViewPct);
  if (retention.length) push(median(retention) >= 70, `نسبة المشاهدة الوسطى: ${Math.round(median(retention))}% (الهدف 70%+ للـ Shorts)`);
  const engagement = videos.reduce((s, v) => s + v.likes + v.comments, 0) / Math.max(1, videos.reduce((s, v) => s + v.views, 0)) * 100;
  push(engagement >= 3, `التفاعل (إعجابات + تعليقات ÷ مشاهدات): ${engagement.toFixed(1)}% (الجيد 3%+)`);
  if (audience?.traffic?.length) { const tot = audience.traffic.reduce((s, x) => s + x.views, 0) || 1; const sh = audience.traffic.find(x => /SHORTS/.test(x.type)); push(!!sh && sh.views / tot > 0.3, `المشاهدات من واجهة الـ Shorts: ${sh ? Math.round((sh.views / tot) * 100) : 0}%`); }
  const lang = /[؀-ۿ]/.test(videos.slice(0, 10).map(v => v.title).join(' ')) ? 'ar' : videos.length ? 'es' : 'ar';
  return {
    slots: { grid: grid.map(r => r.map(g => ({ n: g.n, lift: g.lift }))), best, blockLift, dayLift, confidence, basis: useEarly ? 'early48' : 'lifetime', blockHours: BLOCK_H, tz },
    cadence, buckets, health, lang, engagement: +engagement.toFixed(2),
    top: ranked.slice(0, 5).map(slim), bottom: ranked.slice(-3).reverse().filter(v => !ranked.slice(0, 5).includes(v)).map(slim),
  };
}
const slim = v => ({ id: v.id, title: v.title, views: v.views, score: v.score, early48: v.early48, avgViewPct: v.avgViewPct, durationSec: v.durationSec, publishedAt: v.publishedAt, weekday: v.weekday, hour: v.hour, likes: v.likes, comments: v.comments, subsGained: v.subsGained });

// ---------------------------------------------------------------- AI prompts
export function channelReportMessages({ data, insights }) {
  const vids = [...data.videos].sort((a, b) => (b.score || 0) - (a.score || 0));
  const line = v => `- «${v.title}» | views ${v.views}${v.early48 != null ? ` | first48h ${v.early48}` : ''}${v.avgViewPct ? ` | watched ${Math.round(v.avgViewPct)}%` : ''} | ${v.durationSec}s | score ${v.score} | ${WEEKDAYS_AR[v.weekday]} ${v.hour}:00`;
  const best = insights.slots.best.map(b => `${WEEKDAYS_AR[b.weekday]} ${b.from}:00–${b.to}:00 (lift ${b.lift ?? '?'}, n=${b.n}, ${b.basis})`).join('; ');
  const lg = insights.lang === 'es' ? 'Spanish' : 'Arabic (Egyptian dialect)';
  return [
    { role: 'system', content: `You are a YouTube Shorts growth strategist for a faceless science-explainer channel. Analyse real channel data and give specific, data-backed advice. Write all advice in simple Arabic (Moroccan/Egyptian-friendly, no jargon). Video topics, titles and hooks must be in the channel's content language: ${lg}. Never invent numbers. Reply with ONE JSON object only:
{"summary":"2-3 sentences","whatWorks":["..."],"avoid":["..."],"nextVideos":[{"topic":"why/how question","title":"YouTube title ≤ 70 chars","hook":"first sentence","length":30,"why":"which data point supports it"}],"audienceQuestions":[{"question":"what viewers ask","idea":"video topic answering it"}],"weekPlan":[{"day":"weekday name in Arabic","topic":"..."}],"experiments":["one A/B idea per line"],"titleTips":["..."]}
Give 5 nextVideos, up to 5 audienceQuestions, a 5-item weekPlan, 3 experiments, 3 titleTips.` },
    { role: 'user', content: `Channel: ${data.channel.title} · ${data.channel.subs} subscribers · ${data.channel.videos} videos · country ${data.channel.country || '?'}
Cadence: ${insights.cadence.perWeek}/week, last upload ${insights.cadence.daysSinceLast} days ago. Engagement ${insights.engagement}%.
Best publishing slots (local time ${data.tz}): ${best}. Confidence: ${insights.slots.confidence}.
Length buckets: ${insights.buckets.map(b => `${b.label}: n=${b.n}, score ${b.avgScore}, watched ${b.avgRetention ?? '?'}%`).join(' | ')}
Audience: countries ${(data.audience.countries || []).map(c => c.code + ':' + c.views).join(', ') || '?'}; traffic ${(data.audience.traffic || []).map(t => t.type + ':' + t.views).join(', ') || '?'}; age/gender ${(data.audience.ageGender || []).map(a => `${a.age} ${a.gender} ${a.pct}%`).join(', ') || '?'}
Videos (best first, score = views vs channel median):
${vids.slice(0, 15).map(line).join('\n') || '(no videos yet)'}
${vids.length > 15 ? 'Weakest:\n' + vids.slice(-4).map(line).join('\n') : ''}
Viewer comments (sample):
${data.comments.slice(0, 40).map(c => `- ${c.text.replace(/\s+/g, ' ').slice(0, 160)}`).join('\n') || '(none)'}
Trending Shorts in the niche «${data.nicheQuery || '?'}» (last 30 days, other channels):
${data.trending.map(t => `- «${t.title}» · ${t.views} views · ${t.channel}`).join('\n') || '(none)'}` },
  ];
}

export function titleIdeasMessages({ p, report }) {
  const winners = report?.insights?.top?.map(v => `«${v.title}» (score ${v.score})`).join('\n') || '(no channel data)';
  const lg = p.lang === 'es' ? 'Spanish' : 'Arabic (Egyptian dialect)';
  return [
    { role: 'system', content: `You write high-CTR YouTube Shorts titles in ${lg} for a science-explainer channel. Use the channel's winning patterns. Max 70 characters, curiosity gap, no clickbait lies, no hashtags. Reply with ONE JSON object only: {"titles":["...","...","...","...","..."]}` },
    { role: 'user', content: `Script:\n${p.script?.text || p.topic}\n\nCurrent title: ${p.publish?.title || p.script?.title || ''}\n\nThe channel's best titles:\n${winners}` },
  ];
}
