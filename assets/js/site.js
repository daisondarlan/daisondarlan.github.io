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

  document.getElementById("year").textContent = new Date().getFullYear();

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
    // start when fonts are ready so axis labels render in the right face
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
      resize();
      run();
    });
  })();

  /* ---------- Publications ---------- */
  (function publications() {
    var list = document.getElementById("pub-list");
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
