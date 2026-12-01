import {defaults, hour, staleAfter, pollInterval, levels, waterLevel, validateSettings, demoHistory, demoTick, parseTelemetry, mergeReadings} from "./data.js";
import {drawHero, makeChart} from "./chart.js";
import {mountIcons} from "./icons.js";
import {mountSurvey, refreshSurveyResults} from "./survey.js";

const get = id => document.getElementById(id);
const formatNumber = new Intl.NumberFormat("id-ID", {maximumFractionDigits: 1}).format;
const formatDate = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  second: "2-digit", hourCycle: "h23", timeZone: "Asia/Makassar",
}).format;
const storageKey = "floodora-settings-v1";
const offlineDemoKey = "floodora-offline-demo-v1";
const pageSize = 12;
const form = get("settings-form");
const chart = makeChart(get("chart"), get("chart-tooltip"), get("chart-empty"), formatNumber);
const heroArt = get("hero-art");
const pages = [...document.querySelectorAll(".page")];
const nav = [...document.querySelectorAll("[data-page]")];
const chartButtons = [...document.querySelectorAll("[data-period]")];
const compact = matchMedia("(max-width: 720px)");

function loadSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    const values = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, stored?.[key] ?? fallback]));
    return validateSettings(values) ? {...defaults} : values;
  } catch {
    return {...defaults};
  }
}

function loadDemoReadings(configuration) {
  if (configuration.scenario !== "offline") return demoHistory(configuration);
  try {
    const saved = JSON.parse(localStorage.getItem(offlineDemoKey));
    if (Number.isFinite(saved?.ts) && saved.ts > 0 && saved.ts <= Date.now() && Number.isFinite(saved.height)) {
      return [...demoHistory(configuration, saved.ts).slice(0, -1), saved];
    }
  } catch {
    // Storage can be unavailable in a restricted browser.
  }
  return demoHistory(configuration);
}

let settings = loadSettings();
let readings = settings.source === "demo" ? loadDemoReadings(settings) : [];
let connection = settings.source === "demo" ? "ready" : "loading";
let activePage = "";
let chartPeriod = 24;
let historyPage = 1;
let simulationCounter = 0;
let request = null;
let toastTimer;
let revision = 0;

function notify(message) {
  clearTimeout(toastTimer);
  get("toast").textContent = message;
  get("toast").hidden = false;
  toastTimer = setTimeout(() => { get("toast").hidden = true; }, 3300);
}

function text(id, value) {
  const node = get(id);
  if (node.textContent !== value) node.textContent = value;
}

function measurement(value) {
  return value == null ? "—" : formatNumber(value);
}

function alarmLabel(value) {
  if (value === null || value === undefined) return "Tidak diketahui";
  return value ? "Aktif" : "Tidak aktif";
}

function recent(hours, now) {
  return readings.filter(row => row.ts >= now - hours * hour);
}

function renderSummary(now) {
  const latest = readings.at(-1);
  const demo = settings.source === "demo";
  const age = now - (latest?.ts ?? 0);
  const stale = !demo && connection === "ready" && age >= staleAfter;
  const unavailable = connection !== "ready" || stale;
  const level = latest ? levels[waterLevel(latest.height, settings)] : null;
  let headline = level?.title ?? "Menunggu data";
  let description = level?.description ?? "Pembacaan sensor akan tampil setelah data diterima.";
  if (connection === "error") {
    headline = demo ? "Wi-Fi terputus" : "Telemetri terputus";
    description = latest ? "Dashboard menampilkan pembacaan terakhir. Kondisi saat ini belum diketahui." : "Periksa koneksi perangkat dan endpoint telemetri.";
  } else if (stale) {
    headline = "Data kedaluwarsa";
    description = "Pembacaan terakhir berusia 2 menit atau lebih.";
  }

  get("hero").dataset.tone = unavailable || !latest ? "offline" : waterLevel(latest.height, settings);
  text("hero-title", headline);
  text("hero-description", description);
  text("last-update", latest ? "Pembacaan terakhir · " + formatDate(latest.ts) + " WITA" : "Belum ada pembacaan");
  text("height-value", measurement(latest?.height));
  text("distance-value", measurement(latest?.distance));
  const alarm = unavailable ? null : latest?.alarm;
  text("alarm-value", alarmLabel(alarm));
  get("alarm-icon").classList.toggle("teal", alarm !== true);
  get("alarm-icon").classList.toggle("amber", alarm === true);
  text("alarm-note", demo ? "Buzzer pada perangkat simulasi" : "Buzzer pada perangkat");
  text("height-note", unavailable && latest ? "Pembacaan terakhir yang tersedia" : "Dari dasar pengukuran");
  text("range-safe", "< " + formatNumber(settings.warning) + " cm");
  text("range-warn", formatNumber(settings.warning) + "–< " + formatNumber(settings.danger) + " cm");
  text("range-danger", "≥ " + formatNumber(settings.danger) + " cm");
  text("threshold-subtitle", demo ? "Batas ketinggian air untuk simulasi." : "Batas ketinggian air untuk status dashboard.");
  text("foot-caption", demo ? "Pembacaan di halaman ini menggunakan data simulasi." : "Gunakan pengaturan untuk mengubah sumber telemetri.");
  for (const button of chartButtons) button.setAttribute("aria-pressed", String(Number(button.dataset.period) === chartPeriod));
  chart.update(recent(chartPeriod, now), chartPeriod, settings, now);
}

