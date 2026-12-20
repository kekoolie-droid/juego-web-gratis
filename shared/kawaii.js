/* Motor compartido de Juegos Kawaii: audio sintetizado, música procedural
   larga (no se repite), efectos, partículas, sprites pixel, UI y controles. Sin dependencias. */
(function () {
  'use strict';
  var AC = null, OUT, MG, SG, muted = false, mus = null, mt = null;
  var K = { keys: {}, hit: {} };
  var GAMES = [['mochi', 'Mochi Saltarín', '🐾'], ['bloques', 'Bloques Neon', '🧱'], ['emparejar', 'Memoria Neon', '🃏'], ['damas', 'Damas Neon', '♟️'], ['bingo', 'Bingo Neon', '🎱'], ['rasca', 'Rasca Neon', '🎰']];
  window.K = K;

  function ctx() {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      OUT = AC.createGain(); OUT.gain.value = 0.9; OUT.connect(AC.destination);
      MG = AC.createGain(); MG.gain.value = 0.2; MG.connect(OUT);   // música
      SG = AC.createGain(); SG.gain.value = 0.5; SG.connect(OUT);   // efectos
    }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  K.unlock = function () { try { ctx(); } catch (e) {} };

  function tone(type, f, t, dur, vol, dest, slide) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || SG); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, vol, dest, f, hp) {
    var n = Math.floor(AC.sampleRate * dur), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0), i;
    for (i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var s = AC.createBufferSource(), g = AC.createGain(), fl = AC.createBiquadFilter();
    s.buffer = b; fl.type = hp ? 'highpass' : 'lowpass'; fl.frequency.value = f || 4000;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || SG); s.start(t); s.stop(t + dur + 0.02);
  }

  var SFX = {
    jump:    function (t) { tone('square', 320, t, 0.14, 0.12, null, 700); },
    djump:   function (t) { tone('triangle', 500, t, 0.14, 0.15, null, 1000); },
    land:    function (t) { noise(t, 0.05, 0.08, null, 600); },
    coin:    function (t) { tone('square', 988, t, 0.08, 0.1); tone('square', 1319, t + 0.07, 0.16, 0.1); },
    hurt:    function (t) { tone('sawtooth', 300, t, 0.3, 0.12, null, 80); },
    stomp:   function (t) { tone('square', 520, t, 0.1, 0.12, null, 1040); },
    pop:     function (t) { tone('sine', 600, t, 0.12, 0.25, null, 1400); },
    combo:   function (t, p) { tone('sine', 523 * Math.pow(2, (p || 0) / 12), t, 0.15, 0.2); },
    ok:      function (t) { [523, 659, 784].forEach(function (f, i) { tone('triangle', f, t + i * 0.07, 0.2, 0.2); }); },
    bad:     function (t) { tone('triangle', 220, t, 0.25, 0.2, null, 110); },
    win:     function (t) { [523, 659, 784, 1046, 784, 1046].forEach(function (f, i) { tone('square', f, t + i * 0.12, 0.2, 0.12); }); },
    lose:    function (t) { [392, 349, 311, 262].forEach(function (f, i) { tone('triangle', f, t + i * 0.18, 0.3, 0.2); }); },
    click:   function (t) { tone('square', 800, t, 0.03, 0.08); },
    move:    function (t) { tone('square', 440, t, 0.03, 0.05); },
    rotate:  function (t) { tone('square', 660, t, 0.04, 0.06, null, 990); },
    drop:    function (t) { noise(t, 0.08, 0.25, null, 900); tone('sine', 140, t, 0.12, 0.3, null, 50); },
    clear:   function (t) { [660, 784, 988, 1318].forEach(function (f, i) { tone('square', f, t + i * 0.05, 0.12, 0.12); }); },
    whoosh:  function (t) { noise(t, 0.15, 0.12, null, 1200, true); },
    swap:    function (t) { tone('triangle', 600, t, 0.08, 0.15, null, 900); },
    tick:    function (t) { tone('square', 1500, t, 0.02, 0.04); },
    gameover:function (t) { [440, 370, 311, 262, 196].forEach(function (f, i) { tone('triangle', f, t + i * 0.2, 0.35, 0.22); }); }
  };
  K.sfx = function (n, p) {
    if (muted) return; ctx();
    var f = SFX[n]; if (f) f(AC.currentTime + 0.01, p || 0);
  };
  K.toggleSound = function () {
    muted = !muted; if (OUT) OUT.gain.value = muted ? 0 : 0.9; return muted;
  };

  /* ---------- Música procedural: secciones de 64 pasos (4 compases) por acorde,
     generadas con semilla y cambiando cada sección -> no se repite en bucle. ---------- */
  var SC = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], pent: [0, 2, 4, 7, 9] };
  function R(s) {
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function sec(o, idx) {
    var r = R(o.seed * 131 + idx * 7919), sc = SC[o.scale || 'maj'], P = o.prog, root = o.root || 60;
    var S = P.length * 64, d = { S: S, lead: {}, bass: {}, kick: {}, snare: {}, hat: {}, wave: o.wave || 'square' };
    var cur = Math.floor(r() * 4), busy = -1, s, i;
    function nm(x) { var L = sc.length, q = ((x % L) + L) % L; return root + 12 * Math.floor(x / L) + sc[q]; }
    for (s = 0; s < S; s++) {
      var deg = P[(s >> 6) % P.length], ch = [deg, deg + 2, deg + 4];
      if (s % 2 === 0 && s > busy && r() < 0.7) {
        if (s % 8 === 0) {
          var best = ch[0];
          for (i = 1; i < 3; i++) if (Math.abs(ch[i] - cur) < Math.abs(best - cur)) best = ch[i];
          cur = best;
        } else {
          cur = Math.max(-3, Math.min(10, cur + [-2, -1, -1, 1, 1, 2, 0, 3][Math.floor(r() * 8)]));
        }
        var len = r() < 0.25 ? 4 : 2;
        d.lead[s] = { m: nm(cur), l: len }; busy = s + len - 1;
      }
      if (s % 8 === 0) d.bass[s] = nm(deg) - 12;
      if (s % 16 === 12 && r() < 0.4) d.bass[s] = nm(deg + 4) - 12;
      if (s % 16 === 0 || (s % 16 === 10 && r() < 0.35)) d.kick[s] = 1;
      if (s % 8 === 4) d.snare[s] = 1;
      if (s % 2 === 0 && r() < 0.8) d.hat[s] = 1;
    }
    return d;
  }
  function pump() {
    if (!mus) return;
    var end = AC.currentTime + 0.25;
    while (mus.t < end) {
      var d = mus.d, s = mus.s, t = mus.t, st = mus.st, n = d.lead[s];
      if (n) tone(d.wave, mtof(n.m), t, n.l * st * 0.9, 0.09, MG);
      if (d.bass[s] !== undefined) tone('triangle', mtof(d.bass[s]), t, st * 6, 0.3, MG);
      if (d.kick[s]) tone('sine', 150, t, 0.14, 0.6, MG, 42);
      if (d.snare[s]) noise(t, 0.12, 0.25, MG, 1800, true);
      if (d.hat[s]) noise(t, 0.03, 0.07, MG, 7000, true);
      mus.t += st;
      if (++mus.s >= d.S) { mus.s = 0; mus.i++; mus.d = sec(mus.o, mus.i); }
    }
  }
  /* o: {seed, bpm, root (midi), scale 'maj'|'min'|'pent', prog [grados], wave} */
  K.music = function (o) {
    ctx(); K.stopMusic();
    mus = { o: o, i: 0, s: 0, st: 60 / o.bpm / 4, t: AC.currentTime + 0.15 };
    mus.d = sec(o, 0);
    mt = setInterval(pump, 40); pump();
  };
  K.stopMusic = function () { clearInterval(mt); mt = null; mus = null; };

  /* ---------- Partículas y textos flotantes ---------- */
  K.Fx = function () { this.ps = []; this.ts = []; };
  K.Fx.prototype = {
    burst: function (x, y, c, n, sp) {
      n = n || 12; sp = sp || 3;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.283, v = sp * (0.4 + Math.random() * 0.8);
        this.ps.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, l: 1, c: c || '#ff9cc2', s: Math.random() < 0.5 ? 2 : 3 });
      }
    },
    text: function (x, y, s, c) { this.ts.push({ x: x, y: y, s: s, c: c || '#2b1a3a', l: 1 }); },
    update: function (dt) {
      var k = dt * 60, i;
      for (i = this.ps.length - 1; i >= 0; i--) {
        var p = this.ps[i]; p.x += p.vx * k; p.y += p.vy * k; p.vy += 0.12 * k; p.l -= dt * 1.8;
        if (p.l <= 0) this.ps.splice(i, 1);
      }
      for (i = this.ts.length - 1; i >= 0; i--) {
        var t = this.ts[i]; t.y -= 30 * dt; t.l -= dt * 1.1;
        if (t.l <= 0) this.ts.splice(i, 1);
      }
    },
    draw: function (g) {
      var i, p, t;
      for (i = 0; i < this.ps.length; i++) {
        p = this.ps[i]; g.globalAlpha = Math.max(0, p.l); g.fillStyle = p.c;
        g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      }
      g.font = 'bold 13px Fredoka, system-ui, sans-serif'; g.textAlign = 'center';
      for (i = 0; i < this.ts.length; i++) {
        t = this.ts[i]; g.globalAlpha = Math.max(0, t.l); g.fillStyle = t.c;
        g.fillText(t.s, t.x, t.y);
      }
      g.globalAlpha = 1; g.textAlign = 'left';
    }
  };


  /* Fondo con paralaje: degradado, sol retro, rejilla en perspectiva y estrellas que se mueven. t en segundos. */
  K.bg = function (g, W, H, t) {
    var k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, '#2a0f4f'); k.addColorStop(1, '#070214');
    g.fillStyle = k; g.fillRect(0, 0, W, H);
    var sy = H * 0.6, sg = g.createLinearGradient(0, sy - 100, 0, sy + 100);
    sg.addColorStop(0, 'rgba(255,230,0,.30)'); sg.addColorStop(1, 'rgba(255,43,214,.08)');
    g.fillStyle = sg; g.beginPath(); g.arc(W / 2, sy, 100, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(0,240,255,.18)'; g.lineWidth = 1;
    var base = H * 0.6, i, y;
    for (i = 0; i < 9; i++) { y = base + ((i + (t * 0.6) % 1) * (i + 1) * 4); if (y < H) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
    for (i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(W / 2 + i * 8, base); g.lineTo(W / 2 + i * 60, H); g.stroke(); }
    g.fillStyle = '#fff';
    for (i = 0; i < 40; i++) {
      var sx = ((i * 97.3) % W + t * (10 + (i % 3) * 8)) % W, sy2 = (i * 53.7) % (H * 0.55);
      g.globalAlpha = 0.3 + (i % 3) * 0.2; g.fillRect(sx, sy2, 2, 2);
    }
    g.globalAlpha = 1;
  };

  /* ---------- Sprites pixel: rows de caracteres + paleta; '.' = transparente ---------- */
  K.spr = function (g, rows, pal, x, y, s, flip) {
    s = s || 1;
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row[c]; if (ch === '.' || !pal[ch]) continue;
        g.fillStyle = pal[ch];
        var cx = flip ? row.length - 1 - c : c;
        g.fillRect(x + cx * s, y + r * s, s, s);
      }
    }
  };

  /* ---------- Récords locales ---------- */
  K.hi = function (k, v) {
    try {
      var o = +localStorage.getItem('kk_' + k) || 0;
      if (v !== undefined && v > o) { o = v; localStorage.setItem('kk_' + k, v); }
      return o;
    } catch (e) { return 0; }
  };

  /* ---------- Teclado, pantalla completa de canvas, barra y botones ---------- */
  K.took = function (k) { if (K.hit[k]) { K.hit[k] = false; return true; } return false; };
  var MAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ' ': 'space',
    Enter: 'enter', Escape: 'pause', p: 'pause', P: 'pause', z: 'a', Z: 'a', x: 'b', X: 'b', m: 'mute', M: 'mute' };
  var SCROLL = { left: 1, right: 1, up: 1, down: 1, space: 1 };

  function css() {
    var s = document.createElement('style');
    s.textContent =
      '@font-face{font-family:Fredoka;src:url(../fonts/fredoka.woff2) format("woff2");font-weight:500 700;font-display:swap}' +
      'body{margin:0;font-family:Fredoka,system-ui,sans-serif;background:linear-gradient(#2a0f4f,#070214);color:#f5e9ff;min-height:100vh;display:flex;flex-direction:column;align-items:center;padding:10px;box-sizing:border-box;user-select:none;-webkit-user-select:none;touch-action:manipulation}' +
      '#kbar{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;margin:4px 0 8px}' +
      '#kbar a,#kbar button{font:600 17px Fredoka,system-ui,sans-serif;border:0;border-radius:999px;padding:8px 16px;background:#1a0b3b;color:#00f0ff;text-decoration:none;box-shadow:0 0 0 2px #00f0ff,0 0 14px rgba(0,240,255,.6);cursor:pointer}' +
      '#kbar a:active,#kbar button:active{transform:translateY(3px);box-shadow:none}' +
'#kfoot{width:min(96vw,640px);display:flex;justify-content:space-between;align-items:center;background:#1a0b3b;color:#ffe600;border-radius:0 0 18px 18px;padding:8px 14px;box-sizing:border-box;margin-top:-6px;font-weight:600;font-size:16px;box-shadow:0 0 0 2px #ff2bd6}' +
      '#kfoot .kbrand{color:#00f0ff;font-size:13px;letter-spacing:2px}' +
            '#stage{position:relative;width:min(96vw,640px)}' +
      '#stage canvas{width:100%;height:auto;display:block;border-radius:18px;background:#070214;box-shadow:0 0 0 3px #ff2bd6,0 0 34px rgba(255,43,214,.45);image-rendering:pixelated}' +
      '.kov{position:absolute;inset:0;background:rgba(7,2,20,.9);display:flex;align-items:center;justify-content:center;border-radius:18px}' +
      '.kbox{text-align:center;padding:14px;max-width:88%}' +
      '.kbox h2{color:#ff2bd6;text-shadow:0 0 12px #ff2bd6,0 0 2px #fff;font-size:clamp(22px,5vw,38px);margin:0 0 6px}' +
      '.kbox p{font-size:clamp(14px,3vw,19px);margin:6px 0;line-height:1.35}' +
      '.kgo{font:700 clamp(17px,4vw,24px) Fredoka,system-ui,sans-serif;border:0;border-radius:999px;padding:11px 28px;background:#ffe600;color:#1a0b3b;box-shadow:0 6px 0 #c9a800;cursor:pointer;margin-top:8px}' +
      '.kpad{display:none;justify-content:space-between;width:min(96vw,640px);margin-top:10px}' +
      '@media (pointer:coarse){.kpad{display:flex}}' +
      '.kpad button{width:74px;height:74px;font-size:28px;border-radius:50%;border:0;background:#1a0b3b;color:#00f0ff;box-shadow:0 0 0 2px #00f0ff;touch-action:none}';
    s.textContent += '#stage:before,#stage:after{content:"";position:absolute;inset:0;border-radius:18px;pointer-events:none}'   +'.kov{animation:kfade .25s ease-out}.kbox{animation:kpop .45s cubic-bezier(.2,1.6,.4,1)}' +'@keyframes kfade{from{opacity:0}}@keyframes kpop{from{transform:scale(.55);opacity:0}}' +'.klogo{font-size:18px;font-weight:700;letter-spacing:3px;color:#ffe600;text-shadow:0 0 8px #ff9f1c;margin-bottom:4px}.klogo span{color:#00f0ff}' +
      '#kafter{width:min(96vw,640px);margin-top:14px}#kafter h4{margin:0 0 8px;color:#ff2bd6;font-size:18px;text-shadow:0 0 8px rgba(255,43,214,.6)}' +
      '.krow{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.krow a{display:flex;align-items:center;gap:10px;background:#1d0c3e;border:2px solid #00f0ff;border-radius:12px;padding:10px;color:#fff;text-decoration:none;font-weight:600;font-size:16px}.krow a span{font-size:24px}.krow a:hover{background:#ffe600;color:#1a0b3b}' +
      '.kgo:active{transform:translateY(4px);box-shadow:0 2px 0 #c9a800}';
    s.textContent += '@font-face{font-family:Lilita;src:url(../fonts/LilitaOne.woff2) format("woff2");font-display:swap}@font-face{font-family:Baloo;src:url(../fonts/Baloo2.woff2) format("woff2");font-weight:400 800;font-display:swap}' +
      'h1,h2,h3,.kbox h2,.logo,.klogo,#kscore{font-family:Lilita,Fredoka,system-ui,sans-serif;letter-spacing:.5px}button,body,p,small{font-family:Baloo,Fredoka,system-ui,sans-serif}' +
      'body{background:linear-gradient(#5ec8ff,#c9f0ff 70%,#ffeaf7);color:#2a0f3a}' +
      'button{background:#fff8e6;color:#2a0f3a;border-radius:18px;box-shadow:0 0 0 3px #2a0f3a,0 6px 0 3px #2a0f3a;font-weight:700;transition:transform .15s cubic-bezier(.2,1.6,.4,1)}' +
      'button:hover{transform:translateY(-2px) scale(1.03)}button:active{transform:translateY(4px);box-shadow:0 0 0 3px #2a0f3a,0 2px 0 3px #2a0f3a}' +
      '#stage{border-radius:26px;box-shadow:0 0 0 5px #2a0f3a,0 0 0 9px #fff8e6,0 14px 30px rgba(42,15,58,.35)}' +
      '.kbox{background:#fff8e6;color:#2a0f3a;border-radius:26px;box-shadow:0 0 0 4px #2a0f3a,0 10px 0 4px #2a0f3a}' +
      '.kbox h2{color:#ff4fa3;text-shadow:0 3px 0 #2a0f3a}' +
      '#kfoot{background:#fff8e6;color:#2a0f3a;border-radius:0 0 22px 22px}';
    document.head.appendChild(s);
  }

  K.init = function (o) {
    o = o || {};
    css();
    var st = document.getElementById('stage'), cv = document.getElementById('c');
    var bar = document.createElement('nav'); bar.id = 'kbar';
    bar.innerHTML = '<a href="../index.html">← Menú</a><button id="kre">↺ Reiniciar</button><button id="kpa">Pausa</button><button id="kmu" title="Sonido (M)">🔊</button><button id="kfs" title="Pantalla completa">⛶</button>';
    document.body.insertBefore(bar, st);
    bar.querySelector('#kre').onclick = function () { K.sfx('click'); o.restart && o.restart(); };
    bar.querySelector('#kfs').onclick = function () { var el = st; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen(); };
    var foot = document.createElement('div'); foot.id = 'kfoot';
    foot.innerHTML = '<span>' + (document.title.split(' · ')[0] || 'Juego') + '</span><span class="kbrand">NEON G · gratis</span>';
    st.parentNode.insertBefore(foot, st.nextSibling);
    var here = (location.pathname.split('/').filter(Boolean).pop() === 'index.html' ? location.pathname.split('/').slice(-2)[0] : location.pathname.split('/').filter(Boolean).pop()) || '';
    var rowEl = document.createElement('div'); rowEl.id = 'kafter';
    rowEl.innerHTML = '<h4>Juega después</h4><div class="krow">' + GAMES.filter(function (g) { return g[0] !== here; }).slice(0, 4).map(function (g) { return '<a href="../' + g[0] + '/"><span>' + g[2] + '</span>' + g[1] + '</a>'; }).join('') + '</div>';
    foot.parentNode.insertBefore(rowEl, foot.nextSibling);
    bar.querySelector('#kpa').onclick = function () { o.pause && o.pause(); };
    var mu = bar.querySelector('#kmu');
    K.muBtn = mu;
    mu.onclick = function () { K.toggleSound(); mu.textContent = muted ? '🔇' : '🔊'; };
    if (o.pad) {
      var p = document.createElement('div'); p.className = 'kpad';
      p.innerHTML = o.pad.map(function (b) { return '<button data-k="' + b[0] + '">' + b[1] + '</button>'; }).join('');
      st.parentNode.insertBefore(p, st.nextSibling);
      p.querySelectorAll('button').forEach(function (b) {
        var k = b.dataset.k;
        b.addEventListener('pointerdown', function (e) { e.preventDefault(); K.unlock(); K.keys[k] = true; K.hit[k] = true; });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
          b.addEventListener(ev, function () { K.keys[k] = false; });
        });
      });
    }
    addEventListener('keydown', function (e) {
      if (e.target && e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
      var k = MAP[e.key]; if (!k) return;
      if (k === 'mute') { K.toggleSound(); if (K.muBtn) K.muBtn.textContent = muted ? '🔇' : '🔊'; return; }
      if (SCROLL[k]) e.preventDefault();
      if (!e.repeat) K.hit[k] = true;
      K.keys[k] = true;
    });
    addEventListener('keyup', function (e) { var k = MAP[e.key]; if (k) K.keys[k] = false; });
    return cv.getContext('2d');
  };

  /* Ventana sobre el juego: pantalla de inicio, pausa, fin. cb se ejecuta al pulsar el botón. */
  K.overlay = function (t, sub, btn, cb) {
    var el = document.createElement('div'); el.className = 'kov';
    el.innerHTML = '<div class="kbox"><div class="klogo">NEON <span>G</span></div><h2>' + t + '</h2><p>' + sub + '</p><button class="kgo">' + btn + '</button></div>';
    document.getElementById('stage').appendChild(el);
    var b = el.querySelector('button');
    b.onclick = function () { K.unlock(); K.sfx('click'); el.remove(); cb && cb(); };
    b.focus();
    return el;
  };

  /* Bucle: f(dt) actualiza y dibuja; dt en segundos (máx. 33 ms). */
  K.loop = function (f) {
    var last = performance.now();
    function step(now) {
      var dt = Math.min(0.033, (now - last) / 1000); last = now;
      f(dt); K.hit = {};
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  };
})();
