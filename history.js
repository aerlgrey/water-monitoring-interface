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
  let zoomedMetric = null;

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

  function median(values) {
    if (!values.length) return null;
    const s = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function rolling(values, windowSize, fn) {
    const half = Math.max(0, Math.floor(windowSize / 2));
    return values.map((_, i) => {
      const start = Math.max(0, i - half);
      const end = Math.min(values.length, i + half + 1);
      return fn(values.slice(start, end));
    });
  }

  function percentile(sorted, p) {
    if (!sorted.length) return null;
    const idx = (sorted.length - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  }

  function bucketPoints(points, hours, targetCount) {
    if (!points || points.length === 0) return [];
    // Target plotted points by range (readable at 4k+ raw points).
    const target = targetCount || (hours <= 1 ? 120 : hours <= 6 ? 180 : hours <= 12 ? 216 : 288);
    if (points.length <= target) {
      return points.map((p) => ({ t: p.t, v: p.v, mean: p.v, min: p.v, max: p.v, p10: p.v, p90: p.v, count: 1 }));
    }
    const minT = points[0].t.getTime();
    const maxT = points[points.length - 1].t.getTime();
    const span = maxT - minT;
    if (!Number.isFinite(span) || span <= 0) {
      return points.map((p) => ({ t: p.t, v: p.v, mean: p.v, min: p.v, max: p.v, p10: p.v, p90: p.v, count: 1 }));
    }

    const bucketMs = Math.max(60 * 1000, span / target); // at least 1 minute
    const buckets = new Map();
    for (const p of points) {
      const idx = Math.floor((p.t.getTime() - minT) / bucketMs);
      let b = buckets.get(idx);
      if (!b) { b = { tSum: 0, count: 0, sum: 0, values: [] }; buckets.set(idx, b); }
      b.tSum += p.t.getTime();
      b.count += 1;
      b.sum += p.v;
      b.values.push(p.v);
    }

    const out = [];
    const keys = Array.from(buckets.keys()).sort((a, b) => a - b);
    for (const k of keys) {
      const b = buckets.get(k);
      if (!b || !b.count) continue;
      const vals = b.values.slice().sort((a, c) => a - c);
      const mean = b.sum / b.count;
      const med = median(vals);
      out.push({
        t: new Date(b.tSum / b.count),
        v: med !== null ? med : mean, // median resists spikes
        mean: mean,
        min: vals[0],
        max: vals[vals.length - 1],
        p10: percentile(vals, 0.1),
        p90: percentile(vals, 0.9),
        count: b.count,
      });
    }

    // Smooth the central line: rolling median then rolling mean.
    const central = out.map((p) => p.v);
    const rollMed = rolling(central, 7, median);
    const rollMean = rolling(rollMed.map((v) => (v === null ? 0 : v)), 3, (arr) => arr.reduce((a, c) => a + c, 0) / arr.length);
    for (let i = 0; i < out.length; i++) {
      out[i].v = Number.isFinite(rollMean[i]) ? rollMean[i] : out[i].v;
    }
    return out;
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

  function fmtTime(d, hours) {
    if (hours >= 24) {
      return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    }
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

  function buildChartSvg(metric, points, chartType, compact, hours) {
    const m = METRICS[metric];
    const W = 800, H = compact ? 220 : 340;
    const pad = { top: 16, right: 20, bottom: 34, left: 54 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    if (!points.length) {
      return '<svg class="history-chart' + (compact ? ' is-compact' : '') + '" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="' + escapeHtml(m.label) + ' history chart">' +
        '<text x="'+(W/2)+'" y="'+(H/2)+'" text-anchor="middle" fill="#b7c4c9" font-size="13" font-family="ui-monospace, monospace">No data for ' + escapeHtml(m.label) + '</text></svg>';
    }

    const vals = points.map((p) => p.v);
    let dataMin = Math.min.apply(null, vals);
    let dataMax = Math.max.apply(null, vals);
    // Include spread band in domain when available.
    points.forEach((p) => {
      const lo = Number.isFinite(p.p10) ? p.p10 : (Number.isFinite(p.min) ? p.min : p.v);
      const hi = Number.isFinite(p.p90) ? p.p90 : (Number.isFinite(p.max) ? p.max : p.v);
      if (lo < dataMin) dataMin = lo;
      if (hi > dataMax) dataMax = hi;
    });
    if (dataMin === dataMax) { dataMin -= 1; dataMax += 1; }

    // Readable y-axis: zoom to data but keep context/safe range visible.
    let min;
    let max;
    if (metric === "ph") {
      min = Math.min(6.0, dataMin - 0.2);
      max = Math.max(9.0, dataMax + 0.2);
      min = Math.max(0, Math.floor(min * 2) / 2);   // half-step
      max = Math.min(14, Math.ceil(max * 2) / 2);
    } else if (metric === "turbidity") {
      min = 0;
      max = Math.max(6, dataMax * 1.15);
    } else if (metric === "temperature") {
      min = Math.min(10, Math.floor((dataMin - 1) / 5) * 5);
      max = Math.max(35, Math.ceil((dataMax + 1) / 5) * 5);
    } else if (metric === "tds") {
      min = 0;
      max = Math.max(400, Math.ceil((dataMax * 1.15) / 50) * 50);
    } else {
      const range = dataMax - dataMin;
      min = dataMin - range * 0.1;
      max = dataMax + range * 0.1;
    }
    if (!(max > min)) { max = min + 1; }
    const yRange = max - min;
    const xMin = points[0].t.getTime();
    const xMax = points[points.length - 1].t.getTime();
    const xRange = (xMax - xMin) || 1;

    const xFor = (t) => pad.left + ((t - xMin) / xRange) * iw;
    const yFor = (v) => pad.top + ((max - v) / yRange) * ih;
    const clampY = (v) => Math.max(min, Math.min(max, v));

    let parts = [];
    parts.push('<svg class="history-chart' + (compact ? ' is-compact' : '') + '" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="' + escapeHtml(m.label) + ' history chart">');
    parts.push('<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="transparent"/>');

    // Safe/normal range band (subtle) to give context without clutter.
    const t = (window.WM_THRESHOLDS && typeof window.WM_THRESHOLDS.loadThresholds === "function")
      ? window.WM_THRESHOLDS.loadThresholds()
      : null;
    if (t) {
      let bandMin = null;
      let bandMax = null;
      if (metric === "ph") { bandMin = t.ph.goodMin; bandMax = t.ph.goodMax; }
      else if (metric === "turbidity") { bandMin = min; bandMax = t.turbidity.goodMax; }
      else if (metric === "temperature") { bandMin = t.temperature.goodMin; bandMax = t.temperature.goodMax; }
      else if (metric === "tds") { bandMin = min; bandMax = t.tds.goodMax; }
      if (bandMin !== null && bandMax !== null) {
        const yTop = yFor(clampY(Math.max(bandMin, bandMax)));
        const yBot = yFor(clampY(Math.min(bandMin, bandMax)));
        const bh = Math.max(0, yBot - yTop);
        if (bh > 0) {
          parts.push('<rect x="'+pad.left+'" y="'+yTop.toFixed(2)+'" width="'+iw+'" height="'+bh.toFixed(2)+'" fill="rgba(120, 198, 160, 0.08)"></rect>');
        }
      }
    }

    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const v = min + (yRange * i / ticks);
      const y = yFor(v);
      parts.push('<line x1="'+pad.left+'" y1="'+y.toFixed(1)+'" x2="'+(W-pad.right)+'" y2="'+y.toFixed(1)+'" stroke="rgba(176,198,206,0.12)" stroke-dasharray="3 4"/>');
      parts.push('<text x="'+(pad.left-8)+'" y="'+(y+4).toFixed(1)+'" text-anchor="end" fill="#9fb0b6" font-size="10" font-family="ui-monospace, monospace">'+escapeHtml(v.toFixed(m.digits))+'</text>');
    }
    const labelCount = Math.min(compact ? 4 : 6, points.length);
    const lastLabelIdx = labelCount - 1;
    for (let i = 0; i < labelCount; i++) {
      const idx = Math.round((i * (points.length - 1)) / Math.max(1, lastLabelIdx));
      const p = points[idx];
      const x = xFor(p.t.getTime());
      let anchor = "middle";
      let tx = x;
      if (i === 0) { anchor = "start"; tx = x + 2; }
      else if (i === lastLabelIdx) { anchor = "end"; tx = x - 2; }
      parts.push('<line x1="'+x.toFixed(1)+'" y1="'+pad.top+'" x2="'+x.toFixed(1)+'" y2="'+(H-pad.bottom)+'" stroke="rgba(176,198,206,0.06)"/>');
      parts.push('<text x="'+tx.toFixed(1)+'" y="'+(H-8)+'" text-anchor="'+anchor+'" fill="#b7c4c9" font-size="10" font-family="ui-monospace, monospace">'+escapeHtml(fmtTime(p.t, hours || 24))+'</text>');
    }
    parts.push('<line x1="'+pad.left+'" y1="'+pad.top+'" x2="'+pad.left+'" y2="'+(H-pad.bottom)+'" stroke="#6a6577"/>');
    parts.push('<line x1="'+pad.left+'" y1="'+(H-pad.bottom)+'" x2="'+(W-pad.right)+'" y2="'+(H-pad.bottom)+'" stroke="#6a6577"/>');

    const coords = points.map((p) => ({
      x: xFor(p.t.getTime()),
      y: yFor(p.v),
      v: p.v,
      t: p.t,
      minY: yFor(clampY(Number.isFinite(p.min) ? p.min : p.v)),
      maxY: yFor(clampY(Number.isFinite(p.max) ? p.max : p.v)),
      p10Y: yFor(clampY(Number.isFinite(p.p10) ? p.p10 : p.v)),
      p90Y: yFor(clampY(Number.isFinite(p.p90) ? p.p90 : p.v)),
      count: p.count || 1,
      rawMin: Number.isFinite(p.min) ? p.min : p.v,
      rawMax: Number.isFinite(p.max) ? p.max : p.v,
    }));
    if (chartType === "bar") {
      const groupW = iw / coords.length;
      const barW = Math.max(2, Math.min(24, groupW * 0.7));
      coords.forEach((c) => {
        const y = Math.min(c.y, H - pad.bottom);
        const h = Math.max(1, (H - pad.bottom) - y);
        parts.push('<rect x="'+(c.x - barW/2).toFixed(2)+'" y="'+y.toFixed(2)+'" width="'+barW.toFixed(2)+'" height="'+h.toFixed(2)+'" fill="'+m.color+'" fill-opacity="0.55" stroke="'+m.color+'" stroke-width="1" rx="1"><title>'+escapeHtml(fmtDateTime(c.t)+' - '+formatValue(metric,c.v))+'</title></rect>');
      });
    } else {
      // Spread band (min-max) behind the line for variability context.
      if (coords.length > 1) {
        const upper = coords.map((c, i) => (i === 0 ? "M" : "L") + c.x.toFixed(2) + " " + c.maxY.toFixed(2)).join(" ");
        const lower = coords.slice().reverse().map((c) => "L" + c.x.toFixed(2) + " " + c.minY.toFixed(2)).join(" ");
        parts.push('<path d="' + upper + " " + lower + ' Z" fill="' + m.color + '" fill-opacity="0.10" stroke="none"></path>');
      }

      const linePath = coords.map((c, i) => (i===0?"M":"L")+c.x.toFixed(2)+" "+c.y.toFixed(2)).join(" ");
      parts.push('<path d="'+linePath+'" fill="none" stroke="'+m.color+'" stroke-opacity="0.85" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>');

      // No visible markers (too noisy at 4k+ points). Keep invisible hit targets + tooltips.
      coords.forEach((c) => {
        const tip = fmtDateTime(c.t) + " - " + formatValue(metric, c.v) +
          (c.count > 1 ? (" (smoothed, " + c.count + " readings: min " + formatValue(metric, c.rawMin) + " / max " + formatValue(metric, c.rawMax) + ")") : "");
        parts.push('<circle cx="'+c.x.toFixed(2)+'" cy="'+c.y.toFixed(2)+'" r="5" fill="transparent" stroke="transparent"><title>'+escapeHtml(tip)+'</title></circle>');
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

  function renderChartArea(pointsMap, hours) {
    const area = $("history-chart-area");
    if (!area) return;
    const zoom = zoomedMetric && METRICS[zoomedMetric] ? zoomedMetric : null;
    area.className = "history-chart-area is-all" + (zoom ? " has-zoom" : "");

    area.innerHTML = METRIC_ORDER.map((k) => {
      const raw = pointsMap[k] || [];
      const m = METRICS[k];
      const isZoomed = zoom === k;
      const isDim = zoom && !isZoomed;
      const pts = bucketPoints(raw, hours, isZoomed ? 320 : 96);
      const last = raw.length ? formatValue(k, raw[raw.length - 1].v) : "No data";
      const btnLabel = isZoomed ? "Restore" : "Maximize";
      const btnPressed = isZoomed ? "true" : "false";
      const meta = raw.length
        ? (pts.length + " shown / " + raw.length + " pts · Latest " + last)
        : "No data";
      return '<div class="history-chart-block' + (isZoomed ? ' is-zoomed' : '') + (isDim ? ' is-dimmed' : '') + '">' +
        '<div class="history-chart-block-head">' +
          '<h4 class="history-chart-block-title">' + escapeHtml(m.label) + '</h4>' +
          '<div class="history-chart-block-actions">' +
            '<span class="history-chart-block-meta">' + escapeHtml(meta) + '</span>' +
            '<button type="button" class="button button-ghost chart-zoom-btn" data-zoom-metric="' + escapeHtml(k) + '" aria-pressed="' + btnPressed + '" aria-label="' + btnLabel + ' ' + escapeHtml(m.label) + ' chart">' + btnLabel + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="history-chart-wrap">' + buildChartSvg(k, pts, "line", !isZoomed, hours) + '</div>' +
      '</div>';
    }).join("");
  }

  function render() {
    const hours = Number($("history-range") ? $("history-range").value : 24);
    const rangeLabel = "Last " + hours + " hours";
    const metric = "all";

    const pointsMap = {};
    METRIC_ORDER.forEach((k) => { pointsMap[k] = getFilteredPoints(k, hours); });
    const rows = getRangeRows(hours);

    const title = $("history-chart-title");
    if (title) title.textContent = "All metrics - " + rangeLabel;
    const chartLabel = document.querySelector(".history-chart-card .health-label");
    if (chartLabel) chartLabel.textContent = "Charts";

    const count = $("history-count");
    if (count) {
      count.textContent = rows.length + " record" + (rows.length === 1 ? "" : "s");
      count.className = "status-badge " + (rows.length ? "status-good" : "status-unknown");
    }

    const updated = $("history-updated");
    if (updated) {
      updated.textContent = rows.length
        ? ("Showing " + fmtDateTime(rows[0].t) + " to " + fmtDateTime(rows[rows.length - 1].t))
        : "No data in selected range";
    }

    const summaryTitle = $("history-summary-title");
    if (summaryTitle) summaryTitle.textContent = rangeLabel;
    const summaryContext = $("history-summary-context");
    if (summaryContext) summaryContext.textContent = "Latest reading per metric in the selected range.";
    const note = $("history-note");
    if (note) note.textContent = "Latest reading per metric in the " + rangeLabel.toLowerCase() + ".";
    const tableNote = $("history-table-note");
    if (tableNote) tableNote.textContent = "Showing latest 20 records in range (all metrics).";

    renderLegend(metric);
    renderChartArea(pointsMap, hours);
    renderStats(metric, pointsMap);
    renderTable(metric, rows);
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
    const range = $("history-range");
    if (range) range.addEventListener("change", render);

    const area = $("history-chart-area");
    if (area) {
      area.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-zoom-metric]");
        if (!btn) return;
        const key = btn.getAttribute("data-zoom-metric");
        if (!METRICS[key]) return;
        zoomedMetric = zoomedMetric === key ? null : key;
        render();
        const block = area.querySelector('.history-chart-block.is-zoomed') || btn.closest('.history-chart-block');
        if (block && typeof block.scrollIntoView === "function") {
          block.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      });
    }

    loadHistory();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
