// =========================================================
// js/dashboard.js – Ovládání UI, tabulky, filtry a start appky
// =========================================================

let currentSort = { col: null, desc: null };
let globalPizzaState = { mins: 300, pos: 'All', sp: false, gk: false };

// =========================================================
// INICIALIZACE A NAČTENÍ DAT
// =========================================================

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('min-minutes-slider')?.addEventListener('input', updatePizzaFilters);
document.getElementById('position-filter-select')?.addEventListener('change', updatePizzaFilters);
document.getElementById('our-min-minutes-slider')?.addEventListener('input', updatePizzaFilters);
document.getElementById('our-position-filter-select')?.addEventListener('change', updatePizzaFilters);
  Papa.parse(CONFIG.csvUrl, {
    download: true,
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
    complete: function(res) {
      if (res.data && res.data.length > 0) {
        MATCHES = normalizeData(res.data);
        ALL_MATCHES = [...MATCHES];
      } else {
        console.warn("Chyba G-Sheets, pouštím MOCK data.");
        MATCHES = getMockData();
        ALL_MATCHES = [...MATCHES];
      }

      Papa.parse(CONFIG.facrCsvUrl, {
        download: true,
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: function(resFacr) {
          FACR_MATCHES = resFacr.data;
          initApp();
        },
        error: function(err) {
          console.error("Chyba při stahování FAČR dat:", err);
          initApp();
        }
      });
    },
    error: () => {
      MATCHES = getMockData();
      ALL_MATCHES = [...MATCHES];
      initApp();
    }
  });
});

function initApp() {
  // 1. Datum poslední aktualizace
  const dates = MATCHES.map(m => new Date(m.date.split('.').reverse().join('-'))).sort((a, b) => b - a);
  if (dates.length > 0 && document.getElementById('snapshot-date')) {
    document.getElementById('snapshot-date').innerText = dates[0].toLocaleDateString('cs-CZ');
  }

  if (typeof calculateLeagueAverages === 'function') {
    calculateLeagueAverages();
  }

  // 2. Stažení hráčských dat (jen jednou při startu)
  if (typeof loadPlayersData === 'function') {
    loadPlayersData(() => {
      fillPlayerDropdown(CONFIG.ourTeam, 'our-player-select');
      renderOpponentKeyPlayers(CONFIG.ourTeam, 'our-key-players-container', 'our-');
      if (typeof initScoutingTab === 'function') initScoutingTab();
    });
  }

  // 3. Naplnění roletek týmů
  const allTeams = [...new Set(MATCHES.map(m => m.team))].sort();

  const myTeamSelect = document.getElementById('global-myteam');
  if (myTeamSelect) {
    myTeamSelect.innerHTML = '';
    allTeams.forEach(t => myTeamSelect.add(new Option(t, t)));
    myTeamSelect.value = CONFIG.primaryTeam;
  }

  const oppSelect = document.getElementById('global-opponent');
  if (oppSelect) {
    oppSelect.innerHTML = '<option value="">-- Zvolte soupeře --</option>';
    allTeams.forEach(t => oppSelect.add(new Option(t, t)));
  }

  // 4. Vykreslení dashboardu
  updateAll();
  setTimeout(() => {
    if (typeof renderConceptProfile === 'function') {
      renderConceptProfile();
    }
  }, 500);
}

// =========================================================
// NAVIGACE A HLAVNÍ PŘEKRESLENÍ
// =========================================================

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('nav button').forEach(btn => {
    btn.classList.remove('border-brand-secondary', 'text-gray-900');
    btn.classList.add('border-transparent', 'text-gray-500');
  });
  document.getElementById(`tab-${tabId}`).classList.remove('hidden');
  const activeBtn = document.getElementById(`tab-btn-${tabId}`);
  activeBtn.classList.remove('border-transparent', 'text-gray-500');
  activeBtn.classList.add('border-brand-secondary', 'text-gray-900');
  if (tabId === 'scouting' && typeof renderScoutingView === 'function') {
    renderScoutingView();}
}

function updateAll() {
  const safeRun = (fn, name) => {
    try {
      if (typeof fn === 'function') fn();
    } catch (error) {
      console.warn(`Chyba při vykreslování [${name}]:`, error);
    }
  };

  // Záložka 1: Přehled
  safeRun(renderHeroStats, 'renderHeroStats');
  safeRun(renderLeagueTable, 'renderLeagueTable');

  // Záložka 2: Vývoj a H2H
  safeRun(renderH2H, 'renderH2H');
  safeRun(renderForm, 'renderForm');
  safeRun(renderBigDataTracker, 'renderBigDataTracker');

  // Koncepce a grafy
  safeRun(updateConceptArea, 'updateConceptArea');
  safeRun(renderHorizontalBarChart, 'renderHorizontalBarChart');
  safeRun(renderScatterChart, 'renderScatterChart');
  safeRun(renderMetricsTable, 'renderMetricsTable');
  safeRun(renderHybridXPtsTable, 'renderHybridXPtsTable');

  // Triptych a Náš tým
  safeRun(renderTriptychCharts, 'renderTriptychCharts');
  safeRun(renderConceptProfile, 'renderConceptProfile');
  safeRun(() => renderTeamMatchesTable(CONFIG.ourTeam, 'club-matches-body'), 'renderTeamMatchesTable');
  safeRun(() => renderFormationAnalysis(CONFIG.ourTeam, 'our-formations-container'), 'renderFormationAnalysisOurTeam');
}

function updateMyTeam() {
  const selectedTeam = document.getElementById('global-myteam').value;
  if (selectedTeam) {
    CONFIG.primaryTeam = selectedTeam;
    if (document.getElementById('form-my-team-name')) {
      document.getElementById('form-my-team-name').textContent = selectedTeam;
    }
    updateAll();
    updateOpponentViews();
  }
}

