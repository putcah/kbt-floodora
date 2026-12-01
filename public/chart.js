import {hour} from "./data.js";

const chartTime = new Intl.DateTimeFormat("id-ID", {hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Makassar"});
const chartDay = new Intl.DateTimeFormat("id-ID", {day: "numeric", month: "short", timeZone: "Asia/Makassar"});

function canvasContext(canvas) {
  const {width, height} = canvas.getBoundingClientRect();
  if (!width || !height) return null;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  const context = canvas.getContext("2d");
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  return {context, width, height};
}

export function drawHero(canvas) {
  const view = canvasContext(canvas);
  if (!view) return;
  const {context: ctx, width, height} = view;
  const haze = ctx.createRadialGradient(width * 0.75, height * 0.84, 0, width * 0.75, height * 0.84, height * 1.7);
  haze.addColorStop(0, "#24c7e02c");
  haze.addColorStop(1, "#21c4df00");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, width, height);
  for (let line = 0; line < 31; line += 1) {
    ctx.beginPath();
    for (let px = 0; px <= width + 4; px += 4) {
      const x = px / width;
      const offset = line * (height / 17.8);
      const wave = Math.sin(x * 7.2 + line * 0.113) * height * 0.24;
      const ripple = Math.cos(x * 13.6 - line * 0.145) * height * 0.15;
      const swell = -Math.exp(-((x - 0.81) ** 2) * 16) * height * 0.32;
      const y = offset + wave + ripple + swell - height * 0.43;
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.lineWidth = line % 6 === 0 ? 1.25 : 0.75;
    ctx.strokeStyle = line % 6 === 0 ? "#8aebf368" : "#68dce23d";
    ctx.stroke();
  }
}

function yStep(maximum) {
  const count = maximum / 4;
  const base = 10 ** Math.floor(Math.log10(count));
  return ([1, 2, 2.5, 5, 10].find(step => step * base >= count) ?? 10) * base;
}

function reduceReadings(readings) {
  if (readings.length <= 450) return readings;
  const step = Math.ceil(readings.length / 220);
  const result = [readings[0]];
  for (let start = 1; start < readings.length - 1; start += step) {
    const group = readings.slice(start, Math.min(start + step, readings.length - 1));
    const low = group.reduce((a, b) => a.height <= b.height ? a : b);
    const high = group.reduce((a, b) => a.height >= b.height ? a : b);
    if (low === high) result.push(low);
    else result.push(...[low, high].sort((a, b) => a.ts - b.ts));
  }
  result.push(readings.at(-1));
  return result;
}

function trace(ctx, points) {
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const next = points[index];
    const middle = (previous.x + next.x) / 2;
    ctx.bezierCurveTo(middle, previous.y, middle, next.y, next.x, next.y);
  }
}

export function makeChart(canvas, hoverLayer, empty, displayNumber) {
  let values = [];
  let timeRange = 24;
  let displaySettings;
  let rightEdge = Date.now();
  let cursor = null;

  function draw() {
    const view = canvasContext(canvas);
    if (!view || !displaySettings) return;
    const {context: ctx, width, height} = view;
    const left = 35;
    const right = width - 12;
    const top = 9;
    const bottom = height - 24;
    const start = rightEdge - timeRange * hour;
    const max = values.reduce((current, value) => Math.max(current, value.height), displaySettings.danger);
    const step = yStep(max * 1.13);
    const limit = Math.ceil(max * 1.07 / step) * step;
    const x = ts => left + (right - left) * Math.min(1, Math.max(0, (ts - start) / (timeRange * hour)));
    const y = value => bottom - (bottom - top) * value / limit;
    const points = values.map(row => ({...row, x: x(row.ts), y: y(row.height)}));

    ctx.lineWidth = 1;
    ctx.font = "10px Manrope, system-ui, sans-serif";
    ctx.fillStyle = "#5d7389";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let index = 0; index <= Math.round(limit / step); index += 1) {
      const tick = index * step;
      const position = y(tick);
      ctx.strokeStyle = "#e7eef4";
      ctx.beginPath();
      ctx.moveTo(left, position);
      ctx.lineTo(right, position);
      ctx.stroke();
      ctx.fillText(displayNumber(tick), left - 7, position);
    }

    const ticks = right - left > 380 ? 6 : 4;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
    for (let index = 0; index <= ticks; index += 1) {
      const ts = start + timeRange * hour * index / ticks;
      const label = timeRange === 168 ? chartDay.format(ts) : chartTime.format(ts);
      const labelWidth = ctx.measureText(label).width;
      ctx.fillText(label, Math.min(width - labelWidth / 2 - 1, Math.max(labelWidth / 2, x(ts))), height - 3);
    }

    if (points.length > 1) {
      const fill = ctx.createLinearGradient(0, top, 0, bottom);
      fill.addColorStop(0, "#57bbdf61");
      fill.addColorStop(1, "#b9e6f510");
      ctx.fillStyle = fill;
      ctx.beginPath();
      trace(ctx, points);
      ctx.lineTo(points.at(-1).x, bottom);
      ctx.lineTo(points[0].x, bottom);
      ctx.closePath();
      ctx.fill();
    }

    for (const [threshold, color] of [[displaySettings.warning, "#b87d22"], [displaySettings.danger, "#ce6467"]]) {
      ctx.strokeStyle = color;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(left, y(threshold));
      ctx.lineTo(right, y(threshold));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    if (points.length) {
      ctx.strokeStyle = "#167eaa";
      ctx.lineWidth = 2.15;
      ctx.beginPath();
      trace(ctx, points);
      ctx.stroke();
      const latest = points.at(-1);
      ctx.fillStyle = "#167eaa";
      ctx.beginPath();
      ctx.arc(latest.x, latest.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    hoverLayer.hidden = true;
    if (cursor === null || cursor < left || cursor > right || !points.length) return;
    const point = points.reduce((near, candidate) => Math.abs(candidate.x - cursor) <= Math.abs(near.x - cursor) ? candidate : near);
    ctx.strokeStyle = "#6c9db7";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(point.x, top);
    ctx.lineTo(point.x, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.fillStyle = "#167eaa";
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
    hoverLayer.textContent = chartDay.format(point.ts) + " · " + chartTime.format(point.ts) + " · " + displayNumber(point.height) + " cm";
    hoverLayer.hidden = false;
    hoverLayer.style.left = Math.max(0, Math.min(width - hoverLayer.offsetWidth, point.x + 10)) + "px";
    hoverLayer.style.top = Math.max(0, point.y - 31) + "px";
  }

  canvas.addEventListener("pointermove", event => {
    cursor = event.clientX - canvas.getBoundingClientRect().left;
    draw();
  });
  canvas.addEventListener("pointerleave", () => {
    cursor = null;
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  document.fonts.ready.then(draw);

  return {
    update(readings, period, settings, now) {
      values = reduceReadings(readings);
      displaySettings = settings;
      timeRange = period;
      rightEdge = Math.max(now, readings.at(-1)?.ts ?? 0);
      empty.hidden = Boolean(readings.length);
      canvas.setAttribute("aria-label", "Grafik ketinggian air, " + readings.length + " pembacaan. Angka pengukuran tersedia di Riwayat Data.");
      draw();
    },
  };
}
