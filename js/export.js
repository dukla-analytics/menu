// =========================================================
// js/export.js – Export hráčských profilů do PNG (html2canvas)
// Režimy: 'basic' | 'compare' | 'extended'
// =========================================================
function getTrimmedChartDataUrl(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, w, h).data;
  let top = h, bottom = 0, left = w, right = 0;

  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const isVisible = data[i + 3] > 10 && (data[i] < 248 || data[i + 1] < 248 || data[i + 2] < 248);
      if (isVisible) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  if (right <= left || bottom <= top) return canvas.toDataURL('image/png', 1.0);

  const pad = 12;
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  right = Math.min(w, right + pad);
  bottom = Math.min(h, bottom + pad);

  const tmp = document.createElement('canvas');
  tmp.width = right - left;
  tmp.height = bottom - top;
  tmp.getContext('2d').drawImage(canvas, left, top, tmp.width, tmp.height, 0, 0, tmp.width, tmp.height);
  return tmp.toDataURL('image/png', 1.0);
}

function getExportPlayerContext(prefix = '', side = 'left') {
  const isScouting = prefix === 'scouting-';
  const isOur = prefix === 'our-';
  

let playerName, teamName, cardId, canvasId;
  if (isScouting) {
    playerName = (typeof SCOUT_STATE !== 'undefined' && SCOUT_STATE.selectedPlayer) ? SCOUT_STATE.selectedPlayer.name : '';
    teamName = (typeof SCOUT_STATE !== 'undefined' && SCOUT_STATE.selectedPlayer) ? SCOUT_STATE.selectedPlayer.team : '';
    cardId = 'scouting-player-card';
    canvasId = 'scouting-pizza-canvas';
  } else if (side === 'left') {
    const playerSelectId = isOur ? 'our-player-select' : 'opponent-player-select';
    playerName = document.getElementById(playerSelectId)?.value || '';
    teamName = isOur ? CONFIG.ourTeam : (document.getElementById('global-opponent')?.value || '');
    cardId = isOur ? 'our-player-card' : 'opponent-player-card';
    canvasId = isOur ? 'our-pizza-canvas' : 'opponent-pizza-canvas';
  } else {
    const playerSelectId = prefix + 'compare-player-select';
    playerName = document.getElementById(playerSelectId)?.value || '';
    teamName = document.getElementById(prefix + 'compare-team-select')?.value || '';
    cardId = prefix + 'compare-player-card';
    canvasId = prefix + 'compare-pizza-canvas';
  }

  if (!playerName) return null;

  const playerData = PLAYERS_DATA.find(d => {
    if (!d.Player || d.Player.trim() !== playerName.trim()) return false;
    if (!teamName) return true;
    const pTeam = (d['Team'] || d['Team within selected timeframe'] || d['team'] || '').trim();
    return pTeam === teamName.trim();
  });

  const cardEl = document.getElementById(cardId);
  const canvasEl = document.getElementById(canvasId);
  if (!playerData || !canvasEl) return null;

const overrideGroup = cardEl?.dataset?.ratingOverride || 'AUTO';
  let exportPlayerData = playerData;
  if (overrideGroup !== 'AUTO' && typeof RatingEngine !== 'undefined') {
    const evalData = RatingEngine.evaluateAs(playerData, overrideGroup);
    if (evalData) exportPlayerData = { ...playerData, ...evalData };
  }

  return {
    playerName,
    teamName: teamName || (playerData['Team'] || playerData['Team within selected timeframe'] || ''),
    playerData: exportPlayerData,
    cardEl,
    overrideGroup,
    chartImgUrl: getTrimmedChartDataUrl(canvasEl)
  };
}

