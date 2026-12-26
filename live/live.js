/* 반 대결 — 학생 화면 공통 부품 (영어 게임 14개와 게임 고르기 화면이 같이 써요)
 * 학생 모드: /play/live/ 에서 코드를 넣고 들어오면(sessionStorage live_in) 선생님이 고른 게임으로 저절로 넘어가고, 그 사이에는 대기실에서 기다려요.
 * 혼자 하던 학생: 선생님 화면(/play/live/tv.html)에서 대결을 열면 같은 반 코드로 참여한 화면에 초대가 떠요. 반에 참여하지 않았거나 서버가 안 열리면 아무 일도 하지 않아요.
 *
 * 게임이 할 일
 *   window.LIVE_GAME = {
 *     id: 'dt',
 *     quit()        하던 판을 그만두고 첫 화면으로 (대결에 들어갈 때, 대결에서 나올 때)
 *     prep(o)       3·2·1 을 세는 동안 판을 그려 둬요(아직 움직이면 안 돼요). o = { g 학년, u 단원, secs, seed 반 모두 같은 수, sc 이어받은 점수, late 늦게 들어옴, me:{n,k}, peers }
 *     go(o)         출발. 끝날 때까지 쉬지 않고 이어지고, 탈락이 없어야 해요
 *     end()         시간이 끝났어요. 판을 멈추고 { sc: 점수, review: [[영어, 우리말], …] } 를 돌려줘요
 *     x(n, d) peers(목록) hit(종류, 내용) did(종류, 내용) sfx(이름)      있으면 불러요. hit('splash') 가 true 를 돌려주면 막은 것으로 봐요
 *     pad(켬, 높이)  화면 위 순위 줄 자리를 게임이 스스로 비울 때
 *   };
 *   <script src="/play/live/live.js?v=1" defer></script>      ← 게임 코드 뒤에
 * 대결 중(LIVE.on)에 게임이 부를 것
 *   LIVE.answer(맞았나, 지금 점수)   LIVE.score(지금 점수)   LIVE.hit(종류, 번호|'up'|'low', 수)   LIVE.send(120자까지)   LIVE.left() 남은 ms
 *   LIVE.claim(이름표, 'TV에 보일 말')  반에 하나뿐인 것을 먼저 잡기(큰 물고기 따위). 누가 잡았는지는 LIVE_GAME.claim(이름표, { n, k, mine }) 로 모두에게 와요
 */
