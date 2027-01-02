(() => {
  "use strict";

  const WORKER_BASE = "https://finplus-proxy.satrianarendrawijaya63.workers.dev";
  const PAGE_SIZE = 30;

  // Daftar inti cadangan agar Equities langsung jalan sebelum data/idx.json & data/sp500.json diunggah
  const FALLBACK_IDX = [
    ["BBCA.JK", "Bank Central Asia", "Keuangan"],
    ["BMRI.JK", "Bank Mandiri", "Keuangan"],
    ["BBRI.JK", "Bank Rakyat Indonesia", "Keuangan"],
    ["BBNI.JK", "Bank Negara Indonesia", "Keuangan"],
    ["TLKM.JK", "Telkom Indonesia", "Infrastruktur"],
    ["ASII.JK", "Astra International", "Industri"],
    ["BREN.JK", "Barito Renewables Energy", "Energi"],
    ["TPIA.JK", "Chandra Asri Pacific", "Barang Baku"],
    ["BRPT.JK", "Barito Pacific", "Barang Baku"],
    ["CUAN.JK", "Petrindo Jaya Kreasi", "Energi"],
    ["PTRO.JK", "Petrosea", "Energi"],
    ["ADRO.JK", "Alamtri Resources Indonesia", "Energi"],
    ["AADI.JK", "Adaro Andalan Indonesia", "Energi"],
    ["ADMR.JK", "Adaro Minerals Indonesia", "Energi"],
    ["AMMN.JK", "Amman Mineral Internasional", "Barang Baku"],
    ["MDKA.JK", "Merdeka Copper Gold", "Barang Baku"],
    ["MBMA.JK", "Merdeka Battery Materials", "Barang Baku"],
    ["ANTM.JK", "Aneka Tambang", "Barang Baku"],
    ["INCO.JK", "Vale Indonesia", "Barang Baku"],
    ["TINS.JK", "Timah", "Barang Baku"],
    ["PTBA.JK", "Bukit Asam", "Energi"],
    ["ITMG.JK", "Indo Tambangraya Megah", "Energi"],
    ["MEDC.JK", "Medco Energi Internasional", "Energi"],
    ["PGAS.JK", "Perusahaan Gas Negara", "Energi"],
    ["PANI.JK", "Pantai Indah Kapuk Dua", "Properti"],
    ["ICBP.JK", "Indofood CBP Sukses Makmur", "Konsumer Primer"],
    ["INDF.JK", "Indofood Sukses Makmur", "Konsumer Primer"],
    ["AMRT.JK", "Sumber Alfaria Trijaya", "Konsumer Primer"],
    ["UNVR.JK", "Unilever Indonesia", "Konsumer Primer"],
    ["KLBF.JK", "Kalbe Farma", "Kesehatan"],
    ["GOTO.JK", "GoTo Gojek Tokopedia", "Teknologi"],
    ["ISAT.JK", "Indosat Ooredoo Hutchison", "Infrastruktur"],
    ["EXCL.JK", "XL Axiata", "Infrastruktur"],
    ["SMGR.JK", "Semen Indonesia", "Barang Baku"],
    ["JSMR.JK", "Jasa Marga", "Infrastruktur"],
    ["UNTR.JK", "United Tractors", "Industri"],
  ].map(([symbol, name, sector]) => ({ symbol, code: symbol.replace(".JK", ""), name, sector }));

  const FALLBACK_SP500 = [
    ["AAPL", "Apple Inc.", "Information Technology"],
    ["MSFT", "Microsoft Corp.", "Information Technology"],
    ["NVDA", "NVIDIA Corp.", "Information Technology"],
    ["AMZN", "Amazon.com Inc.", "Consumer Discretionary"],
    ["GOOGL", "Alphabet Inc. Class A", "Communication Services"],
    ["META", "Meta Platforms Inc.", "Communication Services"],
    ["BRK-B", "Berkshire Hathaway Inc.", "Financials"],
    ["AVGO", "Broadcom Inc.", "Information Technology"],
    ["TSLA", "Tesla Inc.", "Consumer Discretionary"],
    ["JPM", "JPMorgan Chase & Co.", "Financials"],
    ["LLY", "Eli Lilly and Company", "Health Care"],
    ["V", "Visa Inc.", "Financials"],
    ["UNH", "UnitedHealth Group", "Health Care"],
    ["XOM", "Exxon Mobil Corp.", "Energy"],
    ["MA", "Mastercard Inc.", "Financials"],
    ["COST", "Costco Wholesale", "Consumer Staples"],
    ["JNJ", "Johnson & Johnson", "Health Care"],
    ["WMT", "Walmart Inc.", "Consumer Staples"],
    ["HD", "Home Depot Inc.", "Consumer Discretionary"],
    ["PG", "Procter & Gamble", "Consumer Staples"],
    ["NFLX", "Netflix Inc.", "Communication Services"],
    ["BAC", "Bank of America", "Financials"],
    ["AMD", "Advanced Micro Devices", "Information Technology"],
    ["CVX", "Chevron Corp.", "Energy"],
    ["KO", "Coca-Cola Company", "Consumer Staples"],
  ].map(([symbol, name, sector]) => ({ symbol, code: symbol, name, sector }));

  const state = {
    tab: "equities", // equities | crypto | forex | commodities
    eqMarket: "IDX", // IDX | SP500
    cryptoPage: 1,
    cryptoBucket: "1-100",
    fxGroup: "majors",
    cmdGroup: "all",
    search: "",
    page: 1,
    detailTab: "des", // des | fa | ob
    chartRange: "6mo",
    idxList: [],
    sp500List: [],
    cryptoTop500: [],
    fxCatalog: [],
    cmdCatalog: [],
    quotesMap: new Map(),
    activeAsset: { symbol: "BBCA.JK", code: "BBCA", name: "Bank Central Asia", assetClass: "saham", market: "IDX" },
    activeFundamentals: null,
    activeNews: [],
    activeChartSummary: null,
    obWs: null,
    chartApi: null,
    candleSeries: null,
  };

  /* ---------------- Utilitas Format & DOM Aman ---------------- */
  const $ = (id) => document.getElementById(id);

  function fmtNum(v, dec = 2) {
    if (v == null || !Number.isFinite(Number(v))) return "-";
    return Number(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function fmtPrice(v, sym = "", currency = "") {
    if (v == null || !Number.isFinite(Number(v))) return "-";
    const n = Number(v);
    if (sym.endsWith(".JK") || sym === "IDR=X" || sym.endsWith("IDR=X") || currency === "IDR") {
      return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
    }
    if (sym === "^JKSE") return n.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (sym.endsWith("=X")) return n.toFixed(n < 20 ? 4 : 2);
    if (n < 1) return `$${n.toFixed(5)}`;
    return `$${fmtNum(n, 2)}`;
  }

  function fmtCompact(v) {
    if (v == null || !Number.isFinite(Number(v))) return "-";
    const n = Math.abs(Number(v));
    const sign = Number(v) < 0 ? "-" : "";
    if (n >= 1e12) return `${sign}${(n / 1e12).toFixed(2)}T`;
    if (n >= 1e9) return `${sign}${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${sign}${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `${sign}${(n / 1e3).toFixed(1)}K`;
    return `${sign}${n.toFixed(2)}`;
  }

  function fmtPct(v) {
    if (v == null || !Number.isFinite(Number(v))) return "-";
    const n = Number(v);
    return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
  }

  function setStatus(msg, type = "") {
    const el = $("sw-cmd-status");
    if (!el) return;
    el.textContent = msg;
    el.className = `sw-cmd-status${type === "err" ? " is-err" : type === "ok" ? " is-ok" : ""}`;
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function makeEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ---------------- Pemuatan Data Worker & Indeks Statis ---------------- */
  async function loadEquityUniverses() {
    const loadOptional = async (path, fallback) => {
      try {
        const res = await fetch(path);
        if (!res.ok) return fallback;
        const arr = await res.json();
        return Array.isArray(arr) && arr.length ? arr : fallback;
      } catch {
        return fallback;
      }
    };
    state.idxList = await loadOptional("./data/idx.json", FALLBACK_IDX);
    state.sp500List = await loadOptional("./data/sp500.json", FALLBACK_SP500);
  }

  async function fetchQuotesBatch(symbols) {
    const clean = symbols.filter(Boolean).slice(0, 35);
    if (!clean.length) return;
    try {
      const res = await fetch(`${WORKER_BASE}/quotes?symbols=${encodeURIComponent(clean.join(","))}`);
      const json = await res.json();
      if (json.status === "ok" && Array.isArray(json.data)) {
        json.data.forEach((q) => state.quotesMap.set(q.symbol, q));
      }
    } catch (err) {
      setStatus(`Gagal menarik batch harga: ${err.message}`, "err");
    }
  }

  async function ensureCryptoTop500() {
    if (state.cryptoTop500.length >= 250) return;
    setStatus("Memuat Top 500 Crypto dari CoinGecko...");
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${WORKER_BASE}/crypto?page=1&per_page=250`),
        fetch(`${WORKER_BASE}/crypto?page=2&per_page=250`),
      ]);
      const j1 = r1.ok ? await r1.json() : { data: [] };
      const j2 = r2.ok ? await r2.json() : { data: [] };
      state.cryptoTop500 = [...(j1.data || []), ...(j2.data || [])];
      setStatus(`Crypto dimuat: ${state.cryptoTop500.length} aset.`, "ok");
    } catch (err) {
      setStatus(`Gagal memuat Top 500 Crypto: ${err.message}`, "err");
    }
  }

  async function ensureCatalog(type) {
    const targetKey = type === "commodities" ? "cmdCatalog" : "fxCatalog";
    if (state[targetKey].length) return;
    try {
      const res = await fetch(`${WORKER_BASE}/catalog?type=${type}`);
      const json = await res.json();
      if (json.status === "ok") state[targetKey] = json.data || [];
    } catch (err) {
      setStatus(`Gagal memuat katalog ${type}: ${err.message}`, "err");
    }
  }

  async function loadTickerStrip() {
    const stripSyms = ["^JKSE", "BBCA.JK", "BMRI.JK", "IDR=X", "GC=F", "SI=F", "CL=F", "BZ=F"];
    await fetchQuotesBatch(stripSyms);
    const bar = $("sw-ticker-strip");
    clearEl(bar);
    stripSyms.forEach((sym) => {
      const q = state.quotesMap.get(sym);
      const wrap = makeEl("span", "sw-tick");
      const label = sym === "^JKSE" ? "IHSG" : sym === "IDR=X" ? "USD/IDR" : sym;
      wrap.append(makeEl("b", "", label));
      if (q) {
        wrap.append(makeEl("span", "", `${fmtPrice(q.price, sym, q.currency)} `));
        wrap.append(makeEl("span", q.changePercent >= 0 ? "up" : "dn", fmtPct(q.changePercent)));
      } else {
        wrap.append(makeEl("span", "", "-"));
      }
      wrap.addEventListener("click", () => selectAsset({ symbol: sym, code: label, name: label, assetClass: sym.endsWith("=F") ? "komoditas" : sym.endsWith("=X") ? "forex" : "saham" }));
      bar.append(wrap);
    });
  }

  /* ---------------- Render Kontrol & Tabel Kiri ---------------- */
  function renderControls() {
    const box = $("sw-left-controls");
    clearEl(box);

    if (state.tab === "equities") {
      $("sw-left-title").textContent = "EQT · IDX & S&P 500";
      ["IDX", "SP500"].forEach((m) => {
        const b = makeEl("button", `sw-chip${state.eqMarket === m ? " is-active" : ""}`, m === "IDX" ? `IDX (${state.idxList.length})` : `S&P 500 (${state.sp500List.length})`);
        b.onclick = () => { state.eqMarket = m; state.page = 1; renderWorkspace(); };
        box.append(b);
      });
    } else if (state.tab === "crypto") {
      $("sw-left-title").textContent = "CRY · TOP 500";
      ["1-100", "101-250", "251-500"].forEach((bk) => {
        const b = makeEl("button", `sw-chip${state.cryptoBucket === bk ? " is-active" : ""}`, `Rank ${bk}`);
        b.onclick = () => { state.cryptoBucket = bk; state.page = 1; renderWorkspace(); };
        box.append(b);
      });
    } else if (state.tab === "forex") {
      $("sw-left-title").textContent = "FX · 48 PAIR";
      [
        ["majors", "Majors"],
        ["crosses", "Crosses"],
        ["asia_idr_em", "Asia/IDR & EM"],
      ].forEach(([key, label]) => {
        const b = makeEl("button", `sw-chip${state.fxGroup === key ? " is-active" : ""}`, label);
        b.onclick = () => { state.fxGroup = key; state.page = 1; renderWorkspace(); };
        box.append(b);
      });
    } else {
      $("sw-left-title").textContent = "CMD · 22 KONTRAK";
      [
        ["all", "Semua"],
        ["logam_mulia", "Logam Mulia"],
        ["energi", "Energi"],
        ["logam_industri", "Industri"],
        ["pertanian", "Pertanian"],
      ].forEach(([key, label]) => {
        const b = makeEl("button", `sw-chip${state.cmdGroup === key ? " is-active" : ""}`, label);
        b.onclick = () => { state.cmdGroup = key; state.page = 1; renderWorkspace(); };
        box.append(b);
      });
    }

    const input = makeEl("input");
    input.type = "search";
    input.placeholder = "Filter kode / nama / sektor...";
    input.value = state.search;
    input.addEventListener("input", () => {
      state.search = input.value;
      state.page = 1;
      renderTableOnly();
    });
    box.append(input);
  }

  function getFilteredRows() {
    const q = state.search.trim().toLowerCase();
    if (state.tab === "equities") {
      const base = state.eqMarket === "IDX" ? state.idxList : state.sp500List;
      return base.filter((r) => !q || `${r.symbol} ${r.name} ${r.sector || ""}`.toLowerCase().includes(q));
    }
    if (state.tab === "crypto") {
      const [lo, hi] = state.cryptoBucket.split("-").map(Number);
      return state.cryptoTop500.filter((c) => {
        const inBucket = q ? true : (c.rank >= lo && c.rank <= hi);
        const match = !q || `${c.symbol} ${c.name}`.toLowerCase().includes(q);
        return inBucket && match;
      });
    }
    if (state.tab === "forex") {
      return state.fxCatalog.filter((f) => f.group === state.fxGroup && (!q || `${f.code} ${f.name}`.toLowerCase().includes(q)));
    }
    return state.cmdCatalog.filter((c) => (state.cmdGroup === "all" || c.group === state.cmdGroup) && (!q || `${c.code} ${c.name} ${c.symbol}`.toLowerCase().includes(q)));
  }

  async function renderTableOnly() {
    const rows = getFilteredRows();
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    const slice = rows.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    $("sw-left-count").textContent = `${rows.length} aset`;

    const thead = $("sw-table-head");
    const tbody = $("sw-table-body");
    clearEl(thead);
    clearEl(tbody);

    const htr = makeEl("tr");
    const cols =
      state.tab === "crypto"
        ? [["#", ""], ["KOIN", ""], ["HARGA", "num"], ["1J%", "num"], ["24J%", "num"], ["7H%", "num"], ["MCAP", "num"]]
        : state.tab === "equities"
        ? [["KODE", ""], ["NAMA", ""], ["HARGA", "num"], ["CHG%", "num"], ["VOL", "num"]]
        : [["PAIR/KODE", ""], ["NAMA", ""], ["HARGA", "num"], ["CHG%", "num"], ["HIGH", "num"], ["LOW", "num"]];
    cols.forEach(([label, cls]) => htr.append(makeEl("th", cls, label)));
    thead.append(htr);

    // Fetch live quotes hanya untuk halaman yang sedang tampil (maks 30 simbol)
    if (state.tab !== "crypto") {
      await fetchQuotesBatch(slice.map((r) => r.symbol));
    }

    slice.forEach((item) => {
      const tr = makeEl("tr");
      const sym = state.tab === "crypto" ? item.pair : item.symbol;
      if (state.activeAsset.symbol === sym) tr.classList.add("is-selected");

      if (state.tab === "crypto") {
        tr.append(makeEl("td", "", String(item.rank ?? "-")));
        const tdSym = makeEl("td", "sym-link", `${item.symbol} `);
        tdSym.append(makeEl("span", "sw-panel-meta", item.name.slice(0, 14)));
        tr.append(tdSym);
        tr.append(makeEl("td", "num", fmtPrice(item.price, item.pair)));
        tr.append(makeEl("td", `num ${item.change1h >= 0 ? "up" : "dn"}`, fmtPct(item.change1h)));
        tr.append(makeEl("td", `num ${item.change24h >= 0 ? "up" : "dn"}`, fmtPct(item.change24h)));
        tr.append(makeEl("td", `num ${item.change7d >= 0 ? "up" : "dn"}`, fmtPct(item.change7d)));
        tr.append(makeEl("td", "num", `$${fmtCompact(item.marketCap)}`));
        tr.onclick = () => selectAsset({ symbol: item.pair, code: item.symbol, name: item.name, assetClass: "kripto", cryptoId: item.id, marketCap: item.marketCap, rank: item.rank });
      } else {
        const q = state.quotesMap.get(item.symbol);
        const codeText = state.tab === "equities" ? item.code || item.symbol.replace(".JK", "") : item.code;
        tr.append(makeEl("td", "sym-link", codeText));
        tr.append(makeEl("td", "", String(item.name || "").slice(0, 20)));
        tr.append(makeEl("td", "num", q ? fmtPrice(q.price, item.symbol, q.currency) : "-"));
        tr.append(makeEl("td", `num ${q && q.changePercent >= 0 ? "up" : "dn"}`, q ? fmtPct(q.changePercent) : "-"));
        if (state.tab === "equities") {
          tr.append(makeEl("td", "num", q ? fmtCompact(q.volume) : "-"));
        } else {
          tr.append(makeEl("td", "num", q ? fmtPrice(q.high, item.symbol, q.currency) : "-"));
          tr.append(makeEl("td", "num", q ? fmtPrice(q.low, item.symbol, q.currency) : "-"));
        }
        tr.onclick = () =>
          selectAsset({
            symbol: item.symbol,
            code: codeText,
            name: item.name,
            sector: item.sector || item.group,
            assetClass: state.tab === "forex" ? "forex" : state.tab === "commodities" ? "komoditas" : "saham",
            market: state.tab === "equities" ? state.eqMarket : state.tab.toUpperCase(),
          });
      }
      tbody.append(tr);
    });

    // Pagination
    const pager = $("sw-pager");
    clearEl(pager);
    const prev = makeEl("button", "sw-fn-mini", "◀ PREV");
    prev.disabled = state.page <= 1;
    prev.onclick = () => { state.page -= 1; renderTableOnly(); };
    const next = makeEl("button", "sw-fn-mini", "NEXT ▶");
    next.disabled = state.page >= totalPages;
    next.onclick = () => { state.page += 1; renderTableOnly(); };
    pager.append(prev, makeEl("span", "sw-panel-meta", `Hal ${state.page} / ${totalPages}`), next);
  }

  async function renderWorkspace() {
    document.querySelectorAll(".sw-fn[data-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tab === state.tab);
    });
    if (state.tab === "crypto") await ensureCryptoTop500();
    if (state.tab === "forex") await ensureCatalog("fx");
    if (state.tab === "commodities") await ensureCatalog("commodities");
    renderControls();
    await renderTableOnly();
  }

  /* ---------------- Chart, Detail & News ---------------- */
  async function loadChart(asset) {
    const box = $("sw-chart-container");
    const yahooSym = asset.assetClass === "kripto" ? `${asset.code}-USD` : asset.symbol;
    try {
      const res = await fetch(`${WORKER_BASE}/chart?symbol=${encodeURIComponent(yahooSym)}&range=${state.chartRange}`);
      const json = await res.json();
      const candles = json.candles || [];
      if (candles.length) {
        const first = candles[0].close;
        const last = candles[candles.length - 1].close;
        state.activeChartSummary = {
          range: state.chartRange,
          firstClose: first,
          lastClose: last,
          rangeReturnPct: first ? ((last - first) / first) * 100 : 0,
          rangeHigh: Math.max(...candles.map((c) => c.high)),
          rangeLow: Math.min(...candles.map((c) => c.low)),
          bars: candles.length,
        };
      } else {
        state.activeChartSummary = null;
      }

      if (window.LightweightCharts) {
        clearEl(box);
        state.chartApi = window.LightweightCharts.createChart(box, {
          layout: { background: { color: "#0b0f14" }, textColor: "#8b95a5" },
          grid: { vertLines: { color: "#151c26" }, horzLines: { color: "#151c26" } },
          rightPriceScale: { borderColor: "#1e2530" },
          timeScale: { borderColor: "#1e2530" },
          width: box.clientWidth,
          height: box.clientHeight || 250,
        });
        state.candleSeries = state.chartApi.addCandlestickSeries({
          upColor: "#00d26a",
          downColor: "#ff4b4b",
          borderVisible: false,
          wickUpColor: "#00d26a",
          wickDownColor: "#ff4b4b",
        });
        state.candleSeries.setData(candles);
        state.chartApi.timeScale().fitContent();
      } else {
        box.textContent = candles.length
          ? `Candles dimuat (${candles.length} bar), pustaka grafik eksternal tidak tersedia.`
          : "Data grafik tidak tersedia.";
      }
    } catch (err) {
      box.textContent = `Gagal memuat grafik: ${err.message}`;
    }
  }

  function addKv(grid, k, v) {
    const card = makeEl("div", "sw-kv");
    card.append(makeEl("div", "sw-kv-k", k), makeEl("div", "sw-kv-v", v == null ? "-" : String(v)));
    grid.append(card);
  }

  async function loadDetail(asset) {
    const body = $("sw-detail-body");
    const srcEl = $("sw-detail-source");
    if (state.obWs) {
      state.obWs.close();
      state.obWs = null;
    }

    if (state.detailTab === "ob") {
      if (asset.assetClass !== "kripto") {
        srcEl.textContent = "Sumber: Binance WS";
        body.textContent = "Buku pesanan waktu nyata hanya tersedia untuk pasangan kripto (tab F2).";
        return;
      }
      srcEl.textContent = "Sumber: Binance WS @depth10";
      body.textContent = `Menghubungkan order book ${asset.symbol}...`;
      const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${asset.symbol.toLowerCase()}@depth10@1000ms`);
      state.obWs = ws;
      ws.onmessage = (evt) => {
        const msg = JSON.parse(evt.data);
        clearEl(body);
        const grid = makeEl("div", "sw-ob-grid");
        const bidCol = makeEl("div");
        bidCol.append(makeEl("div", "sw-panel-title", "BID (BELI)"));
        (msg.bids || []).forEach(([p, qty]) => {
          const row = makeEl("div", "sw-ob-row");
          row.append(makeEl("span", "up", fmtNum(p, p < 1 ? 5 : 2)), makeEl("span", "", Number(qty).toFixed(4)));
          bidCol.append(row);
        });
        const askCol = makeEl("div");
        askCol.append(makeEl("div", "sw-panel-title", "ASK (JUAL)"));
        (msg.asks || []).forEach(([p, qty]) => {
          const row = makeEl("div", "sw-ob-row");
          row.append(makeEl("span", "dn", fmtNum(p, p < 1 ? 5 : 2)), makeEl("span", "", Number(qty).toFixed(4)));
          askCol.append(row);
        });
        grid.append(bidCol, askCol);
        body.append(grid);
      };
      ws.onerror = () => {
        body.textContent = `Order book Binance tidak tersedia untuk pasangan ${asset.symbol}.`;
      };
      return;
    }

    body.textContent = "Memuat data fundamental...";
    try {
      if (asset.assetClass === "kripto" && asset.cryptoId) {
        const res = await fetch(`${WORKER_BASE}/crypto/detail?id=${encodeURIComponent(asset.cryptoId)}`);
        const json = await res.json();
        state.activeFundamentals = json;
        srcEl.textContent = "Sumber: CoinGecko";
        const d = json.data || {};
        clearEl(body);
        const grid = makeEl("div", "sw-kv-grid");
        addKv(grid, "Rank", `#${d.rank ?? "-"}`);
        addKv(grid, "Market Cap", `$${fmtCompact(d.marketCap)}`);
        addKv(grid, "FDV", `$${fmtCompact(d.fdv)}`);
        addKv(grid, "Vol 24J", `$${fmtCompact(d.volume24h)}`);
        addKv(grid, "ATH", `$${fmtNum(d.ath, d.ath < 1 ? 4 : 2)}`);
        addKv(grid, "Dari ATH", fmtPct(d.athChangePct));
        addKv(grid, "Suplai Beredar", fmtCompact(d.circulatingSupply));
        addKv(grid, "Return 30H", fmtPct(d.change30d));
        body.append(grid, makeEl("p", "", d.summary || "Ringkasan proyek belum tersedia."));
        return;
      }

      const res = await fetch(`${WORKER_BASE}/fundamentals?symbol=${encodeURIComponent(asset.symbol)}`);
      const json = await res.json();
      state.activeFundamentals = json;
      srcEl.textContent = `Sumber: ${(json.sources || []).join(" · ") || "-"}`;
      clearEl(body);

      if (state.detailTab === "des") {
        const ms = json.marketStats || {};
        const p = json.profile || {};
        const r = json.ratios || {};
        const grid = makeEl("div", "sw-kv-grid");
        addKv(grid, "Nama", p.name || asset.name);
        addKv(grid, "Sektor", p.sector || asset.sector || "-");
        addKv(grid, "Bursa", p.exchange || ms.exchange || "-");
        addKv(grid, "52W High", fmtPrice(ms.high52w, asset.symbol, ms.currency));
        addKv(grid, "52W Low", fmtPrice(ms.low52w, asset.symbol, ms.currency));
        addKv(grid, "Return 1B / 3B", `${fmtPct(ms.return1mPct)} / ${fmtPct(ms.return3mPct)}`);
        addKv(grid, "Return 1T", fmtPct(ms.return1yPct));
        addKv(grid, "Avg Volume", fmtCompact(ms.avgVolume1y));
        if (r.pe != null) addKv(grid, "PER (TTM)", fmtNum(r.pe, 2));
        if (r.pb != null) addKv(grid, "PBV (TTM)", fmtNum(r.pb, 2));
        if (r.roe != null) addKv(grid, "ROE", fmtPct(r.roe * 100));
        if (r.der != null) addKv(grid, "DER", fmtNum(r.der, 2));
        body.append(grid);
        if (p.description) body.append(makeEl("p", "", p.description));
        if (json.note) body.append(makeEl("div", "sw-panel-meta", json.note));
      } else {
        // Tab FA
        if (Array.isArray(json.incomeQuarterly) && json.incomeQuarterly.length) {
          const tbl = makeEl("table", "sw-table");
          const th = makeEl("tr");
          ["TANGGAL", "PENDAPATAN", "LABA BERSIH", "EPS"].forEach((c) => th.append(makeEl("th", c === "TANGGAL" ? "" : "num", c)));
          tbl.append(th);
          json.incomeQuarterly.forEach((row) => {
            const tr = makeEl("tr");
            tr.append(
              makeEl("td", "", row.date),
              makeEl("td", "num", fmtCompact(row.revenue)),
              makeEl("td", "num", fmtCompact(row.netIncome)),
              makeEl("td", "num", fmtNum(row.eps, 2))
            );
            tbl.append(tr);
          });
          body.append(tbl);
        } else if (json.secFinancials) {
          const grid = makeEl("div", "sw-kv-grid");
          Object.entries(json.secFinancials).forEach(([metric, obj]) => {
            const latest = obj?.items?.[0];
            addKv(grid, metric, latest ? `${fmtCompact(latest.val)} (${latest.end})` : "-");
          });
          body.append(makeEl("div", "sw-panel-meta", "Data SEC EDGAR XBRL terbaru:"), grid);
        } else {
          body.textContent =
            "Laporan keuangan terstruktur untuk emiten ini memerlukan FMP_API_KEY di Cloudflare Worker Secret. Statistik harga 1 tahun tetap aktif di tab DES dan dikirim ke AI Analyst.";
        }
      }
    } catch (err) {
      body.textContent = `Gagal memuat detail: ${err.message}`;
    }
  }

  async function loadNews(asset) {
    const body = $("sw-news-body");
    $("sw-news-title").textContent = `NEWS · ${asset.code}`;
    body.textContent = "Memuat berita...";
    try {
      const res = await fetch(`${WORKER_BASE}/news?symbol=${encodeURIComponent(asset.symbol)}`);
      const json = await res.json();
      state.activeNews = json.data || [];
      clearEl(body);
      if (!state.activeNews.length) {
        body.textContent = json.message || "Belum ada berita terbaru untuk aset ini.";
        return;
      }
      state.activeNews.forEach((item) => {
        const a = makeEl("a", "sw-news-item");
        a.href = item.link;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.append(
          makeEl("div", "sw-news-title", item.title),
          makeEl("div", "sw-news-meta", `${item.source || "RSS"} · ${item.pubDate || ""}`)
        );
        body.append(a);
      });
    } catch (err) {
      body.textContent = `Berita gagal dimuat (${err.message}).`;
    }
  }

  async function selectAsset(asset) {
    state.activeAsset = asset;
    $("sw-active-sym").textContent = asset.symbol;
    $("sw-active-name").textContent = asset.name || "";
    const q = state.quotesMap.get(asset.symbol);
    if (q) {
      $("sw-active-price").textContent = fmtPrice(q.price, asset.symbol, q.currency);
      const chgEl = $("sw-active-chg");
      chgEl.textContent = fmtPct(q.changePercent);
      chgEl.className = `sw-active-chg ${q.changePercent >= 0 ? "up" : "dn"}`;
      $("sw-active-range").textContent = `R: ${fmtPrice(q.low, asset.symbol, q.currency)} · T: ${fmtPrice(q.high, asset.symbol, q.currency)}`;
    } else {
      $("sw-active-price").textContent = "-";
      $("sw-active-chg").textContent = "-";
      $("sw-active-range").textContent = "R: - · T: -";
    }

    document.querySelectorAll("#sw-table-body tr").forEach((tr) => {
      const code = tr.firstChild?.textContent?.trim();
      tr.classList.toggle("is-selected", code && code.startsWith(asset.code));
    });

    // Pancarkan sinyal untuk modul AI Analyst
    window.dispatchEvent(new CustomEvent("sw:asset-selected", { detail: { asset } }));
    await Promise.allSettled([loadChart(asset), loadDetail(asset), loadNews(asset)]);
  }

  /* ---------------- Command Bar & Keyboard Shortcuts ---------------- */
  function runCommand(raw) {
    const cmd = raw.trim().toUpperCase();
    if (!cmd) return;
    if (["EQT", "IDX", "SP500"].includes(cmd)) {
      state.tab = "equities";
      if (cmd === "IDX" || cmd === "SP500") state.eqMarket = cmd;
      renderWorkspace();
      setStatus(`Membuka ${cmd}`, "ok");
      return;
    }
    if (cmd === "CRY" || cmd === "CRYPTO") { state.tab = "crypto"; renderWorkspace(); return; }
    if (cmd === "FX" || cmd === "FOREX") { state.tab = "forex"; renderWorkspace(); return; }
    if (cmd === "CMD" || cmd === "COMMODITIES") { state.tab = "commodities"; renderWorkspace(); return; }
    if (cmd === "DENSE") { document.body.classList.toggle("is-dense"); return; }

    // Coba cocokkan ticker di IDX, S&P 500, Crypto, FX, atau Komoditas
    const tokens = cmd.split(/\s+/);
    const t = tokens[0];
    if (tokens[1] === "DES" || tokens[1] === "FA" || tokens[1] === "OB") {
      state.detailTab = tokens[1].toLowerCase();
      document.querySelectorAll("#sw-detail-tabs button").forEach((b) => b.classList.toggle("is-active", b.dataset.detail === state.detailTab));
    }

    const hitIdx = state.idxList.find((x) => x.code === t || x.symbol === t);
    const hitSp = state.sp500List.find((x) => x.symbol === t);
    const hitCry = state.cryptoTop500.find((x) => x.symbol === t || x.pair === t);
    const hitFx = state.fxCatalog.find((x) => x.code.replace("/", "") === t.replace("/", "") || x.symbol === t);
    const hitCmd = state.cmdCatalog.find((x) => x.code === t || x.symbol === t);

    if (hitIdx) selectAsset({ ...hitIdx, assetClass: "saham", market: "IDX" });
    else if (hitSp) selectAsset({ ...hitSp, assetClass: "saham", market: "SP500" });
    else if (hitCry) selectAsset({ symbol: hitCry.pair, code: hitCry.symbol, name: hitCry.name, assetClass: "kripto", cryptoId: hitCry.id });
    else if (hitFx) selectAsset({ symbol: hitFx.symbol, code: hitFx.code, name: hitFx.name, assetClass: "forex" });
    else if (hitCmd) selectAsset({ symbol: hitCmd.symbol, code: hitCmd.code, name: hitCmd.name, assetClass: "komoditas" });
    else {
      // Coba simbol Yahoo langsung (misalnya NVDA atau UNTR.JK)
      const guessed = t.length === 4 && !t.includes(".") && !t.includes("=") ? `${t}.JK` : t;
      selectAsset({ symbol: guessed, code: t, name: guessed, assetClass: guessed.endsWith("=F") ? "komoditas" : guessed.endsWith("=X") ? "forex" : "saham" });
    }
    setStatus(`Menjalankan: ${cmd}`, "ok");
  }

  function bindEvents() {
    document.querySelectorAll(".sw-fn[data-tab]").forEach((btn) => {
      btn.onclick = () => { state.tab = btn.dataset.tab; state.page = 1; renderWorkspace(); };
    });

    document.querySelectorAll("#sw-tf-group button").forEach((btn) => {
      btn.onclick = () => {
        state.chartRange = btn.dataset.range;
        document.querySelectorAll("#sw-tf-group button").forEach((b) => b.classList.toggle("is-active", b === btn));
        loadChart(state.activeAsset);
      };
    });

    document.querySelectorAll("#sw-detail-tabs button").forEach((btn) => {
      btn.onclick = () => {
        state.detailTab = btn.dataset.detail;
        document.querySelectorAll("#sw-detail-tabs button").forEach((b) => b.classList.toggle("is-active", b === btn));
        loadDetail(state.activeAsset);
      };
    });

    $("sw-dense-btn").onclick = () => document.body.classList.toggle("is-dense");
    $("sw-news-refresh").onclick = () => loadNews(state.activeAsset);

    const cmdInput = $("sw-cmd-input");
    cmdInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        runCommand(cmdInput.value);
        cmdInput.value = "";
        cmdInput.blur();
      } else if (e.key === "Escape") {
        cmdInput.blur();
      }
    });

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "k") {
        e.preventDefault();
        cmdInput.focus();
        cmdInput.select();
        return;
      }
      if (e.altKey && k === "d") {
        e.preventDefault();
        document.body.classList.toggle("is-dense");
        return;
      }
      if (["F1", "F2", "F3", "F4"].includes(e.key)) {
        e.preventDefault();
        const map = { F1: "equities", F2: "crypto", F3: "forex", F4: "commodities" };
        state.tab = map[e.key];
        state.page = 1;
        renderWorkspace();
        return;
      }
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName);
      if (!typing && e.key === "/") {
        e.preventDefault();
        cmdInput.focus();
      }
    });

    window.addEventListener("resize", () => {
      if (state.chartApi) {
        const box = $("sw-chart-container");
        state.chartApi.applyOptions({ width: box.clientWidth, height: box.clientHeight || 250 });
      }
    });
  }

  async function init() {
    bindEvents();
    await loadEquityUniverses();
    loadTickerStrip();
    await renderWorkspace();
    await selectAsset(state.activeAsset);
  }

  // API publik untuk ai-analyst.js & skrip tambahan
  window.SWTerminal = {
    WORKER_BASE,
    state,
    selectAsset,
    getSnapshot: () => ({
      asset: state.activeAsset,
      quote: state.quotesMap.get(state.activeAsset.symbol) || null,
      fundamentals: state.activeFundamentals,
      chartSummary: state.activeChartSummary,
      news: state.activeNews.slice(0, 6),
    }),
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
