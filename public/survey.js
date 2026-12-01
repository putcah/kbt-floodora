const get = id => document.getElementById(id);
const surveyApi = new URL("/api/purchase-survey", document.documentElement.dataset.surveyOrigin || location.origin);
const storageKey = "floodora-purchase-survey-v1";
const formatCount = new Intl.NumberFormat("id-ID").format;
const formatPercent = new Intl.NumberFormat("id-ID", {style: "percent", maximumFractionDigits: 1}).format;

function loadVote() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (typeof saved?.id === "string") return saved;
  } catch {
    // The survey remains available when local storage is disabled.
  }
  return null;
}

function saveVote(vote) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(vote));
  } catch {
    // The server still deduplicates retries with this page's identifier.
  }
}

export function mountSurvey(notify) {
  const dialog = get("purchase-survey");
  const status = get("survey-submit-status");
  const nickname = get("survey-nickname");
  const skip = get("survey-skip");
  const choices = [...dialog.querySelectorAll("[data-survey-answer]")];
  let vote = loadVote();
  let submitting = false;

  function setSubmitting(busy) {
    submitting = busy;
    for (const control of [...choices, skip, nickname]) control.disabled = busy;
  }

  async function submit(event) {
    if (submitting) return;
    const button = event.currentTarget;
    const answer = button.dataset.surveyAnswer;
    if (!vote) {
      vote = {id: crypto.randomUUID()};
      saveVote(vote);
    }
    setSubmitting(true);
    status.hidden = false;
    status.removeAttribute("data-error");
    status.textContent = "Menyimpan jawaban…";

    try {
      const response = await fetch(surveyApi, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({id: vote.id, answer, nickname: nickname.value.trim() || null}),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Survey submission failed");
      saveVote({...vote, answered: true});
      dialog.close();
      notify("Terima kasih. Jawaban Anda sudah tersimpan.");
    } catch {
      status.dataset.error = "";
      status.textContent = "Jawaban belum bisa dikonfirmasi. Coba lagi.";
    } finally {
      setSubmitting(false);
      if (dialog.open) button.focus();
    }
  }

  for (const button of choices) button.addEventListener("click", submit);
  skip.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => {
    if (submitting) event.preventDefault();
  });
  dialog.addEventListener("close", () => get("content").focus({preventScroll: true}));
  get("survey-refresh").addEventListener("click", refreshSurveyResults);
  if (!vote?.answered && location.hash !== "#rekap-survei") dialog.showModal();
}

export async function refreshSurveyResults() {
  const status = get("survey-results-status");
  const summary = get("survey-results-summary");
  const refresh = get("survey-refresh");
  if (refresh.disabled) return;
  refresh.disabled = true;
  status.removeAttribute("data-error");
  status.textContent = "Memuat rekap survei…";

  try {
    const response = await fetch(surveyApi, {cache: "no-store", signal: AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error("Survey results failed");
    const {iya, tidak} = await response.json();
    if (![iya, tidak].every(value => Number.isSafeInteger(value) && value >= 0)) {
      throw new Error("Invalid survey totals");
    }

    const total = iya + tidak;
    get("survey-total").textContent = formatCount(total);
    for (const [key, count] of [["yes", iya], ["no", tidak]]) {
      const share = total ? count / total : 0;
      get(`survey-${key}`).textContent = formatCount(count);
      get(`survey-${key}-share`).textContent = formatPercent(share);
      get(`survey-${key}-bar`).value = share * 100;
    }
    status.textContent = total ? "" : "Belum ada jawaban masuk.";
    summary.hidden = false;
  } catch {
    status.dataset.error = "";
    status.textContent = summary.hidden
      ? "Rekap belum bisa dimuat. Pilih Perbarui rekap untuk mencoba lagi."
      : "Rekap belum bisa diperbarui. Angka di bawah berasal dari pemuatan terakhir.";
  } finally {
    refresh.disabled = false;
  }
}
