(function () {
  const cfg = window.THINGSPEAK_CONFIG || {
    channelId: "YOUR_CHANNEL_ID",
    readApiKey: "",
    fields: { ph: 1, turbidity: 2, temperature: 3, tds: 4, latitude: 5, longitude: 6 },
  };

  const METRICS = {
    ph: { label: "pH", unit: "", digits: 2, color: "#A9FBD7" },
    turbidity: { label: "Turbidity", unit: "NTU", digits: 2, color: "#B2E4DB" },
    temperature: { label: "Temperature", unit: "°C", digits: 1, color: "#F3D37A" },
    tds: { label: "TDS", unit: "ppm", digits: 0, color: "#B0C6CE" },
  };
  const METRIC_ORDER = ["ph", "turbidity", "temperature", "tds"];

  let allFeeds = [];

  function $(id) { return document.getElementById(id); }
  function setStatus(msg) { const el = $("history-status"); if (el) el.textContent = msg; }

  function parseNum(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function formatValue(metric, v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return "--";
    const m = METRICS[metric];
    return v.toFixed(m.digits) + (m.unit ? " " + m.unit : "");
  }

  function getStatus(metric, value) {
    const n = parseNum(value);
    if (n === null) return "unknown";
    const t = (window.WM_THRESHOLDS && typeof window.WM_THRESHOLDS.loadThresholds === "function")
      ? window.WM_THRESHOLDS.loadThresholds()
      : {
          ph: { goodMin: 6.5, goodMax: 8.5, warnMin: 6.0, warnMax: 9.0 },
          turbidity: { goodMax: 5, warnMax: 25 },
          temperature: { goodMin: 15, goodMax: 30, warnMin: 10, warnMax: 35 },
          tds: { goodMax: 300, warnMax: 600 },
        };
    if (metric === "ph") {
      if (n >= t.ph.goodMin && n <= t.ph.goodMax) return "good";
      if (n >= t.ph.warnMin && n <= t.ph.warnMax) return "moderate";
      return "poor";
    }
    if (metric === "turbidity") {
      if (n <= t.turbidity.goodMax) return "good";
      if (n <= t.turbidity.warnMax) return "moderate";
      return "poor";
    }
    if (metric === "temperature") {
      if (n >= t.temperature.goodMin && n <= t.temperature.goodMax) return "good";
      if (n >= t.temperature.warnMin && n <= t.temperature.warnMax) return "moderate";
      return "poor";
    }
    if (metric === "tds") {
      if (n <= t.tds.goodMax) return "good";
      if (n <= t.tds.warnMax) return "moderate";
      return "poor";
    }
    return "unknown";
  }

  function statusLabel(s) {
    return ({ good: "Good", moderate: "Warning", poor: "Poor", unknown: "No data" })[s] || "No data";
  }

  function metricField(metric) { return "field" + cfg.fields[metric]; }

  function getFilteredPoints(metric, hours) {
    const cutoff = Date.now() - hours * 60 * 60 * 1000;
    const points = [];
    for (const feed of allFeeds) {
      const t = feed && feed.created_at ? new Date(feed.created_at).getTime() : NaN;
      if (!Number.isFinite(t) || t < cutoff) continue;
      const v = parseNum(feed[metricField(metric)]);
      if (v === null) continue;
      points.push({ t: new Date(t), v });
    }
    points.sort((a, b) => a.t - b.t);
    return points;
  }

  function getRangeRows(hours) {
    const cutoff = Date.now() - hours * 60 * 60 * 1000;
    const rows = [];
    for (const feed of allFeeds) {
      const t = feed && feed.created_at ? new Date(feed.created_at).getTime() : NaN;
      if (!Number.isFinite(t) || t < cutoff) continue;
      rows.push({
        t: new Date(t),
        ph: parseNum(feed[metricField("ph")]),
        turbidity: parseNum(feed[metricField("turbidity")]),
        temperature: parseNum(feed[metricField("temperature")]),
        tds: parseNum(feed[metricField("tds")]),
      });
    }
    rows.sort((a, b) => a.t - b.t);
    return rows;
  }

  function fmtTime(d) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  function fmtDateTime(d) {
    return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]));
  }

  function renderStats(metric, points) {
    const grid = document.querySelector(".stats-grid");
    if (!grid) return;
    if (metric === "all") {
      const items = METRIC_ORDER.map((key) => {
        const pts = points[key] || [];
        const last = pts.length ? pts[pts.length - 1].v : null;
        const st = getStatus(key, last);
        const m = METRICS[key];
        return '<div class="stat-item status-' + st + '">' +
          '<span class="meta-label">' + escapeHtml(m.label) + '</span>' +
          '<strong class="stat-value is-small">' + escapeHtml(formatValue(key, last)) + '</strong>' +
          '<span class="stat-meta">' + escapeHtml(statusLabel(st)) + (pts.length ? ' · ' + pts.length + ' pts' : '') + '</span>' +
        '</div>';
      });
      grid.innerHTML = items.join("");
      grid.classList.add("stats-grid-row");
      return;
    }

    grid.innerHTML =
      '<div class="stat-item"><span class="meta-label">Latest</span><strong id="stat-latest" class="stat-value">--</strong></div>' +
      '<div class="stat-item"><span class="meta-label">Average</span><strong id="stat-avg" class="stat-value">--</strong></div>' +
      '<div class="stat-item"><span class="meta-label">Minimum</span><strong id="stat-min" class="stat-value">--</strong></div>' +
      '<div class="stat-item"><span class="meta-label">Maximum</span><strong id="stat-max" class="stat-value">--</strong></div>';
    grid.classList.add("stats-grid-row");

    const set = (id, val) => { const el = $(id); if (el) el.textContent = val; };
    if (!points.length) {
      set("stat-latest", "--"); set("stat-avg", "--"); set("stat-min", "--"); set("stat-max", "--");
      return;
    }
    const vals = points.map((p) => p.v);
    const avg = vals.reduce((a,b) => a+b, 0) / vals.length;
    set("stat-latest", formatValue(metric, vals[vals.length - 1]));
    set("stat-avg", formatValue(metric, avg));
    set("stat-min", formatValue(metric, Math.min.apply(null, vals)));
    set("stat-max", formatValue(metric, Math.max.apply(null, vals)));
  }

  function renderTable(metric, pointsOrRows) {
    const headRow = document.querySelector(".data-table thead tr");
    const body = $("history-table-body");
    if (!body) return;

    if (metric === "all") {
      if (headRow) headRow.innerHTML = "<th>Time</th><th>pH</th><th>Turbidity</th><th>Temp</th><th>TDS</th>";
      const rows = pointsOrRows || [];
      if (!rows.length) {
        body.innerHTML = '<tr><td colspan="5" class="muted">No data in selected range.</td></tr>';
        return;
      }
      body.innerHTML = rows.slice(-20).reverse().map((r) => {
        return "<tr>" +
          "<td>" + escapeHtml(fmtDateTime(r.t)) + "</td>" +
          "<td>" + escapeHtml(formatValue("ph", r.ph)) + "</td>" +
          "<td>" + escapeHtml(formatValue("turbidity", r.turbidity)) + "</td>" +
          "<td>" + escapeHtml(formatValue("temperature", r.temperature)) + "</td>" +
          "<td>" + escapeHtml(formatValue("tds", r.tds)) + "</td>" +
        "</tr>";
      }).join("");
      return;
    }

    if (headRow) headRow.innerHTML = "<th>Time</th><th>Value</th><th>Status</th>";
    const points = pointsOrRows || [];
    if (!points.length) {
      body.innerHTML = '<tr><td colspan="3" class="muted">No data in selected range.</td></tr>';
      return;
    }
    const rows = points.slice(-20).reverse().map((p) => {
      const st = getStatus(metric, p.v);
      const cls = "status-" + st;
      return '<tr>' +
        '<td>' + escapeHtml(fmtDateTime(p.t)) + '</td>' +
        '<td>' + escapeHtml(formatValue(metric, p.v)) + '</td>' +
        '<td><span class="status-badge ' + cls + '">' + escapeHtml(statusLabel(st)) + '</span></td>' +
      '</tr>';
    });
    body.innerHTML = rows.join("");
  }

  function buildChartSvg(metric, points, chartType, compact) {
    const m = METRICS[metric];
    const W = 800, H = compact ? 220 : 320;
    const pad = { top: 16, right: 20, bottom: 30, left: 54 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    if (!points.length) {
      return '<svg class="history-chart' + (compact ? ' is-compact' : '') + '" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="' + escapeHtml(m.label) + ' history chart">' +
        '<text x="'+(W/2)+'" y="'+(H/2)+'" text-anchor="middle" fill="#b7c4c9" font-size="13" font-family="ui-monospace, monospace">No data for ' + escapeHtml(m.label) + '</text></svg>';
    }

    const vals = points.map((p) => p.v);
    let min = Math.min.apply(null, vals);
    let max = Math.max.apply(null, vals);
    if (min === max) { min -= 1; max += 1; }
    const range = max - min;
    min = min - range * 0.1;
    max = max + range * 0.1;
    const yRange = max - min || 1;
    const xMin = points[0].t.getTime();
    const xMax = points[points.length - 1].t.getTime();
    const xRange = (xMax - xMin) || 1;

    const xFor = (t) => pad.left + ((t - xMin) / xRange) * iw;
    const yFor = (v) => pad.top + ((max - v) / yRange) * ih;

    let parts = [];
    parts.push('<svg class="history-chart' + (compact ? ' is-compact' : '') + '" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="' + escapeHtml(m.label) + ' history chart">');
    parts.push('<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="transparent"/>');
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const v = min + (yRange * i / ticks);
      const y = yFor(v);
      parts.push('<line x1="'+pad.left+'" y1="'+y.toFixed(1)+'" x2="'+(W-pad.right)+'" y2="'+y.toFixed(1)+'" stroke="rgba(176,198,206,0.14)" stroke-dasharray="3 3"/>');
      parts.push('<text x="'+(pad.left-8)+'" y="'+(y+4).toFixed(1)+'" text-anchor="end" fill="#b7c4c9" font-size="11" font-family="ui-monospace, monospace">'+escapeHtml(v.toFixed(m.digits))+'</text>');
    }
    const labelCount = Math.min(6, points.length);
    for (let i = 0; i < labelCount; i++) {
      const idx = Math.round((i * (points.length - 1)) / Math.max(1, labelCount - 1));
      const p = points[idx];
      const x = xFor(p.t.getTime());
      parts.push('<line x1="'+x.toFixed(1)+'" y1="'+pad.top+'" x2="'+x.toFixed(1)+'" y2="'+(H-pad.bottom)+'" stroke="rgba(176,198,206,0.06)"/>');
      parts.push('<text x="'+x.toFixed(1)+'" y="'+(H-8)+'" text-anchor="middle" fill="#b7c4c9" font-size="11" font-family="ui-monospace, monospace">'+escapeHtml(fmtTime(p.t))+'</text>');
    }
    parts.push('<line x1="'+pad.left+'" y1="'+pad.top+'" x2="'+pad.left+'" y2="'+(H-pad.bottom)+'" stroke="#6a6577"/>');
    parts.push('<line x1="'+pad.left+'" y1="'+(H-pad.bottom)+'" x2="'+(W-pad.right)+'" y2="'+(H-pad.bottom)+'" stroke="#6a6577"/>');

    const coords = points.map((p) => ({ x: xFor(p.t.getTime()), y: yFor(p.v), v: p.v, t: p.t }));
    if (chartType === "bar") {
      const groupW = iw / coords.length;
      const barW = Math.max(2, Math.min(24, groupW * 0.7));
      coords.forEach((c) => {
        const y = Math.min(c.y, H - pad.bottom);
        const h = Math.max(1, (H - pad.bottom) - y);
        parts.push('<rect x="'+(c.x - barW/2).toFixed(2)+'" y="'+y.toFixed(2)+'" width="'+barW.toFixed(2)+'" height="'+h.toFixed(2)+'" fill="'+m.color+'" fill-opacity="0.55" stroke="'+m.color+'" stroke-width="1" rx="1"><title>'+escapeHtml(fmtDateTime(c.t)+' - '+formatValue(metric,c.v))+'</title></rect>');
      });
    } else {
      const linePath = coords.map((c, i) => (i===0?"M":"L")+c.x.toFixed(2)+" "+c.y.toFixed(2)).join(" ");
      if (chartType === "area") {
        const areaPath = linePath + " L "+coords[coords.length-1].x.toFixed(2)+" "+(H-pad.bottom).toFixed(2)+" L "+coords[0].x.toFixed(2)+" "+(H-pad.bottom).toFixed(2)+" Z";
        parts.push('<path d="'+areaPath+'" fill="'+m.color+'" fill-opacity="0.14" stroke="none"></path>');
      }
      parts.push('<path d="'+linePath+'" fill="none" stroke="'+m.color+'" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path>');
      coords.forEach((c) => {
        parts.push('<circle cx="'+c.x.toFixed(2)+'" cy="'+c.y.toFixed(2)+'" r="2.5" fill="#1e1c23" stroke="'+m.color+'" stroke-width="1.5"><title>'+escapeHtml(fmtDateTime(c.t)+' - '+formatValue(metric,c.v))+'</title></circle>');
      });
    }
    parts.push('</svg>');
    return parts.join("");
  }

  function renderLegend(metric) {
    const el = $("history-legend-items");
    if (!el) return;
    const keys = metric === "all" ? METRIC_ORDER : [metric];
    el.innerHTML = keys.map((k) => {
      const m = METRICS[k];
      return '<span class="legend-item"><span class="legend-swatch" style="background:' + m.color + ';border-color:' + m.color + '"></span><span>' + escapeHtml(m.label + (m.unit ? " (" + m.unit + ")" : "")) + '</span></span>';
    }).join("");
  }

  function renderChartArea(metric, pointsMap, chartType) {
    const area = $("history-chart-area");
    if (!area) return;
    if (metric === "all") {
      area.className = "history-chart-area is-all";
      area.innerHTML = METRIC_ORDER.map((k) => {
        const pts = pointsMap[k] || [];
        const m = METRICS[k];
        const last = pts.length ? formatValue(k, pts[pts.length - 1].v) : "No data";
        return '<div class="history-chart-block">' +
          '<div class="history-chart-block-head">' +
            '<h4 class="history-chart-block-title">' + escapeHtml(m.label) + '</h4>' +
            '<span class="history-chart-block-meta">' + escapeHtml(pts.length + " pts · Latest " + last) + '</span>' +
          '</div>' +
          '<div class="history-chart-wrap">' + buildChartSvg(k, pts, chartType, true) + '</div>' +
        '</div>';
      }).join("");
      return;
    }
    area.className = "history-chart-area is-single";
    const pts = pointsMap[metric] || [];
    area.innerHTML = '<div class="history-chart-wrap">' + buildChartSvg(metric, pts, chartType, false) + '</div>';
  }

  function render() {
    const metric = $("history-metric") ? $("history-metric").value : "ph";
    const hours = Number($("history-range") ? $("history-range").value : 24);
    const chartType = $("history-chart") ? $("history-chart").value : "line";
    const rangeLabel = "Last " + hours + " hours";
    const isAll = metric === "all";

    const pointsMap = {};
    METRIC_ORDER.forEach((k) => { pointsMap[k] = getFilteredPoints(k, hours); });
    const rows = isAll ? getRangeRows(hours) : [];
    const activePoints = isAll ? [] : (pointsMap[metric] || []);
    const totalPoints = isAll
      ? METRIC_ORDER.reduce((sum, k) => sum + pointsMap[k].length, 0)
      : activePoints.length;

    const title = $("history-chart-title");
    if (title) title.textContent = (isAll ? "All metrics" : METRICS[metric].label) + " - " + rangeLabel;
    const chartLabel = document.querySelector(".history-chart-card .health-label");
    if (chartLabel) chartLabel.textContent = isAll ? "Charts" : "Chart";

    const count = $("history-count");
    if (count) {
      count.textContent = isAll
        ? (rows.length + " record" + (rows.length === 1 ? "" : "s"))
        : (activePoints.length + " point" + (activePoints.length === 1 ? "" : "s"));
      count.className = "status-badge " + ((isAll ? rows.length : activePoints.length) ? "status-good" : "status-unknown");
    }

    const updated = $("history-updated");
    if (updated) {
      const refPoints = isAll
        ? rows
        : activePoints;
      updated.textContent = refPoints.length
        ? ("Showing " + fmtDateTime(refPoints[0].t) + " to " + fmtDateTime(refPoints[refPoints.length - 1].t))
        : "No data in selected range";
    }

    const summaryTitle = $("history-summary-title");
    if (summaryTitle) summaryTitle.textContent = rangeLabel;
    const summaryContext = $("history-summary-context");
    if (summaryContext) {
      summaryContext.textContent = isAll
        ? "Latest reading per metric in the selected range."
        : "Calculated from the selected range.";
    }
    const note = $("history-note");
    if (note) {
      note.textContent = isAll
        ? "Latest reading per metric in the " + rangeLabel.toLowerCase() + "."
        : "Values are calculated from the " + rangeLabel.toLowerCase() + ".";
    }
    const tableNote = $("history-table-note");
    if (tableNote) {
      tableNote.textContent = isAll
        ? "Showing latest 20 records in range (all metrics)."
        : "Showing latest 20 records in range.";
    }

    renderLegend(metric);
    renderChartArea(metric, pointsMap, chartType);
    renderStats(metric, isAll ? pointsMap : activePoints);
    renderTable(metric, isAll ? rows : activePoints);
  }

  async function loadHistory() {
    if (!cfg.channelId || cfg.channelId === "YOUR_CHANNEL_ID") {
      setStatus("Configure your ThingSpeak channel ID in thingspeak.js to load history.");
      allFeeds = [];
      render();
      return;
    }

    setStatus("Loading last 48 hours of data from ThingSpeak...");
    const params = new URLSearchParams();
    params.set("days", "2");
    if (cfg.readApiKey) params.set("api_key", cfg.readApiKey);
    const url = "https://api.thingspeak.com/channels/" + encodeURIComponent(cfg.channelId) + "/feeds.json?" + params.toString();

    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("ThingSpeak history request failed (" + res.status + ")");
      const data = await res.json();
      allFeeds = Array.isArray(data.feeds) ? data.feeds : [];
      setStatus("Loaded " + allFeeds.length + " records (last 48 hours).");
      render();
    } catch (err) {
      console.error("Failed to load history:", err);
      setStatus("Could not load history from ThingSpeak. Check channel ID/privacy and try again.");
      allFeeds = [];
      render();
    }
  }

  function init() {
    if (!$("history-chart-area")) return;
    const btn = $("history-generate");
    if (btn) btn.addEventListener("click", render);
    ["history-metric", "history-range", "history-chart"].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener("change", render);
    });
    loadHistory();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
