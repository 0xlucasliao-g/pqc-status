/* Post-Quantum Readiness Tracker: renders data/pqc-status.json client-side. No dependencies. */
(function () {
  "use strict";

  var STATUS_ORDER = ["Not required", "Confirmed solution", "Proposed", "In research", "Unknown", "No solution"];
  var VULN_LABEL = { shor: "Shor-broken", grover: "Grover-weakened", none: "No cryptography", unknown: "Unknown" };
  var state = { data: null, changelog: null, latest: null, sortKey: null, sortDir: 1, activeChain: null };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(u) { return typeof u === "string" && /^https?:\/\//i.test(u) ? u : null; }
  function link(url, text) {
    var u = safeUrl(url);
    return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a>" : esc(text);
  }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
  function statusClass(s) { return "st-" + String(s).replace(/\s+/g, "-"); }
  function pill(s) { return '<span class="pill ' + statusClass(s) + '">' + esc(s) + "</span>"; }
  function rank(s) { var i = STATUS_ORDER.indexOf(s); return i < 0 ? 0 : i; }
  function worst(rows) {
    return rows.reduce(function (acc, r) { return rank(r.status) > rank(acc) ? r.status : acc; }, rows.length ? rows[0].status : null);
  }

  function fetchJSON(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(path + " → HTTP " + r.status);
      return r.json();
    });
  }

  function init() {
    Promise.all([
      fetchJSON("data/pqc-status.json"),
      fetchJSON("data/changelog.json").catch(function () { return { entries: [] }; }),
      fetchJSON("data/latest-update.json").catch(function () { return null; })
    ])
      .then(function (res) {
        state.data = res[0];
        state.changelog = res[1];
        state.latest = res[2];
        index();
        renderAll();
      })
      .catch(function (err) {
        var el = $("#load-error");
        el.hidden = false;
        el.textContent = "Could not load data (" + err.message + "). If you opened this file directly, serve the folder over HTTP (e.g. python3 -m http.server).";
        $("#last-updated").textContent = "";
      });
  }

  function index() {
    var d = state.data;
    d.chainById = {}; d.stageById = {}; d.algoById = {};
    d.chains.forEach(function (c) { d.chainById[c.id] = c; });
    d.stages.forEach(function (s, i) { s.order = i; d.stageById[s.id] = s; });
    d.algorithms.forEach(function (a) { d.algoById[a.id] = a; });
  }

  var ICONS = {
    pulse: '<path d="M3 12h4l2-6 4 12 2-6h6" />',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
    atom: '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M8 7h7"/>'
  };
  function icon(name, size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
  }
  var STATUS_COLOR = { "Confirmed solution": "#15803d", "Proposed": "#2563eb", "In research": "#f59e0b", "No solution": "#dc2626", "Unknown": "#64748b", "Not required": "#2f6f60" };


  /* ---------- Latest Update banner (data/latest-update.json) ---------- */
  function renderMarkdown(src) {
    function inline(s) {
      var re = /`([^`]+)`|\[([^\]]+)\]\((https:[^)\s]+)\)|\*\*([^*]+)\*\*/g;
      var out = "", last = 0, m;
      while ((m = re.exec(s))) {
        out += esc(s.slice(last, m.index));
        if (m[1] != null) {
          out += "<code>" + esc(m[1]) + "</code>";
        } else if (m[2] != null) {
          var u = typeof m[3] === "string" && /^https:\/\//i.test(m[3]) ? m[3] : null;
          out += u
            ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(m[2]) + "</a>"
            : esc(m[0]);
        } else {
          out += "<strong>" + esc(m[4]) + "</strong>";
        }
        last = re.lastIndex;
      }
      return out + esc(s.slice(last));
    }
    var lines = String(src == null ? "" : src).replace(/\r\n/g, "\n").split("\n");
    var html = [], i = 0;
    while (i < lines.length) {
      if (lines[i].trim() === "") { i++; continue; }
      if (/^-\s/.test(lines[i])) {
        var items = [];
        while (i < lines.length && /^-\s/.test(lines[i])) {
          items.push("<li>" + inline(lines[i].replace(/^-\s/, "")) + "</li>");
          i++;
        }
        html.push("<ul>" + items.join("") + "</ul>");
        continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() !== "" && !/^-\s/.test(lines[i])) {
        para.push(lines[i]);
        i++;
      }
      html.push("<p>" + inline(para.join(" ")) + "</p>");
    }
    return html.join("");
  }

  function renderLatest() {
    var el = $("#latest-update");
    if (!el) return;
    var u = state.latest;
    if (!u || typeof u.markdown !== "string" || !u.markdown.trim()) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }
    var label = u.label || u.date || "";
    var dt = typeof u.date === "string" ? u.date : "";
    el.hidden = false;
    el.innerHTML =
      '<aside class="latest" aria-labelledby="latest-kicker">' +
        '<div class="latest-head">' +
          '<span class="latest-kicker" id="latest-kicker">Latest Update</span>' +
          (label ? '<time class="latest-date"' + (dt ? ' datetime="' + esc(dt) + '"' : "") + ">" + esc(label) + "</time>" : "") +
        "</div>" +
        '<div class="latest-body" id="latest-body">' + renderMarkdown(u.markdown) + "</div>" +
        '<button type="button" class="latest-more" id="latest-more" aria-expanded="false" aria-controls="latest-body">Show more</button>' +
      "</aside>";
    var btn = $("#latest-more");
    var box = el.querySelector(".latest");
    if (btn && box) {
      btn.addEventListener("click", function () {
        var open = box.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        btn.textContent = open ? "Show less" : "Show more";
      });
    }
  }

  function renderAll() {
    var d = state.data;
    $("#last-updated").innerHTML = "Data updated <strong>" + esc(d.meta.last_updated) + "</strong>";
    $("#hero-scope").textContent = d.chains.length + " chains · " + d.rows.length + " components · " + d.algorithms.length + " algorithms";
    Array.prototype.forEach.call(document.querySelectorAll("[data-icon]"), function (el) { el.innerHTML = icon(el.dataset.icon, 20); });
    renderLatest();
    renderSummary(); renderLegend(); renderHeatmap(); setupFilters(); renderTable();
    renderChainCards(); renderChainTabs(); renderAlgorithms(); renderChangelog(); renderMethodology();
    setupChrome();
    applyHash();
    window.addEventListener("hashchange", applyHash);
  }

  /* ---------- Chrome: theme, nav, reveal, tooltip, counters ---------- */
  function setupChrome() {
    var root = document.documentElement, btn = $("#theme-toggle");
    function syncBtn() { btn.setAttribute("aria-label", root.getAttribute("data-theme") === "dark" ? "Switch to light theme" : "Switch to dark theme"); }
    syncBtn();
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("pqc-theme", next); } catch (e) {}
      syncBtn();
    });
    var bar = $("#topbar");
    window.addEventListener("scroll", function () { bar.classList.toggle("scrolled", window.scrollY > 8); }, { passive: true });

    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var reveals = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window && !reduce) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.04 });
      Array.prototype.forEach.call(reveals, function (el) { io.observe(el); });
    } else { Array.prototype.forEach.call(reveals, function (el) { el.classList.add("in"); }); }

    var links = Array.prototype.slice.call(document.querySelectorAll("#nav a"));
    var secs = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
    if ("IntersectionObserver" in window) {
      var vis = {};
      var so = new IntersectionObserver(function (es) {
        es.forEach(function (e) { vis[e.target.id] = e.isIntersecting ? e.intersectionRatio : 0; });
        var best = null, bv = 0;
        Object.keys(vis).forEach(function (k) { if (vis[k] > bv) { bv = vis[k]; best = k; } });
        links.forEach(function (a) { a.classList.toggle("active", a.getAttribute("href") === "#" + best); });
      }, { rootMargin: "-70px 0px -45% 0px", threshold: [0, 0.1, 0.3, 0.6] });
      secs.forEach(function (s) { if (s) so.observe(s); });
    }

    // counters + meter animation
    Array.prototype.forEach.call(document.querySelectorAll("[data-count]"), function (el) {
      var target = parseFloat(el.dataset.count), t0 = null, dur = 1100;
      if (reduce) { el.textContent = target; return; }
      function step(ts) {
        if (t0 === null) t0 = ts;
        var k = Math.min((ts - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(target * e);
        if (k < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
    var arc = $("#meter-arc");
    if (arc) requestAnimationFrame(function () { requestAnimationFrame(function () { arc.style.strokeDashoffset = arc.dataset.final; }); });

    // tooltip
    var tip = $("#tip");
    function place(e) {
      var x = e.clientX + 14, y = e.clientY + 16, w = tip.offsetWidth, h = tip.offsetHeight;
      if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
      if (y + h > window.innerHeight - 8) y = e.clientY - h - 14;
      tip.style.left = Math.max(8, x) + "px"; tip.style.top = Math.max(8, y) + "px";
    }
    document.addEventListener("mouseover", function (e) {
      var t = e.target.closest("[data-tip]");
      if (!t) return;
      tip.textContent = t.getAttribute("data-tip"); tip.hidden = false; place(e);
    });
    document.addEventListener("mousemove", function (e) { if (!tip.hidden) place(e); });
    document.addEventListener("mouseout", function (e) { if (e.target.closest("[data-tip]")) tip.hidden = true; });
  }

  /* ---------- Summary / hero ---------- */
  function renderSummary() {
    var d = state.data, rows = d.rows;
    var cells = {}, shorCells = 0, totalCells = 0;
    rows.forEach(function (r) { var k = r.chain + "|" + r.stage; (cells[k] = cells[k] || []).push(r); });
    Object.keys(cells).forEach(function (k) {
      totalCells++;
      if (cells[k].some(function (r) { return r.vulnerability === "shor"; })) shorCells++;
    });
    var confirmedChains = d.chains.filter(function (c) { return rows.some(function (r) { return r.chain === c.id && r.status === "Confirmed solution"; }); }).length;
    var proposedChains = d.chains.filter(function (c) { return rows.some(function (r) { return r.chain === c.id && r.status === "Proposed"; }); }).length;
    var noPlan = d.chains.filter(function (c) {
      var rs = rows.filter(function (r) { return r.chain === c.id && r.vulnerability === "shor"; });
      return rs.length && rs.every(function (r) { return r.status === "No solution" || r.status === "Unknown"; });
    }).length;
    var shorRows = rows.filter(function (r) { return r.vulnerability === "shor"; }).length;
    var noSol = rows.filter(function (r) { return r.status === "No solution"; }).length;
    var pct = Math.round(100 * shorCells / Math.max(totalCells, 1));

    // meter (donut) + status mix
    var C = 2 * Math.PI * 80, counts = {};
    rows.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
    var order = ["Confirmed solution", "Proposed", "In research", "Unknown", "No solution", "Not required"];
    var mix = order.filter(function (s) { return counts[s]; }).map(function (s) {
      return '<span class="' + statusClass(s) + '" style="flex:' + counts[s] + '" data-tip="' + esc(s + ": " + counts[s] + " components") + '"></span>';
    }).join("");
    var mixLegend = order.filter(function (s) { return counts[s]; }).map(function (s) {
      return '<span><i style="background:' + STATUS_COLOR[s] + '"></i>' + esc(s) + " " + counts[s] + "</span>";
    }).join("");
    $("#hero-meter").innerHTML =
      '<div class="meter"><svg viewBox="0 0 200 200" role="img" aria-label="' + pct + ' percent of chain and stage cells use Shor-broken cryptography">' +
      '<defs><linearGradient id="mgrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbbf24"/><stop offset="1" stop-color="#f87171"/></linearGradient></defs>' +
      '<circle class="track" cx="100" cy="100" r="80" fill="none" stroke-width="14"/>' +
      '<circle id="meter-arc" class="arc" cx="100" cy="100" r="80" fill="none" stroke-width="14" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" data-final="' + (C * (1 - pct / 100)).toFixed(1) + '"/></svg>' +
      '<div class="center"><div class="pct"><span data-count="' + pct + '">0</span><small>%</small></div><div class="cap">Shor-exposed</div></div></div>' +
      '<div class="meter-label">Quantum exposure</div>' +
      '<div class="meter-sub">' + shorCells + " of " + totalCells + " chain × stage cells depend on a primitive a quantum computer breaks outright.</div>" +
      '<div class="mixbar" aria-hidden="true">' + mix + "</div><div class=\"mixlegend\">" + mixLegend + "</div>";

    var stats = [
      ["blue", d.chains.length, "", "Chains tracked"],
      ["red", shorRows, " / " + rows.length, "Components on Shor-broken cryptography"],
      ["green", confirmedChains, "", "Chains with a confirmed mainnet PQ solution"],
      ["violet", proposedChains, "", "Chains with at least one concrete PQ proposal"],
      ["amber", noPlan, "", "Chains with no public PQ plan for any exposed component"],
      ["red", noSol, "", "Exposed components with no public proposal"]
    ];
    $("#summary-cards").innerHTML = stats.map(function (c) {
      return '<div class="stat ' + c[0] + '"><div class="num"><span data-count="' + c[1] + '">0</span><small>' + esc(c[2]) + '</small></div><div class="lbl">' + esc(c[3]) + "</div></div>";
    }).join("");
    $("#context").innerHTML = (d.meta.context || []).map(function (c) {
      return "<div><strong>" + esc(c.date) + "</strong>" + esc(c.text) + " " + link(c.url, "Source") + "</div>";
    }).join("");
  }

  /* ---------- Chain cards ---------- */
  function renderChainCards() {
    var d = state.data, order = ["Confirmed solution", "Proposed", "In research", "Unknown", "No solution", "Not required"];
    $("#chain-grid").innerHTML = d.chains.map(function (c) {
      var rs = d.rows.filter(function (r) { return r.chain === c.id; });
      var counts = {}; rs.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
      var exposed = rs.filter(function (r) { return r.vulnerability === "shor"; });
      var addressed = exposed.filter(function (r) { return r.status === "Proposed" || r.status === "Confirmed solution"; }).length;
      var bar = order.filter(function (s) { return counts[s]; }).map(function (s) {
        return '<span class="' + statusClass(s) + '" style="flex:' + counts[s] + '" data-tip="' + esc(s + ": " + counts[s]) + '"></span>';
      }).join("");
      var legend = order.filter(function (s) { return counts[s]; }).map(function (s) { return esc(s) + " " + counts[s]; }).join(" · ");
      var pctExp = Math.round(100 * exposed.length / Math.max(rs.length, 1));
      return '<a class="ccard" href="#chain=' + esc(c.id) + '">' +
        '<div class="ccard-top"><h3>' + esc(c.name) + '</h3>' + (c.symbol && c.symbol !== "-" ? '<span class="sym">' + esc(c.symbol) + "</span>" : "") + "</div>" +
        '<div class="cons">' + esc(c.consensus) + "</div>" +
        '<div class="kpis"><div><b>' + exposed.length + '</b>Shor-exposed</div><div><b>' + addressed + '</b>with proposal</div><div><b>' + rs.length + "</b>components</div></div>" +
        '<div><div class="exposure" data-tip="' + pctExp + '% of components are Shor-exposed"><span style="width:' + pctExp + '%"></span></div></div>' +
        '<div><div class="bar" aria-hidden="true">' + bar + '</div><div class="bar-legend">' + legend + "</div></div>" +
        '<span class="go">View transaction journey ' + icon("route", 14) + "</span></a>";
    }).join("");
  }

  function renderLegend() {
    $("#legend").innerHTML = STATUS_ORDER.slice().reverse().map(function (s) {
      return '<span><i class="swatch ' + statusClass(s) + '"></i>' + esc(s) + "</span>";
    }).join("") + '<span><i class="swatch" style="background:#fafafa"></i>No component at this stage</span>';
  }

  /* ---------- Heatmap ---------- */
  function renderHeatmap() {
    var d = state.data;
    var head = "<thead><tr><th scope=\"col\">Chain</th>" + d.stages.map(function (s) {
      return '<th scope="col" data-tip="' + esc(s.description) + '">' + esc(s.name) + "</th>";
    }).join("") + "</tr></thead>";
    var body = "<tbody>" + d.chains.map(function (c) {
      return '<tr><th scope="row"><a href="#chain=' + esc(c.id) + '">' + esc(c.name) + "</a></th>" + d.stages.map(function (s) {
        var rs = d.rows.filter(function (r) { return r.chain === c.id && r.stage === s.id; });
        if (!rs.length) return '<td class="na" data-tip="No component tracked at this stage">–</td>';
        var w = worst(rs);
        var tip = c.name + " · " + s.name + "\n" + rs.map(function (r) { return "• " + r.component + " — " + r.status; }).join("\n") + "\n(click to filter table)";
        return '<td class="' + statusClass(w) + '"><button type="button" data-chain="' + esc(c.id) + '" data-stage="' + esc(s.id) + '" data-tip="' + esc(tip) + '" aria-label="' + esc(c.name + ", " + s.name + ": " + w) + '">' + esc(w) + (rs.length > 1 ? ' <span class="small">(' + rs.length + ")</span>" : "") + "</button></td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody>";
    var t = $("#heatmap");
    t.innerHTML = head + body;
    t.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-chain]");
      if (!b) return;
      setFilters({ chain: b.dataset.chain, stage: b.dataset.stage, vuln: "", status: "", q: "" });
      $("#details").scrollIntoView({ behavior: "smooth" });
    });
  }

  /* ---------- Filters + table ---------- */
  function opt(v, label) { return '<option value="' + esc(v) + '">' + esc(label) + "</option>"; }
  function setupFilters() {
    var d = state.data;
    $("#f-chain").insertAdjacentHTML("beforeend", d.chains.map(function (c) { return opt(c.id, c.name); }).join(""));
    $("#f-stage").insertAdjacentHTML("beforeend", d.stages.map(function (s) { return opt(s.id, s.name); }).join(""));
    $("#f-vuln").insertAdjacentHTML("beforeend", d.vulnerabilities.map(function (v) { return opt(v.id, v.label); }).join(""));
    $("#f-status").insertAdjacentHTML("beforeend", d.statuses.map(function (s) { return opt(s.id, s.id); }).join(""));
    ["#f-chain", "#f-stage", "#f-vuln", "#f-status"].forEach(function (id) { $(id).addEventListener("change", renderTable); });
    $("#f-q").addEventListener("input", renderTable);
    $("#f-reset").addEventListener("click", function () { setFilters({ chain: "", stage: "", vuln: "", status: "", q: "" }); });
    Array.prototype.forEach.call(document.querySelectorAll("#detail-table th[data-sort]"), function (th) {
      th.addEventListener("click", function () {
        var k = th.dataset.sort;
        state.sortDir = state.sortKey === k ? -state.sortDir : 1;
        state.sortKey = k;
        renderTable();
      });
    });
  }
  function setFilters(f) {
    $("#f-chain").value = f.chain; $("#f-stage").value = f.stage; $("#f-vuln").value = f.vuln; $("#f-status").value = f.status; $("#f-q").value = f.q;
    renderTable();
  }
  function rowText(r) {
    var d = state.data;
    return [d.chainById[r.chain].name, d.stageById[r.stage].name, r.component, r.notes, r.status, VULN_LABEL[r.vulnerability]]
      .concat(r.algorithms.map(function (a) { return d.algoById[a] ? d.algoById[a].name : a; }))
      .concat(r.proposals.map(function (p) { return p.label + " " + p.status; }))
      .join(" ").toLowerCase();
  }
  function sortVal(r, k) {
    var d = state.data;
    if (k === "chain") return d.chains.indexOf(d.chainById[r.chain]);
    if (k === "stage") return d.stageById[r.stage].order;
    if (k === "status") return -rank(r.status);
    if (k === "vulnerability") return ["shor", "unknown", "grover", "none"].indexOf(r.vulnerability);
    return String(r[k] || "").toLowerCase();
  }
  function algoList(r) {
    var d = state.data;
    if (!r.algorithms.length) return '<span class="muted">—</span>';
    return r.algorithms.map(function (a) {
      var al = d.algoById[a];
      return '<a href="#algo-' + esc(a) + '">' + esc(al ? al.name : a) + "</a>";
    }).join("<br>");
  }
  function proposalList(r) {
    var items = r.proposals.map(function (p) {
      return "<li>" + link(p.url, p.label) + (p.status && p.status !== "-" ? ' <span class="muted small">(' + esc(p.status) + ")</span>" : "") + "</li>";
    });
    (r.partial_mitigations || []).forEach(function (p) {
      items.push('<li><span class="small muted">Partial / opt-in:</span> ' + link(p.url, p.label) + ' <span class="muted small">(' + esc(p.status) + ")</span></li>");
    });
    if (r.confirmed_solution && r.confirmed_solution !== "None") items.push("<li><strong>Confirmed:</strong> " + esc(r.confirmed_solution) + "</li>");
    return items.length ? "<ul>" + items.join("") + "</ul>" : '<span class="muted">—</span>';
  }
  function sourceLinks(r) {
    return (r.sources || []).map(function (u, i) { return link(u, "[" + (i + 1) + "] " + host(u)); }).join(" ") +
      '<div class="muted small">checked ' + esc(r.last_checked) + "</div>";
  }
  function renderTable() {
    var d = state.data;
    var f = { chain: $("#f-chain").value, stage: $("#f-stage").value, vuln: $("#f-vuln").value, status: $("#f-status").value, q: $("#f-q").value.trim().toLowerCase() };
    var rows = d.rows.filter(function (r) {
      return (!f.chain || r.chain === f.chain) && (!f.stage || r.stage === f.stage) && (!f.vuln || r.vulnerability === f.vuln) &&
        (!f.status || r.status === f.status) && (!f.q || rowText(r).indexOf(f.q) >= 0);
    });
    if (state.sortKey) {
      var k = state.sortKey, dir = state.sortDir;
      rows = rows.slice().sort(function (a, b) { var x = sortVal(a, k), y = sortVal(b, k); return x < y ? -dir : x > y ? dir : 0; });
    }
    Array.prototype.forEach.call(document.querySelectorAll("#detail-table th[data-sort]"), function (th) {
      th.classList.toggle("asc", th.dataset.sort === state.sortKey && state.sortDir === 1);
      th.classList.toggle("desc", th.dataset.sort === state.sortKey && state.sortDir === -1);
    });
    $("#row-count").textContent = "showing " + rows.length + " / " + d.rows.length + " components";
    $("#detail-table tbody").innerHTML = rows.map(function (r) {
      return "<tr>" +
        '<td data-label="Chain"><a href="#chain=' + esc(r.chain) + '">' + esc(d.chainById[r.chain].name) + "</a></td>" +
        '<td data-label="Stage">' + esc(d.stageById[r.stage].name) + "</td>" +
        '<td data-label="Component">' + esc(r.component) + (r.notes ? '<div class="muted small">' + esc(r.notes) + "</div>" : "") + "</td>" +
        '<td data-label="Algorithms">' + algoList(r) + "</td>" +
        '<td data-label="Impact" class="vuln vuln-' + esc(r.vulnerability) + '">' + esc(VULN_LABEL[r.vulnerability] || r.vulnerability) + "</td>" +
        '<td data-label="Proposals">' + proposalList(r) + "</td>" +
        '<td data-label="Status">' + pill(r.status) + "</td>" +
        '<td data-label="Sources" class="src">' + sourceLinks(r) + "</td></tr>";
    }).join("") || '<tr><td colspan="8" class="muted">No components match these filters.</td></tr>';
  }

  /* ---------- Chain drill-down ---------- */
  function renderChainTabs() {
    var d = state.data;
    $("#chain-tabs").innerHTML = d.chains.map(function (c) {
      return '<button type="button" role="tab" data-chain="' + esc(c.id) + '" aria-selected="false">' + esc(c.name) + "</button>";
    }).join("");
    $("#chain-tabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-chain]");
      if (b) location.hash = "chain=" + b.dataset.chain;
    });
    showChain(d.chains[0].id, false);
  }
  function showChain(id, scroll) {
    var d = state.data, c = d.chainById[id];
    if (!c) return;
    state.activeChain = id;
    Array.prototype.forEach.call(document.querySelectorAll("#chain-tabs button"), function (b) { b.setAttribute("aria-selected", String(b.dataset.chain === id)); });
    var rows = d.rows.filter(function (r) { return r.chain === id; });
    var counts = {};
    rows.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
    var bar = STATUS_ORDER.slice().reverse().filter(function (s) { return counts[s]; }).map(function (s) {
      return '<span class="' + statusClass(s) + '" style="flex:' + counts[s] + '" data-tip="' + esc(s + ": " + counts[s]) + '"></span>';
    }).join("");
    var barLegend = STATUS_ORDER.slice().reverse().filter(function (s) { return counts[s]; }).map(function (s) { return esc(s) + " " + counts[s]; }).join(" · ");
    var html = '<div class="chain-head"><div><h3>' + esc(c.name) + (c.symbol && c.symbol !== "-" ? ' <span class="sym">' + esc(c.symbol) + "</span>" : "") + "</h3>" +
      "<p>" + esc(c.summary) + "</p>" +
      "<h3>Key proposals &amp; plans</h3><ul class=\"plist\">" + (c.headline_proposals || []).map(function (p) {
        return "<li>" + link(p.url, p.label) + (p.status && p.status !== "-" ? ' <span class="muted small">(' + esc(p.status) + ")</span>" : "") + "</li>";
      }).join("") + "</ul></div>" +
      '<div class="box kv"><div><b>Consensus</b><br>' + esc(c.consensus) + "</div>" +
      "<div><b>Why included</b><br>" + esc(c.inclusion) + "</div>" +
      (c.rank ? "<div><b>Market-cap rank</b><br>#" + esc(c.rank) + " on CoinGecko (" + esc(d.meta.chain_selection.snapshot_date) + ")</div>" : "") +
      "<div><b>Last checked</b><br>" + esc(c.last_checked) + "</div>" +
      '<div class="bar" aria-hidden="true">' + bar + '</div><div class="bar-legend">' + barLegend + "</div></div></div>" +
      "<h3>Transaction journey</h3>" +
      '<div class="table-scroll"><table class="data stack"><thead><tr><th>Stage</th><th>Component</th><th>Algorithms</th><th>Quantum impact</th><th>Proposals</th><th>Status</th><th>Sources</th></tr></thead><tbody>' +
      d.stages.map(function (s) {
        var rs = rows.filter(function (r) { return r.stage === s.id; });
        if (!rs.length) return '<tr><td data-label="Stage">' + esc(s.name) + '</td><td colspan="6" class="muted">No separate component tracked at this stage.</td></tr>';
        return rs.map(function (r) {
          return '<tr><td data-label="Stage">' + esc(s.name) + '</td><td data-label="Component">' + esc(r.component) + (r.notes ? '<div class="muted small">' + esc(r.notes) + "</div>" : "") + '</td><td data-label="Algorithms">' + algoList(r) +
            '</td><td data-label="Impact" class="vuln vuln-' + esc(r.vulnerability) + '">' + esc(VULN_LABEL[r.vulnerability]) + '</td><td data-label="Proposals">' + proposalList(r) + '</td><td data-label="Status">' + pill(r.status) + '</td><td data-label="Sources" class="src">' + sourceLinks(r) + "</td></tr>";
        }).join("");
      }).join("") + "</tbody></table></div>";
    $("#chain-detail").innerHTML = html;
    if (scroll) $("#chains").scrollIntoView({ behavior: "smooth" });
  }
  function applyHash() {
    var m = /^#chain=([\w-]+)$/.exec(location.hash);
    if (m && state.data.chainById[m[1]]) showChain(m[1], true);
  }

  /* ---------- Algorithms ---------- */
  function renderAlgorithms() {
    var d = state.data;
    var groups = [
      ["shor", "Broken by Shor's algorithm (public-key cryptography)"],
      ["grover", "Weakened by Grover's algorithm (hashes & symmetric crypto)"],
      ["pq", "Post-quantum replacements"]
    ];
    $("#algo-groups").innerHTML = groups.map(function (g) {
      var list = d.algorithms.filter(function (a) { return a.impact === g[0]; });
      return "<h3>" + esc(g[1]) + " <span class=\"muted small\">(" + list.length + ")</span></h3>" +
        '<div class="table-scroll"><table class="algo-table"><thead><tr><th>Algorithm</th><th>Severity</th><th>Where it is used</th><th>Why</th><th>Replacement</th><th>Sources</th></tr></thead><tbody>' +
        list.map(function (a) {
          var used = d.rows.filter(function (r) { return r.algorithms.indexOf(a.id) >= 0; }).map(function (r) { return r.chain; });
          var uniq = used.filter(function (x, i) { return used.indexOf(x) === i; }).length;
          return '<tr id="algo-' + esc(a.id) + '"><td><strong>' + esc(a.name) + '</strong><div class="muted small">' + esc(a.family) + "</div></td>" +
            '<td class="vuln vuln-' + esc(a.impact) + '">' + esc(a.severity) + "</td>" +
            "<td>" + esc(a.used_by) + (uniq ? '<div class="muted small">' + uniq + " tracked chain(s)</div>" : "") + "</td>" +
            "<td>" + esc(a.note) + "</td><td>" + esc(a.replacements) + "</td>" +
            '<td class="src">' + (a.sources || []).map(function (u, i) { return link(u, "[" + (i + 1) + "] " + host(u)); }).join(" ") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }).join("");
  }

  /* ---------- Changelog ---------- */
  function renderChangelog() {
    var d = state.data, entries = (state.changelog.entries || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    $("#changelog-list").innerHTML = entries.map(function (e) {
      var cname = e.chain === "all" ? "All" : (d.chainById[e.chain] ? d.chainById[e.chain].name : e.chain);
      return '<li><span class="date">' + esc(e.date) + '</span><span class="tag">' + esc(cname) + '</span><span class="tag">' + esc(e.type) + "</span>" + esc(e.summary) + (e.url ? " " + link(e.url, "Source") : "") + "</li>";
    }).join("") || '<li class="muted">No entries yet.</li>';
  }

  /* ---------- Methodology ---------- */
  function renderMethodology() {
    var d = state.data, m = d.meta;
    var all = {};
    function add(u) { if (safeUrl(u)) all[u] = true; }
    d.rows.forEach(function (r) { (r.sources || []).forEach(add); r.proposals.forEach(function (p) { add(p.url); }); (r.partial_mitigations || []).forEach(function (p) { add(p.url); }); });
    d.algorithms.forEach(function (a) { (a.sources || []).forEach(add); });
    d.chains.forEach(function (c) { (c.headline_proposals || []).forEach(function (p) { add(p.url); }); });
    (m.context || []).forEach(function (c) { add(c.url); });
    add(m.chain_selection.source);
    var urls = Object.keys(all).sort(function (a, b) { return host(a) < host(b) ? -1 : host(a) > host(b) ? 1 : a < b ? -1 : 1; });
    $("#methodology-body").innerHTML =
      "<h3>Chain selection</h3><p>" + esc(m.chain_selection.method) + " " + link(m.chain_selection.source, "CoinGecko") + "</p>" +
      "<h3>Lifecycle stages</h3><ul>" + d.stages.map(function (s) { return "<li><strong>" + esc(s.name) + ":</strong> " + esc(s.description) + "</li>"; }).join("") + "</ul>" +
      "<h3>Quantum impact</h3><ul>" + d.vulnerabilities.map(function (v) { return "<li><strong>" + esc(v.label) + ":</strong> " + esc(v.description) + "</li>"; }).join("") + "</ul>" +
      "<h3>Status definitions</h3><ul>" + d.statuses.map(function (s) { return "<li>" + pill(s.id) + " " + esc(s.description) + "</li>"; }).join("") + "</ul>" +
      "<h3>Rules</h3><ul>" +
      "<li>Every status claim links to a primary source (improvement proposal, PR, official blog or spec) where one exists; third-party trackers are used only where no primary source documents a fact, and are labelled as such in notes.</li>" +
      "<li>Proposal numbers, statuses and dates are copied from the source; where nothing is found the row says “No public proposal found”.</li>" +
      "<li>The heatmap colours each chain × stage cell by its least-ready component, so one unaddressed component keeps a cell red.</li>" +
      "<li>Opt-in, application-level or third-party protections (e.g. vault programs) are listed as partial mitigations and never count as a confirmed protocol solution.</li>" +
      "<li>Each row carries a <code>last_checked</code> date; the dataset is re-scanned daily and changes are logged in the changelog.</li></ul>" +
      "<h3>All sources (" + urls.length + ")</h3><ol class=\"sources-list\">" + urls.map(function (u) { return "<li>" + link(u, u) + "</li>"; }).join("") + "</ol>";
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
