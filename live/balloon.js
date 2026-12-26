/* 열기구 그림 — 선생님 화면(TV)과 학생 대기실이 함께 써요. 번호마다 무늬가 정해져 있어 친구가 자기 것을 바로 찾아요.
 * BALLOON.style(번호) → 무늬   BALLOON.draw(ctx, x, y, r, 무늬, {t, flame, wet, crown, name, me, sway, dim, tag})
 * x, y 는 풍선 머리 가운데, r 은 머리 반지름. 바구니는 y + 2r, 이름표는 그 아래 */
(function () {
  'use strict';
  var C = { red: '#ef3e36', org: '#ff8a1f', yel: '#ffc629', grn: '#17a567', teal: '#14b1c4', blu: '#1f6fe5', ind: '#4b49c9', pur: '#8a4be0', pnk: '#ff6fa5', wht: '#fff8ea' };
  // [바탕, 줄, 띠]
  var SETS = [
    [C.red, C.wht, C.yel], [C.blu, C.yel, C.wht], [C.grn, C.wht, C.red], [C.pur, C.pnk, C.yel], [C.org, C.wht, C.blu],
    [C.teal, C.wht, C.org], [C.pnk, C.wht, C.pur], [C.yel, C.red, C.wht], [C.ind, C.teal, C.wht], [C.red, C.yel, C.ind],
    [C.blu, C.wht, C.red], [C.grn, C.yel, C.wht], [C.pur, C.wht, C.teal], [C.org, C.yel, C.red], [C.teal, C.yel, C.ind], [C.pnk, C.yel, C.blu]
  ];
  var PATS = 6; // 0 세로줄 1 가운데 띠 2 지그재그 3 소용돌이 4 체크 5 별
  function style(n) { n = Math.max(1, n | 0); var k = n * 37 % 96, s = SETS[k % 16]; return { a: s[0], b: s[1], c: s[2], p: (k >> 4) % PATS, id: n }; } // 1~96번이 모두 다른 무늬
  // 머리 모양: y(-1 꼭대기 ~ 1.32 입구) 에서의 반지름
  function rad(y) { if (y <= 0) return Math.sqrt(Math.max(0, 1 - y * y)); var k = y / 1.32; return 0.2 + 0.8 * Math.pow(Math.max(0, 1 - Math.pow(k, 1.85)), 0.95); }
  function shade(hex, k) { var n = parseInt(hex.slice(1), 16), f = function (v) { return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); }; return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')'; }
  function at(k) { return k < 0.45 ? -Math.cos(k / 0.45 * Math.PI / 2) : (k - 0.45) / 0.55 * 1.32; } // 꼭대기는 촘촘하게
  function outline(c, r) { var i, y, n = 44; c.beginPath(); for (i = 0; i <= n; i++) { y = at(i / n); c.lineTo(rad(y) * r, y * r); } for (i = n; i >= 0; i--) { y = at(i / n); c.lineTo(-rad(y) * r, y * r); } c.closePath(); }
  function quad(c, r, f0, f1, y0, y1, col) { // 두 세로 솔기 사이, y0~y1 조각
    var i, n = y0 <= -1 ? 18 : 9, y, e = y0 <= -1 ? 2 : 1; c.beginPath();
    for (i = 0; i <= n; i++) { y = y0 + (y1 - y0) * Math.pow(i / n, e); c.lineTo(Math.sin(f0) * rad(y) * r, y * r); }
    for (i = n; i >= 0; i--) { y = y0 + (y1 - y0) * Math.pow(i / n, e); c.lineTo(Math.sin(f1) * rad(y) * r, y * r); }
    c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = col; c.lineWidth = 0.6; c.stroke();
  }
  function star(c, x, y, r, col) { c.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = col; c.fill(); }
  function envelope(c, r, s) {
    var N = 8, H = Math.PI / 2, i, k, f = function (j) { return -H + Math.PI * j / N; };
    for (i = 0; i < N; i++) {
      var odd = i % 2, A = odd ? s.b : s.a;
      if (s.p === 1) { quad(c, r, f(i), f(i + 1), -1, -0.34, s.a); quad(c, r, f(i), f(i + 1), -0.34, 0.26, odd ? s.b : s.c); quad(c, r, f(i), f(i + 1), 0.26, 1.32, s.a); }
      else if (s.p === 2) { quad(c, r, f(i), f(i + 1), -1, 1.32, s.a); }
      else if (s.p === 3) { for (k = 0; k < 9; k++) quad(c, r, f(i), f(i + 1), -1 + 2.32 * k / 9, -1 + 2.32 * (k + 1) / 9, [s.a, s.a, s.b, s.c][(i + k) % 4]); }
      else if (s.p === 4) { for (k = 0; k < 7; k++) quad(c, r, f(i), f(i + 1), -1 + 2.32 * k / 7, -1 + 2.32 * (k + 1) / 7, k > 1 && k < 5 ? ((i + k) % 2 ? s.b : s.a) : (k === 1 || k === 5 ? s.c : s.a)); }
      else if (s.p === 5) quad(c, r, f(i), f(i + 1), -1, 1.32, s.a);
      else quad(c, r, f(i), f(i + 1), -1, 1.32, A);
    }
    if (s.p === 2) [[-0.36, s.b], [0.02, s.c], [0.4, s.b]].forEach(function (z) { // 지그재그 띠
      c.beginPath(); var m = 12, j, fy = function (j, d) { return z[0] + (j % 2 ? 0.15 : -0.05) + d; };
      for (j = 0; j <= m; j++) c.lineTo(Math.sin(-H + Math.PI * j / m) * rad(fy(j, 0)) * r, fy(j, 0) * r);
      for (j = m; j >= 0; j--) c.lineTo(Math.sin(-H + Math.PI * j / m) * rad(fy(j, 0.17)) * r, fy(j, 0.17) * r);
      c.closePath(); c.fillStyle = z[1]; c.fill();
    });
    if (s.p === 5) { star(c, 0, -0.06 * r, 0.5 * r, s.b); [[-0.68, -0.34], [0.68, -0.34], [-0.42, 0.62], [0.42, 0.62], [0, -0.74]].forEach(function (z) { star(c, z[0] * r, z[1] * r, 0.16 * r, s.c); }); quad(c, r, -H, H, 0.94, 1.32, s.b); }
    else if (s.p !== 3) quad(c, r, -H, H, 1.02, 1.32, s.p === 0 ? s.c : s.b);
    c.save(); outline(c, r); c.clip();
    c.strokeStyle = 'rgba(29,43,87,.16)'; c.lineWidth = Math.max(0.6, r * 0.018); // 솔기
    for (i = 1; i < N; i++) { c.beginPath(); for (k = 0; k <= 16; k++) { var y = -1 + 2.32 * k / 16; c.lineTo(Math.sin(f(i)) * rad(y) * r, y * r); } c.stroke(); }
    var g = c.createRadialGradient(-0.42 * r, -0.5 * r, r * 0.08, 0.05 * r, 0.05 * r, r * 1.35); g.addColorStop(0, 'rgba(255,255,255,.62)'); g.addColorStop(0.28, 'rgba(255,255,255,.12)'); g.addColorStop(0.62, 'rgba(29,30,90,0)'); g.addColorStop(1, 'rgba(29,30,90,.42)');
    c.fillStyle = g; c.fillRect(-r * 1.1, -r * 1.1, r * 2.2, r * 2.6); c.restore();
    outline(c, r); c.strokeStyle = shade(s.a, -0.42); c.lineWidth = Math.max(0.8, r * 0.035); c.stroke();
  }
  function basket(c, r) {
    var y0 = 1.32 * r, y1 = 1.78 * r, w0 = 0.2 * r, w = 0.26 * r, h = 0.34 * r; c.lineCap = 'round';
    c.strokeStyle = '#6b4a2c'; c.lineWidth = Math.max(0.7, r * 0.025); [-1, -0.36, 0.36, 1].forEach(function (k) { c.beginPath(); c.moveTo(k * w0, y0); c.lineTo(k * w * 0.95, y1); c.stroke(); });
    c.beginPath(); c.moveTo(-w, y1); c.lineTo(w, y1); c.lineTo(w * 0.8, y1 + h); c.quadraticCurveTo(0, y1 + h * 1.18, -w * 0.8, y1 + h); c.closePath(); c.fillStyle = '#b9793c'; c.fill();
    c.save(); c.clip(); c.strokeStyle = 'rgba(92,52,18,.5)'; c.lineWidth = Math.max(0.5, r * 0.022); for (var i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(i * w / 3.4, y1); c.lineTo(i * w / 4, y1 + h * 1.2); c.stroke(); } c.beginPath(); c.moveTo(-w, y1 + h * 0.5); c.lineTo(w, y1 + h * 0.5); c.stroke(); c.restore();
    c.strokeStyle = '#7a4a1e'; c.lineWidth = Math.max(1, r * 0.075); c.beginPath(); c.moveTo(-w * 1.02, y1); c.lineTo(w * 1.02, y1); c.stroke();
  }
  var cache = {}, count = 0;
  function sprite(s, r) { // 크기 단계별로 한 번만 그려 두고 찍어요
    var q = Math.max(8, Math.round(r / 3) * 3), key = [s.a, s.b, s.c, s.p, q].join(); if (cache[key]) return cache[key];
    if (++count > 220) { cache = {}; count = 1; }
    var d = Math.min(2, window.devicePixelRatio || 1), cv = document.createElement('canvas'), W = Math.ceil(q * 2.3), H = Math.ceil(q * 3.4); cv.width = W * d; cv.height = H * d;
    var c = cv.getContext('2d'); c.scale(d, d); c.translate(W / 2, q * 1.1); basket(c, q); envelope(c, q, s); return (cache[key] = { cv: cv, q: q, W: W, H: H });
  }
  function rr(c, x, y, w, h, q) { c.beginPath(); c.moveTo(x + q, y); c.arcTo(x + w, y, x + w, y + h, q); c.arcTo(x + w, y + h, x, y + h, q); c.arcTo(x, y + h, x, y, q); c.arcTo(x, y, x + w, y, q); c.closePath(); }
  function crown(c, x, y, w) { c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w * 1.12, y - w * 0.95); c.lineTo(x - w * 0.48, y - w * 0.48); c.lineTo(x, y - w * 1.25); c.lineTo(x + w * 0.48, y - w * 0.48); c.lineTo(x + w * 1.12, y - w * 0.95); c.lineTo(x + w, y); c.closePath(); c.fillStyle = '#ffc629'; c.strokeStyle = '#a86400'; c.lineWidth = Math.max(1, w * 0.13); c.lineJoin = 'round'; c.fill(); c.stroke(); c.fillStyle = '#ef3e36'; c.beginPath(); c.arc(x, y - w * 0.32, w * 0.16, 0, 7); c.fill(); }
  function draw(c, x, y, r, s, o) {
    o = o || {}; var t = o.t || 0, sway = (o.sway == null ? 1 : o.sway) * Math.sin(t * 0.9 + s.id * 1.7) * 0.045, k;
    c.save(); c.translate(x, y); c.rotate(sway); if (o.squash) c.scale(1 + o.squash * 0.12, 1 - o.squash * 0.1); if (o.dim) c.globalAlpha = 1 - o.dim;
    if (o.flame > 0) { var fl = o.flame * (0.8 + 0.2 * Math.sin(t * 38 + s.id)), g = c.createRadialGradient(0, r * 1.2, 0, 0, r * 1.2, r * 1.1 * fl + 0.01); g.addColorStop(0, 'rgba(255,214,110,.75)'); g.addColorStop(1, 'rgba(255,170,60,0)'); c.fillStyle = g; c.fillRect(-r * 1.3, 0, r * 2.6, r * 2.5); }
    var sp = sprite(s, r), z = r / sp.q; c.drawImage(sp.cv, -sp.W / 2 * z, -sp.q * 1.1 * z, sp.W * z, sp.H * z);
    if (o.flame > 0) { c.beginPath(); c.moveTo(-r * 0.09, r * 1.74); c.quadraticCurveTo(-r * 0.17, r * 1.5, 0, r * (1.62 - 0.62 * fl)); c.quadraticCurveTo(r * 0.17, r * 1.5, r * 0.09, r * 1.74); c.closePath(); c.fillStyle = '#ff8a1f'; c.fill(); c.beginPath(); c.ellipse(0, r * 1.6, r * 0.055, r * 0.15 * fl + 0.1, 0, 0, 7); c.fillStyle = '#fff3b0'; c.fill(); }
    if (o.wet > 0) { c.save(); outline(c, r); c.clip(); c.fillStyle = 'rgba(70,160,255,' + 0.42 * o.wet + ')'; c.fillRect(-r * 1.1, -r * 1.1, r * 2.2, r * 2.6); c.restore(); c.fillStyle = 'rgba(120,200,255,' + 0.95 * o.wet + ')'; for (k = 0; k < 7; k++) { var dx = Math.sin(k * 2.4 + 0.5) * r * 0.85, dy = r * (0.2 + ((t * 1.5 + k * 0.37) % 1) * 1.8); c.beginPath(); c.moveTo(dx, dy - r * 0.16); c.quadraticCurveTo(dx + r * 0.1, dy + r * 0.05, dx, dy + r * 0.07); c.quadraticCurveTo(dx - r * 0.1, dy + r * 0.05, dx, dy - r * 0.16); c.fill(); } }
    if (o.crown) crown(c, 0, -r * 1.02, r * 0.34);
    c.restore();
    if (o.name) { var fs = o.fs || Math.max(12, r * 0.42), ty = y + r * 2.2 + fs * 0.75; c.font = '400 ' + fs + 'px Jua,"Malgun Gothic",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; var tw = c.measureText(o.name).width, pw = tw + fs * 0.9, ph = fs * 1.42; if (o.dim) c.globalAlpha = 1 - o.dim; rr(c, x - pw / 2, ty - ph / 2, pw, ph, ph / 2); c.fillStyle = o.me ? '#ffc629' : 'rgba(255,255,255,.94)'; c.fill(); c.fillStyle = '#1d2b57'; c.fillText(o.name, x, ty + fs * 0.05); c.globalAlpha = 1; }
  }
  window.BALLOON = { style: style, draw: draw, crown: crown, colors: C, star: star, round: rr };
})();