function updateOpponentViews() {
  const opp = document.getElementById('global-opponent').value;

  document.getElementById('side-opponent-name').innerText = opp || 'Není vybrán';
  const oppMatches = MATCHES.filter(m => m.team === opp).sort((a, b) => new Date(b.date.split('.').reverse().join('-')) - new Date(a.date.split('.').reverse().join('-')));

  if (!opp) {
    document.getElementById('side-opponent-matches').innerHTML = '<div class="text-gray-500 italic text-xs">Vyberte soupeře v horní liště.</div>';
  } else {
    document.getElementById('side-opponent-matches').innerHTML = getFullTeamSchedule(opp).slice(0, 5).map(m => {
      const gf = m.goals;
      const ga = m.goalsAgainst;
      let resLetter = 'R';
      let resColor = 'bg-yellow-500 text-white';
      if (gf > ga) { resLetter = 'V'; resColor = 'bg-green-500 text-white'; }
      else if (gf < ga) { resLetter = 'P'; resColor = 'bg-red-500 text-white'; }

      return `
        <div class="flex justify-between items-center bg-gray-800 p-2.5 rounded border border-gray-700 mb-1.5">
          <div class="flex items-center gap-2.5">
            <div class="w-6 h-6 rounded flex items-center justify-center font-bold text-xs ${resColor}">${resLetter}</div>
            <div>
              <div class="font-bold text-white leading-tight">${cleanTeamName(m.opponent)}</div>
              <div class="text-[10px] text-gray-400 mt-0.5">${m.date} · ${m.isHome ? 'Doma' : 'Venku'}</div>
            </div>
          </div>
          <div class="text-right">
            <div class="font-bold text-white text-base leading-tight">${gf}:${ga}</div>
            <div class="text-[10px] text-brand-primary mt-0.5">${m.hasWyscout ? `xG ${m.xg.toFixed(1)}` : 'Bez Wyscout'}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  if (opp && document.getElementById('radarChart')) {
    renderRadarChart(opp);
  }

  document.getElementById('prep-opponent-title').innerText = opp ? `Příprava na: ${opp}` : 'Zvolte soupeře v hlavičce';
  if (opp) renderPrepTab(opp, oppMatches);

  renderLeagueTable();
  renderMetricsTable();
  renderScatterChart();
  renderHorizontalBarChart();
  renderBigDataTracker();
  renderH2H();
  renderForm();
  renderTriptychCharts();
  renderHybridXPtsTable();

  setTimeout(() => {
    if (typeof renderConceptProfile === 'function') renderConceptProfile();
  }, 300);

  if (typeof fillPlayerDropdown === 'function') {
    fillPlayerDropdown(opp, 'opponent-player-select', globalPizzaState.mins, globalPizzaState.sp, globalPizzaState.gk);
    const oppCard = document.getElementById('opponent-player-card');
    if (oppCard) oppCard.style.display = 'none';
    if (charts['opponent-pizza-canvas']) charts['opponent-pizza-canvas'].destroy();
    renderTeamMatchesTable(opp, 'opponent-matches-body');
    renderFormationAnalysis(opp, 'opponent-formations-container');
    renderOpponentKeyPlayers(opp);
  }
}

function toggleRollingForm() {
  const isRolling = document.getElementById('rolling-form-toggle').checked;

  if (isRolling) {
    let tempMatches = [];
    const teams = [...new Set(ALL_MATCHES.map(m => m.team))];
    teams.forEach(t => {
      let teamMatches = ALL_MATCHES.filter(m => m.team === t).sort((a, b) => {
        const dateA = new Date(a.date.split('.').reverse().join('-'));
        const dateB = new Date(b.date.split('.').reverse().join('-'));
        return dateB - dateA;
      });
      tempMatches.push(...teamMatches.slice(0, 5));
    });
    MATCHES = tempMatches;
  } else {
    MATCHES = [...ALL_MATCHES];
  }

  calculateLeagueAverages();
  updateAll();

  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : null;
  if (opp) updateOpponentViews();
}

// =========================================================
// TABULKY A KARTY (ZÁLOŽKY 1–4)
// =========================================================

function updateConceptArea() {
  const area = document.getElementById('concept-area-select').value;
  const columns = KONCEPCE[area];
  const metricSelect = document.getElementById('concept-metric-select');
  const currentVal = metricSelect ? metricSelect.value : '';

  if (metricSelect) {
    metricSelect.innerHTML = columns.map(col => `<option value="${col}">${t(col)}</option>`).join('');
    metricSelect.value = columns.includes(currentVal) ? currentVal : columns[0];
  }

  currentSort = { col: null, desc: null };
  renderMetricsTable();
  renderHorizontalBarChart();
}

function renderHeroStats() {
  const container = document.getElementById('hero-stats-container');
  if (!container) return;
  const me = CONFIG.primaryTeam;

  const calcMetricAvg = (teamName, key) => {
    let sum = 0, count = 0;
    MATCHES.forEach(m => {
      if (teamName === 'LIGA' || m.team === teamName) {
        if (m[key] !== undefined && m[key] !== null && m[key] !== '') {
          let v = parseFloat(m[key].toString().replace(',', '.'));
          if (!isNaN(v)) { sum += v; count++; }
        }
      }
    });
    return count > 0 ? sum / count : 0;
  };

  const myAvg = {
    xg: calcMetricAvg(me, 'xG'),
    xga: calcMetricAvg(me, 'xGA'),
    possession: calcMetricAvg(me, 'Possession %'),
    ppda: calcMetricAvg(me, 'PPDA')
  };

  const leagueAvg = {
    xg: calcMetricAvg('LIGA', 'xG'),
    xga: calcMetricAvg('LIGA', 'xGA'),
    possession: calcMetricAvg('LIGA', 'Possession %'),
    ppda: calcMetricAvg('LIGA', 'PPDA')
  };

  const buildCard = (title, valMe, valLeague, isDefenseMetric, isPercentage = false) => {
    let displayMe = isPercentage ? valMe.toFixed(1) + ' %' : valMe.toFixed(2);
    let displayLeague = isPercentage
      ? (valLeague ? valLeague.toFixed(1) + ' %' : '0.0 %')
      : (valLeague ? valLeague.toFixed(2) : '0.00');

    let isBetter = isDefenseMetric ? (valMe < valLeague) : (valMe > valLeague);
    let comparisonColor = isBetter ? 'text-green-600' : 'text-brand-secondary';
    let arrow = isBetter ? '▲' : '▼';
    if (!valLeague || valMe === valLeague) { comparisonColor = 'text-gray-500'; arrow = ''; }

    return `
      <div class="bg-white rounded-lg shadow-sm p-3 sm:p-5 border-l-4 border-brand-secondary flex flex-col justify-between min-w-0">
        <h3 class="text-[11px] sm:text-xs font-bold text-gray-500 uppercase tracking-wide leading-tight mb-1.5">${title}</h3>
        <div class="text-xl sm:text-3xl font-black text-gray-900 tabular-nums mb-1">${displayMe}</div>
        <div class="text-xs sm:text-sm font-semibold text-gray-400 mt-auto border-t border-gray-100 pt-1.5 sm:pt-2 flex justify-between items-center">
          <span>Liga: <span class="tabular-nums text-gray-600">${displayLeague}</span></span>
          <span class="${comparisonColor} text-xs font-bold" title="Porovnání s ligou">${arrow}</span>
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 mb-6">
      ${buildCard('Očekávané góly (xG)', myAvg.xg, leagueAvg.xg, false)}
      ${buildCard('Inkasované (xGA)', myAvg.xga, leagueAvg.xga, true)}
      ${buildCard('Držení míče', myAvg.possession, leagueAvg.possession, false, true)}
      ${buildCard('Presink (PPDA)', myAvg.ppda, leagueAvg.ppda, true)}
    </div>
  `;
}

function renderLeagueTable() {
  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : '';
  const teams = {};

Object.values(getFacrKody()).forEach(name => {
    teams[name] = { pts: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, z: 0 };
  });

  FACR_MATCHES.forEach(m => {
    if (!m['Score'] || !String(m['Score']).includes(':')) return;
    const homeName = getTeamName(m['Home']);
    const awayName = getTeamName(m['Away']);
    const rawScore = String(m['Score']).split('(')[0];
    const cleanScore = rawScore.replace(/[^\d:]/g, '');
    const [hgStr, agStr] = cleanScore.split(':');
    const hg = parseInt(hgStr);
    const ag = parseInt(agStr);
    if (isNaN(hg) || isNaN(ag)) return;

    if (!teams[homeName]) teams[homeName] = { pts: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, z: 0 };
    if (!teams[awayName]) teams[awayName] = { pts: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, z: 0 };

    teams[homeName].z++;
    teams[homeName].gf += hg;
    teams[homeName].ga += ag;
    if (hg > ag) { teams[homeName].pts += 3; teams[homeName].w++; }
    else if (hg === ag) { teams[homeName].pts += 1; teams[homeName].d++; }
    else { teams[homeName].l++; }

    teams[awayName].z++;
    teams[awayName].gf += ag;
    teams[awayName].ga += hg;
    if (ag > hg) { teams[awayName].pts += 3; teams[awayName].w++; }
    else if (ag === hg) { teams[awayName].pts += 1; teams[awayName].d++; }
    else { teams[awayName].l++; }
  });

  const sorted = Object.entries(teams).sort((a, b) => {
    if (b[1].pts !== a[1].pts) return b[1].pts - a[1].pts;
    return (b[1].gf - b[1].ga) - (a[1].gf - a[1].ga);
  });

  document.getElementById('league-table-body').innerHTML = sorted.map((s, i) => {
    const isMe = s[0] === CONFIG.primaryTeam;
    const isOpp = s[0] === opp;

    let rowClass = 'hover:bg-gray-50';
    let nameClass = 'text-gray-900';
    if (isMe) { rowClass = 'bg-brand-primary-soft font-bold row-stripe-primary'; nameClass = 'text-brand-primary'; }
else if (isOpp) { rowClass = 'bg-brand-secondary-soft font-bold row-stripe-secondary'; nameClass = 'text-brand-secondary'; }

    const gd = s[1].gf - s[1].ga;
    const ppg = s[1].z > 0 ? (s[1].pts / s[1].z).toFixed(2) : '0.00';
    const gdSign = gd > 0 ? '+' : '';
    const gdColor = gd > 0 ? 'text-green-600' : (gd < 0 ? 'text-red-600' : 'text-gray-400');

    return `
      <tr class="${rowClass}">
        <td class="py-2 px-2 flex gap-1.5 items-center"><span class="w-4 inline-block text-gray-400 text-xs font-normal">${i + 1}.</span> <span class="${nameClass}">${s[0]}</span></td>
        <td class="py-2 px-1 text-center">${s[1].z}</td>
        <td class="py-2 px-1 text-center text-gray-400">${s[1].w}</td>
        <td class="py-2 px-1 text-center text-gray-400">${s[1].d}</td>
        <td class="py-2 px-1 text-center text-gray-400">${s[1].l}</td>
        <td class="py-2 px-2 text-center">${s[1].gf}:${s[1].ga}</td>
        <td class="py-2 px-1 text-center font-bold ${gdColor}">${gdSign}${gd}</td>
        <td class="py-2 px-2 text-center font-bold text-gray-900">${s[1].pts}</td>
        <td class="py-2 px-1 text-center text-xs text-gray-500 font-mono">${ppg}</td>
      </tr>
    `;
  }).join('');
}

function sortTableBy(col) {
  if (currentSort.col === col) {
    currentSort.desc = !currentSort.desc;
  } else {
    currentSort.col = col;
    const reverseSort = ['PPDA', 'xGA', 'Losses', 'LowLosses', 'MediumLosses', 'HighLosses', 'Goals against', 'Shots against', 'Shots against_ontarget'];
    currentSort.desc = !reverseSort.some(r => col.includes(r));
  }
  renderMetricsTable();
}

function renderMetricsTable() {
  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : '';
  const area = document.getElementById('concept-area-select') ? document.getElementById('concept-area-select').value : '1';
  const columnsToRender = KONCEPCE[area];

  if (!currentSort.col || !columnsToRender.includes(currentSort.col)) {
    currentSort.col = columnsToRender[0];
    const reverseSort = ['PPDA', 'xGA', 'Losses', 'LowLosses', 'MediumLosses', 'HighLosses', 'Goals against', 'Shots against', 'Shots against_ontarget'];
    currentSort.desc = !reverseSort.some(r => currentSort.col.includes(r));
  }

  const teams = {};
  MATCHES.forEach(m => {
    if (!teams[m.team]) teams[m.team] = { count: 0, stats: {} };
    teams[m.team].count++;
    columnsToRender.forEach(col => {
      if (teams[m.team].stats[col] === undefined) teams[m.team].stats[col] = 0;
      teams[m.team].stats[col] += (m[col] || 0);
    });
  });

  const data = Object.entries(teams).map(s => {
    const d = s[1];
    let rowObj = { name: s[0] };
    columnsToRender.forEach(col => { rowObj[col] = d.stats[col] / d.count; });
    return rowObj;
  });

  data.sort((a, b) => currentSort.desc ? (b[currentSort.col] - a[currentSort.col]) : (a[currentSort.col] - b[currentSort.col]));

  const thead = document.getElementById('metrics-table-head');
  const tbody = document.getElementById('metrics-table-body');

  let headHtml = '<tr><th class="py-3 px-3 sticky left-0 bg-gray-50 z-10 font-bold border-b border-gray-200">Tým</th>';
  columnsToRender.forEach(col => {
    let sortIcon = '';
    let textClass = 'text-gray-500';
    if (currentSort.col === col) {
      sortIcon = currentSort.desc ? ' <span class="text-brand-secondary ml-1">▼</span>' : ' <span class="text-brand-secondary ml-1">▲</span>';
      textClass = 'text-brand-secondary font-bold';
    } else {
      sortIcon = ' <span class="text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity text-[10px] ml-1">▼</span>';
    }
    headHtml += `<th onclick="sortTableBy('${col}')" class="py-3 px-2 text-right leading-tight max-w-[100px] whitespace-normal break-words cursor-pointer select-none group hover:bg-gray-200 transition-colors ${textClass}" title="Klikněte pro seřazení podle: ${col}">${t(col)}${sortIcon}</th>`;
  });
  headHtml += '</tr>';
  thead.innerHTML = headHtml;

  tbody.innerHTML = data.map(row => {
    const isMe = row.name === CONFIG.primaryTeam;
    const isOpp = row.name === opp;
    let rowClass = 'group hover:bg-gray-100 transition-colors';
    let nameClass = 'text-gray-900';

    if (isMe) { rowClass = 'group bg-brand-primary-soft font-bold hover:brightness-95 transition'; nameClass = 'text-brand-primary'; }
    else if (isOpp) { rowClass = 'group bg-brand-secondary-soft font-bold hover:brightness-95 transition'; nameClass = 'text-brand-secondary'; }

    let stickyBg = isMe ? 'bg-brand-primary-soft' : (isOpp ? 'bg-brand-secondary-soft' : 'bg-white group-hover:bg-gray-100 transition-colors');
    let rowHtml = `<tr class="${rowClass}"><td class="py-2 px-3 sticky left-0 ${stickyBg} ${nameClass}">${row.name}</td>`;

    columnsToRender.forEach(col => {
      let val = row[col] || 0;
      let displayVal = val.toFixed(1);
      let textClass = 'text-gray-700';

      if (currentSort.col === col) textClass = 'text-gray-900 font-semibold';
      else if (col.includes('%')) textClass = 'text-gray-500';

      if (col.includes('xG') || col.includes('xGA') || col === 'Goals' || col === 'Average pass length' || col === 'Average shot distance') {
        displayVal = val.toFixed(2);
      } else if (col.includes('%')) {
        displayVal = val.toFixed(1) + '%';
      } else if (val > 30) {
        displayVal = Math.round(val);
      }

      rowHtml += `<td class="py-2 px-2 text-right ${textClass}">${displayVal}</td>`;
    });

    rowHtml += '</tr>';
    return rowHtml;
  }).join('');
}

function renderTeamMatchesTable(teamName, tbodyId) {
  try {
    if (!teamName) return;
    const matches = getFullTeamSchedule(teamName);

    const tbody = document.getElementById(tbodyId);
    if (tbody) {
      tbody.innerHTML = matches.map(m => {
        if (!m.hasWyscout) {
          return `
            <tr class="bg-gray-50/70 text-gray-400 italic border-b last:border-0">
              <td class="py-2 px-3">${m.date || '-'}</td>
              <td class="py-2 px-3 font-semibold text-gray-500">${m.opponent || '-'}</td>
              <td class="py-2 px-2 text-center">${m.isHome ? 'Doma' : 'Venku'}</td>
              <td class="py-2 px-2 text-center font-bold not-italic text-gray-600">${m.score || '-:-'}</td>
              <td class="py-2 px-2 text-center">—</td>
              <td class="py-2 px-2 text-right">—</td>
              <td class="py-2 px-2 text-right">—</td>
              <td class="py-2 px-2 text-right">—</td>
              <td class="py-2 px-2 text-right">—</td>
              <td class="py-2 px-2 text-right">—</td>
            </tr>
          `;
        }

        const xg = Number(m.xg) || 0;
        const xga = Number(m.xga) || 0;
        const ppda = Number(m.ppda) || 0;
        const diff = (xg - xga).toFixed(2);
        const rawScheme = m['Scheme'] ? String(m['Scheme']) : (m['Formation'] ? String(m['Formation']) : '-');
        const formace = rawScheme !== '-' ? rawScheme.split('(')[0].trim() : '-';

        return `
          <tr class="hover:bg-gray-50 border-b last:border-0">
            <td class="py-2 px-3 text-gray-500">${m.date || '-'}</td>
            <td class="py-2 px-3 font-bold">${m.opponent || '-'}</td>
            <td class="py-2 px-2 text-center text-gray-400">${m.isHome ? 'Doma' : 'Venku'}</td>
            <td class="py-2 px-2 text-center font-bold">${m.score || '-:-'}</td>
            <td class="py-2 px-2 text-center text-indigo-700 font-bold tabular-nums">${formace}</td>
            <td class="py-2 px-2 text-right tabular-nums">${xg.toFixed(2)}</td>
            <td class="py-2 px-2 text-right text-gray-400 tabular-nums">${xga.toFixed(2)}</td>
            <td class="py-2 px-2 text-right font-bold tabular-nums ${diff >= 0 ? 'text-emerald-600' : 'text-red-600'}">${diff >= 0 ? '+' + diff : diff}</td>
            <td class="py-2 px-2 text-right tabular-nums">${m.shots || 0}</td>
            <td class="py-2 px-2 text-right text-brand-primary tabular-nums">${ppda.toFixed(1)}</td>
          </tr>
        `;
      }).join('');
    }
  } catch (error) {
    console.warn("Chyba při kreslení tabulky pro " + teamName + ":", error);
  }
}

function renderPrepTab(opp, matches) {
  const calcAvgSafe = (dataset, possibleKeys) => {
    let sum = 0, count = 0;
    dataset.forEach(m => {
      for (let k of possibleKeys) {
        if (m[k] !== undefined && m[k] !== null && !isNaN(parseFloat(m[k]))) {
          sum += parseFloat(m[k]);
          count++;
          break;
        }
      }
    });
    return count > 0 ? sum / count : 0;
  };

  const dnaOpp = {
    poss: calcAvgSafe(matches, ['Possession %', 'possession', 'Possession, %']),
    long: calcAvgSafe(matches, ['Long passes%', 'Long pass %', 'Long pass%', 'Long passes %']),
    ppda: calcAvgSafe(matches, ['PPDA', 'ppda']),
    crosses: calcAvgSafe(matches, ['Crosses']),
    passLen: calcAvgSafe(matches, ['Average pass length']),
    clearances: calcAvgSafe(matches, ['Clearances'])
  };

  const dnaLg = {
    poss: calcAvgSafe(MATCHES, ['Possession %', 'possession', 'Possession, %']),
    long: calcAvgSafe(MATCHES, ['Long passes%', 'Long pass %', 'Long pass%', 'Long passes %']),
    ppda: calcAvgSafe(MATCHES, ['PPDA', 'ppda']),
    crosses: calcAvgSafe(MATCHES, ['Crosses']),
    passLen: calcAvgSafe(MATCHES, ['Average pass length']),
    clearances: calcAvgSafe(MATCHES, ['Clearances'])
  };

  const renderDnaBar = (label, val, lgVal, isReversed, min, max) => {
    if (!val || !lgVal) return '';
    let pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    let lgPct = Math.max(0, Math.min(100, ((lgVal - min) / (max - min)) * 100));
    let isExtreme = isReversed ? (val < lgVal) : (val > lgVal);
    let color = isExtreme ? 'bg-indigo-600' : 'bg-gray-400';

    return `
      <div>
        <div class="flex justify-between text-xs font-bold mb-1.5 text-gray-700">
          <span>${label}</span>
          <span class="tabular-nums">${val.toFixed(1)} <span class="text-gray-400 font-normal ml-1"> (Liga: ${lgVal.toFixed(1)})</span></span>
        </div>
        <div class="relative w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
          <div class="absolute top-0 left-0 h-full ${color} rounded-full transition-all" style="width: ${pct}%"></div>
          <div class="absolute top-0 w-1 h-full bg-gray-900 z-10 rounded-full" style="left: ${lgPct}%" title="Ligový průměr"></div>
        </div>
      </div>`;
  };

  const dnaContainer = document.getElementById('opp-tactical-dna');
  if (dnaContainer) {
    dnaContainer.innerHTML = `
      ${renderDnaBar('Držení míče [%]', dnaOpp.poss, dnaLg.poss, false, 35, 65)}
      ${renderDnaBar('Délka přihrávky [m]', dnaOpp.passLen, dnaLg.passLen, false, 10, 30)}
      ${renderDnaBar('Podíl dlouhých přihrávek [%]', dnaOpp.long, dnaLg.long, false, 0, 100)}
      ${renderDnaBar('Odkopy (Clearances)', dnaOpp.clearances, dnaLg.clearances, false, 5, 50)}
      ${renderDnaBar('Intenzita presinku [PPDA - méně je víc]', dnaOpp.ppda, dnaLg.ppda, true, 4, 16)}
      ${renderDnaBar('Centry do vápna', dnaOpp.crosses, dnaLg.crosses, false, 0, 50)}
    `;
  }

  const split = (isH) => {
    const ms = matches.filter(m => m.isHome === isH);
    if (!ms.length) return { c: 0, xg: 0, xga: 0, sh: 0, ppda: 0 };
    return {
      c: ms.length,
      xg: ms.reduce((s, m) => s + m.xg, 0) / ms.length,
      xga: ms.reduce((s, m) => s + m.xga, 0) / ms.length,
      sh: ms.reduce((s, m) => s + m.shots, 0) / ms.length,
      ppda: ms.reduce((s, m) => s + m.ppda, 0) / ms.length
    };
  };

  const d = split(1), v = split(0);
  document.getElementById('opp-splits-body').innerHTML = `
    <tr><td class="py-2 px-2 font-bold">Doma</td><td class="text-center">${d.c}</td><td class="text-right">${d.xg.toFixed(2)}</td><td class="text-right text-gray-400">${d.xga.toFixed(2)}</td><td class="text-right">${d.sh.toFixed(1)}</td><td class="text-right text-brand-primary">${d.ppda.toFixed(1)}</td></tr>
    <tr><td class="py-2 px-2 font-bold">Venku</td><td class="text-center">${v.c}</td><td class="text-right">${v.xg.toFixed(2)}</td><td class="text-right text-gray-400">${v.xga.toFixed(2)}</td><td class="text-right">${v.sh.toFixed(1)}</td><td class="text-right text-brand-primary">${v.ppda.toFixed(1)}</td></tr>
  `;

  const avg = { xg: d.xg * 0.5 + v.xg * 0.5, xga: d.xga * 0.5 + v.xga * 0.5, ppda: d.ppda * 0.5 + v.ppda * 0.5 };
  let hyp = '';
  if (avg.xg > LEAGUE_AVG.xg + 0.3) hyp += '<li><strong>Silná ofenziva:</strong> Tým si trvale tvoří více šancí než zbytek ligy. Prověřit na videu výstavbu do křídelních prostor.</li>';
  if (avg.xga > LEAGUE_AVG.xga + 0.3) hyp += '<li><strong>Prostupná obrana:</strong> Soupeř inkasuje vysoké xGA. Zaměřit se na chování jejich stoperů při zisku míče v prostřední třetině.</li>';
  if (d.xg > v.xg + 0.5) hyp += '<li><strong>Velký rozdíl hřiště:</strong> Soupeř je doma ofenzivně mnohem silnější než venku.</li>';
  if (hyp === '') hyp = '<li>Soupeř nevybočuje statisticky výrazně z ligového průměru.</li>';
  document.getElementById('opp-hypotheses').innerHTML = hyp;
}

function renderH2H() {
  const select = document.getElementById('h2h-concept-select');
  const thead = document.getElementById('h2h-head');
  const tbody = document.getElementById('h2h-body');
  if (!thead || !tbody) return;

  if (select && select.options.length === 0) {
    const sourceSelect = document.getElementById('concept-area-select');
    if (sourceSelect) select.innerHTML = sourceSelect.innerHTML;
    else if (typeof KONCEPCE !== 'undefined') Object.keys(KONCEPCE).forEach(k => select.add(new Option(k, k)));
  }

  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : '';
  const me = CONFIG.primaryTeam;
  let area = select && select.value ? select.value : Object.keys(KONCEPCE)[0];
  let columns = KONCEPCE[area] || ['xg', 'xga', 'possession', 'ppda'];

  let statsMe = { count: 0, data: {} };
  let statsOpp = { count: 0, data: {} };
  let statsLeague = { count: 0, data: {} };
  columns.forEach(c => { statsMe.data[c] = 0; statsOpp.data[c] = 0; statsLeague.data[c] = 0; });

  MATCHES.forEach(m => {
    if (m.team && (m.stats_available === 1 || m.xg !== undefined)) {
      statsLeague.count++;
      columns.forEach(c => statsLeague.data[c] += (parseFloat(m[c]) || 0));
      if (m.team === me) { statsMe.count++; columns.forEach(c => statsMe.data[c] += (parseFloat(m[c]) || 0)); }
      if (m.team === opp) { statsOpp.count++; columns.forEach(c => statsOpp.data[c] += (parseFloat(m[c]) || 0)); }
    }
  });

  thead.innerHTML = `<tr>
    <th class="py-2 px-2 bg-gray-200 border border-gray-300 text-gray-700 font-bold text-sm text-left">Metrika</th>
    <th class="py-2 px-2 bg-brand-primary-soft border border-gray-300 text-brand-primary font-bold text-center text-sm w-1/4">${me}</th>
    <th class="py-2 px-2 bg-brand-secondary-soft border border-gray-300 text-brand-secondary font-bold text-center text-sm w-1/4">${opp || 'Soupeř'}</th>
    <th class="py-2 px-2 bg-slate-100 border border-gray-300 text-slate-700 font-bold text-center text-sm w-1/4">Průměr ligy</th>
  </tr>`;

  tbody.innerHTML = columns.map(col => {
    let valMe = statsMe.count ? (statsMe.data[col] / statsMe.count) : 0;
    let valOpp = statsOpp.count ? (statsOpp.data[col] / statsOpp.count) : 0;
    let valLeague = statsLeague.count ? (statsLeague.data[col] / statsLeague.count) : 0;

    let displayMe = (valMe > 30 && !col.includes('%')) ? Math.round(valMe) : valMe.toFixed(2);
    let displayOpp = (valOpp > 30 && !col.includes('%')) ? Math.round(valOpp) : valOpp.toFixed(2);
    let displayLeague = (valLeague > 30 && !col.includes('%')) ? Math.round(valLeague) : valLeague.toFixed(2);

    if (col.includes('%')) { displayMe += '%'; displayOpp += '%'; displayLeague += '%'; }

    const reverseSort = ['PPDA', 'xGA', 'Losses', 'LowLosses', 'MediumLosses', 'HighLosses', 'Goals against', 'Shots against'];
    const isDefense = reverseSort.some(r => col.toLowerCase().includes(r.toLowerCase()));

    let meBeatsLeague = isDefense ? (valMe < valLeague) : (valMe > valLeague);
    let oppBeatsLeague = isDefense ? (valOpp < valLeague) : (valOpp > valLeague);

    let classMe = meBeatsLeague ? 'font-bold text-green-800 bg-green-100' : 'text-red-700 bg-red-50';
    let classOpp = oppBeatsLeague ? 'font-bold text-green-800 bg-green-100' : 'text-red-700 bg-red-50';
    if (!valLeague) { classMe = 'text-gray-700'; classOpp = 'text-gray-700'; }

    return `<tr class="hover:bg-gray-100 transition-colors">
      <td class="py-1 px-2 border border-gray-300 text-sm font-semibold text-gray-800">${t(col)}</td>
      <td class="py-1 px-2 border border-gray-300 text-sm text-center tabular-nums ${classMe}">${displayMe}</td>
      <td class="py-1 px-2 border border-gray-300 text-sm text-center tabular-nums ${classOpp}">${displayOpp}</td>
      <td class="py-1 px-2 border border-gray-300 text-sm text-center tabular-nums text-slate-600 bg-slate-50 font-medium">${displayLeague}</td>
    </tr>`;
  }).join('');
}

function renderForm() {
  const bodyMe = document.getElementById('form-my-team-body');
  const bodyOpp = document.getElementById('form-opp-team-body');
  if (!bodyMe || !bodyOpp) return;

  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : '';
  const me = CONFIG.primaryTeam;

  if (document.getElementById('form-my-team-name')) document.getElementById('form-my-team-name').textContent = me;
  if (document.getElementById('form-opp-team-name')) document.getElementById('form-opp-team-name').textContent = opp || 'Soupeř';

  const matchesMe = getFullTeamSchedule(me).slice(0, 5);
const matchesOpp = getFullTeamSchedule(opp).slice(0, 5);

  function buildFormHtml(matchList) {
    if (matchList.length === 0) return '<div class="text-sm text-gray-400 italic py-2">Zatím nejsou k dispozici žádná data o zápasech.</div>';
    return matchList.map(m => {
      let resClass = 'bg-gray-300 text-gray-800';
      let resLetter = 'R';
      if (m.goals > m.goalsAgainst) { resClass = 'bg-green-500 text-white'; resLetter = 'V'; }
      else if (m.goals < m.goalsAgainst) { resClass = 'bg-brand-secondary text-white'; resLetter = 'P'; }

      let scoreStr = m.score ? m.score : `${m.goals}:${m.goalsAgainst}`;
      return `<div class="flex items-center justify-between border-b border-gray-200 py-2 hover:bg-gray-50 px-1 rounded transition-colors">
        <div class="flex items-center gap-3">
          <span class="w-7 h-7 flex items-center justify-center rounded text-sm font-bold shadow-sm ${resClass}">${resLetter}</span>
          <span class="text-xs text-gray-500 tabular-nums font-medium">${m.date}</span>
        </div>
        <div class="text-sm font-semibold text-gray-800 truncate px-2 text-right flex-1" title="${m.opponent}">${m.opponent}</div>
        <div class="text-base font-black tabular-nums tracking-tighter text-gray-900 w-10 text-right">${scoreStr}</div>
      </div>`;
    }).join('');
  }

  bodyMe.innerHTML = buildFormHtml(matchesMe);
  bodyOpp.innerHTML = buildFormHtml(matchesOpp);
}

function renderConceptProfile() {
  const container = document.getElementById('concept-profile-container');
  if (!container) return;

  const oppSelect = document.getElementById('global-opponent');
  const profileOpp = oppSelect ? oppSelect.value : '';
  if (!profileOpp) {
    container.innerHTML = '<div class="text-gray-500 italic text-sm">Vyberte soupeře v hlavičce pro zobrazení profilu.</div>';
    return;
  }

  const CATEGORY_NAMES = {
    "1": "Přímočarost a postup vpřed",
    "2": "Odvaha a hrozba kolem boxu",
    "3": "Efektivita a zakončení",
    "4": "Aktivní obrana a presing",
    "5": "Přepínání po zisku a ztrátě",
    "6": "Hernost a kontrola míče",
    "7": "Standardní situace",
    "8": "Gegenpressing a okamžitý zisk"
  };

 let html = '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">';
  const parseProfileNum = (val) => {
    if (val === undefined || val === null || val === '') return NaN;
    if (typeof val === 'number') return val;
    return parseFloat(val.toString().replace(',', '.'));
  };

  for (const [catKey, metrics] of Object.entries(KONCEPCE)) {
    let categoryName = CATEGORY_NAMES[catKey] || catKey;
    const topTwo = (Array.isArray(metrics) ? metrics : []).slice(0, 2);

    html += `<div class="bg-white rounded-lg shadow-sm p-3 border-t-2 border-slate-800 flex flex-col gap-2">
              <h3 class="text-xs font-black text-gray-800 border-b border-gray-100 pb-1.5 uppercase tracking-wide truncate" title="${categoryName}">${categoryName}</h3>
              <div class="grid grid-cols-2 lg:grid-cols-1 gap-2">`;

const myTeam = CONFIG.primaryTeam;

    topTwo.forEach(metric => {
      let oppSum = 0, oppCount = 0;
      let mySum = 0, myCount = 0;
      let leagueSum = 0, leagueCount = 0;

      MATCHES.forEach(m => {
        if (m.team) {
          let val = parseProfileNum(m[metric]);
          if (!isNaN(val)) {
            leagueSum += val; leagueCount++;
            if (m.team === profileOpp) { oppSum += val; oppCount++; }
            if (m.team === myTeam) { mySum += val; myCount++; }
          }
        }
      });

      let oppAvg = oppCount ? (oppSum / oppCount) : 0;
      let myAvg = myCount ? (mySum / myCount) : 0;
      let leagueAvg = leagueCount ? (leagueSum / leagueCount) : 0;
      let diff = oppAvg - leagueAvg;

      let isPct = metric.includes('%') || metric.toLowerCase().includes('pct');
      let formatVal = (v) => isPct ? v.toFixed(1) + '%' : (v > 20 && !isPct ? Math.round(v) : v.toFixed(2));
      let formatDiff = (v) => {
        let num = isPct ? v.toFixed(1) : (Math.abs(v) > 10 && !isPct ? Math.round(v) : v.toFixed(2));
        return (v > 0 ? '+' : '') + num + (isPct ? '%' : '');
      };

      const reverseSort = ['PPDA', 'xGA', 'Losses', 'LowLosses', 'MediumLosses', 'HighLosses', 'Goals against', 'Shots against'];
      const isDefense = reverseSort.some(r => metric.toLowerCase().includes(r.toLowerCase()));
      let oppIsBetter = isDefense ? (diff < 0) : (diff > 0);
      let diffColor = diff === 0 ? 'text-gray-400' : (oppIsBetter ? 'text-green-600' : 'text-red-500');

      html += `
        <div class="flex flex-col bg-slate-50 px-2.5 py-2 rounded border border-slate-100 min-w-0">
          <span class="text-[10px] font-bold text-gray-500 uppercase mb-1 truncate" title="${t(metric)}">${t(metric)}</span>
          <div class="flex justify-between items-baseline gap-1">
            <span class="text-base font-black text-slate-900 leading-none tabular-nums">${formatVal(oppAvg)}</span>
            <span class="text-xs font-black ${diffColor} tabular-nums" title="Rozdíl soupeře proti ligovému průměru">${formatDiff(diff)}</span>
          </div>
          <div class="flex justify-between items-center text-[10px] mt-1.5 pt-1 border-t border-slate-200/70 tabular-nums">
            <span class="text-gray-400 font-semibold">Liga: ${formatVal(leagueAvg)}</span>
            <span class="text-brand-primary font-bold">${cleanTeamName(myTeam)}: ${formatVal(myAvg)}</span>
          </div>
        </div>
      `;
    });

    html += `</div></div>`;
  }

  html += '</div>';
  container.innerHTML = html;
}

function renderBigDataTracker() {
  const tracker = document.getElementById('big-data-tracker');
  if (!tracker) return;

  const myTeam = CONFIG.primaryTeam;
  const oppSelect = document.getElementById('global-opponent');
  const oppTeam = oppSelect ? oppSelect.value : '';

  tracker.className = 'w-full grid grid-cols-1 lg:grid-cols-2 gap-6 transition-all duration-300';

  const buildTeamCard = (teamName, isOpponent) => {
    if (!teamName) {
      return `
        <div class="bg-gray-50 border border-gray-200 rounded-lg p-6 flex flex-col justify-center items-center text-gray-400 h-full min-h-[160px]">
          <span class="text-2xl mb-2">🔍</span>
          <span class="text-sm font-bold uppercase tracking-wider">Vyberte soupeře v hlavičce</span>
        </div>`;
    }

    const facrPlayed = FACR_MATCHES.filter(m => {
      if (!m['Score'] || !String(m['Score']).includes(':')) return false;
      const home = getTeamName(m['Home']);
      const away = getTeamName(m['Away']);
      return home === teamName || away === teamName;
    });

    const wyscoutMatches = ALL_MATCHES.filter(m => m.team === teamName);
    let missing = [];
    facrPlayed.forEach(fm => {
      const home = getTeamName(fm['Home']);
      const away = getTeamName(fm['Away']);
      const isHome = home === teamName;
      const opp = isHome ? away : home;
      if (!wyscoutMatches.find(wm => wm.opponent === opp)) {
        missing.push({ opp, isHome, date: fm['Date'] || '?', score: fm['Score'] });
      }
    });

    const total = facrPlayed.length;
    const have = total - missing.length;
    const pct = total > 0 ? Math.round((have / total) * 100) : 0;
    const title = isOpponent ? `Soupeř: ${teamName}` : `Náš tým: ${teamName}`;

    let html = `
      <div class="bg-white border border-gray-200 rounded-lg p-5 flex flex-col shadow-sm">
        <h3 class="text-xs font-black text-gray-500 uppercase tracking-widest mb-4 border-b border-gray-100 pb-2">${title}</h3>
        <div class="flex flex-col sm:flex-row gap-6 items-start h-full">
          <div class="flex-shrink-0 w-full sm:w-1/3 flex flex-col justify-center">
            <div class="text-4xl font-black text-gray-700 leading-none tabular-nums tracking-tighter mb-1">${pct}%</div>
            <div class="text-xs font-bold text-gray-400 mb-3 tabular-nums">Dostupných ${have} z ${total} utkání</div>
            <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden shadow-inner">
              <div class="h-full bg-gray-400 transition-all duration-1000 ease-out rounded-full" style="width: ${pct}%"></div>
            </div>
          </div>
          <div class="flex-1 w-full flex flex-col justify-center min-h-[80px]">`;

    if (missing.length === 0) {
      html += `
        <div class="flex items-center gap-3 text-gray-500">
          <span class="text-2xl">✨</span>
          <div>
            <h4 class="text-sm font-bold text-gray-700">100% datové pokrytí</h4>
            <p class="text-[10px] uppercase tracking-wide opacity-80 mt-0.5">Kompletní vzorek z FAČR</p>
          </div>
        </div>`;
    } else {
      html += `
        <h4 class="text-[11px] font-bold text-gray-600 mb-2 uppercase tracking-wide">Chybějící Wyscout data (${missing.length})</h4>
        <div class="flex flex-col gap-1.5 max-h-[100px] overflow-y-auto pr-1 custom-scrollbar">
          ${missing.map(m => `
            <div class="flex justify-between items-center bg-gray-50 border border-gray-100 p-2 rounded">
              <div class="flex flex-col leading-tight">
                <span class="text-[9px] text-gray-400 font-bold uppercase tracking-wider">${m.date} · ${m.isHome ? 'Doma' : 'Venku'}</span>
                <span class="text-xs font-bold text-gray-700 truncate max-w-[120px]" title="${m.opp}">${cleanTeamName(m.opp)}</span>
              </div>
              <div class="text-[11px] font-bold text-gray-500 bg-white border border-gray-200 px-1.5 py-0.5 rounded shadow-sm">${m.score}</div>
            </div>
          `).join('')}
        </div>`;
    }

    html += `</div></div></div>`;
    return html;
  };

  tracker.innerHTML = buildTeamCard(myTeam, false) + buildTeamCard(oppTeam, true);
}

function renderHybridXPtsTable() {
  const container = document.getElementById('hybrid-xpts-body');
  if (!container) return;

  const oppSelect = document.getElementById('global-opponent');
  const currentOpponent = oppSelect ? oppSelect.value : '';

  let teams = {};
Object.values(getFacrKody()).forEach(name => {
    teams[name] = { z: 0, actualPts: 0, hybridPts: 0, dataMatches: 0 };
  });

  const poisson = (k, lambda) => {
    let p = Math.exp(-lambda);
    for (let i = 1; i <= k; i++) p *= (lambda / i);
    return p;
  };

  FACR_MATCHES.forEach(m => {
    if (!m['Score'] || !String(m['Score']).includes(':')) return;
    const homeName = getTeamName(m['Home']);
    const awayName = getTeamName(m['Away']);
    const rawScore = String(m['Score']).split('(')[0];
    const cleanScore = rawScore.replace(/[^\d:]/g, '');
    const [hgStr, agStr] = cleanScore.split(':');
    const hg = parseInt(hgStr);
    const ag = parseInt(agStr);
    if (isNaN(hg) || isNaN(ag)) return;

    if (!teams[homeName]) teams[homeName] = { z: 0, actualPts: 0, hybridPts: 0, dataMatches: 0 };
    if (!teams[awayName]) teams[awayName] = { z: 0, actualPts: 0, hybridPts: 0, dataMatches: 0 };

    teams[homeName].z++;
    teams[awayName].z++;

    let hAct = hg > ag ? 3 : (hg === ag ? 1 : 0);
    let aAct = ag > hg ? 3 : (hg === ag ? 1 : 0);
    teams[homeName].actualPts += hAct;
    teams[awayName].actualPts += aAct;

    const wMatch = ALL_MATCHES.find(wm => wm.team === homeName && wm.opponent === awayName && wm.isHome === 1);
    if (wMatch && wMatch.xg !== undefined && wMatch.xga !== undefined && wMatch.xg !== null) {
      let hWinProb = 0, drawProb = 0, aWinProb = 0;
      for (let h = 0; h <= 5; h++) {
        for (let a = 0; a <= 5; a++) {
          let prob = poisson(h, wMatch.xg) * poisson(a, wMatch.xga);
          if (h > a) hWinProb += prob;
          else if (h === a) drawProb += prob;
          else aWinProb += prob;
        }
      }
      const totalProb = hWinProb + drawProb + aWinProb;
      teams[homeName].hybridPts += ((hWinProb / totalProb) * 3) + (drawProb / totalProb);
      teams[awayName].hybridPts += ((aWinProb / totalProb) * 3) + (drawProb / totalProb);
      teams[homeName].dataMatches++;
      teams[awayName].dataMatches++;
    } else {
      teams[homeName].hybridPts += hAct;
      teams[awayName].hybridPts += aAct;
    }
  });

  const sorted = Object.entries(teams).sort((a, b) => b[1].hybridPts - a[1].hybridPts || b[1].actualPts - a[1].actualPts);

  container.innerHTML = sorted.map((s, i) => {
    const tName = s[0], d = s[1];
    if (d.z === 0) return '';

    const isMe = tName === CONFIG.primaryTeam;
    const isOpp = tName === currentOpponent;
    const diff = d.actualPts - d.hybridPts;
    const diffStr = diff > 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1);

    let diffClass = diff >= 2.5 ? 'text-red-600 bg-red-50/50 font-bold' : (diff <= -2.5 ? 'text-emerald-600 bg-emerald-50/50 font-bold' : 'text-gray-500');
    let rowClass = 'hover:bg-gray-50';
    let nameClass = 'text-gray-900';

   if (isMe) { rowClass = 'bg-brand-primary-soft font-bold row-stripe-primary'; nameClass = 'text-brand-primary'; }
else if (isOpp) { rowClass = 'bg-brand-secondary-soft font-bold row-stripe-secondary'; nameClass = 'text-brand-secondary'; }

    return `
      <tr class="${rowClass} transition-colors">
        <td class="py-2.5 px-3 flex items-center text-sm"><span class="text-gray-400 w-5 inline-block text-xs font-normal">${i + 1}.</span> <span class="${nameClass}">${tName}</span></td>
        <td class="py-2.5 px-2 text-center text-gray-500 tabular-nums">${d.z}</td>
        <td class="py-2.5 px-2 text-center text-gray-400 text-xs tabular-nums">${d.dataMatches} / ${d.z}</td>
        <td class="py-2.5 px-2 text-center font-bold text-gray-800 tabular-nums">${d.actualPts}</td>
        <td class="py-2.5 px-2 text-center font-black text-indigo-700 text-base tabular-nums bg-indigo-50/50">${d.hybridPts.toFixed(1)}</td>
        <td class="py-2.5 px-2 text-center text-xs tabular-nums ${diffClass} rounded-r">${diffStr}</td>
      </tr>
    `;
  }).join('');
}

function renderFormationAnalysis(teamName, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!teamName) {
    container.innerHTML = `<div class="text-sm text-gray-400 italic p-4 text-center">Vyberte tým pro zobrazení formací.</div>`;
    return;
  }

  const matches = ALL_MATCHES.filter(m => m.team === teamName);
  let formations = {};

  matches.forEach(m => {
    let form = m['Scheme'] || m['scheme'] || m['Formation'] || m['formation'];
    if (form && typeof form === 'string' && form.trim() !== '-' && form.trim() !== '') {
      form = form.split('(')[0].trim();
    } else {
      form = 'Neznámá';
    }

    if (!formations[form]) formations[form] = { count: 0, xg: 0, xga: 0, shots: 0, ppda: 0 };
    formations[form].count++;
    formations[form].xg += (Number(m.xg) || 0);
    formations[form].xga += (Number(m.xga) || 0);
    formations[form].shots += (Number(m.shots) || 0);
    formations[form].ppda += (Number(m.ppda) || 0);
  });

  let formArray = Object.keys(formations).map(key => {
    let f = formations[key];
    return {
      name: key, count: f.count,
      xg: f.xg / f.count, xga: f.xga / f.count,
      shots: f.shots / f.count, ppda: f.ppda / f.count
    };
  }).sort((a, b) => b.count - a.count);

  if (formArray.length === 0) {
    container.innerHTML = `<div class="text-sm text-gray-400 italic p-4 text-center">K tomuto týmu zatím chybí data o formacích.</div>`;
    return;
  }

  let html = `
    <table class="w-full text-left font-sans">
      <thead class="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
        <tr>
          <th class="py-3 px-3">Formace</th>
          <th class="py-3 px-2 text-center">Zápasy</th>
          <th class="py-3 px-2 text-center">Útok (xG)</th>
          <th class="py-3 px-2 text-center">Obrana (xGA)</th>
          <th class="py-3 px-2 text-center border-l border-gray-200">Rozdíl (xG Diff)</th>
          <th class="py-3 px-2 text-center">PPDA</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-gray-100">`;

  formArray.forEach(f => {
    let diff = f.xg - f.xga;
    let diffStr = diff > 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2);
    let diffClass = diff >= 0.4 ? 'text-emerald-600 bg-emerald-50 font-bold' : (diff <= -0.4 ? 'text-red-600 bg-red-50 font-bold' : 'text-gray-600');

    html += `
      <tr class="hover:bg-gray-50 transition-colors">
        <td class="py-2.5 px-3 font-bold text-gray-900">${f.name}</td>
        <td class="py-2.5 px-2 text-center font-bold text-gray-500 tabular-nums">${f.count}</td>
        <td class="py-2.5 px-2 text-center text-gray-800 tabular-nums">${f.xg.toFixed(2)}</td>
        <td class="py-2.5 px-2 text-center text-gray-800 tabular-nums">${f.xga.toFixed(2)}</td>
        <td class="py-2.5 px-2 text-center text-sm tabular-nums border-l border-gray-100 rounded ${diffClass}">${diffStr}</td>
        <td class="py-2.5 px-2 text-center text-gray-500 text-sm tabular-nums">${f.ppda.toFixed(1)}</td>
      </tr>`;
  });

  html += `</tbody></table>`;
  container.innerHTML = html;
}

// =========================================================
// HRÁČSKÉ ROLETKY, FILTRY A SPLIT-SCREEN POROVNÁNÍ
// =========================================================

function fillPlayerDropdown(teamName, selectElementId, minMins = 0, reqSetPieces = false, onlyGK = false) {
  const selectEl = document.getElementById(selectElementId);
  if (!selectEl || !teamName) return;

  const teamPlayers = PLAYERS_DATA.filter(p => {
    let playerTeam = p['Team'] || p['Team within selected timeframe'] || p['team'] || "";
    if (playerTeam.trim() !== teamName.trim()) return false;

    let mins = parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
    if (mins < minMins) return false;

    if (reqSetPieces) {
      let rohy = parseFloat(p['Corners per 90']) || 0;
      let primaky = parseFloat(p['Free kicks per 90']) || 0;
      let penalty = parseFloat(p['Penalties taken']) || 0;
      if ((rohy + primaky + penalty) === 0) return false;
    }

    if (onlyGK) {
      const pos = String(p['Position'] || p.Pozice || '').toUpperCase();
      if (!pos.includes('GK')) return false;
    }

    return true;
  });

  teamPlayers.sort((a, b) => {
    const rA = a.rating !== null && a.rating !== undefined ? a.rating : -1;
    const rB = b.rating !== null && b.rating !== undefined ? b.rating : -1;
    if (rB !== rA) return rB - rA;
    return (a.Player || "").localeCompare(b.Player || "");
  });

  selectEl.innerHTML = '<option value="">-- Vyber hráče --</option>';
  teamPlayers.forEach(p => {
    let pos = p.Position || p.OriginalPosition || p.Pozice || "";
    let posText = pos ? ` (${pos})` : '';
    let ratingText = (p.rating !== null && p.rating !== undefined)
      ? ` ★ ${p.rating.toFixed(1).replace('.', ',')}`
      : ' · —';
    selectEl.innerHTML += `<option value="${p.Player}">${p.Player}${posText}${ratingText}</option>`;
  });

  selectEl.disabled = (teamPlayers.length === 0);
}

function updatePizzaFilters() {
  let oppMins = parseInt(document.getElementById('min-minutes-slider').value) || 0;
  let ourMins = parseInt(document.getElementById('our-min-minutes-slider').value) || 0;
  globalPizzaState.mins = (oppMins !== globalPizzaState.mins) ? oppMins : ourMins;

  let oppPos = document.getElementById('position-filter-select').value;
  let ourPos = document.getElementById('our-position-filter-select').value;
  globalPizzaState.pos = (oppPos !== globalPizzaState.pos) ? oppPos : ourPos;

  let oppSp = document.getElementById('set-pieces-toggle').checked;
  let ourSp = document.getElementById('our-set-pieces-toggle').checked;
  globalPizzaState.sp = (oppSp !== globalPizzaState.sp) ? oppSp : ourSp;

  let oppGk = document.getElementById('gk-only-toggle')?.checked || false;
  let ourGk = document.getElementById('our-gk-only-toggle')?.checked || false;
  globalPizzaState.gk = (oppGk !== globalPizzaState.gk) ? oppGk : ourGk;

  document.getElementById('min-minutes-slider').value = globalPizzaState.mins;
  document.getElementById('our-min-minutes-slider').value = globalPizzaState.mins;
  document.getElementById('min-minutes-val').innerText = globalPizzaState.mins;
  document.getElementById('our-min-minutes-val').innerText = globalPizzaState.mins;

  document.getElementById('position-filter-select').value = globalPizzaState.pos;
  document.getElementById('our-position-filter-select').value = globalPizzaState.pos;

  document.getElementById('set-pieces-toggle').checked = globalPizzaState.sp;
  document.getElementById('our-set-pieces-toggle').checked = globalPizzaState.sp;

  if (document.getElementById('gk-only-toggle')) document.getElementById('gk-only-toggle').checked = globalPizzaState.gk;
  if (document.getElementById('our-gk-only-toggle')) document.getElementById('our-gk-only-toggle').checked = globalPizzaState.gk;

  const oppTeam = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : "";
  const oppCompareTeam = document.getElementById('compare-team-select') ? document.getElementById('compare-team-select').value : "";
  const ourTeam = CONFIG.ourTeam;
  const ourCompareTeam = document.getElementById('our-compare-team-select') ? document.getElementById('our-compare-team-select').value : "";

  const getVal = (id) => document.getElementById(id) ? document.getElementById(id).value : "";
  const selectedPlayers = {
    opp: getVal('opponent-player-select'),
    oppComp: getVal('compare-player-select'),
    our: getVal('our-player-select'),
    ourComp: getVal('our-compare-player-select')
  };

  if (oppTeam) fillPlayerDropdown(oppTeam, 'opponent-player-select', globalPizzaState.mins, globalPizzaState.sp, globalPizzaState.gk);
  if (oppCompareTeam) fillPlayerDropdown(oppCompareTeam, 'compare-player-select', globalPizzaState.mins, globalPizzaState.sp, globalPizzaState.gk);
  fillPlayerDropdown(ourTeam, 'our-player-select', globalPizzaState.mins, globalPizzaState.sp, globalPizzaState.gk);
  if (ourCompareTeam) fillPlayerDropdown(ourCompareTeam, 'our-compare-player-select', globalPizzaState.mins, globalPizzaState.sp, globalPizzaState.gk);

  const handleChartRedraw = (selectId, savedPlayer, teamName, canvasId, cardId) => {
    const selectEl = document.getElementById(selectId);
    if (savedPlayer && selectEl && Array.from(selectEl.options).some(opt => opt.value === savedPlayer)) {
      selectEl.value = savedPlayer;
      renderPizzaChart(savedPlayer, teamName, canvasId, cardId);
    } else {
      if (selectEl) selectEl.value = "";
      const card = document.getElementById(cardId);
      if (card) card.style.display = 'none';
      if (charts[canvasId]) charts[canvasId].destroy();
    }
  };

  handleChartRedraw('opponent-player-select', selectedPlayers.opp, oppTeam, 'opponent-pizza-canvas', 'opponent-player-card');
  handleChartRedraw('compare-player-select', selectedPlayers.oppComp, oppCompareTeam, 'compare-pizza-canvas', 'compare-player-card');
  handleChartRedraw('our-player-select', selectedPlayers.our, ourTeam, 'our-pizza-canvas', 'our-player-card');
  handleChartRedraw('our-compare-player-select', selectedPlayers.ourComp, ourCompareTeam, 'our-compare-pizza-canvas', 'our-compare-player-card');
}

function toggleCompareMode(prefix = '') {
  const isChecked = document.getElementById(prefix + 'compare-toggle').checked;
  const leftSide = document.getElementById(prefix + 'scouting-left');
  const rightSide = document.getElementById(prefix + 'scouting-right');
  const wrapper = document.getElementById(prefix + 'scouting-wrapper');

  if (isChecked) {
    if (wrapper) wrapper.classList.add('gap-6');

    leftSide.classList.remove('w-full', 'min-w-full');
    leftSide.classList.add('w-[90vw]', 'min-w-[90vw]', 'lg:w-[calc(50%_-_12px)]', 'lg:min-w-[calc(50%_-_12px)]');

    rightSide.classList.remove('w-0', 'min-w-0', 'opacity-0', 'overflow-hidden');
    rightSide.classList.add('w-[90vw]', 'min-w-[90vw]', 'lg:w-[calc(50%_-_12px)]', 'lg:min-w-[calc(50%_-_12px)]', 'opacity-100', 'lg:border-l', 'lg:border-gray-200', 'lg:pl-6');

    const teamSelect = document.getElementById(prefix + 'compare-team-select');
    if (teamSelect && teamSelect.options.length <= 1) {
      const currentCat = CONFIG.category || 'U19';
      const validTeams = [...new Set(
        PLAYERS_DATA
          .filter(p => !p.Kategorie || String(p.Kategorie).trim() === currentCat)
          .map(p => String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim())
          .filter(t => t !== '')
      )].sort();

      validTeams.forEach(t => teamSelect.add(new Option(t, t)));

      const targetPreFill = prefix === ''
        ? CONFIG.primaryTeam
        : (document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : null);

      if (targetPreFill && validTeams.includes(targetPreFill)) {
        teamSelect.value = targetPreFill;
        compareTeamChanged(prefix);
      }
    }
  } else {
    if (wrapper) wrapper.classList.remove('gap-6');

    leftSide.classList.add('w-full', 'min-w-full');
    leftSide.classList.remove('w-[90vw]', 'min-w-[90vw]', 'lg:w-[calc(50%_-_12px)]', 'lg:min-w-[calc(50%_-_12px)]');

    rightSide.classList.add('w-0', 'min-w-0', 'opacity-0', 'overflow-hidden');
    rightSide.classList.remove('w-[90vw]', 'min-w-[90vw]', 'lg:w-[calc(50%_-_12px)]', 'lg:min-w-[calc(50%_-_12px)]', 'opacity-100', 'lg:border-l', 'lg:border-gray-200', 'lg:pl-6');
  }
}

function compareTeamChanged(prefix = '') {
  const selectedTeam = document.getElementById(prefix + 'compare-team-select').value;
  const playerSelect = document.getElementById(prefix + 'compare-player-select');
  const card = document.getElementById(prefix + 'compare-player-card');
  const canvasId = prefix + 'compare-pizza-canvas';

  if (card) card.style.display = 'none';
  if (charts[canvasId]) charts[canvasId].destroy();

  if (selectedTeam) {
    fillPlayerDropdown(selectedTeam, prefix + 'compare-player-select', globalPizzaState.mins, globalPizzaState.sp, globalPizzaState.gk);
  } else {
    playerSelect.innerHTML = '<option value="">-- Vyberte hráče --</option>';
    playerSelect.disabled = true;
  }
}

function selectOpponentPlayerFromCard(playerName, prefix = '') {
  const isOur = prefix === 'our-';
  const team = isOur ? CONFIG.ourTeam : document.getElementById('global-opponent')?.value;
  const selectId = isOur ? 'our-player-select' : 'opponent-player-select';
  const canvasId = isOur ? 'our-pizza-canvas' : 'opponent-pizza-canvas';
  const cardId = isOur ? 'our-player-card' : 'opponent-player-card';

  const select = document.getElementById(selectId);
  if (!team || !select) return;

  if (!Array.from(select.options).some(o => o.value === playerName)) {
    select.add(new Option(playerName, playerName));
  }
  select.value = playerName;
  renderPizzaChart(playerName, team, canvasId, cardId);
  select.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

let keyPlayersSortMode = { '': 'rating', 'our-': 'rating' };

function setKeyPlayersSort(mode, opp, containerId, prefix) {
  keyPlayersSortMode[prefix] = mode;
  renderOpponentKeyPlayers(opp, containerId, prefix);
}

function renderOpponentKeyPlayers(opp, containerId = 'opponent-key-players-container', prefix = '') {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!opp || !PLAYERS_DATA || PLAYERS_DATA.length === 0) {
    container.innerHTML = '<div class="text-sm text-gray-400 italic">Vyberte soupeře v hlavičce...</div>';
    return;
  }

  const teamPlayers = PLAYERS_DATA.filter(p => {
    const pTeam = (p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim();
    return pTeam === opp.trim();
  });

  if (teamPlayers.length === 0) {
    container.innerHTML = '<div class="text-sm text-gray-400 italic">Pro tohoto soupeře chybí hráčská data.</div>';
    return;
  }

  const sortMode = keyPlayersSortMode[prefix] || 'rating';
  const isMins = sortMode === 'minutes';

  const getMins = p => parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
  const getMatches = p => parseInt(p['Matches played'] || p['Matches']) || 0;
  const getRatingVal = p => (p.rating !== null && p.rating !== undefined) ? p.rating : -1;
  const num = (p, keys) => {
    const v = getSafeMetric(p, keys);
    return v !== null ? v : 0;
  };
  const fmt = (val, dec = 2) => Number(val || 0).toFixed(dec);

  const getPrimaryLine = (p) => {
    const grp = p.ratingGroup;
    if (grp === 'GK') return 'GK';
    if (grp === 'CB' || grp === 'FB') return 'DEF';
    if (grp === 'CM' || grp === 'AMW') return 'MID';
    if (grp === 'CF') return 'ATT';

    const firstPos = String(p.Position || p.OriginalPosition || p.Pozice || '').split(',')[0].trim();
    const gen = getGeneralPosition(firstPos);
    if (gen === 'Brankář') return 'GK';
    if (gen === 'Obrana') return 'DEF';
    if (gen === 'Záloha') return 'MID';
    if (gen === 'Útok') return 'ATT';
    return 'OTHER';
  };
const isWinger = (p) => {
    const firstPos = String(p.Position || p.OriginalPosition || p.Pozice || '')
      .split(',')[0].trim().toUpperCase().replace(/[0-9]/g, '');
    return ['LW', 'RW', 'LWF', 'RWF', 'WF'].includes(firstPos);
  };

  // 1. Střelci / Útočníci a křídla (Top 3)
  const topScorers = isMins
    ? [...teamPlayers]
        .filter(p => getPrimaryLine(p) === 'ATT' || isWinger(p))
        .sort((a, b) => getMins(b) - getMins(a))
        .slice(0, 3)
    : [...teamPlayers]
        .filter(p => getPrimaryLine(p) !== 'GK')
        .sort((a, b) => (num(b, ['Goals']) - num(a, ['Goals'])) || (num(b, ['xG']) - num(a, ['xG'])) || (getMins(b) - getMins(a)))
        .slice(0, 3);

  const scorerNames = new Set(topScorers.map(p => p.Player));

  // 2. Top 3 záložníci (bez duplicit z útočníků/křídel)
  const topMidfielders = [...teamPlayers]
    .filter(p => getPrimaryLine(p) === 'MID' && !scorerNames.has(p.Player))
    .sort((a, b) => isMins
      ? (getMins(b) - getMins(a))
      : ((getRatingVal(b) - getRatingVal(a)) || (num(b, ['Shot assists per 90']) - num(a, ['Shot assists per 90'])) || (getMins(b) - getMins(a))))
    .slice(0, 3);

  // 3. Top 3 obránci (CB / FB)
  const topDefenders = [...teamPlayers]
    .filter(p => getPrimaryLine(p) === 'DEF')
    .sort((a, b) => isMins
      ? (getMins(b) - getMins(a))
      : ((getRatingVal(b) - getRatingVal(a)) || (getMins(b) - getMins(a))))
    .slice(0, 3);

  // 4. Top 2 brankáři (podle ratingu / podle minut)
  const topGKs = [...teamPlayers]
    .filter(p => getPrimaryLine(p) === 'GK')
    .sort((a, b) => isMins
      ? (getMins(b) - getMins(a))
      : ((getRatingVal(b) - getRatingVal(a)) || (getMins(b) - getMins(a))))
    .slice(0, 2);

  const renderPlayerRow = (p, statsHtml) => {
    const pos = p.Position || p.OriginalPosition || p.Pozice || '-';
    const safeName = String(p.Player || '').replace(/'/g, "\\'");
    const badge = typeof renderRatingBadge === 'function' ? renderRatingBadge(p.rating, p.Player, opp) : '';

    return `
      <div onclick="selectOpponentPlayerFromCard('${safeName}', '${prefix}')"
           class="group p-3 bg-slate-50 border border-slate-200 rounded-md flex flex-col gap-2 cursor-pointer hover:border-brand-secondary/60 hover:bg-white transition-colors"
           title="Zobrazit Pizza graf">
        <div class="flex justify-between items-center gap-2">
          <div class="min-w-0">
            <div class="font-bold text-base text-gray-900 group-hover:text-brand-secondary transition-colors truncate">
              ${p.Player}
            </div>
            <div class="text-xs text-gray-500 font-semibold">${pos} · ${getMins(p)}' (${getMatches(p)} z.)</div>
          </div>
          <div class="flex-shrink-0" onclick="event.stopPropagation()">${badge}</div>
        </div>
        <div class="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-200/70">
          ${statsHtml}
        </div>
      </div>`;
  };

  const statCell = (label, val) => `
    <div class="bg-white rounded px-2 py-1.5 border border-slate-100">
      <div class="text-[11px] text-gray-400 uppercase font-bold leading-tight truncate">${label}</div>
      <div class="font-black text-sm text-gray-800 tabular-nums mt-0.5">${val}</div>
    </div>`;

  const scorersHtml = topScorers.map(p => renderPlayerRow(p, `
    ${statCell('Góly (xG)', `${num(p, ['Goals'])} (${fmt(num(p, ['xG']), 1)})`)}
    ${statCell('Střely / 90', fmt(num(p, ['Shots per 90']), 2))}
    ${statCell('Vápno / 90', fmt(num(p, ['Touches in box per 90']), 2))}
  `)).join('');

  const midsHtml = topMidfielders.map(p => renderPlayerRow(p, `
    ${statCell('Přihr. stř. / 90', fmt(num(p, ['Shot assists per 90']), 2))}
    ${statCell('Progr. přihr.', fmt(num(p, ['Progressive passes per 90']), 1))}
    ${statCell('Vyvezení / 90', fmt(num(p, ['Progressive runs per 90']), 2))}
  `)).join('');

  const defsHtml = topDefenders.map(p => renderPlayerRow(p, `
    ${statCell('Obr. soub. %', `${Math.round(num(p, ['Defensive duels won %']))}%`)}
    ${statCell('Hlavičky %', `${Math.round(num(p, ['Aerial duels won %']))}%`)}
    ${statCell('Progr. přihr.', fmt(num(p, ['Progressive passes per 90']), 1))}
  `)).join('');

  const gksHtml = topGKs.map(p => {
    let prev = num(p, ['Prevented goals per 90_GK', 'Prevented goals per 90']);
    if (Math.abs(prev) > 10) prev = prev / 1000;
    return renderPlayerRow(p, `
      ${statCell('Save rate', `${Math.round(num(p, ['Save rate %_GK', 'Save rate, %_GK', 'Save rate %', 'Save rate, %']))}%`)}
      ${statCell('Prev. g. / 90', (prev > 0 ? '+' : '') + fmt(prev, 2))}
      ${statCell('Exits / 90', fmt(num(p, ['Exits per 90_GK', 'Exits per 90']), 2))}
    `);
  }).join('');

  // 5. Exekutoři standardek
  const spEligible = teamPlayers.filter(p => getMins(p) >= 300);

  const topCorners = spEligible
    .filter(p => num(p, ['Corners per 90']) > 0)
    .sort((a, b) => num(b, ['Corners per 90']) - num(a, ['Corners per 90']))
    .slice(0, 2);

  const topFK = spEligible
    .filter(p => num(p, ['Free kicks per 90']) > 0)
    .sort((a, b) => num(b, ['Free kicks per 90']) - num(a, ['Free kicks per 90']))
    .slice(0, 2);

  const topPens = [...teamPlayers]
    .filter(p => num(p, ['Penalties taken']) > 0)
    .sort((a, b) => num(b, ['Penalties taken']) - num(a, ['Penalties taken']))
    .slice(0, 3);

  const fmtSP = (arr, key, dec) => arr.length
    ? arr.map(p => `<span class="font-bold text-gray-800">${p.Player}</span> <span class="text-gray-500">(${fmt(num(p, [key]), dec)})</span>`).join(' · ')
    : '<span class="text-gray-400 italic">Bez dat</span>';

  const safeOpp = String(opp).replace(/'/g, "\\'");
  const btnActive = 'bg-brand-secondary text-white shadow-sm';
  const btnInactive = 'text-gray-600 hover:text-gray-900';

  container.innerHTML = `
    <div class="flex justify-end mb-3 no-print">
      <div class="inline-flex bg-gray-200 p-1 rounded-lg text-xs font-bold">
        <button onclick="setKeyPlayersSort('rating', '${safeOpp}', '${containerId}', '${prefix}')"
                class="px-3 py-1.5 rounded-md transition ${!isMins ? btnActive : btnInactive}">
          Podle ratingu
        </button>
        <button onclick="setKeyPlayersSort('minutes', '${safeOpp}', '${containerId}', '${prefix}')"
                class="px-3 py-1.5 rounded-md transition ${isMins ? btnActive : btnInactive}">
          Podle minut
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 kp-print-grid">
      <div class="bg-white border border-gray-200 rounded-lg p-4 border-t-4 border-purple-600 space-y-2.5">
        <h3 class="text-xs font-black text-gray-700 uppercase tracking-wider">
          ${isMins ? 'Útočníci (Podle minutáže)' : 'Top 3 střelci (Hrozba v zakončení)'}
        </h3>
        ${scorersHtml || '<div class="text-xs text-gray-400 italic">Bez dat</div>'}
      </div>

      <div class="bg-white border border-gray-200 rounded-lg p-4 border-t-4 border-blue-600 space-y-2.5">
        <h3 class="text-xs font-black text-gray-700 uppercase tracking-wider">Top 3 záložníci (Tvůrci hry)</h3>
        ${midsHtml || '<div class="text-xs text-gray-400 italic">Bez dat</div>'}
      </div>

      <div class="bg-white border border-gray-200 rounded-lg p-4 border-t-4 border-emerald-600 space-y-2.5">
        <h3 class="text-xs font-black text-gray-700 uppercase tracking-wider">Top 3 obránci (CB / FB)</h3>
        ${defsHtml || '<div class="text-xs text-gray-400 italic">Bez dat</div>'}
      </div>

      <div class="bg-white border border-gray-200 rounded-lg p-4 border-t-4 border-brand-secondary space-y-2.5">
        <h3 class="text-xs font-black text-gray-700 uppercase tracking-wider">
          ${isMins ? 'Brankáři (Podle minutáže)' : 'Brankáři (Podle ratingu)'}
        </h3>
        ${gksHtml || '<div class="text-xs text-gray-400 italic">Bez dat</div>'}
      </div>
    </div>

    <div class="mt-5 bg-white border border-gray-200 rounded-lg p-5 border-l-4 border-brand-primary shadow-sm">
      <div class="text-base font-black text-gray-800 uppercase tracking-wider mb-3">
        Hlavní exekutoři standardních situací
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm kp-sp-grid">
        <div class="bg-slate-50 p-3 rounded border border-slate-100">
          <span class="text-xs text-gray-500 font-bold uppercase block mb-1">🚩 Rohy (/ 90 min)</span>
          <div class="text-sm leading-snug">${fmtSP(topCorners, 'Corners per 90', 2)}</div>
        </div>
        <div class="bg-slate-50 p-3 rounded border border-slate-100">
          <span class="text-xs text-gray-500 font-bold uppercase block mb-1">🎯 Přímé kopy (/ 90 min)</span>
          <div class="text-sm leading-snug">${fmtSP(topFK, 'Free kicks per 90', 2)}</div>
        </div>
        <div class="bg-slate-50 p-3 rounded border border-slate-100">
          <span class="text-xs text-gray-500 font-bold uppercase block mb-1">⚽ Penalty (celkem)</span>
          <div class="text-sm leading-snug">${fmtSP(topPens, 'Penalties taken', 0)}</div>
        </div>
      </div>
    </div>
  `;
}