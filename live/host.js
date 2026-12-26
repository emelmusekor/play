/* 반 대결 — 선생님 화면(교실 TV). 서버와 주고받는 말은 PROTOCOL 그대로예요.
 * 주소에 붙이는 것  ?demo 서버 없이 혼자 도는 시범(&s=40 초  &n=30 인원  &g=dt 게임  &u=3 단원  &auto=3 자동으로 세 판)   ?mute 소리 없음
 * 차례  1 정해 둔 것  2 도구  3 연결  4 시범  5 들어온 말  6 하늘과 땅  7 열기구  8 날아다니는 것과 큰 글자  9 화면  10 자동  11 소리  12 돌리기
 * 그림은 모두 1920x1080 자리로 그리고 화면 크기에 맞춰 한꺼번에 줄여요(DW, DH 는 그 자리로 잰 화면 크기). */
(() => {
'use strict';

// ─────────────────────────────────────────── 1. 정해 둔 것
const READY = ['dt', 'td', 'wd', 'ss']; // 대결이 되는 게임. 게임에 대결판을 붙이면 여기에 두 글자를 더해요
const REPO = { 'word-catch': 'wc', 'word-run': 'rn', 'card-battle': 'cb', 'spell-maze': 'sm', 'sentence-train': 'st', 'word-quest': 'wq', 'talk-diner': 'td', 'dice-trip': 'dt', 'word-fishing': 'fs', 'word-defense': 'wd', 'word-blocks': 'wb', 'spell-shooter': 'ss', 'sentence-breakout': 'sb', 'word-pinball': 'wp' };
const TITLE = { wc: '워드 캐치!', rn: '낱말 달리기', cb: '짝꿍 카드 배틀', sm: '스펠링 미로', st: '문장 기차', wq: '워드 퀘스트', td: '톡톡 영어 식당', dt: '주사위 영어 여행', fs: '영어 낚시터', wd: '워드 디펜스', wb: '단어 블록', ss: '스펠링 슈터', sb: '문장 벽돌깨기', wp: '핀볼 퀴즈' };
const UNIT = { // dice-trip/content.js 의 단원 제목
  4: ['How Are You?', 'This Is Kaya', 'Are You Okay?', 'Is This Your Bag?', 'Where Is My Watch?', "Let's Play Soccer", "It's Friday", 'What Time Is It?', 'What Are You Doing?', 'Do You Want Some Pizza?', 'How Much Is It?', "I'm a Pilot"],
  6: ["I'm in the Sixth Grade", 'What Would You Like to Have?', 'I Have a Runny Nose', 'When Is the Field Trip?', 'How About Turning Off the Water?', 'Do You Know Anything About Yakgwa?', 'How Often Do You Exercise?', 'Why Are You Happy?', "I'm Going to Walk the Dog", "I'm Taller Than You", 'How Can I Get to the Library?', 'What Do You Think?']
};
const PACE = { dt: 15, td: 10 }; // 한 학생이 한 문제를 맞히는 데 걸리는 초쯤. 땅이 멀어지는 빠르기에만 써요
const MEET = { guest: '손님 한 명', foe: '적 한 마리', meteor: '별똥별' }; // 게임마다 있는 만남(LIVE.hit 의 종류)을 소식 한 줄에 쓸 말. 여기 없는 종류는 별만 날아가요
const AUTO = { first: 40, late: 20, next: 15, show: 10 }; // 자동일 때 초: 첫 대기실, 새 친구가 오면 적어도, 다음 판 대기실, 시상 뒤에 다음 게임을 알리는 동안
const WSURL = window.__LIVE_WS || 'wss://english-live-5pf.pages.dev/ws';
const Q = new URLSearchParams(location.search), DEMO = Q.has('demo'), MUTE = Q.has('mute');
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ─────────────────────────────────────────── 2. 도구
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), step = (v, a, b) => ease(clamp((v - a) / (b - a), 0, 1));
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k)), css = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`;
const dice = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const LS = {
  get(k, d) { for (const st of ['localStorage', 'sessionStorage']) try { const v = JSON.parse(window[st].getItem(k)); if (v != null) return v; } catch (e) {} return d; },
  set(k, v, st = 'localStorage') { try { window[st].setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const josa = (w, a, b, as = w) => { const c = w.replace(/[^가-힣\w]+$/, '').slice(-1); return as + (/[가-힣]/.test(c) ? ((c.charCodeAt(0) - 44032) % 28 ? a : b) : /[013678]/.test(c) ? a : /[2459]/.test(c) ? b : ''); }, eul = (w, as) => josa(w, '을', '를', as); // '예준을' '지우를', '예준이' '지우가'. 영어로 끝나는 이름은 조사 없이
const isCode = c => /^[A-Z0-9]{5}$/.test(c || '');

// ─────────────────────────────────────────── 지금 상태
const S = { inside: false, code: '', name: '', grade: 0, R: { ph: 'idle' }, off: 0, ps: [], sc: [], fin: null, view: '', pick: false, all: 0, lead: 0 };
const srv = () => Date.now() + S.off;
const B = new Map(); // 번호 → 열기구

// ─────────────────────────────────────────── 3. 연결
const net = { ws: null, tok: '', pin: '', ok: false, want: false, tries: 0, seen: 0, asked: 0, timer: 0, slow: 0 };
function dial() {
  clearTimeout(net.timer); let ws;
  try { ws = net.ws = new WebSocket(WSURL + '?c=' + S.code); } catch (e) { return lost(); }
  net.seen = Date.now(); setTimeout(() => { if (ws.readyState === 0) try { ws.close(); } catch (e) {} }, 8000); // 대답 없이 매달리는 인터넷에서는 끊고 알린다
  ws.onopen = () => ws.send(JSON.stringify(net.tok ? { t: 'hi', role: 'h', tok: net.tok } : { t: 'hi', role: 'h', pin: net.pin }));
  ws.onmessage = e => { if (ws !== net.ws) return; net.seen = Date.now(); if (e.data === 'q') return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } take(m); };
  ws.onclose = () => { if (ws === net.ws) { net.ws = null; lost(); } };
}
function lost() { // 들어온 적이 있으면 저절로 다시 잇고, 처음이면 알려 준다
  if (!net.want) return;
  if (!net.ok) return loginFail('대결 서버에 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.');
  $('lost').classList.add('on'); clearTimeout(net.timer); net.timer = setTimeout(dial, Math.min(8000, 400 * 2 ** net.tries++));
}
function hangUp() { net.want = net.ok = false; clearTimeout(net.timer); clearTimeout(net.slow); const w = net.ws; net.ws = null; if (w) try { w.close(); } catch (e) {} $('lost').classList.remove('on'); }
setInterval(() => { // 대결 중에는 4초 조용하면 불러 보고, 10초 조용하면 새로 잇는다
  const w = net.ws; if (!w || !w.readyState) return; const hot = S.R && (S.R.ph === 'count' || S.R.ph === 'play'), q = Date.now() - net.seen;
  if (w.readyState > 1 || q > (hot ? 10000 : 45000)) { net.ws = null; try { w.close(); } catch (e) {} return lost(); }
  if (q > (hot ? 4000 : 18000) && Date.now() - net.asked > (hot ? 3000 : 18000)) { net.asked = Date.now(); w.send('p'); }
}, 1000);
addEventListener('online', () => { if (net.want && net.ok && !net.ws) { net.tries = 0; dial(); } });
const send = o => { if (demo) demo.take(o); else if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(o)); };
function enterClass(code, cred) { hangUp(); S.code = code; net.tok = cred.tok || ''; net.pin = cred.pin || ''; net.want = true; net.tries = 0; net.slow = setTimeout(() => { if (!net.ok) { hangUp(); loginFail('서버가 대답하지 않아요. 다시 눌러 주세요.'); } }, 40000); dial(); }

// ─────────────────────────────────────────── 4. 시범(?demo): 서버와 똑같은 말을 이 안에서 만들어 보낸다
const demo = DEMO && (() => {
  const names = '민수 지우 서연 도윤 하은 시우 예준 수아 지호 서준 유나 현우 채원 건우 소율 은우 다은 준서 아린 우진 나은 태윤 지안 하준 서윤 이준 지민 유준 하윤 민재 지유 주원 서아 선우 연우 시윤 예은 승우'.split(' ');
  const N = clamp(+Q.get('n') || 24, 1, names.length), sec = clamp(+Q.get('s') || 60, 10, 600), rnd = Math.random, one = l => l[rnd() * l.length | 0];
  let R = { ph: 'idle', rn: 0, w0: 0, nx: 0 }, P = [], T = [], lead = 0, all0 = 0, hands = false, beat = 0, met = 0, thrown = 0;
  const say = m => take(JSON.parse(JSON.stringify(m))), later = (f, ms) => T.push(setTimeout(f, ms)), quiet = () => { T.forEach(clearTimeout); T = []; };
  const room = () => say({ t: 'room', now: Date.now(), h: 1, nm: '4학년 3반', ...R }), list = () => say({ t: 'ps', l: P.map(p => [p.n, p.k, 1, p.on, p.g, p.sc, p.x, 1]) }), alone = (f, ms) => later(() => { if (!hands) f(); }, ms); // alone: 아무도 손대지 않았을 때만 저절로
  const fresh = p => Object.assign(p, { sc: 0, ok: 0, st: 0, mx: 0, wb: 0, thr: 0, mid: 0, imm: 0, pos: 0, x: '', next: rnd() * 2 });
  const order = () => P.slice().sort((a, b) => b.sc - a.sc || b.ok - a.ok || a.n - b.n);
  function come() { // 한 명씩 들어온다
    const gap = Math.min(420, 9000 / N), all = names.slice(0, N).map((k, i) => [i + 1, k]).sort(() => rnd() - .5);
    all.forEach(([n, k], i) => setTimeout(() => { P.push(fresh({ n, k, on: 1, g: R.ph === 'idle' ? 'wait' : R.g, skill: .52 + rnd() * .43, pace: .7 + rnd() * .6, wave: rnd() * 6 })); list(); if (rnd() < .5) setTimeout(() => say({ t: 'ev', k: 'tap', a: n }), 3200 + rnd() * 2500); }, 900 + (i + rnd() * .6) * gap));
    return 900 + N * gap;
  }
  function open(g, gr, u, s, w, nx) {
    quiet(); R = { ph: 'lobby', g, gr, u, s, seed: 1 + (rnd() * 2e9 | 0), rn: R.rn + 1, w0: w ? Date.now() + w * 1000 : 0, nx: nx || 0 }; lead = 0; P.forEach(fresh); const rn = R.rn;
    P.forEach(p => { if (p.g === g) return; p.on = 0; setTimeout(() => { if (R.rn !== rn) return; p.on = 1; p.g = g; list(); }, 500 + rnd() * 2600); }); room(); list();
    for (let i = 0; i < 14; i++) later(() => { const p = one(P.filter(p => p.on)); if (p) say({ t: 'ev', k: 'tap', a: p.n }); }, 2600 + i * 620 + rnd() * 400);
    alone(start, 8000);
  }
  function start() { quiet(); P.forEach(fresh); R.ph = 'count'; R.w0 = 0; R.t0 = Date.now() + 4500; R.t1 = R.t0 + R.s * 1000; lead = 0; room(); list(); beat = 0; later(tick, 200); }
  function answer(p, t) {
    const good = rnd() < clamp(p.skill + .16 * Math.sin(t * 7 + p.wave), .2, .97), dt = R.g === 'dt';
    if (dt) { const k = 1 + (rnd() * 6 | 0); p.pos = (p.pos + k) % 28; p.x = [one(R.gr === 6 ? ['robo', 'astro', 'alien', 'cat', 'ufo'] : ['bear', 'rabbit', 'fox', 'hedge', 'squirrel', 'owl']).toString(), 'none', p.pos, k].join(); if (p.skin) p.x = p.x.replace(/^\w+/, p.skin); else p.skin = p.x.split(',')[0]; say({ t: 'x', n: p.n, d: p.x }); }
    if (!good) { p.st = 0; if (!dt && Date.now() - met > 2600 && rnd() < .4) { met = Date.now(); const o = order(), q = one(o.slice(o.length >> 1)); if (q && q !== p) say({ t: 'ev', k: 'guest', a: p.n, b: q.n, v: 1 }); } return; }
    p.ok++; p.mx = Math.max(p.mx, ++p.st); p.sc += dt ? 1 + (rnd() * 3 | 0) : 10 + Math.min(p.st, 5) * 2;
    if (p.st % 3 === 0 && p.wb < 2) p.wb++; if (p.st % 5 === 0) say({ t: 'ev', k: 'st', a: p.n, v: p.st });
    if (R.g === 'fs' && Date.now() - met > 6000 && rnd() < .3) { met = Date.now(); say({ t: 'ev', k: 'claim', a: p.n, v: one(['고래', '황금 잉어', '문어']) }); }
    if (dt && Date.now() - met > 1500 && rnd() < .3) { met = Date.now(); const q = one(P); if (q !== p) { const v = q.sc > p.sc ? -1 : 1; p.sc++; q.sc = Math.max(0, q.sc + v); say({ t: 'ev', k: 'bump', a: p.n, b: q.n, v }); } }
  }
  function tick() {
    const now = Date.now(), t = (now - R.t0) / (R.t1 - R.t0); later(tick, 200);
    if (t >= 0 && t < 1) {
      for (const p of P) {
        if (!p.on) continue; if ((p.next -= .2) <= 0) { answer(p, t); p.next = R.s / 24 * p.pace * (.6 + rnd() * .8); }
        if (p.wb && now - thrown > 1500 && rnd() < .06) { const o = order(), i = o.indexOf(p), q = i ? o.slice(0, i).reverse().find(q => q.imm < now) : o[1]; if (q) { thrown = now; p.wb--; p.thr++; q.imm = now + 9000; say({ t: 'ev', k: 'splash', a: p.n, b: q.n }); } }
      }
      if (t > .33 && !P[0].mid) order().forEach((p, i) => { p.mid = i + 1; });
    }
    if (++beat % 2 === 0 && t >= 0) { const o = order(); say({ t: 'sc', l: o.map(p => [p.n, p.sc, p.ok, p.st]) }); if (o[0] && o[0].sc && o[0].n !== lead) { lead = o[0].n; say({ t: 'ev', k: 'lead', a: lead }); } }
    if (now > R.t1 + 1500) finish();
  }
  function finish() {
    quiet(); const o = order(), all = o.reduce((a, p) => a + p.ok, 0), aw = [], used = new Set(), prev = all0;
    const give = (k, f, min) => { const c = o.slice(3).filter(p => !used.has(p)).map((p, i) => [p, f(p, o.indexOf(p) + 1)]).filter(x => x[1] >= min).sort((a, b) => b[1] - a[1])[0]; if (c) { used.add(c[0]); aw.push([k, c[0].n, c[0].k, c[1]]); } };
    give('climb', (p, r) => p.mid - r, 2); give('streak', p => p.mx, 4); give('splash', p => p.thr, 2); give('right', p => p.ok, 5);
    all0 = all; R.ph = 'end'; say({ t: 'fin', l: o.map(p => [p.n, p.k, p.sc, p.ok, p.mx]), aw: aw.slice(0, 3), all, prev }); room();
    alone(() => open(R.g, R.gr, R.u, R.s), 15000);
  }
  return {
    hands: () => { hands = true; },
    go() {
      take({ t: 'auth', ok: 1, tok: '', name: '4학년 3반', grade: 4 }); room(); list(); const ms = come() + 2500, g = TITLE[Q.get('g')] ? Q.get('g') : 'td', u = clamp(+Q.get('u') || 3, 1, 12);
      alone(() => Q.has('auto') ? autoStart({ gs: [g, ...READY.filter(x => x !== g)], gr: 4, u, s: sec, n: clamp(+Q.get('auto') || 0, 0, 9) }) : open(g, 4, u, sec), ms);
    },
    take(m) {
      hands = true;
      if (m.t === 'open') { if (R.ph !== 'count' && R.ph !== 'play') open(m.g, m.gr, m.u, Q.has('s') ? sec : m.s, m.w, m.nx); }
      else if (m.t === 'wait') { if (R.ph === 'lobby') { R.w0 = m.w ? Date.now() + m.w * 1000 : 0; room(); } }
      else if (m.t === 'start') { if (R.ph === 'lobby') start(); }
      else if (m.t === 'stop') { if (R.ph === 'count' && Date.now() < R.t0) { quiet(); R.ph = 'lobby'; R.t0 = R.t1 = R.w0 = 0; room(); } else if (R.ph === 'count') { R.t1 = Math.min(R.t1, Date.now()); R.ph = 'play'; room(); } }
      else if (m.t === 'close') { if (R.ph === 'count') return; quiet(); R = { ph: 'idle', rn: R.rn, w0: 0, nx: 0 }; P.forEach(p => { p.on = 1; p.g = 'wait'; }); room(); list(); }
      else if (m.t === 'kick') { P = P.filter(p => p.n !== m.n); list(); }
    }
  };
})();

// ─────────────────────────────────────────── 5. 들어온 말
function take(m) {
  switch (m.t) {
    case 'auth': return onAuth(m);
    case 'room': onRoom(m); break;
    case 'ps': onPs(m.l); break;
    case 'sc': onSc(m.l); break;
    case 'x': { const p = S.ps.find(p => p[0] === m.n); if (p) p[6] = m.d; break; }
    case 'ev': onEv(m); break;
    case 'fin': S.fin = m; LS.set('live_fin', { c: S.code, rn: S.R.rn, m }, 'sessionStorage'); autoAdd(m.l); return;
    case 'bye': return;
  }
  board3(m);
}
function onAuth(m) {
  clearTimeout(net.slow);
  if (!m.ok) {
    const old = net.tok && m.why === 'pin'; hangUp(); S.inside = false; if (!old) return loginFail(m.msg || '반 코드와 PIN을 다시 확인해 주세요.');
    const h = LS.get('live_host', {}), was = h[S.code]; delete h[S.code]; LS.set('live_host', h); loginDraw(); return loginFail((was && was.name ? was.name + ' ' : '') + 'PIN을 한 번 더 넣어 주세요.', true); // 확인표가 오래됐다
  }
  net.ok = true; net.tries = 0; net.tok = m.tok || net.tok; net.pin = ''; $('lost').classList.remove('on');
  S.name = m.name || S.code; S.grade = +m.grade || 0; S.inside = true; S.got = false; S.off = null; loginWait(false); if (!demo && (!A || A.c !== S.code)) { const a = LS.get('live_auto', null); A = a && a.c === S.code ? a : null; }
  if (!demo) { const h = LS.get('live_host', {}); h[S.code] = { tok: net.tok, name: S.name, grade: S.grade, at: Date.now() }; LS.set('live_host', h); LS.set('live_now', S.code, 'sessionStorage'); }
}
function onRoom(m) {
  const o = m.now - Date.now(), was = S.R; S.off = S.off == null || Math.abs(o - S.off) > 3000 ? o : Math.max(S.off, o);
  S.R = m; if (was.rn !== m.rn || was.ph !== m.ph) S.pick = false;
  if (was.rn !== m.rn || (m.ph === 'lobby' && was.ph !== 'lobby') || (m.ph === 'count' && was.ph === 'lobby')) { S.all = 0; S.lead = 0; S.sc = []; for (const e of B.values()) { e.sc = e.ok = e.st = 0; e.chip = null; e.wet = 0; } board5([]); crown.n = 0; fly.length = drops.length = 0; }
  if (m.ph !== 'end') S.fin = null;
  lit(); autoRoom(m);
}
function lit() { // 끊겼거나, 학생 모드로 따라오는 화면이 아직 그 게임까지 안 열렸으면 흐리게
  const R = S.R, game = R.ph === 'lobby' || R.ph === 'count' || R.ph === 'play'; for (const e of B.values()) { e.late = e.f && game && (!e.up || e.g !== R.g) ? 1 : 0; e.on = e.up && !e.late ? 1 : 0; }
}
function onPs(l) {
  S.ps = l; S.got = true; const here = new Set(), fresh = [];
  for (const [n, k, inn, on, g, sc, , f] of l) {
    if (!inn) continue; here.add(n); let e = B.get(n); if (e && e.gone) { B.delete(n); e = null; }
    if (!e) { e = newBalloon(n, k); B.set(n, e); fresh.push(e); }
    if (e.k !== k) { e.k = k; needFont(k); } e.up = on; e.g = g; e.f = f; if (S.view !== 'play' && !(S.view === 'end' && stage.on)) e.sc = sc;
  }
  for (const e of B.values()) if (!here.has(e.n) && !e.gone && !(S.view === 'end' && (e.role || stage.F && stage.F.day))) e.gone = 1; // 시상대에 오른 친구는 화면이 꺼져도 남는다
  lit(); autoCame(l); place(fresh); lobbyText(); pickMany();
}
function onSc(l) {
  S.sc = l; let all = 0;
  for (const [n, sc, ok, st] of l) { all += ok; const e = B.get(n); if (!e) continue; if (sc > e.sc || ok > e.ok) e.flame = Math.max(e.flame, 1.15); e.sc = sc; e.ok = ok; e.st = st; }
  autoKeep(l); S.all = Math.max(S.all, all); const f = l[0], n = f && f[1] > 0 ? f[0] : 0; if (n !== S.lead) { S.lead = n; crownTo(n); }
  if (S.view === 'play') { board5(upper5(l)); place(); }
}
const fullOf = n => { const e = B.get(n) || {}, p = S.ps.find(p => p[0] === n); return e.k || (p && p[1]) || n + '번'; }, nameOf = n => shortName(fullOf(n));
const shortName = k => k.length > 7 ? k.slice(0, 6) + '…' : k;
function onEv(m) {
  const a = B.get(m.a), b = B.get(m.b);
  if (m.k === 'tap') { if (a && !a.gone) { a.hop = 1; a.flame = 1; } return; }
  if (m.k === 'lead') return snd.lead();
  if (m.k === 'st') { if (a) a.chip = { v: m.v + '연속', t: 0, s: 2.8 }; return; }
  if (m.k === 'claim') { if (a && m.v) { a.chip = { v: m.v, t: 0, s: 4.5 }; a.flame = 1.4; news([m.a, 0, eul(m.v) + ' 먼저 잡았어요'], 2); snd.lead(); } return; } // 반에 하나뿐인 것
  if (!a || !b) return;
  if (m.k === 'splash') { fly.push({ k: 'splash', a, b, t: 0, d: .85 }); news([m.a, m.b, '물풍선!'], 2); }
  else if (m.k === 'bump' && m.v < 0) { fly.push({ k: 'star', a: b, b: a, t: 0, d: .8 }); news([m.b, m.a, '별 1개']); }
  else if (m.k === 'bump') { fly.push({ k: 'star', a, b, t: 0, d: .8 }, { k: 'star', a: b, b: a, t: 0, d: .8 }); news([m.a, m.b, '하이파이브!', 1]); }
  else { fly.push(m.k === 'guest' ? { k: 'guest', a, b, t: 0, d: 1.5 } : { k: 'star', a, b, t: 0, d: .8 }); if (MEET[m.k]) news([m.a, m.b, MEET[m.k]]); }
}

/* 주사위 여행: 하늘 대신 모두의 말판을 띄운다. 대기실에서 미리 불러 두고, 3초 안에 준비됐다는 말이 없으면 하늘 그림으로 둔다 */
const W3 = { f: null, ok: false, at: 0, off: 0 };
function board3(m) { if (W3.ok && /^(room|ps|sc|x|ev)$/.test(m.t)) tell3(m); }
const tell3 = m => { try { W3.f.contentWindow.postMessage({ live: m.t === 'room' ? { ...m, off: S.off || 0 } : m }, location.origin); } catch (e) {} };
function watch3() {
  const v = S.view, want = S.R.g === 'dt' && W3.off !== S.R.rn && (v === 'lobby' || v === 'count' || v === 'play'), box = $('watch');
  if (want && !W3.f) { const f = W3.f = el('iframe'); f.src = '../../dice-trip/?watch=1'; f.title = '모두의 말판'; f.tabIndex = -1; W3.ok = false; W3.at = performance.now(); box.append(f); }
  if (W3.f && !W3.ok && v === 'play' && performance.now() - Math.max(W3.at, S.viewAt) > 3000) W3.off = S.R.rn;
  if (W3.f && !want && !(v === 'end' && performance.now() - S.viewAt < 700)) { W3.f.remove(); W3.f = null; W3.ok = false; }
  const on = W3.ok && v === 'play' && srv() > S.R.t0 + 1500; box.classList.toggle('on', on); document.body.classList.toggle('dt', on); W3.on = on ? (W3.on || performance.now()) : 0;
}
addEventListener('message', e => {
  if (e.origin !== location.origin || !W3.f || e.source !== W3.f.contentWindow || !e.data || e.data.live !== 'ready') return;
  W3.ok = true; tell3(S.R); tell3({ t: 'ps', l: S.ps }); if (S.sc.length) tell3({ t: 'sc', l: S.sc });
});

// ─────────────────────────────────────────── 6. 하늘과 땅
const cv = $('sky'), C = cv.getContext('2d', { alpha: false });
let DW = 1920, DH = 1080, U = 1, K = 1, fine = 1, art = null; // K: 그림 한 칸이 캔버스 몇 점인지
const cam = { g: 0, gv: 0, alt: 0, av: 0, noon: 0, dusk: 0, night: 0, sun: 0, hush: 0 };
function sheet(w, h, k = K) { const v = document.createElement('canvas'); v.width = Math.max(1, Math.ceil(w * k)); v.height = Math.max(1, Math.ceil(h * k)); const c = v.getContext('2d'); c.scale(k, k); c.W = w; c.H = h; return [v, c]; }
function tones(v, dusk, night) { // 같은 그림을 낮·노을·밤 세 가지 빛으로
  const mk = col => { const n = document.createElement('canvas'); n.width = v.width; n.height = v.height; const c = n.getContext('2d'); c.drawImage(v, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = col; c.fillRect(0, 0, n.width, n.height); c.globalCompositeOperation = 'destination-in'; c.drawImage(v, 0, 0); return n; };
  return { d: v, k: mk(dusk), n: mk(night) };
}
function stamp(s, x, y, w, h, a = 1) {
  const n = cam.night, k = cam.dusk;
  if (n < .995) { C.globalAlpha = a; C.drawImage(s.d, x, y, w, h); if (k > .01) { C.globalAlpha = a * k; C.drawImage(s.k, x, y, w, h); } }
  if (n > .01) { C.globalAlpha = a * n; C.drawImage(s.n, x, y, w, h); }
  C.globalAlpha = 1;
}
const poly = (c, pts, fill) => { c.beginPath(); pts.forEach(p => c.lineTo(p[0], p[1])); c.closePath(); c.fillStyle = fill; c.fill(); };
const blob = (c, x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); };
const oval = (c, x, y, a, b, fill) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fillStyle = fill; c.fill(); };

function tree(c, x, y, s, far) {
  const lo = css(blend(rgb('#3f9156'), rgb('#a9cfb4'), far)), hi = css(blend(rgb('#6cbb67'), rgb('#c4dfbd'), far));
  oval(c, x + s * .1, y, s * .5, s * .12, 'rgba(29,60,50,.18)'); c.fillStyle = '#86603a'; c.fillRect(x - s * .07, y - s * .34, s * .14, s * .34);
  blob(c, x, y - s * .72, s * .5, lo); blob(c, x - s * .09, y - s * .82, s * .36, hi);
}
function house(c, x, y, s, roof) {
  const h = s * .5; oval(c, x + s * .1, y, s * .68, s * .12, 'rgba(29,60,50,.2)');
  c.fillStyle = '#fff6e4'; c.fillRect(x - s / 2, y - h, s, h); c.fillStyle = '#e4d6bb'; c.fillRect(x + s * .2, y - h, s * .3, h);
  poly(c, [[x - s * .6, y - h], [x - s * .34, y - h - s * .42], [x + s * .4, y - h - s * .42], [x + s * .6, y - h]], roof); poly(c, [[x + s * .2, y - h], [x + s * .4, y - h - s * .42], [x + s * .6, y - h]], 'rgba(29,43,87,.2)');
  c.fillStyle = '#6fb1dc'; c.fillRect(x - s * .34, y - h * .72, s * .15, h * .34); c.fillRect(x - s * .06, y - h * .72, s * .15, h * .34); c.fillStyle = '#9a6a3c'; c.fillRect(x + s * .29, y - h * .6, s * .12, h * .6);
}
function school(c, x, y, s) { // 운동장이 있는 학교
  oval(c, x + s * .3, y + s * .72, s * 2, s * .46, '#ead7a6'); c.strokeStyle = '#fff6e0'; c.lineWidth = s * .05; c.beginPath(); c.ellipse(x + s * .3, y + s * .72, s * 1.5, s * .3, 0, 0, 7); c.stroke();
  const w = s * 3, h = s * .98; c.fillStyle = '#fff3d9'; c.fillRect(x - w / 2, y - h, w, h); c.fillStyle = '#ecd9b0'; c.fillRect(x + w * .36, y - h, w * .14, h); c.fillStyle = '#4c8fc9'; c.fillRect(x - w * .52, y - h - s * .12, w * 1.04, s * .14);
  c.fillStyle = '#fff3d9'; c.fillRect(x - s * .36, y - h - s * .5, s * .72, s * .62); poly(c, [[x - s * .46, y - h - s * .48], [x, y - h - s * .86], [x + s * .46, y - h - s * .48]], '#4c8fc9'); blob(c, x, y - h - s * .2, s * .17, '#fff'); c.strokeStyle = '#1d2b57'; c.lineWidth = s * .035; c.beginPath(); c.arc(x, y - h - s * .2, s * .17, 0, 7); c.moveTo(x, y - h - s * .3); c.lineTo(x, y - h - s * .2); c.lineTo(x + s * .08, y - h - s * .17); c.stroke();
  c.fillStyle = '#78b9e2'; for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) if (i !== 4 || r < 2) c.fillRect(x - w * .46 + i * w * .105, y - h + s * (.1 + r * .3), w * .07, s * .17);
  c.fillStyle = '#9a6a3c'; c.fillRect(x - s * .13, y - s * .3, s * .26, s * .3);
  c.strokeStyle = '#8a93ad'; c.lineWidth = s * .05; c.beginPath(); c.moveTo(x - w * .66, y + s * .1); c.lineTo(x - w * .66, y - s * 1.5); c.stroke(); poly(c, [[x - w * .66, y - s * 1.5], [x - w * .47, y - s * 1.42], [x - w * .66, y - s * 1.14]], '#ef3e36');
}
function paintRidge() { // 먼 산줄기
  const w = 2700, h = 230, [v, c] = sheet(w, h), R = dice(3);
  [['#b4d3ea', '#d5e8f3', 120, 74, .0042, 1.3], ['#93bfd6', '#c5e0e6', 160, 50, .0061, 4.1]].forEach(([top, low, base, amp, f, ph]) => {
    c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 12) c.lineTo(x, base - amp * (.5 * Math.sin(x * f + ph) + .3 * Math.sin(x * f * 2.3 + ph * 2) + .2 * Math.sin(x * f * 5.1 + ph)) + R() * 1.5); c.lineTo(w, h); c.closePath();
    const g = c.createLinearGradient(0, base - amp, 0, h); g.addColorStop(0, top); g.addColorStop(1, low); c.fillStyle = g; c.fill();
  });
  return v;
}
function paintLand() { // 하늘에서 내려다본 들판: 밭, 강, 마을, 학교, 숲
  const w = 3840, h = 520, y0 = 150, yv = 24, cx = w / 2, [v, c] = sheet(w, h), R = dice(21);
  const bend = x => 46 * ((x - cx) / cx) ** 2, X = (a, y) => cx + a * (y - yv), Y = s => y0 + (h - y0) * s ** 1.6;
  // 언덕
  [['#a8d3b0', 58, .0031, .4], ['#9ccb8d', 34, .0052, 2.2]].forEach(([col, amp, f, ph]) => { c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, y0 + bend(x) - amp * (.55 + .45 * Math.sin(x * f + ph) * Math.cos(x * f * .43 + ph))); c.lineTo(w, h); c.closePath(); c.fillStyle = col; c.fill(); });
  for (let i = 0; i < 70; i++) { const x = R() * w; tree(c, x, y0 + bend(x) + 4 - R() * 20, 9 + R() * 8, .5); }
  // 밭
  const pal = ['#b9dd7b', '#a4d169', '#93c95e', '#cbe58e', '#ecdc92', '#dfcb7c', '#84c05c', '#b0d872', '#c4e283'].map(rgb), haze = rgb('#c9e4cf'), J = 9, hedge = [];
  for (let j = 0; j < J; j++) {
    const yt = Y(j / J), yb = Y((j + 1) / J), lim = cx / (yt - yv) * 1.06; let a = -lim - R(), was = -1;
    while (a < lim) {
      const da = (.55 + R() * .75) * (1 + .5 * j / J), b = a + da; let q; do q = R() * pal.length | 0; while (q === was); was = q;
      const col = blend(pal[q], haze, .5 * (1 - j / J) ** 1.5), P = [[X(a, yt), yt], [X(b, yt), yt], [X(b, yb), yb], [X(a, yb), yb]].map(([x, y]) => [x, y + bend(x)]); P[2][1] += 3; P[3][1] += 3; P[1][0] += 1; P[2][0] += 1;
      poly(c, P, css(col));
      if (R() < .5) { c.strokeStyle = css(blend(col, rgb('#4f8f3f'), .35), .5); c.lineWidth = (yt - yv) * .012 + .5; c.beginPath(); const m = 4 + (R() * 5 | 0); for (let i = 1; i < m; i++) { const k = i / m; c.moveTo(mix(P[0][0], P[1][0], k), mix(P[0][1], P[1][1], k)); c.lineTo(mix(P[3][0], P[2][0], k), mix(P[3][1], P[2][1], k)); } c.stroke(); }
      if (j > 0 && R() < .34) { const m = 3 + (R() * 6 | 0); for (let i = 0; i < m; i++) { const x = mix(P[0][0], P[1][0], (i + .5) / m); hedge.push([x, yt + bend(x) + 2, (yt - yv) * .085 * (.8 + R() * .5), .4 * (1 - j / J)]); } }
      a = b;
    }
  }
  // 강
  const L = [], M = [], riv = (s, k) => { const y = Y(s), a = 1.05 * Math.sin(s * 5.4 + 2.3) * (.55 + .45 * s) + .35, x = X(a, y) + k * ((y - yv) * .085 + 2); return [x, y + bend(x)]; };
  for (let i = 0; i <= 46; i++) { L.push(riv(i / 46, -1)); M.unshift(riv(i / 46, 1)); }
  c.beginPath(); L.concat(M).forEach(p => c.lineTo(p[0], p[1])); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = '#efe3b4'; c.lineWidth = 7; c.stroke(); let g = c.createLinearGradient(0, y0, 0, h); g.addColorStop(0, '#d4effb'); g.addColorStop(.4, '#93d2f1'); g.addColorStop(1, '#5fb6e6'); c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineCap = 'round'; for (let i = 0; i < 26; i++) { const s = .2 + R() * .75, p = riv(s, R() * 1.2 - .6), n = (p[1] - yv) * .06; c.lineWidth = 1 + n * .09; c.beginPath(); c.moveTo(p[0] - n, p[1]); c.lineTo(p[0] + n, p[1]); c.stroke(); }
  // 마을, 학교, 숲을 멀리 있는 것부터
  const near = (x, y) => { for (const p of L.concat(M)) if (Math.abs(p[1] - y) < 26 && Math.abs(p[0] - x) < 40) return true; const i = L.findIndex(p => p[1] > y); return i > 0 && x > L[i][0] - 30 && x < M[46 - i][0] + 30; };
  const put = hedge.filter(t => !near(t[0], t[1])).map(([x, y, s, f]) => [y, () => tree(c, x, y, s, f)]), roofs = ['#e8604c', '#f0953e', '#4c8fc9', '#d9534a', '#3fa58c'];
  const town = (ax, s0, n, spread) => { for (let i = 0; i < n; i++) { const s = s0 + (R() - .5) * .2, y0 = Y(clamp(s, .05, .95)), x = X(ax + (R() - .5) * spread, y0), y = y0 + bend(x); if (near(x, y)) continue; const z = (y0 - yv) * .17; put.push([y, () => house(c, x, y, z, roofs[i % 5])]); if (R() < .6) put.push([y + 1, () => tree(c, x + z * .95, y + 1, z * .8, .1)]); } };
  town(-2.6, .3, 15, 2.2); town(3.6, .24, 10, 2); town(-7, .2, 9, 3); town(8.2, .26, 9, 2.6); town(-3.7, .62, 5, 1.4);
  { const y = Y(.42), x = X(-1.15, y); put.push([y + bend(x) + 6, () => school(c, x, y + bend(x), 34)]); }
  const wood = (ax, s0, n, sa, ss) => { for (let i = 0; i < n; i++) { const s = clamp(s0 + (R() + R() - 1) * ss, .02, .98), y0 = Y(s), x = X(ax + (R() + R() - 1) * sa, y0), y = y0 + bend(x); if (!near(x, y)) put.push([y, () => tree(c, x, y, (y0 - yv) * .13 * (.8 + R() * .5), .35 * (1 - s))]); } };
  wood(2.35, .5, 80, 1, .3); wood(-4.7, .32, 60, 1.5, .24); wood(6, .4, 70, 1.6, .3); wood(-9, .4, 60, 2, .3); wood(-2.2, .85, 26, .8, .14); wood(1.2, .12, 24, 1.6, .06);
  put.sort((a, b) => a[0] - b[0]).forEach(p => p[1]());
  return v;
}
function paintLea() { // 열기구가 내려앉는 앞쪽 풀밭
  const w = DW + 240, h = DH * .5 + 60, [v, c] = sheet(w, h), R = dice(5), top = x => 34 + 30 * ((x - w / 2) / (w / 2)) ** 2 + 5 * Math.sin(x * .006);
  c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 20) c.lineTo(x, top(x)); c.lineTo(w, h); c.closePath(); c.save(); c.clip();
  const g = c.createLinearGradient(0, 30, 0, h); g.addColorStop(0, '#b5e07a'); g.addColorStop(.35, '#93d061'); g.addColorStop(1, '#6fb84a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0, y = 40; y < h; i++) { const d = 16 + i * 13; if (i % 2) { c.beginPath(); for (let x = 0; x <= w; x += 40) c.lineTo(x, top(x) - 34 + y); for (let x = w; x >= 0; x -= 40) c.lineTo(x, top(x) - 34 + y + d); c.fillStyle = 'rgba(255,255,190,.13)'; c.fill(); } y += d; }
  c.lineCap = 'round';
  for (let i = 0; i < 260; i++) { const k = R() ** .7, y = 50 + k * (h - 50), x = R() * w, s = 3 + k * 9; c.strokeStyle = R() < .5 ? 'rgba(60,130,50,.2)' : 'rgba(225,250,150,.35)'; c.lineWidth = 1 + k * 1.6; c.beginPath(); c.moveTo(x - s * .5, y - s); c.lineTo(x, y); c.lineTo(x + s * .4, y - s * 1.2); c.stroke(); }
  for (let i = 0; i < 26; i++) { const k = R() ** .8, x = R() * w, y = 60 + k * (h - 90), s = 1.5 + k * 3.6, col = ['#fff', '#ffe066', '#ffb0ca'][i % 3]; for (let j = 0; j < 5; j++) { const X = x + (R() - .5) * s * 34, Y = y + (R() - .5) * s * 9; for (let q = 0; q < 5; q++) blob(c, X + Math.cos(q * 1.257) * s * .8, Y + Math.sin(q * 1.257) * s * .55, s * .55, col); blob(c, X, Y, s * .45, '#ffb21f'); } } // 꽃은 몇 군데 모여 핀다
  c.restore(); return v;
}
const AIR = { // [밝은 곳, 가운데, 그늘, 비치는 빛, 빛의 세기]
  day: ['#ffffff', '#f3f9ff', '#cfe4f6', '255,255,255', 1], dusk: ['#fff0dc', '#ffd3b4', '#f3a288', '255,244,214', .8], night: ['#6672bd', '#4d589f', '#39438c', '170,180,240', .42] };
function bank(c, l, [hi, mid, low, lit, z], y0, y1, floor) { // 뭉게구름 한 줄
  c.save(); c.beginPath(); for (const [x, y, r] of l) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); } if (floor) c.rect(0, floor, c.W, c.H);
  const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, hi); g.addColorStop(.5, mid); g.addColorStop(1, low); c.fillStyle = g; c.fill(); c.clip();
  for (const [x, y, r] of l) { const g = c.createRadialGradient(x - r * .3, y - r * .4, 0, x - r * .3, y - r * .4, r * 1.1); g.addColorStop(0, `rgba(${lit},${.62 * z})`); g.addColorStop(.55, `rgba(${lit},${.3 * z})`); g.addColorStop(1, `rgba(${lit},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.restore();
}
const three = f => ({ d: f(AIR.day), k: f(AIR.dusk), n: f(AIR.night) });
const paintCloud = seed => three(pal => {
  const w = 420, h = 190, [v, c] = sheet(w, h), R = dice(seed), n = 5 + (R() * 3 | 0), l = [];
  for (let i = 0; i < n; i++) { const t = (i + .5) / n, r = 30 + Math.sin(Math.PI * t) * (36 + R() * 26); l.push([46 + t * (w - 92), h - 30 - r * .55, r]); }
  c.beginPath(); c.rect(0, 0, w, h - 40); BALLOON.round(c, 0, 0, w, h - 22, 40); c.save(); c.clip(); bank(c, l, pal, 30, h - 22); c.restore(); return v;
});
const SEA = 2400;
const paintSea = seed => three(pal => { // 구름바다. 좌우가 이어진다
  const h = 430, [v, c] = sheet(SEA, h), R = dice(seed);
  [[128, 70, 24], [205, 92, 19], [300, 116, 15]].forEach(([y, r, n], k) => { const l = []; for (let i = 0; i < n; i++) { const x = (i + R() * .8) / n * SEA, q = r * (.6 + R() * .75), yy = y + (R() - .5) * r * .5; for (const s of [-SEA, 0, SEA]) if (x + s > -q && x + s < SEA + q) l.push([x + s, yy, q]); } bank(c, l, pal, y - r * 1.25, y + r * (k === 2 ? 1.9 : 1.15), y + r * .35); });
  return v;
});
const ROCK = { day: ['#9dbce3', '#7597cb', '#ffffff', '#cddff5'], dusk: ['#e79a8c', '#b46f83', '#fff1de', '#ffc3a4'], night: ['#4c5aad', '#36418a', '#b4bfee', '#7f8bcf'] };
function paintPeaks() { // 구름 위로 솟은 봉우리
  const one = ([la, lb, sa, sb], far) => {
    const w = 2300, h = 520, [v, c] = sheet(w, h), R = dice(29), haze = rgb(far);
    [[.05, .5, 270, .5], [.955, .56, 300, .5], [.285, .68, 320, .22], [.76, .8, 370, .15], [.51, 1, 430, 0]].forEach(([u, k, half, dim]) => {
      const x = u * w, top = h - 20 - (h - 50) * k, H = h - top, A = css(blend(rgb(la), haze, dim)), D = css(blend(rgb(lb), haze, dim)), side = d => { const l = [[x, top]]; for (let i = 1, t = 0; i <= 8; i++) { t += (.6 + R() * .8) / 8; l.push([x + d * half * Math.min(1.1, t) ** 1.12, top + H * Math.min(1.05, t) - (i % 2 ? H * .035 : 0)]); } l.push([x + d * half * 1.15, h]); return l; };
      const L = side(-1), M = side(1), mid = [[x, top]]; for (let i = 1; i <= 8; i++) mid.push([x + half * (.02 + .2 * i / 8) + (i % 2 ? 1 : -1) * half * .055, top + H * i / 8]);
      poly(c, [...L, [x, h]].concat(mid.slice().reverse()), A); poly(c, [...mid, ...M.slice().reverse()], D);
      for (let i = 2; i < 8; i += 2) { const a = L[i], q = mid[i]; poly(c, [[mix(a[0], q[0], .22), a[1] + H * .02], [mix(a[0], q[0], .5), a[1] - H * .09], [mix(a[0], q[0], .62), a[1] + H * .3], [mix(a[0], q[0], .3), a[1] + H * .26]], css(rgb(lb), .28)); const b = M[i]; poly(c, [[mix(q[0], b[0], .35), b[1] - H * .07], [mix(q[0], b[0], .62), b[1] + H * .02], [mix(q[0], b[0], .5), b[1] + H * .27]], css(rgb(la), .3)); }
      const cut = (l, d) => { const n = 5, a = l[0], out = []; for (let i = 0; i <= n; i++) { const t = i / n, e = d < 0 ? L : M, far = e[3], near = mid[3]; out.push([mix(far[0], near[0], t), mix(far[1], near[1], t) + (i % 2 ? H * .1 : -H * .03) * (i && i < n ? 1 : .3)]); } return out; };
      poly(c, [...L.slice(0, 4), ...cut(L, -1), ...mid.slice(0, 4).reverse()], css(blend(rgb(sa), haze, dim * .8))); poly(c, [...M.slice(0, 4), ...cut(M, 1), ...mid.slice(0, 4).reverse()], css(blend(rgb(sb), haze, dim * .8)));
    });
    const g = c.createLinearGradient(0, 150, 0, 300); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'destination-in'; c.fillStyle = g; c.fillRect(0, 0, w, h); return v; // 산기슭은 구름 속으로
  };
  return { d: one(ROCK.day, '#d6ebfb'), k: one(ROCK.dusk, '#ffc58f'), n: one(ROCK.night, '#3a3f8f') };
}
function bake() {
  art = { ridge: tones(paintRidge(), '#ffb59a', '#3a4690'), land: tones(paintLand(), '#ffbd8f', '#2f3a7c'), lea: tones(paintLea(), '#ffc79a', '#34407f'), sea: paintSea(17), peak: paintPeaks(), cloud: [4, 12, 23, 35].map(paintCloud) };
}
const clouds = (() => { const R = dice(77), l = []; for (let i = 0; i < 11; i++) l.push({ x: R() * 2300, y: R() * 1000, k: i % 4, z: .45 + (i / 11) * .75, f: R() < .5 }); return l; })();
const stars = (() => { const R = dice(8), l = []; for (let i = 0; i < 150; i++) l.push([R(), R() ** 1.2 * .8, .8 + R() * 1.9, R() * 6]); return l; })();
const TONE = { morn: ['#8fd0ff', '#bfe4ff', '#e9f7ff'].map(rgb), noon: ['#4eaef6', '#8bcbfb', '#d3eeff'].map(rgb), dusk: ['#ff9d6c', '#ffb67b', '#ffcf8a'].map(rgb), deep: ['#e8755f', '#ff9d6c', '#ffcf8a'].map(rgb), night: ['#1b2350', '#2a3170', '#3a3f8f'].map(rgb) };