function tableCell(value, style) {
  const cell = document.createElement("td");
  if (style) {
    const badge = document.createElement("span");
    badge.className = "tag " + style;
    badge.textContent = value;
    cell.append(badge);
  } else {
    cell.textContent = value;
  }
  return cell;
}

function renderHistory(now) {
  const hours = Number(get("history-period").value);
  const filtered = recent(hours, now).reverse();
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  historyPage = Math.min(historyPage, totalPages);
  const current = filtered.slice((historyPage - 1) * pageSize, historyPage * pageSize);
  const body = get("history-body");
  const rows = current.map(reading => {
    const row = document.createElement("tr");
    const level = waterLevel(reading.height, settings);
    row.append(
      tableCell(formatDate(reading.ts)),
      tableCell(measurement(reading.height) + " cm"),
      tableCell(reading.distance === null ? "—" : measurement(reading.distance) + " cm"),
      tableCell(levels[level].label, level),
      tableCell(alarmLabel(reading.alarm)),
    );
    return row;
  });
  if (!rows.length) {
    const row = document.createElement("tr");
    const cell = tableCell("Belum ada pembacaan pada rentang ini.");
    cell.colSpan = 5;
    cell.className = "empty-table";
    row.append(cell);
    rows.push(row);
  }
  body.replaceChildren(...rows);
  text("history-count", formatNumber(filtered.length) + " pembacaan");
  text("history-page", historyPage + " / " + totalPages);
  text("history-description", settings.source === "demo" ? "Data simulasi diurutkan dari pembacaan terbaru." : "Data yang diterima diurutkan dari pembacaan terbaru.");
  get("history-prev").disabled = historyPage <= 1;
  get("history-next").disabled = historyPage >= totalPages;
  get("export").disabled = !filtered.length;
}

function render() {
  const demo = settings.source === "demo";
  get("mode-tag").dataset.mode = settings.source;
  text("mode-name", demo ? "Data simulasi" : "Telemetri langsung");
  text("sidebar-device", demo ? "Perangkat simulasi" : "ESP32 · HC-SR04");
  const now = Date.now();
  if (activePage === "ringkasan") renderSummary(now);
  if (activePage === "riwayat") renderHistory(now);
  get("refresh").disabled = !!request || (demo && settings.scenario === "offline");
}

function menu(open) {
  get("sidebar").classList.toggle("open", open);
  get("scrim").hidden = !open;
  get("menu-toggle").setAttribute("aria-expanded", String(open));
  get("menu-toggle").setAttribute("aria-label", open ? "Tutup navigasi" : "Buka navigasi");
  get("sidebar").inert = compact.matches && !open;
}

