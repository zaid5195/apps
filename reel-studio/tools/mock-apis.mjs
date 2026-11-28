// Offline mocks for FreeLLMAPI (OpenAI-compatible), ElevenLabs and Deepgram on :4399.
// Run: node tools/mock-apis.mjs   then start the server with
//   LLM_BASE_URL=http://127.0.0.1:4399/v1 ELEVENLABS_BASE_URL=http://127.0.0.1:4399 DEEPGRAM_BASE_URL=http://127.0.0.1:4399
import http from 'node:http';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = Number(process.env.MOCK_PORT || 4399);
const ffmpeg = (() => { if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH; try { return createRequire(import.meta.url)('ffmpeg-static') || 'ffmpeg'; } catch { return 'ffmpeg'; } })();
const tts = new Map(); // sha1(audio) → words
export const stats = { chat: 0, tts: 0, listen: 0, scribe: 0, voices: 0 };

// ---------------------------------------------------------------- LLM
const POOL = [
  'الجسم فيه مليارات من cells شغالة طول الوقت.',
  'كل خلية بتاخد oxygen وتطلع طاقة.',
  'والطاقة دي بتتنقل في الدم بسرعة رهيبة.',
  'المخ بيبعت إشارات كهربا للعضلات في أجزاء من الثانية.',
  'ولو حاجة وقفت، الجسم بيعوضها بسرعة.',
  'العلما قاسوا ده بأجهزة دقيقة جدا.',
  'والنتيجة إن العملية دي بتتكرر آلاف المرات.',
  'وده بيحصل من غير ما تحس بأي حاجة.',
];
function mockScript(topic, words) {
  const hook = `${topic}… بيحصل جواك كل يوم من غير ما تاخد بالك.`;
  const analogy = 'تخيلها زي محطة مترو زحمة الصبح، كل واحد عارف طريقه.';
  const recap = 'يعني الموضوع كله فريق شغال في صمت.';
  const lines = [hook, 'عارف ليه؟', 'السر في cells صغيرة شغالة زي فريق.'];
  const count = () => [...lines, analogy, recap].join(' ').split(/\s+/).length;
  let k = 0;
  while (count() < words - 4 && k < POOL.length * 3) lines.push(POOL[k++ % POOL.length]);
  if (words <= 30) { lines.length = 2; lines.push('السر في cells شغالة زي فريق.'); return { lines: [...lines, 'زي مترو الصبح.', 'يعني شغل جماعي.'] }; }
  return { lines: [...lines, analogy, recap] };
}
const POOL_ES = [
  'Tu cuerpo tiene miles de millones de células trabajando sin parar.',
  'Cada célula toma oxígeno y lo convierte en energía.',
  'Esa energía viaja por la sangre a toda velocidad.',
  'El cerebro manda señales eléctricas en milésimas de segundo.',
  'Y si algo falla, el cuerpo lo compensa rápido.',
  'Los científicos lo midieron con aparatos muy precisos.',
];
function scriptAnswerEs(topic, words) {
  const lines = [`${topic}… pasa dentro de ti todos los días y ni lo notas.`, '¿Sabes por qué?', 'El secreto está en células que trabajan en equipo.'];
  const analogy = 'Es como el metro en hora punta: cada uno sabe a dónde va.';
  const recap = 'O sea, todo es trabajo en equipo.';
  if (words <= 32) return [lines[0], lines[1], 'Hay células trabajando en equipo.', 'Como el metro en hora punta.', 'O sea, trabajo en equipo.'];
  let k = 0;
  while ([...lines, analogy, recap].join(' ').split(/\s+/).length < words - 6 && k < 18) lines.push(POOL_ES[k++ % POOL_ES.length]);
  return [...lines, analogy, recap];
}
function scriptAnswer(user) {
  if (/Language: Español/.test(user)) {
    const topic = (user.match(/Topic:\s*(.+)/) || [, 'el tema'])[1].trim();
    const words = +(user.match(/about (\d+) spoken words/) || [, 28])[1];
    return `<think>Spanish script…</think>\n**TITLE:** ¿Por qué ${topic.replace(/[¿?]/g, '')}?\n**SCRIPT:**\n${scriptAnswerEs(topic, words).join('\n')}\n**SOURCES:**\n- OpenStax Biology 2e — https://openstax.org/details/books/biology-2e`;
  }
  const topic = (user.match(/Topic:\s*(.+)/) || [, 'الموضوع'])[1].trim();
  const words = +(user.match(/about (\d+) spoken words/) || [, 26])[1];
  const { lines } = mockScript(topic, words);
  return `<think>The user wants an Egyptian script about ${topic}. Let me plan the hook…</think>
**TITLE:** ليه ${topic}؟
**SCRIPT:**
${lines.join('\n')}
**SOURCES:**
- OpenStax Biology 2e — https://openstax.org/details/books/biology-2e
- NIH MedlinePlus — https://medlineplus.gov`;
}
function parseWords(user) {
  return [...user.matchAll(/(\d+):(\S+?)@([\d.]+)/g)].map(m => ({ i: +m[1], text: m[2], t: +m[3] }));
}
const TEMPLATE_CYCLE = [
  { type: 'concept', template: 'zoom', items: [['الجسم', 'person'], ['الخلية', 'cell'], ['DNA', 'dna']] },
  { type: 'process', template: 'flow', items: [['oxygen', 'oxygen'], ['الدم', 'blood'], ['طاقة', 'battery']] },
  { type: 'stat', template: 'meter', value: 72, max: 100, unit: '%', items: [['كفاءة', 'heart']] },
  { type: 'concept', template: 'body', organ: 'heart', items: [['القلب', 'heart']] },
  { type: 'compare', template: 'cards', items: [['قبل', 'clock'], ['بعد', 'bolt']] },
  { type: 'process', template: 'cycle', items: [['شهيق', 'lungs'], ['دم', 'blood'], ['خلايا', 'cell'], ['زفير', 'wind']] },
  { type: 'stat', template: 'chart', unit: 'مرة', items: [['دقيقة', 'clock', 70], ['ساعة', 'clock', 4200], ['يوم', 'sun', 100000]] },
  { type: 'concept', template: 'layers', items: [['جلد', 'skin'], ['عضلات', 'muscle'], ['عظم', 'bone']] },
  { type: 'process', template: 'timeline', items: [['اكتشاف', 'microscope', 1665], ['تجارب', 'flask', 1850], ['اليوم', 'chip', 2024]] },
];
const ES_LABEL = { 'الجسم': 'Cuerpo', 'الخلية': 'Célula', 'الدم': 'Sangre', 'طاقة': 'Energía', 'كفاءة': 'Eficiencia', 'القلب': 'Corazón', 'قبل': 'Antes', 'بعد': 'Después', 'شهيق': 'Inhalar', 'دم': 'Sangre', 'خلايا': 'Células', 'زفير': 'Exhalar', 'دقيقة': 'Minuto', 'ساعة': 'Hora', 'يوم': 'Día', 'جلد': 'Piel', 'عضلات': 'Músculo', 'عظم': 'Hueso', 'اكتشاف': 'Hallazgo', 'تجارب': 'Pruebas', 'اليوم': 'Hoy' };
function storyboardAnswer(user) {
  const w = parseWords(user);
  const n = w.length;
  const dur = +(user.match(/Duration:\s*([\d.]+)/) || [, w[n - 1]?.t || 10])[1];
  const qi = w.findIndex(x => x.text.startsWith('عارف') || /^¿?sabes$/i.test(x.text));
  const es = w.some(x => /^¿?sabes$/i.test(x.text));
  const scenes = [{ type: 'intro', at: 0, template: 'hero', title: es ? '¿Por qué pasa?' : 'ليه بيحصل كده؟', icon: 'heart' }];
  if (qi > 0) scenes.push({ type: 'question', at: qi, template: 'ask' });
  const startAt = qi > 0 ? qi + 2 : 2;
  const rest = Math.max(1, Math.round((dur - (w[startAt]?.t || 0)) / 3.2));
  for (let k = 0; k < rest; k++) {
    const at = Math.min(n - 1, startAt + Math.floor((k * (n - startAt)) / rest));
    const tpl = TEMPLATE_CYCLE[k % TEMPLATE_CYCLE.length];
    const span = Math.max(1, Math.floor((n - startAt) / rest));
    scenes.push({ ...tpl, at, items: tpl.items.map(([label, icon, value], j) => ({ label: es ? (ES_LABEL[label] || label) : label, icon, value, at: at + Math.floor((j * span) / tpl.items.length) })) });
  }
  scenes[scenes.length - 1] = { type: 'recap', at: scenes[scenes.length - 1].at, template: 'checklist', items: es ? [{ label: 'Trabajo en equipo', icon: 'people' }, { label: 'Energía constante', icon: 'bolt' }] : [{ label: 'فريق شغال', icon: 'people' }, { label: 'طاقة مستمرة', icon: 'bolt' }] };
  scenes.push({ type: 'concept', at: n + 40, template: 'zoom' }); // deliberately invalid → repair drops/clamps it
  const accents = [[0, 'accent', true], [qi > 0 ? qi : 1, 'accent2'], [Math.min(n - 1, startAt + 1), 'success'], [Math.floor(n / 2), 'accent']];
  return '```json\n' + JSON.stringify({ scenes, accents }) + '\n```';
}
function reviewAnswer(user) {
  const m = user.match(/Storyboard:\n([\s\S]+)$/);
  const sb = JSON.parse(m[1]);
  sb.scenes.forEach(s => { if (!s.icon && s.items?.[0]?.icon) s.icon = s.items[0].icon; });
  return JSON.stringify(sb);
}
function chat(req, res, body) {
  stats.chat++;
  if (body.model === 'busy-model') return json(res, 503, [{ error: { code: 503, message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.', status: 'UNAVAILABLE' } }]);
  if (body.model === 'flaky-model' && (stats.flaky = (stats.flaky || 0) + 1) <= 2) return json(res, 503, [{ error: { code: 503, message: 'This model is currently experiencing high demand.', status: 'UNAVAILABLE' } }]);
  if (body.model === 'retired-model') return json(res, 404, [{ error: { code: 404, message: 'This model models/retired-model is no longer available to new users. Please update your code to use models/mock-flash-latest for the latest features and improvements.', status: 'NOT_FOUND' } }]);
  if (req.headers.authorization === 'Bearer bad-key') return json(res, 400, [{ error: { code: 400, message: 'Missing or invalid Authorization header.', status: 'INVALID_ARGUMENT' } }]);
  const sys = body.messages.find(m => m.role === 'system')?.content || '';
  const user = [...body.messages].reverse().find(m => m.role === 'user')?.content || '';
  let answer;
  if (/growth strategist/.test(sys)) answer = JSON.stringify({ summary: 'الفيديوهات اللي كتنشر الخميس والجمعة فالليل كتجيب 3 مرات أكثر من العادي.', whatWorks: ['العناوين اللي فيها «ليه»', 'الطول بين 25 و 40 ثانية'], avoid: ['النشر الصباح بكري'], nextVideos: [{ topic: 'ليه بنحلم؟', title: 'ليه بنحلم كل ليلة؟ 🤯', hook: 'كل ليلة مخك بيعمل فيلم من غير ما تطلب.', length: 30, why: 'أكثر سؤال فالتعليقات' }, { topic: 'ليه السما زرقا؟', title: 'السما مش زرقا أصلاً!', hook: 'لون السما خدعة من الضوء.', length: 30, why: 'سؤال المتابعين' }], audienceQuestions: [{ question: 'ليه بنحلم؟', idea: 'ليه بنحلم كل ليلة؟' }], weekPlan: [{ day: 'الخميس', topic: 'ليه بنحلم؟' }, { day: 'الجمعة', topic: 'ليه السما زرقا؟' }, { day: 'الأربعاء', topic: 'إزاي القلب بيشتغل لوحده؟' }], experiments: ['جرّب عنوان سؤال مقابل عنوان معلومة'], titleTips: ['ابدأ بـ «ليه»'] });
  else if (/high-CTR YouTube Shorts titles/.test(sys)) answer = JSON.stringify({ titles: ['ليه بنتاوب لما نشوف حد بيتاوب؟ 🤯', 'التثاؤب معدي… والعلم عنده السبب', 'عمرك سألت ليه التثاؤب بينتقل؟', 'السر الغريب ورا التثاؤب', 'مخك بيقلّد غيرك من غير ما تحس'] });
  else if (/producer of a viral/.test(sys)) answer = JSON.stringify({ ideas: Array.from({ length: 10 }, (_, i) => ({ topic: /Spanish/.test(sys) ? `¿Por qué pasa la cosa ${i + 1}?` : `ليه بيحصل الموضوع رقم ${i + 1}؟`, hook: 'hook ' + (i + 1) })) });
  else if (/social-media captions/.test(sys)) answer = '```json\n' + JSON.stringify({ caption: /Spanish/.test(sys) ? '¿Sabías esto? 👀\nTe lo explico en 30 segundos.\n¿Qué tema sigue?' : 'كنت عارف المعلومة دي؟ 👀\nشرحناها في أقل من دقيقة\nقولّي الموضوع الجاي يكون عن إيه؟', hashtags: ['#science', 'علوم', '#عارف_ليه', '#facts', 'learn on tiktok'] }) + '\n```';
  else if (/head writer/.test(sys)) answer = /must have about/.test(user) ? scriptAnswer(body.messages.find(m => m.role === 'user').content) : scriptAnswer(user);
  else if (/reviewer/.test(sys)) answer = reviewAnswer(user);
  else if (/motion designer/.test(sys)) answer = storyboardAnswer(user);
  else answer = 'OK';
  if (!body.stream) return json(res, 200, { id: 'mock', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: answer }, finish_reason: 'stop' }] });
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  const chunks = answer.match(/[\s\S]{1,12}/g) || [];
  let i = 0;
  const tick = () => {
    if (i < chunks.length) {
      res.write(`data: ${JSON.stringify({ id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: chunks[i++] } }] })}\n\n`);
      setTimeout(tick, 2);
    } else { res.write('data: [DONE]\n\n'); res.end(); }
  };
  tick();
}

// ---------------------------------------------------------------- TTS
const SR = 44100;
let lastGemini = null;
const ytSessions = new Map(), ytVideos = new Map();
// A fake channel: 24 Shorts. Thursday/Friday ~21:00 UTC uploads do clearly better — the analysis must find that.
const MOCK_NOW = Date.now();
const mockVideos = Array.from({ length: 24 }, (_, i) => {
  const hours = [8, 13, 17, 21];
  const d = new Date(MOCK_NOW - (i * 1.6 + 2.2) * 86400000);
  d.setUTCHours(hours[i % 4], 5, 0, 0);
  const wd = d.getUTCDay(), h = hours[i % 4];
  const mult = h === 21 && (wd === 4 || wd === 5) ? 3.2 : h === 21 ? 1.7 : h === 8 ? 0.6 : 1;
  const views = Math.round(2000 * mult * (1 + (i % 5) * 0.08));
  return { id: 'v' + String(i).padStart(2, '0'), title: i % 3 ? `ليه بيحصل الموضوع رقم ${i}؟` : `السر ورا الظاهرة ${i} اللي محدش بيقولها`, publishedAt: d.toISOString(), views, early: Math.round(views * 0.55), dur: 25 + (i % 4) * 15, pct: 60 + (mult > 1.5 ? 25 : 5) };
});
function analyticsReport(q) {
  const dims = q.get('dimensions') || '', filters = q.get('filters') || '';
  const out = (headers, rows) => ({ kind: 'youtubeAnalytics#resultTable', columnHeaders: headers.map(name => ({ name })), rows });
  if (dims === 'video') return out(['video', 'views', 'estimatedMinutesWatched', 'averageViewDuration', 'averageViewPercentage', 'likes', 'subscribersGained', 'shares'], mockVideos.map(v => [v.id, v.views, Math.round(v.views * v.dur / 120), Math.round(v.dur * v.pct / 100), v.pct, Math.round(v.views * 0.05), Math.round(v.views / 400), Math.round(v.views / 300)]));
  if (dims === 'day' && filters.startsWith('video==')) { const v = mockVideos.find(x => x.id === filters.slice(7)); return out(['day', 'views'], v ? [[v.publishedAt.slice(0, 10), Math.round(v.early * 0.6)], ['next', Math.round(v.early * 0.4)]] : []); }
  if (dims === 'day') return out(['day', 'views'], Array.from({ length: 90 }, (_, k) => { const d = new Date(MOCK_NOW - k * 86400000); const wd = d.getUTCDay(); return [d.toISOString().slice(0, 10), 800 + (wd === 5 ? 500 : wd === 4 ? 350 : wd === 1 ? -200 : 0)]; }));
  if (dims === 'country') return out(['country', 'views'], [['MA', 21000], ['EG', 9000], ['SA', 6000], ['DZ', 4000]]);
  if (dims === 'insightTrafficSourceType') return out(['insightTrafficSourceType', 'views'], [['SHORTS', 30000], ['YT_SEARCH', 5000], ['SUBSCRIBER', 3000], ['EXT_URL', 500]]);
  if (dims === 'ageGroup,gender') return out(['ageGroup', 'gender', 'viewerPercentage'], [['age18-24', 'male', 38.5], ['age25-34', 'male', 22.1], ['age18-24', 'female', 14.2], ['age13-17', 'male', 9.3]]);
  return out([], []);
} // word timings of the last Gemini TTS answer (tests compare the estimate against it)
function synthSpeech(text, SR = 44100) {
  // One "syllable babble" burst per word; timings per character.
  const chars = [...text];
  const starts = [], ends = [];
  const segs = [];
  let t = 0.15;
  let i = 0;
  while (i < chars.length) {
    if (/\s/.test(chars[i])) { starts.push(t); ends.push(t + 0.04); t += 0.04; i++; continue; }
    let j = i;
    while (j < chars.length && !/\s/.test(chars[j])) j++;
    const word = chars.slice(i, j);
    const letters = word.filter(c => /[\p{L}\p{N}]/u.test(c)).length || 1;
    const dur = 0.09 + letters * 0.055;
    segs.push([t, t + dur]);
    word.forEach((c, k) => { starts.push(t + (dur * k) / word.length); ends.push(t + (dur * (k + 1)) / word.length); });
    t += dur;
    if (/[.!?؟،,…]$/.test(word.join(''))) t += 0.22;
    i = j;
  }
  t += 0.2;
  const n = Math.ceil(t * SR);
  const pcm = new Float32Array(n);
  for (const [a, b] of segs) {
    const s0 = Math.floor(a * SR), s1 = Math.floor(b * SR);
    for (let s = s0; s < s1; s++) {
      const x = (s - s0) / (s1 - s0), tt = s / SR;
      const env = Math.min(1, x / 0.08) * Math.min(1, (1 - x) / 0.15);
      const f0 = 140 + 25 * Math.sin(2 * Math.PI * 3 * tt);
      let v = 0;
      for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * f0 * h * tt) / h * (1 + Math.sin(2 * Math.PI * 4.5 * tt + h));
      pcm[s] = v * 0.12 * env;
    }
  }
  return { pcm, alignment: { characters: chars, character_start_times_seconds: starts.map(v => +v.toFixed(3)), character_end_times_seconds: ends.map(v => +v.toFixed(3)) }, words: segs };
}
function encodeMp3(pcm) {
  // Written to a real file so the LAME/Xing header (encoder delay → gapless decode) is present, like real TTS mp3s.
  const dir = mkdtempSync(join(tmpdir(), 'mock-tts-'));
  const out = join(dir, 'a.mp3');
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, ['-v', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '128k', out]);
    p.on('error', reject);
    p.on('close', c => {
      try { if (c !== 0) throw new Error('ffmpeg mp3 failed'); resolve(readFileSync(out)); } catch (e) { reject(e); } finally { rmSync(dir, { recursive: true, force: true }); }
    });
    p.stdin.end(Buffer.from(pcm.buffer));
  });
}
async function speak(req, res, body) {
  stats.tts++;
  if (!req.headers['xi-api-key']) return json(res, 401, { detail: { status: 'invalid_api_key', message: 'missing xi-api-key' } });
  const { pcm, alignment } = synthSpeech(String(body.text || ''));
  const mp3 = await encodeMp3(pcm);
  const words = [];
  let cur = null;
  alignment.characters.forEach((c, i) => {
    if (/\s/.test(c)) { if (cur) words.push(cur); cur = null; return; }
    if (!cur) cur = { text: '', start: alignment.character_start_times_seconds[i] };
    cur.text += c; cur.end = alignment.character_end_times_seconds[i];
  });
  if (cur) words.push(cur);
  tts.set(createHash('sha1').update(mp3).digest('hex'), words);
  json(res, 200, { audio_base64: mp3.toString('base64'), alignment, normalized_alignment: alignment });
}
// STT spelling drift so the LCS alignment has real work to do.
const drift = w => w.replace(/[.,،؟?!…:¿¡]/g, '').replace(/á/g, 'a').replace(/é/g, 'e').replace(/[أإآ]/g, 'ا').replace(/ة$/, 'ه').replace(/ى$/, 'ي');
function transcribe(bytes) {
  const words = tts.get(createHash('sha1').update(bytes).digest('hex'));
  if (!words) return [{ text: 'كلام', start: 0.2, end: 0.6 }, { text: 'مش', start: 0.7, end: 0.9 }, { text: 'معروف', start: 1.0, end: 1.5 }];
  const out = [];
  words.forEach((w, i) => {
    // merge every 7th pair into one word (STT often glues words), keep timing span
    if (i % 7 === 3 && words[i + 1]) { out.push({ text: drift(w.text) + drift(words[i + 1].text), start: w.start, end: words[i + 1].end, _skip: true }); return; }
    if (i % 7 === 4 && out[out.length - 1]?._skip) return;
    out.push({ text: drift(w.text), start: +(w.start + 0.01).toFixed(3), end: w.end });
  });
  return out.map(({ _skip, ...w }) => w);
}

