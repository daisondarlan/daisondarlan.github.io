/* Daison Darlan — site behaviour: theme, header, Pareto animation, publications. */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var css = function (name) {
    return getComputedStyle(root).getPropertyValue(name).trim();
  };

  /* ---------- Theme ---------- */
  var toggle = document.querySelector(".theme-toggle");
  var themeListeners = [];
  function setToggleLabel() {
    var dark = root.getAttribute("data-theme") === "dark";
    toggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  }
  setToggleLabel();
  toggle.addEventListener("click", function () {
    var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("theme", next);
    } catch (e) {}
    setToggleLabel();
    themeListeners.forEach(function (fn) {
      fn();
    });
  });

  /* ---------- Header state and current section ---------- */
  var header = document.querySelector(".site-header");
  var onScroll = function () {
    header.classList.toggle("scrolled", window.scrollY > 40);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".nav-list a"));
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          navLinks.forEach(function (a) {
            if (a.getAttribute("href") === "#" + entry.target.id) a.setAttribute("aria-current", "true");
            else a.removeAttribute("aria-current");
          });
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    navLinks.forEach(function (a) {
      var target = document.querySelector(a.getAttribute("href"));
      if (target) io.observe(target);
    });
  }

  /* ---------- Highlight what is new ----------
     News items dated within the last 45 days get a "New" tag; the announcement under the hero
     disappears after its data-until date. Both expire on their own. */
  (function newest() {
    var now = new Date(), DAY = 86400000;
    Array.prototype.forEach.call(document.querySelectorAll(".news-list li[data-date]"), function (li) {
      var d = new Date(li.getAttribute("data-date") + "T00:00:00");
      if (now - d < 45 * DAY && now >= d) {
        li.classList.add("is-new");
        var when = li.querySelector(".when");
        if (when) {
          var tag = document.createElement("span");
          tag.className = "news-tag";
          tag.textContent = "New";
          when.appendChild(tag);
        }
      }
    });
    var latest = document.querySelector(".latest[data-until]");
    if (latest && now > new Date(latest.getAttribute("data-until") + "T23:59:59")) latest.remove();
  })();

  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Hero: a recurrent network remembering directions ----------
     64 rate neurons on a ring: tau dr/dt = -r + f(W r + I_cue + noise),
     W_ij = (2/N)(J1 cos(theta_i - theta_j) - J0), f(x) = tanh(2 [x - 0.1]+).
     Many trials run in parallel. Each is drawn at its projection onto the population's cosine and sine
     patterns (for this network, its top two principal components): the angle is the remembered direction,
     the distance from the centre is how strongly it is held. See memory.html. */
  (function memory() {
    var canvas = document.getElementById("memory");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var readout = document.getElementById("memory-readout");
    var result = document.getElementById("memory-result");
    var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-push]"));

    var N = 64, J0 = 1, J1 = 3, DT = 0.1, THR = 0.1, GAIN = 2, NOISE = 0.09;
    var RING = 10.3; // mean projected radius of a held memory with these parameters
    var CUE_START = 25, CUE_END = 105, CUE_AMP = 0.8;
    var HELD = 0.3; // a trial holds a memory if its state is at least this far out (fraction of RING)
    var T = window.innerWidth < 600 ? 90 : 150;

    var th = new Float32Array(N), C = new Float32Array(N), S = new Float32Array(N);
    for (var i = 0; i < N; i++) {
      th[i] = (2 * Math.PI * i) / N;
      C[i] = Math.cos(th[i]);
      S[i] = Math.sin(th[i]);
    }
    var W = new Float32Array(N * N);
    for (i = 0; i < N; i++) for (var j = 0; j < N; j++) W[i * N + j] = ((J1 * Math.cos(th[i] - th[j]) - J0) * 2) / N;
    function f(x) {
      return x > THR ? Math.tanh((x - THR) * GAIN) : 0;
    }
    var spare = null;
    function randn() {
      if (spare !== null) {
        var v = spare;
        spare = null;
        return v;
      }
      var u = Math.random() || 1e-9, w = Math.random(), m = Math.sqrt(-2 * Math.log(u));
      spare = m * Math.sin(2 * Math.PI * w);
      return m * Math.cos(2 * Math.PI * w);
    }

    var trials = [];
    function spawn(tr, delay) {
      for (var i = 0; i < N; i++) tr.r[i] = Math.max(0, 0.03 * randn());
      tr.cue = Math.random() * 2 * Math.PI;
      tr.age = -delay;
      tr.life = 1100 + Math.random() * 900;
      tr.trail.length = 0;
      tr.push = null;
      tr.pre = null;
      tr.quiet = 0;
    }
    for (var k = 0; k < T; k++) {
      var tr0 = { r: new Float32Array(N), h: new Float32Array(N), trail: [] };
      spawn(tr0, Math.floor(Math.random() * 700));
      trials.push(tr0);
    }

    function project(r) {
      var x = 0, y = 0;
      for (var i = 0; i < N; i++) {
        x += r[i] * C[i];
        y += r[i] * S[i];
      }
      return [x / RING, y / RING];
    }
    // move a bump along the ring by s neurons (fractional): an exact rotation of the population pattern
    function roll(tr, s) {
      var c = Float32Array.from(tr.r), k = Math.floor(s), u = s - k;
      for (var i = 0; i < N; i++) tr.r[i] = (1 - u) * c[(((i - k) % N) + N) % N] + u * c[(((i - k - 1) % N) + N) % N];
    }
    // move a state by (dx, dy) in the drawn plane: the radial part scales the bump, the tangential part rotates it
    function nudge(tr, dx, dy) {
      var p = project(tr.r), rad = Math.hypot(p[0], p[1]);
      if (rad < 0.2) return;
      var ux = p[0] / rad, uy = p[1] / rad, radial = dx * ux + dy * uy, tang = -dx * uy + dy * ux;
      var g = Math.max(0, 1 + radial / rad);
      for (var i = 0; i < N; i++) tr.r[i] *= g;
      roll(tr, (tang / rad) * (N / (2 * Math.PI)));
    }

    function stepTrial(tr) {
      tr.age++;
      if (tr.age < 0) return;
      var cueOn = tr.age >= CUE_START && tr.age < CUE_END;
      var r = tr.r, h = tr.h, i, j;
      for (i = 0; i < N; i++) {
        var sum = 0, row = i * N;
        for (j = 0; j < N; j++) sum += W[row + j] * r[j];
        h[i] = sum + (cueOn ? CUE_AMP * Math.exp(3 * (Math.cos(th[i] - tr.cue) - 1)) : 0) + NOISE * randn();
      }
      for (i = 0; i < N; i++) r[i] += DT * (-r[i] + f(h[i]));
      if (tr.push) {
        if (tr.push.mode === "along") roll(tr, 0.23);
        else for (i = 0; i < N; i++) r[i] *= tr.push.factor;
        if (--tr.push.left <= 0) tr.push = null;
      }
      // a trial whose memory has gone silent is replaced sooner, so the ring refills
      if (tr.age > CUE_END + 60 && !tr.push) {
        var a = 0;
        for (i = 0; i < N; i++) a += r[i];
        tr.quiet = a < 0.5 ? tr.quiet + 1 : 0;
        if (tr.quiet > 200 && !(pending && pending.group.indexOf(tr) !== -1)) tr.life = Math.min(tr.life, tr.age + 80);
      }
      if (tr.age > tr.life) spawn(tr, Math.floor(Math.random() * 60));
    }

    // cyclic colour for the direction shown, from the palette's four cue colours (--cue-1 to --cue-4)
    var cueKey = "", A = [];
    function readCues() {
      var vals = [css("--cue-1"), css("--cue-2"), css("--cue-3"), css("--cue-4")], key = vals.join();
      if (key === cueKey) return;
      cueKey = key;
      A = vals.map(function (c) {
        c = c.replace("#", "");
        return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
      });
    }
    function hue(a) {
      var t = ((((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI)) * 4;
      var i = Math.floor(t) % 4, u = t - Math.floor(t), p = A[i], q = A[(i + 1) % 4];
      return "rgb(" + Math.round(p[0] + (q[0] - p[0]) * u) + "," + Math.round(p[1] + (q[1] - p[1]) * u) + "," + Math.round(p[2] + (q[2] - p[2]) * u) + ")";
    }

    var Wd = 0, Hd = 0;
    function resize() {
      var b = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      Wd = b.width;
      Hd = b.height;
      canvas.width = Math.round(Wd * dpr);
      canvas.height = Math.round(Hd * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function scale() {
      return Math.min(Wd, Hd) * 0.29; // leaves room for the overshoot while a cue is on
    }
    function draw() {
      var s = scale(), cx = Wd / 2, cy = Hd / 2, dark = root.getAttribute("data-theme") === "dark";
      readCues();
      ctx.clearRect(0, 0, Wd, Hd);
      ctx.strokeStyle = css("--rule");
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, s, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = css("--haze");
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, 2 * Math.PI);
      ctx.fill();
      for (var n = 0; n < trials.length; n++) {
        var tr = trials[n];
        if (tr.age < 0 || !tr.trail.length) continue;
        var alpha = Math.max(0, Math.min(1, tr.age / 30, (tr.life - tr.age) / 80));
        var col = hue(tr.cue);
        // trail drawn in three pieces that fade with age, so a trial's recent path reads more strongly than its old one
        var L = tr.trail.length;
        if (L > 1) {
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.2;
          for (var piece = 0; piece < 3; piece++) {
            var from = Math.floor((piece * (L - 1)) / 3), to = Math.floor(((piece + 1) * (L - 1)) / 3);
            if (to <= from) continue;
            ctx.globalAlpha = alpha * (dark ? 0.4 : 0.32) * [0.25, 0.55, 1][piece];
            ctx.beginPath();
            for (var q = from; q <= to; q++) {
              var pt = tr.trail[q];
              if (q > from) ctx.lineTo(cx + pt[0] * s, cy + pt[1] * s);
              else ctx.moveTo(cx + pt[0] * s, cy + pt[1] * s);
            }
            ctx.stroke();
          }
        }
        var p = tr.trail[tr.trail.length - 1];
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(cx + p[0] * s, cy + p[1] * s, 3.2, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ---- readout ----
    function holding(tr) {
      var p = project(tr.r);
      return Math.hypot(p[0], p[1]) >= HELD;
    }
    function stats() {
      var held = 0, active = 0, err = 0;
      for (var n = 0; n < trials.length; n++) {
        var tr = trials[n];
        if (tr.age < CUE_END + 60) continue;
        active++;
        var p = project(tr.r);
        if (Math.hypot(p[0], p[1]) < HELD) continue;
        held++;
        var d = Math.atan2(p[1], p[0]) - tr.cue;
        err += Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
      }
      return { active: active, held: held, err: held ? ((err / held) * 180) / Math.PI : 0 };
    }
    var note = "", noteUntil = 0;
    function updateReadout(now) {
      if (now < noteUntil) {
        readout.textContent = note;
        return;
      }
      var st = stats();
      readout.textContent = st.active
        ? st.held + " of " + st.active + " trials holding a memory, average error " + Math.round(st.err) + "°."
        : "Trials starting…";
    }

    // ---- experiments: push every trial that holds a memory, measure 25 time constants later ----
    var pending = null;
    var LABELS = { small: "Small push off the ring", large: "Large push off the ring", along: "Push along the ring" };
    function setBusy(busy) {
      buttons.forEach(function (b) {
        b.disabled = busy;
      });
    }
    function experiment(mode) {
      if (pending) return;
      var group = trials.filter(function (tr) {
        return tr.age > CUE_END + 60 && tr.age < tr.life - 400 && holding(tr);
      });
      if (!group.length) {
        note = "No memories to push yet. New trials are on their way.";
        noteUntil = performance.now() + 3000;
        updateReadout(performance.now());
        return;
      }
      group.forEach(function (tr) {
        var p = project(tr.r);
        tr.pre = Math.atan2(p[1], p[0]);
        if (mode === "along") tr.push = { mode: "along", left: 30 }; // 30 x 0.23 neurons = about 39 degrees
        else if (mode === "small") tr.push = { mode: "off", factor: 0.98, left: 8 }; // activity scaled to 0.85
        else tr.push = { mode: "off", factor: 0.93, left: 10 }; // activity scaled to 0.48
      });
      pending = { group: group, label: LABELS[mode], due: 250 };
      note = LABELS[mode] + "…";
      noteUntil = Infinity;
      setBusy(true);
      updateReadout(performance.now());
      if (reduceMotion) {
        for (var k = 0; k < 260; k++) tick();
        trimTrails();
        draw();
      }
    }
    function finishExperiment() {
      var g = pending.group.filter(function (tr) {
        return tr.pre !== null;
      });
      var kept = 0, shift = 0;
      g.forEach(function (tr) {
        var p = project(tr.r);
        if (Math.hypot(p[0], p[1]) >= HELD) {
          kept++;
          var d = Math.atan2(p[1], p[0]) - tr.pre;
          shift += Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
        }
        tr.pre = null;
      });
      note =
        pending.label +
        ": " +
        kept +
        " of " +
        g.length +
        " memories kept" +
        (kept ? ", moved " + Math.round(((shift / kept) * 180) / Math.PI) + "° on average." : ".");
      noteUntil = performance.now() + 9000;
      result.textContent = note;
      pending = null;
      setBusy(false);
      updateReadout(performance.now());
    }
    buttons.forEach(function (b) {
      b.addEventListener("click", function () {
        experiment(b.getAttribute("data-push"));
      });
    });

    // ---- mouse and pen push the dots near the pointer; touch is left free to scroll the page ----
    var last = null;
    canvas.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      if (last) {
        var s = scale(), cx = Wd / 2, cy = Hd / 2, dx = (x - last.x) / s, dy = (y - last.y) / s;
        for (var n = 0; n < trials.length; n++) {
          var tr = trials[n];
          var p = tr.trail[tr.trail.length - 1];
          if (!p || tr.age < CUE_END || tr.push) continue;
          var d2 = Math.pow(cx + p[0] * s - x, 2) + Math.pow(cy + p[1] * s - y, 2);
          if (d2 < 2025) nudge(tr, dx * (1 - d2 / 2025), dy * (1 - d2 / 2025));
        }
      }
      last = { x: x, y: y };
    });
    canvas.addEventListener("pointerleave", function () {
      last = null;
    });

    // ---- loop ----
    function tick() {
      for (var n = 0; n < trials.length; n++) {
        var tr = trials[n];
        stepTrial(tr);
        if (tr.age >= 0) {
          tr.trail.push(project(tr.r));
          if (tr.trail.length > 75) tr.trail.shift();
        }
      }
      if (pending && --pending.due <= 0) finishExperiment();
    }
    function trimTrails() {
      trials.forEach(function (tr) {
        tr.trail = tr.trail.slice(-1);
      });
    }
    resize();
    window.addEventListener("resize", function () {
      resize();
      draw();
    });
    themeListeners.push(draw);

    var visible = true;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
      }).observe(canvas);
    }
    var lastRead = 0;
    function loop(now) {
      if (visible && !document.hidden) {
        tick();
        tick();
        draw();
        if (now - lastRead > 400) {
          updateReadout(now);
          lastRead = now;
        }
      }
      requestAnimationFrame(loop);
    }
    if (reduceMotion) {
      // no animation: settle the network once and draw a still picture
      for (var t = 0; t < 1000; t++) tick();
      trimTrails();
      draw();
      updateReadout(performance.now());
    } else requestAnimationFrame(loop);
  })();

  /* ---------- Research figure: activity raster of one ring network ----------
     Same model and parameters as the hero. One network runs trial after trial:
     rest, cue at a random direction, then a long delay. Rows are neurons ordered by
     preferred direction; columns are time, newest on the right. */
  (function raster() {
    var canvas = document.getElementById("raster");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var N = 64, J0 = 1, J1 = 3, DT = 0.1, THR = 0.1, GAIN = 2, NOISE = 0.09, CUE_AMP = 0.8;
    var REST = 60, CUE = 80, DELAY = 560;
    var COLS = 300, TICKS_PER_COL = 3;
    var th = new Float32Array(N), W = new Float32Array(N * N), i, j;
    for (i = 0; i < N; i++) th[i] = (2 * Math.PI * i) / N;
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) W[i * N + j] = ((J1 * Math.cos(th[i] - th[j]) - J0) * 2) / N;
    function f(x) {
      return x > THR ? Math.tanh((x - THR) * GAIN) : 0;
    }
    function randn() {
      var u = Math.random() || 1e-9, v = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    var r = new Float32Array(N), h = new Float32Array(N);
    var phase = "rest", t = 0, cue = Math.random() * 2 * Math.PI;
    var buf = new Float32Array(COLS * N), cueCol = new Float32Array(COLS).fill(-1), head = 0, sub = 0;

    function step() {
      var cueOn = phase === "cue";
      for (var i = 0; i < N; i++) {
        var sum = 0, row = i * N;
        for (var j = 0; j < N; j++) sum += W[row + j] * r[j];
        h[i] = sum + (cueOn ? CUE_AMP * Math.exp(3 * (Math.cos(th[i] - cue) - 1)) : 0) + NOISE * randn();
      }
      for (i = 0; i < N; i++) r[i] += DT * (-r[i] + f(h[i]));
      t++;
      if (phase === "rest" && t >= REST) {
        phase = "cue";
        t = 0;
        cue = Math.random() * 2 * Math.PI;
      } else if (phase === "cue" && t >= CUE) {
        phase = "delay";
        t = 0;
      } else if (phase === "delay" && t >= DELAY) {
        phase = "rest";
        t = 0;
        r.fill(0); // the trial ends and the network is reset
      }
      if (++sub >= TICKS_PER_COL) {
        sub = 0;
        buf.set(r, head * N);
        cueCol[head] = phase === "cue" ? cue : -1;
        head = (head + 1) % COLS;
      }
    }

    function hex(c) {
      c = c.replace("#", "");
      if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
      return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
    }
    var off = document.createElement("canvas");
    off.width = COLS;
    off.height = N;
    var octx = off.getContext("2d"), img = octx.createImageData(COLS, N);
    var Wd = 0, Hd = 0;
    function resize() {
      var b = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      Wd = b.width;
      Hd = b.height;
      canvas.width = Math.round(Wd * dpr);
      canvas.height = Math.round(Hd * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function draw() {
      var bg = hex(css("--paper")), hi = hex(css("--sun")), ink = css("--ink"), ink2 = css("--ink-2"), rule = css("--rule");
      var d = img.data;
      for (var c = 0; c < COLS; c++) {
        var src = (head + c) % COLS; // oldest column first
        for (var i = 0; i < N; i++) {
          var v = Math.min(1, buf[src * N + i] * 1.15), k = (i * COLS + c) * 4;
          d[k] = bg[0] + (hi[0] - bg[0]) * v;
          d[k + 1] = bg[1] + (hi[1] - bg[1]) * v;
          d[k + 2] = bg[2] + (hi[2] - bg[2]) * v;
          d[k + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      var pad = { l: 22, r: 4, t: 6, b: 26 }, pw = Wd - pad.l - pad.r, ph = Hd - pad.t - pad.b;
      ctx.clearRect(0, 0, Wd, Hd);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, pad.l, pad.t, pw, ph);
      ctx.strokeStyle = rule;
      ctx.lineWidth = 1;
      ctx.strokeRect(pad.l + 0.5, pad.t + 0.5, pw - 1, ph - 1);
      // cue ticks: short dark marks at the cued neuron, for every column while the cue is on
      ctx.fillStyle = ink;
      for (c = 0; c < COLS; c++) {
        var a = cueCol[(head + c) % COLS];
        if (a < 0) continue;
        var y = pad.t + (a / (2 * Math.PI)) * ph;
        ctx.fillRect(pad.l + (c / COLS) * pw, y - 1.5, pw / COLS + 0.6, 3);
      }
      ctx.fillStyle = ink2;
      ctx.font = "12px " + css("--sans");
      ctx.textBaseline = "top";
      ctx.textAlign = "right";
      ctx.fillText("now", pad.l + pw, pad.t + ph + 8);
      ctx.textAlign = "left";
      ctx.fillText("time", pad.l, pad.t + ph + 8);
      ctx.save();
      ctx.translate(pad.l - 8, pad.t + ph);
      ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = "bottom";
      ctx.fillText("64 neurons", 0, 0);
      ctx.restore();
    }
    resize();
    window.addEventListener("resize", function () {
      resize();
      draw();
    });
    themeListeners.push(draw);
    // start part-way into a run, so the window is already full when it first appears
    for (var w = 0; w < COLS * TICKS_PER_COL; w++) step();
    var visible = false;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
      }).observe(canvas);
    } else visible = true;
    if (reduceMotion) {
      draw();
      return;
    }
    (function loop() {
      if (visible && !document.hidden) {
        step();
        step();
        draw();
      }
      requestAnimationFrame(loop);
    })();
  })();

  /* ---------- Research figure: hand skeleton doing rehabilitation finger exercises ----------
     A schematic hand (palm towards the viewer): wrist, thumb and four fingers with three joints
     each. Finger flexion is shown by foreshortening: a bent finger folds towards the viewer and
     back down over the palm. */
  (function hand() {
    var canvas = document.getElementById("hand");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    // hand space: wrist at the origin, y up, hand about 1 unit tall
    var FINGERS = [
      { name: "index", base: [-0.12, 0.42], angle: -9, len: [0.2, 0.12, 0.09] },
      { name: "middle", base: [-0.035, 0.445], angle: -2, len: [0.22, 0.14, 0.1] },
      { name: "ring", base: [0.05, 0.425], angle: 5, len: [0.2, 0.13, 0.09] },
      { name: "little", base: [0.13, 0.375], angle: 13, len: [0.16, 0.1, 0.08] },
    ];
    var THUMB = { base: [-0.12, 0.13], angle: -40, len: [0.15, 0.12, 0.1] };
    var TURN = (32 * Math.PI) / 180; // the hand is turned a little, so bent fingers show their curl
    var FIST_THUMB_TIP = [-0.03, 0.36, 0.2];

    function pose(flex, spread, thumbTarget, thumbAmt, label, active) {
      return { flex: flex, spread: spread, thumbTarget: thumbTarget, thumbAmt: thumbAmt, label: label, active: active || [] };
    }
    var OPEN = pose([0, 0, 0, 0], 0, null, 0, "Open hand");
    function touch(k, name) {
      var fl = [0.08, 0.08, 0.08, 0.08];
      fl[k] = 0.45;
      return pose(fl, 0, k, 1, "Thumb to " + name + " finger", ["thumb", FINGERS[k].name]);
    }
    // keyframes: pose, seconds to move into it, seconds to hold it
    var SEQ = [
      [OPEN, 0.7, 0.8],
      [pose([0.85, 0.88, 0.88, 0.85], 0, "fist", 1, "Fist", ["index", "middle", "ring", "little", "thumb"]), 0.8, 0.9],
      [OPEN, 0.7, 0.4],
      [pose([0, 0, 0, 0], 1, null, 0.25, "Finger spread", ["index", "middle", "ring", "little"]), 0.7, 0.9],
      [OPEN, 0.6, 0.4],
      [touch(0, "index"), 0.6, 0.5],
      [OPEN, 0.45, 0.1],
      [touch(1, "middle"), 0.55, 0.5],
      [OPEN, 0.45, 0.1],
      [touch(2, "ring"), 0.55, 0.5],
      [OPEN, 0.45, 0.1],
      [touch(3, "little"), 0.6, 0.5],
    ];
    function ease(x) {
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }
    function lerp(a, b, u) {
      return a + (b - a) * u;
    }
    function lerp2(a, b, u) {
      return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
    }

    // joints of one finger, with a depth value (towards the viewer) for each
    function finger(F, flex, spread) {
      var a = ((F.angle * (1 + 1.8 * spread)) * Math.PI) / 180, dx = Math.sin(a), dy = Math.cos(a);
      var bend = [90 * flex, 100 * flex, 70 * flex], cum = 0, p = F.base.slice(), z = 0, pts = [[p[0], p[1], 0]];
      for (var k = 0; k < 3; k++) {
        cum += (bend[k] * Math.PI) / 180;
        var along = F.len[k] * Math.cos(cum);
        z += F.len[k] * Math.sin(cum);
        p = [p[0] + dx * along, p[1] + dy * along];
        pts.push([p[0], p[1], z]);
      }
      return pts;
    }
    function thumb(target, amt, fingerTips, spread) {
      var a = ((THUMB.angle * (1 + 0.35 * spread)) * Math.PI) / 180, dx = Math.sin(a), dy = Math.cos(a);
      var p = THUMB.base.slice(), rest = [[p[0], p[1], 0]];
      for (var k = 0; k < 3; k++) {
        var bendk = k ? 0.14 : 0; // a slight natural curve
        var ca = a + bendk, l = THUMB.len[k];
        p = [p[0] + Math.sin(ca) * l, p[1] + Math.cos(ca) * l];
        rest.push([p[0], p[1], 0]);
        a = ca;
      }
      if (target === null || amt <= 0) return rest;
      // the goal carries its depth, so thumb and fingertip meet in the turned view too
      var goal = target === "fist" ? FIST_THUMB_TIP : fingerTips[target];
      var tip = lerp2([rest[3][0], rest[3][1]], goal, amt), tipZ = (goal[2] || 0) * amt;
      var b = rest[0];
      // middle joints follow a gentle arc from the base to the moved tip
      var vx = tip[0] - b[0], vy = tip[1] - b[1], nx = -vy, ny = vx;
      function along(t, bow) {
        return [b[0] + vx * t + nx * bow, b[1] + vy * t + ny * bow];
      }
      var m1 = lerp2([rest[1][0], rest[1][1]], along(0.42, -0.12), amt);
      var m2 = lerp2([rest[2][0], rest[2][1]], along(0.74, -0.1), amt);
      return [rest[0], [m1[0], m1[1], tipZ * 0.45], [m2[0], m2[1], tipZ * 0.8], [tip[0], tip[1], tipZ]];
    }

    var Wd = 0, Hd = 0;
    function resize() {
      var b = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      Wd = b.width;
      Hd = b.height;
      canvas.width = Math.round(Wd * dpr);
      canvas.height = Math.round(Hd * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function blend(A, B, u) {
      var tgt = B.thumbTarget !== null && B.thumbAmt > 0 ? B.thumbTarget : A.thumbTarget;
      return {
        flex: A.flex.map(function (v, k) {
          return lerp(v, B.flex[k], u);
        }),
        spread: lerp(A.spread, B.spread, u),
        // the thumb heads for the incoming pose's goal; whichever pose does not use that goal counts as zero
        thumbTarget: tgt,
        thumbAmt: lerp(A.thumbTarget === tgt ? A.thumbAmt : 0, B.thumbTarget === tgt ? B.thumbAmt : 0, u),
        label: u > 0.5 ? B.label : A.label,
        active: u > 0.5 ? B.active : A.active,
      };
    }
    var HAND_H = 0.56; // the hand uses the top 56% of the canvas; the game screen sits below
    function drawPose(P) {
      var hh = Hd * HAND_H, S = hh * 0.92, ox = Wd * 0.47, oy = hh * 0.97;
      var X = function (q) {
        return ox + (q[0] * Math.cos(TURN) + (q[2] || 0) * Math.sin(TURN)) * S;
      };
      var Y = function (q) {
        return oy - q[1] * S;
      };
      var fingers = FINGERS.map(function (F, k) {
        return finger(F, P.flex[k], P.spread);
      });
      var tips = fingers.map(function (pts) {
        return pts[3];
      });
      var th = thumb(P.thumbTarget, P.thumbAmt, tips, P.spread);
      var ink2 = css("--ink-2"), haze = css("--haze"), sun = css("--sun"), rule = css("--rule");
      ctx.clearRect(0, 0, Wd, Hd);
      // palm outline
      var wrist = [0, 0];
      var palm = [[-0.13, 0.02], th[0], fingers[0][0], fingers[1][0], fingers[2][0], fingers[3][0], [0.12, 0.03]];
      ctx.fillStyle = rule;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      palm.forEach(function (q, k) {
        if (k) ctx.lineTo(X(q), Y(q));
        else ctx.moveTo(X(q), Y(q));
      });
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      var paper = css("--paper");
      function bones(pts, on) {
        // a background-coloured outline first, so a finger drawn over another reads as in front of it
        ctx.strokeStyle = paper;
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        pts.forEach(function (q, k) {
          if (k) ctx.lineTo(X(q), Y(q));
          else ctx.moveTo(X(q), Y(q));
        });
        ctx.stroke();
        ctx.strokeStyle = on ? sun : ink2;
        ctx.lineWidth = on ? 2.6 : 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        pts.forEach(function (q, k) {
          if (k) ctx.lineTo(X(q), Y(q));
          else ctx.moveTo(X(q), Y(q));
        });
        ctx.stroke();
        pts.forEach(function (q, k) {
          ctx.fillStyle = on ? sun : k === 3 ? ink2 : haze;
          ctx.beginPath();
          ctx.arc(X(q), Y(q), (k === 3 ? 4 : 3.2) * (1 + 0.6 * (q[2] || 0)), 0, 2 * Math.PI);
          ctx.fill();
        });
      }
      // palm rays from the wrist to each knuckle
      ctx.strokeStyle = haze;
      ctx.lineWidth = 1.4;
      [th[0]].concat(fingers.map(function (p) {
        return p[0];
      })).forEach(function (q) {
        ctx.beginPath();
        ctx.moveTo(X(wrist), Y(wrist));
        ctx.lineTo(X(q), Y(q));
        ctx.stroke();
      });
      // little finger first, so the fingers nearer the viewer in the turned view are drawn on top
      for (var k = fingers.length - 1; k >= 0; k--) bones(fingers[k], P.active.indexOf(FINGERS[k].name) !== -1);
      bones(th, P.active.indexOf("thumb") !== -1);
      ctx.fillStyle = ink2;
      ctx.beginPath();
      ctx.arc(X(wrist), Y(wrist), 4, 0, 2 * Math.PI);
      ctx.fill();
      ctx.font = "13px " + css("--sans");
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = ink2;
      ctx.fillText(P.label, 4, 4);
    }

    // ---- one clock drives both the hand and the game, so a note lands exactly when its movement completes ----
    var starts = [], PERIOD = 0;
    SEQ.forEach(function (k) {
      starts.push(PERIOD);
      PERIOD += k[1] + k[2];
    });
    // game events: the moment each non-rest pose is reached
    var EVENTS = [];
    SEQ.forEach(function (k, i) {
      var P = k[0];
      if (P === OPEN) return;
      var kind = P.label === "Fist" ? "fist" : P.label === "Finger spread" ? "spread" : "touch";
      var lanes = kind === "touch" ? [P.thumbTarget] : [0, 1, 2, 3];
      EVENTS.push({ t: starts[i] + k[1], kind: kind, lanes: lanes });
    });
    function poseAt(tau) {
      for (var i = SEQ.length - 1; i >= 0; i--) if (tau >= starts[i]) break;
      var k = SEQ[i], from = SEQ[(i + SEQ.length - 1) % SEQ.length][0];
      return blend(from, k[0], ease(Math.min(1, (tau - starts[i]) / k[1])));
    }

    var FALL = 1.5; // seconds a note takes to fall to the hit line
    var FLASH = 0.45; // seconds a hit stays lit
    function drawGame(clock) {
      var tau = clock % PERIOD, loops = Math.floor(clock / PERIOD);
      var x0 = Wd * 0.08, w = Wd * 0.84, y0 = Hd * 0.6, h = Hd * 0.38;
      var ink2 = css("--ink-2"), haze = css("--haze"), sun = css("--sun"), rule = css("--rule"), p2 = css("--paper-2"), sans = css("--sans");
      // screen
      ctx.fillStyle = p2;
      ctx.strokeStyle = rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x0, y0, w, h, 8);
      else ctx.rect(x0, y0, w, h);
      ctx.fill();
      ctx.stroke();
      var pad = 10, gx = x0 + pad, gw = w - 2 * pad, laneW = gw / 4, top = y0 + 22, hitY = y0 + h - 24;
      // lanes and hit line
      ctx.strokeStyle = rule;
      for (var l = 1; l < 4; l++) {
        ctx.beginPath();
        ctx.moveTo(gx + l * laneW, top);
        ctx.lineTo(gx + l * laneW, hitY + 6);
        ctx.stroke();
      }
      ctx.strokeStyle = ink2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, hitY);
      ctx.lineTo(gx + gw, hitY);
      ctx.stroke();
      // notes: check each event in this loop and the neighbouring ones
      var score = loops * EVENTS.length, pop = null;
      for (var n = 0; n < EVENTS.length; n++) {
        var ev = EVENTS[n];
        if (ev.t <= tau) score++;
        for (var off = -1; off <= 1; off++) {
          var dt = ev.t + off * PERIOD - tau; // seconds until this note reaches the hit line
          if (dt > FALL || dt < -FLASH) continue;
          if (dt >= 0) {
            var y = hitY - (dt / FALL) * (hitY - top);
            ctx.fillStyle = haze;
            if (ev.kind === "fist") {
              ctx.fillRect(gx + 3, y - 5, gw - 6, 10);
            } else {
              ev.lanes.forEach(function (ln) {
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(gx + ln * laneW + 5, y - 5, laneW - 10, 10, 4);
                else ctx.rect(gx + ln * laneW + 5, y - 5, laneW - 10, 10);
                ctx.fill();
              });
            }
          } else {
            // hit: the lanes light up and fade
            var a = 1 + dt / FLASH;
            ctx.globalAlpha = a * 0.9;
            ctx.fillStyle = sun;
            if (ev.kind === "fist") ctx.fillRect(gx + 3, hitY - 6, gw - 6, 12);
            else
              ev.lanes.forEach(function (ln) {
                ctx.fillRect(gx + ln * laneW + 5, hitY - 6, laneW - 10, 12);
              });
            ctx.globalAlpha = a * 0.22;
            ev.lanes.forEach(function (ln) {
              ctx.fillRect(gx + ln * laneW + 1, top, laneW - 2, hitY - top);
            });
            ctx.globalAlpha = 1;
            pop = { ev: ev, a: a, rise: -dt };
          }
        }
      }
      if (pop) {
        var lx = pop.ev.kind === "touch" ? gx + (pop.ev.lanes[0] + 0.5) * laneW : gx + gw / 2;
        ctx.globalAlpha = pop.a;
        ctx.fillStyle = sun;
        ctx.font = "600 12px " + sans;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText("+1", lx, hitY - 10 - pop.rise * 30);
        ctx.globalAlpha = 1;
      }
      // lane names and score
      ctx.fillStyle = ink2;
      ctx.font = "11px " + sans;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ["index", "middle", "ring", "little"].forEach(function (nm, ln) {
        ctx.fillText(nm, gx + (ln + 0.5) * laneW, hitY + 6);
      });
      ctx.textAlign = "right";
      ctx.fillText("score " + score, x0 + w - pad, y0 + 6);
      ctx.textAlign = "left";
      ctx.fillText("rhythm game", x0 + pad, y0 + 6);
    }

    var clock = 0, current = SEQ[0][0];
    function render() {
      current = poseAt(clock % PERIOD);
      drawPose(current);
      drawGame(clock);
    }
    resize();
    var visible = false;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
      }).observe(canvas);
    } else visible = true;
    window.addEventListener("resize", function () {
      resize();
      render();
    });
    themeListeners.push(render);
    if (reduceMotion) {
      // still picture: just after the thumb-to-index note is hit
      clock = EVENTS[2].t + 0.1;
      render();
      return;
    }
    var lastNow = 0;
    (function loop(now) {
      var on = visible && !document.hidden;
      // the clock only runs while the figure is on screen; long gaps (a background tab) are skipped
      if (on && lastNow) clock += Math.min(now - lastNow, 100) / 1000;
      lastNow = now;
      if (on) render();
      requestAnimationFrame(loop);
    })(performance.now());
  })();

  /* ---------- Pareto front animation ----------
     A population of candidate routes, each scored on two objectives to minimise
     (path length on x, collision risk on y). Over generations the population
     moves toward a convex trade-off curve; the non-dominated set is drawn in amber. */
  (function pareto() {
    var canvas = document.getElementById("pareto");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var caption = document.getElementById("pareto-caption");
    var replay = document.getElementById("pareto-replay");
    var N = 64;
    var GENERATIONS = 40;
    var GEN_MS = 110;
    var pop = [];
    var gen = 0;
    var lastTick = 0;
    var raf = null;
    var W = 0;
    var H = 0;
    var seed = 7;

    function rand() {
      // small deterministic PRNG so every visit tells the same story
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    function front(x) {
      // convex trade-off curve in the unit square, lower-left is ideal
      return 0.06 + 0.84 * Math.pow(1 - Math.pow(x, 0.55), 1.6);
    }

    function init() {
      seed = 7;
      pop = [];
      for (var i = 0; i < N; i++) {
        var x = 0.2 + 0.78 * rand();
        var y = 0.35 + 0.62 * rand();
        var tx = 0.04 + 0.92 * (i / (N - 1)) + (rand() - 0.5) * 0.03;
        // some individuals reach the front, others stay a little behind it
        var reaches = rand() < 0.42;
        var slack = reaches ? 0 : 0.03 + Math.pow(rand(), 1.8) * 0.3;
        pop.push({ x: x, y: y, px: x, py: y, sx: x, sy: y, tx: tx, slack: slack, rate: 0.07 + rand() * 0.09 });
      }
      gen = 0;
    }

    function step() {
      // one generation: every individual moves part of the way toward its target, with shrinking noise
      var noise = 0.05 * Math.pow(1 - gen / GENERATIONS, 2);
      pop.forEach(function (p) {
        p.px = p.x;
        p.py = p.y;
        var ty = front(p.tx) + p.slack;
        p.x += (p.tx - p.x) * p.rate + (rand() - 0.5) * noise;
        p.y += (ty - p.y) * p.rate + (rand() - 0.5) * noise;
        p.x = Math.min(0.99, Math.max(0.01, p.x));
        p.y = Math.min(0.99, Math.max(0.01, p.y));
      });
      gen++;
    }

    function nonDominated(points) {
      return points.filter(function (a) {
        return !points.some(function (b) {
          return b !== a && b.dx <= a.dx && b.dy <= a.dy && (b.dx < a.dx || b.dy < a.dy);
        });
      });
    }

    function resize() {
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width;
      H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(1);
    }

    function draw(t) {
      if (!W) return;
      var pad = { l: 34, r: 8, t: 10, b: 34 };
      var pw = W - pad.l - pad.r;
      var ph = H - pad.t - pad.b;
      var X = function (v) {
        return pad.l + v * pw;
      };
      var Y = function (v) {
        return pad.t + (1 - v) * ph;
      };
      var ink2 = css("--ink-2");
      var haze = css("--haze");
      var rule = css("--rule");
      var sun = css("--sun");
      var sans = css("--sans");

      ctx.clearRect(0, 0, W, H);

      // axes
      ctx.strokeStyle = rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X(0), Y(1));
      ctx.lineTo(X(0), Y(0));
      ctx.lineTo(X(1), Y(0));
      ctx.stroke();

      ctx.fillStyle = ink2;
      ctx.font = "13px " + sans;
      ctx.textBaseline = "top";
      ctx.textAlign = "right";
      ctx.fillText("path length", X(1), Y(0) + 10);
      ctx.save();
      ctx.translate(X(0) - 12, Y(1));
      ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = "bottom";
      ctx.textAlign = "right";
      ctx.fillText("collision risk", 0, 0);
      ctx.restore();
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("ideal", X(0) + 6, Y(0) + 10);

      // interpolated positions between generations
      var pts = pop.map(function (p) {
        return { dx: p.px + (p.x - p.px) * t, dy: p.py + (p.y - p.py) * t };
      });
      var nd = nonDominated(pts).sort(function (a, b) {
        return a.dx - b.dx;
      });

      // dominated individuals
      ctx.strokeStyle = haze;
      ctx.lineWidth = 1.25;
      pts.forEach(function (p) {
        if (nd.indexOf(p) !== -1) return;
        ctx.beginPath();
        ctx.arc(X(p.dx), Y(p.dy), 3.2, 0, Math.PI * 2);
        ctx.stroke();
      });

      // attainment staircase of the current front
      if (nd.length > 1) {
        ctx.strokeStyle = sun;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(X(nd[0].dx), Y(1));
        nd.forEach(function (p, i) {
          ctx.lineTo(X(p.dx), Y(p.dy));
          var next = nd[i + 1];
          ctx.lineTo(next ? X(next.dx) : X(1), Y(p.dy));
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = sun;
      nd.forEach(function (p) {
        ctx.beginPath();
        ctx.arc(X(p.dx), Y(p.dy), 4.6, 0, Math.PI * 2);
        ctx.fill();
      });

      // generation counter
      ctx.fillStyle = ink2;
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText("generation " + gen, X(1), Y(1));
    }

    function frame(now) {
      if (!lastTick) lastTick = now;
      var t = Math.min(1, (now - lastTick) / GEN_MS);
      draw(t);
      if (t >= 1) {
        if (gen >= GENERATIONS) {
          raf = null;
          caption.textContent = "Candidate drone routes after " + GENERATIONS + " generations.";
          return;
        }
        step();
        lastTick = now;
      }
      raf = requestAnimationFrame(frame);
    }

    function run() {
      if (raf) cancelAnimationFrame(raf);
      init();
      caption.textContent = "Candidate drone routes evolving over generations.";
      if (reduceMotion) {
        while (gen < GENERATIONS) step();
        pop.forEach(function (p) {
          p.px = p.x;
          p.py = p.y;
        });
        caption.textContent = "Candidate drone routes after " + GENERATIONS + " generations.";
        draw(1);
        return;
      }
      step();
      lastTick = 0;
      raf = requestAnimationFrame(frame);
    }

    window.addEventListener("resize", resize);
    themeListeners.push(function () {
      draw(1);
    });
    replay.addEventListener("click", run);
    init();
    resize();
    // start the first run when the figure scrolls into view (fonts ready so labels use the right face)
    var started = false;
    function start() {
      if (started) return;
      started = true;
      (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
        resize();
        run();
      });
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es, obs) {
        if (es[0].isIntersecting) {
          obs.disconnect();
          start();
        }
      }, { threshold: 0.4 }).observe(canvas);
    } else start();
  })();

  /* ---------- Publications ---------- */
  (function publications() {
    var list = document.getElementById("pub-list");
    if (!list) return;
    var count = document.getElementById("pub-count");
    var search = document.getElementById("pub-search");
    var filters = Array.prototype.slice.call(document.querySelectorAll(".filter"));
    var citeNote = document.getElementById("cite-note");
    var cofirstNote = document.getElementById("cofirst-note");
    var pubs = [];
    var cites = {};
    var active = "all";

    var norm = function (s) {
      return s.toLowerCase().replace(/[^a-z0-9]/g, "");
    };
    var esc = function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    };
    var isMe = function (name) {
      return /daison/i.test(name) && /darlan/i.test(name);
    };

    function authorsHtml(p) {
      return p.authors
        .map(function (a) {
          var label = esc(a) + (p.coFirst && (isMe(a) || a === p.authors[0]) ? "*" : "");
          return isMe(a) ? '<span class="me">' + label + "</span>" : label;
        })
        .join(", ");
    }

    function itemHtml(p) {
      var c = cites[norm(p.title)] || 0;
      var details = [p.volume ? "vol. " + esc(p.volume) : "", p.pages ? (/\u2013/.test(p.pages) ? "pp. " : "article ") + esc(p.pages) : ""].filter(Boolean).join(", ");
      var links = [];
      if (p.url) links.push('<a href="' + esc(p.url) + '">' + (p.doi ? "DOI" : "Link") + "</a>");
      if (p.code) links.push('<a href="' + esc(p.code) + '">Code</a>');
      if (c > 0) links.push('<span class="cites">' + c + (c === 1 ? " citation" : " citations") + "</span>");
      return (
        '<li class="pub">' +
        '<p class="pub-title">' +
        (p.url ? '<a href="' + esc(p.url) + '">' + esc(p.title) + "</a>" : esc(p.title)) +
        "</p>" +
        '<p class="pub-authors">' +
        authorsHtml(p) +
        "</p>" +
        '<p class="pub-venue"><em>' +
        esc(p.venue) +
        "</em>" +
        (details ? ", " + details : "") +
        "</p>" +
        (links.length ? '<p class="pub-links">' + links.join("") + "</p>" : "") +
        "</li>"
      );
    }

    function matches(p, q) {
      if (active === "first" && !p.firstAuthor) return false;
      if (active !== "all" && active !== "first" && p.topics.indexOf(active) === -1) return false;
      if (!q) return true;
      var hay = (p.title + " " + p.venue + " " + p.authors.join(" ") + " " + p.year).toLowerCase();
      return q
        .toLowerCase()
        .split(/\s+/)
        .every(function (w) {
          return hay.indexOf(w) !== -1;
        });
    }

    function render() {
      var q = search.value.trim();
      var shown = pubs.filter(function (p) {
        return matches(p, q);
      });
      var years = [];
      shown.forEach(function (p) {
        if (years.indexOf(p.year) === -1) years.push(p.year);
      });
      list.innerHTML = shown.length
        ? years
            .map(function (y) {
              return (
                '<section class="pub-year" aria-label="' +
                y +
                '"><h3>' +
                y +
                "</h3><ol>" +
                shown
                  .filter(function (p) {
                    return p.year === y;
                  })
                  .map(itemHtml)
                  .join("") +
                "</ol></section>"
              );
            })
            .join("")
        : '<p class="pub-empty">No papers match. Try another word or show all papers.</p>';
      count.textContent =
        shown.length === pubs.length ? pubs.length + " papers" : "Showing " + shown.length + " of " + pubs.length + " papers";
      cofirstNote.hidden = !shown.some(function (p) {
        return p.coFirst;
      });
    }

    filters.forEach(function (btn) {
      btn.addEventListener("click", function () {
        active = btn.getAttribute("data-filter");
        filters.forEach(function (b) {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
        render();
      });
    });
    search.addEventListener("input", render);

    Promise.all([
      fetch("data/publications.json").then(function (r) {
        return r.json();
      }),
      fetch("data/citations.json")
        .then(function (r) {
          return r.ok ? r.json() : {};
        })
        .catch(function () {
          return {};
        }),
    ])
      .then(function (res) {
        pubs = res[0];
        cites = (res[1] && res[1].papers) || {};
        if (res[1] && res[1].updated) {
          var d = new Date(res[1].updated + "T00:00:00");
          citeNote.textContent =
            "Citation counts from Google Scholar, " + d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + ".";
        }
        render();
      })
      .catch(function () {
        list.innerHTML =
          '<p class="pub-empty">The publication list could not load. See <a href="https://scholar.google.com/citations?user=h_TVJTIAAAAJ">Google Scholar</a>.</p>';
      });
  })();
})();