function route() {
  const previous = activePage;
  const fragment = location.hash.slice(1);
  activePage = pages.some(page => page.id === fragment) ? fragment : "ringkasan";
  for (const page of pages) page.hidden = page.id !== activePage;
  for (const link of nav) {
    if (link.dataset.page === activePage) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (activePage === "pengaturan") {
    syncForm();
    text("form-status", "");
  }
  menu(false);
  render();
  if (activePage === "rekap-survei" && activePage !== previous) refreshSurveyResults();
  if (activePage !== previous && previous) {
    window.scrollTo(0, 0);
    get("content").focus({preventScroll: true});
  }
}

async function refresh(manual = false) {
  if (settings.source === "demo") {
    if (settings.scenario === "offline") return;
    readings = mergeReadings(readings, [demoTick(settings, ++simulationCounter)]);
    connection = "ready";
    render();
    if (manual) notify("Data simulasi diperbarui.");
    return;
  }

  if (request) return;
  const controller = new AbortController();
  const thisRevision = revision;
  request = controller;
  const timeout = setTimeout(() => controller.abort(), 8000);
  render();
  try {
    const response = await fetch(settings.endpoint, {
      signal: controller.signal, credentials: "omit", cache: "no-store", redirect: "error",
      headers: {Accept: "application/json"},
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const payload = await response.json();
    if (revision !== thisRevision) return;
    const incoming = parseTelemetry(payload, settings);
    if (!incoming.length) throw new Error("Telemetri kosong atau tidak valid");
    readings = mergeReadings(readings, incoming);
    connection = "ready";
    if (manual) notify("Telemetri diperiksa.");
  } catch {
    if (revision !== thisRevision) return;
    connection = "error";
    if (manual) notify("Telemetri gagal dimuat.");
  } finally {
    clearTimeout(timeout);
    if (revision === thisRevision) {
      request = null;
      render();
    }
  }
}

function syncSourceFields() {
  const live = get("source-mode").value === "live";
  get("demo-fields").hidden = live;
  get("live-fields").hidden = !live;
  get("endpoint").disabled = !live;
  get("endpoint").required = live;
}

function syncForm() {
  for (const [name, value] of Object.entries(settings)) form.elements.namedItem(name).value = value;
  syncSourceFields();
}

function saveSettings(event) {
  event.preventDefault();
  const fields = form.elements;
  const next = {
    sensorHeight: fields.sensorHeight.valueAsNumber,
    warning: fields.warning.valueAsNumber,
    danger: fields.danger.valueAsNumber,
    source: fields.source.value,
    scenario: fields.scenario.value,
    endpoint: fields.endpoint.value.trim(),
  };
  const message = validateSettings(next);
  get("form-status").dataset.error = String(Boolean(message));
  if (message) {
    text("form-status", message);
    return;
  }

  const sourceChanged = next.source !== settings.source || (next.source === "live" && next.endpoint !== settings.endpoint);
  const calibrationChanged = next.sensorHeight !== settings.sensorHeight;
  const simulationChanged = sourceChanged || calibrationChanged || next.warning !== settings.warning || next.danger !== settings.danger;
  const scenarioChanged = settings.scenario !== next.scenario;
  revision += 1;
  request?.abort();
  request = null;
  settings = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    text("form-status", "Pengaturan tersimpan di browser ini.");
  } catch {
    text("form-status", "Pengaturan berlaku selama halaman ini terbuka.");
  }

  if (settings.source === "demo") {
    if (simulationChanged) readings = demoHistory(settings);
    if (settings.scenario === "offline") {
      connection = "error";
      try {
        localStorage.setItem(offlineDemoKey, JSON.stringify(readings.at(-1)));
      } catch {
        // The last reading is also kept in memory for this session.
      }
    } else {
      if (simulationChanged || scenarioChanged) readings = mergeReadings(readings, [demoTick(settings, ++simulationCounter)]);
      connection = "ready";
    }
  } else {
    if (sourceChanged) {
      readings = [];
      connection = "loading";
    } else if (calibrationChanged) {
      readings = readings.map(row => ({...row, height: row.measured ?? Math.max(0, settings.sensorHeight - row.distance)}));
    }
    refresh();
  }
  historyPage = 1;
  render();
}

function exportHistory() {
  const hours = Number(get("history-period").value);
  const csv = ["timestamp_utc,ketinggian_cm,jarak_cm,status,alarm,sumber"];
  for (const row of recent(hours, Date.now()).reverse()) {
    csv.push([
      new Date(row.ts).toISOString(), row.height.toFixed(3), row.distance?.toFixed(3) ?? "",
      levels[waterLevel(row.height, settings)].label, row.alarm ?? "", settings.source === "demo" ? "simulasi" : "telemetri",
    ].join(","));
  }
  if (csv.length === 1) return;
  const url = URL.createObjectURL(new Blob([csv.join("\r\n") + "\r\n"], {type: "text/csv;charset=utf-8"}));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "floodora-" + hours + "jam.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify("CSV riwayat diunduh.");
}

mountIcons();
new ResizeObserver(() => drawHero(heroArt)).observe(heroArt);
document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  get("content").focus();
});
get("menu-toggle").addEventListener("click", () => menu(!get("sidebar").classList.contains("open")));
get("scrim").addEventListener("click", () => {
  menu(false);
  get("menu-toggle").focus();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && get("sidebar").classList.contains("open")) {
    menu(false);
    get("menu-toggle").focus();
  }
});
compact.addEventListener("change", () => menu(false));
get("source-mode").addEventListener("change", syncSourceFields);
form.addEventListener("submit", saveSettings);
get("history-period").addEventListener("change", () => { historyPage = 1; render(); });
get("history-prev").addEventListener("click", () => { historyPage -= 1; render(); });
get("history-next").addEventListener("click", () => { historyPage += 1; render(); });
get("export").addEventListener("click", exportHistory);
get("refresh").addEventListener("click", () => refresh(true));
for (const button of chartButtons) {
  button.addEventListener("click", () => {
    chartPeriod = Number(button.dataset.period);
    render();
  });
}
window.addEventListener("hashchange", route);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && settings.source === "live") refresh();
});

if (settings.source === "demo") {
  if (settings.scenario === "offline") connection = "error";
  else if (settings.scenario !== "safe") {
    readings = mergeReadings(readings, [demoTick(settings, simulationCounter)]);
  }
}
route();
mountSurvey(notify);
if (settings.source === "live") refresh();
setInterval(() => { if (!document.hidden) refresh(); }, pollInterval);
