(() => {
  "use strict";

  const QUICK_PROMPTS = {
    saham: [
      "Ringkas kondisi dan laporan terakhir emiten ini",
      "Apa katalis positif dan risiko utama 12 bulan ke depan?",
      "Evaluasi tren harga, valuasi, dan posisi dari 52W High/Low",
      "Bagaimana prospek perusahaan berdasarkan berita terkini?",
    ],
    kripto: [
      "Analisis posisi harga dari ATH, volume, dan kapitalisasi pasar",
      "Apa katalis dan risiko utama proyek kripto ini?",
      "Ringkas sentimen berita terbaru untuk aset ini",
    ],
    forex: [
      "Jelaskan tren saat ini dan faktor makro penggerak pasangan ini",
      "Apa risiko utama volatilitas dalam jangka pendek?",
    ],
    komoditas: [
      "Apa faktor suplai, permintaan, dan katalis berita terkini?",
      "Evaluasi rentang harga dan risiko koreksi komoditas ini",
    ],
  };

  let mountEl = null;
  let currentAsset = null;
  let sourceBarEl = null;
  let chipsEl = null;
  let msgListEl = null;
  let inputEl = null;
  let busy = false;

  function workerBase() {
    return window.SWTerminal?.WORKER_BASE || "https://finplus-proxy.satrianarendrawijaya63.workers.dev";
  }

  function storageKey(symbol) {
    return `sw_ai_chat_${symbol}`;
  }

  function loadHistory(symbol) {
    try {
      const raw = localStorage.getItem(storageKey(symbol));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveHistory(symbol, list) {
    try {
      localStorage.setItem(storageKey(symbol), JSON.stringify(list.slice(-10)));
    } catch {
      // Abaikan bila ruang penyimpanan penuh
    }
  }

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  // Parser teks sederhana yang aman dari XSS (hanya membuat elemen teks & <strong>)
  function appendRichText(container, text) {
    const lines = String(text || "").split("\n");
    lines.forEach((line, idx) => {
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      parts.forEach((part) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          container.append(el("strong", "", part.slice(2, -2)));
        } else {
          container.append(document.createTextNode(part));
        }
      });
      if (idx < lines.length - 1) container.append(document.createElement("br"));
    });
  }

  function renderMessages() {
    while (msgListEl.firstChild) msgListEl.removeChild(msgListEl.firstChild);
    const sym = currentAsset?.symbol || "MARKET";
    const history = loadHistory(sym);

    if (!history.length) {
      const intro = el("div", "sw-msg sw-msg-assistant");
      appendRichText(
        intro,
        `Siap menganalisis **${sym}**. Ajukan pertanyaan atau pilih tombol cepat di atas. Data harga, fundamental, grafik, dan berita diambil otomatis sebelum dijawab.`
      );
      msgListEl.append(intro);
      return;
    }

    history.forEach((m) => {
      const bubble = el("div", `sw-msg ${m.role === "user" ? "sw-msg-user" : "sw-msg-assistant"}`);
      appendRichText(bubble, m.text);
      msgListEl.append(bubble);
    });
    msgListEl.scrollTop = msgListEl.scrollHeight;
  }

  function renderChips() {
    while (chipsEl.firstChild) chipsEl.removeChild(chipsEl.firstChild);
    const prompts = QUICK_PROMPTS[currentAsset?.assetClass] || QUICK_PROMPTS.saham;
    prompts.forEach((qText) => {
      const btn = el("button", "sw-chip", qText.length > 34 ? `${qText.slice(0, 32)}...` : qText);
      btn.title = qText;
      btn.type = "button";
      btn.onclick = () => sendQuestion(qText);
      chipsEl.append(btn);
    });
  }

  async function gatherMultiSourceContext(asset) {
    const snap = window.SWTerminal?.getSnapshot?.() || {};
    const base = workerBase();
    const sym = asset.symbol;

    const tasks = [];
    // Jika snapshot terminal belum berisi fundamental/berita atau aset berbeda, tarik ulang secara paralel
    const needQuote = !snap.quote || snap.asset?.symbol !== sym;
    const needFund = !snap.fundamentals || snap.asset?.symbol !== sym;
    const needNews = !snap.news?.length || snap.asset?.symbol !== sym;

    tasks.push(
      needQuote && asset.assetClass !== "kripto"
        ? fetch(`${base}/quotes?symbols=${encodeURIComponent(sym)}`).then((r) => r.json())
        : Promise.resolve(snap.quote ? { data: [snap.quote] } : null)
    );

    tasks.push(
      needFund
        ? asset.assetClass === "kripto" && asset.cryptoId
          ? fetch(`${base}/crypto/detail?id=${encodeURIComponent(asset.cryptoId)}`).then((r) => r.json())
          : fetch(`${base}/fundamentals?symbol=${encodeURIComponent(sym)}`).then((r) => r.json())
        : Promise.resolve(snap.fundamentals)
    );

    tasks.push(
      needNews
        ? fetch(`${base}/news?symbol=${encodeURIComponent(sym)}`).then((r) => r.json())
        : Promise.resolve({ data: snap.news })
    );

    const [qRes, fRes, nRes] = await Promise.allSettled(tasks);
    const quote = qRes.status === "fulfilled" ? qRes.value?.data?.[0] || null : null;
    const fundamentals = fRes.status === "fulfilled" ? fRes.value || null : null;
    const newsRaw = nRes.status === "fulfilled" ? nRes.value?.data || [] : [];

    const labels = [];
    if (quote) labels.push("Harga ✓");
    if (fundamentals?.sources?.length) labels.push(...fundamentals.sources.map((s) => `${s} ✓`));
    else if (fundamentals?.source === "coingecko-detail") labels.push("CoinGecko ✓");
    if (newsRaw.length) labels.push(`Berita ${newsRaw.length} ✓`);

    sourceBarEl.textContent = labels.length ? `Sumber aktif: ${labels.join(" · ")}` : "Sumber: terbatas (mode cepat)";

    return {
      quote,
      chartSummary: snap.asset?.symbol === sym ? snap.chartSummary : null,
      fundamentals: fundamentals
        ? {
            sources: fundamentals.sources || [fundamentals.source || "unknown"],
            marketStats: fundamentals.marketStats || null,
            profile: fundamentals.profile || fundamentals.data || null,
            ratios: fundamentals.ratios || null,
            secFinancials: fundamentals.secFinancials || null,
            incomeQuarterly: fundamentals.incomeQuarterly || null,
          }
        : null,
      recentNews: newsRaw.slice(0, 6).map((n) => ({ title: n.title, source: n.source, date: n.pubDate })),
    };
  }

  async function sendQuestion(questionText) {
    const q = String(questionText || "").trim();
    if (!q || busy || !currentAsset) return;
    busy = true;
    inputEl.value = "";

    const sym = currentAsset.symbol;
    const history = loadHistory(sym);
    history.push({ role: "user", text: q });
    saveHistory(sym, history);
    renderMessages();

    const loadingBubble = el("div", "sw-msg sw-msg-assistant", "Mengumpulkan data multi-sumber & menganalisis...");
    msgListEl.append(loadingBubble);
    msgListEl.scrollTop = msgListEl.scrollHeight;

    try {
      const context = await gatherMultiSourceContext(currentAsset);
      const res = await fetch(`${workerBase()}/ai-analyst`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: sym,
          assetClass: currentAsset.assetClass,
          question: q,
          history: history.slice(-6, -1),
          context,
        }),
      });
      const json = await res.json();
      const replyText =
        res.ok && json.status === "ok"
          ? json.answer
          : `Gagal menghubungi AI Analyst: ${json.message || `HTTP ${res.status}`}`;

      history.push({ role: "assistant", text: replyText });
      saveHistory(sym, history);
    } catch (err) {
      history.push({ role: "assistant", text: `Kesalahan jaringan ke Worker: ${err.message}` });
      saveHistory(sym, history);
    } finally {
      busy = false;
      renderMessages();
    }
  }

  function exportMarkdown() {
    const sym = currentAsset?.symbol || "MARKET";
    const history = loadHistory(sym);
    if (!history.length) return;
    const md = history
      .map((m) => `### ${m.role === "user" ? "Pertanyaan" : "SW AI Analyst"}\n\n${m.text}\n`)
      .join("\n---\n\n");
    const blob = new Blob([`# Analisis ${sym} — SW Terminal\n\n${md}`], { type: "text/markdown;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `sw-analysis-${sym.replace(/[^a-zA-Z0-9_-]/g, "")}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  }

  function buildUI() {
    mountEl = document.getElementById("sw-ai-mount");
    if (!mountEl) return;
    while (mountEl.firstChild) mountEl.removeChild(mountEl.firstChild);

    const wrap = el("div", "sw-ai-wrap");
    const head = el("div", "sw-panel-head");
    head.append(el("span", "sw-panel-title", "AI ANALYST · MULTI-SUMBER"));

    const actions = el("div");
    const expBtn = el("button", "sw-fn-mini", "MD");
    expBtn.title = "Ekspor percakapan ke Markdown";
    expBtn.onclick = exportMarkdown;
    const clrBtn = el("button", "sw-fn-mini", "CLR");
    clrBtn.title = "Bersihkan riwayat aset ini";
    clrBtn.onclick = () => {
      if (!currentAsset) return;
      localStorage.removeItem(storageKey(currentAsset.symbol));
      renderMessages();
    };
    actions.append(expBtn, document.createTextNode(" "), clrBtn);
    head.append(actions);

    sourceBarEl = el("div", "sw-ai-sources", "Menunggu aset aktif...");
    chipsEl = el("div", "sw-ai-chips");
    msgListEl = el("div", "sw-ai-messages");

    const form = el("form", "sw-ai-form");
    inputEl = el("input");
    inputEl.type = "text";
    inputEl.placeholder = "Tanya prospek, laporan, katalis, atau risiko...";
    const sendBtn = el("button", "", "KIRIM");
    sendBtn.type = "submit";
    form.append(inputEl, sendBtn);
    form.onsubmit = (e) => {
      e.preventDefault();
      sendQuestion(inputEl.value);
    };

    wrap.append(head, sourceBarEl, chipsEl, msgListEl, form);
    mountEl.append(wrap);
  }

  function setAsset(asset) {
    currentAsset = asset;
    if (!mountEl) return;
    sourceBarEl.textContent = `Aktif: ${asset.symbol} · siap menarik data multi-sumber saat bertanya`;
    renderChips();
    renderMessages();
  }

  function init() {
    buildUI();
    window.addEventListener("sw:asset-selected", (e) => {
      if (e.detail?.asset) setAsset(e.detail.asset);
    });
    if (window.SWTerminal?.state?.activeAsset) {
      setAsset(window.SWTerminal.state.activeAsset);
    }
  }

  window.SWAiAnalyst = { setAsset, sendQuestion };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
