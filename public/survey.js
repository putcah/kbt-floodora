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
  const openButton = get("survey-open");
  const skip = get("survey-skip");
  const choicesGroup = get("survey-choices");
  const choices = [...dialog.querySelectorAll("[data-survey-answer]")];
  let vote = loadVote();
  let submitting = false;
  let openedByButton = false;

  function openSurvey(manual) {
    if (!vote?.answered) vote = loadVote() ?? vote;
    const answered = vote?.answered === true;
    get("survey-nickname-field").hidden = answered;
    choicesGroup.hidden = answered;
    status.removeAttribute("data-error");
    status.hidden = !answered;
    status.textContent = answered ? "Jawaban dari browser ini sudah tersimpan." : "";
    skip.textContent = answered ? "Tutup" : "Lewati survei";
    if (!dialog.open) {
      openedByButton = manual;
      dialog.showModal();
    }
  }

  function setSubmitting(busy) {
    submitting = busy;
    for (const control of [...choices, skip, nickname]) control.disabled = busy;
  }

  async function submit(event) {
    if (submitting) return;
    if (!vote?.answered) vote = loadVote() ?? vote;
    if (vote?.answered) {
      openSurvey(openedByButton);
      skip.focus();
      return;
    }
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
      vote = {...vote, answered: true};
      saveVote(vote);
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

  openButton.addEventListener("click", () => openSurvey(true));
  for (const button of choices) button.addEventListener("click", submit);
  skip.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => {
    if (submitting) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    (openedByButton ? openButton : get("content")).focus({preventScroll: true});
  });
  get("survey-refresh").addEventListener("click", refreshSurveyResults);
  if (!vote?.answered && location.hash !== "#rekap-survei") openSurvey(false);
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