function buildBreakdownHtmlForExport(player, showLegend = true) {
  if (!player.ratingBreakdown || !player.ratingBreakdown.length) {
    return `
      <div style="margin-top:20px; padding:14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; font-size:12px; color:#64748b;">
        Rozpad ratingu není k dispozici (hráč nesplnil limit 300 odehraných minut).
      </div>`;
  }

  const sorted = [...player.ratingBreakdown].sort((a, b) => b.Prispevek - a.Prispevek);
  const mins = parseInt(player['Minutes played'] || player['Minutes']) || 0;
  const maxZ = (typeof RatingEngine !== 'undefined' && RatingEngine.PARAMS.clampZMax) ? RatingEngine.PARAMS.clampZMax : 2.5;

  const rowsHtml = sorted.map(item => {
    const z = item.Z_score;
    const isPos = z >= 0;
    const pct = Math.min(50, (Math.abs(z) / maxZ) * 50);
    const barStyle = isPos
      ? `left:50%; width:${pct}%; background:#16a34a;`
      : `left:${50 - pct}%; width:${pct}%; background:#dc2626;`;
    const sign = item.Prispevek > 0 ? '+' : '';
    const contribColor = item.Prispevek >= 0 ? '#15803d' : '#b91c1c';

    return `
      <div style="display:grid; grid-template-columns:2fr 1fr 1.6fr 0.6fr; align-items:center; gap:12px; padding:6px 0; border-bottom:1px solid #f1f5f9; font-size:12px;">
        <div style="font-weight:600; color:#1e293b;">${item.Metrika} <span style="font-size:11px; color:#64748b; font-weight:400;">(${item.Vaha})</span></div>
        <div style="text-align:right; color:#64748b; font-variant-numeric:tabular-nums;"><strong style="color:#0f172a;">${item.Hodnota}</strong> / ${item.MedianLigy}</div>
        <div style="position:relative; height:9px; background:#f1f5f9; border-radius:5px; overflow:hidden;">
          <div style="position:absolute; left:50%; top:0; bottom:0; width:2px; background:#94a3b8; z-index:2;"></div>
          <div style="position:absolute; top:0; bottom:0; border-radius:3px; ${barStyle}"></div>
        </div>
        <div style="text-align:right; font-weight:700; color:${contribColor}; font-variant-numeric:tabular-nums;">${sign}${item.Prispevek.toFixed(2)}</div>
      </div>`;
  }).join('');

  const legendHtml = showLegend ? `
    <div style="margin-top:12px; padding:10px 12px; background:#f8fafc; border-radius:8px; font-size:11px; color:#475569; line-height:1.45;">
      <strong>Jak číst indexy:</strong> Výseče v grafu vyjadřují <strong>percentil (0–100)</strong> ve zvolené skupině, číslo v rámečku je reálná hodnota / 90 min.
      Rating (5,0–10,0; ligový medián = 6,6) vychází ze <strong>Z-score</strong> vůči hráčům na stejném postu (zelený pruh = nadprůměr, červený = podprůměr).
    </div>` : '';

  return `
    <div style="margin-top:22px; padding-top:18px; border-top:2px solid #e2e8f0;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div style="font-size:14px; font-weight:700; color:#0f172a; text-transform:uppercase; letter-spacing:0.04em;">
          Rozpad ratingu · Skupina ${player.ratingGroup}
        </div>
        <div style="display:flex; gap:8px; font-size:11px; font-weight:700;">
          <span style="padding:4px 8px; border-radius:6px; background:#f1f5f9; color:#334155;"><span style="position:relative; top:-3px;">Rating: ${player.rating.toFixed(1).replace('.', ',')}</span></span>
          <span style="padding:4px 8px; border-radius:6px; background:#f1f5f9; color:#334155;"><span style="position:relative; top:-3px;">Z_final: ${player.ratingZ > 0 ? '+' : ''}${player.ratingZ}</span></span>
          <span style="padding:4px 8px; border-radius:6px; background:#f1f5f9; color:#334155;"><span style="position:relative; top:-3px;">${mins} min</span></span>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:2fr 1fr 1.6fr 0.6fr; gap:12px; font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; padding-bottom:6px; border-bottom:1px solid #e2e8f0;">
        <div>Metrika (váha)</div>
        <div style="text-align:right;">Hráč / Medián</div>
        <div style="text-align:center;">Odchylka od mediánu (Z-score)</div>
        <div style="text-align:right;">Příspěvek</div>
      </div>
      ${rowsHtml}
      ${legendHtml}
    </div>`;
}