function stepCam(dt) {
  const v = S.view, R = S.R, live = v === 'play', up = live || v === 'end', dur = (R.t1 - R.t0) || 1, left = live ? R.t1 - srv() : 0, p = up ? clamp(1 - left / dur, 0, 1) : 0;
  const to = (o, k, w) => { cam[o] += (k - cam[o]) * (1 - Math.exp(-dt * w)); if (Math.abs(k - cam[o]) < .0005) cam[o] = k; };
  spring(cam, 'g', 'gv', up ? 1 : 0, up ? 1.15 : 2.2, dt);
  const n = Math.max(1, S.sc.length || B.size), goal = n * (demo ? 22 : dur / 1000 / (PACE[R.g] || 10)); spring(cam, 'alt', 'av', up ? 1 - Math.exp(-1.6 * S.all / goal) : 0, up ? .8 : 2.2, dt);
  const tail = Math.min(60000, dur * .34), turn = Math.min(7000, dur * .07);
  to('noon', live ? step(p, .02, .42) : 0, 2); to('dusk', live ? step(left, tail + turn, tail) : v === 'end' ? 1 : 0, 3); to('sun', p, up ? 4 : 2); to('night', v === 'end' || (live && left <= 0) ? 1 : 0, v === 'end' || live ? 1.6 : 3);
  to('hush', live && left < 10400 ? 1 : 0, 3); cam.deep = live ? step(left, tail * .6, 0) : 0;
}
function drawSky(t) {
  const { noon, dusk, night, g, alt } = cam, hz = (mix(.47, .7, g) + .17 * step(alt, 0, .6)) * DH, sky = C.createLinearGradient(0, 0, 0, DH), low = [];
  for (let i = 0; i < 3; i++) { // 노을은 아래에서부터 번진다
    let c = blend(TONE.morn[i], TONE.noon[i], noon); c = blend(c, blend(TONE.dusk[i], TONE.deep[i], cam.deep || 0), clamp(dusk * 2 - (2 - i) * .5, 0, 1)); c = blend(c, TONE.night[i], night); low[i] = c; sky.addColorStop([0, .46, .84][i], css(c));
  }
  C.fillStyle = sky; C.fillRect(0, 0, DW, DH);
  if (night > .02) { C.fillStyle = '#fff'; for (const [x, y, r, q] of stars) { C.globalAlpha = night * (.45 + .4 * Math.sin(t * 1.7 + q)); C.beginPath(); C.arc(x * DW, y * DH, r, 0, 7); C.fill(); } C.globalAlpha = 1; }
  if (night < .98) { // 해: 왼쪽에서 떠서 오른쪽 지평선 아래로
    const p = cam.sun, up = Math.sin(Math.PI * (.1 + .945 * p)), x = mix(.075, .665, p) * DW, y = hz - up * (hz - .17 * DH), r = mix(50, 88, dusk), a = 1 - night;
    const gl = C.createRadialGradient(x, y, r * .7, x, y, r * mix(5, 7, dusk)), tint = dusk > .5 ? '255,240,178' : '255,251,220'; [[0, .85], [.12, .5], [.32, .24], [.6, .08], [1, 0]].forEach(([k, v]) => gl.addColorStop(k, `rgba(${tint},${v * a})`)); C.fillStyle = gl; C.fillRect(x - r * 7, y - r * 7, r * 14, r * 14);
    C.globalAlpha = a; blob(C, x, y, r, css(blend(rgb('#fff6c4'), rgb('#fffbe0'), dusk))); C.globalAlpha = 1;
  }
  const roll = g * 520 + alt * 1500; // 위로 오를수록 구름이 아래로 지나간다
  const up = step(alt, .36, .66), pk = step(alt, .52, .95), each = (a, b) => { for (const q of clouds) if (q.z >= a && q.z < b) { const w = 420 * q.z, span = DW + 520, x = ((q.x + t * 5 * q.z) % span + span) % span - 430, h = w * 190 / 420, y = (q.y + roll * q.z) % 1000 - 170, a = .92 * (1 - night * .5) * Math.max(up, clamp((hz - 26 - y - h) / 80, 0, 1)); if (y < DH && a > .01) stamp(art.cloud[q.k], x, y, w, h, a); } };
  each(0, .8);
  const s = mix(1.3, mix(1, .58, step(alt, 0, .62)), g);
  if (up < 1 || g < .9) {
    const rw = Math.max(DW + 40, 2700 * mix(1.05, .9, g)); stamp(art.ridge, DW / 2 - rw / 2, hz - 178 * rw / 2700 + 22, rw, 230 * rw / 2700);
    stamp(art.land, DW / 2 - Math.min(200 * g, 1920 * s - DW / 2) - 1920 * s, hz - 150 * s, 3840 * s, 520 * s); if (hz + 370 * s < DH) { C.fillStyle = css(blend(rgb('#9ccf68'), rgb('#2f3a7c'), night)); C.fillRect(0, hz + 370 * s - 1, DW, DH); }
    const h = C.createLinearGradient(0, hz - 30, 0, hz + 170 * s), k = mix(.12, .5, step(alt, 0, .5)); h.addColorStop(0, css(low[2], 0)); h.addColorStop(.2, css(low[2], .55 + k * .5)); h.addColorStop(1, css(low[2], k)); C.fillStyle = h; C.fillRect(0, hz - 30, DW, DH);
  }
  if (up > 0) {
    const y = mix(1.1, .8, up) * DH, tile = (y, v, z) => { const w = SEA * z, o = ((t * v) % w + w) % w; for (let x = -o; x < DW; x += w) stamp(art.sea, x, y, w + 1, 430 * z); };
    tile(y - 60, 7, .8); if (pk > 0) stamp(art.peak, DW * .39 - 1150, mix(1.1, .69, pk) * DH, 2300, 520); tile(y + 24, 13, 1.05);
  }
  each(.8, 9);
  const ly = mix(.5, 1.5, clamp(g * 1.15, 0, 1)) * DH; if (ly < DH + 40) stamp(art.lea, -120, ly - 30, DW + 240, DH * .5 + 60);
}

