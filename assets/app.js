/* Post-Quantum Readiness Tracker: renders data/pqc-status.json client-side. No dependencies. */
(function () {
  "use strict";

  var STATUS_ORDER = ["Not required", "Confirmed solution", "Proposed", "In research", "Unknown", "No solution"];
  var VULN_LABEL = { shor: "Shor-broken", grover: "Grover-weakened", none: "No cryptography", unknown: "Unknown" };
  var state = { data: null, changelog: null, sortKey: null, sortDir: 1, activeChain: null };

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
    Promise.all([fetchJSON("data/pqc-status.json"), fetchJSON("data/changelog.json").catch(function () { return { entries: [] }; })])
      .then(function (res) {
        state.data = res[0];
        state.changelog = res[1];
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

  function renderAll() {
    var d = state.data;
    $("#last-updated").innerHTML = "Data last updated <strong>" + esc(d.meta.last_updated) + "</strong><br><span class=\"small\">" + d.chains.length + " chains · " + d.rows.length + " components</span>";
    renderSummary(); renderLegend(); renderHeatmap(); setupFilters(); renderTable();
    renderChainTabs(); renderAlgorithms(); renderChangelog(); renderMethodology();
    applyHash();
    window.addEventListener("hashchange", applyHash);
  }

  /* ---------- Summary ---------- */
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
    var cards = [
      [d.chains.length, "Chains tracked"],
      [Math.round(100 * shorCells / Math.max(totalCells, 1)) + "%", "Chain × stage cells with a Shor-broken primitive (" + shorCells + "/" + totalCells + ")"],
      [shorRows + " / " + rows.length, "Components using Shor-broken cryptography"],
      [confirmedChains, "Chains with a confirmed (mainnet, protocol-level) PQ solution"],
      [proposedChains, "Chains with at least one concrete PQ proposal"],
      [noPlan, "Chains with no public PQ plan for any exposed component"],
      [noSol, "Exposed components with no public proposal"]
    ];
    $("#summary-cards").innerHTML = cards.map(function (c) {
      return '<div class="card"><div class="num">' + esc(c[0]) + '</div><div class="lbl">' + esc(c[1]) + "</div></div>";
    }).join("");
    var ctx = (d.meta.context || []).map(function (c) {
      return "<div><strong>" + esc(c.date) + "</strong>: " + esc(c.text) + " " + link(c.url, "Source") + "</div>";
    }).join("");
    $("#context").innerHTML = ctx;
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
      return '<th scope="col" title="' + esc(s.description) + '">' + esc(s.name) + "</th>";
    }).join("") + "</tr></thead>";
    var body = "<tbody>" + d.chains.map(function (c) {
      return '<tr><th scope="row"><a href="#chain=' + esc(c.id) + '">' + esc(c.name) + "</a></th>" + d.stages.map(function (s) {
        var rs = d.rows.filter(function (r) { return r.chain === c.id && r.stage === s.id; });
        if (!rs.length) return '<td class="na" title="No component tracked at this stage">–</td>';
        var w = worst(rs);
        var tip = c.name + " · " + s.name + "\n" + rs.map(function (r) { return "• " + r.component + " — " + r.status; }).join("\n");
        return '<td class="' + statusClass(w) + '"><button type="button" data-chain="' + esc(c.id) + '" data-stage="' + esc(s.id) + '" title="' + esc(tip) + '" aria-label="' + esc(c.name + ", " + s.name + ": " + w) + '">' + esc(w) + (rs.length > 1 ? ' <span class="small">(' + rs.length + ")</span>" : "") + "</button></td>";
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
    $("#row-count").textContent = "Showing " + rows.length + " of " + d.rows.length + " components.";
    $("#detail-table tbody").innerHTML = rows.map(function (r) {
      return "<tr>" +
        '<td><a href="#chain=' + esc(r.chain) + '">' + esc(d.chainById[r.chain].name) + "</a></td>" +
        "<td>" + esc(d.stageById[r.stage].name) + "</td>" +
        "<td>" + esc(r.component) + (r.notes ? '<div class="muted small">' + esc(r.notes) + "</div>" : "") + "</td>" +
        "<td>" + algoList(r) + "</td>" +
        '<td class="vuln-' + esc(r.vulnerability) + '">' + esc(VULN_LABEL[r.vulnerability] || r.vulnerability) + "</td>" +
        "<td>" + proposalList(r) + "</td>" +
        "<td>" + pill(r.status) + "</td>" +
        '<td class="src">' + sourceLinks(r) + "</td></tr>";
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
      return '<span class="' + statusClass(s) + '" style="flex:' + counts[s] + '" title="' + esc(s + ": " + counts[s]) + '"></span>';
    }).join("");
    var barLegend = STATUS_ORDER.slice().reverse().filter(function (s) { return counts[s]; }).map(function (s) { return esc(s) + " " + counts[s]; }).join(" · ");
    var html = '<div class="chain-head"><div><h3>' + esc(c.name) + (c.symbol && c.symbol !== "-" ? ' <span class="muted">(' + esc(c.symbol) + ")</span>" : "") + "</h3>" +
      "<p>" + esc(c.summary) + "</p>" +
      "<h3>Key proposals &amp; plans</h3><ul>" + (c.headline_proposals || []).map(function (p) {
        return "<li>" + link(p.url, p.label) + (p.status && p.status !== "-" ? ' <span class="muted small">(' + esc(p.status) + ")</span>" : "") + "</li>";
      }).join("") + "</ul></div>" +
      '<div class="kv"><div><b>Consensus:</b> ' + esc(c.consensus) + "</div>" +
      "<div><b>Why included:</b> " + esc(c.inclusion) + "</div>" +
      (c.rank ? "<div><b>Market-cap rank (CoinGecko, " + esc(d.meta.chain_selection.snapshot_date) + "):</b> #" + esc(c.rank) + "</div>" : "") +
      "<div><b>Last checked:</b> " + esc(c.last_checked) + "</div>" +
      '<div class="bar" aria-hidden="true">' + bar + '</div><div class="small muted">' + barLegend + "</div></div></div>" +
      "<h3>Transaction journey</h3>" +
      '<div class="table-scroll"><table class="data"><thead><tr><th>Stage</th><th>Component</th><th>Algorithms</th><th>Quantum impact</th><th>Proposals</th><th>Status</th><th>Sources</th></tr></thead><tbody>' +
      d.stages.map(function (s) {
        var rs = rows.filter(function (r) { return r.stage === s.id; });
        if (!rs.length) return '<tr><td>' + esc(s.name) + '</td><td colspan="6" class="muted">No separate component tracked at this stage.</td></tr>';
        return rs.map(function (r) {
          return "<tr><td>" + esc(s.name) + "</td><td>" + esc(r.component) + (r.notes ? '<div class="muted small">' + esc(r.notes) + "</div>" : "") + "</td><td>" + algoList(r) +
            '</td><td class="vuln-' + esc(r.vulnerability) + '">' + esc(VULN_LABEL[r.vulnerability]) + "</td><td>" + proposalList(r) + "</td><td>" + pill(r.status) + '</td><td class="src">' + sourceLinks(r) + "</td></tr>";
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
            '<td class="vuln-' + (a.impact === "pq" ? "none" : esc(a.impact)) + '">' + esc(a.severity) + "</td>" +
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