function buildPlayerBlockHtml(ctx) {
const cardClone = ctx.cardEl ? ctx.cardEl.cloneNode(true) : null;
  if (cardClone) {
    cardClone.style.display = 'block';
    cardClone.removeAttribute('id');
    cardClone.querySelectorAll('.card-gk-stats span').forEach(el => {
  if (el.textContent.trim() === 'Obdr. góly') {
    el.innerHTML = 'Obdr.<br>góly';
  }
});
    const overrideRow = cardClone.querySelector('.card-rating-override-row');
    if (overrideRow) {
      if (ctx.overrideGroup && ctx.overrideGroup !== 'AUTO') {
        overrideRow.innerHTML = `<span style="font-size:10px; font-weight:700; color:#64748b; text-transform:uppercase;">Hodnoceno jako: <strong style="color:#0f172a;">${ctx.overrideGroup}</strong></span>`;
      } else {
        overrideRow.remove();
      }
    }
    const badge = cardClone.querySelector('.rating-badge');
if (badge) {
  badge.style.display = 'inline-block';
  badge.style.height = '28px';
  badge.style.lineHeight = '10px';
  badge.style.padding = '0 8px';
  badge.style.boxSizing = 'border-box';
  badge.innerHTML = badge.textContent.trim();
}

    cardClone.querySelectorAll('.card-yellow, .card-red').forEach(el => {
      el.style.position = 'relative';
      el.style.top = '-4px';
    });
  }

return `
    <div style="display:grid; grid-template-columns:250px minmax(0, 1fr); gap:16px; align-items:center;">
      <div style="min-width:0;">
        <div style="font-size:11px; font-weight:700; color:${getBrandColor('secondary')}; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:6px;">
          ${ctx.teamName}
        </div>
        ${cardClone ? cardClone.outerHTML : ''}
      </div>
      <div style="display:flex; justify-content:center; align-items:center; min-width:0;">
        <img src="${ctx.chartImgUrl}" style="width:100%; height:auto; max-width:460px; max-height:460px; object-fit:contain; display:block;" />
      </div>
    </div>`;
}