// ─────────────────────────────────────────── 7. 열기구
const spring = (o, p, v, to, w, dt) => { o[v] += (w * w * (to - o[p]) - 2 * w * o[v]) * dt; o[p] += o[v] * dt; };
const crown = { n: 0, k: 1, x: 0, y: 0 };
function newBalloon(n, k) {
  needFont(k); const play = S.view === 'play' || S.view === 'end';
  return { n, k, st0: BALLOON.style(n), on: 1, up: 1, g: '', f: 0, late: 0, sc: 0, ok: 0, st: 0, x: 0, y: play ? DH + 200 : -220, r: 40, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, tr: 40, w: 2.2, wait: 0, flame: play ? 1.2 : 0, wet: 0, hop: 0, sq: 0, a: 1, slot: -1, air: 1, chip: null, gone: 0, raw: true, ph: n * 1.37 };
}
const LOT = { // 들판의 자리. a, b 왼쪽과 오른쪽에서 비워 둘 폭 / T [몇 명까지, 줄 수, 한 줄에 몇, 줄마다 바닥 높이, 줄마다 크기]
  lobby: { a: 60, b: 480, T: [[6, 1, 6, [.93], [106]], [14, 2, 7, [.735, .945], [70, 80]], [24, 3, 8, [.655, .805, .95], [52, 58, 64]], [33, 3, 11, [.655, .805, .95], [47, 52, 56]], [48, 4, 12, [.62, .735, .845, .955], [38, 41, 44, 47]]] },
  pick: { a: 16, b: 892, T: [[10, 2, 5, [.755, .95], [66, 76]], [18, 3, 6, [.665, .81, .955], [53, 59, 65]], [32, 4, 8, [.625, .738, .848, .958], [40, 43, 46, 49]], [50, 5, 10, [.6, .69, .78, .87, .96], [33, 35, 37, 39, 41]]] }
};
let lot = LOT.lobby, lotT = -1;
function spot(tier, i) { // 앞줄 가운데부터 좌우로 채운다
  const [, rows, cols, ys, rs] = lot.T[tier], row = rows - 1 - Math.floor(i / cols) % rows, c = i % cols, side = c % 2 ? -(c + 1) / 2 : c / 2, x0 = lot.a, x1 = DW - lot.b, gap = (x1 - x0) / cols, odd = cols % 2 ? 0 : -.5;
  const x = (x0 + x1) / 2 + (side - odd) * gap * mix(.93, 1, (row + 1) / rows) + (rows > 1 && row % 2 ? gap * .25 : rows > 1 ? -gap * .25 : 0), r = rs[row]; return { x, y: ys[row] * DH - 2.14 * r, r };
}
function regroup(L, tier, was) { // 들판이 넓어지거나 줄 수가 바뀌면 저마다 가장 가까운 새 자리로. 서로 가로질러 가지 않게
  const old = L.filter(e => !e.raw && e.slot >= 0), all = L.map((e, i) => spot(tier, i)), X = (x, l) => (x - l.a) / (DW - l.a - l.b), Q = [], used = new Set(), done = new Set(); if (!old.length) return;
  for (const e of old) all.forEach((s, i) => Q.push([Math.hypot(X(e.tx, was) - X(s.x, lot), (e.ty + 2.14 * e.tr - s.y - 2.14 * s.r) / DH), e, i])); Q.sort((a, b) => a[0] - b[0]);
  for (const [, e, i] of Q) if (!used.has(i) && !done.has(e)) { used.add(i); done.add(e); e.slot = i; } for (const e of L) if (!done.has(e)) e.slot = -1;
}
function place(fresh = []) { // 저마다 있을 자리를 정한다
  const v = S.view, L = [...B.values()].filter(e => !e.gone);
  if (v === 'play') return race(L);
  if (v === 'end') return stage.on && stage.crowd();
  const was = lot; lot = v === 'pick' ? LOT.pick : LOT.lobby; const tierOf = n => { const t = lot.T.findIndex(T => n < T[0]); return t < 0 ? lot.T.length - 1 : t; }, fill = () => { const taken = new Set(L.filter(e => e.slot >= 0).map(e => e.slot)); for (const e of L) if (e.slot < 0) { let i = 0; while (taken.has(i)) i++; e.slot = i; taken.add(i); } return tierOf(Math.max(0, ...L.map(e => e.slot))); };
  let tier = fill(); if (lot !== was || tier !== lotT) { regroup(L, tier = tierOf(L.length - 1), was); tier = fill(); } lotT = tier;
  for (const e of L) { const s = spot(tier, e.slot); if (!e.raw && (Math.abs(e.tx - s.x) > 1 || Math.abs(e.ty - s.y) > 1)) e.hop = Math.max(e.hop, .8); e.tx = s.x; e.ty = s.y; e.tr = s.r; if (e.raw) { e.raw = false; e.r = s.r; e.vy = 0; e.w = 1.35; e.flame = 1; if (v === 'pick') { e.x = -s.r * 1.4 - (e.n * 53 % 130); e.y = DH * .33 + (e.n * 37 % 110); } else { e.x = s.x - 460 - (e.n * 53 % 160); e.y = -s.r * 2.6 - (e.n * 37 % 90); } } }
}
const SIZE = n => n <= 5 ? 66 : n <= 9 ? 58 : n <= 14 ? 51 : n <= 20 ? 45 : n <= 26 ? 41 : n <= 32 ? 37 : 32, FONT = n => n <= 9 ? 42 : n <= 14 ? 38 : n <= 20 ? 35 : n <= 26 ? 33 : n <= 32 ? 30 : 26;
function race(L) { // 높이 = 점수, 가로 = 번호 차례. 이름표끼리 겹치면 조금씩 비켜 준다
  if (!L.length) return; const n = L.length, R = S.R, p = clamp((srv() - R.t0) / ((R.t1 - R.t0) || 1), 0, 1), wide = step(p, 0, .16), x0 = 40, x1 = DW - 500, hush = cam.hush * 105;
  let hi = mix(.42, .225, wide) * DH + hush; const lo = mix(.52, .655, wide) * DH + hush * .5, best = Math.max(1, ...L.map(e => e.sc)), r = SIZE(n), f0 = FONT(n), full = L.reduce((a, e) => a + tagW(shortName(e.k), f0), 0) * f0 * 1.42 / ((x1 - x0) * DH * .43), fs = Math.round(f0 * clamp(Math.sqrt(.18 / full), .74, 1)), lh = fs * 1.42, S2 = 1 - Math.exp(-1.9);
  L.sort((a, b) => a.n - b.n); const P = L.map((e, i) => { const k = (1 - Math.exp(-1.9 * e.sc / best)) / S2, big = e.n === S.lead ? 1.24 : 1; e.fs = e.n === S.lead ? fs * 1.12 : fs; return { e, i, h: x0 + (x1 - x0) * (i + .5) / n, t: lo - (lo - hi) * k, x: 0, y: 0, r: r * big, w: tagW(shortName(e.k), e.fs) / 2 + 3 }; });
  // 비행선 밑: 풍선도 왕관도 가리지 않게. 1등이 그 밑이면 모두의 가장 높은 자리를 함께 내린다
  const sh = mix(1, 1.5, cam.hush), roof = 14 + 176 * sh + 22 * (1 - cam.hush), under = (x, w) => Math.abs(x - DW / 2) < 275 * sh + w, king = P.find(q => q.e.n === S.lead);
  if (king && under(king.h, king.r + 50)) { const y = Math.max(hi, roof + king.r * 1.58 + 4); for (const q of P) q.t = lo - (lo - q.t) * (lo - y) / (lo - hi); hi = y; }
  const top = q => Math.max(hi - 6, under(q.x, q.r * .7) ? roof + q.r * (q === king ? 1.58 : 1.06) : 0);
  for (const q of P) { q.x = q.e.px != null ? mix(q.e.px, q.h, .25) : q.h; q.y = q.e.py != null ? mix(q.e.py, q.t, .6) : q.t + ((q.i * 2) % 3 - 1) * r * 1.2; }
  const lab = q => q.y + q.r * 2.2 + q.e.fs * .75, upper = (a, b) => a.e.sc !== b.e.sc ? (a.e.sc > b.e.sc ? 1 : -1) : a.y !== b.y ? (a.y < b.y ? 1 : -1) : a.i % 2 ? 1 : -1;
  const N = 90; for (let it = 0; it < N; it++) {
    const soft = it < N - 26; if (soft) for (const q of P) { q.x += (q.h - q.x) * .035; q.y += (q.t - q.y) * .07; }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = P[i], b = P[j], dx = b.x - a.x; if (dx > 260 || dx < -260) continue; const sx = Math.abs(dx) < .5 ? 1 : Math.sign(dx), la = lab(a), lb = lab(b), ox = a.w + b.w + 6 - Math.abs(dx), oy = lh + 3 - Math.abs(lb - la);
      if (ox > 0 && oy > 0) { if (ox < oy * 1.5) { a.x -= sx * ox * .3; b.x += sx * ox * .3; } else { const u = upper(a, b); a.y -= u * oy * .3; b.y += u * oy * .3; } }
      const need = (a.r + b.r) * .96, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d < need) { const m = (need - d) * .3, k = Math.abs(dx) / (d || 1); a.x -= sx * m * (.35 + .65 * k); b.x += sx * m * (.35 + .65 * k); const u = upper(a, b); a.y -= u * m * .35; b.y += u * m * .35; }
      // 위 친구 이름표가 아래 친구 풍선 얼굴을 가리면 옆으로
      const [U1, D1, s1] = la < lb ? [a, b, 1] : [b, a, -1], gy = Math.abs(lab(U1) - D1.y), cover = U1.w * .8 + D1.r * .75 - Math.abs(dx); if (gy < lh * .5 + D1.r * .7 && cover > 0) { const m = Math.min(cover, 40) * .12; a.x -= sx * m; b.x += sx * m; }
    }
    for (const q of P) { q.x = clamp(q.x, x0 + Math.max(q.w, q.r) - 26, x1 - Math.max(q.w, q.r) + 26); q.y = clamp(q.y, top(q), lo + r * .9); }
  }
  for (let it = 0, left = 1; it < 240 && left; it++) { // 끝으로 이름표끼리만. 하나도 안 겹칠 때까지
    left = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = P[i], b = P[j], dx = b.x - a.x, dl = lab(b) - lab(a), ox = a.w + b.w + 4 - Math.abs(dx), oy = lh + 2 - Math.abs(dl); if (ox <= 0 || oy <= 0) continue; left = 1;
      if (ox < oy * (it % 80 < 40 ? 1.5 : .3)) { const s = Math.abs(dx) < .5 ? 1 : Math.sign(dx); a.x -= s * (ox / 2 + .3); b.x += s * (ox / 2 + .3); } else { const u = Math.abs(dl) > 1 ? Math.sign(dl) : upper(a, b); a.y -= u * (oy / 2 + .3); b.y += u * (oy / 2 + .3); }
    }
    for (const q of P) { q.x = clamp(q.x, x0 + Math.max(q.w, q.r) - 26, x1 - Math.max(q.w, q.r) + 26); q.y = clamp(q.y, top(q), lo + r * 1.3); }
  }
  for (const q of P) { const e = q.e; e.px = q.x; e.py = q.y; e.tx = q.x; e.ty = q.y; e.tr = q.r; if (e.raw) { e.raw = false; e.x = q.x; e.r = r; e.y = DH + 120; } }
}
function crownTo(n) { const a = B.get(crown.n), b = B.get(n); if (!b) { crown.n = 0; return; } crown.fx = a ? a.x : b.x; crown.fy = a ? a.y - a.r : -80; crown.n = n; crown.k = 0; }