// ---------------------------------------------------------------- server
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
async function readBody(req) { const c = []; for await (const d of req) c.push(d); return Buffer.concat(c); }

export function startMock(port = PORT) {
  const server = http.createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', '*');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const url = new URL(req.url, 'http://x');
    try {
      const raw = await readBody(req);
      if (url.pathname === '/v1/chat/completions' && req.method === 'POST') return chat(req, res, JSON.parse(raw));
      const gm = url.pathname.match(/^\/v1beta\/models\/([^/:]+):generateContent$/);
      if (gm && req.method === 'POST') {
        stats.gemini = (stats.gemini || 0) + 1;
        if (!req.headers['x-goog-api-key']) return json(res, 403, { error: { code: 403, message: 'API key not valid', status: 'PERMISSION_DENIED' } });
        if (gm[1] === 'retired-tts') return json(res, 404, { error: { code: 404, message: 'models/retired-tts is not found for API version v1beta', status: 'NOT_FOUND' } });
        const b = JSON.parse(raw);
        const text = b.contents[0].parts[0].text.split('\n').slice(1).join('\n'); // first line = style instruction
        const sp = synthSpeech(text, 24000);
        const words = [];
        let cur = null;
        sp.alignment.characters.forEach((c, i) => { if (/\s/.test(c)) { if (cur) words.push(cur); cur = null; return; } if (!cur) cur = { text: '', start: sp.alignment.character_start_times_seconds[i] }; cur.text += c; cur.end = sp.alignment.character_end_times_seconds[i]; });
        if (cur) words.push(cur);
        lastGemini = words;
        const pcm16 = Buffer.alloc(sp.pcm.length * 2);
        sp.pcm.forEach((v, i) => pcm16.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
        return json(res, 200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm16.toString('base64') } }] }, finishReason: 'STOP' }] });
      }
      if (url.pathname === '/v1beta/models') return json(res, 200, { models: [{ name: 'models/gemini-flash-latest' }, { name: 'models/mock-tts-2' }, { name: 'models/mock-tts' }] });
      if (url.pathname === '/mock/last-gemini-words') return json(res, 200, { words: lastGemini });
      // ---- YouTube / Google OAuth mocks
      if (url.pathname === '/o/oauth2/v2/auth') { res.writeHead(302, { location: `${url.searchParams.get('redirect_uri')}?code=mock-code&state=${url.searchParams.get('state')}` }); return res.end(); }
      if (url.pathname === '/token' && req.method === 'POST') {
        const f = new URLSearchParams(raw.toString());
        if (f.get('grant_type') === 'authorization_code' && f.get('code') !== 'mock-code') return json(res, 400, { error: 'invalid_grant' });
        if (f.get('grant_type') === 'refresh_token' && f.get('refresh_token') !== '1//mock-refresh') return json(res, 400, { error: 'invalid_grant' });
        return json(res, 200, { access_token: 'ya29.mock', expires_in: 3600, ...(f.get('grant_type') === 'authorization_code' ? { refresh_token: '1//mock-refresh' } : {}) });
      }
      if (url.pathname.startsWith('/youtube/v3/') || url.pathname.startsWith('/v2/reports')) { if (req.headers.authorization !== 'Bearer ya29.mock') return json(res, 401, { error: { message: 'bad token' } }); }
      if (url.pathname === '/youtube/v3/channels') return json(res, 200, { items: [{ id: 'UCmock', snippet: { title: 'Mock Channel', country: 'MA' }, statistics: { subscriberCount: '1530', viewCount: '91000', videoCount: '24' }, contentDetails: { relatedPlaylists: { uploads: 'UUmock' } } }] });
      if (url.pathname === '/youtube/v3/playlistItems') return json(res, 200, { items: mockVideos.map(v => ({ contentDetails: { videoId: v.id } })) });
      if (url.pathname === '/youtube/v3/videos') {
        const ids = (url.searchParams.get('id') || '').split(',');
        return json(res, 200, { items: ids.map(id => {
          const v = mockVideos.find(x => x.id === id);
          if (v) return { id, snippet: { title: v.title, publishedAt: v.publishedAt, tags: ['علوم', 'معلومة', 'عارف ليه'], channelId: 'UCmock' }, contentDetails: { duration: `PT${v.dur}S` }, statistics: { viewCount: String(v.views), likeCount: String(Math.round(v.views * 0.05)), commentCount: String(Math.round(v.views / 200)) } };
          if (id.startsWith('t')) return { id, snippet: { title: `فيديو رائج ${id}: ليه الكون بيتمدد؟`, channelId: 'UCother', channelTitle: 'قناة تانية', publishedAt: new Date(MOCK_NOW - 5 * 86400000).toISOString() }, statistics: { viewCount: String(500000 - +id.slice(1) * 40000) } };
          return null;
        }).filter(Boolean) });
      }
      if (url.pathname === '/youtube/v3/commentThreads') return json(res, 200, { items: ['ممكن فيديو عن ليه بنحلم؟', 'شرح رائع 👏', 'طيب ليه السما زرقا بالنهار وسودا بالليل؟', 'عايزين حلقة عن الثقوب السوداء', 'إزاي القلب بيشتغل من غير ما نفكر؟'].map((t, k) => ({ snippet: { topLevelComment: { snippet: { textDisplay: t, likeCount: 10 - k } } } })) });
      if (url.pathname === '/youtube/v3/search') return json(res, 200, { items: ['t01', 't02', 't03', 't04', 't05'].map(id => ({ id: { videoId: id } })) });
      if (url.pathname === '/v2/reports') return json(res, 200, analyticsReport(url.searchParams));
      if (url.pathname === '/upload/youtube/v3/videos' && req.method === 'POST') {
        if (req.headers.authorization !== 'Bearer ya29.mock') return json(res, 401, { error: { message: 'bad token' } });
        const sid = 'u' + (stats.yt = (stats.yt || 0) + 1);
        ytSessions.set(sid, { meta: JSON.parse(raw.toString()), size: +req.headers['x-upload-content-length'], got: 0 });
        res.writeHead(200, { location: `http://127.0.0.1:${PORT}/upload/youtube/v3/session/${sid}` }); return res.end();
      }
      const ys = url.pathname.match(/^\/upload\/youtube\/v3\/session\/(\w+)$/);
      if (ys && req.method === 'PUT') {
        const se = ytSessions.get(ys[1]);
        const m = String(req.headers['content-range']).match(/bytes (\d+)-(\d+)\/(\d+)/);
        if (!se || !m || +m[1] !== se.got || raw.length !== +m[2] - +m[1] + 1) return json(res, 400, { error: { message: 'bad chunk' } });
        se.got = +m[2] + 1;
        if (se.got < se.size) { res.writeHead(308, { range: `bytes=0-${se.got - 1}` }); return res.end(); }
        const vid = 'mockVid' + ys[1];
        ytVideos.set(vid, { ...se.meta, bytes: se.got });
        return json(res, 200, { id: vid, status: { privacyStatus: 'private' } });
      }
      if (url.pathname === '/upload/youtube/v3/thumbnails/set' && req.method === 'POST') { const v = ytVideos.get(url.searchParams.get('videoId')); if (v) v.thumbnailBytes = raw.length; return json(res, 200, { items: [{}] }); }
      if (url.pathname === '/mock/youtube-videos') return json(res, 200, Object.fromEntries(ytVideos));
      if (url.pathname === '/v1/models') return json(res, 200, { object: 'list', data: [{ id: 'models/text-embedding-004' }, { id: 'models/mock-flash-latest' }, { id: 'models/mock-pro' }, { id: 'auto' }, { id: 'models/busy-model' }] });
      if (url.pathname === '/v1/voices') { stats.voices++; return json(res, 200, { voices: [{ voice_id: 'mock-voice-eg', name: 'Mock Egyptian (male)', category: 'premade', labels: { accent: 'egyptian' } }, { voice_id: 'mock-voice-2', name: 'Mock Narrator', category: 'premade', labels: {} }] }); }
      const ttsM = url.pathname.match(/^\/v1\/text-to-speech\/([^/]+)\/with-timestamps$/);
      if (ttsM && req.method === 'POST') return await speak(req, res, JSON.parse(raw));
      if (url.pathname === '/v1/listen' && req.method === 'POST') {
        stats.listen++;
        if (!/^Token /.test(req.headers.authorization || '')) return json(res, 401, { err_msg: 'missing token' });
        const words = transcribe(raw);
        return json(res, 200, { results: { channels: [{ alternatives: [{ transcript: words.map(w => w.text).join(' '), words: words.map(w => ({ word: w.text, punctuated_word: w.text, start: w.start, end: w.end, confidence: 0.93 })) }] }] } });
      }
      if (url.pathname === '/v1/speech-to-text' && req.method === 'POST') {
        stats.scribe++;
        // crude multipart: find the file part bytes
        const boundary = (req.headers['content-type'].match(/boundary=(.+)$/) || [])[1];
        let file = raw;
        if (boundary) {
          const parts = raw.toString('latin1').split('--' + boundary);
          const fp = parts.find(p => /name="file"/.test(p));
          if (fp) { const body = fp.slice(fp.indexOf('\r\n\r\n') + 4, fp.lastIndexOf('\r\n')); file = Buffer.from(body, 'latin1'); }
        }
        const words = transcribe(file);
        const out = [];
        words.forEach((w, i) => { if (i) out.push({ text: ' ', type: 'spacing', start: w.start, end: w.start }); out.push({ text: w.text, type: 'word', start: w.start, end: w.end }); });
        return json(res, 200, { language_code: 'ara', text: words.map(w => w.text).join(' '), words: out });
      }
      json(res, 404, { error: 'mock: unknown route ' + url.pathname });
    } catch (e) { json(res, 500, { error: String(e.message) }); }
  });
  return new Promise(r => server.listen(port, '127.0.0.1', () => { console.log(`mock APIs on http://127.0.0.1:${port}`); r(server); }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) startMock();
