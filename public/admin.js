const backend = document.documentElement.dataset.surveyOrigin || location.origin;
const endpoint = new URL("/api/purchase-survey/manage", backend);
const sessionEndpoint = new URL(endpoint.pathname + "/session", backend);
const status = document.getElementById("manage-status");
const table = document.getElementById("manage-table");
const rows = document.getElementById("manage-rows");
const more = document.getElementById("manage-more");
const login = document.getElementById("manage-login");
const codeInput = document.getElementById("manage-code");
const signIn = document.getElementById("manage-sign-in");
const loginStatus = document.getElementById("manage-login-status");
const logout = document.getElementById("manage-logout");
const data = document.getElementById("manage-data");
const caption = document.getElementById("manage-caption");
const formatDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Makassar",
}).format;
let next = null;
let sessionToken = null;

function request(url, options, token) {
  const headers = new Headers(options?.headers);
  if (token) headers.set("Authorization", "Bearer " + token);
  return fetch(url, {
    ...options,
    headers,
    cache: "no-store",
    credentials: "omit",
    signal: AbortSignal.timeout(10000),
  });
}

function showLogin(message = "", error = false) {
  sessionToken = null;
  next = null;
  rows.replaceChildren();
  table.hidden = true;
  more.hidden = true;
  data.hidden = true;
  logout.hidden = true;
  login.hidden = false;
  caption.textContent = "Masukkan kode akses pengelola Floodora.";
  loginStatus.textContent = message;
  loginStatus.toggleAttribute("data-error", error);
  codeInput.focus();
}

login.addEventListener("submit", async event => {
  event.preventDefault();
  if (signIn.disabled) return;
  signIn.disabled = true;
  loginStatus.removeAttribute("data-error");
  loginStatus.textContent = "Memeriksa kode akses…";
  const code = codeInput.value;
  codeInput.value = "";
  try {
    const response = await request(sessionEndpoint, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({code}),
    });
    if (response.status === 401) {
      showLogin("Kode akses tidak cocok. Coba lagi.", true);
      return;
    }
    if (!response.ok) throw new Error("Sign-in unavailable");
    const {token} = await response.json();
    if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Invalid session");
    sessionToken = token;
    login.hidden = true;
    data.hidden = false;
    logout.hidden = false;
    caption.textContent = "Rekap publik menghitung jawaban berstatus Aktif.";
    logout.focus();
    await loadResponses();
  } catch {
    showLogin("Halaman pengelola belum bisa dibuka. Coba lagi.", true);
  } finally {
    signIn.disabled = false;
  }
});

logout.addEventListener("click", async () => {
  const token = sessionToken;
  showLogin("Kamu sudah keluar.");
  try {
    await request(sessionEndpoint, {method: "DELETE"}, token);
  } catch {
    // The local session is cleared and the server token expires automatically.
  }
});

function setStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

function renderRow(entry) {
  const row = document.createElement("tr");
  const name = entry.nickname || "Anonim";
  row.insertCell().textContent = name;
  row.insertCell().textContent = entry.answer === "iya" ? "Iya" : "Tidak";
  row.insertCell().textContent = entry.submittedAt == null ? "—" : formatDate(entry.submittedAt) + " WITA";
  const entryStatus = row.insertCell();
  const action = document.createElement("button");
  action.className = "button";
  action.type = "button";
  row.insertCell().append(action);

  function syncState() {
    row.dataset.excluded = String(entry.excluded);
    entryStatus.textContent = entry.excluded ? "Dikeluarkan" : "Aktif";
    action.textContent = entry.excluded ? "Pulihkan" : "Keluarkan dari rekap";
    action.setAttribute("aria-label", action.textContent + " — " + name);
  }

  action.addEventListener("click", async () => {
    const token = sessionToken;
    action.disabled = true;
    const excluded = !entry.excluded;
    try {
      const response = await request(endpoint, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({id: entry.id, excluded}),
      }, token);
      if (sessionToken !== token) return;
      if (response.status === 401) {
        showLogin("Sesi berakhir. Masukkan kode akses untuk masuk lagi.", true);
        return;
      }
      if (!response.ok) throw new Error("Response update failed");
      entry.excluded = excluded;
      syncState();
      setStatus(excluded ? "Jawaban dikeluarkan dari hitungan." : "Jawaban dipulihkan ke rekap.");
    } catch {
      if (sessionToken === token) setStatus("Status jawaban belum bisa diperbarui. Coba lagi.", true);
    } finally {
      action.disabled = false;
    }
  });

  syncState();
  return row;
}

async function loadResponses() {
  const token = sessionToken;
  more.disabled = true;
  setStatus("Memuat jawaban…");
  try {
    const url = new URL(endpoint);
    if (next !== null) url.searchParams.set("before", next);
    const response = await request(url, {}, token);
    if (sessionToken !== token) return;
    if (response.status === 401) {
      showLogin("Sesi berakhir. Masukkan kode akses untuk masuk lagi.", true);
      return;
    }
    if (!response.ok) throw new Error("Responses failed to load");
    const page = await response.json();
    if (sessionToken !== token) return;
    rows.append(...page.rows.map(renderRow));
    next = page.next;
    table.hidden = !rows.childElementCount;
    more.hidden = next === null;
    more.textContent = "Muat jawaban lebih lama";
    setStatus(table.hidden ? "Belum ada jawaban masuk." : "");
  } catch {
    if (sessionToken !== token) return;
    setStatus("Daftar jawaban belum bisa dimuat.", true);
    more.textContent = "Coba lagi";
    more.hidden = false;
  } finally {
    if (sessionToken === token) more.disabled = false;
  }
}

more.addEventListener("click", loadResponses);