async function exportPlayerPNG(prefix = '', mode = 'basic') {
  if (typeof html2canvas === 'undefined') {
    alert('Chybí knihovna html2canvas v <head>.');
    return;
  }

  const leftCtx = getExportPlayerContext(prefix, 'left');
  if (!leftCtx) {
    alert('Nejdřív vyber hráče.');
    return;
  }

  const isCompare = mode === 'compare' || mode === 'compare-extended';
  const isExtended = mode === 'extended' || mode === 'compare-extended';

  let rightCtx = null;
  if (isCompare) {
    rightCtx = getExportPlayerContext(prefix, 'right');
    if (!rightCtx) {
      alert('Pro export porovnání nejdřív zapni porovnání a vyber druhého hráče.');
      return;
    }
  }

  // Kontext filtrů pro hlavičku obrázku
  const minMins = document.getElementById('min-minutes-slider')?.value || 300;
  const posSelect = document.getElementById('position-filter-select');
  const isGK = leftCtx.playerData.ratingGroup === 'GK' || String(leftCtx.playerData.Position || '').toUpperCase().startsWith('GK');
  const posLabel = isGK ? 'Brankáři' : (posSelect ? posSelect.options[posSelect.selectedIndex]?.text : 'Celá liga');

  // Vytvoříme čistý exportní kontejner mimo obrazovku
  const exportRoot = document.createElement('div');
  exportRoot.style.cssText = `
    position: fixed;
    left: -99999px;
    top: 0;
    width: ${isCompare ? '1620px' : '860px'};
    background: #ffffff;
    padding: 28px 32px;
    font-family: 'Roboto', sans-serif;
    color: #111827;
    box-sizing: border-box;
  `;

  const subtitle = isCompare
    ? `Porovnání hráčů${isExtended ? ' (+ rozpad indexů)' : ''} · Min. ${minMins} min · Percentil: ${posLabel}`
    : `Skautingový profil · Min. ${minMins} min · Percentil: ${posLabel}`;

  let bodyHtml = '';
if (isCompare) {
    bodyHtml = `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:28px; align-items:start;">
        <div style="padding-right:14px; border-right:1px solid #e2e8f0;">
          ${buildPlayerBlockHtml(leftCtx)}
        </div>
        <div>
          ${buildPlayerBlockHtml(rightCtx)}
        </div>
      </div>`;

    if (isExtended) {
      bodyHtml += `
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:28px; align-items:start;">
          <div style="padding-right:14px; border-right:1px solid #e2e8f0;">
            ${buildBreakdownHtmlForExport(leftCtx.playerData, false)}
          </div>
          <div>
            ${buildBreakdownHtmlForExport(rightCtx.playerData, false)}
          </div>
        </div>
        <div style="margin-top:16px; padding:10px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; font-size:11px; color:#475569; line-height:1.45;">
          <strong>Jak číst indexy:</strong> Výseče v grafu vyjadřují <strong>percentil (0–100)</strong> ve zvolené skupině, číslo v rámečku je reálná hodnota / 90 min.
          Rating (5,0–10,0; ligový medián = 6,6) vychází ze <strong>Z-score</strong> vůči hráčům na stejném postu (zelený pruh = nadprůměr, červený = podprůměr).
        </div>`;
    }
  } else {
    bodyHtml = buildPlayerBlockHtml(leftCtx);
    if (isExtended) {
      bodyHtml += buildBreakdownHtmlForExport(leftCtx.playerData, true);
    }
  }

  exportRoot.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:16px; margin-bottom:20px; border-bottom:3px solid ${getBrandColor('secondary')};">
      <div style="display:flex; align-items:center; gap:12px;">
        <div style="width:40px; height:40px; border-radius:6px; background:${getBrandColor('secondary')}; color:#ffffff; font-weight:700; font-size:20px; text-align:center; line-height:22px; padding-top:0px; box-sizing:border-box;">:D</div>
        <div>
          <div style="font-size:18px; font-weight:700; letter-spacing:-0.02em;">HRÁČSKÁ <span style="color:#64748b; font-weight:300;">ANALYTIKA</span></div>
          <div style="font-size:11px; color:#64748b; text-transform:uppercase; font-weight:600;">${subtitle}</div>
        </div>
      </div>
      <div style="text-align:right; font-size:12px; font-weight:700; color:#1e293b;">
        Sezona 2026/27
      </div>
    </div>
    ${bodyHtml}
  `;

  document.body.appendChild(exportRoot);

  try {
    const canvas = await html2canvas(exportRoot, {
      scale: 3,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false
    });

    const sanitize = (str) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_');
    let filename = `${sanitize(leftCtx.playerName)}_profil.png`;
    if (mode === 'compare') filename = `${sanitize(leftCtx.playerName)}_vs_${sanitize(rightCtx.playerName)}.png`;
    if (mode === 'extended') filename = `${sanitize(leftCtx.playerName)}_rozsireny.png`;
    if (mode === 'compare-extended') filename = `${sanitize(leftCtx.playerName)}_vs_${sanitize(rightCtx.playerName)}_indexy.png`;

    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch (err) {
    console.error('Chyba při exportu PNG:', err);
    alert('Export se nepodařil – mrkni do konzole.');
  } finally {
    document.body.removeChild(exportRoot);
  }
}

function exportOpponentPDF() {
  const opp = document.getElementById('global-opponent')?.value;
  if (!opp) {
    alert('Nejdřív vyber soupeře v horní liště.');
    return;
  }

  // Půjčí si hotovou tabulku ligy z 1. záložky na 2. stránku PDF
  const slot = document.getElementById('print-league-table-slot');
  const leagueCard = document.getElementById('league-table-body')?.closest('.bg-white');
  if (slot && leagueCard) {
    slot.innerHTML = leagueCard.outerHTML;
  }

  const originalTitle = document.title;
  const cleanName = opp.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_');
  document.title = `Souper_${cleanName}`;
  renderPrintOpponentIntro(opp);

  window.print();

  setTimeout(() => {
    document.title = originalTitle;
    if (slot) slot.innerHTML = '';
  }, 500);
}
function renderPrintOpponentIntro(opp) {
  const slot = document.getElementById('print-opponent-intro-slot');
  if (!slot) return;

  if (!opp) {
    slot.innerHTML = '';
    return;
  }

  const myTeam = CONFIG.primaryTeam;

  // 1. Datové pokrytí soupeře (FAČR vs. ALL_MATCHES)
  const facrPlayed = FACR_MATCHES.filter(m => {
    if (!m['Score'] || !String(m['Score']).includes(':')) return false;
    const home = getTeamName(m['Home']);
    const away = getTeamName(m['Away']);
    return home === opp || away === opp;
  });

  const wyscoutOpp = ALL_MATCHES.filter(m => m.team === opp);
  const missing = [];
  facrPlayed.forEach(fm => {
    const home = getTeamName(fm['Home']);
    const away = getTeamName(fm['Away']);
    const isHome = home === opp;
    const against = isHome ? away : home;
    if (!wyscoutOpp.find(wm => wm.opponent === against)) {
      missing.push({
        opp: cleanTeamName(against),
        loc: isHome ? 'D' : 'V',
        date: fm['Date'] || '',
        score: fm['Score'] || ''
      });
    }
  });

  const total = facrPlayed.length;
  const have = Math.max(0, total - missing.length);
  const pct = total > 0 ? Math.round((have / total) * 100) : 0;

  const missingHtml = missing.length === 0
    ? `<div class="text-[11px] font-bold text-emerald-700 mt-1">100% datové pokrytí (všechna utkání k dispozici)</div>`
    : `<div class="text-[10px] font-bold text-gray-500 uppercase mt-1.5 mb-1">Chybí ve Wyscout datech (${missing.length}):</div>
       <div class="flex flex-wrap gap-1">
         ${missing.map(m => `
           <span class="inline-block bg-gray-100 border border-gray-200 rounded px-1.5 py-0.5 text-[10px] text-gray-700">
             <strong>${m.opp}</strong> (${m.loc}, ${m.score})
           </span>
         `).join('')}
       </div>`;

  // 2. Rychlé srovnání My vs. Soupeř (respektuje aktuální MATCHES / Rolling 5)
  const calcAvg = (teamName, prop) => {
    const ms = MATCHES.filter(m => m.team === teamName);
    if (!ms.length) return 0;
    return ms.reduce((s, m) => s + (Number(m[prop]) || 0), 0) / ms.length;
  };

  const getFormPills = (teamName) => {
    const ms = getFullTeamSchedule(teamName).slice(0, 5);

    if (!ms.length) return '<span style="font-size:10px; color:#94a3b8;">–</span>';
    return ms.map(m => {
      let bg = '#cbd5e1', color = '#1e293b', letter = 'R';
      if (m.goals > m.goalsAgainst) { bg = '#16a34a'; color = '#ffffff'; letter = 'V'; }
      else if (m.goals < m.goalsAgainst) { bg = getBrandColor('secondary'); color = '#ffffff'; letter = 'P'; }
      return `<span style="display:inline-flex; align-items:center; justify-content:center; width:16px; height:16px; border-radius:3px; font-size:9px; font-weight:700; background:${bg}; color:${color}; -webkit-print-color-adjust:exact; print-color-adjust:exact;">${letter}</span>`;
    }).join('');
  };

  const rows = [
    { label: 'xG / zápas', my: calcAvg(myTeam, 'xg').toFixed(2), op: calcAvg(opp, 'xg').toFixed(2) },
    { label: 'xGA / zápas', my: calcAvg(myTeam, 'xga').toFixed(2), op: calcAvg(opp, 'xga').toFixed(2) },
    { label: 'Držení míče', my: calcAvg(myTeam, 'possession').toFixed(1) + '%', op: calcAvg(opp, 'possession').toFixed(1) + '%' },
    { label: 'Presink (PPDA)', my: calcAvg(myTeam, 'ppda').toFixed(1), op: calcAvg(opp, 'ppda').toFixed(1) }
  ];

  slot.innerHTML = `
    <div class="grid grid-cols-2 gap-3 print-intro-grid">
      <!-- LEVÝ BLOK: POKRYTÍ DAT -->
      <div class="bg-white border border-gray-200 rounded-lg p-3 flex flex-col justify-between">
        <div>
          <div class="flex justify-between items-baseline border-b border-gray-100 pb-1 mb-1.5">
            <span class="text-[10px] font-black text-gray-500 uppercase tracking-wider">Pokrytí Wyscout dat</span>
            <span class="text-sm font-black text-gray-900 tabular-nums">${pct}% <span class="text-[10px] font-semibold text-gray-400">(${have}/${total} z.)</span></span>
          </div>
          <div class="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div class="h-full bg-slate-700 rounded-full" style="width:${pct}%"></div>
          </div>
          ${missingHtml}
        </div>
      </div>

      <!-- PRAVÝ BLOK: MY VS. SOUPEŘ + FORMA -->
      <div class="bg-white border border-gray-200 rounded-lg p-3">
        <div class="flex justify-between items-center border-b border-gray-100 pb-1 mb-1.5">
          <span class="text-[10px] font-black text-gray-500 uppercase tracking-wider">Srovnání & Forma (posl. 5)</span>
        </div>
        <table class="w-full text-[11px] tabular-nums">
          <thead>
            <tr class="text-[10px] text-gray-400 uppercase">
              <th class="text-left font-bold pb-1">Metrika</th>
              <th class="text-right font-bold text-brand-primary pb-1">${cleanTeamName(myTeam)}</th>
              <th class="text-right font-bold text-brand-secondary pb-1">${cleanTeamName(opp)}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            ${rows.map(r => `
              <tr>
                <td class="py-0.5 text-gray-600 font-medium">${r.label}</td>
                <td class="py-0.5 text-right font-bold text-brand-primary">${r.my}</td>
                <td class="py-0.5 text-right font-bold text-brand-secondary">${r.op}</td>
              </tr>
            `).join('')}
            <tr>
              <td class="pt-1.5 text-gray-600 font-medium">Forma</td>
              <td class="pt-1.5 text-right"><div class="inline-flex gap-0.5">${getFormPills(myTeam)}</div></td>
              <td class="pt-1.5 text-right"><div class="inline-flex gap-0.5">${getFormPills(opp)}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}
