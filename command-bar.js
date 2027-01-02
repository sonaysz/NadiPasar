(() => {
  'use strict';

  /* =====================================================================
   * 1. KONFIGURASI UTAMA (EDIT DI SINI)
   * ===================================================================== */
  const CONFIG = {
    historyKey: 'nadipasar_cmd_history_v1',
    layoutKey: 'nadipasar_layout_v1',
    maxHistory: 20,
    chordTimeoutMs: 1000,
    splitModes: [1, 2, 4],
    timeframes: ['1D', '5D', '1M', '6M', 'YTD', '1Y', '5Y'],
    corrRanges: ['30D', '60D', '90D', '1Y'],
    scrPresets: ['GAIN', 'LOSE', 'VOL', 'ARA', 'ARB'],
    exportFormats: ['CSV', 'JSON'],
    // Sesuaikan dengan teks persis pada tombol tab NadiPasar Anda
    tabLabels: [
      'Pasar Utama',
      'Grafik Interaktif',
      'Berita Pasar',
      'Kalender Ekonomi',
      'Kalkulator & Alat',
      'Portofolio & Alert',
    ],
  };

  /* =====================================================================
   * 2. ALIAS & DAFTAR ASET DASAR (EDIT / TAMBAH DI SINI)
   *    Daftar 130 aset dari tabel halaman akan ikut dipindai otomatis.
   * ===================================================================== */
  const TICKER_ALIASES = {
    BTC: 'BTCUSDT',
    ETH: 'ETHUSDT',
    BNB: 'BNBUSDT',
    SOL: 'SOLUSDT',
    XRP: 'XRPUSDT',
    DOGE: 'DOGEUSDT',
    EMAS: 'XAU',
    GOLD: 'XAU',
    'GC=F': 'XAU',
    MINYAK: 'WTI',
    OIL: 'WTI',
    USD: 'USDIDR',
    RUPIAH: 'USDIDR',
  };

  const KNOWN_TICKERS = new Map([
    ['IHSG', { code: 'IHSG', symbol: 'IHSG', name: 'Indeks Harga Saham Gabungan', assetClass: 'indeks' }],
    ['LQ45', { code: 'LQ45', symbol: 'LQ45', name: 'Indeks LQ45', assetClass: 'indeks' }],
    ['SPX', { code: 'SPX', symbol: '^GSPC', name: 'S&P 500', assetClass: 'indeks' }],
    ['NDX', { code: 'NDX', symbol: '^IXIC', name: 'Nasdaq Composite', assetClass: 'indeks' }],
    ['DXY', { code: 'DXY', symbol: 'DX-Y.NYB', name: 'US Dollar Index', assetClass: 'indeks' }],
    ['USDIDR', { code: 'USDIDR', symbol: 'USD/IDR', name: 'Dolar AS / Rupiah', assetClass: 'forex' }],
    ['XAU', { code: 'XAU', symbol: 'GC=F', name: 'Emas Futures', assetClass: 'komoditas' }],
    ['WTI', { code: 'WTI', symbol: 'CL=F', name: 'Minyak WTI Futures', assetClass: 'komoditas' }],
    ['BTCUSDT', { code: 'BTCUSDT', symbol: 'BTC/USDT', name: 'Bitcoin', assetClass: 'kripto' }],
    ['ETHUSDT', { code: 'ETHUSDT', symbol: 'ETH/USDT', name: 'Ethereum', assetClass: 'kripto' }],
    ['BBCA', { code: 'BBCA', symbol: 'BBCA.JK', name: 'Bank Central Asia', assetClass: 'saham' }],
    ['BMRI', { code: 'BMRI', symbol: 'BMRI.JK', name: 'Bank Mandiri', assetClass: 'saham' }],
    ['BBRI', { code: 'BBRI', symbol: 'BBRI.JK', name: 'Bank Rakyat Indonesia', assetClass: 'saham' }],
    ['TLKM', { code: 'TLKM', symbol: 'TLKM.JK', name: 'Telkom Indonesia', assetClass: 'saham' }],
    ['ASII', { code: 'ASII', symbol: 'ASII.JK', name: 'Astra International', assetClass: 'saham' }],
  ]);

  /* =====================================================================
   * 3. KAMUS PERINTAH TERPUSAT (EDIT / TAMBAH MODUL DI SINI)
   * ===================================================================== */
  const COMMAND_MAP = {
    // Modul per aset
    GP: {
      scope: 'asset',
      desc: 'Grafik harga & indikator',
      example: 'IHSG GP 6M',
      allowedClasses: ['saham', 'kripto', 'forex', 'komoditas', 'indeks'],
      params: CONFIG.timeframes,
    },
    OB: {
      scope: 'asset',
      desc: 'Buku pesanan Binance WS',
      example: 'BTCUSDT OB',
      allowedClasses: ['kripto'],
    },
    TA: {
      scope: 'asset',
      desc: 'Pita transaksi waktu nyata',
      example: 'ETHUSDT TA',
      allowedClasses: ['kripto'],
    },
    DES: {
      scope: 'asset',
      desc: 'Profil emiten & valuasi',
      example: 'BBCA DES',
      allowedClasses: ['saham', 'kripto'],
    },
    FA: {
      scope: 'asset',
      desc: 'Laporan keuangan kuartalan',
      example: 'BMRI FA Q',
      allowedClasses: ['saham'],
      params: ['Q', 'Y'],
    },
    N: {
      scope: 'asset',
      desc: 'Berita terfilter per aset',
      example: 'BBRI N',
      allowedClasses: ['saham', 'kripto', 'forex', 'komoditas', 'indeks'],
    },
    CA: {
      scope: 'asset',
      desc: 'Jadwal aksi korporasi',
      example: 'ASII CA',
      allowedClasses: ['saham'],
    },
    ALRT: {
      scope: 'asset',
      desc: 'Pengingat target harga',
      example: 'BTCUSDT ALRT BELOW 90000',
      allowedClasses: ['saham', 'kripto', 'forex', 'komoditas', 'indeks'],
      params: ['ABOVE', 'BELOW'],
    },

    // Modul global & kalkulator BEI
    TOP: { scope: 'global', desc: 'Ringkasan pasar utama', example: 'TOP IDX', params: ['IDX', 'CRYPTO', 'GLOBAL'] },
    HEAT: { scope: 'global', desc: 'Peta panas sektoral', example: 'HEAT CRYPTO', params: ['IDX', 'CRYPTO'] },
    SCR: { scope: 'global', desc: 'Penyaring saham & kripto', example: 'SCR ARA', params: CONFIG.scrPresets },
    ARA: { scope: 'global', desc: 'Kalkulator ARA & ARB BEI', example: 'ARA 1250' },
    LOT: { scope: 'global', desc: 'Kalkulator lot & biaya BEI', example: 'LOT BBCA 10000' },
    CORR: { scope: 'global', desc: 'Matriks korelasi lintas aset', example: 'CORR 90D', params: CONFIG.corrRanges },
    ECO: { scope: 'global', desc: 'Kalender ekonomi & makro', example: 'ECO ID', params: ['ID', 'US', 'ALL'] },
    WEI: { scope: 'global', desc: 'Indeks global & obligasi', example: 'WEI' },
    PORT: { scope: 'global', desc: 'Portofolio & daftar pantau', example: 'PORT' },
    EXP: { scope: 'global', desc: 'Ekspor tabel aktif', example: 'EXP CSV', params: CONFIG.exportFormats },
  };

  /* =====================================================================
   * 4. STATE & PENYIMPANAN LOKAL
   * ===================================================================== */
  const state = {
    activeTicker: KNOWN_TICKERS.get('BTCUSDT'),
    activePanel: 1,
    activeTimeframeIndex: 2, // default: 1M
    splitCount: 1,
    dense: false,
    lastGTime: 0,
    history: loadJSON(CONFIG.historyKey, []),
    suggestions: [],
    selectedSuggestIndex: -1,
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Abaikan jika penyimpanan lokal penuh atau diblokir
    }
  }

  function restoreLayout() {
    const saved = loadJSON(CONFIG.layoutKey, null);
    if (!saved) return;
    if (typeof saved.dense === 'boolean') {
      state.dense = saved.dense;
      document.body.classList.toggle('np-dense', state.dense);
    }
    if (CONFIG.splitModes.includes(saved.splitCount)) {
      state.splitCount = saved.splitCount;
      document.body.dataset.npSplit = String(state.splitCount);
    }
    if (saved.activePanel >= 1 && saved.activePanel <= 4) {
      state.activePanel = saved.activePanel;
    }
  }

  function persistLayout() {
    saveJSON(CONFIG.layoutKey, {
      dense: state.dense,
      splitCount: state.splitCount,
      activePanel: state.activePanel,
    });
  }

  /* =====================================================================
   * 5. PEMINDAI ASET OTOMATIS DARI TABEL NADIPASAR
   * ===================================================================== */
  function normalizeKey(str) {
    return String(str || '')
      .toUpperCase()
      .replace(/\s+/g, '')
      .replace(/\//g, '')
      .replace(/\.JK$/i, '');
  }

  function scanPageTickers() {
    const rows = document.querySelectorAll('table tbody tr');
    rows.forEach((row) => {
      const cells = row.querySelectorAll('td');
      if (cells.length < 3) return;
      const rawName = (cells[1].textContent || '').trim();
      const rawCat = (cells[2].textContent || '').trim().toLowerCase();

      // Ambil token kode di awal sel INSTRUMEN (mis. BTC/USDT, BBCA.JK, USD/IDR)
      let symbol = '';
      if (/GC=F/i.test(rawName)) {
        symbol = 'GC=F';
      } else if (/MINYAK WTI/i.test(rawName)) {
        symbol = 'CL=F';
      } else {
        const firstToken = cells[1].querySelector('strong, b')?.textContent?.trim() || rawName.split(/\s+/)[0];
        symbol = firstToken;
      }

      if (!symbol) return;
      let assetClass = 'saham';
      if (symbol === 'IHSG') assetClass = 'indeks';
      else if (rawCat.includes('kripto')) assetClass = 'kripto';
      else if (rawCat.includes('forex')) assetClass = 'forex';
      else if (rawCat.includes('komoditas')) assetClass = 'komoditas';

      const key = symbol === 'GC=F' ? 'XAU' : symbol === 'CL=F' ? 'WTI' : normalizeKey(symbol);
      if (!KNOWN_TICKERS.has(key)) {
        KNOWN_TICKERS.set(key, {
          code: key,
          symbol,
          name: rawName.replace(symbol, '').trim() || symbol,
          assetClass,
        });
      }
    });
  }

  /* =====================================================================
   * 6. PENGURAI PERINTAH (PARSER)
   * ===================================================================== */
  function lookupTicker(rawToken, classSuffix) {
    const cleaned = normalizeKey(rawToken);
    const canonical = TICKER_ALIASES[cleaned] || cleaned;
    const found = KNOWN_TICKERS.get(canonical);

    if (found) {
      if (classSuffix === 'FX' && found.assetClass !== 'forex') return null;
      if (classSuffix === 'CMD' && found.assetClass !== 'komoditas') return null;
      return found;
    }

    // Cadangan untuk emiten BEI yang memakai akhiran .JK
    if (String(rawToken).toUpperCase().endsWith('.JK')) {
      return {
        code: cleaned,
        symbol: `${cleaned}.JK`,
        name: `Saham BEI ${cleaned}`,
        assetClass: 'saham',
      };
    }

    return null;
  }

  function parseAlertParams(params) {
    if (!params.length) return { error: 'Masukkan harga target, contoh: BTCUSDT ALRT BELOW 90000' };
    let condition = 'AT';
    let numStr = params[0];

    if (params[0] === 'ABOVE' || params[0] === 'BELOW') {
      condition = params[0];
      numStr = params[1];
    }

    const target = Number(String(numStr || '').replace(/,/g, ''));
    if (!Number.isFinite(target) || target <= 0) {
      return { error: `Harga target "${numStr || ''}" tidak valid.` };
    }
    return { condition, target };
  }

  function parseCommand(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return { ok: false, error: 'Masukkan kode aset atau perintah.' };

    const tokens = trimmed.toUpperCase().split(/\s+/);
    let slot = state.activePanel;

    // Cek parameter slot panel di akhir: P1..P4
    if (tokens.length >= 2 && /^P[1-4]$/.test(tokens[tokens.length - 1])) {
      slot = Number(tokens.pop()[1]);
    }

    // Pola 1: Modul global di awal ([MODUL] [PARAMETER])
    const firstCmd = COMMAND_MAP[tokens[0]];
    if (firstCmd && firstCmd.scope === 'global') {
      return {
        ok: true,
        scope: 'global',
        module: tokens[0],
        params: tokens.slice(1),
        slot,
        raw: trimmed.toUpperCase(),
      };
    }

    // Pola 2: Ticker diikuti opsional suffix FX/CMD ([TICKER] [MODUL] [PARAMETER])
    let ticker = null;
    let consumed = 0;

    if (tokens.length >= 2 && (tokens[1] === 'FX' || tokens[1] === 'CMD')) {
      ticker = lookupTicker(tokens[0], tokens[1]);
      if (ticker) consumed = 2;
    }

    if (!ticker) {
      ticker = lookupTicker(tokens[0]);
      if (ticker) consumed = 1;
    }

    if (ticker) {
      const rest = tokens.slice(consumed);
      const moduleCode = rest[0] || 'GP';
      const cmdDef = COMMAND_MAP[moduleCode];

      if (!cmdDef || cmdDef.scope !== 'asset') {
        return { ok: false, error: `Modul "${moduleCode}" tidak dikenali untuk ${ticker.symbol}.` };
      }

      if (!cmdDef.allowedClasses.includes(ticker.assetClass)) {
        return {
          ok: false,
          error: `Modul ${moduleCode} hanya mendukung: ${cmdDef.allowedClasses.join(', ')}.`,
        };
      }

      const rawParams = rest.slice(1);
      if (moduleCode === 'ALRT') {
        const alertData = parseAlertParams(rawParams);
        if (alertData.error) return { ok: false, error: alertData.error };
        return {
          ok: true,
          scope: 'asset',
          ticker,
          module: moduleCode,
          params: rawParams,
          alert: alertData,
          slot,
          raw: trimmed.toUpperCase(),
        };
      }

      return {
        ok: true,
        scope: 'asset',
        ticker,
        module: moduleCode,
        params: rawParams,
        slot,
        raw: trimmed.toUpperCase(),
      };
    }

    // Pola 3: Modul aset tanpa ticker -> pakai aset aktif jika cocok
    if (firstCmd && firstCmd.scope === 'asset') {
      const active = state.activeTicker;
      if (!active || !firstCmd.allowedClasses.includes(active.assetClass)) {
        return {
          ok: false,
          error: `Modul ${tokens[0]} memerlukan kode aset, contoh: ${firstCmd.example}`,
        };
      }
      return {
        ok: true,
        scope: 'asset',
        ticker: active,
        module: tokens[0],
        params: tokens.slice(1),
        slot,
        raw: trimmed.toUpperCase(),
      };
    }

    return { ok: false, error: `Perintah atau aset "${tokens[0]}" tidak ditemukan.` };
  }

  /* =====================================================================
   * 7. PENGHUBUNG KE FITUR NADIPASAR (SAMBUNGKAN FUNGSI ANDA DI SINI)
   * ===================================================================== */
  const ADAPTERS = {
    switchTab(tabNumber) {
      const label = CONFIG.tabLabels[tabNumber - 1];
      if (!label) return false;

      const root = document.getElementById('np-terminal-root');
      const candidates = document.querySelectorAll('button, [role="tab"], a');
      for (const el of candidates) {
        if (root && root.contains(el)) continue;
        if ((el.textContent || '').trim() === label) {
          el.click();
          return true;
        }
      }
      return false;
    },

    filterMainTable(queryText) {
      const input = document.querySelector(
        'input[placeholder*="Cari emiten"], input[type="search"]'
      );
      if (!input) return false;
      input.value = queryText;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    },

    toggleDenseMode() {
      state.dense = !state.dense;
      document.body.classList.toggle('np-dense', state.dense);
      persistLayout();
      setStatus(`Mode rapat ${state.dense ? 'AKTIF' : 'NONAKTIF'}.`, 'ok');
    },

    cycleSplitLayout() {
      const idx = CONFIG.splitModes.indexOf(state.splitCount);
      state.splitCount = CONFIG.splitModes[(idx + 1) % CONFIG.splitModes.length];
      document.body.dataset.npSplit = String(state.splitCount);
      persistLayout();
      setStatus(`Tata letak panel diubah ke ${state.splitCount} panel.`, 'ok');
      // Ganti baris di bawah dengan pemanggilan ulang resize grafik Anda bila perlu
      window.dispatchEvent(new Event('resize'));
    },

    focusPanel(panelNumber) {
      state.activePanel = panelNumber;
      document.querySelectorAll('[data-np-panel]').forEach((el) => {
        el.classList.toggle('np-panel-focused', el.dataset.npPanel === String(panelNumber));
      });
      persistLayout();
      setStatus(`Fokus berpindah ke panel P${panelNumber}.`, 'ok');
    },

    zoomTimeframe(delta) {
      const next = Math.max(
        0,
        Math.min(CONFIG.timeframes.length - 1, state.activeTimeframeIndex + delta)
      );
      state.activeTimeframeIndex = next;
      const tf = CONFIG.timeframes[next];
      setStatus(`Rentang grafik aktif: ${tf}.`, 'ok');
      // Sambungkan ke fungsi pengganti rentang grafik interaktif Anda
      window.dispatchEvent(new CustomEvent('nadipasar:timeframe', { detail: { timeframe: tf } }));
    },

    refreshActivePanel() {
      setStatus(`Memuat ulang data panel P${state.activePanel}...`, 'ok');
      window.dispatchEvent(
        new CustomEvent('nadipasar:refresh', { detail: { panel: state.activePanel } })
      );
    },

    exportTable(format = 'CSV') {
      const table = document.querySelector('table');
      if (!table) {
        setStatus('Tidak ada tabel aktif untuk diekspor.', 'err');
        return;
      }
      const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) =>
          cell.textContent.replace(/\s+/g, ' ').trim()
        )
      );

      let content = '';
      let mime = 'text/csv;charset=utf-8;';
      let ext = 'csv';

      if (format === 'JSON') {
        const headers = rows[0] || [];
        const data = rows.slice(1).map((r) => {
          const obj = {};
          headers.forEach((h, i) => {
            obj[h || `col_${i}`] = r[i] ?? '';
          });
          return obj;
        });
        content = JSON.stringify(data, null, 2);
        mime = 'application/json;charset=utf-8;';
        ext = 'json';
      } else {
        content = rows
          .map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(','))
          .join('\n');
      }

      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nadipasar-export.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus(`Data tabel diekspor sebagai ${ext.toUpperCase()}.`, 'ok');
    },

    // Titik integrasi utama saat perintah valid dieksekusi
    execute(parsed) {
      // Kirim CustomEvent agar kode utama NadiPasar bisa langsung mendengarkan
      window.dispatchEvent(new CustomEvent('nadipasar:command', { detail: parsed }));

      if (parsed.scope === 'global') {
        switch (parsed.module) {
          case 'TOP':
            this.switchTab(1);
            this.filterMainTable('');
            break;
          case 'PORT':
            this.switchTab(6);
            break;
          case 'ECO':
            this.switchTab(4);
            break;
          case 'ARA':
          case 'LOT':
            this.switchTab(5);
            break;
          case 'EXP':
            this.exportTable(parsed.params[0] === 'JSON' ? 'JSON' : 'CSV');
            return;
          default:
            // HEAT, SCR, CORR, WEI: sambungkan ke modal/komponen baru Anda
            break;
        }
        setStatus(`Menjalankan ${parsed.module} ${parsed.params.join(' ')} (P${parsed.slot})`, 'ok');
        return;
      }

      // Perintah per aset
      state.activeTicker = parsed.ticker;
      switch (parsed.module) {
        case 'GP':
          this.switchTab(2);
          break;
        case 'N':
          this.switchTab(3);
          break;
        case 'CA':
          this.switchTab(4);
          break;
        case 'ALRT':
          this.switchTab(6);
          setStatus(
            `Alert ${parsed.ticker.symbol} ${parsed.alert.condition} ${parsed.alert.target} siap disimpan.`,
            'ok'
          );
          return;
        default:
          // OB, TA, DES, FA: sambungkan ke panel depth WS / cache Worker Anda
          break;
      }

      setStatus(
        `${parsed.ticker.symbol} -> ${parsed.module} ${parsed.params.join(' ')} (P${parsed.slot})`,
        'ok'
      );
    },
  };

  /* =====================================================================
   * 8. ANTARMUKA BILAH PERINTAH & PELENGKAP OTOMATIS
   * ===================================================================== */
  let inputEl;
  let statusEl;
  let suggestEl;

  function setStatus(message, type = '') {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = type === 'ok' ? 'is-ok' : type === 'err' ? 'is-err' : '';
  }

  function pushHistory(cmdText) {
    const clean = cmdText.toUpperCase();
    state.history = [clean, ...state.history.filter((item) => item !== clean)].slice(
      0,
      CONFIG.maxHistory
    );
    saveJSON(CONFIG.historyKey, state.history);
  }

  function buildSuggestions(raw) {
    const trimmed = raw.trim().toUpperCase();
    if (!trimmed) {
      return state.history.slice(0, 8).map((cmd) => ({
        insert: cmd,
        code: cmd,
        desc: 'Riwayat perintah',
      }));
    }

    const parts = trimmed.split(/\s+/);
    const trailingSpace = /\s$/.test(raw);
    const activeIndex = trailingSpace ? parts.length : parts.length - 1;
    const prefix = trailingSpace ? '' : parts[parts.length - 1];
    const results = [];

    if (activeIndex === 0) {
      // Saran modul global
      Object.entries(COMMAND_MAP).forEach(([code, def]) => {
        if (def.scope === 'global' && code.startsWith(prefix)) {
          results.push({ insert: `${code} `, code, desc: def.desc });
        }
      });

      // Saran alias
      Object.entries(TICKER_ALIASES).forEach(([alias, targetKey]) => {
        if (alias.startsWith(prefix) && KNOWN_TICKERS.has(targetKey)) {
          const info = KNOWN_TICKERS.get(targetKey);
          results.push({ insert: `${alias} `, code: alias, desc: `${info.symbol} - ${info.name}` });
        }
      });

      // Saran ticker
      KNOWN_TICKERS.forEach((info, key) => {
        if (key.startsWith(prefix) || info.symbol.toUpperCase().startsWith(prefix)) {
          results.push({ insert: `${info.code} `, code: info.symbol, desc: info.name });
        }
      });
    } else if (activeIndex === 1) {
      const firstCmd = COMMAND_MAP[parts[0]];
      if (firstCmd && firstCmd.params) {
        firstCmd.params.forEach((p) => {
          if (p.startsWith(prefix)) {
            results.push({ insert: `${parts[0]} ${p}`, code: p, desc: `Parameter ${parts[0]}` });
          }
        });
      } else {
        const ticker = lookupTicker(parts[0]);
        if (ticker) {
          Object.entries(COMMAND_MAP).forEach(([code, def]) => {
            if (
              def.scope === 'asset' &&
              def.allowedClasses.includes(ticker.assetClass) &&
              code.startsWith(prefix)
            ) {
              results.push({
                insert: `${parts[0]} ${code} `,
                code: `${parts[0]} ${code}`,
                desc: def.desc,
              });
            }
          });
        }
      }
    } else if (activeIndex === 2) {
      const modDef = COMMAND_MAP[parts[1]];
      if (modDef && modDef.params) {
        modDef.params.forEach((p) => {
          if (p.startsWith(prefix)) {
            results.push({
              insert: `${parts[0]} ${parts[1]} ${p}`,
              code: p,
              desc: `Parameter ${parts[1]}`,
            });
          }
        });
      }
    }

    return results.slice(0, 10);
  }

  function renderSuggestions(list) {
    state.suggestions = list;
    state.selectedSuggestIndex = list.length ? 0 : -1;
    suggestEl.textContent = '';

    if (!list.length) {
      suggestEl.classList.remove('is-open');
      return;
    }

    list.forEach((item, idx) => {
      const li = document.createElement('li');
      li.className = `np-cmd-item${idx === 0 ? ' is-active' : ''}`;

      const codeSpan = document.createElement('span');
      codeSpan.className = 'np-cmd-item-code';
      codeSpan.textContent = item.code;

      const descSpan = document.createElement('span');
      descSpan.className = 'np-cmd-item-desc';
      descSpan.textContent = item.desc;

      li.append(codeSpan, descSpan);
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        inputEl.value = item.insert;
        inputEl.focus();
        renderSuggestions(buildSuggestions(inputEl.value));
      });

      suggestEl.appendChild(li);
    });

    suggestEl.classList.add('is-open');
  }

  function updateActiveSuggestion(nextIndex) {
    const items = suggestEl.querySelectorAll('.np-cmd-item');
    if (!items.length) return;
    state.selectedSuggestIndex = (nextIndex + items.length) % items.length;
    items.forEach((el, idx) => {
      el.classList.toggle('is-active', idx === state.selectedSuggestIndex);
    });
    items[state.selectedSuggestIndex].scrollIntoView({ block: 'nearest' });
  }

  function mountCommandBar() {
    if (document.getElementById('np-terminal-root')) return;

    const root = document.createElement('div');
    root.id = 'np-terminal-root';

    const row = document.createElement('div');
    row.className = 'np-cmd-row';

    const prompt = document.createElement('span');
    prompt.className = 'np-cmd-prompt';
    prompt.textContent = 'NP>';

    inputEl = document.createElement('input');
    inputEl.id = 'np-cmd-input';
    inputEl.type = 'text';
    inputEl.autocomplete = 'off';
    inputEl.spellcheck = false;
    inputEl.placeholder = 'Ketik perintah (mis. BBCA DES, BTCUSDT OB, SCR ARA, LOT BBCA 10000)...';

    const hint = document.createElement('span');
    hint.className = 'np-cmd-hint';
    hint.textContent = '/ atau Ctrl+K · Alt+D Rapat · Alt+S Panel';

    suggestEl = document.createElement('ul');
    suggestEl.id = 'np-cmd-suggest';

    statusEl = document.createElement('div');
    statusEl.id = 'np-cmd-status';
    statusEl.textContent = 'Siap. Tekan / untuk memasukkan perintah.';

    row.append(prompt, inputEl, hint, suggestEl);
    root.append(row, statusEl);
    document.body.prepend(root);

    inputEl.addEventListener('focus', () => {
      scanPageTickers();
      renderSuggestions(buildSuggestions(inputEl.value));
    });

    inputEl.addEventListener('input', () => {
      renderSuggestions(buildSuggestions(inputEl.value));
    });

    inputEl.addEventListener('blur', () => {
      setTimeout(() => suggestEl.classList.remove('is-open'), 120);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (suggestEl.classList.contains('is-open')) {
          suggestEl.classList.remove('is-open');
        } else {
          inputEl.blur();
          setStatus('Siap.');
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!suggestEl.classList.contains('is-open')) {
          renderSuggestions(buildSuggestions(inputEl.value));
        } else {
          updateActiveSuggestion(state.selectedSuggestIndex + 1);
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateActiveSuggestion(state.selectedSuggestIndex - 1);
        return;
      }

      if (e.key === 'Tab' && state.suggestions.length) {
        e.preventDefault();
        const idx = state.selectedSuggestIndex >= 0 ? state.selectedSuggestIndex : 0;
        inputEl.value = state.suggestions[idx].insert;
        renderSuggestions(buildSuggestions(inputEl.value));
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const parsed = parseCommand(inputEl.value);
        if (!parsed.ok) {
          setStatus(parsed.error, 'err');
          return;
        }
        pushHistory(parsed.raw);
        inputEl.value = '';
        suggestEl.classList.remove('is-open');
        ADAPTERS.execute(parsed);
      }
    });
  }

  /* =====================================================================
   * 9. PENDENGAR KEYBOARD GLOBAL
   * ===================================================================== */
  function isTypingTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function bindGlobalShortcuts() {
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();

      // Ctrl+K / Cmd+K selalu membuka bilah perintah
      if ((e.ctrlKey || e.metaKey) && key === 'k') {
        e.preventDefault();
        inputEl?.focus();
        inputEl?.select();
        return;
      }

      // Ctrl+Shift+A: buka pengingat untuk aset aktif
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === 'a') {
        e.preventDefault();
        inputEl?.focus();
        const sym = state.activeTicker?.code || 'BTCUSDT';
        inputEl.value = `${sym} ALRT `;
        renderSuggestions(buildSuggestions(inputEl.value));
        return;
      }

      // Ctrl+Shift+E: ekspor tabel ke CSV
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === 'e') {
        e.preventDefault();
        ADAPTERS.exportTable('CSV');
        return;
      }

      // Pintasan ruang kerja dengan Alt
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (/^[1-4]$/.test(e.key)) {
          e.preventDefault();
          ADAPTERS.focusPanel(Number(e.key));
          return;
        }
        if (key === 's') {
          e.preventDefault();
          ADAPTERS.cycleSplitLayout();
          return;
        }
        if (key === 'd') {
          e.preventDefault();
          ADAPTERS.toggleDenseMode();
          return;
        }
      }

      // Abaikan pintasan satu tombol saat pengguna sedang mengetik di kolom input
      if (isTypingTarget(e.target)) return;

      if (e.key === '/') {
        e.preventDefault();
        inputEl?.focus();
        return;
      }

      if (e.shiftKey && key === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        ADAPTERS.refreshActivePanel();
        return;
      }

      if ((e.key === '+' || e.key === '=') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        ADAPTERS.zoomTimeframe(-1);
        return;
      }

      if (e.key === '-' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        ADAPTERS.zoomTimeframe(1);
        return;
      }

      // Kombinasi G lalu C untuk membuka Kalkulator & Alat
      if (key === 'g' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        state.lastGTime = Date.now();
        return;
      }
      if (key === 'c' && Date.now() - state.lastGTime <= CONFIG.chordTimeoutMs) {
        state.lastGTime = 0;
        e.preventDefault();
        ADAPTERS.switchTab(5);
        setStatus('Membuka Kalkulator & Alat (G -> C).', 'ok');
        return;
      }

      // Angka 1-6 untuk berpindah antar tab utama
      if (/^[1-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (ADAPTERS.switchTab(Number(e.key))) {
          setStatus(`Tab ${e.key}: ${CONFIG.tabLabels[Number(e.key) - 1]}`, 'ok');
        }
      }
    });
  }

  function init() {
    restoreLayout();
    mountCommandBar();
    scanPageTickers();
    bindGlobalShortcuts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Ekspor objek untuk pengujian atau pemanggilan manual dari konsol/skrip lain
  window.NadiTerminal = {
    parseCommand,
    scanPageTickers,
    COMMAND_MAP,
    TICKER_ALIASES,
    KNOWN_TICKERS,
    ADAPTERS,
    state,
  };
})();