const tags = new Map(); // 이름표는 한 번만 그려 두고 찍는다
const FACE = 'Jua,"Malgun Gothic",sans-serif', widths = new Map();
function needFont(text) { if (document.fonts) document.fonts.load('20px Jua', text).then(() => { tags.clear(); widths.clear(); if (S.view === 'play') place(); }).catch(() => {}); }
function tagW(text, fs) { const key = text; let w = widths.get(key); if (w == null) { C.save(); C.font = '400 100px ' + FACE; w = C.measureText(text).width / 100; C.restore(); widths.set(key, w); } return (w + .8) * fs; }
function tag(text, fs, kind = '') {
  const key = kind + '|' + fs + '|' + text; let s = tags.get(key); if (s) return s; const w = tagW(text, fs), h = fs * 1.42, [v, c] = sheet(w + 8, h + 10);
  c.translate(4, 3); if (kind !== 'score') { c.shadowColor = 'rgba(29,43,87,.3)'; c.shadowBlur = 3 * K; c.shadowOffsetY = 2 * K; BALLOON.round(c, 0, 0, w, h, h / 2); c.fillStyle = kind === 'hot' ? '#ff8a1f' : kind === 'top' ? '#ffc629' : '#fffdf7'; c.fill(); c.shadowColor = 'transparent'; }
  c.font = `400 ${fs}px ${FACE}`; c.textAlign = 'center'; c.textBaseline = 'middle'; if (kind === 'score') { c.lineJoin = 'round'; c.lineWidth = fs * .2; c.strokeStyle = '#1b2350'; c.strokeText(text, w / 2, h / 2 + fs * .05); } c.fillStyle = kind === 'score' ? '#fff8ea' : '#1d2b57'; c.fillText(text, w / 2, h / 2 + fs * .05);
  tags.set(key, s = { v, w: w + 8, h: h + 10 }); return s;
}
const putTag = (s, x, y, a = 1) => { C.globalAlpha = a; C.drawImage(s.v, Math.round((x - s.w / 2) * K) / K, Math.round((y - s.h / 2) * K) / K, s.w, s.h); C.globalAlpha = 1; };

