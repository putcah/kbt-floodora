export const hour = 3600000;
export const staleAfter = 120000;
export const pollInterval = 15000;
export const defaults = Object.freeze({
  sensorHeight: 120,
  warning: 50,
  danger: 80,
  source: "demo",
  scenario: "safe",
  endpoint: "",
});

export const levels = Object.freeze({
  safe: {label: "Aman", title: "Kondisi aman", description: "Ketinggian air di bawah ambang waspada."},
  warn: {label: "Waspada", title: "Waspada", description: "Ketinggian air telah mencapai ambang waspada."},
  danger: {label: "Bahaya", title: "Bahaya", description: "Ketinggian air telah mencapai ambang bahaya."},
});

export function waterLevel(height, settings) {
  return height >= settings.danger ? "danger" : height >= settings.warning ? "warn" : "safe";
}

export function validEndpoint(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}

export function validateSettings(settings) {
  const {sensorHeight, warning, danger, source, scenario, endpoint} = settings;
  if (![sensorHeight, warning, danger].every(Number.isFinite)) return "Masukkan angka untuk tinggi sensor dan ambang.";
  if (sensorHeight < 1 || sensorHeight > 10000 || warning < 0.1 || warning >= danger || danger > sensorHeight) {
    return "Gunakan urutan ambang waspada < ambang bahaya ≤ tinggi pemasangan sensor.";
  }
  if (!["demo", "live"].includes(source) || !["safe", "warn", "danger", "offline"].includes(scenario)) {
    return "Pilih sumber dan skenario yang tersedia.";
  }
  if (source === "live" && !validEndpoint(endpoint)) return "Masukkan URL HTTPS yang valid tanpa nama pengguna atau kata sandi.";
  return "";
}

function numberOrNull(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const result = Number(value);
  return Number.isFinite(result) && result >= 0 ? result : null;
}

function distanceOrNull(value) {
  const cm = numberOrNull(value);
  return cm !== null && cm <= 10000 ? cm : null;
}

function alarmOrNull(value) {
  if ([true, 1, "true", "1"].includes(value)) return true;
  if ([false, 0, "false", "0"].includes(value)) return false;
  return null;
}

export function parseTelemetry(payload, settings, now = Date.now()) {
  const list = Array.isArray(payload) ? payload : [payload];
  const oldest = now - 7 * 24 * hour;
  return list.flatMap(row => {
    if (!row || typeof row !== "object") return [];
    const ts = numberOrNull(row.ts) ?? (typeof row.timestamp === "string" ? Date.parse(row.timestamp) : NaN);
    if (!Number.isFinite(ts) || ts < oldest || ts > now + 30000) return [];
    const distance = distanceOrNull(row.distance_cm);
    const measured = distanceOrNull(row.height_cm);
    if (measured === null && distance === null) return [];
    const height = measured ?? Math.max(0, settings.sensorHeight - distance);
    return [{ts, height, distance, measured, alarm: alarmOrNull(row.alarm)}];
  });
}

export function mergeReadings(existing, incoming, now = Date.now()) {
  const cutoff = now - 7 * 24 * hour;
  const merged = new Map();
  for (const row of [...existing, ...incoming]) {
    if (row.ts >= cutoff) merged.set(row.ts, row);
  }
  return [...merged.values()].sort((a, b) => a.ts - b.ts);
}

const recentPattern = [21, 23, 22, 26, 28, 26, 30, 38, 42, 37, 33, 28, 27, 29, 34, 46, 51, 45, 40, 38, 41, 46, 39, 35, 34.2];

function demoReading(ts, height, settings) {
  height = Math.min(settings.sensorHeight, height);
  const distance = Math.round((settings.sensorHeight - height) * 1000) / 1000;
  return {ts, height, distance, alarm: waterLevel(height, settings) !== "safe"};
}

export function demoHistory(settings, now = Date.now()) {
  const first = now - 7 * 24 * hour + 1000;
  const basis = Math.floor(now / hour) * hour - 23 * hour;
  const scale = settings.warning / defaults.warning;
  const readings = [];
  for (let ts = first; ts < basis; ts += 3 * hour) {
    const slot = (ts - first) / (3 * hour);
    const height = (29 + Math.sin(slot * 0.48) * 11 + Math.cos(slot * 0.93) * 5 + (slot % 11 === 6 ? 13 : 0)) * scale;
    readings.push(demoReading(ts, height, settings));
  }
  recentPattern.slice(0, -1).forEach((height, index) => {
    readings.push(demoReading(basis + index * hour, height * scale, settings));
  });
  readings.push(demoReading(now, recentPattern.at(-1) * scale, settings));
  return readings;
}

export function demoTick(settings, counter, now = Date.now()) {
  const wave = Math.sin(counter * 0.7) * 0.055;
  let height = settings.warning * (0.684 + wave);
  if (settings.scenario === "warn") height = settings.warning + (settings.danger - settings.warning) * (0.34 + wave);
  if (settings.scenario === "danger") height = settings.danger + (settings.sensorHeight - settings.danger) * (0.37 + wave);
  return demoReading(now, height, settings);
}
