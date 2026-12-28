/**
 * diver.js
 * Hanterar Resenärens dossier, 11 Aspekter, 8 Traits (20 poäng, 1–4T6),
 * 99 Personlighetsdrag, Viljestyrka (WP), Utmattning (0–5), Tur (2T6),
 * Kaostärning/Obalans (Clumsy), Utrustning, Ledtrådar och Färdloggsmärken.
 */

const DiverManager = (() => {

  let aktivBokId = 'bok1';
  let STORAGE_KEY = 'tat_bok1_diver';
  let STATE_KEY   = 'tat_bok1_state';
  let BOOKMARKS_KEY = 'tat_bok1_bokmarken';

  const MAX_UTRUSTNING = 8;

  const BOK_KONFIG = {
    bok1: {
      id: 'bok1',
      metaUrl: 'data/bok1_meta.json?v=10',
      paragraferUrl: 'data/bok1_paragrafer.json?v=10',
      storageKey: 'tat_bok1_diver',
      stateKey: 'tat_bok1_state',
      bookmarksKey: 'tat_bok1_bokmarken'
    },
    bok2: {
      id: 'bok2',
      metaUrl: 'data/bok2_meta.json?v=10',
      paragraferUrl: 'data/bok2_paragrafer.json?v=10',
      storageKey: 'tat_bok2_diver',
      stateKey: 'tat_bok2_state',
      bookmarksKey: 'tat_bok2_bokmarken'
    },
    bok3: {
      id: 'bok3',
      metaUrl: 'data/bok3_meta.json?v=10',
      paragraferUrl: 'data/bok3_paragrafer.json?v=10',
      storageKey: 'tat_bok3_diver',
      stateKey: 'tat_bok3_state',
      bookmarksKey: 'tat_bok3_bokmarken'
    },
    bok4: {
      id: 'bok4',
      metaUrl: 'data/bok4_meta.json?v=10',
      paragraferUrl: 'data/bok4_paragrafer.json?v=10',
      storageKey: 'tat_bok4_diver',
      stateKey: 'tat_bok4_state',
      bookmarksKey: 'tat_bok4_bokmarken'
    },
    bok5: {
      id: 'bok5',
      metaUrl: 'data/bok5_meta.json?v=10',
      paragraferUrl: 'data/bok5_paragrafer.json?v=10',
      storageKey: 'tat_bok5_diver',
      stateKey: 'tat_bok5_state',
      bookmarksKey: 'tat_bok5_bokmarken'
    },
    bok6: {
      id: 'bok6',
      metaUrl: 'data/bok6_meta.json?v=10',
      paragraferUrl: 'data/bok6_paragrafer.json?v=10',
      storageKey: 'tat_bok6_diver',
      stateKey: 'tat_bok6_state',
      bookmarksKey: 'tat_bok6_bokmarken'
    },
    bok7: {
      id: 'bok7',
      metaUrl: 'data/bok7_meta.json?v=11',
      paragraferUrl: 'data/bok7_paragrafer.json?v=11',
      storageKey: 'tat_bok7_diver',
      stateKey: 'tat_bok7_state',
      bookmarksKey: 'tat_bok7_bokmarken'
    },
    bok8: {
      id: 'bok8',
      metaUrl: 'data/bok8_meta.json?v=12',
      paragraferUrl: 'data/bok8_paragrafer.json?v=12',
      storageKey: 'tat_bok8_diver',
      stateKey: 'tat_bok8_state',
      bookmarksKey: 'tat_bok8_bokmarken'
    },
    bok9: {
      id: 'bok9',
      metaUrl: 'data/bok9_meta.json?v=12',
      paragraferUrl: 'data/bok9_paragrafer.json?v=12',
      storageKey: 'tat_bok9_diver',
      stateKey: 'tat_bok9_state',
      bookmarksKey: 'tat_bok9_bokmarken'
    }
  };

  let reglerBas = null;
  let bokMeta = null;
  let diver = null;

  async function laddaJsonMedFallback(url, bundleKey) {
    if (window.location.protocol === 'file:' && window.TAT_DATA && window.TAT_DATA[bundleKey]) {
      return window.TAT_DATA[bundleKey];
    }
    try {
      const resp = await fetch(url);
      if (resp.ok) return await resp.json();
    } catch (e) {}
    if (window.TAT_DATA && window.TAT_DATA[bundleKey]) {
      return window.TAT_DATA[bundleKey];
    }
    throw new Error(`Kunde inte ladda ${url}`);
  }

  async function laddaReglerBas() {
    if (reglerBas) return reglerBas;
    reglerBas = await laddaJsonMedFallback('data/regler_bas.json?v=12', 'regler_bas');
    return reglerBas;
  }

  function sattAktivBok(bokId) {
    const cfg = BOK_KONFIG[bokId] || BOK_KONFIG.bok1;
    aktivBokId = cfg.id;
    STORAGE_KEY = cfg.storageKey;
    STATE_KEY = cfg.stateKey;
    BOOKMARKS_KEY = cfg.bookmarksKey;
    diver = null;
    bokMeta = null;
    return cfg;
  }

  function hamtaAktivBokKonfig() {
    return BOK_KONFIG[aktivBokId] || BOK_KONFIG.bok1;
  }

  async function laddaBokMeta(force = false) {
    await laddaReglerBas();
    if (bokMeta && !force) return bokMeta;
    const cfg = hamtaAktivBokKonfig();
    bokMeta = await laddaJsonMedFallback(cfg.metaUrl, `${cfg.id}_meta`);
    return bokMeta;
  }

  function hamtaReglerBas() {
    return reglerBas;
  }

  function hamtaBokMeta() {
    return bokMeta;
  }

  function hamtaAspekt(id) {
    return reglerBas?.aspekter?.find(a => a.id === id) || null;
  }

  function hamtaTraitInfo(id) {
    return reglerBas?.traits?.find(t => t.id === id) || null;
  }

  function hamtaPersonlighetsdrag(nr) {
    return reglerBas?.personlighetsdrag?.find(p => p.nr === Number(nr)) || null;
  }

  function tarningsNivaEtikett(val) {
    const map = reglerBas?.system?.tarningsnivaer || {
      '1': 'Grundläggande (1T6)',
      '2': 'Vardaglig (2T6)',
      '3': 'God (3T6)',
      '4': 'Expert (4T6)'
    };
    return map[String(val)] || `${val}T6`;
  }

  function skapaDiver({ namn, utseende, aspektId, traits, personlighetsdragNr, importeradeMarken = [] }) {
    const aspekt = hamtaAspekt(aspektId) || reglerBas.aspekter[0];
    const dragLista = (personlighetsdragNr || [])
      .map(nr => hamtaPersonlighetsdrag(nr))
      .filter(Boolean);

    const startSarskilt = [
      'Ankarboj (ihopfälld)',
      'Baty-dräkt Mk VII (kamouflagekapsel)'
    ];
    const startUtrustning = ['Biometrisk kronometer'];

    (aspekt.start_utrustning || []).forEach(item => {
      const kat = bokMeta?.foremal_katalog?.[item]?.kategori || 'utrustning';
      if (kat === 'sarskilt') {
        if (!startSarskilt.includes(item)) startSarskilt.push(item);
      } else {
        if (!startUtrustning.includes(item) && startUtrustning.length < MAX_UTRUSTNING) {
          startUtrustning.push(item);
        }
      }
    });

    diver = {
      bokId: aktivBokId,
      namn: (namn || 'Edvard').trim(),
      utseende: (utseende || '').trim(),
      aspektId: aspekt.id,
      aspektNamn: aspekt.namn,
      aspektOrig: aspekt.orig,
      traits: { ...traits },
      personlighetsdrag: dragLista,
      fatigue: 0,
      luckKvar: reglerBas?.system?.luck_tarningar ?? 2,
      clumsyChaos: 0,
      tackmantel: 'Intakt',
      utrustning: startUtrustning,
      sarskilt: startSarskilt,
      ledtradar: [],
      dykloggsmarken: Array.from(new Set(importeradeMarken || [])),
      egnaAnteckningar: ''
    };

    spara();
    return diver;
  }

  function spara() {
    if (!diver) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(diver));
      const pill = document.getElementById('sid-spara-status');
      if (pill) {
        pill.textContent = 'Sparat lokalt';
        pill.classList.add('saved-pulse');
        setTimeout(() => pill.classList.remove('saved-pulse'), 600);
      }
    } catch (e) {
      console.warn('Kunde inte spara Resenär:', e);
    }
  }

  function laddaDiver() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      diver = JSON.parse(raw);
      return diver;
    } catch (e) {
      return null;
    }
  }

  function hamtaDiver() {
    return diver;
  }

  function rensa() {
    diver = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(STATE_KEY);
    } catch (e) {}
  }

  // ============================================================
  // REGELBERÄKNINGAR (EXAKT UR TIME AFTER TIME.DOCX)
  // ============================================================

  /**
   * Personlighetsbonusar stackar INTE (max +1 positiv bonus per mål).
   * Negativa modifikationer gäller som vanligt.
   */
  function hamtaPersonlighetsMod(target) {
    if (!diver || !Array.isArray(diver.personlighetsdrag)) return 0;
    let posMax = 0;
    let negSum = 0;
    for (const d of diver.personlighetsdrag) {
      if (d?.mod && d.mod.target === target) {
        if (d.mod.delta > 0) posMax = Math.max(posMax, d.mod.delta);
        if (d.mod.delta < 0) negSum += d.mod.delta;
      }
    }
    return Math.min(1, posMax) + negSum;
  }

  function hamtaMaxFatigue() {
    const bas = reglerBas?.system?.max_fatigue ?? 5;
    // Personlighetsdraget #95 Uthållig (−1 Fatigue) höjer utmattningströskeln med 1
    const mod = hamtaPersonlighetsMod('FATIGUE');
    return bas + (mod < 0 ? Math.abs(mod) : 0);
  }

  function arUtmattad() {
    if (!diver) return false;
    return (diver.fatigue || 0) >= hamtaMaxFatigue();
  }

  function hamtaEffektivaTarningar(traitId) {
    if (!diver) return 1;
    if (arUtmattad()) return 1; // Utmattad: alltid endast 1T6 oavsett grundvärde!
    return Math.max(1, Math.min(4, Number(diver.traits?.[traitId] || 1)));
  }

  function andraFatigue(delta) {
    if (!diver) return 0;
    const maxF = hamtaMaxFatigue();
    const fore = diver.fatigue || 0;
    diver.fatigue = Math.max(0, Math.min(maxF, fore + delta));
    spara();
    renderaDossier();
    return diver.fatigue - fore;
  }

  function anvandLuck(antal = 1) {
    if (!diver) return false;
    if ((diver.luckKvar || 0) < antal) return false;
    diver.luckKvar -= antal;
    spara();
    renderaDossier();
    return true;
  }

  function sattClumsyChaos(antal) {
    if (!diver) return;
    diver.clumsyChaos = Math.max(0, Math.min(2, Number(antal) || 0));
    spara();
    renderaDossier();
  }

  function sattTackmantel(status) {
    if (!diver || !status) return;
    diver.tackmantel = status;
    spara();
    renderaDossier();
  }

  // ============================================================
  // UTRUSTNING, LEDTRÅDAR & FÄRDLOGGSMÄRKEN
  // ============================================================

  function harForemal(namn) {
    if (!diver || !namn) return false;
    const low = namn.toLowerCase();
    return [...(diver.utrustning || []), ...(diver.sarskilt || [])]
      .some(x => x.toLowerCase() === low || x.toLowerCase().includes(low));
  }

  function laggTillForemal(namn) {
    if (!diver || !namn) return;
    const lista = Array.isArray(namn) ? namn : [namn];
    lista.forEach(item => {
      if (harForemal(item)) return;
      const kat = bokMeta?.foremal_katalog?.[item]?.kategori || 'utrustning';
      if (kat === 'sarskilt') {
        diver.sarskilt.push(item);
      } else if (diver.utrustning.length < MAX_UTRUSTNING) {
        diver.utrustning.push(item);
      } else {
        diver.sarskilt.push(item);
      }
    });
    spara();
    renderaDossier();
  }

  function taBortForemal(namn) {
    if (!diver || !namn) return;
    const lista = Array.isArray(namn) ? namn : [namn];
    lista.forEach(item => {
      const low = item.toLowerCase();
      diver.utrustning = diver.utrustning.filter(x => x.toLowerCase() !== low);
      diver.sarskilt = diver.sarskilt.filter(x => x.toLowerCase() !== low);
    });
    spara();
    renderaDossier();
  }

  function anvandForemal(namn) {
    if (!diver || !harForemal(namn)) return null;
    const info = bokMeta?.foremal_katalog?.[namn];
    if (!info?.anvand) return null;
    if (info.anvand === 'minska_fatigue') {
      if ((diver.fatigue || 0) <= 0) {
        return { ok: false, meddelande: 'Din Utmattning är redan 0 — spara detta till senare.' };
      }
      taBortForemal(namn);
      andraFatigue(-1);
      return { ok: true, meddelande: `Använde ${namn}: −1 Utmattning.` };
    }
    return null;
  }

  function harMarke(marke) {
    return Boolean(diver?.dykloggsmarken?.includes(marke));
  }

  function laggTillMarke(marke) {
    if (!diver || !marke) return false;
    const arr = Array.isArray(marke) ? marke : [marke];
    let nytt = false;
    arr.forEach(m => {
      if (!diver.dykloggsmarken.includes(m)) {
        diver.dykloggsmarken.push(m);
        nytt = true;
      }
    });
    if (nytt) {
      spara();
      renderaDossier();
    }
    return nytt;
  }

  function laggTillLedtrad(ledtrad) {
    if (!diver || !ledtrad) return false;
    const arr = Array.isArray(ledtrad) ? ledtrad : [ledtrad];
    let nytt = false;
    arr.forEach(l => {
      if (!diver.ledtradar.some(x => x.id === l.id)) {
        diver.ledtradar.push(l);
        nytt = true;
      }
    });
    if (nytt) {
      spara();
      renderaDossier();
    }
    return nytt;
  }

  function sparaAnteckningar(text) {
    if (!diver) return;
    diver.egnaAnteckningar = text || '';
    spara();
  }

  function uppfyllerKrav(krav) {
    if (!krav || !diver) return true;
    if (krav.aspekt) {
      const lista = Array.isArray(krav.aspekt) ? krav.aspekt : [krav.aspekt];
      if (!lista.includes(diver.aspektId)) return false;
    }
    if (krav.trait_min) {
      for (const [t, minV] of Object.entries(krav.trait_min)) {
        if ((diver.traits?.[t] || 0) < minV) return false;
      }
    }
    if (krav.foremal && !harForemal(krav.foremal)) return false;
    if (krav.marke && !harMarke(krav.marke)) return false;
    if (krav.ej_marke && harMarke(krav.ej_marke)) return false;
    if (krav.ej_utmattad && arUtmattad()) return false;
    return true;
  }

  // ============================================================
  // RENDERING AV RESENÄRSDOSSIER & MOBIL-HUD
  // ============================================================

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderaDossier() {
    if (!diver) return;
    const maxF = hamtaMaxFatigue();
    const utm = arUtmattad();
    const wpMod = hamtaPersonlighetsMod('WP');
    const wpStr = wpMod === 0 ? '2T6' : `2T6 ${wpMod > 0 ? '+' : '−'}${Math.abs(wpMod)}`;

    const setEl = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setEl('sid-namn', diver.namn);
    setEl('sid-aspekt', diver.aspektNamn);
    setEl('sid-wp', wpStr);
    setEl('sid-tackmantel', diver.tackmantel || 'Intakt');

    const tackEl = document.getElementById('sid-tackmantel');
    if (tackEl) {
      tackEl.dataset.state = (diver.tackmantel || 'Intakt').toLowerCase();
    }

    const utsEl = document.getElementById('sid-utseende');
    if (utsEl) {
      if (diver.utseende) {
        utsEl.textContent = diver.utseende;
        utsEl.style.display = 'block';
      } else {
        utsEl.style.display = 'none';
      }
    }

    // Fatigue-mätare (0–5 / 0–6)
    const fatNum = document.getElementById('fatigue-number');
    const fatTrack = document.getElementById('fatigue-track');
    const fatWarn = document.getElementById('fatigue-warning');
    if (fatNum) fatNum.textContent = `${diver.fatigue} / ${maxF}`;
    if (fatTrack) {
      let html = '';
      for (let i = 1; i <= maxF; i++) {
        const filled = i <= diver.fatigue;
        const crit = i === maxF && filled;
        html += `<span class="gauge-pip${filled ? ' filled' : ''}${crit ? ' critical' : ''}" aria-hidden="true"></span>`;
      }
      fatTrack.innerHTML = html;
    }
    if (fatWarn) {
      if (utm) {
        fatWarn.textContent = 'UTMATTAD — Alla slag slås med endast 1T6 tills du vilar i din egen tid!';
        fatWarn.className = 'fatigue-status exhausted';
      } else if (diver.fatigue === maxF - 1) {
        fatWarn.textContent = 'Kritisk belastning — en Viljestyrkeansträngning till gör dig Utmattad.';
        fatWarn.className = 'fatigue-status danger';
      } else {
        fatWarn.textContent = maxF > 5
          ? 'Uthållig (+1 gräns) · Varje WP-försök ger +1 Utmattning.'
          : 'Varje Viljestyrkeförsök ger +1 Utmattning (5 = Utmattad).';
        fatWarn.className = 'fatigue-status';
      }
    }

    // Clumsy / Kaostärning-indikator
    const clumsyBox = document.getElementById('sid-clumsy-box');
    if (clumsyBox) {
      if (diver.clumsyChaos > 0) {
        clumsyBox.style.display = 'flex';
        clumsyBox.innerHTML = `<span class="chaos-dot"></span><span><strong>Obalans (Clumsy):</strong> +${diver.clumsyChaos} Kaostärning på nästa slag</span>`;
      } else {
        clumsyBox.style.display = 'none';
      }
    }

    // 2D Luck
    const luckEl = document.getElementById('sid-luck-pips');
    if (luckEl) {
      const totLuck = reglerBas?.system?.luck_tarningar ?? 2;
      let html = '';
      for (let i = 1; i <= totLuck; i++) {
        const aktiv = i <= (diver.luckKvar || 0);
        html += `<span class="luck-die-token${aktiv ? ' available' : ' spent'}" title="${aktiv ? 'Tillgänglig Tur-tärning (1T6)' : 'Förbrukad för denna nedstigning'}">T6</span>`;
      }
      luckEl.innerHTML = html;
    }

    // 8 Traits-lista
    const traitList = document.getElementById('sid-traits-lista');
    if (traitList && reglerBas?.traits) {
      traitList.innerHTML = reglerBas.traits.map(t => {
        const val = diver.traits[t.id] || 1;
        const mod = hamtaPersonlighetsMod(t.id);
        const modBadge = mod !== 0
          ? `<span class="trait-mod-pill ${mod > 0 ? 'pos' : 'neg'}">${mod > 0 ? '+' : '−'}${Math.abs(mod)}</span>`
          : '';
        const effStr = utm ? '1T6*' : `${val}T6`;
        let pips = '';
        for (let p = 1; p <= 4; p++) {
          pips += `<span class="t-pip${p <= val ? ' on' : ''}${utm && p > 1 ? ' muted' : ''}"></span>`;
        }
        return `
          <div class="trait-row" title="${esc(t.namn)} (${esc(t.orig)}): ${esc(t.beskrivning)}">
            <span class="trait-code">${t.id}</span>
            <span class="trait-name">${esc(t.namn)}</span>
            <span class="trait-pips">${pips}</span>
            <span class="trait-dice-val${utm ? ' exhausted' : ''}">${effStr}</span>
            ${modBadge}
          </div>
        `;
      }).join('');
    }

    // Personlighetsdrag
    const dragEl = document.getElementById('sid-drag-lista');
    if (dragEl) {
      if (diver.personlighetsdrag?.length) {
        dragEl.innerHTML = diver.personlighetsdrag.map(d => `
          <span class="drag-pill${d.mod ? (d.mod.delta > 0 ? ' pos' : ' neg') : ''}">
            #${d.nr} ${esc(d.namn)}${d.mod ? ` <em>(${esc(d.mod.label)})</em>` : ''}
          </span>
        `).join('');
      } else {
        dragEl.innerHTML = '<span class="muted-note">Inga personlighetsdrag valda</span>';
      }
    }

    // Utrustning & Särskilda föremål
    const renderItems = (elId, arr, allowUse) => {
      const el = document.getElementById(elId);
      if (!el) return;
      if (!arr || arr.length === 0) {
        el.innerHTML = '<div class="inventory-empty">Inget buret</div>';
        return;
      }
      el.innerHTML = arr.map(item => {
        const meta = bokMeta?.foremal_katalog?.[item];
        const tip = meta?.info ? ` title="${esc(meta.info)}"` : '';
        const useBtn = (allowUse && meta?.anvand)
          ? `<button type="button" class="btn-use-item" data-use-item="${esc(item)}">Använd</button>`
          : '';
        return `<div class="inventory-item"${tip}><span>${esc(item)}</span>${useBtn}</div>`;
      }).join('');

      if (allowUse) {
        el.querySelectorAll('[data-use-item]').forEach(btn => {
          btn.addEventListener('click', () => {
            const res = anvandForemal(btn.dataset.useItem);
            if (res && window.Spelbok?.visaToast) {
              window.Spelbok.visaToast(res.meddelande, res.ok ? 'teal' : 'warn');
            }
          });
        });
      }
    };

    const utrCount = document.getElementById('utr-count');
    if (utrCount) utrCount.textContent = `${diver.utrustning.length} / ${MAX_UTRUSTNING}`;
    renderItems('inv-lista', diver.utrustning, true);
    renderItems('sarskilt-lista', diver.sarskilt, false);

    // Färdloggsmärken
    const markEl = document.getElementById('sid-marken');
    if (markEl) {
      if (!diver.dykloggsmarken?.length) {
        markEl.innerHTML = '<div class="inventory-empty">Inga krusningsmärken ännu</div>';
      } else {
        markEl.innerHTML = diver.dykloggsmarken.map(m => {
          const desc = bokMeta?.dykloggsmarken?.[m] || '';
          return `<div class="mark-pill" title="${esc(desc)}">${esc(m.replace(/_/g, ' '))}</div>`;
        }).join('');
      }
    }

    // Ledtråds-badge
    const badge = document.getElementById('badge-ledtradar');
    if (badge) badge.textContent = String(diver.ledtradar?.length || 0);

    // Mobil-HUD
    setEl('mob-fatigue', `Utm ${diver.fatigue}/${maxF}`);
    setEl('mob-luck', `Tur ${diver.luckKvar}T`);
    const mobFat = document.getElementById('mob-fatigue');
    if (mobFat) mobFat.classList.toggle('is-danger', utm || diver.fatigue >= maxF - 1);
    const mobClumsy = document.getElementById('mob-clumsy');
    if (mobClumsy) mobClumsy.style.display = diver.clumsyChaos > 0 ? 'inline-flex' : 'none';
  }

  function hamtaSparadBokData(bokId) {
    try {
      const raw = localStorage.getItem(`tat_${bokId}_diver`);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  return {
    laddaReglerBas,
    laddaBokMeta,
    sattAktivBok,
    hamtaAktivBokKonfig,
    hamtaSparadBokData,
    hamtaReglerBas,
    hamtaBokMeta,
    hamtaAspekt,
    hamtaTraitInfo,
    hamtaPersonlighetsdrag,
    tarningsNivaEtikett,
    skapaDiver,
    spara,
    laddaDiver,
    hamtaDiver,
    rensa,
    hamtaPersonlighetsMod,
    hamtaMaxFatigue,
    arUtmattad,
    hamtaEffektivaTarningar,
    andraFatigue,
    anvandLuck,
    sattClumsyChaos,
    sattTackmantel,
    harForemal,
    laggTillForemal,
    taBortForemal,
    anvandForemal,
    harMarke,
    laggTillMarke,
    laggTillLedtrad,
    sparaAnteckningar,
    uppfyllerKrav,
    renderaDossier
  };
})();