let lampArt = null; // 밤에 덮는 그늘과, 불이 켜졌을 때 안에서 비치는 빛
function lamp() {
  if (lampArt) return lampArt; const r = 60, mk = paint => { const [v, c] = sheet(r * 2.4, r * 3.5, 1.4); c.translate(r * 1.2, r * 1.15); BALLOON.draw(c, 0, 0, r, BALLOON.style(1), { sway: 0 }); c.setTransform(1.4, 0, 0, 1.4, 0, 0); c.globalCompositeOperation = 'source-in'; paint(c); return v; };
  return lampArt = { dark: mk(c => { c.fillStyle = '#141b45'; c.fillRect(0, 0, 999, 999); }), lit: mk(c => { const g = c.createRadialGradient(r * 1.2, r * 2.4, 4, r * 1.2, r * 1.7, r * 1.9); g.addColorStop(0, 'rgba(255,246,190,1)'); g.addColorStop(.45, 'rgba(255,196,92,.62)'); g.addColorStop(1, 'rgba(255,150,60,.08)'); c.fillStyle = g; c.fillRect(0, 0, 999, 999); }) };
}
function stepBalloons(dt, t) {
  const v = S.view, land = v === 'lobby' || v === 'count' || v === 'pick';
  for (const e of B.values()) {
    if (e.gone) { e.vy -= 260 * dt; e.y += e.vy * dt; e.flame = 1; if (e.y < -300) B.delete(e.n); continue; }
    if (e.wait > 0) { e.wait -= dt; continue; }
    const w = e.w; spring(e, 'x', 'vx', e.tx, w, dt); spring(e, 'y', 'vy', e.ty, w, dt); spring(e, 'r', 'vr', e.tr, 3, dt);
    const down = land && Math.abs(e.y - e.ty) < 7; if (down && e.air) { e.air = 0; e.sq = 1; e.w = 3.2; } else if (!down && !land) e.air = 1;
    if (e.hop > 0) { e.hop -= dt / .75; if (e.hop <= 0) { e.hop = 0; e.sq = 1; } }
    if (e.sq > 0) e.sq = Math.max(0, e.sq - dt * 3); if (e.flame > 0) e.flame = Math.max(0, e.flame - dt * (e.air && land ? .5 : 1.1)); if (e.wet > 0) e.wet = Math.max(0, e.wet - dt / 2); if (e.chip && (e.chip.t += dt) > e.chip.s) e.chip = null;
    if (v === 'end') { if (t > (e.glow || 0)) { e.glow = t + 1.6 + Math.random() * 4.5; e.lit = .5 + Math.random() * .9; } if (e.lit > 0) { e.lit -= dt; e.flame = Math.min(1, e.flame + dt * 5); } }
  }
}
function drawBalloons(t) {
  const L = [...B.values()].filter(e => !e.raw && e.a > .01), land = S.view === 'lobby' || S.view === 'count' || S.view === 'pick', up = 1 - clamp(cam.g * 5, 0, 1); L.sort((a, b) => (a.role || 0) - (b.role || 0) || a.y + a.r * 2.1 - b.y - b.r * 2.1);
  if (land && up > 0) for (const e of L) if (!e.gone) { const h = clamp((e.ty - e.y) / 300, 0, 1); C.globalAlpha = up * (1 - h) * .34; oval(C, e.x + e.r * .3, e.ty + e.r * 2.14, e.r * (1 - h * .3), e.r * .2, '#2c5c33'); C.globalAlpha = 1; }
  const bob = CALM || land ? 0 : 1, night = cam.night;
  for (const e of L) {
    const hop = e.hop > 0 ? Math.sin(Math.PI * (1 - e.hop)) * e.r * 1.25 : 0, x = e.X = e.x + bob * Math.sin(t * .42 + e.ph) * 4, y = e.Y = e.y - hop + bob * Math.sin(t * .8 + e.ph * 2) * 4;
    const calm = land && !e.air && !e.hop ? .35 : 1, o = { t, flame: e.flame > .02 ? Math.min(1, e.flame) : 0, wet: Math.min(1, e.wet), sway: CALM ? 0 : calm, squash: e.sq ? Math.sin(e.sq * Math.PI) * .9 : 0 };
    if (e.a < 1 || !e.on) o.dim = 1 - e.a * (e.on ? 1 : .5); BALLOON.draw(C, x, y, e.r, e.st0, o);
    if (night > .02 && !e.role) { const A = lamp(), z = e.r / 60, f = o.flame; C.save(); C.translate(x, y); C.rotate(o.sway * Math.sin(t * .9 + e.n * 1.7) * .045); C.globalAlpha = night * .5 * (1 - f) * e.a; C.drawImage(A.dark, -72 * z, -69 * z, 144 * z, 210 * z); if (f > 0) { C.globalAlpha = night * .8 * f * e.a; C.drawImage(A.lit, -72 * z, -69 * z, 144 * z, 210 * z); } C.restore(); }
    else if (night > .02 && o.flame) { const A = lamp(), z = e.r / 60; C.save(); C.translate(x, y); C.rotate(o.sway * Math.sin(t * .9 + e.n * 1.7) * .045); C.globalAlpha = night * .45 * o.flame * e.a; C.drawImage(A.lit, -72 * z, -69 * z, 144 * z, 210 * z); C.restore(); }
  }
  const set = []; for (const e of L) if (e.chip && !e.gone && e.ls) { // '5연속' 표: 이름 옆 빈 쪽에, 양쪽에 다른 이름이 있으면 제 풍선 위에. 이름보다 먼저 그려 이름을 덮지 않는다
    const c = e.chip, k = c.t, z = k < .25 ? 1.25 * k / .25 : k < .35 ? 1.25 - (k - .25) * 2.5 : k > c.s - .3 ? Math.max(0, c.s - k) / .3 : 1, q = tag(c.v, Math.round(e.ls * .84), 'hot'), gap = e.lx + q.w / 2 - 7;
    if (!c.at) {
      const cost = ([dx, dy], add) => { const x = e.X + dx, y = e.ly + dy; let a = add + (x + q.w / 2 > DW - 470 || x < q.w / 2 ? 900 : 0); for (const o of L) if (o !== e && !o.gone && Math.abs(o.ly - y) < (q.h + o.ls * 1.42) / 2 - 8) a += Math.max(0, q.w / 2 + o.lx - 6 - Math.abs(o.X - x)); for (const u of set) if (Math.abs(u.y - y) < q.h - 8) a += Math.max(0, (u.w + q.w) / 2 - 4 - Math.abs(u.x - x)); return a; };
      c.at = [[[gap, 0], 0], [[-gap, 0], 1], [[0, e.Y + e.r * .3 - e.ly], 14]].map(([p, add]) => [cost(p, add), p]).sort((a, b) => a[0] - b[0])[0][1];
    }
    const x = e.X + c.at[0], y = e.ly + c.at[1]; set.push({ x, y, w: q.w }); C.save(); C.translate(x, y); C.scale(z, z); putTag(q, 0, 0); C.restore();
  }
  const fs0 = FONT(L.length);
  for (const e of L) { // 이름은 맨 위에: 어떤 열기구도 이름을 가리지 않는다
    if (e.gone) continue; const fs = land ? Math.round(clamp(e.tr * .52, 25, 44)) : Math.round(e.fs || fs0), s = tag(shortName(e.k), fs, e.role === 1 || (S.view === 'play' && e.n === crown.n) ? 'top' : ''), y = e.Y + e.r * 2.2 + fs * .75; putTag(s, e.X, y, e.a * (e.on ? 1 : .6)); e.lx = s.w / 2;
    if (e.role) { const day = stage.F && stage.F.day; putTag(tag(day ? e.role + '등' : `${e.role}등 ${e.sc}점`, Math.round(fs * .6), 'score'), e.X, y + fs * 1.18, e.a); if (day) putTag(tag(`맞힌 문제 ${e.sc}개`, 36, 'score'), e.X, y + fs * 1.18 + fs * .3 + 30, e.a); }
    e.ly = y; e.ls = fs;
  }
  const c = B.get(crown.n); if (c && S.view !== 'lobby' && !c.gone && c.a > .5) { let x = c.X, y = c.Y - c.r * 1.03; if (crown.k < 1) { const k = ease(crown.k); x = mix(crown.fx, x, k); y = mix(crown.fy, y, k) - Math.sin(Math.PI * k) * 90; } C.save(); C.translate(x, y); C.rotate(crown.k < 1 ? Math.sin(crown.k * 9) * .5 : -.045 * Math.sin(t * .9 + c.n * 1.7)); BALLOON.crown(C, 0, 0, c.r * .42); C.restore(); }
}

// ─────────────────────────────────────────── 8. 날아다니는 것, 불꽃놀이, 큰 글자
const fly = [], drops = [], fires = [];
function stepFly(dt) {
  crown.k = Math.min(1, crown.k + dt / .9);
  for (let i = fly.length; i--;) { const f = fly[i]; if ((f.t += dt / f.d) < 1) continue; fly.splice(i, 1); if (f.k === 'splash') { f.b.wet = 1.15; snd.splash(); for (let j = 0; j < 22; j++) { const a = Math.random() * 6.3, v = 90 + Math.random() * 260; drops.push({ x: f.b.X, y: f.b.Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: 4 + Math.random() * 8, t: 0 }); } } else if (f.k === 'star') f.b.pop = 1; else { f.b.flame = Math.max(f.b.flame, .9); f.b.sq = .8; } }
  for (let i = drops.length; i--;) { const d = drops[i]; if ((d.t += dt) > .8) { drops.splice(i, 1); continue; } d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
  for (let i = fires.length; i--;) if ((fires[i].t += dt) > 1.9) fires.splice(i, 1);
}
function drawFly() {
  for (const f of fly) {
    const k = f.t, ax = f.a.X || f.a.x, bx = f.b.X || f.b.x, ay = (f.a.Y || f.a.y) + f.a.r * 1.6, by = (f.b.Y || f.b.y) + (f.k === 'splash' ? 0 : f.b.r * 1.4), e = f.k === 'guest' ? ease(k) : k, x = mix(ax, bx, e), y = mix(ay, by, e) - Math.sin(Math.PI * e) * (f.k === 'guest' ? 70 : 130 + Math.abs(bx - ax) * .12);
    if (f.k === 'splash') { const w = 1 + Math.sin(k * 24) * .07; if (Math.random() < .5) drops.push({ x, y, vx: 0, vy: 40, r: 5, t: .25 }); C.save(); C.translate(x, y); C.rotate(Math.atan2(by - ay, bx - ax) * .2 + Math.sin(k * 12) * .25); C.scale(w, 2 - w); C.beginPath(); C.moveTo(0, -30); C.bezierCurveTo(9, -22, 27, -14, 27, 7); C.bezierCurveTo(27, 24, 14, 31, 0, 31); C.bezierCurveTo(-14, 31, -27, 24, -27, 7); C.bezierCurveTo(-27, -14, -9, -22, 0, -30); const q = C.createRadialGradient(-8, -2, 3, 0, 5, 32); q.addColorStop(0, '#8fd3ff'); q.addColorStop(.5, '#35a0f5'); q.addColorStop(1, '#1266c9'); C.fillStyle = q; C.fill(); C.strokeStyle = '#0d4f9e'; C.lineWidth = 2.5; C.stroke(); poly(C, [[0, -28], [-9, -38], [9, -38]], '#1266c9'); C.strokeStyle = 'rgba(255,255,255,.85)'; C.lineWidth = 5; C.lineCap = 'round'; C.beginPath(); C.arc(0, 6, 18, 3.5, 4.5); C.stroke(); C.restore(); }
    else if (f.k === 'star') { C.save(); C.translate(x, y); C.rotate(k * 5); BALLOON.star(C, 0, 0, 27, '#a86400'); BALLOON.star(C, 0, 0, 21, '#ffc629'); C.restore(); }
    else { C.save(); C.translate(x, y); C.rotate(Math.sin(k * 9) * .12); C.strokeStyle = '#6b4a2c'; C.lineWidth = 2; C.beginPath(); [-26, -9, 9, 26].forEach(q => { C.moveTo(q, -34); C.lineTo(0, 0); }); C.stroke(); C.beginPath(); C.arc(0, -34, 30, Math.PI, 0); C.closePath(); C.fillStyle = '#ff6fa5'; C.fill(); C.beginPath(); C.ellipse(0, -34, 11, 30, 0, Math.PI, 0); C.closePath(); C.fillStyle = '#fff8ea'; C.fill(); C.fillStyle = '#1f6fe5'; BALLOON.round(C, -10, 4, 20, 24, 8); C.fill(); blob(C, 0, -4, 11, '#ffd9b0'); C.beginPath(); C.arc(0, -7, 11, Math.PI, 0); C.fillStyle = '#5a3a22'; C.fill(); C.restore(); }
  }
  if (drops.length) { C.fillStyle = '#6ec1ff'; for (const d of drops) { C.globalAlpha = 1 - d.t / .8; C.beginPath(); C.arc(d.x, d.y, d.r * (1 - d.t * .6), 0, 7); C.fill(); } C.globalAlpha = 1; }
}
function shoot(x, y, big = 1) { const cols = ['#ffc629', '#ff6fa5', '#14b1c4', '#ff8a1f', '#fff8ea', '#ef3e36'], a = cols[Math.random() * 6 | 0], b = cols[Math.random() * 6 | 0], p = []; const n = 46 * big | 0; for (let i = 0; i < n; i++) { const q = i / n * 6.283 + Math.random() * .1, v = (i % 2 ? 1 : .62) * (.9 + Math.random() * .16); p.push([Math.cos(q) * v, Math.sin(q) * v, i % 2]); } fires.push({ x, y, t: -.45, a, b, p, R: 190 * big }); }
function drawFires() {
  if (!fires.length) return; C.save(); C.globalCompositeOperation = 'lighter'; C.lineCap = 'round';
  for (const f of fires) {
    if (f.t < 0) { const k = -f.t / .45, y = f.y + k * k * 420; C.strokeStyle = 'rgba(255,220,150,.8)'; C.lineWidth = 4; C.beginPath(); C.moveTo(f.x, y); C.lineTo(f.x, y + 34); C.stroke(); continue; }
    const g = 1 - Math.exp(-f.t * 3.4), g2 = 1 - Math.exp(-Math.max(0, f.t - .11) * 3.4), fall = f.t * f.t * 46, al = clamp(1.75 - f.t, 0, 1);
    if (f.t < .3) { const h = C.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.R * 1.3); h.addColorStop(0, `rgba(255,240,200,${.5 * (1 - f.t / .3)})`); h.addColorStop(1, 'rgba(255,240,200,0)'); C.fillStyle = h; C.fillRect(f.x - f.R * 1.4, f.y - f.R * 1.4, f.R * 2.8, f.R * 2.8); }
    for (const w of [0, 1]) { C.strokeStyle = w ? f.a : f.b; C.globalAlpha = al; C.lineWidth = 5; C.beginPath(); for (const q of f.p) if (q[2] === w) { C.moveTo(f.x + q[0] * f.R * g2, f.y + q[1] * f.R * g2 + fall * .7); C.lineTo(f.x + q[0] * f.R * g, f.y + q[1] * f.R * g + fall); } C.stroke(); }
  }
  C.restore();
}
/* 3·2·1·출발: 열기구 천으로 만든 글자가 납작한 채로 있다가 부풀어 오르고, 출발은 글자가 하나씩 떠오른다 */
const big = {};
function cloth(ch, size, a, b) {
  const key = ch + K; if (big[key]) return big[key]; C.save(); C.font = `400 ${size}px ${FACE}`; const tw = C.measureText(ch).width; C.restore(); const pad = size * .1, w = tw + pad * 2, h = size * 1.12 + pad * 2, cx = w / 2, cy = h / 2 + size * .03, f = `400 ${size}px ${FACE}`;
  const [m, d] = sheet(w, h); d.font = f; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText(ch, cx, cy); d.globalCompositeOperation = 'source-in'; d.fillStyle = a; d.fillRect(0, 0, w, h); d.globalCompositeOperation = 'source-atop';
  const N = 7, hw = tw * .56, hh = size * .74; for (let i = 0; i < N; i += 2) { const e = j => Math.sin(-Math.PI / 2 + Math.PI * j / N); d.beginPath(); for (let k = 0; k <= 20; k++) { const y = -1 + k / 10; d.lineTo(cx + e(i + .0) * hw * Math.sqrt(1 - y * y * .8), cy + y * hh); } for (let k = 20; k >= 0; k--) { const y = -1 + k / 10; d.lineTo(cx + e(i + 1) * hw * Math.sqrt(1 - y * y * .8), cy + y * hh); } d.closePath(); d.fillStyle = b; d.fill(); }
  const g = d.createRadialGradient(cx - tw * .22, cy - size * .3, size * .04, cx, cy, size * .78); g.addColorStop(0, 'rgba(255,255,255,.62)'); g.addColorStop(.3, 'rgba(255,255,255,.1)'); g.addColorStop(.62, 'rgba(29,30,90,0)'); g.addColorStop(1, 'rgba(29,30,90,.45)'); d.fillStyle = g; d.fillRect(0, 0, w, h);
  const [v, c] = sheet(w, h); c.font = f; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#fffdf7'; c.lineWidth = size * .11; c.strokeText(ch, cx, cy); c.strokeStyle = '#1d2b57'; c.lineWidth = size * .053; c.strokeText(ch, cx, cy); c.drawImage(m, 0, 0, w, h);
  return big[key] = { v, w, h };
}
const NUM = { 3: ['#ef3e36', '#fff8ea'], 2: ['#1f6fe5', '#ffc629'], 1: ['#17a567', '#fff8ea'] };
function drawCount() {
  const R = S.R; if (!R.t0 || (S.view !== 'count' && S.view !== 'play')) return; const u = (srv() - R.t0) / 1000; if (u > 1.9) return;
  if (u < -3) { const k = clamp(u + 4.5, 0, 1), s = tag('준비', 150, 'score'); C.globalAlpha = clamp((-3 - u) * 5, 0, 1); C.save(); C.translate(DW / 2, DH * .3); const z = mix(.7, 1, ease(clamp(k * 3, 0, 1))); C.scale(z, z); putTag(s, 0, 0, clamp((-3 - u) * 6, 0, 1) * clamp(k * 5, 0, 1)); C.restore(); return; }
  if (u < 0) { const n = Math.ceil(-u), k = 1 - (-u - (n - 1)), s = cloth(String(n), DH * .84, ...NUM[n]), fill = k < .32 ? 1.05 * ease(k / .32) : k < .45 ? 1.05 - .05 * (k - .32) / .13 : 1, sy = mix(.16, 1, fill), sx = mix(1.12, 1, fill), out = clamp((k - .82) / .18, 0, 1); C.save(); C.globalAlpha = 1 - out; C.translate(DW / 2, DH * .93 - out * 130); C.scale(sx, sy); C.drawImage(s.v, -s.w / 2, -s.h, s.w, s.h); C.restore(); return; }
  ['출', '발'].forEach((ch, i) => { const s = cloth(ch, DH * .6, ...(i ? ['#ff8a1f', '#fff8ea'] : ['#ef3e36', '#ffc629'])), pop = ease(clamp(u / .16, 0, 1)), q = Math.max(0, u - .55 - i * .16), y = DH * .52 - q * q * 1150; C.save(); C.translate(DW / 2 + (i ? 1 : -1) * s.w * .43 + Math.sin(q * 5 + i) * 26, y); C.rotate(Math.sin(q * 4 + i * 2) * .07); C.scale(mix(.6, 1, pop), mix(.6, 1, pop)); C.drawImage(s.v, -s.w / 2, -s.h / 2, s.w, s.h); C.restore(); });
}

