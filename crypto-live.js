(() => {
  "use strict";

  const WS_HOSTS = [
    "wss://data-stream.binance.vision/ws/!miniTicker@arr",
    "wss://stream.binance.com:9443/ws/!miniTicker@arr",
  ];
  const POLL_FALLBACK_MS = 30_000;
  const REFRESH_META_MS = 180_000;
  const FLUSH_MS = 500;

  let ws = null;
  let hostIdx = 0;
  let wsConnected = false;
  let reconnectTimer = null;
  let pollTimer = null;
  let pendingTicks = new Map();
  let flushTimer = null;

  function injectFlashCss() {
    if (document.getElementById("sw-crypto-live-style")) return;
    const style = document.createElement("style");
    style.id = "sw-crypto-live-style";
    style.textContent = `
      @keyframes swFlashUp {
        0% { background-color: rgba(0, 210, 106, 0.32); }
        100% { background-color: transparent; }
      }
      @keyframes swFlashDn {
        0% { background-color: rgba(255, 75, 75, 0.32); }
        100% { background-color: transparent; }
      }
      .sw-flash-up { animation: swFlashUp 0.65s ease-out; }
      .sw-flash-dn { animation: swFlashDn 0.65s ease-out; }
    `;
    document.head.appendChild(style);
  }

  function fmtPrice(n) {
    if (!Number.isFinite(n)) return "-";
    if (n < 1) return `$${n.toFixed(5)}`;
    return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function fmtPct(n) {
    if (!Number.isFinite(n)) return "-";
    return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
  }

  function flashCell(el, dir) {
    if (!el || !dir) return;
    const cls = dir > 0 ? "sw-flash-up" : "sw-flash-dn";
    el.classList.remove("sw-flash-up", "sw-flash-dn");
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function setBadge(text, color) {
    const badge = document.getElementById("sw-conn-badge");
    if (!badge) return;
    badge.textContent = text;
    if (color) badge.style.color = color;
  }

  function getTerm() {
    return window.SWTerminal || null;
  }

  function applyTickBatch() {
    flushTimer = null;
    const term = getTerm();
    if (!term || !term.state || !pendingTicks.size) {
      pendingTicks.clear();
      return;
    }

    const { state } = term;
    const batch = pendingTicks;
    pendingTicks = new Map();

    const cryptoByPair = new Map();
    const coinByRank = new Map();
    const symToPair = new Map();

    if (Array.isArray(state.cryptoTop500)) {
      for (const c of state.cryptoTop500) {
        if (!c || !c.pair) continue;
        if (!cryptoByPair.has(c.pair)) cryptoByPair.set(c.pair, c);
        if (c.rank != null) coinByRank.set(Number(c.rank), c);
        if (c.symbol && !symToPair.has(c.symbol)) symToPair.set(c.symbol, c.pair);
      }
    }

    const dirByPair = new Map();

    batch.forEach((tick, pair) => {
      const coin = cryptoByPair.get(pair);
      if (!coin) return;

      const prevPrice = Number(coin.price);
      const dir =
        Number.isFinite(prevPrice) && prevPrice !== tick.price
          ? tick.price > prevPrice
            ? 1
            : -1
          : 0;

      coin.price = tick.price;
      coin.high24h = tick.high;
      coin.low24h = tick.low;
      coin.change24h = tick.change24h;

      state.quotesMap.set(pair, {
        symbol: pair,
        price: tick.price,
        changePercent: tick.change24h,
        high: tick.high,
        low: tick.low,
        currency: "USD",
      });

      dirByPair.set(pair, dir);
    });

    if (!dirByPair.size) return;

    // 1. Update baris tabel CRY · TOP 500 yang lagi kelihatan
    if (state.tab === "crypto") {
      const rows = document.querySelectorAll("#sw-table-body tr");
      rows.forEach((tr) => {
        if (!tr.cells || tr.cells.length < 5) return;
        const rankNum = Number((tr.cells[0].textContent || "").trim());
        const coin = coinByRank.get(rankNum);
        if (!coin || !batch.has(coin.pair)) return;

        const tick = batch.get(coin.pair);
        const dir = dirByPair.get(coin.pair);
        const priceCell = tr.cells[2];
        const chgCell = tr.cells[4];

        priceCell.textContent = fmtPrice(tick.price);
        chgCell.textContent = fmtPct(tick.change24h);
        chgCell.className = `num ${tick.change24h >= 0 ? "up" : "dn"}`;
        if (dir) flashCell(priceCell, dir);
      });
    }

    // 2. Update header harga di panel chart kalau aset aktifnya kripto
    if (state.activeAsset && state.activeAsset.assetClass === "kripto") {
      const activePair = state.activeAsset.symbol;
      if (batch.has(activePair)) {
        const tick = batch.get(activePair);
        const dir = dirByPair.get(activePair);
        const priceEl = document.getElementById("sw-active-price");
        const chgEl = document.getElementById("sw-active-chg");
        const rangeEl = document.getElementById("sw-active-range");
        if (priceEl) {
          priceEl.textContent = fmtPrice(tick.price);
          if (dir) flashCell(priceEl, dir);
        }
        if (chgEl) {
          chgEl.textContent = fmtPct(tick.change24h);
          chgEl.className = `sw-active-chg ${tick.change24h >= 0 ? "up" : "dn"}`;
        }
        if (rangeEl) {
          rangeEl.textContent = `R: ${fmtPrice(tick.low)} · T: ${fmtPrice(tick.high)}`;
        }
      }
    }

    // 3. Update kripto di pita ticker atas
    const stripItems = document.querySelectorAll("#sw-ticker-strip .sw-tick");
    stripItems.forEach((item) => {
      if (!item.children || item.children.length < 3) return;
      const label = (item.children[0].textContent || "").trim().toUpperCase();
      const pair = symToPair.get(label);
      if (!pair || !batch.has(pair)) return;
      const tick = batch.get(pair);
      item.children[1].textContent = `${fmtPrice(tick.price)} `;
      item.children[2].textContent = fmtPct(tick.change24h);
      item.children[2].className = tick.change24h >= 0 ? "up" : "dn";
    });
  }

  function queueTicks(arr) {
    if (!Array.isArray(arr)) return;
    for (const t of arr) {
      const pair = t && t.s;
      if (!pair || !pair.endsWith("USDT")) continue;
      const price = Number(t.c);
      const open = Number(t.o);
      if (!Number.isFinite(price) || price <= 0) continue;
      const change24h = Number.isFinite(open) && open > 0 ? ((price - open) / open) * 100 : 0;
      pendingTicks.set(pair, {
        price,
        high: Number(t.h) || price,
        low: Number(t.l) || price,
        change24h,
      });
    }
    if (!flushTimer && pendingTicks.size) {
      flushTimer = setTimeout(applyTickBatch, FLUSH_MS);
    }
  }

  function connectWs() {
    clearTimeout(reconnectTimer);
    if (ws) {
      try { ws.close(); } catch {}
      ws = null;
    }

    const url = WS_HOSTS[hostIdx % WS_HOSTS.length];
    try {
      ws = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    const connectGuard = setTimeout(() => {
      if (!wsConnected && ws) {
        try { ws.close(); } catch {}
      }
    }, 6000);

    ws.onopen = () => {
      clearTimeout(connectGuard);
      wsConnected = true;
      stopPollFallback();
      setBadge("● LIVE · BINANCE WS", "#00d26a");
    };

    ws.onmessage = (evt) => {
      try {
        queueTicks(JSON.parse(evt.data));
      } catch {
        // Lewati pesan selain array JSON
      }
    };

    ws.onclose = () => {
      clearTimeout(connectGuard);
      wsConnected = false;
      scheduleReconnect();
    };

    ws.onerror = () => {
      clearTimeout(connectGuard);
      wsConnected = false;
    };
  }

  function scheduleReconnect() {
    hostIdx += 1;
    startPollFallback();
    setBadge("● LIVE · POLLING", "#ff9900");
    reconnectTimer = setTimeout(connectWs, 5000);
  }

  async function pollOnce() {
    const term = getTerm();
    if (!term || !term.WORKER_BASE) return;
    const page = term.state?.cryptoBucket === "251-500" ? 2 : 1;
    try {
      const res = await fetch(`${term.WORKER_BASE}/crypto?page=${page}&per_page=250`);
      if (!res.ok) return;
      const json = await res.json();
      if (!Array.isArray(json.data) || !json.data.length) return;
      const fakeTicks = json.data.map((c) => {
        const price = Number(c.price);
        const pct = Number(c.change24h) || 0;
        const open = pct !== -100 ? price / (1 + pct / 100) : price;
        return {
          s: c.pair,
          c: price,
          o: open,
          h: c.high24h || price,
          l: c.low24h || price,
        };
      });
      queueTicks(fakeTicks);
    } catch {
      // Lewati error sementara
    }
  }

  function startPollFallback() {
    if (pollTimer) return;
    pollOnce();
    pollTimer = setInterval(pollOnce, POLL_FALLBACK_MS);
  }

  function stopPollFallback() {
    if (!pollTimer) return;
    clearInterval(pollTimer);
    pollTimer = null;
  }

  function init() {
    injectFlashCss();
    connectWs();
    setInterval(() => {
      if (wsConnected) pollOnce();
    }, REFRESH_META_MS);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
