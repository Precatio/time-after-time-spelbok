/**
 * dice_engine.js
 * Komplett interaktiv tärningsmotor för TIME AFTER TIME:
 * - 1–4T6 baserat på Trait (eller 1T6 om Utmattad vid Fatigue >= 5)
 * - Viljestyrka (2T6 + mod -> lyckat ger +1T6; varje försök ger +1 Utmattning)
 * - Chansslag (Chance Roll: 1 Vit + 1 Svart T6; vit högst = +Vit, svart högst = -Svart)
 * - Kaostärning (Chaos Die: -1T6 vid svåra prov eller buren Obalans/Clumsy)
 * - Clumsy / Obalans (hälften eller fler 1:or på Trait-tärningarna -> +1 Kaostärning på NÄSTA slag)
 * - 2D Luck (kan spenderas före slag eller kastas in efter ett knappt misslyckande)
 */

const DiceEngine = (() => {

  function slaT6() {
    return Math.floor(Math.random() * 6) + 1;
  }

  function slaFleraT6(antal) {
    const res = [];
    for (let i = 0; i < antal; i++) res.push(slaT6());
    return res;
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderaTarningar(vals, extraClass = '') {
    return vals.map(v => {
      const isOne = v === 1 ? ' is-one' : '';
      const isSix = v === 6 ? ' is-six' : '';
      return `<span class="die-face ${extraClass}${isOne}${isSix}" aria-label="Tärning visar ${v}">${v}</span>`;
    }).join('');
  }

  /**
   * Renderar och kör en interaktiv utmaningspanel i angiven container.
   * @param {HTMLElement} container
   * @param {object} prov - { rubrik, beskrivning, trait, svarighet, kaos, wp_svarighet, aspekt_bonus, foremal_bonus, lyckad_goto, misslyckad_goto, lyckad_notis, misslyckad_notis }
   * @param {function} onFinish - anropas med { lyckad, gotoId, clumsyTriggered }
   */
  function startaUtmaning(container, prov, onFinish) {
    const diver = DiverManager.hamtaDiver();
    if (!diver) return;

    const traitInfo = DiverManager.hamtaTraitInfo(prov.trait) || { id: prov.trait, namn: prov.trait };
    const wpSvarighet = prov.wp_svarighet || 7;

    // Tillstånd för just denna utmaning
    const state = {
      fas: 'forbered', // 'forbered' | 'slagen' | 'klar'
      wpForsokt: false,
      wpLyckad: false,
      wpRolls: [],
      wpTotal: 0,
      chanceAnvand: false,
      chanceVit: 0,
      chanceSvart: 0,
      chanceMod: 0,
      luckFore: 0,
      luckEfter: 0,
      luckRolls: [],
      skillRolls: [],
      chaosRolls: [],
      burenClumsy: diver.clumsyChaos || 0,
      triggadeNyClumsy: false,
      total: 0,
      lyckad: false
    };

    function beraknaFastMod() {
      let mod = DiverManager.hamtaPersonlighetsMod(prov.trait);
      const detaljer = [];
      if (mod !== 0) {
        detaljer.push(`Personlighet ${mod > 0 ? '+' : '−'}${Math.abs(mod)}`);
      }
      if (Array.isArray(prov.aspekt_bonus) && prov.aspekt_bonus.includes(diver.aspektId)) {
        mod += 1;
        detaljer.push(`Aspekt (${diver.aspektNamn}) +1`);
      }
      if (prov.foremal_bonus) {
        const fbList = Array.isArray(prov.foremal_bonus) ? prov.foremal_bonus : [prov.foremal_bonus];
        const match = fbList.find(f => DiverManager.harForemal(f));
        if (match) {
          mod += 1;
          detaljer.push(`${match} +1`);
        }
      }
      return { mod, detaljer };
    }

    function antalKaosTarningar() {
      let n = 0;
      if (prov.kaos) n += 1;
      if (state.burenClumsy > 0) n += state.burenClumsy;
      return Math.min(2, n);
    }

    function antalSkillTarningar() {
      const utm = DiverManager.arUtmattad();
      if (utm) return 1; // Exakt regel: Utmattad slår alltid 1T6 oavsett grundvärde
      const bas = diver.traits[prov.trait] || 1;
      return bas + (state.wpLyckad ? 1 : 0);
    }

    function rendera() {
      const utm = DiverManager.arUtmattad();
      const maxF = DiverManager.hamtaMaxFatigue();
      const { mod: fastMod, detaljer: fastDetaljer } = beraknaFastMod();
      const kaosAntal = antalKaosTarningar();
      const skillAntal = antalSkillTarningar();
      const wpMod = DiverManager.hamtaPersonlighetsMod('WP');
      const luckKvar = diver.luckKvar || 0;

      // Bygg översiktsetiketter
      const tags = [
        `<span class="challenge-tag trait-tag">${esc(traitInfo.namn)} (${traitInfo.id}): <strong>${skillAntal}T6</strong></span>`,
        `<span class="challenge-tag diff-tag">Svårighet: <strong>${prov.svarighet}</strong></span>`
      ];
      if (prov.kaos) {
        tags.push('<span class="challenge-tag chaos-tag">Svårt prov: −1 Kaostärning</span>');
      }
      if (state.burenClumsy > 0) {
        tags.push(`<span class="challenge-tag chaos-tag">Obalans (Clumsy): −${state.burenClumsy} Kaostärning</span>`);
      }
      fastDetaljer.forEach(d => {
        tags.push(`<span class="challenge-tag bonus-tag">${esc(d)}</span>`);
      });

      let bodyHtml = '';

      if (state.fas === 'forbered') {
        const wpDisabled = state.wpForsokt || utm;
        const wpLabel = utm
          ? 'Viljestyrka otillgänglig (Utmattad)'
          : state.wpForsokt
            ? (state.wpLyckad ? 'Viljestyrka lyckades (+1T6 tillagd!)' : 'Viljestyrka misslyckades (+1 Utmattning)')
            : `Ansträng Viljestyrka (2T6${wpMod ? (wpMod > 0 ? ' +1' : ' −1') : ''} mot ${wpSvarighet} → +1T6, ger +1 Utmattning)`;

        const wpNearExhaust = !utm && (diver.fatigue + 1 >= maxF) && !state.wpForsokt;

        const chanceDisabled = state.chanceAnvand;
        const chanceLabel = state.chanceAnvand
          ? `Chansslag slaget: Vit ${state.chanceVit} vs Svart ${state.chanceSvart} (${state.chanceMod > 0 ? `+${state.chanceMod}` : state.chanceMod})`
          : 'Lämna åt ödet: Chansslag (1 Vit + 1 Svart T6)';

        bodyHtml = `
          ${utm ? '<div class="challenge-alert exhausted"><strong>UTMATTAD:</strong> Din Utmattning har nått max. Alla färdighetsslag reduceras till <strong>1T6</strong> tills du vilar i din egen tid.</div>' : ''}
          ${wpNearExhaust ? '<div class="challenge-alert warn"><strong>Varning:</strong> Ett Viljestyrkeförsök till driver dig in i <em>Utmattad</em> (endast 1T6 på alla slag)!</div>' : ''}

          <div class="tactical-grid">
            <div class="tactical-card">
              <div class="tactical-head">
                <strong>1. Viljestyrka (WP)</strong>
                <span class="tactical-meta">Utmattning: ${diver.fatigue}/${maxF}</span>
              </div>
              <p>Satsa viljestyrka för <strong>+1 extra T6</strong>. Varje försök ökar din Utmattning med +1.</p>
              <button type="button" class="btn btn-sm" id="btn-roll-wp" ${wpDisabled ? 'disabled' : ''}>${esc(wpLabel)}</button>
              ${state.wpForsokt ? `
                <div class="mini-roll-result ${state.wpLyckad ? 'ok' : 'fail'}">
                  ${renderaTarningar(state.wpRolls, 'die-wp')}
                  <span>= <strong>${state.wpTotal}</strong> mot ${wpSvarighet} (${state.wpLyckad ? 'Lyckat +1T6!' : 'Misslyckat'})</span>
                </div>
              ` : ''}
            </div>

            <div class="tactical-card">
              <div class="tactical-head">
                <strong>2. Chansslag (Vit / Svart)</strong>
                <span class="tactical-meta">Obegränsat</span>
              </div>
              <p>Högst <strong>Vit T6</strong> läggs till (+Vit). Högst <strong>Svart T6</strong> dras ifrån (−Svart).</p>
              <button type="button" class="btn btn-sm" id="btn-roll-chance" ${chanceDisabled ? 'disabled' : ''}>${esc(chanceLabel)}</button>
              ${state.chanceAnvand ? `
                <div class="mini-roll-result ${state.chanceMod > 0 ? 'ok' : state.chanceMod < 0 ? 'fail' : ''}">
                  <span class="die-face die-white" title="Vit chans-tärning">${state.chanceVit}</span>
                  <span class="vs-sep">vs</span>
                  <span class="die-face die-black" title="Svart chans-tärning">${state.chanceSvart}</span>
                  <span>→ <strong>${state.chanceMod > 0 ? `+${state.chanceMod}` : state.chanceMod === 0 ? '±0 (lika)' : state.chanceMod}</strong></span>
                </div>
              ` : ''}
            </div>

            <div class="tactical-card">
              <div class="tactical-head">
                <strong>3. Tur (2T6 / nedstigning)</strong>
                <span class="tactical-meta">Kvar: ${luckKvar}T6</span>
              </div>
              <p>Lägg till <strong>1T6</strong> (eller 2T6) i förväg — eller spara för att rädda ett misslyckat slag efteråt.</p>
              <div class="luck-btn-row">
                <button type="button" class="btn btn-sm" id="btn-add-luck-1" ${luckKvar < 1 ? 'disabled' : ''}>+1T6 Tur${state.luckFore > 0 ? ` (${state.luckFore} vald)` : ''}</button>
                ${state.luckFore > 0 ? '<button type="button" class="btn btn-sm btn-ghost" id="btn-undo-luck">Ångra</button>' : ''}
              </div>
            </div>
          </div>

          <div class="challenge-commit-row">
            <button type="button" class="btn btn-primary" id="btn-execute-roll">
              ✦ Slå ${skillAntal}T6${state.luckFore ? ` + ${state.luckFore}T6 Tur` : ''}${kaosAntal ? ` − ${kaosAntal} Kaostärning` : ''}
            </button>
          </div>
        `;
      } else {
        // Resultatvy ('slagen')
        const skillSum = state.skillRolls.reduce((a, b) => a + b, 0);
        const luckSum = state.luckRolls.reduce((a, b) => a + b, 0);
        const chaosSum = state.chaosRolls.reduce((a, b) => a + b, 0);

        const mathParts = [`${skillSum} (${state.skillRolls.length}T6)`];
        if (state.luckRolls.length) mathParts.push(`+ ${luckSum} (Tur)`);
        if (state.chanceAnvand && state.chanceMod !== 0) {
          mathParts.push(state.chanceMod > 0 ? `+ ${state.chanceMod} (Chans)` : `− ${Math.abs(state.chanceMod)} (Chans)`);
        }
        if (fastMod !== 0) {
          mathParts.push(fastMod > 0 ? `+ ${fastMod} (Bonus)` : `− ${Math.abs(fastMod)} (Avdrag)`);
        }
        if (state.chaosRolls.length) {
          mathParts.push(`− ${chaosSum} (Kaos)`);
        }

        const kanRaddaMedLuck = !state.lyckad && (diver.luckKvar || 0) > 0;
        const gotoId = state.lyckad ? prov.lyckad_goto : prov.misslyckad_goto;
        const utfallNotis = state.lyckad ? prov.lyckad_notis : prov.misslyckad_notis;

        bodyHtml = `
          <div class="dice-tray">
            <div class="dice-group">
              <span class="dice-group-label">${esc(traitInfo.namn)} (${state.skillRolls.length}T6)</span>
              <div class="dice-row">${renderaTarningar(state.skillRolls, 'die-trait')}</div>
            </div>
            ${state.luckRolls.length ? `
              <div class="dice-group">
                <span class="dice-group-label">Tur (${state.luckRolls.length}T6)</span>
                <div class="dice-row">${renderaTarningar(state.luckRolls, 'die-luck')}</div>
              </div>
            ` : ''}
            ${state.chanceAnvand ? `
              <div class="dice-group">
                <span class="dice-group-label">Chans (${state.chanceMod >= 0 ? `+${state.chanceMod}` : state.chanceMod})</span>
                <div class="dice-row">
                  <span class="die-face die-white">${state.chanceVit}</span>
                  <span class="die-face die-black">${state.chanceSvart}</span>
                </div>
              </div>
            ` : ''}
            ${state.chaosRolls.length ? `
              <div class="dice-group">
                <span class="dice-group-label">Kaostärning (−${chaosSum})</span>
                <div class="dice-row">${renderaTarningar(state.chaosRolls, 'die-chaos')}</div>
              </div>
            ` : ''}
          </div>

          <div class="roll-math-line">
            ${mathParts.join(' ')} = <strong>${state.total}</strong> <span>(Svårighet ${prov.svarighet})</span>
          </div>

          <div class="roll-outcome-banner ${state.lyckad ? 'success' : 'failure'}">
            <strong>${state.lyckad ? '✓ LYCKAT PROV!' : '✕ MISSLYCKAT PROV'}</strong>
            ${utfallNotis ? `<span>${esc(utfallNotis)}</span>` : ''}
          </div>

          ${state.triggadeNyClumsy ? `
            <div class="challenge-alert chaos">
              <strong>OBALANS (CLUMSY):</strong> Minst hälften av dina färdighetstärningar visade <code>1</code>!
              Olyckan kommer i sjok — du tar med dig <strong>1 Kaostärning</strong> till ditt <em>nästa</em> prov.
            </div>
          ` : ''}

          <div class="challenge-commit-row">
            ${kanRaddaMedLuck ? `
              <button type="button" class="btn btn-luck" id="btn-rescue-luck">
                ✦ Kasta in 1T6 Tur för att rädda slaget (${diver.luckKvar} kvar)
              </button>
            ` : ''}
            <button type="button" class="btn btn-primary" id="btn-continue-after-roll">
              ${state.lyckad ? '› Fortsätt (lyckat)' : '› Fortsätt (misslyckat)'}
            </button>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="challenge-panel">
          <div class="challenge-header">
            <div class="challenge-eyebrow">Färdighetsprov · TIME AFTER TIME</div>
            <h3>${esc(prov.rubrik || 'Utmaning')}</h3>
            ${prov.beskrivning ? `<p class="challenge-desc">${esc(prov.beskrivning)}</p>` : ''}
            <div class="challenge-tags">${tags.join('')}</div>
          </div>
          <div class="challenge-body">${bodyHtml}</div>
        </div>
      `;

      // Bind knappar
      container.querySelector('#btn-roll-wp')?.addEventListener('click', () => {
        if (state.wpForsokt || DiverManager.arUtmattad()) return;
        state.wpForsokt = true;
        state.wpRolls = slaFleraT6(2);
        state.wpTotal = state.wpRolls[0] + state.wpRolls[1] + DiverManager.hamtaPersonlighetsMod('WP');
        state.wpLyckad = state.wpTotal >= wpSvarighet;
        // Varje försök av Viljestyrka ger +1 Utmattning (exakt regel ur Time after time.docx)
        DiverManager.andraFatigue(1);
        if (DiverManager.arUtmattad() && window.Spelbok?.visaToast) {
          window.Spelbok.visaToast('Utmattning maxad! Du är nu Utmattad (1T6 på alla slag).', 'danger');
        }
        rendera();
      });

      container.querySelector('#btn-roll-chance')?.addEventListener('click', () => {
        if (state.chanceAnvand) return;
        state.chanceAnvand = true;
        state.chanceVit = slaT6();
        state.chanceSvart = slaT6();
        if (state.chanceVit > state.chanceSvart) state.chanceMod = state.chanceVit;
        else if (state.chanceSvart > state.chanceVit) state.chanceMod = -state.chanceSvart;
        else state.chanceMod = 0;
        rendera();
      });

      container.querySelector('#btn-add-luck-1')?.addEventListener('click', () => {
        if ((diver.luckKvar || 0) < 1) return;
        DiverManager.anvandLuck(1);
        state.luckFore += 1;
        rendera();
      });

      container.querySelector('#btn-undo-luck')?.addEventListener('click', () => {
        if (state.luckFore <= 0) return;
        diver.luckKvar += state.luckFore;
        state.luckFore = 0;
        DiverManager.spara();
        DiverManager.renderaDossier();
        rendera();
      });

      container.querySelector('#btn-execute-roll')?.addEventListener('click', () => {
        const nSkill = antalSkillTarningar();
        const nChaos = antalKaosTarningar();

        state.skillRolls = slaFleraT6(nSkill);
        state.luckRolls = state.luckFore > 0 ? slaFleraT6(state.luckFore) : [];
        state.chaosRolls = nChaos > 0 ? slaFleraT6(nChaos) : [];

        // Kontrollera Clumsy: minst hälften av slagna färdighetstärningar visar 1
        const ettor = state.skillRolls.filter(v => v === 1).length;
        state.triggadeNyClumsy = ettor >= (state.skillRolls.length / 2);

        // Förbruka tidigare buren Clumsy och sätt ev. ny Clumsy
        DiverManager.sattClumsyChaos(state.triggadeNyClumsy ? 1 : 0);

        uppdateraTotalOchUtfall();
        state.fas = 'slagen';
        rendera();
      });

      container.querySelector('#btn-rescue-luck')?.addEventListener('click', () => {
        if (state.lyckad || (diver.luckKvar || 0) < 1) return;
        DiverManager.anvandLuck(1);
        state.luckEfter += 1;
        state.luckRolls.push(slaT6());
        uppdateraTotalOchUtfall();
        rendera();
      });

      container.querySelector('#btn-continue-after-roll')?.addEventListener('click', () => {
        const gotoId = state.lyckad ? prov.lyckad_goto : prov.misslyckad_goto;
        onFinish({
          lyckad: state.lyckad,
          gotoId,
          clumsyTriggered: state.triggadeNyClumsy
        });
      });
    }

    function uppdateraTotalOchUtfall() {
      const { mod: fastMod } = beraknaFastMod();
      const skillSum = state.skillRolls.reduce((a, b) => a + b, 0);
      const luckSum = state.luckRolls.reduce((a, b) => a + b, 0);
      const chaosSum = state.chaosRolls.reduce((a, b) => a + b, 0);
      state.total = skillSum + luckSum + state.chanceMod + fastMod - chaosSum;
      state.lyckad = state.total >= prov.svarighet;
    }

    rendera();
  }

  return {
    slaT6,
    slaFleraT6,
    startaUtmaning
  };
})();