(function () {
  'use strict';
  var G = window.LIVE_GAME, QS = ''; try { QS = location.search; } catch (e) {}
  if (window.LIVE || !G || !G.id || /[?&](solo|auto|watch|demo|testq|testmini)\b/.test(QS)) return;
  var self = document.currentScript, BASE = self && self.src ? self.src.replace(/live\.js.*$/, '') : '/play/live/', VER = (/[?&]v=(\w+)/.exec(self && self.src || '') || [])[1] || '1';
  var WSURL = window.__LIVE_WS || 'wss://english-live-5pf.pages.dev/ws';
  var SITES = { wc: ['word-catch', '워드 캐치'], rn: ['word-run', '낱말 달리기'], cb: ['card-battle', '짝꿍 카드 배틀'], sm: ['spell-maze', '스펠링 미로'], st: ['sentence-train', '문장 기차'], wq: ['word-quest', '워드 퀘스트'], td: ['talk-diner', '톡톡 영어 식당'], dt: ['dice-trip', '주사위 영어 여행'], fs: ['word-fishing', '영어 낚시터'], wd: ['word-defense', '워드 디펜스'], wb: ['word-blocks', '단어 블록'], ss: ['spell-shooter', '스펠링 슈터'], sb: ['sentence-breakout', '문장 벽돌깨기'], wp: ['word-pinball', '핀볼 퀴즈'] };
  var AWARD = { climb: '따라잡기 상', streak: '이어 맞히기 상', splash: '물풍선 상', right: '많이 맞히기 상' };
  var WET_MS = 2300, BAR = 46;

  // ---------------------------------------------------------------- 내가 누구인지
  function ls(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function okP(p) { return p && /^[A-Z0-9]{5}$/.test(String(p.code)) && p.num >= 1 && p.num <= 99 && p.nick; }
  function prof() {
    if (window.CL) { try { return CL.profile(); } catch (e) { return null; } }
    if (ls('classlink_free') === 1) return null;
    var a = ls('classlink_profile'); if (a && a.dismissed) return null; if (okP(a) && a.src !== 'e3d') return a;
    var b = ls('english3d_class'), c = ls('english3d4_class'); return okP(b) ? b : okP(c) ? c : okP(a) ? a : null;
  }

  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} return null; }
  function follow() { var p = G.id !== 'hub' && prof(); return !!p && ss('live_in') === p.code + p.num; } // 학생 모드로 들어와 선생님을 따라다니는 중
  function unfollow() { ss('live_in', null); }
  function mark(p) { ss('live_in', p.code + p.num); ss('live_at', String(Date.now())); }
  function stale() { return Date.now() - (+ss('live_at') || 0) > 1800000; } // 선생님 화면 없이 30분이 지나면 저절로 나가요

  // ---------------------------------------------------------------- 연결
  var ws = null, who = null, stop = '', tries = 0, retry = null, off = 0, gotOff = false;
  var R = null, mode = 'off', M = null, peers = [], rk = null, wb = 0, streak = 0, score = 0, no = 0, auto = /[?&]live=1\b/.test(QS), firstWb = true;
  // mode: off 혼자 · lobby 대기실 · count 세는 중 · play 하는 중 · wait 모으는 중 · result 결과
  function now() { return Date.now() + off; }
  function send(o) { if (ws && ws.readyState === 1) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); return true; } catch (e) {} } return false; }
  function busy() { return mode === 'lobby' || mode === 'count' || mode === 'play' || mode === 'wait'; }
  function connect() {
    clearTimeout(retry); if (ws || stop || go.on || (G.id === 'wait' && !follow())) return; who = prof(); if (!who) return;
    var w; try { w = new WebSocket(WSURL + '?c=' + encodeURIComponent(who.code)); } catch (e) { again(); return; }
    ws = w; gotOff = false; heard = Date.now();
    var to = setTimeout(function () { if (w.readyState === 0) { try { w.close(); } catch (e) {} } }, busy() ? 5000 : 12000);
    w.onopen = function () { clearTimeout(to); send({ t: 'hi', role: 's', n: who.num, k: who.nick, g: G.id, f: follow() ? 1 : 0 }); };
    w.onmessage = function (e) {
      heard = Date.now(); if (e.data === 'q') return; var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      try { if (ON[m.t]) ON[m.t](m); } catch (x) { oops(x); }
    };
    w.onclose = w.onerror = function () { clearTimeout(to); if (ws !== w) return; ws = null; net(); again(); };
  }
  function again() {
    if (stop) return; clearTimeout(retry); tries++; // 끊긴 채 시간이 지나도 게임은 이어지고, 다시 붙으면 지금 점수를 보내요
    var d = busy() ? Math.min(4000, 500 * tries) : Math.min(120000, 2000 * Math.pow(2, Math.min(6, tries - 1)));
    retry = setTimeout(function () { retry = null; connect(); }, d * (0.7 + Math.random() * 0.6));
  }
  function drop() { var w = ws; ws = null; if (w) { try { w.onclose = w.onerror = w.onmessage = null; w.close(); } catch (e) {} } }
  function oops(x) { try { (window.__err = window.__err || []).push('live ' + (x && x.stack || x)); } catch (e) {} }
  function call(name) { try { if (G[name]) return G[name].apply(G, [].slice.call(arguments, 1)); } catch (x) { oops(x); } }
  var heard = 0, asked = 0; // 마지막으로 들은 때, 마지막으로 물어본 때
  setInterval(function () { // 무선이 조용히 끊겨도 대결 중에는 10초 안에 알아채고 다시 이어요
    var t = Date.now(); if (!ws) { if (!stop && !retry && prof()) connect(); return; }
    if (ws.readyState > 1) { drop(); net(); again(); return; } if (ws.readyState !== 1) return;
    var quiet = busy() ? 4000 : 25000; if (t - heard > quiet * 2.4) { drop(); net(); again(); return; }
    if (t - heard > quiet && t - asked > quiet) { asked = t; send('p'); }
  }, 1000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) return; if (!ws) { tries = 0; connect(); } else if (ws.readyState === 1) send('p'); });
  window.addEventListener('online', function () { if (!ws) { tries = 0; connect(); } });
  window.addEventListener('storage', function (e) { if (e.key === 'classlink_profile') check(); });
  function check() { // 반에 새로 참여했거나 번호를 바꿨을 때
    var p = prof(), k = p ? p.code + p.num + p.nick : '', c = who ? who.code + who.num + who.nick : '';
    if (k === c && (ws || !p)) return; if (busy()) return;
    drop(); who = null; R = null; stop = ''; tries = 0; hideInvite(); if (p) connect();
  }

  // ---------------------------------------------------------------- 서버에서 온 말
  var ON = {
    room: function (m) {
      var o = m.now - Date.now(); off = gotOff ? Math.max(off, o) : o; gotOff = true; tries = 0; net();
      var was = R; R = m; if (m.me && m['in']) { wb = m.me.wb; }
      if (follow()) { if (m.h) ss('live_at', String(Date.now())); return along(m); }
      if (m['in'] && m.g === G.id) inside(m); else outside(m, was);
    },
    ps: function (m) { peers = m.l; call('peers', peers); lobbyCount(); },
    rk: function (m) { var p = rk; rk = m; rank(p); },
    got: function (m) { wb = m.wb; wbBtn(true); snd('got'); if (firstWb) { firstWb = false; toast('물풍선을 얻었어요! 던지기를 누르면 앞 친구에게 날아가요', 2600); } },
    hit: function (m) {
      if (mode !== 'play') return;
      var r = call('hit', m.k, m);
      if (m.k !== 'splash') return;
      if (r === true) { toast('방패로 막았어요! 던진 친구: ' + m.by, 1600); return; }
      wet(m.by);
    },
    did: function (m) {
      if (m.wb != null) { wb = m.wb; wbBtn(); }
      if (m.k === 'splash') { if (m.no) toast('지금은 맞힐 친구가 없어요', 1300); else { fly(); snd('throw'); toast(m.to + '에게 던졌어요!', 1300); } }
      call('did', m.k, m);
    },
    x: function (m) { call('x', m.n, m.d); },
    claim: function (m) { if (mode === 'play') call('claim', m.id, { n: m.n, k: m.k, mine: !!who && m.n === who.num }); },
    fin: function (m) { result(m); },
    bye: function (m) {
      stop = m.why; drop(); if (m.why === 'full' || m.why === 'bad') return;
      var was = mode, f = follow(); if (m.why === 'kick') unfollow(); leave(false); hideInvite();
      if (m.why === 'dup') ask('다른 기기에서 이 번호로 들어왔어요', '여기서 할래요', function () { stop = ''; tries = 0; auto = was !== 'off' && !f; connect(); }, '닫기');
      else ask('선생님이 대기실에서 내보냈어요', '확인', G.id === 'wait' ? function () { call('quit'); } : null);
    }
  };
  function along(m) { // 학생 모드: 열린 게임으로 옮겨 가고, 아니면 대기실에서 기다려요
    var open = m.ph === 'lobby' || m.ph === 'count' || m.ph === 'play';
    if (open && m.g !== G.id && SITES[m.g]) { go(m); return; }
    if (m.g === G.id && m.ph !== 'idle') { inside(m); return; }
    if (mode === 'result' && m.ph !== 'idle') return; // 결과는 다음 판이 열릴 때까지 볼 수 있어요
    if (mode === 'count' || mode === 'play') { call('end'); LIVE.on = false; bar(false); count(null); }
    lobby(m);
  }
  function site() { return location.origin === 'null' || !/github\.io$/.test(location.hostname) ? 'https://emelmusekor.github.io' : ''; }
  function go(m) { if (go.on) return; go.on = true; setTimeout(function () { go.on = false; }, 20000); drop(); clearTimeout(retry); location.replace(site() + '/' + SITES[m.g][0] + '/?g=' + m.gr + '&u=' + m.u); }
  function inside(m) {
    hideInvite(); auto = false;
    if (m.ph === 'lobby') { if (mode === 'count' || mode === 'play') { call('end'); LIVE.on = false; bar(false); count(null); } lobby(m); }
    else if (m.ph === 'count' || m.ph === 'play') begin(m);
    else if (m.ph === 'end' && mode !== 'wait' && mode !== 'result') { if (mode === 'play') finish(); else lobby(m); }
  }
  function outside(m, was) {
    var open = m.ph === 'lobby' || m.ph === 'count' || m.ph === 'play';
    if (busy()) {
      if (open && m.g === G.id && was && was.rn === m.rn && no !== m.rn) { send({ t: 'in' }); return; } // 끊긴 사이에 자리가 비었으면 다시 앉아요
      leave(true); if (m.ph === 'idle') toast('선생님이 대결을 닫았어요', 2200);
    }
    if (mode === 'result' && open) leave(true);
    if (!open) { hideInvite(); return; }
    if (auto && m.g === G.id) { auto = false; join(); return; }
    if (no === m.rn) mini(true); else invite(m);
  }
  function join() { hideInvite(); no = 0; if (mode === 'off') call('quit'); if (who && G.id !== 'hub') enter(who); else send({ t: 'in' }); } // 한 번 들어오면 다음 게임도 선생님을 따라가요
  function enter(p) { mark(p); drop(); clearTimeout(retry); retry = null; stop = ''; tries = 0; who = null; R = null; hide('ask'); lobby({ ph: 'load' }); connect(); }
  function leave(home) { // 대결에서 나와 혼자 하는 화면으로
    var w = mode; mode = 'off'; if (w === 'count' || w === 'play') call('end'); LIVE.on = false; M = null; bar(false); count(null); dry(); hide('lob'); hide('res'); hide('ask'); hide('wait'); if (home && w !== 'off') call('quit');
  }
  function out() { if (follow() || G.id === 'wait') { unfollow(); send({ t: 'out' }); if (G.id === 'wait') { leave(true); return; } } if (R) no = R.rn; send({ t: 'out' }); leave(true); if (R && R.ph !== 'idle' && R.ph !== 'end') mini(true); }

  // ---------------------------------------------------------------- 한 판
  function begin(m) {
    if (M && M.rn === m.rn && M.t0 === m.t0 && mode !== 'off') { M.t1 = m.t1; if (mode === 'count' || mode === 'play') send({ t: 'sc', sc: score }); return; }
    hide('lob'); hide('res'); hide('wait'); dry(); loadLook();
    M = { rn: m.rn, t0: m.t0, t1: m.t1, went: false }; score = m.me ? m.me.sc : 0; streak = m.me ? m.me.st : 0; rk = null; wb = m.me ? m.me.wb : 0; clearTimeout(ansT); q = [];
    M.o = { g: m.gr, u: m.u, secs: m.s, seed: m.seed, sc: score, late: now() > m.t0 + 1500, me: { n: who.num, k: who.nick }, peers: peers.slice() };
    mode = 'count'; LIVE.on = true; bar(true); call('prep', M.o); tick();
  }
  function tick() {
    if (!M || (mode !== 'count' && mode !== 'play')) return; var t = now();
    if (!M.went) {
      var l = M.t0 - t;
      if (l > 0) { time(M.t1 - M.t0); count(l > 3000 ? '준비' : String(Math.ceil(l / 1000))); return; }
      M.went = true; mode = 'play'; count(M.o.late ? null : '출발!'); if (!M.o.late) snd('go'); setTimeout(function () { count(null); }, 650); call('go', M.o);
    }
    time(M.t1 - t); if (M.t1 - t <= 0) finish();
  }
  setInterval(tick, 100);
  var lock = null, asking = false; // 기다리거나 대결하는 동안 태블릿 화면이 저절로 꺼지지 않게 해요
  setInterval(function () {
    if (mode === 'lobby' && follow()) { if (ws && R && R.h) ss('live_at', String(Date.now())); else if (stale()) out(); }
    var on = mode !== 'off' && !document.hidden; if (!navigator.wakeLock) return;
    if (on && !lock && !asking) { asking = true; navigator.wakeLock.request('screen').then(function (l) { asking = false; lock = l; l.addEventListener('release', function () { if (lock === l) lock = null; }); }, function () { setTimeout(function () { asking = false; }, 60000); }); }
    else if (!on && lock) { lock.release().catch(function () {}); lock = null; }
  }, 2000);
  var done = null;
  function finish() {
    if (!M || mode === 'wait') return; mode = 'wait'; dry(); var r = call('end') || {}; LIVE.on = false; if (r.sc != null) score = r.sc; done = { sc: score, review: r.review || [] };
    flush(); send({ t: 'sc', sc: score }); bar(false); snd('end'); waitBox(); var my = M; setTimeout(function () { if (mode === 'wait' && M === my) result(null); }, 9000);
  }
  // 점수와 맞고 틀림은 잠깐 모아서 보내요
  var q = [], ansT = null;
  function flush() { clearTimeout(ansT); ansT = null; if (q.length) q.forEach(function (ok) { send({ t: 'a', ok: ok, sc: score }); }); else if (score !== flush.last) send({ t: 'sc', sc: score }); flush.last = score; q = []; }
  function soon() { if (!ansT) ansT = setTimeout(flush, 160); }

  // ---------------------------------------------------------------- 화면
  var host = null, sh = null, E = {}, B = null;
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) p.appendChild(arguments[i]); return p; }
  function button(cls, text, fn) { var b = h('button', cls, text); b.type = 'button'; b.addEventListener('click', function (e) { e.preventDefault(); snd('tap'); fn(e); }); return b; }
  function loadLook() { // 글꼴과 열기구 그림은 처음 쓸 때 불러요
    if (loadLook.p) return loadLook.p;
    if (!document.querySelector('link[href*="family=Jua"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Jua&display=swap'; document.head.appendChild(l); }
    return (loadLook.p = new Promise(function (ok) { if (window.BALLOON) { B = window.BALLOON; ok(); return; } var s = document.createElement('script'); s.src = BASE + 'balloon.js?v=' + VER; s.onload = function () { B = window.BALLOON; ok(); }; s.onerror = function () { ok(); }; document.head.appendChild(s); }));
  }
  function font(t) { try { if (document.fonts) document.fonts.load('20px Jua', t); } catch (e) {} }
  var CSS = [
    ':host{all:initial;position:fixed;inset:0;z-index:99990;pointer-events:none;font-family:Jua,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;color:#1d2b57;-webkit-user-select:none;user-select:none}',
    '*{box-sizing:border-box;margin:0;font-weight:400}',
    '[hidden]{display:none!important}',
    'button{font:inherit;color:inherit;border:0;cursor:pointer;touch-action:manipulation}',
    'button:focus-visible{outline:4px solid #1f6fe5;outline-offset:3px}',
    '.go{background:#ef3e36;color:#fff;font-size:26px;padding:12px 34px 11px;border-radius:14px;box-shadow:0 5px 0 #a8221c}',
    '.go:active{transform:translateY(4px);box-shadow:0 1px 0 #a8221c}',
    '.sub{background:none;font-size:18px;padding:12px 14px;text-decoration:underline;text-underline-offset:4px}',
    // 초대: 열기구에 매단 천
    '.inv{position:absolute;left:50%;top:0;width:min(94vw,420px);transform:translate(-50%,-115%);transition:transform .9s cubic-bezier(.2,.9,.3,1.12);pointer-events:none;display:flex;flex-direction:column;align-items:center}',
    '.inv.on{transform:translate(-50%,0)}',
    '.inv canvas{width:120px;height:176px;margin-bottom:-26px;position:relative;z-index:1}',
    '.sign{pointer-events:auto;width:100%;background:#fffdf4;border:4px solid #1d2b57;border-radius:6px 6px 18px 18px;padding:22px 16px 10px;text-align:center}',
    '.sign b{display:block;font-size:28px;line-height:1.2}.sign span{display:block;font-size:19px;margin:4px 0 12px;color:#44527f}',
    '.mini{pointer-events:auto;position:absolute;left:0;top:50%;margin-top:-38px;width:58px;height:76px;background:#fffdf4;border:3px solid #1d2b57;border-left:0;border-radius:0 16px 16px 0;padding:0}.mini canvas{width:44px;height:64px}',
    // 대기실·결과: 하늘
    '.sky{pointer-events:auto;position:absolute;inset:0;overflow:hidden;background:linear-gradient(#8fd0ff,#e9f7ff 72%)}',
    '.sky>canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:pointer}',
    '.lt{position:absolute;left:0;right:0;top:0;padding:max(14px,2.4vh) 90px 0;text-align:center;word-break:keep-all;text-wrap:balance;pointer-events:none}',
    '.lt h2{font-size:clamp(24px,4.2vw,40px);line-height:1.15;word-break:keep-all;text-wrap:balance}.lt p{font-size:clamp(17px,2.4vw,24px);margin-top:4px;color:#2c4379}',
    '.lb{position:absolute;left:0;right:0;bottom:max(12px,2vh);text-align:center;pointer-events:none;font-size:clamp(16px,2.2vw,22px);color:#fff;text-shadow:0 2px 0 rgba(20,70,40,.55)}',
    '.x{position:absolute;top:max(10px,1.6vh);right:12px;background:rgba(255,253,244,.92);border:3px solid #1d2b57;border-radius:12px;font-size:18px;padding:8px 14px 7px}',
    '.night{background:radial-gradient(2px 2px at 12% 18%,#fff,transparent),radial-gradient(3px 3px at 27% 9%,#ffe9a8,transparent),radial-gradient(2px 2px at 41% 24%,#fff,transparent),radial-gradient(2px 2px at 63% 12%,#fff,transparent),radial-gradient(3px 3px at 78% 27%,#ffe9a8,transparent),radial-gradient(2px 2px at 90% 14%,#fff,transparent),radial-gradient(2px 2px at 8% 46%,#fff,transparent),radial-gradient(2px 2px at 93% 52%,#fff,transparent),radial-gradient(2px 2px at 21% 66%,#cfd8ff,transparent),radial-gradient(2px 2px at 82% 72%,#cfd8ff,transparent),linear-gradient(#1b2350,#3a3f8f 78%,#6a5bb0);color:#fffdf4;overflow:auto;-webkit-overflow-scrolling:touch}',
    '.night .x{color:#1d2b57;position:fixed}',
    '.rs{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:18px 16px 22px;text-align:center}',
    '.rs canvas{width:150px;height:214px;margin-bottom:-6px}',
    '.rs h2{font-size:clamp(38px,8vw,64px);line-height:1.05;color:#ffc629}.rs .r1{font-size:22px}.rs .r2{font-size:19px;color:#cfd8ff}.rs .r3{font-size:17px;color:#cfd8ff;margin-top:16px}',
    '.aw{display:inline-block;background:#ffc629;color:#1d2b57;font-size:22px;padding:8px 20px 7px;margin:6px 4px 0;clip-path:polygon(0 0,100% 0,calc(100% - 10px) 50%,100% 100%,0 100%,10px 50%)}',
    '.rv{width:min(100%,470px);margin-top:10px;background:#fffdf4;color:#1d2b57;border-radius:6px 6px 18px 18px;padding:10px 16px 12px;text-align:left}.rv h3{font-size:18px;color:#44527f;margin-bottom:4px}',
    '.rv div{display:flex;justify-content:space-between;gap:14px;font-size:20px;padding:5px 0;border-top:2px dashed #d9dfef;font-family:"Malgun Gothic","Apple SD Gothic Neo",sans-serif}.rv div b{font-weight:800;flex:1 1 55%}.rv div i{font-style:normal;color:#44527f;text-align:right;word-break:keep-all;flex:1 1 45%}',
    // 순위 줄
    '.bar{pointer-events:auto;position:absolute;left:0;right:0;top:0;height:' + BAR + 'px;background:#1d2b57;color:#fff;display:flex;align-items:center;gap:14px;padding:0 0 0 12px;font-size:19px;white-space:nowrap;overflow:hidden}',
    '.tm{font-size:27px;color:#ffc629;min-width:62px;font-variant-numeric:tabular-nums}.tm.hot{color:#ff7a6e;animation:beat .5s infinite alternate}@keyframes beat{to{transform:scale(1.12)}}',
    '.me{font-size:25px;display:flex;align-items:baseline;gap:3px}.me i{font-style:normal;font-size:16px;color:#cfd8ff}.me.pop{animation:pop .5s}@keyframes pop{35%{transform:scale(1.5);color:#ffc629}}',
    '.nb{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis}.nb:before{content:"";border:7px solid transparent;border-bottom:10px solid #7fe0a5;margin-top:-8px;flex:none}.nb.dn:before{border:7px solid transparent;border-top:10px solid #ff9d8f;margin-top:8px}.nb i{font-style:normal;color:#cfd8ff;font-size:16px}',
    '.sp{flex:1}',
    '.wb{height:100%;padding:0 14px 0 10px;background:#33447c;color:#cfd8ff;font-size:19px;display:flex;align-items:center;gap:7px;flex:none}.wb svg{width:26px;height:32px;opacity:.45}.wb u{display:flex;gap:4px;text-decoration:none}.wb u i{width:10px;height:10px;border-radius:50%;border:2px solid #8fa0d8}.wb u i.f{background:#58c4ff;border-color:#58c4ff}',
    '.wb.on{background:#1f8fff;color:#fff}.wb.on svg{opacity:1}.wb.on u{display:none}.wb.new{animation:glow .55s 3}@keyframes glow{50%{background:#ffc629;color:#1d2b57}}',
    '.wb em{display:none;font-style:normal}.wb.on em{display:block}',
    '.net{font-size:16px;color:#ffc629}',
    '.cnt{position:absolute;inset:' + BAR + 'px 0 0;display:flex;align-items:center;justify-content:center;background:rgba(18,28,66,.38);font-size:min(38vw,230px);color:#fff;text-shadow:0 .05em 0 #1d2b57;pointer-events:auto}.cnt span{animation:drop .9s cubic-bezier(.2,1.5,.4,1)}@keyframes drop{0%{transform:scale(2.1);opacity:0}40%{transform:scale(1);opacity:1}}.cnt.w{font-size:min(20vw,130px)}.cnt.t{background:none;pointer-events:none}',
    '.toast{position:absolute;left:0;right:0;margin:0 auto;width:fit-content;word-break:keep-all;top:' + (BAR + 60) + 'px;transform:translateY(-30px);opacity:0;transition:.22s;background:#fffdf4;border:3px solid #1d2b57;border-radius:14px;font-size:20px;padding:8px 18px 7px;max-width:94vw;text-align:center;line-height:1.25}.toast.on{transform:none;opacity:1}',
    '.wet{position:absolute;inset:' + BAR + 'px 0 0;pointer-events:auto;touch-action:none}.wet canvas{position:absolute;inset:0;width:100%;height:100%}.wet p{position:absolute;left:0;right:0;top:32%;text-align:center;font-size:clamp(26px,5vw,44px);color:#fff;text-shadow:0 3px 0 rgba(10,50,120,.7);pointer-events:none}.wet p small{display:block;font-size:.55em;margin-top:6px}',
    '.fly{position:absolute;width:44px;height:54px;right:40px;top:4px;animation:fly .7s cubic-bezier(.3,0,.7,1) forwards}.fly svg{width:100%;height:100%}@keyframes fly{45%{transform:translate(-30vw,34vh) scale(1.5) rotate(-200deg)}100%{transform:translate(-58vw,-12vh) scale(.6) rotate(-420deg)}}',
    '.box{pointer-events:auto;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(18,28,66,.55);padding:16px}.box>div{background:#fffdf4;border:4px solid #1d2b57;border-radius:6px 6px 20px 20px;padding:22px 24px 14px;text-align:center;max-width:430px}.box p{font-size:24px;line-height:1.35;margin-bottom:16px}',
    '.box.end{background:rgba(18,28,66,.45);color:#fff;font-size:min(24vw,150px);text-shadow:0 .05em 0 #1d2b57}',
    '@media (max-width:620px){.nb.dn,.nb i{display:none}.bar{gap:10px;font-size:17px}.tm{font-size:24px;min-width:54px}.me{font-size:22px}.wb{font-size:17px}}',
    '@media (max-width:420px){.wb em{display:none!important}}',
    '@media (max-height:560px){.inv canvas{width:84px;height:123px;margin-bottom:-18px}.sign{padding:14px 14px 6px}.sign b{font-size:23px}.sign span{margin:2px 0 8px;font-size:17px}.go{font-size:22px;padding:9px 28px 8px}.rs canvas{width:104px;height:148px}}',
    '@media (prefers-reduced-motion:reduce){.inv{transition:none}.cnt span,.wb.new,.tm.hot,.me.pop{animation:none}}'
  ].join('\n');
  var DROP = '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M20 4c9 11 16 18 16 27a16 15 0 0 1-32 0C4 22 11 15 20 4z" fill="#58c4ff" stroke="#fff" stroke-width="2.5"/><path d="M15 3h10l-3 6h-4z" fill="#1f6fe5"/><ellipse cx="13" cy="27" rx="4" ry="7" fill="#fff" opacity=".7" transform="rotate(18 13 27)"/></svg>';
  function ui() {
    if (sh) return; host = document.createElement('div'); host.id = 'lvHost'; sh = host.attachShadow({ mode: 'open' }); var st = document.createElement('style'); st.textContent = CSS; sh.appendChild(st);
    ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'mousemove', 'touchstart', 'touchend', 'touchmove', 'click'].forEach(function (t) { host.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); }); // 아래 게임이 같이 눌리지 않게
    (document.body || document.documentElement).appendChild(host);
  }
  function put(k, e) { ui(); hide(k); E[k] = e; sh.appendChild(e); return e; }
  function hide(k) { var e = E[k]; if (e) { E[k] = null; if (e._stop) e._stop(); e.remove(); } }
  var toastT = null;
  function toast(t, ms) { ui(); if (!E.toast) E.toast = sh.appendChild(h('div', 'toast')); var e = E.toast; e.setAttribute('role', 'status'); e.textContent = t; sh.appendChild(e); void e.offsetWidth; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, ms || 1500); }
  function snd(n) { call('sfx', n); }
  function canvas(cw, ch) { var c = h('canvas'), d = Math.min(2, window.devicePixelRatio || 1); c.width = cw * d; c.height = ch * d; c.getContext('2d').scale(d, d); return c; }
  function title(m) { var s = SITES[m.g] || ['', '']; return s[1]; }

  // 초대
  function invite(m) {
    if (E.inv && E.inv._rn === m.rn && E.inv._ph === m.ph) return; hideInvite(); if (!m.g) return;
    loadLook().then(function () {
      if (!R || R.rn !== m.rn || R.ph !== m.ph || mode !== 'off' || no === m.rn || E.inv) return;
      var mine = m.g === G.id, near = mine || G.id === 'hub', w = h('div', 'inv'), c = canvas(120, 176), s = h('div', 'sign'), live = m.ph === 'play';
      if (B) B.draw(c.getContext('2d'), 60, 56, 46, B.style(who.num), { t: 0.6, sway: 0, flame: 0.9 });
      add(s, h('b', '', near ? (live ? '반 대결을 하고 있어요' : '반 대결이 열렸어요') : (live ? '다른 게임에서 대결 중이에요' : '다른 게임에서 대결이 열렸어요')), h('span', '', title(m) + ' ' + m.u + '단원'));
      s.appendChild(button('go', near ? '들어가기' : '그 게임으로 가기', function () { if (mine) join(); else { mark(who); go(m); } }));
      s.appendChild(button('sub', '나중에', function () { no = m.rn; hideInvite(); mini(true); }));
      add(w, c, s); put('inv', w); w._rn = m.rn; w._ph = m.ph; snd('invite'); void w.offsetWidth; requestAnimationFrame(function () { w.classList.add('on'); }); setTimeout(function () { w.classList.add('on'); }, 60);
    });
  }
  function hideInvite() { hide('inv'); hide('mini'); }
  function mini(on) { // '나중에'를 누른 뒤 다시 들어올 수 있는 작은 단추
    if (!on) { hide('mini'); return; } loadLook().then(function () { if (mode !== 'off' || E.mini || !R || R.ph === 'idle' || R.ph === 'end') return; var b = button('mini', null, function () { no = 0; hide('mini'); invite(R); }), c = canvas(44, 64); b.setAttribute('aria-label', '반 대결 들어가기'); if (B) B.draw(c.getContext('2d'), 22, 20, 17, B.style(who.num), { sway: 0 }); b.appendChild(c); put('mini', b); });
  }

  // 대기실
  function lobby(m) {
    lobby.m = m; if (mode === 'lobby' && E.lob) { E.lob._txt(m); return; }
    hide('res'); hide('wait'); dry(); mode = 'lobby'; M = null; if (G.id === 'hub') return;
    loadLook().then(function () {
      if (mode !== 'lobby' || E.lob) return;
      var w = h('div', 'sky'), c = h('canvas'), t = h('div', 'lt'), h2 = h('h2'), p = h('p'), b = h('div', 'lb'); w.setAttribute('role', 'dialog');
      w._txt = function (x) { w._m = x; say(); };
      function say() { // 남은 시간이 있으면 1초마다 고쳐 써요
        var x = w._m; if (x.ph === 'load') { h2.textContent = (SITES[G.id] || ['', '들어가는 중'])[1]; p.textContent = SITES[G.id] ? '여는 중이에요' : ''; return; } var l = x.w0 ? Math.max(0, Math.ceil((x.w0 - now()) / 1000)) : 0, idle = x.ph === 'idle' || x.ph === 'end' && x.g !== G.id, a = idle ? (x.h ? '곧 시작해요' : '선생님을 기다려요') : title(x) + ' ' + x.u + '단원', c2 = idle ? (x.h ? '선생님이 게임을 고르고 있어요' : '선생님 화면의 코드가 ' + who.code + '인지 봐요') : x.ph === 'end' ? '다음 판을 기다려요' : l ? l + '초 뒤에 출발해요' : x.w0 ? '곧 출발해요' : '선생님이 시작하면 바로 출발해요';
        if (h2.textContent !== a) h2.textContent = a; if (p.textContent !== c2) p.textContent = c2;
      }
      w._txt(lobby.m); var sayT = setInterval(say, 250);
      add(t, h2, p); add(w, c, t, b, button('x', '나가기', out)); put('lob', w); E.lob._cnt = b; lobbyCount(); meadow(w, c); var ms = w._stop; w._stop = function () { clearInterval(sayT); ms(); };
    });
  }
  function lobbyCount() { font(peers.map(function (p) { return p[1]; }).join('')); if (E.lob && E.lob._cnt) E.lob._cnt.textContent = peers.length > 1 ? peers.length + '명 모였어요. 화면을 누르면 내 열기구가 뛰어요' : '화면을 누르면 내 열기구가 뛰어요'; }
  function meadow(w, c) { // 들판에 모인 열기구. 내 것은 앞에 크게
    var x = c.getContext('2d'), live = true, y0 = 0, vy = 0, fl = 0, last = 0, tapAt = 0, calm = false; try { calm = matchMedia('(prefers-reduced-motion:reduce)').matches; } catch (e) {}
    w._stop = function () { live = false; };
    c.addEventListener('pointerdown', function (e) { e.preventDefault(); vy = -520; fl = 0.6; snd('tap'); var t = Date.now(); if (t - tapAt > 220) { tapAt = t; send({ t: 'tap' }); } });
    function hill(W, H, y, a, col, ph) { x.beginPath(); x.moveTo(0, H); for (var i = 0; i <= 24; i++) x.lineTo(W * i / 24, y + Math.sin(i / 24 * Math.PI * 2 * a + ph) * H * 0.03); x.lineTo(W, H); x.closePath(); x.fillStyle = col; x.fill(); }
    var ord = [], pos = {}, seat = {}, first = true; // 친구 자리: 온 차례대로 앉고, 새 친구는 아래에서 떠올라요
    function seats(W, H, n, R0) { // 내 열기구를 비켜, 이름까지 모두 보이는 가장 큰 크기를 찾아요
      var top = H * 0.17, low = H * 0.93, mt = low - R0 * 3.95, r = Math.min(R0 * 0.72, 62), all = [], row, k;
      for (; r > 10; r -= 1) {
        var cw = Math.max(r * 2.7, 46), ch = r * 3.55 + Math.max(14, r * 0.5) + 6, per = Math.max(1, Math.floor((W - 8) / cw)), rows = Math.max(1, Math.floor((low - top) / ch)); all = [];
        for (row = 0; row < rows; row++) for (k = 0; k < per; k++) { var px = W / 2 + (k - (per - 1) / 2) * cw, y = top + row * ch; if (y + ch > mt && Math.abs(px - W / 2) < R0 * 1.12 + cw / 2) continue; all.push([px, y + r * 1.05 + (k % 2) * r * 0.2]); }
        if (all.length >= n) break;
      }
      all.sort(function (a, b) { return Math.hypot(a[0] - W / 2, (a[1] - mt) * 1.3) - Math.hypot(b[0] - W / 2, (b[1] - mt) * 1.3); }); all = all.slice(0, n); all.r = Math.max(r, 11); return all;
    }
    function frame(ts) {
      if (!live) return; requestAnimationFrame(frame); if (ts - last < 30) return; var dt = Math.min(0.06, (ts - last) / 1000 || 0.03), t = ts / 1000; last = ts;
      var d = Math.min(1.5, window.devicePixelRatio || 1), W = w.clientWidth, H = w.clientHeight; if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); } x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
      hill(W, H, H * 0.68, 1, '#a9e09a', 0.4); hill(W, H, H * 0.78, 1.5, '#7fcb76', 2); hill(W, H, H * 0.9, 1, '#4ea85a', 4);
      if (!B) return; var me = who ? who.num : 0, o = peers.filter(function (p) { return p[0] !== me; }), n = o.length;
      var R0 = Math.min(H * 0.125, W * 0.13, 96), i, q, P; ord = ord.filter(function (v) { for (var j = 0; j < n; j++) if (o[j][0] === v) return true; delete pos[v]; return false; }); for (i = 0; i < n; i++) if (ord.indexOf(o[i][0]) < 0) ord.push(o[i][0]);
      if (seat.k !== W + ',' + H + ',' + n) { seat = seats(W, H, n, R0); seat.k = W + ',' + H + ',' + n; }
      for (i = 0; i < n; i++) { q = seat[ord.indexOf(o[i][0])]; if (!q) continue; P = pos[o[i][0]]; if (!P || calm) P = pos[o[i][0]] = { x: q[0], y: calm || first ? q[1] : H + seat.r * 1.2, r: seat.r }; var e = 1 - Math.exp(-dt * 4.5); P.x += (q[0] - P.x) * e; P.y += (q[1] - P.y) * e; P.r += (seat.r - P.r) * e; B.draw(x, P.x, P.y + (calm ? 0 : Math.sin(t * 1.3 + o[i][0]) * P.r * 0.06), P.r, B.style(o[i][0]), { t: calm ? 0 : t, name: o[i][1], fs: Math.max(12, P.r * 0.46) }); }
      if (n) first = false;
      vy += 1500 * dt; y0 = Math.min(0, y0 + vy * dt); if (y0 === 0 && vy > 0) vy = 0; fl = Math.max(0, fl - dt);
      B.draw(x, W / 2, H * 0.93 - R0 * 2.75 + y0 * R0 / 96 * 0.9, R0, B.style(me), { t: calm ? 0 : t, name: who ? who.nick : '', me: 1, flame: fl > 0 ? 1 : 0, squash: y0 === 0 && vy === 0 ? 0 : vy / 2600, fs: Math.max(18, R0 * 0.34) });
    }
    requestAnimationFrame(frame);
  }

  // 순위 줄
  function bar(on) {
    if (!on) { hide('bar'); pad(false); return; }
    var w = h('div', 'bar'), tm = h('span', 'tm'), me = h('span', 'me'), up = h('span', 'nb up'), dn = h('span', 'nb dn'), nt = h('span', 'net'), b = h('button', 'wb'); b.type = 'button'; b.setAttribute('aria-label', '물풍선 던지기'); b.innerHTML = DROP + '<u><i></i><i></i><i></i></u><em>던지기</em>';
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); toss(); }); b.addEventListener('click', function (e) { if (e.detail === 0) toss(); });
    add(w, tm, me, up, dn, h('span', 'sp'), nt, b); put('bar', w); E.bar._ = { tm: tm, me: me, up: up, dn: dn, nt: nt, b: b }; up.hidden = dn.hidden = nt.hidden = true; me.textContent = ''; wbBtn(); net(); pad(true);
  }
  function toss() { if (mode === 'play' && wb > 0) send({ t: 'throw' }); }
  function time(l) { if (!E.bar) return; var s = Math.max(0, Math.ceil(l / 1000)), e = E.bar._.tm, v = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); if (e.textContent !== v) { e.textContent = v; e.classList.toggle('hot', s <= 10 && mode === 'play'); if (s <= 5 && s > 0 && mode === 'play') snd('tick'); } }
  function rank(p) {
    if (!E.bar || !rk) return; var b = E.bar._;
    b.me.textContent = ''; add(b.me, h('i', '', rk.n + '명 중'), document.createTextNode(rk.r + '등'));
    if (p && p.r > rk.r) { b.me.classList.remove('pop'); void b.me.offsetWidth; b.me.classList.add('pop'); snd('up'); }
    side(b.up, rk.up, '점 앞'); side(b.dn, rk.dn, '점 뒤');
    call('rank', rk);
  }
  function side(e, v, t) { e.hidden = !v; if (!v) return; font(v[0]); e.textContent = ''; var d = Math.abs(v[1] - score); add(e, document.createTextNode(v[0]), h('i', '', d ? d + t : '같은 점수')); }
  function wbBtn(isNew) { if (!E.bar) return; var b = E.bar._.b, f = b.querySelectorAll('u i'), i; b.classList.toggle('on', wb > 0); b.querySelector('em').textContent = wb > 1 ? '던지기 ' + wb : '던지기'; for (i = 0; i < 3; i++) f[i].className = i < streak % 3 ? 'f' : ''; if (isNew) { b.classList.remove('new'); void b.offsetWidth; b.classList.add('new'); } }
  function net() { if (E.bar) { var bad = !ws || ws.readyState !== 1; E.bar._.nt.hidden = !bad; E.bar._.nt.textContent = '다시 잇는 중'; } }
  var padSave = null;
  function pad(on) {
    var a = document.querySelector('#app'), d = document.documentElement, H = BAR; if (on === !!padSave) return;
    d.classList.toggle('lv-on', on); d.style.setProperty('--lvh', on ? H + 'px' : '0px');
    if (G.pad) { padSave = on ? {} : null; call('pad', on, H); }
    else if (on) { var fix = a && /fixed|absolute/.test(getComputedStyle(a).position); padSave = { a: fix ? a : null, top: a ? a.style.top : '', bp: document.body.style.paddingTop, bs: document.body.style.boxSizing }; if (fix) a.style.top = H + 'px'; else { document.body.style.boxSizing = 'border-box'; document.body.style.paddingTop = H + 'px'; } }
    else { if (padSave.a) padSave.a.style.top = padSave.top; else { document.body.style.paddingTop = padSave.bp; document.body.style.boxSizing = padSave.bs; } padSave = null; }
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  function count(t) { if (t == null) { hide('cnt'); count.t = null; return; } if (count.t === t) return; count.t = t; var e = h('div', 'cnt' + (t.length > 1 ? ' w' : '') + (t === '출발!' ? ' t' : '')); e.appendChild(h('span', '', t)); put('cnt', e); if (/^\d$/.test(t)) snd('count'); }

  // 물풍선에 맞음: 물이 흘러내리고, 문지르면 빨리 마른다
  function dry() { hide('wet'); }
  function wet(by) {
    dry(); snd('splash'); var w = h('div', 'wet'), c = h('canvas'), p = h('p', '', by + '의 물풍선!'); p.appendChild(h('small', '', '문질러서 닦아요')); add(w, c, p); put('wet', w); if (E.toast) sh.appendChild(E.toast);
    var W = c.width = Math.max(1, Math.round(w.clientWidth / 2)), H = c.height = Math.max(1, Math.round(w.clientHeight / 2)), x = c.getContext('2d'), t0 = performance.now(), live = true, cells = {}, nc = 0, end = WET_MS, i;
    w._stop = function () { live = false; };
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(120,200,255,.93)'); g.addColorStop(1, 'rgba(40,130,240,.9)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    function bead(bx, by, r) { var bg = x.createLinearGradient(0, by - r, 0, by + r); bg.addColorStop(0, 'rgba(24,96,206,.62)'); bg.addColorStop(1, 'rgba(190,232,255,.85)'); x.fillStyle = bg; x.beginPath(); x.moveTo(bx, by - r * 1.25); x.bezierCurveTo(bx + r * 0.75, by - r * 0.7, bx + r, by - r * 0.1, bx + r, by + r * 0.25); x.arc(bx, by + r * 0.25, r, 0, Math.PI); x.bezierCurveTo(bx - r, by - r * 0.1, bx - r * 0.75, by - r * 0.7, bx, by - r * 1.25); x.fill(); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.ellipse(bx - r * 0.38, by - r * 0.12, r * 0.13, r * 0.3, 0.35, 0, 7); x.fill(); }
    for (i = 0; i < 9; i++) { var sx = W * (0.06 + i * 0.11 + Math.random() * 0.05), sl = H * (0.25 + Math.random() * 0.6), sw = 5 + Math.random() * 9, sg = x.createLinearGradient(sx, 0, sx, sl); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(255,255,255,.34)'); x.fillStyle = sg; x.beginPath(); x.moveTo(sx - sw / 2, 0); x.lineTo(sx + sw / 2, 0); x.lineTo(sx + sw / 2, sl); x.arc(sx, sl, sw * 0.8, 0, Math.PI); x.closePath(); x.fill(); }
    for (i = 0; i < 46; i++) { var a = i * 2.399, d = Math.sqrt(i / 46) * 0.72; bead(W * (0.5 + Math.cos(a) * d), H * (0.46 + Math.sin(a) * d), Math.min(W, H) * (i % 7 === 0 ? 0.085 : 0.018 + Math.random() * 0.035)); }
    function rub(e) { var b = c.getBoundingClientRect(), px = (e.clientX - b.left) / 2, py = (e.clientY - b.top) / 2, r = Math.max(34, Math.min(W, H) * 0.16), k; x.globalCompositeOperation = 'destination-out'; var q = x.createRadialGradient(px, py, r * 0.3, px, py, r); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; k = Math.floor(px / W * 6) + ',' + Math.floor(py / H * 5); if (!cells[k]) { cells[k] = 1; if (++nc >= 14) end = Math.min(end, performance.now() - t0 + 160); } }
    w.addEventListener('pointerdown', rub); w.addEventListener('pointermove', rub);
    (function run() { if (!live) return; var t = performance.now() - t0; if (t >= end) { dry(); return; } c.style.opacity = Math.min(1, (end - t) / 420); p.style.opacity = t > 1300 ? Math.max(0, 1 - (t - 1300) / 300) : 1; x.globalCompositeOperation = 'destination-out'; for (var j = 0; j < 3; j++) { x.beginPath(); x.ellipse(Math.random() * W, t / WET_MS * H * 1.1 * Math.random(), 5, 16, 0, 0, 7); x.fillStyle = 'rgba(0,0,0,.22)'; x.fill(); } x.globalCompositeOperation = 'source-over'; requestAnimationFrame(run); })();
    setTimeout(function () { if (E.wet === w) dry(); }, WET_MS + 200);
  }
  function fly() { ui(); var e = h('div', 'fly'); e.innerHTML = DROP; sh.appendChild(e); setTimeout(function () { e.remove(); }, 720); }

  // 끝
  function waitBox() { var e = h('div', 'box end'); e.appendChild(h('span', '', '끝!')); put('wait', e); }
  function result(m) {
    hide('wait'); hide('lob'); dry(); if (!done) done = { sc: m ? m.sc : score, review: [] }; mode = 'result'; var f = done; done = null;
    loadLook().then(function () {
      if (mode !== 'result') return; var w = h('div', 'sky night'), b = h('div', 'rs'), c = canvas(150, 214), top = m && m.r <= Math.max(3, Math.ceil(m.n / 2));
      if (B) B.draw(c.getContext('2d'), 75, m && m.r === 1 ? 78 : 66, 54, B.style(who.num), { t: 1, sway: 0, flame: 0.9, crown: m && m.r === 1 });
      add(b, c, h('h2', '', !m ? f.sc + '점' : top ? m.r + '등!' : m.ok + '문제 맞혔어요'));
      if (m) {
        add(b, h('div', 'r1', top ? m.n + '명 가운데 ' + m.r + '등, ' + m.ok + '문제 맞혔어요' : m.n + '명 가운데 ' + m.r + '등'));
        if (m.my && m.my.length) { var a = h('div'); m.my.forEach(function (k) { if (AWARD[k]) a.appendChild(h('span', 'aw', AWARD[k])); }); b.appendChild(a); }
        add(b, h('div', 'r2', '우리 반이 함께 맞힌 문제 ' + m.all + '개' + (m.prev && m.all > m.prev ? ', 지난 판보다 ' + (m.all - m.prev) + '개 더' : '')));
      } else add(b, h('div', 'r2', '순위는 선생님 화면에서 봐요'));
      if (f.review.length) { var v = h('div', 'rv'); v.appendChild(h('h3', '', '다시 볼 말')); f.review.slice(0, 4).forEach(function (q) { add(v, add(h('div'), h('b', '', q[0]), h('i', '', q[1] || ''))); }); b.appendChild(v); }
      if (m) b.appendChild(h('div', 'r3', '다음 판이 열리면 저절로 넘어가요'));
      add(w, b, button('x', '나가기', out)); put('res', w); snd(m && m.r <= 3 ? 'win' : 'fin');
    });
  }
  function ask(text, yes, fn, noText) { var e = h('div', 'box'), d = h('div'); add(d, h('p', '', text), button('go', yes, function () { hide('ask'); if (fn) fn(); })); if (noText) d.appendChild(button('sub', noText, function () { hide('ask'); })); e.appendChild(d); put('ask', e); }

  // 태블릿의 '뒤로': 대결 중에는 한 번 물어봐요
  window.addEventListener('popstate', function (e) {
    if (!busy() && mode !== 'result') return; e.stopImmediatePropagation(); try { history.pushState({ clBack: 1 }, ''); } catch (x) {}
    if (mode === 'result' || mode === 'lobby') out(); else if (!E.ask) ask('대결에서 나갈까요?', '계속 할래요', null, '나가기'), E.ask.querySelector('.sub').addEventListener('click', out);
  }, true);

  var LIVE = window.LIVE = {
    on: false, id: G.id,
    answer: function (ok, sc) { if (!LIVE.on || mode !== 'play') return; if (sc != null) score = Math.max(0, Math.round(sc)); streak = ok ? streak + 1 : 0; q.push(ok ? 1 : 0); wbBtn(); soon(); },
    score: function (sc) { if (!LIVE.on || mode !== 'play') return; score = Math.max(0, Math.round(sc)); soon(); },
    hit: function (k, to, v) { if (LIVE.on && mode === 'play') { flush(); send({ t: 'hit', k: k, to: to, v: v || 0 }); } },
    send: function (d) { if (busy()) send({ t: 'x', d: String(d).slice(0, 120) }); },
    claim: function (id, txt) { if (LIVE.on && mode === 'play') send({ t: 'claim', id: String(id), txt: txt || '' }); }, // 반에 하나뿐인 것을 먼저 잡기. 결과는 LIVE_GAME.claim(id, {n, k, mine})
    left: function () { return M ? Math.max(0, M.t1 - now()) : 0; },
    peers: function () { return peers; }, me: function () { return who ? { n: who.num, k: who.nick } : null; }, rank: function () { return rk; },
    toast: toast, prof: prof, enter: enter, // 대기 화면에서 '들어가기'
    get mode() { return mode; }
  };
  function boot() {
    ui(); if (G.id === 'hub' || stale()) unfollow(); else if (follow()) lobby({ ph: 'load' }); // 학생 모드로 옮겨 왔으면 게임 첫 화면 대신 대기실부터
    if (window.CL && CL.ready) { try { CL.ready(function () { setTimeout(check, 0); }); } catch (e) {} } setTimeout(connect, 150 + Math.random() * 500); setInterval(check, 3000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
