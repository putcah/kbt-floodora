const endpoint = "/api/purchase-survey/manage";
const status = document.getElementById("manage-status");
const table = document.getElementById("manage-table");
const rows = document.getElementById("manage-rows");
const more = document.getElementById("manage-more");
const formatDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Makassar",
}).format;
let next = null;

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
    action.disabled = true;
    const excluded = !entry.excluded;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({id: entry.id, excluded}),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Response update failed");
      entry.excluded = excluded;
      syncState();
      setStatus(excluded ? "Jawaban dikeluarkan dari hitungan." : "Jawaban dipulihkan ke rekap.");
    } catch {
      setStatus("Status jawaban belum bisa diperbarui. Coba lagi.", true);
    } finally {
      action.disabled = false;
    }
  });

  syncState();
  return row;
}

async function loadResponses() {
  more.disabled = true;
  setStatus("Memuat jawaban…");
  try {
    const url = new URL(endpoint, location.origin);
    if (next !== null) url.searchParams.set("before", next);
    const response = await fetch(url, {cache: "no-store", signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error("Responses failed to load");
    const page = await response.json();
    rows.append(...page.rows.map(renderRow));
    next = page.next;
    table.hidden = !rows.childElementCount;
    more.hidden = next === null;
    more.textContent = "Muat jawaban lebih lama";
    setStatus(table.hidden ? "Belum ada jawaban masuk." : "");
  } catch {
    setStatus("Daftar jawaban belum bisa dimuat.", true);
    more.textContent = "Coba lagi";
    more.hidden = false;
  } finally {
    more.disabled = false;
  }
}

more.addEventListener("click", loadResponses);
loadResponses();