/* 시상: 반 모두가 밤하늘에서 저마다 불을 켜고, 3등 → 2등 → 1등이 떠오른다 */
const SEAT = [0, .355, .415, .445], podX = r => (stage.F && stage.F.day ? [0, .5, .342, .652] : [0, .5, .355, .645])[r] * DW;
const stage = {
  on: false, at: 0, step: 0,
  go() {
    let F = A && A.fin ? dayFin() : S.fin; if (!F) { const k = LS.get('live_fin', null); F = k && k.c === S.code && k.rn === S.R.rn ? k.m : { l: S.ps.filter(p => p[2]).sort((a, b) => b[5] - a[5]).map(p => [p[0], p[1], p[5], 0, 0]), aw: [], all: 0, prev: 0 }; }
    this.F = F; this.on = true; this.at = performance.now(); this.step = 0; this.shot = 0; crown.n = 0; fly.length = 0;
    F.l.forEach(([n, k, sc], i) => { let e = B.get(n); if ((!e || e.gone) && F.day && i < 3 && sc > 0) B.set(n, e = newBalloon(n, k)); if (!e) return; e.sc = sc; e.role = i < 3 && sc > 0 ? i + 1 : 0; e.w = 1.7; e.wet = 0; e.chip = null; e.glow = performance.now() / 1000 + 1 + Math.random() * 3; if (e.role) { e.a = 0; e.wait = 1e9; e.raw = false; } });
    if (F.all) S.all = F.all; this.crowd(); awardCards(F); board5([]); endButtons();
  },
  crowd() { // 나머지 친구는 좌우 하늘에 번호 차례로. 등수는 드러내지 않는다
    const L = [...B.values()].filter(e => !e.role && !e.gone).sort((a, b) => a.n - b.n), half = Math.ceil(L.length / 2), cols = half > 20 ? 5 : half > 12 ? 4 : half > 6 ? 3 : Math.min(half, 2), W = Math.min(this.F.day ? 480 : 560, DW / 2 - 390), rows = Math.ceil(half / cols), top = (A ? .168 : .15) * DH, bot = (A ? .545 : .59) * DH, r = clamp(Math.min(W / cols * .34, (bot - top) / Math.max(1, rows - 1) * .23), 22, 46);
    L.forEach((e, i) => { const R = i >= half, j = R ? i - half : i, c = j % cols, q = Math.floor(j / cols); e.tx = (R ? DW - 40 - W : 40) + (c + .5 + (q % 2 ? .16 : -.16)) * W / cols; e.ty = rows < 2 ? .4 * DH : mix(top, bot, q / (rows - 1)); e.tr = r; e.fs = clamp(r * .82, 23, 32); if (e.raw) { e.raw = false; e.x = e.tx; e.y = DH + 150; } });
  },
  rise(role) { const e = [...B.values()].find(e => e.role === role); if (!e) return; const x = podX(role), y = SEAT[role] * DH; e.a = 1; e.wait = 0; e.x = x; e.y = DH + 260; e.vy = e.vx = 0; e.tx = x; e.ty = y; e.r = e.tr = [0, 108, 88, 80][role]; e.fs = [0, 70, 56, 52][role]; e.w = 3.4; e.flame = 1.6; e.lit = 1.4; if (role === 1) crownTo(e.n); snd.place(role); },
  tick() {
    if (!this.on) return; const s = (performance.now() - this.at) / 1000, T = [[.5, () => this.rise(3)], [1.8, () => this.rise(2)], [3.1, () => this.rise(1)], [4.1, () => { ship('end'); $('awards').classList.toggle('on', $('awards').childElementCount > 0); [shoot(DW * .5, DH * .2, 1.5), shoot(DW * .3, DH * .26), shoot(DW * .7, DH * .24)]; snd.boom(); }], [4.6, () => card(0)], [4.85, () => card(1)], [5.1, () => { card(2); $('endBtn').classList.add('on'); }]];
    while (this.step < T.length && s >= T[this.step][0]) T[this.step++][1]();
    if (s > 5 && s > this.shot) { this.shot = s + (s < 25 ? .8 : 2.6) + Math.random() * .7; shoot(mix(.08, .92, Math.random()) * DW, mix(.1, .34, Math.random()) * DH, .8 + Math.random() * .6); }
  },
  off() { this.on = false; fires.length = 0; $('awards').classList.remove('on'); $('awards').replaceChildren(); $('endBtn').classList.remove('on'); for (const e of B.values()) { e.role = 0; e.a = 1; e.lit = 0; e.fs = 0; if (e.wait > 100) e.wait = 0; } }
};
const card = i => { const c = $('awards').children[i]; if (c) c.classList.add('on'); };

// ─────────────────────────────────────────── 9. 화면
function face(n, r) { // 작은 열기구 그림 한 장
  const k = Math.min(2, (devicePixelRatio || 1) * 1.5), v = el('canvas'); v.width = r * 2.4 * k * U; v.height = r * 3.4 * k * U; v.style.width = r * 2.4 / 100 + 'rem'; v.style.height = r * 3.4 / 100 + 'rem'; const c = v.getContext('2d'); c.scale(k * U, k * U); BALLOON.draw(c, r * 1.2, r * 1.12, r, BALLOON.style(n), { sway: 0 }); return v;
}
function shipArt(w, h) { // 비행선 한 대
  const x0 = 46, x1 = x0 + w, y = h / 2 + 8, a = h / 2, d = `M${x0} ${y}C${x0 + w * .08} ${y - a * .8} ${x0 + w * .24} ${y - a} ${x0 + w * .48} ${y - a}C${x0 + w * .8} ${y - a} ${x1} ${y - a * .66} ${x1} ${y}C${x1} ${y + a * .66} ${x0 + w * .8} ${y + a} ${x0 + w * .48} ${y + a}C${x0 + w * .24} ${y + a} ${x0 + w * .08} ${y + a * .8} ${x0} ${y}Z`, gx = x0 + w * .5, line = `stroke="#1d2b57" stroke-opacity=".5" stroke-width="3" stroke-linejoin="round"`;
  const fin = s => `<path d="M${x0 + 26} ${y + s * a * .34}L${x0 - 40} ${y + s * a * 1.02}Q${x0 - 4} ${y + s * a * 1.12} ${x0 + w * .13} ${y + s * a * .9}L${x0 + w * .17} ${y + s * a * .7}Z" fill="#ef3e36" ${line}/>`;
  return `<svg width="100%" viewBox="0 0 ${w + 60} ${h + 34}" style="width:${(w + 60) / 100}rem"><defs><linearGradient id="hull" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#fff8ea"/><stop offset="1" stop-color="#e5d3ae"/></linearGradient><clipPath id="hc"><path d="${d}"/></clipPath></defs>${fin(-1)}${fin(1)}<g class="gon"><path d="M${gx - 58} ${y + a - 8}h116l-10 28q-2 6-9 6h-78q-7 0-9-6z" fill="#b9793c" ${line}/><g fill="#fff8ea"><rect x="${gx - 38}" y="${y + a + 5}" width="16" height="10" rx="2"/><rect x="${gx - 8}" y="${y + a + 5}" width="16" height="10" rx="2"/><rect x="${gx + 22}" y="${y + a + 5}" width="16" height="10" rx="2"/></g></g><path d="${d}" fill="url(#hull)"/><g clip-path="url(#hc)" fill="none"><path d="M${x1 - w * .035} ${y - a}q${w * .05} ${a} 0 ${a * 2}h80v-${a * 2}z" fill="#ef3e36"/><path d="M${x1 - w * .062} ${y - a}q${w * .05} ${a} 0 ${a * 2}" stroke="#ffc629" stroke-width="${Math.min(14, w * .022)}"/><path d="M${x0} ${y}q${w * .5} -${a * 1.05} ${w} 0M${x0} ${y}q${w * .5} ${a * 1.05} ${w} 0" stroke="#1d2b57" stroke-opacity=".1" stroke-width="2.5"/></g><path d="${d}" fill="none" ${line}/><path d="M${x0 - 36} ${y}q40 -11 ${36 + w * .09} 0q-${w * .09} 11 -${36 + w * .09} 0z" fill="#c9302a" ${line}/></svg>`;
}
let shipKey = '';
function ship(kind) {
  const R = S.R, tx = $('shipTx'), art = (w, h, nudge = 0) => { const key = w + 'x' + h; if (shipKey !== key) { $('shipArt').innerHTML = shipArt(w, h); shipKey = key; } tx.style.paddingLeft = '.36rem'; tx.style.paddingBottom = (.18 + nudge) + 'rem'; }, wide = (s, fs) => tagW(s, fs) - fs * .8;
  $('ship').className = ''; tx.replaceChildren(); $('ship').style.top = ''; const sign = () => { const d = el('div', 'cloth sign'); d.hidden = true; d.append(el('b'), el('span')); tx.append(d); };
  if (kind === 'login') { art(940, 190); tx.append(el('b', '', '영어 게임 반 대결')); tx.firstChild.style.fontSize = '.84rem'; }
  else if (kind === 'pick') { art(960, 268, .06); const d = el('div', 'code'), b = el('b', '', S.code || 'DEMO1'); b.style.fontSize = Math.min(1.62, 560 / wide(b.textContent, 100)) + 'rem'; d.append(el('span', '', '반 코드'), b); tx.append(d, way()); sign(); }
  else if (kind === 'lobby') { const a = TITLE[R.g] || '', b = `${R.u}단원 ${UNIT[R.gr === 6 ? 6 : 4][R.u - 1] || ''}`; art(Math.round(Math.max(wide(a, 66), wide(b, 38)) + 330), 190); tx.append(el('b', '', a), el('span', '', b)); if (A) sign(); }
  else if (kind === 'play') { art(490, 164, -.02); clockTx = ''; tx.append(el('div', 'clock')); }
  else if (kind === 'end') { const F = stage.F, more = F.all - F.prev; if (!F.all) { $('ship').style.top = '-3rem'; return; } art(680, 158, .02); const row = el('div', 'sum'); row.append(el('b', '', F.all)); if (F.prev) row.append(el('em', '', more > 0 ? `지난 판보다 ${more}개 더` : `지난 판 ${F.prev}개`)); tx.append(el('span', '', F.day ? '오늘 우리 반이 맞힌 문제' : '우리 반이 함께 맞힌 문제'), row); tx.firstChild.style.fontSize = '.34rem'; }
}
const way = () => { const d = el('div', 'way', 'emelmusekor.github.io/play'); d.append(el('i', '', '반 대결')); return d; }; // 학생이 들어오는 길
function signText(big, small, off, pop) { // 비행선 밑에 매단 천
  const d = $('shipTx').querySelector('.sign'); if (!d) return; d.hidden = !big && !small; const b = d.firstChild, was = b.textContent; if (d.lastChild.textContent !== small) d.lastChild.textContent = small; d.classList.toggle('off', !!off);
  if (was === big) return; b.textContent = big; if (pop) { b.classList.remove('pop'); b.offsetWidth; b.classList.add('pop'); }
}
const inRoom = () => S.ps.reduce((a, p) => a + (p[2] ? 1 : 0), 0); let many = 0;
function pickMany() { if (S.view !== 'pick') return; const n = inRoom(); signText(n ? n + '명' : '', '', 0, n > many); many = n; }
let clockTx = '', lastTick = -1;
function clock() {
  if (S.view !== 'play') return; const left = S.R.t1 - srv(), s = Math.max(0, Math.ceil(left / 1000)), over = left <= 0, tx = over ? '끝!' : s <= 10 ? String(s) : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (tx === clockTx) return; clockTx = tx;
  const box = $('shipTx').querySelector('.clock'); if (!box) return; box.replaceChildren(...(over ? [document.createTextNode(tx)] : [...tx].map(c => el('i', c === ':' ? 'c' : '', c)))); $('ship').classList.toggle('hot', s <= 10); $('ship').classList.toggle('last', s <= 10);
  if (s <= 10 && s !== lastTick) { lastTick = s; if (s > 0) snd.tick(s); else snd.over(); }
}
const flags = new Map(), SLOT = [.42, 1.92, 3.12, 4.32, 5.52], knots = SLOT.map((y, i) => { const k = el('b', 'knot', i + 1); k.style.top = y + (i ? .51 : .62) + 'rem'; $('rank').append(k); return k; });
function flagArt(st, top) { const e = 'stroke="#1d2b57" stroke-opacity=".32" stroke-width="2" vector-effect="non-scaling-stroke"'; return `<svg viewBox="0 0 410 100" preserveAspectRatio="none" aria-hidden="true"><path class="c" d="M0 6C60-3 120 13 200 7S350 0 408 7L376 50 408 93C350 100 280 87 200 93S60 98 0 93Z" fill="${top ? '#ffc629' : '#fff8ea'}" ${e}/><g fill="#1d2b57"><path d="M118 9C136 40 130 66 118 95L166 95C186 60 182 30 164 9Z" opacity=".05"/><path d="M268 5C288 40 282 66 270 91L316 95C334 60 330 30 312 3Z" opacity=".06"/></g><path d="M0 6 12 4.6V94L0 93Z" fill="${st.a}"/><path d="M12 4.6 21 4.2V94.6L12 94Z" fill="${st.b}"/><path d="M21 4.2 28 4V95L21 94.6Z" fill="${st.c}"/></svg>`; }
const upper5 = l => l.slice(0, Math.min(5, Math.ceil(l.length / 2))); // 깃발은 반의 절반까지, 많아도 다섯. 적은 반에서도 꼴찌 등수는 나오지 않는다
function board5(top) {
  const keep = new Set(), box = $('rank'); let shown = 0;
  top.forEach(([n, sc], i) => {
    if (!(sc > 0)) return; keep.add(n); shown++; let f = flags.get(n); const name = nameOf(n);
    if (!f) { f = el('div', 'flag in'); f.innerHTML = flagArt(BALLOON.style(n), 0); f.append(face(n, 24), el('b'), el('u')); f.style.setProperty('--y', SLOT[i] + 'rem'); box.append(f); flags.set(n, f); f.offsetWidth; f.classList.remove('in'); }
    const b = f.querySelector('b'), u = f.querySelector('u'); if (b.textContent !== name) { b.textContent = name; } u.textContent = sc; f.style.setProperty('--y', SLOT[i] + 'rem'); f.style.zIndex = 9 - i; const t = i === 0; if (f.classList.contains('top') !== t) { f.classList.toggle('top', t); f.querySelector('.c').setAttribute('fill', t ? '#ffc629' : '#fff8ea'); }
    const room = 266 - String(sc).length * (t ? 27 : 23) - 10, need = (tagW(name, 100) - 80) / 100 * (t ? 66 : 56); b.style.fontSize = need > room ? (t ? 66 : 56) * room / need / 100 + 'rem' : '';
  });
  for (const [n, f] of flags) if (!keep.has(n)) { flags.delete(n); f.classList.add('out'); setTimeout(() => f.remove(), 800); }
  knots.forEach((k, i) => k.classList.toggle('on', i < shown));
}
const nq = []; let newsT = 0;
function news(text, w = 1) { if (nq.length > 1) { const i = nq.findIndex(q => q.w < 2); nq.splice(i < 0 ? 0 : i, 1); } nq.push({ text, w }); }
function newsStep(ms) { const box = $('news'); if (S.view !== 'play') { nq.length = 0; box.classList.remove('on'); newsT = 0; return; } if (ms < newsT) return; const q = nq.shift(); if (!q) { if (ms > newsT + 600) box.classList.remove('on'); return; } { const [a, b, what, both] = q.text, ar = el('i'); ar.className = both ? 'two' : ''; box.replaceChildren(...(b ? [nameOf(a), ar, nameOf(b) + ' ' + what] : [josa(fullOf(a), '이', '가', nameOf(a)) + ' ' + what])); } box.classList.add('on'); newsT = ms + (nq.length ? 1300 : 2100); }

function lobbyText() {
  if (S.view !== 'lobby') return; const l = S.ps, n = inRoom(), w = l.length - n, late = [...B.values()].filter(e => e.late && !e.gone).length;
  $('lbN').textContent = n; $('lbWait').textContent = late ? `여는 중 ${late}명` : w ? `아직 안 들어온 친구 ${w}명` : ''; $('bStart').disabled = !n; $('lbHint').replaceChildren(...(n ? [] : [way()]));
  const c = $('lbCode'); c.textContent = S.code || 'DEMO1'; c.style.fontSize = Math.min(1.16, 310 / (tagW(c.textContent, 100) - 80)) + 'rem';
}
function awardCards(F) {
  const box = $('awards'), say = { climb: ['따라잡기 상', v => `${v}명을 앞질렀어요`], streak: ['이어 맞히기 상', v => `${v}문제 연속 정답`], splash: ['물풍선 상', v => `물풍선 ${v}개`], right: ['많이 맞히기 상', v => `${v}문제 정답`] };
  box.replaceChildren(...F.aw.filter(a => say[a[0]]).slice(0, 3).map(([k, n, name, v]) => { const d = el('div', 'aw'), nm = shortName(name); d.append(el('i'), face(n, 42), el('small', '', say[k][0]), el('b', '', nm), el('span', '', say[k][1](v))); if (nm.length > 4) d.querySelector('b').style.fontSize = .52 * 4.4 / nm.length + 'rem'; return d; }));
}

