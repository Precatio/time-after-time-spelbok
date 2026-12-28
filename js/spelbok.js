/**
 * spelbok.js
 * Huvudmotor för TIME AFTER TIME — Interaktiv tidsresespelbok.
 * Hanterar seriehylla, prolog, Resenärsskapare (11 Aspekter, 20p/8 Traits, 99 Drag),
 * paragrafnavigering, interaktiva tärningsutmaningar, tidskarta, fältbok,
 * bokmärken/sparfil och modernt ljust/mörkt tema.
 */

const Spelbok = (() => {

  let aktivBokId = 'bok1';
  let reglerBas = null;
  let bokMeta = null;
  let allaParagrafer = [];
  let aktuellParagraf = null;
  let spelState = { paragrafId: 1, besokta: [] };

  // Skaparvy-state
  let valdAspektId = 'historiker';
  let traitPoang = {};
  let valdaDragNr = [];
  let importeradeMarken = [];

  const UNLOCK_KEY = 'tat_avklarade_bocker';
  const ADMIN_KEY = 'tat_admin_mode';
  const THEME_KEY = 'tat_color_scheme';

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatInline(text) {
    return esc(text)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  function visaToast(msg, typ = 'teal') {
    const el = document.getElementById('toast-global');
    if (!el) return;
    el.textContent = msg;
    el.className = `toast show ${typ}`;
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.className = 'toast'; }, 3400);
  }

  // ============================================================
  // MODERN DARK MODE TOGGLE (color-scheme meta + revert-to-system)
  // ============================================================
  function getSystemScheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function getRenderedScheme() {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === 'light' || stored === 'dark') return stored;
    } catch (e) { }
    return getSystemScheme();
  }

  function applyThemeMeta(storedVal) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = (storedVal === 'light' || storedVal === 'dark') ? storedVal : 'light dark';
    uppdateraTemaKnappar();
  }

  function toggleTheme() {
    const current = getRenderedScheme();
    const target = current === 'dark' ? 'light' : 'dark';
    const sys = getSystemScheme();
    try {
      if (target === sys) {
        localStorage.removeItem(THEME_KEY);
        applyThemeMeta(null);
        visaToast(`Läsläge: Följer systemet (${target === 'dark' ? 'Mörkt djuphavsläge' : 'Ljust arkiv'})`, 'teal');
      } else {
        localStorage.setItem(THEME_KEY, target);
        applyThemeMeta(target);
        visaToast(`Läsläge: ${target === 'dark' ? 'Mörkt djuphavsläge' : 'Ljust arkiv'}`, 'teal');
      }
    } catch (e) {
      applyThemeMeta(target);
    }
  }

  function uppdateraTemaKnappar() {
    const cur = getRenderedScheme();
    const label = cur === 'dark' ? '☀ Ljust arkiv' : '☾ Djuphavsläge';
    ['btn-theme-toggle-home', 'btn-theme-toggle-sid'].forEach(id => {
      const b = document.getElementById(id);
      if (b) b.textContent = label;
    });
  }

  // ============================================================
  // SAFARI FALLBACK FÖR <dialog closedby="any">
  // ============================================================
  function initDialogFallbacks() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    document.querySelectorAll('dialog[closedby="any"]').forEach(dialog => {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside = (
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width
        );
        if (!inside) dialog.close();
      });
    });
  }

  // ============================================================
  // ADMIN-LÄGE & UPPLÅSNING
  // ============================================================
  function hamtaAvklaradeBocker() {
    try {
      const raw = localStorage.getItem(UNLOCK_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) { }
    return [];
  }

  function markeraBokAvklarad(bokId) {
    const arr = hamtaAvklaradeBocker();
    if (!arr.includes(bokId)) {
      arr.push(bokId);
      localStorage.setItem(UNLOCK_KEY, JSON.stringify(arr));
      return true;
    }
    return false;
  }

  function arAdminLage() {
    try { return localStorage.getItem(ADMIN_KEY) === '1'; } catch (e) { return false; }
  }

  function sattAdminLage(aktiv, visaNotis = true) {
    try {
      if (aktiv) localStorage.setItem(ADMIN_KEY, '1');
      else localStorage.removeItem(ADMIN_KEY);
    } catch (e) { }
    renderaBokhylla();
    if (visaNotis) {
      visaToast(aktiv ? 'Admin-läge aktiverat — alla sex nedstigningar är synliga.' : 'Admin-läge avstängt.', 'brass');
    }
  }

  function initAdminLage() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('admin') === '1') localStorage.setItem(ADMIN_KEY, '1');
      else if (params.get('admin') === '0') localStorage.removeItem(ADMIN_KEY);
    } catch (e) { }

    const titel = document.querySelector('#page-titel .title-main');
    if (titel) {
      let klick = 0;
      let timer = null;
      titel.style.cursor = 'pointer';
      titel.addEventListener('click', () => {
        klick += 1;
        clearTimeout(timer);
        if (klick >= 3) {
          klick = 0;
          sattAdminLage(!arAdminLage(), true);
        } else {
          timer = setTimeout(() => { klick = 0; }, 900);
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (!e.shiftKey || e.key.toLowerCase() !== 'a') return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (!document.getElementById('page-titel')?.classList.contains('active')) return;
      e.preventDefault();
      sattAdminLage(!arAdminLage(), true);
    });
  }

  function hamtaSparadBokInfo(bokId) {
    try {
      const dRaw = localStorage.getItem(`tat_${bokId}_diver`);
      const sRaw = localStorage.getItem(`tat_${bokId}_state`);
      if (!dRaw || !sRaw) return null;
      const d = JSON.parse(dRaw);
      const s = JSON.parse(sRaw);
      if (d && s && s.paragrafId) return { namn: d.namn, aspekt: d.aspektNamn, paragrafId: s.paragrafId };
    } catch (e) { }
    return null;
  }

  function arBokUpplast(bok) {
    if (arAdminLage()) return true;
    if (!bok.spelbar) return false;
    if (!bok.kraver) return true;
    return hamtaAvklaradeBocker().includes(bok.kraver);
  }

  let aktivCykel = 1;

  const BOK_ACCENTER = {
    bok1: '#d6a856',
    bok2: '#d89f4c',
    bok3: '#c9584a',
    bok4: '#cf7e4e',
    bok5: '#4be098',
    bok6: '#36e2e0',
    bok7: '#5ce8e5',
    bok8: '#9adcf2',
    bok9: '#f0d290'
  };

  function hamtaBockerForCykel(cykel = aktivCykel) {
    return (reglerBas?.serie_bocker || []).filter(b => (b.cykel || 1) === cykel);
  }

  function renderaBokhylla() {
    const grid = document.getElementById('book-shelf-grid');
    if (!grid || !reglerBas?.serie_bocker) return;
    const avklarade = hamtaAvklaradeBocker();
    const admin = arAdminLage();
    const bocker = hamtaBockerForCykel(aktivCykel);

    // Synka cykel-flikar
    document.querySelectorAll('.cycle-tab-btn').forEach(btn => {
      const isAct = Number(btn.dataset.cycle) === aktivCykel;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

    // Rendera seriens interaktiva tidslinje i headern
    const timeline = document.getElementById('series-timeline-bar');
    if (timeline) {
      timeline.style.setProperty('--timeline-cols', String(bocker.length));
      timeline.innerHTML = bocker.map((bok, idx) => {
        const upplast = arBokUpplast(bok);
        const klar = avklarade.includes(bok.id);
        const sparad = (upplast && bok.spelbar) ? hamtaSparadBokInfo(bok.id) : null;
        const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'][idx] || String(idx + 1);
        const kortEpok = bok.id === 'bok6' ? 'PELAGOS' : String(bok.epok || '').split('·')[0].trim();
        const statusCls = klar ? 'is-done' : (sparad ? 'is-active' : (upplast && bok.spelbar ? 'is-open' : 'is-locked'));
        const accent = BOK_ACCENTER[bok.id] || '#36e2e0';
        return `
          <button type="button" class="timeline-node ${statusCls}" data-timeline-bok="${bok.id}" style="--node-accent:${accent}" title="${esc(bok.nummer)}: ${esc(bok.titel)} (${esc(bok.epok)})">
            <span class="timeline-dot" aria-hidden="true"></span>
            <span class="timeline-roman">${roman}</span>
            <span class="timeline-year">${esc(kortEpok)}</span>
          </button>
        `;
      }).join('');
      timeline.querySelectorAll('[data-timeline-bok]').forEach(btn => {
        btn.addEventListener('click', () => {
          const card = grid.querySelector(`[data-bok-card="${btn.dataset.timelineBok}"]`);
          const primary = card?.querySelector('[data-cover-continue], [data-cover-open], [data-cover-preview]');
          primary?.click();
        });
      });
    }

    let adminBar = document.getElementById('admin-mode-bar');
    if (admin) {
      if (!adminBar) {
        adminBar = document.createElement('div');
        adminBar.id = 'admin-mode-bar';
        adminBar.className = 'admin-mode-bar';
        grid.parentElement?.insertBefore(adminBar, grid);
      }
      adminBar.innerHTML = `
        <span>◎ <strong>Admin-läge aktivt</strong> &middot; Författarvy för samtliga böcker i Cykel I &amp; II.</span>
        <button type="button" class="btn btn-sm" id="btn-stang-admin">Stäng av admin-läge</button>
      `;
      adminBar.querySelector('#btn-stang-admin')?.addEventListener('click', () => sattAdminLage(false, true));
    } else if (adminBar) {
      adminBar.remove();
    }

    grid.innerHTML = bocker.map(bok => {
      const upplast = arBokUpplast(bok);
      const klar = avklarade.includes(bok.id);
      const sparad = (upplast && bok.spelbar) ? hamtaSparadBokInfo(bok.id) : null;
      const accent = BOK_ACCENTER[bok.id] || '#36e2e0';

      let ribbon = '';
      if (klar) ribbon = '<span class="cover-status-ribbon done">✓ Förseglad</span>';
      else if (sparad) ribbon = `<span class="cover-status-ribbon">§ ${sparad.paragrafId}</span>`;
      else if (!bok.spelbar) ribbon = '<span class="cover-status-ribbon locked-pill">Kommande</span>';
      else if (!upplast) ribbon = '<span class="cover-status-ribbon locked-pill">Låst</span>';
      else ribbon = '<span class="cover-status-ribbon">Redo</span>';

      let actions = '';
      if (upplast && bok.spelbar) {
        actions = `
          <footer class="cover-actions">
            ${sparad
            ? `<button type="button" class="btn btn-primary" data-cover-continue="${bok.id}">› Fortsätt som ${esc(sparad.namn)}</button>
                 <button type="button" class="btn btn-sm" data-cover-open="${bok.id}">◎ Ny nedstigning</button>`
            : `<button type="button" class="btn btn-primary" data-cover-open="${bok.id}">◎ Starta ${esc(bok.nummer)}</button>
                 <button type="button" class="btn btn-sm btn-ghost" data-cover-import="${bok.id}">⇪ Läs in sparfil (.json)</button>`}
          </footer>
        `;
      } else {
        actions = `
          <footer class="cover-actions">
            <button type="button" class="btn btn-sm" data-cover-preview="${bok.id}">◎ Granska ${esc(bok.nummer)}</button>
            <div class="cover-locked-note">${esc(bok.spelbar ? `Låses upp efter ${bok.kraverNamn}` : `Kommande del · ${bok.epok}`)}</div>
          </footer>
        `;
      }

      return `
        <article class="book-cover-card ${upplast && bok.spelbar ? 'unlocked' : 'upcoming'}" data-bok-card="${bok.id}" style="--book-accent:${accent}" tabindex="0" role="group" aria-label="${esc(bok.nummer)}: ${esc(bok.titel)}">
          <div class="cover-top-band">
            <span class="cover-roman">${esc(bok.nummer)}</span>
            <span class="cover-series">${esc(bok.djup)}</span>
          </div>
          <div class="cover-art-frame">
            <img src="${esc(bok.omslag)}" alt="Grafiskt omslag till ${esc(bok.nummer)}: ${esc(bok.titel)}" loading="lazy">
            ${ribbon}
          </div>
          <hgroup class="cover-heading-group">
            <h2 class="cover-title">${esc(bok.titel)}</h2>
            <p class="cover-realm">${esc(bok.epok)}</p>
          </hgroup>
          <p class="cover-meta">${esc(bok.meta)}</p>
          ${actions}
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-cover-open]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await valjBok(btn.dataset.coverOpen);
        visaProlog(false);
      });
    });

    grid.querySelectorAll('[data-cover-continue]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await valjBok(btn.dataset.coverContinue);
        const d = DiverManager.laddaDiver();
        const s = laddaSpelState();
        if (d && s) {
          spelState = s;
          visaSida('spel');
          gaTillParagraf(s.paragrafId, false);
        } else {
          visaProlog(false);
        }
      });
    });

    grid.querySelectorAll('[data-cover-preview]').forEach(btn => {
      btn.addEventListener('click', () => {
        oppnaBokPreview(btn.dataset.coverPreview);
      });
    });

    grid.querySelectorAll('[data-cover-import]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await valjBok(btn.dataset.coverImport);
        document.getElementById('input-importera-sparfil')?.click();
      });
    });

    // Gör hela bokkortet klickbart precis som i Altrond!
    grid.querySelectorAll('.book-cover-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const primary = card.querySelector('[data-cover-continue], [data-cover-open], [data-cover-preview]');
        primary?.click();
      });
      card.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest('button')) return;
        e.preventDefault();
        const primary = card.querySelector('[data-cover-continue], [data-cover-open], [data-cover-preview]');
        primary?.click();
      });
    });
  }

  function oppnaBokPreview(bokId) {
    const b = reglerBas?.serie_bocker?.find(x => x.id === bokId);
    if (!b) return;
    const dlg = document.getElementById('dialog-bok-preview');
    if (!dlg) return;
    document.getElementById('preview-eyebrow').textContent = `TIME AFTER TIME · ${b.nummer} · ${b.djup}`;
    document.getElementById('preview-titel').textContent = b.titel;
    document.getElementById('preview-epok').textContent = b.epok;
    const img = document.getElementById('preview-omslag');
    if (img) {
      img.src = b.omslag;
      img.alt = `Omslag till ${b.nummer}: ${b.titel}`;
    }
    document.getElementById('preview-sammanfattning').textContent = b.sammanfattning || '';
    document.getElementById('preview-uppdrag').textContent = b.uppdrag || b.sammanfattning || '';
    const aspEl = document.getElementById('preview-aspekter');
    if (aspEl) {
      aspEl.innerHTML = (b.nyckelaspekter || []).map(a => `<span class="drag-pill">${esc(a)}</span>`).join('');
    }
    const statusEl = document.getElementById('preview-status');
    if (statusEl) {
      statusEl.textContent = b.spelbar
        ? 'Spelbar nu!'
        : `Planerad kommande utgåva i serien — kopplas till ditt Färdloggskort från ${b.kraverNamn || 'tidigare nedstigningar'}.`;
    }
    dlg.showModal();
  }

  // ============================================================
  // INIT & BOKLADDNING
  // ============================================================
  async function init() {
    reglerBas = await DiverManager.laddaReglerBas();
    initDialogFallbacks();
    initAdminLage();
    uppdateraTemaKnappar();
    bindaGlobalaKnappar();

    window.addEventListener('storage', (e) => {
      if (e.key === THEME_KEY) applyThemeMeta(e.newValue);
    });

    await valjBok('bok1');
    renderaBokhylla();
    visaSida('titel');
  }

  async function valjBok(bokId) {
    aktivBokId = bokId || 'bok1';
    DiverManager.sattAktivBok(aktivBokId);
    bokMeta = await DiverManager.laddaBokMeta(true);
    const cfg = DiverManager.hamtaAktivBokKonfig();
    const bundleKey = `${cfg.id}_paragrafer`;
    let data = null;
    if (window.location.protocol === 'file:' && window.TAT_DATA && window.TAT_DATA[bundleKey]) {
      data = window.TAT_DATA[bundleKey];
    } else {
      try {
        const resp = await fetch(cfg.paragraferUrl);
        if (resp.ok) data = await resp.json();
      } catch (e) { }
      if (!data && window.TAT_DATA && window.TAT_DATA[bundleKey]) {
        data = window.TAT_DATA[bundleKey];
      }
    }
    allaParagrafer = data?.paragrafer || [];
    uppdateraPrologUI();
  }

  function uppdateraPrologUI() {
    if (!bokMeta?.prolog) return;
    const p = bokMeta.prolog;
    document.title = `TIME AFTER TIME · ${bokMeta.bok.nummer}: ${bokMeta.bok.titel}`;
    document.getElementById('prolog-eyebrow').textContent = p.eyebrow;
    document.getElementById('prolog-title').textContent = p.titel;
    document.getElementById('prolog-subtitle').textContent = p.undertitel;
    document.getElementById('prolog-body').innerHTML = p.stycken.map(s => `<p>${formatInline(s)}</p>`).join('');
  }

  // ============================================================
  // NAVIGERING
  // ============================================================
  function visaSida(sidId) {
    stangMobilTavla();
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${sidId}`)?.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function visaProlog(franSpel = false) {
    uppdateraPrologUI();
    document.getElementById('btn-prolog-tillbaka').style.display = franSpel ? 'inline-flex' : 'none';
    document.getElementById('btn-prolog-vidare').style.display = franSpel ? 'none' : 'inline-flex';
    visaSida('prolog');
  }

  // ============================================================
  // RESENÄRSSKAPARE (11 ASPEKTER, 20 POÄNG / 8 TRAITS, 99 DRAG)
  // ============================================================
  function visaDykarskapare() {
    if (!reglerBas || !bokMeta) return;
    visaSida('karaktar');

    document.getElementById('karaktar-eyebrow').textContent = `Ankarstationen Pelagos · ${bokMeta.bok.nummer}: ${bokMeta.bok.epok}`;

    // Namnförslag
    const namnInput = document.getElementById('input-namn');
    const namnChips = document.getElementById('namn-chips');
    namnInput.value = bokMeta.namnforslag[0] || 'Edvard';
    namnChips.innerHTML = bokMeta.namnforslag.map(n =>
      `<button type="button" class="chip-btn" data-namn="${esc(n)}">${esc(n)}</button>`
    ).join('');
    namnChips.querySelectorAll('.chip-btn').forEach(b => {
      b.addEventListener('click', () => { namnInput.value = b.dataset.namn; });
    });

    // Utseendeförslag
    const utsInput = document.getElementById('input-utseende');
    const utsChips = document.getElementById('utseende-chips');
    utsInput.value = '';
    utsChips.innerHTML = (bokMeta.utseende_forslag || []).map(txt =>
      `<button type="button" class="mini-chip">${esc(txt)}</button>`
    ).join('');
    utsChips.querySelectorAll('.mini-chip').forEach(b => {
      b.addEventListener('click', () => { utsInput.value = b.textContent; });
    });

    // Standardaspekt & poängmall
    valdAspektId = 'historiker';
    laddaAspektMall(valdAspektId);
    valdaDragNr = [];
    importeradeMarken = [];

    const startBtn = document.getElementById('btn-starta-spel');
    if (startBtn && bokMeta?.bok) {
      startBtn.textContent = `◎ Inled nedstigningen (${bokMeta.bok.epok})`;
    }

    renderaAspekter();
    renderaTraitsAllokator();
    renderaPersonlighetsdrag();
    renderaImportPanel();
    uppdateraSkaparSammanfattning();
  }

  function renderaImportPanel() {
    const sec = document.getElementById('bok-import-section');
    if (!sec) return;
    const lista = bokMeta?.import_marken || bokMeta?.bok1_import_marken;
    if (!lista || !lista.length) {
      sec.style.display = 'none';
      importeradeMarken = [];
      return;
    }
    const prevId = bokMeta?.prev_bok_id || 'bok1';
    const prevNamn = bokMeta?.prev_bok_namn || 'Nedstigning I';
    sec.style.display = 'block';
    const rubrikEl = document.getElementById('bok-import-rubrik');
    const hintEl = document.getElementById('bok-import-hint');
    if (rubrikEl) rubrikEl.textContent = `4b. Färdloggskort från ${prevNamn} (Valfritt)`;
    if (hintEl) hintEl.textContent = `Dina upptäckter från ${prevNamn} lever vidare i Pelagos arkiv och i ${bokMeta.bok.epok}. Hämta dem direkt från din sparade ${prevNamn}, klistra in ditt Färdloggskort eller markera manuellt.`;

    const checksEl = document.getElementById('bok-import-checks');
    const autoBtn = document.getElementById('btn-auto-import-prev');
    const prevSaved = DiverManager.hamtaSparadBokData(prevId);

    if (autoBtn) {
      if (prevSaved && Array.isArray(prevSaved.dykloggsmarken) && prevSaved.dykloggsmarken.length > 0) {
        autoBtn.style.display = 'inline-flex';
        autoBtn.textContent = `◎ Hämta Färdloggsmärken från ${prevSaved.namn} (${prevNamn})`;
        autoBtn.onclick = () => {
          const kanda = new Set(lista.map(m => m.id));
          importeradeMarken = prevSaved.dykloggsmarken.filter(m => kanda.has(m));
          synkaImportCheckboxar();
          visaToast(`Hämtade ${importeradeMarken.length} Färdloggsmärken från ${prevNamn}!`, 'teal');
        };
      } else {
        autoBtn.style.display = 'none';
      }
    }

    if (checksEl) {
      checksEl.innerHTML = lista.map(m => `
        <label class="import-check-card">
          <input type="checkbox" value="${esc(m.id)}">
          <div>
            <strong>${esc(m.namn)}</strong>
            <span>${esc(m.effekt)}</span>
          </div>
        </label>
      `).join('');
      checksEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', () => {
          if (cb.checked) {
            if (!importeradeMarken.includes(cb.value)) importeradeMarken.push(cb.value);
          } else {
            importeradeMarken = importeradeMarken.filter(x => x !== cb.value);
          }
        });
      });
    }

    const parseBtn = document.getElementById('btn-parse-import-kort');
    const pasteIn = document.getElementById('input-import-kort');
    if (parseBtn && pasteIn) {
      pasteIn.value = '';
      pasteIn.placeholder = `Klistra in kopierat Färdloggskort från ${prevNamn} (valfritt)...`;
      parseBtn.onclick = () => {
        const txt = (pasteIn.value || '').toUpperCase();
        const kanda = lista.map(m => m.id);
        const funna = kanda.filter(id => txt.includes(id.toUpperCase()));
        if (!funna.length) {
          visaToast('Hittade inga överförbara Färdloggsmärken i texten.', 'danger');
          return;
        }
        importeradeMarken = Array.from(new Set([...importeradeMarken, ...funna]));
        synkaImportCheckboxar();
        visaToast(`Läste in ${funna.length} Färdloggsmärken från Färdloggskortet!`, 'teal');
      };
    }
  }

  function synkaImportCheckboxar() {
    document.querySelectorAll('#bok-import-checks input[type="checkbox"]').forEach(cb => {
      cb.checked = importeradeMarken.includes(cb.value);
    });
  }

  function laddaAspektMall(aspektId) {
    const a = DiverManager.hamtaAspekt(aspektId);
    if (!a) return;
    traitPoang = { ...a.preset };
  }

  function renderaAspekter() {
    const grid = document.getElementById('aspect-grid');
    const detail = document.getElementById('aspect-detail-box');
    if (!grid) return;

    grid.innerHTML = reglerBas.aspekter.map(a => {
      const topTraits = Object.entries(a.preset)
        .filter(([, v]) => v >= 3)
        .sort((x, y) => y[1] - x[1])
        .map(([k, v]) => `${k} ${v}`)
        .join(' · ');
      return `
        <button type="button" class="aspect-card${a.id === valdAspektId ? ' selected' : ''}" data-aspekt="${a.id}">
          <div class="aspect-card-name">${esc(a.namn)}</div>
          <div class="aspect-card-orig">${esc(a.orig)}</div>
          <div class="aspect-card-top-traits">${esc(topTraits)}</div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-aspekt]').forEach(btn => {
      btn.addEventListener('click', () => {
        valdAspektId = btn.dataset.aspekt;
        laddaAspektMall(valdAspektId);
        renderaAspekter();
        renderaTraitsAllokator();
      });
    });

    const aktiv = DiverManager.hamtaAspekt(valdAspektId);
    if (detail && aktiv) {
      detail.innerHTML = `
        <blockquote>${esc(aktiv.citat)}</blockquote>
        <p>${esc(aktiv.beskrivning)}</p>
        <div class="aspect-gear-line"><strong>Startutrustning:</strong> ${esc(aktiv.start_utrustning.join(' · '))}</div>
      `;
    }
  }

  function summaTraitPoang() {
    return Object.values(traitPoang).reduce((a, b) => a + b, 0);
  }

  function renderaTraitsAllokator() {
    const grid = document.getElementById('trait-allocator-grid');
    const badge = document.getElementById('trait-points-badge');
    const startBtn = document.getElementById('btn-starta-spel');
    if (!grid) return;

    const tot = summaTraitPoang();
    const maxTot = reglerBas.system.poang_totalt || 20;
    const kvar = maxTot - tot;

    if (badge) {
      badge.textContent = kvar === 0 ? `${tot} / ${maxTot} · Redo` : `${tot} / ${maxTot} (${kvar > 0 ? `+${kvar} kvar` : `${Math.abs(kvar)} för mycket`})`;
      badge.className = `count-badge ${kvar === 0 ? 'valid' : 'invalid'}`;
    }
    if (startBtn) startBtn.disabled = kvar !== 0;

    grid.innerHTML = reglerBas.traits.map(t => {
      const val = traitPoang[t.id] || 1;
      return `
        <div class="trait-alloc-card">
          <div class="trait-alloc-top">
            <div class="trait-alloc-title">
              <span class="trait-alloc-code">${t.id}</span>
              <span class="trait-alloc-name">${esc(t.namn)}</span>
            </div>
            <div class="trait-stepper">
              <button type="button" class="step-btn" data-dec="${t.id}" ${val <= 1 ? 'disabled' : ''} aria-label="Minska ${esc(t.namn)}">−</button>
              <span class="step-val">${val}T6</span>
              <button type="button" class="step-btn" data-inc="${t.id}" ${(val >= 4 || kvar <= 0) ? 'disabled' : ''} aria-label="Öka ${esc(t.namn)}">+</button>
            </div>
          </div>
          <div class="trait-alloc-level">${esc(DiverManager.tarningsNivaEtikett(val))}</div>
          <div class="trait-alloc-desc">${esc(t.beskrivning)}</div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-dec]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.dec;
        if (traitPoang[id] > 1) {
          traitPoang[id] -= 1;
          renderaTraitsAllokator();
        }
      });
    });

    grid.querySelectorAll('[data-inc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.inc;
        if (traitPoang[id] < 4 && summaTraitPoang() < maxTot) {
          traitPoang[id] += 1;
          renderaTraitsAllokator();
        }
      });
    });
  }

  function renderaPersonlighetsdrag() {
    const grid = document.getElementById('personality-grid');
    const bar = document.getElementById('selected-drags-bar');
    const badge = document.getElementById('drag-count-badge');
    const sok = (document.getElementById('input-drag-sok')?.value || '').trim().toLowerCase();
    const endastMod = Boolean(document.getElementById('chk-endast-mod')?.checked);
    if (!grid) return;

    if (badge) badge.textContent = `${valdaDragNr.length} / 2 valda`;

    if (bar) {
      if (valdaDragNr.length === 0) {
        bar.innerHTML = '<span class="muted-note">Inga personlighetsdrag valda ännu — klicka på upp till 2 nedan eller slumpa fram dem.</span>';
      } else {
        bar.innerHTML = valdaDragNr.map(nr => {
          const d = DiverManager.hamtaPersonlighetsdrag(nr);
          if (!d) return '';
          return `
            <span class="drag-pill${d.mod ? (d.mod.delta > 0 ? ' pos' : ' neg') : ''}">
              #${d.nr} ${esc(d.namn)}${d.mod ? ` (${esc(d.mod.label)})` : ''}
            </span>
          `;
        }).join('');
      }
    }

    const filtrerade = reglerBas.personlighetsdrag.filter(d => {
      if (endastMod && !d.mod) return false;
      if (sok) {
        const matchNamn = d.namn.toLowerCase().includes(sok);
        const matchNr = String(d.nr) === sok;
        const matchMod = d.mod?.label?.toLowerCase().includes(sok);
        return matchNamn || matchNr || matchMod;
      }
      return true;
    });

    grid.innerHTML = filtrerade.map(d => {
      const vald = valdaDragNr.includes(d.nr);
      const modHtml = d.mod ? `<span class="p-mod${d.mod.delta < 0 ? ' neg' : ''}">${esc(d.mod.label)}</span>` : '';
      return `
        <button type="button" class="personality-chip${vald ? ' selected' : ''}${d.mod ? ' has-mod' : ''}" data-drag-nr="${d.nr}">
          <span class="p-nr">#${d.nr}</span>
          <span>${esc(d.namn)}</span>
          ${modHtml}
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-drag-nr]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nr = Number(btn.dataset.dragNr);
        if (valdaDragNr.includes(nr)) {
          valdaDragNr = valdaDragNr.filter(x => x !== nr);
        } else if (valdaDragNr.length < 2) {
          valdaDragNr.push(nr);
        } else {
          visaToast('Du kan välja högst 2 personlighetsdrag. Avmarkera ett först.', 'brass');
          return;
        }
        renderaPersonlighetsdrag();
        uppdateraSkaparSammanfattning();
      });
    });
  }

  function uppdateraSkaparSammanfattning() {
    const valda = valdaDragNr.map(nr => DiverManager.hamtaPersonlighetsdrag(nr)).filter(Boolean);
    let wpPos = 0, wpNeg = 0, fatMod = 0;
    valda.forEach(d => {
      if (d.mod?.target === 'WP') {
        if (d.mod.delta > 0) wpPos = Math.max(wpPos, d.mod.delta);
        else wpNeg += d.mod.delta;
      }
      if (d.mod?.target === 'FATIGUE') fatMod += d.mod.delta;
    });
    const wpTot = Math.min(1, wpPos) + wpNeg;
    const wpEl = document.getElementById('prev-wp');
    if (wpEl) wpEl.textContent = wpTot === 0 ? '2T6' : `2T6 ${wpTot > 0 ? '+' : '−'}${Math.abs(wpTot)}`;
    const fatEl = document.getElementById('prev-fatigue-max');
    if (fatEl) fatEl.textContent = String(5 + (fatMod < 0 ? Math.abs(fatMod) : 0));
  }

  function startaNyttDyk() {
    if (summaTraitPoang() !== 20) {
      visaToast('Fördela exakt 20 poäng över dina 8 Traits innan nedstigningen kan starta.', 'danger');
      return;
    }
    const namn = document.getElementById('input-namn').value.trim() || 'Edvard';
    const utseende = document.getElementById('input-utseende').value.trim();

    DiverManager.skapaDiver({
      namn,
      utseende,
      aspektId: valdAspektId,
      traits: { ...traitPoang },
      personlighetsdragNr: [...valdaDragNr],
      importeradeMarken: [...importeradeMarken]
    });

    const startId = bokMeta.bok.start_paragraf || 1;
    spelState = { paragrafId: startId, besokta: [] };
    sparaSpelState();
    visaSida('spel');
    gaTillParagraf(startId, true);
  }

  // ============================================================
  // SPELMOTOR & PARAGRAFRENDERING
  // ============================================================
  function sparaSpelState() {
    try {
      const cfg = DiverManager.hamtaAktivBokKonfig();
      localStorage.setItem(cfg.stateKey, JSON.stringify(spelState));
    } catch (e) { }
  }

  function laddaSpelState() {
    try {
      const cfg = DiverManager.hamtaAktivBokKonfig();
      const raw = localStorage.getItem(cfg.stateKey);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function hamtaParagraf(id) {
    return allaParagrafer.find(p => Number(p.id) === Number(id)) || null;
  }

  function gaTillParagraf(id, appliceraEffekter = true) {
    const p = hamtaParagraf(id);
    if (!p) {
      visaToast(`Paragraf § ${id} saknas!`, 'danger');
      return;
    }

    const arNyBesok = !spelState.besokta.includes(p.id);
    aktuellParagraf = p;
    spelState.paragrafId = p.id;
    if (arNyBesok) spelState.besokta.push(p.id);
    sparaSpelState();

    // Applicera effekter (endast första gången paragrafen besöks eller vid färskt besök)
    const effektNotiser = [];
    if (appliceraEffekter && arNyBesok && p.effekter) {
      const e = p.effekter;
      if (e.fatigue) {
        DiverManager.andraFatigue(e.fatigue);
        effektNotiser.push(e.fatigue > 0 ? `+${e.fatigue} Utmattning` : `${e.fatigue} Utmattning (vila)`);
      }
      if (e.tackmantel) {
        DiverManager.sattTackmantel(e.tackmantel);
        effektNotiser.push(`Täckmantel: ${e.tackmantel}`);
      }
      if (e.ge_foremal) {
        DiverManager.laggTillForemal(e.ge_foremal);
        const arr = Array.isArray(e.ge_foremal) ? e.ge_foremal : [e.ge_foremal];
        effektNotiser.push(`Utrustning: +${arr.join(', ')}`);
      }
      if (e.ta_bort_foremal) {
        DiverManager.taBortForemal(e.ta_bort_foremal);
        const arr = Array.isArray(e.ta_bort_foremal) ? e.ta_bort_foremal : [e.ta_bort_foremal];
        effektNotiser.push(`Förbrukat: −${arr.join(', ')}`);
      }
      if (e.dykloggsmarke) {
        DiverManager.laggTillMarke(e.dykloggsmarke);
        const arr = Array.isArray(e.dykloggsmarke) ? e.dykloggsmarke : [e.dykloggsmarke];
        effektNotiser.push(`Färdloggsmärke: ${arr.map(x => x.replace(/_/g, ' ')).join(', ')}`);
      }
      if (e.ge_ledtrad) {
        DiverManager.laggTillLedtrad(e.ge_ledtrad);
        effektNotiser.push('Ny ledtråd antecknad i Fältboken');
      }
      if (e.clumsy_kaos) {
        DiverManager.sattClumsyChaos(e.clumsy_kaos);
        effektNotiser.push('Obalans: +1 Kaostärning på nästa prov');
      }
    }

    if (p.slut && p.slut_typ === 'seger') {
      markeraBokAvklarad(aktivBokId);
    }

    DiverManager.renderaDossier();
    renderaParagraf(p, effektNotiser);

    document.getElementById('sid-para').textContent = `§ ${p.id}`;
    document.getElementById('mob-para').textContent = `§ ${p.id}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderaParagraf(p, effektNotiser = []) {
    const container = document.getElementById('paragraf-container');
    if (!container) return;

    const metaStr = [p.plats, p.tid].filter(Boolean).join(' · ');
    const bildHtml = p.bild
      ? `<figure class="para-bild-wrap"><img src="${esc(p.bild)}" alt="${esc(p.bildtext || p.titel)}">${p.bildtext ? `<figcaption>${esc(p.bildtext)}</figcaption>` : ''}</figure>`
      : '';

    const textHtml = (p.text || '').split('\n\n').map(blk => {
      const t = blk.trim();
      if (!t) return '';
      if (t.startsWith('>')) {
        const lines = t.split('\n').map(r => `<p>${formatInline(r.replace(/^>\s?/, ''))}</p>`).join('');
        return `<blockquote>${lines}</blockquote>`;
      }
      return `<p>${formatInline(t)}</p>`;
    }).join('');

    const effHtml = effektNotiser.length
      ? `<div class="para-effekt-box">◎ ${esc(effektNotiser.join(' · '))}</div>`
      : '';

    // Filtrera val baserat på krav
    const synligaVal = (p.val || []).filter(v => DiverManager.uppfyllerKrav(v.krav));

    let valHtml = '';
    if (synligaVal.length > 0) {
      valHtml = `<div class="val-lista" id="val-lista">${synligaVal.map((v, idx) => {
        const isProv = Boolean(v.prov);
        const isAspekt = Boolean(v.krav?.aspekt);
        const cls = `val-knapp${isProv ? ' is-prov' : ''}${isAspekt ? ' is-aspekt' : ''}`;
        let notis = v.notis || '';
        if (isProv && !notis) {
          const tInfo = DiverManager.hamtaTraitInfo(v.prov.trait);
          notis = `${tInfo ? tInfo.namn : v.prov.trait}-prov · Svårighet ${v.prov.svarighet}${v.prov.kaos ? ' · Kaostärning' : ''}`;
        }
        return `
          <button type="button" class="${cls}" data-val-idx="${idx}">
            <span>${formatInline(v.text)}</span>
            ${notis ? `<span class="val-notis">${esc(notis)}</span>` : ''}
          </button>
        `;
      }).join('')}</div><div id="challenge-mount"></div>`;
    } else if (p.slut) {
      valHtml = byggSlutKort(p);
    }

    container.innerHTML = `
      <div class="para-header-bar">
        <span class="para-nummer">§ ${p.id}</span>
        ${metaStr ? `<span class="para-meta">${esc(metaStr)}</span>` : ''}
      </div>
      <h1 class="para-titel">${esc(p.titel)}</h1>
      ${bildHtml}
      <div class="para-text">${textHtml}</div>
      ${effHtml}
      ${valHtml}
    `;

    // Bind valknappar
    container.querySelectorAll('[data-val-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const v = synligaVal[Number(btn.dataset.valIdx)];
        if (!v) return;

        if (v.effekter_val) {
          if (v.effekter_val.fatigue) DiverManager.andraFatigue(v.effekter_val.fatigue);
          if (v.effekter_val.ge_foremal) DiverManager.laggTillForemal(v.effekter_val.ge_foremal);
          if (v.effekter_val.ta_bort_foremal) DiverManager.taBortForemal(v.effekter_val.ta_bort_foremal);
          if (v.effekter_val.dykloggsmarke) DiverManager.laggTillMarke(v.effekter_val.dykloggsmarke);
          if (v.effekter_val.tackmantel) DiverManager.sattTackmantel(v.effekter_val.tackmantel);
        }

        if (v.prov) {
          const valLista = document.getElementById('val-lista');
          if (valLista) valLista.style.display = 'none';
          const mount = document.getElementById('challenge-mount');
          DiceEngine.startaUtmaning(mount, v.prov, ({ gotoId }) => {
            gaTillParagraf(gotoId, true);
          });
          mount?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (v.goto) {
          gaTillParagraf(v.goto, true);
        }
      });
    });

    // Bind slutkort-knappar
    container.querySelector('#btn-kopiera-dyklogg')?.addEventListener('click', () => {
      const kod = container.querySelector('#dyklogg-code-input')?.value || '';
      navigator.clipboard?.writeText(kod).then(
        () => visaToast('Färdloggskortet kopierat till urklipp!', 'teal'),
        () => visaToast('Markera och kopiera texten manuellt.', 'brass')
      );
    });
    container.querySelector('#btn-slut-hylla')?.addEventListener('click', () => {
      renderaBokhylla();
      visaSida('titel');
    });
    container.querySelector('#btn-slut-spela-om')?.addEventListener('click', () => {
      visaDykarskapare();
    });
  }

  function byggSlutKort(p) {
    const d = DiverManager.hamtaDiver();
    const marken = (d?.dykloggsmarken || []).join(', ') || 'INGA';
    const kortKod = `TIME AFTER TIME · ${bokMeta.bok.nummer.toUpperCase()} · ${d?.namn || 'Resenär'} (${d?.aspektNamn || ''}) · Utfall: ${p.titel} · Märken: ${marken}`;
    const rubrik = aktivBokId === 'bok9'
      ? (p.slut_typ === 'seger'
        ? '◎ Hela nioboksserien genomförd — Den Sista Fyrbåkens Färdloggskort'
        : '✕ Horisonten slocknade — Färdloggsrapport')
      : aktivBokId === 'bok6'
        ? (p.slut_typ === 'seger'
          ? '◎ Cykel I genomförd — Färdloggskort'
          : '✕ Konvergensen brast — Färdloggsrapport')
        : (p.slut_typ === 'seger'
          ? '◎ Resa genomförd — Färdloggskort'
          : '✕ Avbruten resa — Färdloggsrapport');

    const introRad = aktivBokId === 'bok9'
      ? 'Du har nått slutet av hela <strong>TIME AFTER TIME</strong> — alla nio böcker från 1215 års England ända ut till 4120 års Den Sista Fyrbåken! Spara detta slutgiltiga Färdloggskort som minne av din Resenärs resa genom tidens ocean.'
      : aktivBokId === 'bok6'
        ? 'Du har nått slutet av <strong>Cykel I</strong>! Spara detta Färdloggskort — du kan importera det rakt in i <strong>Cykel II · Uppstigning I: Glasstädernas tidvatten (2284)</strong>.'
        : `Spara detta Färdloggskort inför ${aktivBokId === 'bok8'
        ? '<strong>Uppstigning III · Den sista fyrbåken (4120 · Tidens yttersta horisont)</strong>'
        : aktivBokId === 'bok7'
          ? '<strong>Uppstigning II · Europas ishav (2640 · Omloppsringen &amp; Europa)</strong>'
        : aktivBokId === 'bok5'
          ? '<strong>Nedstigning VI · Molnet och oceanen (Ankarstationen Pelagos · Final)</strong>'
          : aktivBokId === 'bok4'
            ? '<strong>Nedstigning V · Spöket i kiselkretsen (1977 Silicon Valley)</strong>'
            : aktivBokId === 'bok3'
              ? '<strong>Nedstigning IV · Linjen i djupet (1866 London &amp; Nordatlanten)</strong>'
              : aktivBokId === 'bok2'
                ? '<strong>Nedstigning III · Urverkets skugga (1599 Venedig &amp; Prag)</strong>'
                : '<strong>Nedstigning II · Bronsförmörkelsen (48 f.Kr. Alexandria)</strong>'
      }.`;

    return `
      <div class="ending-card">
        <h3>${esc(rubrik)}</h3>
        <p>${introRad}</p>
        <textarea id="dyklogg-code-input" class="dyklogg-code" rows="3" readonly>${esc(kortKod)}</textarea>
        <div class="bookmark-backup-actions">
          <button type="button" class="btn btn-primary btn-sm" id="btn-kopiera-dyklogg">Kopiera Färdloggskort</button>
          <button type="button" class="btn btn-sm" id="btn-slut-spela-om">Starta ny nedstigning med ny Resenär</button>
          <button type="button" class="btn btn-sm" id="btn-slut-hylla">Till seriehyllan</button>
        </div>
      </div>
    `;
  }

  // ============================================================
  // HYDROGRAFISK TIDSKARTA & EPOKKARTA (INTERAKTIV PELAGOS-KONSOL)
  // ============================================================
  let aktivKartFlik = 'epok';
  let mapZoom = 1;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapSelectedIdx = 0;
  let mapLayers = { rutnat: true, rutt: true, krusning: true, sonar: true };
  let mapBoundEvents = false;

  function applyMapTransform() {
    const vp = document.getElementById('hydro-map-viewport');
    const maxPan = (mapZoom - 1) * 42;
    mapPanX = Math.max(-maxPan, Math.min(maxPan, mapPanX));
    mapPanY = Math.max(-maxPan, Math.min(maxPan, mapPanY));
    if (vp) {
      vp.style.transform = `translate(${mapPanX}%, ${mapPanY}%) scale(${mapZoom})`;
    }
    const zEl = document.getElementById('map-hud-zoom');
    if (zEl) zEl.textContent = `ZOOM ${mapZoom.toFixed(1)}×`;
  }

  function resetMapView() {
    mapZoom = 1;
    mapPanX = 0;
    mapPanY = 0;
    applyMapTransform();
  }

  function centerMapOnPoint(pt) {
    if (!pt) return;
    mapZoom = Math.max(mapZoom, 1.55);
    mapPanX = (50 - pt.x) * (mapZoom - 1) * 0.9;
    mapPanY = (50 - pt.y) * (mapZoom - 1) * 0.9;
    applyMapTransform();
  }

  function bindMapInteractionsOnce() {
    if (mapBoundEvents) return;
    mapBoundEvents = true;

    const stage = document.getElementById('hydro-map-stage');
    if (!stage) return;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let basePanX = 0;
    let basePanY = 0;
    const activePointers = new Map();
    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    const getPinchDist = () => {
      const pts = [...activePointers.values()];
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.setPointerCapture?.(e.pointerId);

      if (activePointers.size === 2) {
        dragging = false;
        pinchStartDist = getPinchDist();
        pinchStartZoom = mapZoom;
        stage.classList.add('is-dragging');
        return;
      }
      if (mapZoom <= 1) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      basePanX = mapPanX;
      basePanY = mapPanY;
      stage.classList.add('is-dragging');
    });

    stage.addEventListener('pointermove', (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointers.size === 2 && pinchStartDist > 0) {
        const dist = getPinchDist();
        mapZoom = Math.max(1, Math.min(2.4, +(pinchStartZoom * (dist / pinchStartDist)).toFixed(2)));
        applyMapTransform();
        return;
      }
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const cx = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        const cy = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
        const coordEl = document.getElementById('map-hud-coords');
        if (coordEl) coordEl.textContent = `KOORD ${cx.toFixed(1)} · ${cy.toFixed(1)}`;
      }
      if (!dragging) return;
      const dxPct = ((e.clientX - startX) / rect.width) * 100;
      const dyPct = ((e.clientY - startY) / rect.height) * 100;
      mapPanX = basePanX + dxPct;
      mapPanY = basePanY + dyPct;
      applyMapTransform();
    });

    const endDrag = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchStartDist = 0;
      if (activePointers.size === 0) {
        dragging = false;
        stage.classList.remove('is-dragging');
      }
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      mapZoom = Math.max(1, Math.min(2.4, +(mapZoom + delta).toFixed(2)));
      applyMapTransform();
    }, { passive: false });

    document.getElementById('btn-map-zoom-in')?.addEventListener('click', () => {
      mapZoom = Math.min(2.4, +(mapZoom + 0.35).toFixed(2));
      applyMapTransform();
    });
    document.getElementById('btn-map-zoom-out')?.addEventListener('click', () => {
      mapZoom = Math.max(1, +(mapZoom - 0.35).toFixed(2));
      applyMapTransform();
    });
    document.getElementById('btn-map-reset')?.addEventListener('click', resetMapView);

    document.querySelectorAll('.map-layer-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.mapLayer;
        mapLayers[key] = !mapLayers[key];
        btn.classList.toggle('active', mapLayers[key]);
        btn.setAttribute('aria-pressed', String(mapLayers[key]));
        renderaTidskarta();
      });
    });

    const dlg = document.getElementById('dialog-tidskarta');
    dlg?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        document.getElementById('btn-map-next')?.click();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        document.getElementById('btn-map-prev')?.click();
      }
    });
  }

  function oppnaTidskarta(flik = 'epok') {
    aktivKartFlik = flik;
    resetMapView();
    bindMapInteractionsOnce();
    renderaTidskarta();
    document.getElementById('dialog-tidskarta')?.showModal();
  }

  function hamtaBesoktaKartpunkter() {
    const besoktaIds = new Set(spelState?.besokta || []);
    const counts = {};
    const order = [];
    const seenOrder = new Set();
    const paraMap = new Map((allaParagrafer || []).map(p => [p.id, p]));
    (spelState?.besokta || []).forEach(pid => {
      const p = paraMap.get(pid);
      if (p?.kartpunkt) {
        counts[p.kartpunkt] = (counts[p.kartpunkt] || 0) + 1;
        if (!seenOrder.has(p.kartpunkt)) {
          seenOrder.add(p.kartpunkt);
          order.push(p.kartpunkt);
        }
      }
    });
    if (aktuellParagraf?.kartpunkt && !counts[aktuellParagraf.kartpunkt]) {
      counts[aktuellParagraf.kartpunkt] = 1;
      order.push(aktuellParagraf.kartpunkt);
    }
    return { counts, order, besoktaIds };
  }

  function renderaTidskarta() {
    const vp = document.getElementById('hydro-map-viewport');
    if (!vp || !bokMeta || !reglerBas) return;

    document.querySelectorAll('.map-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.mapTab === aktivKartFlik);
      if (b.dataset.mapTab === 'epok' && bokMeta?.bok) {
        b.textContent = `${bokMeta.bok.nummer} · ${bokMeta.bok.epok}`;
      }
    });

    const isEpok = aktivKartFlik === 'epok';
    const aktivBoksCykel = (reglerBas.serie_bocker.find(b => b.id === aktivBokId)?.cykel) || aktivCykel || 1;
    const punkter = isEpok ? (bokMeta.platser || []) : hamtaBockerForCykel(aktivBoksCykel);
    if (!punkter.length) return;

    const aktuellPlats = aktuellParagraf?.kartpunkt || (punkter[0]?.id || 'pelagos');
    const { counts: besoktaCounts, order: besoktaOrder } = isEpok ? hamtaBesoktaKartpunkter() : { counts: {}, order: [] };
    const avklarade = hamtaAvklaradeBocker();

    const modeEl = document.getElementById('map-hud-mode');
    if (modeEl) {
      modeEl.textContent = isEpok
        ? `${bokMeta.bok.nummer.toUpperCase()} // ${bokMeta.bok.epok.toUpperCase()}`
        : (aktivBoksCykel === 2 ? 'CYKEL II // FRAMTIDENS HORISONT (3 DELAR)' : 'TIDSOCEANEN // CYKEL I (6 KRUSNINGAR)');
    }
    const progEl = document.getElementById('map-progress-pill');
    if (progEl) {
      if (isEpok) {
        const visitedCount = punkter.filter(pt => besoktaCounts[pt.id]).length;
        progEl.textContent = `SEKTORER: ${visitedCount} / ${punkter.length}`;
      } else {
        const klarCount = punkter.filter(pt => avklarade.includes(pt.id)).length;
        progEl.textContent = `FÖRSEGLADE: ${klarCount} / ${punkter.length}`;
      }
    }

    // Hydrografisk SVG-bakgrund (djupkonturer & flod/hamn/tidslinjer)
    let basePaths = '';
    if (!isEpok) {
      basePaths = aktivBoksCykel === 2
        ? `<path d="M 22 64 Q 38 54 54 44 T 84 24" fill="none" stroke="#5ce8e5" stroke-width="1.2" stroke-dasharray="2.4 1.8" stroke-opacity="0.78"/>`
        : `<path d="M 12 54 Q 22 72 38 42 T 55 60 T 72 36 T 88 24" fill="none" stroke="#36e2e0" stroke-width="1.15" stroke-dasharray="2.4 1.8" stroke-opacity="0.72"/>`;
    } else if (aktivBokId === 'bok9') {
      basePaths = `
        <circle cx="90" cy="46" r="16" fill="none" stroke="#f0d290" stroke-width="0.85" stroke-dasharray="2 2" stroke-opacity="0.5"/>
        <circle cx="90" cy="46" r="8" fill="none" stroke="#5ce8e5" stroke-width="1.1" stroke-opacity="0.78"/>
        <path d="M 10 20 Q 16 46 22 68" fill="none" stroke="#f0d290" stroke-width="1.05" stroke-dasharray="1.6 1.5" stroke-opacity="0.78"/>
        <path d="M 22 68 L 38 44 L 62 30 L 76 56 L 90 46 M 38 44 L 48 72 L 76 56" fill="none" stroke="#5ce8e5" stroke-width="0.95" stroke-dasharray="2 1.8" stroke-opacity="0.78"/>
      `;
    } else if (aktivBokId === 'bok8') {
      basePaths = `
        <path d="M 10 18 Q 16 26 24 34" fill="none" stroke="#9adcf2" stroke-width="1.05" stroke-dasharray="1.6 1.5" stroke-opacity="0.8"/>
        <path d="M 0 50 Q 32 46 68 52 T 100 48" fill="none" stroke="#d7ebf5" stroke-width="2.2" stroke-opacity="0.52"/>
        <path d="M 24 34 L 38 52 L 48 72 L 64 58 L 78 76 L 90 44 M 64 58 L 90 44" fill="none" stroke="#52e5e0" stroke-width="0.95" stroke-dasharray="2 1.8" stroke-opacity="0.78"/>
      `;
    } else if (aktivBokId === 'bok7') {
      basePaths = `
        <path d="M 10 20 Q 16 46 22 68" fill="none" stroke="#5ce8e5" stroke-width="1.05" stroke-dasharray="1.6 1.5" stroke-opacity="0.8"/>
        <path d="M 0 60 Q 32 54 64 62 T 100 54" fill="none" stroke="#3aa7b0" stroke-width="2" stroke-opacity="0.45"/>
        <path d="M 22 68 L 38 46 L 60 32 L 74 58 L 88 72 M 38 46 L 44 76 L 74 58" fill="none" stroke="#e3c06f" stroke-width="0.95" stroke-dasharray="2 1.8" stroke-opacity="0.75"/>
      `;
    } else if (aktivBokId === 'bok6') {
      basePaths = `
        <circle cx="90" cy="48" r="18" fill="none" stroke="#ffffff" stroke-width="0.7" stroke-dasharray="2 2" stroke-opacity="0.38"/>
        <circle cx="90" cy="48" r="9" fill="none" stroke="#36e2e0" stroke-width="1.05" stroke-opacity="0.75"/>
        <path d="M 14 52 L 28 30 L 48 48 L 64 34 L 90 48 M 14 52 L 30 74 L 48 48 L 76 68 L 90 48 M 64 34 L 76 68" fill="none" stroke="#36e2e0" stroke-width="0.95" stroke-dasharray="2 1.6" stroke-opacity="0.65"/>
      `;
    } else if (aktivBokId === 'bok5') {
      basePaths = `
        <path d="M 10 18 Q 16 48 22 72" fill="none" stroke="#36e2e0" stroke-width="1" stroke-dasharray="1.5 1.5" stroke-opacity="0.75"/>
        <path d="M 0 58 L 38 58 L 58 34 M 38 58 L 46 76 M 38 58 L 74 46 L 87 66" fill="none" stroke="#4be098" stroke-width="0.95" stroke-dasharray="2 1.8" stroke-opacity="0.72"/>
      `;
    } else if (aktivBokId === 'bok4') {
      basePaths = `
        <path d="M 10 18 Q 16 44 24 64" fill="none" stroke="#36e2e0" stroke-width="1" stroke-dasharray="1.5 1.5" stroke-opacity="0.75"/>
        <path d="M 0 68 Q 28 60 58 64 T 100 52" fill="none" stroke="#3aa7b0" stroke-width="2" stroke-opacity="0.45"/>
        <path d="M 24 64 L 38 48 L 46 28 M 24 64 L 58 60 L 76 50 L 88 76" fill="none" stroke="#cf7e4e" stroke-width="0.9" stroke-dasharray="2 2" stroke-opacity="0.7"/>
      `;
    } else if (aktivBokId === 'bok3') {
      basePaths = `
        <path d="M 10 18 Q 14 52 22 76" fill="none" stroke="#36e2e0" stroke-width="1" stroke-dasharray="1.5 1.5" stroke-opacity="0.75"/>
        <path d="M 0 82 Q 30 74 58 84 T 100 72" fill="none" stroke="#3aa7b0" stroke-width="2" stroke-opacity="0.45"/>
        <path d="M 22 76 L 38 68 L 52 76 M 38 68 L 48 54 L 66 40 L 85 24" fill="none" stroke="#deb059" stroke-width="0.9" stroke-dasharray="2 2" stroke-opacity="0.7"/>
      `;
    } else if (aktivBokId === 'bok2') {
      basePaths = `
        <path d="M 10 18 Q 16 34 22 46" fill="none" stroke="#36e2e0" stroke-width="1" stroke-dasharray="1.5 1.5" stroke-opacity="0.75"/>
        <path d="M 0 54 Q 25 32 52 38 T 100 28" fill="none" stroke="#3aa7b0" stroke-width="2" stroke-opacity="0.48"/>
        <path d="M 22 46 L 38 42 L 36 74 M 38 42 L 64 36 L 68 56 L 85 72 M 36 74 L 85 72" fill="none" stroke="#d89f4c" stroke-width="0.85" stroke-dasharray="2 2" stroke-opacity="0.68"/>
      `;
    } else {
      basePaths = `
        <path d="M 10 24 Q 14 52 22 72" fill="none" stroke="#36e2e0" stroke-width="1" stroke-dasharray="1.5 1.5" stroke-opacity="0.75"/>
        <path d="M 0 74 Q 28 70 50 76 T 100 62" fill="none" stroke="#3aa7b0" stroke-width="2" stroke-opacity="0.48"/>
        <path d="M 22 72 Q 31 64 40 58 Q 46 44 49 30 M 40 58 Q 57 50 74 44 L 85 65 M 40 58 Q 46 66 52 75" fill="none" stroke="#d6a856" stroke-width="0.85" stroke-dasharray="2 2" stroke-opacity="0.68"/>
      `;
    }

    // Spelarens faktiska besöksrutt i epokvyn
    let visitedRouteSvg = '';
    if (isEpok && mapLayers.rutt && besoktaOrder.length > 1) {
      const ptById = new Map(punkter.map(p => [p.id, p]));
      const pts = besoktaOrder.map(id => ptById.get(id)).filter(Boolean);
      if (pts.length > 1) {
        const dStr = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
        visitedRouteSvg = `<path d="${dStr}" fill="none" stroke="#4be098" stroke-width="1.35" stroke-opacity="0.85" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
    }

    const gridSvg = mapLayers.rutnat ? `
      <g stroke="#29526b" stroke-width="0.22" stroke-opacity="0.5">
        <line x1="0" y1="20" x2="100" y2="20"/><line x1="0" y1="40" x2="100" y2="40"/>
        <line x1="0" y1="60" x2="100" y2="60"/><line x1="0" y1="80" x2="100" y2="80"/>
        <line x1="20" y1="0" x2="20" y2="100"/><line x1="40" y1="0" x2="40" y2="100"/>
        <line x1="60" y1="0" x2="60" y2="100"/><line x1="80" y1="0" x2="80" y2="100"/>
      </g>
      <g fill="none" stroke="#36e2e0" stroke-width="0.2" stroke-opacity="0.16">
        <circle cx="50" cy="50" r="18"/><circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="48"/>
      </g>
    ` : '';

    const sonarSvg = mapLayers.sonar ? `
      <g class="map-sonar-sweep" opacity="0.28">
        <path d="M 50 50 L 50 0 A 50 50 0 0 1 88 18 Z" fill="url(#sonarGrad)"/>
      </g>
    ` : '';

    const ripplesSvg = mapLayers.krusning ? punkter.map(pt => {
      const col = isEpok ? '#36e2e0' : (BOK_ACCENTER[pt.id] || '#36e2e0');
      const isCur = isEpok ? pt.id === aktuellPlats : pt.id === aktivBokId;
      return `
        <circle cx="${pt.x}" cy="${pt.y}" r="4.2" fill="none" stroke="${col}" stroke-opacity="0.38" stroke-width="0.4"/>
        ${isCur ? `<circle class="map-ripple-pulse" cx="${pt.x}" cy="${pt.y}" r="4.8" fill="none" stroke="#e0b354" stroke-width="0.55"/>` : ''}
      `;
    }).join('') : '';

    const pinsHtml = punkter.map((pt, idx) => {
      const isCur = isEpok ? pt.id === aktuellPlats : pt.id === aktivBokId;
      const isVisited = isEpok ? Boolean(besoktaCounts[pt.id]) : avklarade.includes(pt.id);
      const pinColor = isEpok ? (isCur ? '#e0b354' : (isVisited ? '#4be098' : '#36e2e0')) : (BOK_ACCENTER[pt.id] || '#36e2e0');
      const label = isEpok ? pt.namn.split(' (')[0] : `${pt.nummer} · ${pt.epok.split(' · ')[0]}`;
      const cls = [
        'map-pin-btn',
        isCur ? 'is-current' : '',
        isVisited ? 'is-visited' : 'is-unvisited',
        idx === mapSelectedIdx ? 'selected' : ''
      ].filter(Boolean).join(' ');
      return `
        <button type="button" class="${cls}"
          style="left:${pt.x}%;top:${pt.y}%;--pin-accent:${pinColor}" data-pin-idx="${idx}">
          <span class="map-pin-dot" aria-hidden="true"></span>
          <span>${esc(label)}</span>
        </button>
      `;
    }).join('');

    vp.innerHTML = `
      <svg class="hydro-map-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="sonarGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#36e2e0" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#36e2e0" stop-opacity="0"/>
          </radialGradient>
        </defs>
        ${gridSvg}
        ${sonarSvg}
        ${mapLayers.rutt ? basePaths : ''}
        ${visitedRouteSvg}
        ${ripplesSvg}
      </svg>
      ${pinsHtml}
    `;

    const visaInfo = (idx) => {
      mapSelectedIdx = ((idx % punkter.length) + punkter.length) % punkter.length;
      const pt = punkter[mapSelectedIdx];
      if (!pt) return;

      vp.querySelectorAll('.map-pin-btn').forEach(x => {
        x.classList.toggle('selected', Number(x.dataset.pinIdx) === mapSelectedIdx);
      });

      const d = DiverManager.hamtaDiver();
      const eyebrowEl = document.getElementById('map-info-eyebrow');
      const namnEl = document.getElementById('map-info-namn');
      const textEl = document.getElementById('map-info-text');
      const stripEl = document.getElementById('map-telemetry-strip');
      const cluesEl = document.getElementById('map-clues-wrap');
      const actionsEl = document.getElementById('map-info-actions');

      if (isEpok) {
        const isCur = pt.id === aktuellPlats;
        const visits = besoktaCounts[pt.id] || 0;
        eyebrowEl.textContent = isCur
          ? `◎ Din nuvarande position · ${bokMeta.bok.epok}`
          : `${bokMeta.bok.nummer} · ${bokMeta.bok.epok}`;
        namnEl.textContent = pt.namn;
        textEl.textContent = pt.beskrivning;

        const statusChip = isCur
          ? '<span class="map-metric-chip warn">◎ AKTIV POSITION</span>'
          : (visits > 0
            ? `<span class="map-metric-chip ok">✓ UTFORSKAD (${visits} ${visits === 1 ? 'SCEN' : 'SCENER'})</span>`
            : '<span class="map-metric-chip">○ OUTFORSKAD SEKTOR</span>');
        stripEl.innerHTML = `
          ${statusChip}
          <span class="map-metric-chip teal">SEKTOR ${mapSelectedIdx + 1} / ${punkter.length}</span>
          <span class="map-metric-chip">VEKTOR ${pt.x}° · ${pt.y}°</span>
        `;

        // Visa eventuella ledtrådar upptäckta på just denna kartpunkt
        const paraIdsOnPoint = new Set((allaParagrafer || []).filter(p => p.kartpunkt === pt.id).map(p => p.id));
        const localClues = (d?.ledtradar || []).filter(l => paraIdsOnPoint.has(l.paragrafId));
        cluesEl.innerHTML = localClues.length
          ? localClues.map(l => `<div class="map-clue-mini"><strong>Ledtråd (§ ${l.paragrafId}):</strong> ${esc(l.text)}</div>`).join('')
          : '';

        actionsEl.innerHTML = `
          <button type="button" class="btn btn-sm" id="btn-map-focus-selected">◎ Zooma in på sektor</button>
        `;
        actionsEl.querySelector('#btn-map-focus-selected')?.addEventListener('click', () => centerMapOnPoint(pt));
      } else {
        const upplast = arBokUpplast(pt);
        const klar = avklarade.includes(pt.id);
        const sparad = (upplast && pt.spelbar) ? hamtaSparadBokInfo(pt.id) : null;
        eyebrowEl.textContent = `${pt.nummer} · ${pt.epok} · ${pt.djup}`;
        namnEl.textContent = pt.titel;
        textEl.textContent = pt.uppdrag || pt.sammanfattning;

        const statusChip = klar
          ? '<span class="map-metric-chip ok">✓ KRUSNING FÖRSEGLAD</span>'
          : (sparad
            ? `<span class="map-metric-chip warn">◎ PÅGÅENDE (§ ${sparad.paragrafId})</span>`
            : (upplast && pt.spelbar
              ? '<span class="map-metric-chip teal">◎ REDO FÖR NEDSTIGNING</span>'
              : `<span class="map-metric-chip">LÅST · KRÄVER ${esc(pt.kraverNamn || 'FÖREGÅENDE')}</span>`));
        stripEl.innerHTML = `
          ${statusChip}
          <span class="map-metric-chip">${esc(pt.meta)}</span>
          <span class="map-metric-chip">KOORD ${pt.x}° · ${pt.y}°</span>
        `;
        cluesEl.innerHTML = '';

        if (upplast && pt.spelbar) {
          actionsEl.innerHTML = `
            <button type="button" class="btn btn-primary btn-sm" id="btn-map-open-book">
              ${sparad ? `› Fortsätt som ${esc(sparad.namn)}` : `◎ Starta ${esc(pt.nummer)}`}
            </button>
            <button type="button" class="btn btn-sm" id="btn-map-focus-selected">◎ Zooma in</button>
          `;
          actionsEl.querySelector('#btn-map-open-book')?.addEventListener('click', async () => {
            document.getElementById('dialog-tidskarta')?.close();
            await valjBok(pt.id);
            if (sparad) {
              const dv = DiverManager.laddaDiver();
              const st = laddaSpelState();
              if (dv && st) {
                spelState = st;
                visaSida('spel');
                gaTillParagraf(st.paragrafId, false);
                return;
              }
            }
            visaProlog(false);
          });
        } else {
          actionsEl.innerHTML = `
            <button type="button" class="btn btn-sm" id="btn-map-preview-book">◎ Granska epokbriefing</button>
            <button type="button" class="btn btn-sm" id="btn-map-focus-selected">◎ Zooma in</button>
          `;
          actionsEl.querySelector('#btn-map-preview-book')?.addEventListener('click', () => {
            document.getElementById('dialog-tidskarta')?.close();
            oppnaBokPreview(pt.id);
          });
        }
        actionsEl.querySelector('#btn-map-focus-selected')?.addEventListener('click', () => centerMapOnPoint(pt));
      }
    };

    vp.querySelectorAll('[data-pin-idx]').forEach(btn => {
      btn.addEventListener('click', () => visaInfo(Number(btn.dataset.pinIdx)));
    });

    const prevBtn = document.getElementById('btn-map-prev');
    const nextBtn = document.getElementById('btn-map-next');
    const centerBtn = document.getElementById('btn-map-center');
    if (prevBtn) prevBtn.onclick = () => visaInfo(mapSelectedIdx - 1);
    if (nextBtn) nextBtn.onclick = () => visaInfo(mapSelectedIdx + 1);
    if (centerBtn) {
      centerBtn.onclick = () => {
        const curIdx = punkter.findIndex(pt => (isEpok ? pt.id === aktuellPlats : pt.id === aktivBokId));
        const idx = curIdx >= 0 ? curIdx : 0;
        visaInfo(idx);
        centerMapOnPoint(punkter[idx]);
      };
    }

    const initialIdx = punkter.findIndex(pt => (isEpok ? pt.id === aktuellPlats : pt.id === aktivBokId));
    visaInfo(initialIdx >= 0 ? initialIdx : 0);
    applyMapTransform();
  }

  // ============================================================
  // FÄLTBOK & BOKMÄRKEN / SPARFIL
  // ============================================================
  function oppnaFaltbok() {
    const d = DiverManager.hamtaDiver();
    const ledEl = document.getElementById('ledtrad-lista');
    const markEl = document.getElementById('marke-detalj-lista');
    const notes = document.getElementById('egna-anteckningar-input');

    if (ledEl) {
      if (!d?.ledtradar?.length) {
        ledEl.innerHTML = '<p class="muted-note">Inga ledtrådar upptäckta ännu.</p>';
      } else {
        ledEl.innerHTML = d.ledtradar.map(l => `
          <div class="ledtrad-kort">
            <strong>${esc(l.rubrik)}</strong>
            <span class="ledtrad-plats">${esc(l.plats || '')}</span>
            <p>${esc(l.text)}</p>
          </div>
        `).join('');
      }
    }

    if (markEl) {
      if (!d?.dykloggsmarken?.length) {
        markEl.innerHTML = '<p class="muted-note">Inga färdloggsmärken registrerade ännu.</p>';
      } else {
        markEl.innerHTML = d.dykloggsmarken.map(m => `
          <div class="ledtrad-kort">
            <strong>${esc(m.replace(/_/g, ' '))}</strong>
            <p>${esc(bokMeta?.dykloggsmarken?.[m] || '')}</p>
          </div>
        `).join('');
      }
    }

    if (notes) notes.value = d?.egnaAnteckningar || '';
    document.getElementById('dialog-faltbok')?.showModal();
  }

  function hamtaBokmarken() {
    try {
      const cfg = DiverManager.hamtaAktivBokKonfig();
      const raw = localStorage.getItem(cfg.bookmarksKey);
      return raw ? JSON.parse(raw) : [null, null, null];
    } catch (e) { return [null, null, null]; }
  }

  function sparaBokmarken(arr) {
    try {
      const cfg = DiverManager.hamtaAktivBokKonfig();
      localStorage.setItem(cfg.bookmarksKey, JSON.stringify(arr));
    } catch (e) { }
  }

  function oppnaBokmarken() {
    renderaBokmarken();
    document.getElementById('dialog-bokmarken')?.showModal();
  }

  function renderaBokmarken() {
    const el = document.getElementById('bokmarken-lista');
    if (!el) return;
    const slots = hamtaBokmarken();
    const harAktiv = Boolean(DiverManager.hamtaDiver());

    el.innerHTML = [0, 1, 2].map(i => {
      const s = slots[i];
      if (!s) {
        return `
          <div class="bookmark-slot">
            <span><strong>Plats ${i + 1}:</strong> <em>Tom</em></span>
            <button type="button" class="btn btn-sm" data-bm-save="${i}" ${!harAktiv ? 'disabled' : ''}>Spara här</button>
          </div>
        `;
      }
      return `
        <div class="bookmark-slot">
          <div>
            <strong>Plats ${i + 1}:</strong> ${esc(s.diver.namn)} (${esc(s.diver.aspektNamn)}) · <strong>§ ${s.state.paragrafId}</strong>
            <div class="ledtrad-plats">${esc(s.datum || '')}</div>
          </div>
          <div class="bookmark-backup-actions">
            <button type="button" class="btn btn-primary btn-sm" data-bm-load="${i}">Ladda</button>
            <button type="button" class="btn btn-sm" data-bm-save="${i}" ${!harAktiv ? 'disabled' : ''}>Skriv över</button>
          </div>
        </div>
      `;
    }).join('');

    el.querySelectorAll('[data-bm-save]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.bmSave);
        const d = DiverManager.hamtaDiver();
        if (!d) return;
        const list = hamtaBokmarken();
        list[idx] = {
          diver: JSON.parse(JSON.stringify(d)),
          state: JSON.parse(JSON.stringify(spelState)),
          datum: new Date().toLocaleString('sv-SE')
        };
        sparaBokmarken(list);
        renderaBokmarken();
        visaToast(`Sparade bokmärke på plats ${idx + 1} (§ ${spelState.paragrafId}).`, 'teal');
      });
    });

    el.querySelectorAll('[data-bm-load]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.bmLoad);
        const s = hamtaBokmarken()[idx];
        if (!s) return;
        const cfg = DiverManager.hamtaAktivBokKonfig();
        localStorage.setItem(cfg.storageKey, JSON.stringify(s.diver));
        localStorage.setItem(cfg.stateKey, JSON.stringify(s.state));
        DiverManager.laddaDiver();
        spelState = s.state;
        document.getElementById('dialog-bokmarken')?.close();
        visaSida('spel');
        gaTillParagraf(spelState.paragrafId, false);
        visaToast(`Laddade bokmärke från plats ${idx + 1}.`, 'teal');
      });
    });
  }

  function exporteraSparfil() {
    const payload = {
      serie: 'TIME AFTER TIME',
      bokId: aktivBokId,
      datum: new Date().toISOString(),
      diver: DiverManager.hamtaDiver(),
      state: spelState,
      bokmarken: hamtaBokmarken(),
      avklarade: hamtaAvklaradeBocker()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `time_after_time_${aktivBokId}_sparfil.json`;
    a.click();
    URL.revokeObjectURL(url);
    visaToast('Sparfil nedladdad.', 'teal');
  }

  function importeraSparfil(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (data.serie !== 'TIME AFTER TIME' || !data.diver) {
          throw new Error('Ogiltig sparfil');
        }
        // Växla automatiskt till den bok sparfilen tillhör (stöder byte mellan enheter/plattformar)
        if (data.bokId && data.bokId !== aktivBokId) {
          await valjBok(data.bokId);
        } else if (!allaParagrafer.length) {
          await valjBok(aktivBokId);
        }
        const cfg = DiverManager.hamtaAktivBokKonfig();
        localStorage.setItem(cfg.storageKey, JSON.stringify(data.diver));
        if (data.state) localStorage.setItem(cfg.stateKey, JSON.stringify(data.state));
        if (Array.isArray(data.bokmarken)) sparaBokmarken(data.bokmarken);
        if (Array.isArray(data.avklarade)) {
          const merged = [...new Set([...hamtaAvklaradeBocker(), ...data.avklarade])];
          localStorage.setItem(UNLOCK_KEY, JSON.stringify(merged));
        }
        // Synka aktiv cykel-flik på startsidan om sparfilen tillhör Cykel II
        const bokInfo = reglerBas?.serie_bocker?.find(b => b.id === aktivBokId);
        if (bokInfo?.cykel) aktivCykel = bokInfo.cykel;

        DiverManager.laddaDiver();
        spelState = data.state || { paragrafId: 1, besokta: [1] };
        document.getElementById('dialog-bokmarken')?.close();
        renderaBokhylla();
        visaSida('spel');
        gaTillParagraf(spelState.paragrafId, false);
        visaToast(`Sparfil inläst: ${data.diver.namn} (${bokMeta?.bok?.nummer || aktivBokId} · § ${spelState.paragrafId})!`, 'teal');
      } catch (e) {
        visaToast('Kunde inte läsa sparfilen — kontrollera att det är en giltig TIME AFTER TIME-fil.', 'danger');
      }
    };
    reader.readAsText(file);
  }

  // ============================================================
  // MOBILLÅDA & GLOBALA KNAPPAR
  // ============================================================
  function oppnaMobilTavla() {
    document.getElementById('spel-sidebar')?.classList.add('open');
    document.getElementById('drawer-backdrop')?.classList.add('open');
    document.getElementById('btn-mob-tavla')?.setAttribute('aria-expanded', 'true');
  }

  function stangMobilTavla() {
    document.getElementById('spel-sidebar')?.classList.remove('open');
    document.getElementById('drawer-backdrop')?.classList.remove('open');
    document.getElementById('btn-mob-tavla')?.setAttribute('aria-expanded', 'false');
  }

  function bindaGlobalaKnappar() {
    // Framsida
    document.getElementById('btn-titel-bokmarken')?.addEventListener('click', oppnaBokmarken);
    document.getElementById('btn-titel-tidskarta')?.addEventListener('click', () => oppnaTidskarta('ocean'));
    document.getElementById('btn-titel-regler')?.addEventListener('click', () => document.getElementById('dialog-regler')?.showModal());
    document.getElementById('btn-oppna-las-upp')?.addEventListener('click', () => document.getElementById('dialog-las-upp')?.showModal());
    document.getElementById('btn-theme-toggle-home')?.addEventListener('click', toggleTheme);
    document.getElementById('btn-theme-toggle-sid')?.addEventListener('click', toggleTheme);

    // Prolog
    document.getElementById('btn-prolog-vidare')?.addEventListener('click', visaDykarskapare);
    document.getElementById('btn-prolog-tillbaka')?.addEventListener('click', () => visaSida('spel'));
    document.getElementById('btn-prolog-hylla')?.addEventListener('click', () => {
      renderaBokhylla();
      visaSida('titel');
    });

    // Resenärsskapare
    document.getElementById('btn-reset-traits')?.addEventListener('click', () => {
      laddaAspektMall(valdAspektId);
      renderaTraitsAllokator();
    });
    document.getElementById('btn-slumpa-drag')?.addEventListener('click', () => {
      const pool = reglerBas.personlighetsdrag.map(d => d.nr);
      const a = pool[Math.floor(Math.random() * pool.length)];
      let b = a;
      while (b === a) b = pool[Math.floor(Math.random() * pool.length)];
      valdaDragNr = [a, b];
      renderaPersonlighetsdrag();
      uppdateraSkaparSammanfattning();
    });
    document.getElementById('btn-rensa-drag')?.addEventListener('click', () => {
      valdaDragNr = [];
      renderaPersonlighetsdrag();
      uppdateraSkaparSammanfattning();
    });
    document.getElementById('input-drag-sok')?.addEventListener('input', renderaPersonlighetsdrag);
    document.getElementById('chk-endast-mod')?.addEventListener('change', renderaPersonlighetsdrag);
    document.getElementById('btn-karaktar-tillbaka')?.addEventListener('click', () => visaProlog(false));
    document.getElementById('btn-starta-spel')?.addEventListener('click', startaNyttDyk);

    // Sidopanel & mobil-HUD
    document.getElementById('btn-visa-karta')?.addEventListener('click', () => oppnaTidskarta('epok'));
    document.getElementById('btn-mob-karta')?.addEventListener('click', () => oppnaTidskarta('epok'));
    document.getElementById('btn-visa-faltbok')?.addEventListener('click', oppnaFaltbok);
    document.getElementById('btn-visa-bokmarken')?.addEventListener('click', oppnaBokmarken);
    document.getElementById('btn-visa-regler')?.addEventListener('click', () => document.getElementById('dialog-regler')?.showModal());
    document.getElementById('btn-visa-prolog')?.addEventListener('click', () => visaProlog(true));
    document.getElementById('btn-byt-bok-sid')?.addEventListener('click', () => {
      renderaBokhylla();
      visaSida('titel');
    });
    document.getElementById('btn-ny-karaktar-sid')?.addEventListener('click', visaDykarskapare);

    document.getElementById('btn-mob-tavla')?.addEventListener('click', oppnaMobilTavla);
    document.getElementById('btn-stang-tavla')?.addEventListener('click', stangMobilTavla);
    document.getElementById('drawer-backdrop')?.addEventListener('click', stangMobilTavla);

    // Cykel I / Cykel II flikar på startsidan
    document.querySelectorAll('.cycle-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        aktivCykel = Number(btn.dataset.cycle) || 1;
        renderaBokhylla();
      });
    });

    // Tidskarta flikar
    document.querySelectorAll('.map-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        aktivKartFlik = btn.dataset.mapTab;
        renderaTidskarta();
      });
    });

    // Anteckningar autospar
    document.getElementById('egna-anteckningar-input')?.addEventListener('input', (e) => {
      DiverManager.sparaAnteckningar(e.target.value);
    });

    // Sparfil (från bokmärkesdialog, prolog, karaktärsskapare & bokkort)
    document.getElementById('btn-exportera-sparfil')?.addEventListener('click', exporteraSparfil);
    ['btn-importera-sparfil', 'btn-prolog-importera-sparfil', 'btn-karaktar-importera-sparfil'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', () => {
        document.getElementById('input-importera-sparfil')?.click();
      });
    });
    document.getElementById('input-importera-sparfil')?.addEventListener('change', (e) => {
      importeraSparfil(e.target.files?.[0]);
      e.target.value = '';
    });

    // Upplåsning via Färdloggskort eller direkt speltest
    document.getElementById('btn-unlock-med-kort')?.addEventListener('click', () => {
      const txt = (document.getElementById('input-unlock-kort')?.value || '').toUpperCase();
      if (txt.includes('UPPSTIGNING II') || txt.includes('HORISONT_02')) {
        ['bok7', 'bok8'].forEach(markeraBokAvklarad);
        aktivCykel = 2;
        renderaBokhylla();
        document.getElementById('dialog-las-upp')?.close();
        visaToast('Uppstigning III · Den sista fyrbåken (4120 · Final) är nu upplåst i Cykel II!', 'teal');
      } else if (txt.includes('UPPSTIGNING I') || txt.includes('HORISONT_01')) {
        markeraBokAvklarad('bok7');
        aktivCykel = 2;
        renderaBokhylla();
        document.getElementById('dialog-las-upp')?.close();
        visaToast('Uppstigning II · Europas ishav (2640) är nu upplåst i Cykel II!', 'teal');
      } else if (txt.includes('NEDSTIGNING V') || txt.includes('KRUSNING_05')) {
        ['bok1', 'bok2', 'bok3', 'bok4', 'bok5'].forEach(markeraBokAvklarad);
        renderaBokhylla();
        document.getElementById('dialog-las-upp')?.close();
        visaToast('Nedstigning VI · Molnet och oceanen (Seriens final) är nu upplåst!', 'teal');
      } else if (txt.includes('NEDSTIGNING IV') || txt.includes('KRUSNING_04')) {
        ['bok1', 'bok2', 'bok3', 'bok4'].forEach(markeraBokAvklarad);
        renderaBokhylla();
        document.getElementById('dialog-las-upp')?.close();
        visaToast('Nedstigning V · Spöket i kiselkretsen (1977 Silicon Valley) är nu upplåst!', 'teal');
      } else if (txt.includes('NEDSTIGNING III') || txt.includes('KRUSNING_03')) {
        ['bok1', 'bok2', 'bok3'].forEach(markeraBokAvklarad);
        renderaBokhylla();
        document.getElementById('dialog-las-upp')?.close();
        visaToast('Nedstigning IV · Linjen i djupet (1866 London & Nordatlanten) är nu upplåst!', 'teal');
      } else if (txt.includes('NEDSTIGNING II') || txt.includes('KRUSNING_02')) {
        ['bok1', 'bok2'].forEach(markeraBokAvklarad);
        renderaBokhylla();
        document.getElementById('dialog-las-upp')?.close();
        visaToast('Nedstigning III · Urverkets skugga (1599 Venedig & Prag) är nu upplåst!', 'teal');
      } else if (txt.includes('NEDSTIGNING I') || txt.includes('DYK I') || txt.includes('KRUSNING_01')) {
        markeraBokAvklarad('bok1');
        renderaBokhylla();
        document.getElementById('dialog-las-upp')?.close();
        visaToast('Nedstigning II · Bronsförmörkelsen är nu upplåst på bokhyllan!', 'teal');
      } else {
        visaToast('Kände inte igen något giltigt Färdloggskort i texten.', 'danger');
      }
    });

    document.getElementById('btn-unlock-bok2-direct')?.addEventListener('click', () => {
      markeraBokAvklarad('bok1');
      renderaBokhylla();
      document.getElementById('dialog-las-upp')?.close();
      visaToast('Nedstigning II · Bronsförmörkelsen (48 f.Kr. Alexandria) är nu upplåst!', 'teal');
    });

    document.getElementById('btn-unlock-all-direct')?.addEventListener('click', () => {
      ['bok1', 'bok2', 'bok3', 'bok4', 'bok5', 'bok6', 'bok7', 'bok8'].forEach(markeraBokAvklarad);
      renderaBokhylla();
      document.getElementById('dialog-las-upp')?.close();
      visaToast('Alla nio böcker i Cykel I & II är nu upplåsta!', 'teal');
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    visaToast,
    gaTillParagraf
  };
})();

window.Spelbok = Spelbok;