/* 고르기 */
const P = Object.assign({ g: '', u: { 4: 1, 6: 1 }, s: 240, gr: 4, auto: 0, gs: null, n: 5 }, LS.get('live_pick', {})); let games = null;
function weekOf(start) { const m = /^(\d+)-(\d+)-(\d+)$/.exec(start || ''), t = new Date(); if (!m) return 0; const n = Math.floor((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(+m[1], m[2] - 1, +m[3])) / 864e5); return Math.floor(n / 7) + 1; }
const loadGames = () => fetch('../games.json', { cache: 'no-cache' }).then(r => r.json()).then(d => { // 이번 주(없으면 가장 가까운 주) 게임을 앞에, 나머지는 나온 차례로. '이번 주' 표시는 정말 이번 주일 때만
  const l = d.games.filter(g => g.week && READY.includes(REPO[g.id])).map(g => ({ id: REPO[g.id], title: g.title, short: g.short || g.title, img: '../' + g.img, week: g.week, day: g.day })).sort((a, b) => a.day - b.day), now = weekOf(d.startDate);
  const near = l.map(g => g.week).sort((a, b) => Math.abs(a - now + .1) - Math.abs(b - now + .1))[0], big = l.filter(g => g.week === near), more = l.filter(g => g.week !== near); if (!l.length) throw 0;
  if (more.length && near === now) big.forEach(g => { g.now = 1; }); games = [...big, ...more]; if (!P.gs) P.gs = big.map(g => g.id);
}).catch(() => { games = READY.map(id => ({ id, title: TITLE[id], short: TITLE[id] })); }).then(() => { const has = id => games.some(g => g.id === id); if (!has(P.g)) P.g = games[0].id; P.gs = (P.gs || []).filter(has); if (!P.gs.length) P.gs = [P.g]; if (S.view === 'pick') pickDraw(); });
function pickDraw() {
  $('pkName').textContent = S.name; $('bToLobby').hidden = S.R.ph !== 'lobby'; if (!games) return; if (UNIT[S.grade]) P.gr = S.grade;
  const btn = (on, f, ...kids) => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', on); b.append(...kids); b.onclick = () => { f(); LS.set('live_pick', P); pickDraw(); }; return b; };
  const seg = (id, l, now, f) => $(id).replaceChildren(...l.map(([v, t]) => btn(now === v, () => f(v), t))), n = games.length, unit = UNIT[P.gr], u = P.u[P.gr];
  seg('pkMode', [[0, '한 판'], [1, '자동']], P.auto, v => { P.auto = v; });
  const box = $('pkBig'); box.dataset.n = n < 5 ? n : n < 7 ? 6 : n < 9 ? 8 : n < 11 ? 10 : 15;
  box.replaceChildren(...games.map(g => { // 자동일 때는 누른 차례대로 번호가 붙는다
    const i = P.gs.indexOf(g.id), on = P.auto ? i >= 0 : P.g === g.id, b = btn(on, () => { if (!P.auto) P.g = g.id; else if (i >= 0) P.gs.splice(i, 1); else P.gs.push(g.id); }), im = g.img ? el('img') : el('span', 'no'); b.className = 'gm'; if (g.img) { im.src = g.img; im.alt = ''; }
    b.append(im, el('b', '', n < 7 ? g.title : g.short)); if (g.now) b.append(el('em', '', '이번 주')); if (P.auto && on) b.append(el('i', '', i + 1)); return b;
  }));
  seg('pkGrade', UNIT[S.grade] ? [] : [[4, '4학년'], [6, '6학년']], P.gr, v => { P.gr = v; });
  const say = i => { $('pkUnitTx').textContent = `${i}단원 ${unit[i - 1]}`; }; say(u);
  $('pkUnit').replaceChildren(...unit.map((t, i) => { const b = btn(u === i + 1, () => { P.u[P.gr] = i + 1; }, i + 1); b.setAttribute('aria-label', `${i + 1}단원 ${t}`); b.onpointerenter = b.onfocus = () => say(i + 1); b.onpointerleave = b.onblur = () => say(u); return b; }));
  seg('pkTime', [180, 240, 300].map(s => [s, s / 60 + '분']), P.s, v => { P.s = v; });
  seg('pkLaps', P.auto ? [[3, '3판'], [5, '5판'], [0, '계속']] : [], P.n, v => { P.n = v; });
  const min = Math.round(P.s / 60 + 1); $('bMake').classList.toggle('two', !!P.auto); $('pkLong').textContent = !P.auto ? '' : P.n ? `${P.n * min}분쯤 걸려요` : `한 판에 ${min}분쯤 걸려요`; $('bMake').disabled = !!P.auto && !P.gs.length;
}
$('bMake').onclick = () => { LS.set('live_pick', P); const o = { gr: P.gr, u: P.u[P.gr], s: P.s }; if (P.auto) autoStart({ ...o, gs: P.gs.slice(), n: P.n }); else send({ t: 'open', g: P.g, ...o }); };
if (demo) $('pkLine').addEventListener('pointerdown', demo.hands);
$('bToLobby').onclick = () => { S.pick = false; };
$('bOut').onclick = () => { autoOff(); if (S.R.ph === 'lobby' || S.R.ph === 'end') send({ t: 'close' }); if (demo) { location.search = ''; return; } setTimeout(() => { hangUp(); S.inside = false; S.pick = false; S.R = { ph: 'idle' }; S.ps = []; B.clear(); try { sessionStorage.removeItem('live_now'); } catch (e) {} loginDraw(); }, 80); };
$('bStart').onclick = () => { if (A) { A.held = 0; keepA(); } tell({ t: 'start' }); };
$('bHold').onclick = () => { if (!A) return; const w = A.held; A.held = w ? 0 : Math.max(1, Math.ceil((S.R.w0 - srv()) / 1000)); keepA(); tell({ t: 'wait', w }); autoShow(); };
const toPick = () => { if (demo) demo.hands(); if (A) { const hold = S.R.w0; autoOff(); if (hold) send({ t: 'wait', w: 0 }); } P.g = S.R.g || P.g; S.pick = true; };
$('bBack').onclick = () => { if (A && A.i > 1) autoDay(); else toPick(); };
$('bChange').onclick = () => { if (A && !A.fin) autoDay(); else toPick(); };
$('bAgain').onclick = () => { if (A) return A.fin ? autoStart(A) : autoGo(); const R = S.R; send({ t: 'open', g: R.g, gr: R.gr, u: R.u, s: R.s }); };
$('bStop').onclick = e => { // 자동일 때 3·2·1 을 멈추면 대기실에서 멈춘 채로 있고, 하는 중에 그만하면 이 판까지 더해 오늘의 시상으로 간다
  if (S.view === 'count') { if (A) { A.held = AUTO.next; keepA(); } return send({ t: 'stop' }); } const r = e.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top - 14;
  if (A) ask('그만하고 오늘의 시상으로 갈까요?', '그만하기', '계속하기', () => { if (A) { A.stop = 1; keepA(); } send({ t: 'stop' }); }, x, y); else ask('지금 끝낼까요?', '끝내기', '계속하기', () => send({ t: 'stop' }), x, y);
};

/* 한 번 확인 */
let askF = null;
function ask(text, yes, no, f, x, y) { const b = $('ask'); $('askTx').textContent = text; $('askY').textContent = yes; $('askN').textContent = no; askF = f; b.classList.add('on'); const w = b.offsetWidth, h = b.offsetHeight; b.style.left = clamp(x, w / 2 + 12, innerWidth - w / 2 - 12) + 'px'; b.style.top = Math.max(h + 12, y) + 'px'; $('askN').focus({ preventScroll: true }); }
const askOff = () => { $('ask').classList.remove('on'); askF = null; };
$('askY').onclick = () => { const f = askF; askOff(); if (f) f(); }; $('askN').onclick = askOff;
addEventListener('keydown', e => { if (e.key === 'Escape') askOff(); });
const hit = (px, py) => { const x = px / U, y = py / U; return [...B.values()].filter(e => !e.gone && e.X && ((x - e.X) ** 2 + (y - e.Y) ** 2 < e.r * e.r * 1.1 || (Math.abs(x - e.X) < Math.max(e.r * .5, e.lx || 0) && y > e.Y && y < e.Y + e.r * 2.2 + 46))).sort((a, b) => b.Y - a.Y)[0]; };
const field = () => S.view === 'lobby' || S.view === 'pick';
cv.addEventListener('pointermove', e => { cv.style.cursor = field() && hit(e.clientX, e.clientY) ? 'pointer' : ''; });
cv.addEventListener('click', e => { askOff(); if (!field()) return; const b = hit(e.clientX, e.clientY); if (b) ask(`${eul(b.k, shortName(b.k))} 내보낼까요?`, '내보내기', '그대로', () => send({ t: 'kick', n: b.n }), b.X * U, (b.Y - b.r * 1.1) * U); });

/* 반 열기 */
function known() { // 이 기기가 아는 반: 확인표가 있는 반, 영어 3D 선생님 화면에서 연 반
  const h = LS.get('live_host', {}), l = Object.keys(h).filter(isCode).map(c => ({ code: c, ...h[c] })).sort((a, b) => (a.grade || 9) - (b.grade || 9) || String(a.name).localeCompare(b.name, 'ko', { numeric: true })), pins = ['english3d_teacher', 'english3d4_teacher'].map(k => LS.get(k, null)).filter(p => p && isCode(p.code)), mine = LS.get('english3d_myclasses', []);
  return { l, pins, mine: (Array.isArray(mine) ? mine : []).filter(m => m && isCode(m.code)) };
}
function loginDraw() {
  newForm(false);
  const K = known(), box = $('classes'), r = K.l.length > 8 ? 58 : K.l.length > 4 ? 74 : 100;
  box.replaceChildren(...K.l.map((c, i) => { const b = el('button', 'cls'); b.type = 'button'; b.dataset.c = c.code; b.append(face(i * 5 + 2, r), el('span', '', c.name || c.code)); b.onclick = () => { if (!net.want || net.ok) reopen(c.code, c.tok); }; return b; }));
  const codes = new Map(); K.mine.forEach(m => codes.set(m.code, m.name)); K.pins.forEach(p => { if (!codes.has(p.code)) codes.set(p.code, ''); });
  $('codes').replaceChildren(...[...codes].slice(0, 8).map(([c, n]) => { const b = el('button', '', n ? n + ' ' + c : c); b.type = 'button'; b.onclick = () => openForm(c); return b; }));
  if (K.l.length) $('login').classList.remove('form'); else openForm(K.pins[0] ? K.pins[0].code : K.mine[0] ? K.mine[0].code : ''); loginWait(false);
}
function reopen(code, tok) { const b = $('classes').querySelector(`[data-c="${code}"]`); if (b) { b.classList.add('wait'); b.lastChild.textContent = '여는 중'; } $('clMsg').textContent = ''; enterClass(code, { tok }); }
function openForm(code) { $('login').classList.add('form'); const p = known().pins.find(p => p.code === code); $('iCode').value = code || $('iCode').value; $('iPin').value = p ? p.pin || '' : ''; $('lgMsg').textContent = ''; if (S.view === 'login' || !S.view) ($('iCode').value ? p ? $('bOpen') : $('iPin') : $('iCode')).focus({ preventScroll: true }); }
function loginWait(on) { const b = $('bOpen'); b.disabled = on; $('iCode').disabled = $('iPin').disabled = on; b.firstChild.textContent = on ? '' : '열기'; if (on) { const s = el('span', 'puff'); s.append('확인하는 중 ', el('i'), el('i'), el('i')); b.firstChild.append(s); } }
function loginFail(text, pin) { newForm(false); loginWait(false); net.want = false; clearTimeout(net.slow); if (pin) openForm(S.code); else if (!$('login').classList.contains('form')) loginDraw(); $('lgMsg').textContent = $('clMsg').textContent = text; }
$('fOpen').onsubmit = e => { e.preventDefault(); const c = $('iCode').value.trim().toUpperCase(), p = $('iPin').value.trim(); if (!isCode(c)) { $('lgMsg').textContent = '반 코드 다섯 글자를 넣어 주세요.'; return $('iCode').focus(); } if (!/^\d{4,8}$/.test(p)) { $('lgMsg').textContent = 'PIN 숫자를 넣어 주세요.'; return $('iPin').focus(); } $('lgMsg').textContent = ''; loginWait(true); enterClass(c, { pin: p }); };
$('bOther').onclick = () => openForm(''); if (!CSS.supports('-webkit-text-security', 'disc')) $('iPin').type = 'password';

/* 새 반: 영어 3D 선생님 화면과 같은 서버에 만들고, 같은 자리에 기억하고, 바로 연다 */
let newGr = 0; const pickGrade = g => { newGr = g; for (const b of $('nGrade').children) b.setAttribute('aria-pressed', +b.dataset.g === g); $('nName').placeholder = (g || 4) + '학년 3반'; };
function newForm(on) { $('login').classList.toggle('new', on); const K = known(); $('aMake').textContent = on ? '있는 반 열기' : '새 반 만들기'; $('aMake').className = on || K.l.length || K.pins.length || K.mine.length ? '' : 'sub'; $('aMake').disabled = false; $('nMsg').textContent = ''; if (!on) return; pickGrade(0); $('nName').value = $('nPin').value = ''; newWait(''); $('nName').focus({ preventScroll: true }); }
function newWait(text) { const b = $('bNew'), s = el('span', text ? 'puff' : ''); s.append(text || '만들기'); if (text) s.append(' ', el('i'), el('i'), el('i')); b.replaceChildren(s); for (const e of $('fNew').querySelectorAll('input,button')) e.disabled = !!text; $('aMake').disabled = !!text; }
const askServer = body => { const c = new AbortController(), t = setTimeout(() => c.abort(), 40000); return fetch(window.CLASSLINK_CONFIG.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: c.signal }).then(r => r.json()).finally(() => clearTimeout(t)); };
$('aMake').onclick = () => { if ($('login').classList.contains('new')) loginDraw(); else if (!net.want || net.ok) newForm(true); };
$('nGrade').onclick = e => { const g = +(e.target.dataset.g || 0); if (g) pickGrade(g); };
$('nName').oninput = () => { const m = /^\s*([46])\s*(학년|-)/.exec($('nName').value); if (m) pickGrade(+m[1]); }; // 이름에 학년을 적으면 그 학년으로
$('nPin').oninput = () => { const e = $('nPin'), v = e.value.replace(/\D/g, ''); if (e.value !== v) e.value = v; };
$('fNew').onsubmit = e => {
  e.preventDefault(); const name = $('nName').value.replace(/[<>]/g, '').trim(), pin = $('nPin').value.trim(), no = (t, id) => { $('nMsg').textContent = t; if (id) $(id).focus({ preventScroll: true }); };
  if (!newGr) return no('학년을 골라 주세요.'); if (!name) return no('반 이름을 적어 주세요.', 'nName'); if (!/^\d{6,8}$/.test(pin)) return no('PIN은 숫자 6~8자리로 정해 주세요.', 'nPin');
  if (/^(\d)\1+$/.test(pin) || '0123456789012345'.includes(pin) || '9876543210987654'.includes(pin)) return no('너무 쉬운 PIN이에요. 다른 숫자로 정해 주세요.', 'nPin');
  no(''); newWait('만드는 중');
  askServer({ action: 'createClass', name, pin, grade: newGr }).then(r => {
    const code = String(r && r.code || '').toUpperCase(); if (!r || !r.ok || !isCode(code)) { newWait(''); return no(r && r.msg || '만들지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
    const old = LS.get('english3d_myclasses', []); LS.set('english3d_myclasses', [{ code, name: String(r.name || name).slice(0, 20), t: Date.now() }, ...(Array.isArray(old) ? old : []).filter(m => m && m.code !== code)].slice(0, 30));
    newWait('여는 중'); openForm(code); $('iPin').value = pin; loginWait(true); enterClass(code, { pin });
  }).catch(() => { newWait(''); no('서버에 연결하지 못했어요. 인터넷을 확인해 주세요.'); });
};

/* 지금 어느 화면인가 */
function where() { if (!S.inside) return 'login'; if (!S.got) return S.view || 'login'; if (A && A.fin) return 'end'; const R = S.R; if (S.pick && R.ph !== 'count' && R.ph !== 'play') return 'pick'; return R.ph === 'lobby' ? 'lobby' : R.ph === 'end' ? 'end' : R.ph === 'play' || (R.ph === 'count' && srv() >= R.t0) ? 'play' : R.ph === 'count' ? 'count' : 'pick'; }
function enter(v) {
  const was = S.view; S.view = v; S.viewAt = performance.now(); document.body.dataset.scr = v; askOff(); if (was === 'end') stage.off();
  if (v === 'login') ship('login'); else if (v === 'pick') { many = 0; ship('pick'); pickDraw(); pickMany(); } else if (v === 'lobby') { ship('lobby'); lobbyText(); }
  else if (v === 'play') { ship('play'); lastTick = -1; if (srv() < S.R.t0 + 1500) { $('ship').style.top = '-3rem'; setTimeout(() => { if (S.view === 'play') $('ship').style.top = ''; }, 1500); } for (const e of B.values()) { e.px = e.py = null; e.wait = was === 'count' ? Math.random() * .8 : 0; e.w = was === 'count' ? 1.25 : 2.1; e.flame = 1.6; e.hop = 0; if (was !== 'count') e.raw = true; } if (was === 'count') setTimeout(() => { for (const e of B.values()) e.w = 2.1; }, 5000); if (S.sc.length) board5(upper5(S.sc)); }
  if (v !== 'play') board5([]); if (v === 'end') { $('ship').style.top = '-3rem'; stage.go(); } else if (was !== 'play') for (const e of B.values()) { e.w = 2; e.role = 0; }
  if (v !== 'login') place(); cv.style.cursor = '';
  $('bStop').textContent = v === 'count' ? '멈추기' : A ? '그만하기' : '끝내기'; autoShow(); const go = { lobby: 'bStart', pick: 'bMake' }[v]; if (go) setTimeout(() => $(go).focus({ preventScroll: true, focusVisible: false }), 60); awake(v === 'lobby' || v === 'count' || v === 'play' || !!A);
}
let lock = null; const awake = async on => { try { if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } else if (!on && lock) { lock.release(); lock = null; } } catch (e) {} };

// ─────────────────────────────────────────── 10. 자동: 이 화면이 차례를 맡는다. 서버는 남은 시간을 학생에게 알려 줄 뿐이다
/* A = { c 반 코드, gs 게임 차례, gr, u, s, n 모두 몇 판(0 이면 계속), i 지금 몇 번째 판, rn 그 판의 번호, want 새 판을 열어 달라고 한 뒤, held 멈춘 때 남은 초,
 *       done 이 판 점수를 더했음, cur 지금까지 받은 점수, stop 이 판에서 그만, fin 오늘의 시상 중, sum {번호: [이름, 맞힌 문제]} }   이 탭에 적어 두어 새로고침해도 이어진다 */
let A = null, said = 0, endAt = 0, came = null, kept = 0; const STAGE = 5.4;
function keepA() { if (demo) return; if (A) LS.set('live_auto', A, 'sessionStorage'); else try { sessionStorage.removeItem('live_auto'); } catch (e) {} }
const autoGame = i => A.gs[(i - 1) % A.gs.length], autoLast = () => A.n > 0 && A.i >= A.n, autoW = () => inRoom() >= (A.i === 1 ? 2 : 1) ? A.i === 1 ? AUTO.first : AUTO.next : 0; // 첫 판은 둘이 모이면, 다음 판부터는 누구든 있으면 세기 시작
const tell = o => { said = performance.now(); send(o); }, autoOpen = () => tell({ t: 'open', g: autoGame(A.i), gr: A.gr, u: A.u, s: A.s, w: autoW(), nx: [A.i, A.n] });
function autoStart(o) { A = { c: S.code, gs: o.gs, gr: o.gr, u: o.u, s: o.s, n: o.n, i: 0, rn: S.R.rn || 0, sum: {}, fin: A && A.fin }; autoNext(); }
function autoNext() { Object.assign(A, { i: A.i + 1, want: 1, held: 0, stop: 0 }); keepA(); autoOpen(); }
function autoGo() { if (autoLast()) autoDay(); else autoNext(); }
function autoOff() { if (!A) return; A = null; keepA(); if (S.view === 'lobby') { ship('lobby'); lobbyText(); } if (S.view === 'end') endButtons(); autoShow(); }
function autoDay() { // 모든 판을 더한 오늘의 시상. 아직 맞힌 문제가 없으면 고르기로
  if (!A) return; const any = Object.values(A.sum).some(v => v[1] > 0), open = S.R.ph === 'lobby'; if (!any) { autoOff(); S.pick = true; } else { Object.assign(A, { fin: 1, want: 0, stop: 0, held: 0 }); keepA(); } if (open) send({ t: 'close' });
}
const dayFin = () => { const l = Object.entries(A.sum).map(([n, [k, c]]) => [+n, k, c, c, 0]).sort((a, b) => b[2] - a[2] || a[0] - b[0]); return { l, aw: [], all: l.reduce((a, p) => a + p[2], 0), prev: 0, day: 1 }; };
function autoAdd(l) { if (!A || A.done || A.want || S.R.rn !== A.rn) return; A.done = 1; A.cur = 0; for (const [n, k, , ok] of l) { const v = A.sum[n] || (A.sum[n] = [k, 0]); v[0] = k; v[1] += ok || 0; } keepA(); }
function autoKeep(l) { // 판이 끝나는 순간 이 화면이 끊겨 있어도 그때까지 맞힌 문제는 남게
  if (!A || A.done || S.R.rn !== A.rn) return; A.cur = l.map(([n, sc, ok]) => [n, (S.ps.find(p => p[0] === n) || [])[1] || n + '번', sc, ok]); if (performance.now() > kept) { kept = performance.now() + 2500; keepA(); }
}
function autoRoom(m) { // 서버가 알려 준 판과 맞춘다
  said = 0; if (m.ph !== 'end') endAt = 0; else if (!endAt) endAt = performance.now(); if (!A) return;
  if (m.rn !== A.rn) { const x = m.nx || []; if (m.ph === 'lobby' && m.g === autoGame(A.i) && (A.want || (x[0] === A.i && x[1] === A.n))) { Object.assign(A, { rn: m.rn, want: 0, fin: 0, done: 0, cur: 0 }); came = null; keepA(); } else autoOff(); } // 다른 화면에서 다른 판을 열었으면 자동은 끝
  else if (A.want) return; else if (A.fin) { if (m.ph === 'count' || m.ph === 'play') autoOff(); }
  else if (m.ph === 'end') { autoAdd(A.cur || []); if (A.stop) autoDay(); } else if (m.ph === 'idle') autoDay(); // 오래 끊겨 서버가 판을 접었다
  autoShow();
}
function autoCame(l) { // 첫 대기실에 새 친구가 들어오면 적어도 20초는 더 기다린다
  if (!A || A.want || S.R.ph !== 'lobby') return; const now = l.filter(p => p[2]).map(p => p[0]), was = came; came = new Set([...(was || []), ...now]);
  if (was && A.i === 1 && !A.held && S.R.w0 && S.R.w0 - srv() < AUTO.late * 1000 && now.some(n => !was.has(n))) tell({ t: 'wait', w: AUTO.late });
}
function autoStep() {
  const R = S.R, ms = performance.now(), quiet = ms - said < 2500; if (A.want) { if (!quiet) autoOpen(); return; } if (A.fin || R.rn !== A.rn) return;
  if (R.ph === 'lobby' && !A.held && !quiet) { if (!R.w0) { const w = autoW(); if (w) tell({ t: 'wait', w }); } else if (!inRoom()) tell({ t: 'wait', w: 0 }); else if (srv() >= R.w0) tell({ t: 'start' }); }
  else if (R.ph === 'end' && endAt && ms - endAt > (STAGE + AUTO.show) * 1000) autoGo();
}
function autoShow() { // 자동일 때만 보이는 것: 몇 번째 판, 남은 시간, 기다리기, 다음 게임
  const v = S.view, on = !!A && v !== 'login' && v !== 'pick', R = S.R, put = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; }; document.body.classList.toggle('auto', on); put('lap', !on ? '' : A.fin ? '오늘의 시상' : A.n ? `${A.i} / ${A.n}판` : `${A.i}번째 판`);
  if (v === 'lobby') {
    put('bStart', on ? '바로 시작' : '시작'); put('bBack', on && A.i > 1 ? '그만하기' : '게임 바꾸기'); $('bHold').hidden = !on || !(A.held || R.w0); if (!on || R.ph !== 'lobby') return; put('bHold', A.held ? '이어가기' : '기다리기');
    const left = A.held || (R.w0 ? Math.max(0, Math.ceil((R.w0 - srv()) / 1000)) : 0); signText(left || R.w0 ? String(left) : '', A.held ? '초에서 멈춤' : R.w0 ? '초 뒤 출발' : '친구를 기다리는 중', A.held, !A.held && left <= 5);
  } else if (v === 'end' && on && !A.fin && endAt) { const c = $('bAgain').querySelector('i'); if (c) { const t = String(clamp(Math.ceil(STAGE + AUTO.show - (performance.now() - endAt) / 1000), 0, AUTO.show)); if (c.textContent !== t) c.textContent = t; } }
}
function endButtons() { // 한 판: 한 판 더 / 자동: 다음 게임과 남은 시간 / 오늘의 시상: 처음부터 다시
  const a = $('bAgain'), c = $('bChange'), next = A && !A.fin; a.className = 'go' + (next ? ' next' : A ? ' day' : ''); c.hidden = !!next && autoLast(); c.textContent = next ? '그만하기' : '게임 바꾸기';
  if (!next) a.textContent = A ? '처음부터 다시' : '한 판 더'; else { const t = autoLast() ? '오늘의 시상' : TITLE[autoGame(A.i + 1)] || '', b = el('b', '', t); b.style.fontSize = Math.min(.62, 284 / (tagW(t, 100) - 80)) + 'rem'; const w = el('span'); w.append(el('small', '', '다음'), b); a.replaceChildren(w, el('i', '', AUTO.show)); }
}
setInterval(() => { if (A && S.inside && S.got && (demo || net.ws && net.ws.readyState === 1)) autoStep(); autoShow(); }, 200); // 화면이 가려져 그림이 멈춰도 차례는 넘어간다

// ─────────────────────────────────────────── 11. 소리: 모두 그 자리에서 만드는 짧은 소리
const snd = (() => {
  let A = null, out = null, on = LS.get('live_sound', 1) !== 0; const ready = () => { if (MUTE || !on) return false; if (!A) { const X = window.AudioContext || window.webkitAudioContext; if (!X) return false; A = new X(); out = A.createGain(); out.gain.value = .55; out.connect(A.destination); } if (A.state === 'suspended') A.resume(); return A.state === 'running'; };
  const tone = (f, at, d, v = .3, type = 'sine', to = 0) => { const t = A.currentTime + at, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); };
  const wind = (at, d, a, b, v = .3) => { const t = A.currentTime + at, n = A.sampleRate * d | 0, u = A.createBuffer(1, n, A.sampleRate), w = u.getChannelData(0); for (let i = 0; i < n; i++) w[i] = Math.random() * 2 - 1; const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = u; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .15); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f).connect(g).connect(out); s.start(t); };
  const bell = (f, at, v = .22, d = .5) => { tone(f, at, d, v, 'triangle'); tone(f * 2, at, d * .6, v * .3); }, play = f => (...a) => { if (ready()) f(...a); };
  const api = {
    count: play(() => { bell(523, 0, .3, .35); wind(0, .3, 300, 900, .12); }), go: play(() => { wind(0, 1.6, 260, 2200, .42); [523, 659, 784, 1047].forEach((f, i) => bell(f, i * .07, .24, .9)); }), lead: play(() => { bell(784, 0, .16, .3); bell(1175, .1, .18, .5); }),
    splash: play(() => { wind(0, .34, 1800, 320, .34); tone(620, 0, .16, .16, 'sine', 190); }), tick: play(s => { tone(s <= 3 ? 1175 : 880, 0, .09, .26, 'square'); tone(s <= 3 ? 587 : 440, 0, .12, .2); }), over: play(() => { [784, 659, 523].forEach((f, i) => bell(f, i * .13, .26, .6)); }),
    place: play(r => { const c = { 3: [392, 494, 587], 2: [440, 554, 659], 1: [523, 659, 784, 1047] }[r]; wind(0, .7, 260, 1100, .16); c.forEach((f, i) => bell(f, .45 + i * (r === 1 ? .09 : .05), r === 1 ? .26 : .18, r === 1 ? 1.3 : .6)); }), boom: play(() => { [0, .28, .62].forEach(t => { wind(t, .8, 240, 70, .5); wind(t + .1, .6, 3200, 5200, .05); }); })
  };
  const show = () => { $('bSnd').classList.toggle('off', !on); $('bSnd').setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기'); }; $('bSnd').onclick = () => { on = !on; LS.set('live_sound', on ? 1 : 0); show(); if (on) api.lead(); }; show(); if (MUTE) $('bSnd').hidden = true; addEventListener('pointerdown', () => ready(), { passive: true }); return api;
})();
let heard = 9; function countSound() { const R = S.R; if (S.view !== 'count' && S.view !== 'play') { heard = 9; return; } const u = (srv() - R.t0) / 1000; if (u > 1.5) return; const k = u < -3 ? 4 : u < 0 ? Math.ceil(-u) : 0; if (k < heard) { if (heard !== 9 || k < 4) k ? k < 4 && snd.count() : snd.go(); heard = k; if (k < 4) for (const e of B.values()) e.flame = k ? .8 : 1.6; } }

// ─────────────────────────────────────────── 12. 돌리기
const stat = { ms: 0, n: 0, slow: 0, max: 0 };
function size() {
  const W = innerWidth, H = innerHeight; U = Math.min(W / 1920, H / 1080) || 1; DW = W / U; DH = H / U; const d = Math.min(devicePixelRatio || 1, Math.sqrt(2.5e6 * fine / (W * H))); cv.width = Math.round(W * d); cv.height = Math.round(H * d); K = U * d; C.lineJoin = 'round';
  tags.clear(); for (const k in big) delete big[k]; bake(); place(); if (S.view === 'end' && stage.on) for (const e of B.values()) if (e.role && e.a) { e.tx = podX(e.role); e.ty = SEAT[e.role] * DH; }
}
let sizeT = 0; addEventListener('resize', () => { clearTimeout(sizeT); sizeT = setTimeout(size, 160); });
$('bFull').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
let last = 0, lazy = 0;
function frame(ms) {
  requestAnimationFrame(frame); const dt = clamp((ms - last) / 1000, 0, .05), t = ms / 1000; last = ms; const v = where(), key = A && A.fin ? 'day' : v; if (key !== S.key) { S.key = key; enter(v); }
  watch3(); const c0 = performance.now(); stepCam(dt); stepBalloons(dt, t); stepFly(dt); if (v === 'end') stage.tick(); if (v === 'play' && cam.hush > 0 && cam.hush < 1) place();
  if (!(W3.on && ms - W3.on > 700)) paint(t);
  const c = performance.now() - c0; stat.ms += (c - stat.ms) * .05; stat.n++; stat.max = Math.max(stat.max * .995, c); if (dt > .034 && dt < .05) { if (++stat.slow > 150 && fine > .5) { fine *= .7; stat.slow = 0; size(); } } else stat.slow = Math.max(0, stat.slow - .5);
  clock(); countSound(); newsStep(ms); if (ms > lazy) { lazy = ms + 250; if (v === 'play') $('tallyN').textContent = S.all; }
}
function paint(t) { C.setTransform(K, 0, 0, K, 0, 0); drawSky(t); drawFires(); if (S.view === 'login') return guests(t); if (S.view === 'pick') lawn(t); drawBalloons(t); drawFly(); drawCount(); }
const guests = (t, a = 1) => { // 반을 열 때 멀리 떠 있는 열기구
  C.globalAlpha = a; [[.12, .36, 46, 3], [.86, .3, 38, 8], [.7, .43, 22, 12], [.29, .45, 26, 21], [.95, .47, 18, 5], [.045, .5, 20, 14]].forEach(([x, y, r, n], i) => BALLOON.draw(C, (x * DW + t * (3 + i)) % (DW + 200), y * DH + Math.sin(t * .5 + i) * 8, r, BALLOON.style(n), { t, flame: Math.sin(t * .8 + i * 2) > .75 ? .9 : 0 })); C.globalAlpha = 1;
};
let bare = 0; function lawn(t) { // 고르기 화면의 들판: 아직 빈 자리에는 흰 줄로 그린 착륙 자리
  const used = new Set(); for (const e of B.values()) if (!e.gone && !e.raw) used.add(e.slot); bare += ((used.size > 7 ? 0 : 1) - bare) * .04; if (bare < .02) return; const keep = lot; lot = LOT.pick;
  C.lineWidth = 5; C.lineCap = 'round'; for (let i = 0; i < 10; i++) { if (used.has(i)) continue; const s = spot(0, i), y = s.y + 2.14 * s.r + 2; C.globalAlpha = bare * .7; C.strokeStyle = '#fffdf2'; C.beginPath(); C.ellipse(s.x, y, s.r * .92, s.r * .25, 0, 0, 7); C.stroke(); C.beginPath(); C.ellipse(s.x, y, s.r * .36, s.r * .1, 0, 0, 7); C.stroke(); } C.globalAlpha = 1; lot = keep;
}
$('watch').setAttribute('aria-hidden', 'true'); size(); loadGames(); needFont('0123456789명점연속출발준비');
if (demo) demo.go(); else { loginDraw(); const now = LS.get('live_now', ''), h = LS.get('live_host', {}); if (isCode(now) && h[now]) reopen(now, h[now].tok); }
window.HOST = { S, B, P, W3, C, cam, stat, net, stage, snd, AUTO, place, size, paint, take, send, get auto() { return A; } }; // 시험할 때 들여다보는 곳
requestAnimationFrame(frame);
})();
