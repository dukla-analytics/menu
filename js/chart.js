// =========================================================
// js/charts.js – Veškeré Chart.js grafy a Pizza vizualizace
// =========================================================

let charts = {};

if (typeof Chart !== 'undefined' && typeof ChartDataLabels !== 'undefined') {
  Chart.register(ChartDataLabels);
}

// =========================================================
// KONFIGURACE HRÁČSKÝCH PIZZA GRAFŮ (POLE + BRANKÁŘI)
// =========================================================

const metricKeys = [
  'Successful defensive actions per 90', 'Defensive duels won %', 'Aerial duels per 90', 'Aerial duels won %',
  'Accurate passes %', 'Progressive passes per 90', 'Accurate progressive passes %', 'Passes to final third per 90',
  'PAdj Interceptions', 'Dribbles per 90', 'Progressive runs per 90', 'Shot assists per 90',
  'xG per 90', 'Shots per 90', 'Touches in box per 90', 'Offensive duels won %'
];

const pizzaLabels = [
  ['Úspěšné obr.', 'akce / 90'], ['Úsp. obr.', 'soubojů %'], ['Hlavičkové', 'souboje / 90'], ['Úspěšnost', 'hlaviček %'],
  ['Úspěšnost', 'přihrávek %'], ['Progresivní', 'přihr. / 90'], ['Úsp. progr.', 'přihrávek %'], ['Přihrávky do', 'finální 1/3 / 90'],
  ['Zachycené', 'míče (PAdj)'], ['Driblink', '(1v1) / 90'], ['Vyvezení', 'míče / 90'], ['Přihrávky', 'na střelu / 90'],
  ['xG (Očekávané', 'góly) / 90'], ['Střely', '/ 90'], ['Doteky ve', 'vápně / 90'], ['Úspěšnost ofenz.', 'soubojů %']
];

const bgColors = [
  'rgba(46, 204, 113, 0.7)', 'rgba(46, 204, 113, 0.7)', 'rgba(46, 204, 113, 0.7)', 'rgba(46, 204, 113, 0.7)',
  'rgba(230, 126, 34, 0.7)', 'rgba(230, 126, 34, 0.7)', 'rgba(230, 126, 34, 0.7)', 'rgba(230, 126, 34, 0.7)',
  'rgba(52, 152, 219, 0.7)', 'rgba(52, 152, 219, 0.7)', 'rgba(52, 152, 219, 0.7)', 'rgba(52, 152, 219, 0.7)',
  'rgba(155, 89, 182, 0.7)', 'rgba(155, 89, 182, 0.7)', 'rgba(155, 89, 182, 0.7)', 'rgba(155, 89, 182, 0.7)'
];
const bdColors = bgColors.map(color => color.replace('0.7', '1'));

const GK_METRICS = [
  // --- 6 GÓLMANSKÝCH (ČERVENÁ) ---
  {
    label: ['Obdr.', 'góly / 90'],
    color: 'rgba(220, 38, 38, 0.75)', border: '#dc2626',
    invert: true,
    getValue: (p) => {
      const per90 = getSafeMetric(p, ['Conceded goals per 90_GK', 'Conceded goals per 90']);
      if (per90 !== null) return per90;
      const mins = getSafeMetric(p, ['Minutes played']) || 0;
      const total = getSafeMetric(p, ['Conceded goals_GK', 'Conceded goals']) || 0;
      return mins > 0 ? (total / mins) * 90 : 0;
    }
  },
  {
    label: ['Střely', 'proti/90'],
    color: 'rgba(220, 38, 38, 0.75)', border: '#dc2626',
    invert: false,
    getValue: (p) => {
      const per90 = getSafeMetric(p, ['Shots against per 90_GK', 'Shots against per 90']);
      if (per90 !== null) return per90;
      const mins = getSafeMetric(p, ['Minutes played']) || 0;
      const total = getSafeMetric(p, ['Shots against_GK', 'Shots against']) || 0;
      return mins > 0 ? (total / mins) * 90 : 0;
    }
  },
  {
    label: ['xGA', '/ 90'],
    color: 'rgba(220, 38, 38, 0.75)', border: '#dc2626',
    invert: false,
    getValue: (p) => {
      const per90 = getSafeMetric(p, ['xG against per 90_GK', 'xG against per 90']);
      if (per90 !== null) return per90;
      const mins = getSafeMetric(p, ['Minutes played']) || 0;
      const total = getSafeMetric(p, ['xG against_GK', 'xG against']) || 0;
      return mins > 0 ? (total / mins) * 90 : 0;
    }
  },
  {
    label: ['Úspěšnost', 'zákroků %'],
    color: 'rgba(220, 38, 38, 0.75)', border: '#dc2626',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['Save rate %_GK', 'Save rate, %_GK', 'Save rate %', 'Save rate, %']) || 0
  },
  {
    label: ['Zabráněné', 'góly / 90'],
    color: 'rgba(220, 38, 38, 0.75)', border: '#dc2626',
    invert: false,
    getValue: (p) => {
      let val = getSafeMetric(p, ['Prevented goals per 90_GK', 'Prevented goals per 90']);
      if (val === null) {
        const mins = getSafeMetric(p, ['Minutes played', 'Minutes']) || 0;
        const total = getSafeMetric(p, ['Prevented goals_GK', 'Prevented goals']) || 0;
        val = mins > 0 ? (total / mins) * 90 : 0;
      }
      if (Math.abs(val) > 10) val = val / 1000;
      return val;
    }
  },
  {
    label: ['Výběhy', '/ 90'],
    color: 'rgba(220, 38, 38, 0.75)', border: '#dc2626',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['Exits per 90_GK', 'Exits per 90']) || 0
  },

  // --- 6 PŘIHRÁVKOVÝCH (FIALOVÁ) ---
  {
    label: ['Zachycené', 'míče (PAdj)'],
    color: 'rgba(147, 51, 234, 0.75)', border: '#9333ea',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['PAdj Interceptions']) || 0
  },
  {
    label: ['Přijaté', 'přihr. / 90'],
    color: 'rgba(147, 51, 234, 0.75)', border: '#9333ea',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['Received passes per 90']) || 0
  },
  {
    label: ['Úspěšnost', 'přihrávek %'],
    color: 'rgba(147, 51, 234, 0.75)', border: '#9333ea',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['Accurate passes %', 'Accurate passes, %']) || 0
  },
  {
    label: ['Progr.', 'přihr. / 90'],
    color: 'rgba(147, 51, 234, 0.75)', border: '#9333ea',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['Progressive passes per 90']) || 0
  },
  {
    label: ['Úsp. progr.', 'přihrávek %'],
    color: 'rgba(147, 51, 234, 0.75)', border: '#9333ea',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['Accurate progressive passes %', 'Accurate progressive passes, %']) || 0
  },
  {
    label: ['Přihrávky', ' do fin. 1/3 / 90'],
    color: 'rgba(147, 51, 234, 0.75)', border: '#9333ea',
    invert: false,
    getValue: (p) => getSafeMetric(p, ['Passes to final third per 90']) || 0
  }
];

// =========================================================
// TÝMOVÉ GRAFY (SCATTER, BAR, TRIPTYCH, RADAR)
// =========================================================

function renderScatterChart() {
  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : '';
  const teams = {};

  MATCHES.forEach(m => {
    if (!teams[m.team]) teams[m.team] = { xgSum: 0, xgCount: 0, xgaSum: 0, xgaCount: 0 };

    if (m['xG'] !== undefined && m['xG'] !== '') {
      let v = parseFloat(m['xG'].toString().replace(',', '.'));
      if (!isNaN(v)) { teams[m.team].xgSum += v; teams[m.team].xgCount++; }
    }

    if (m['xGA'] !== undefined && m['xGA'] !== '') {
      let v = parseFloat(m['xGA'].toString().replace(',', '.'));
      if (!isNaN(v)) { teams[m.team].xgaSum += v; teams[m.team].xgaCount++; }
    }
  });

  const data = Object.keys(teams).map(t => {
    const avgXg = teams[t].xgCount > 0 ? (teams[t].xgSum / teams[t].xgCount) : 0;
    const avgXga = teams[t].xgaCount > 0 ? (teams[t].xgaSum / teams[t].xgaCount) : 0;

    return {
      label: t,
      x: parseFloat(avgXga.toFixed(2)),
      y: parseFloat(avgXg.toFixed(2)),
      isMe: t === CONFIG.primaryTeam,
      isOpponent: t === opp,
      valid: teams[t].xgCount > 0 || teams[t].xgaCount > 0
    };
  }).filter(d => d.valid);

  const ctx = document.getElementById('scatterChart');
  if (!ctx) return;
  if (charts.scatter) charts.scatter.destroy();

  charts.scatter = new Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [{
        data: data,
        backgroundColor: data.map(d => {
          if (d.isMe) return getBrandColor('primary');
          if (d.isOpponent) return getBrandColor('secondary');
          return '#9ca3af';
        }),
        borderColor: data.map(d => {
          if (d.isMe) return getBrandColor('secondary');
          if (d.isOpponent) return getBrandColor('primary');
          return '#fff';
        }),
        borderWidth: data.map(d => (d.isMe || d.isOpponent) ? 2 : 1),
        pointRadius: data.map(d => (d.isMe || d.isOpponent) ? 8 : 5)
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        datalabels: { display: false },
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => `${c.raw.label}: xG ${c.raw.y.toFixed(2)} | xGA ${c.raw.x.toFixed(2)}`
          }
        }
      },
      scales: {
        x: {
          min: 0,
          title: { display: true, text: 'Obrana (xGA) - méně je lépe →', font: { weight: 'bold' } }
        },
        y: {
          min: 0,
          title: { display: true, text: 'Útok (xG) - více je lépe', font: { weight: 'bold' } }
        }
      }
    }
  });
}

function renderHorizontalBarChart() {
  const metricSelect = document.getElementById('concept-metric-select');
  if (!metricSelect || !metricSelect.value) return;

  const metric = metricSelect.value;
  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : '';

  const teams = {};
  MATCHES.forEach(m => {
    if (!teams[m.team]) teams[m.team] = { count: 0, val: 0 };
    teams[m.team].count++;
    teams[m.team].val += (m[metric] || 0);
  });

  let data = Object.keys(teams).map(t => ({
    team: t,
    value: teams[t].val / (teams[t].count || 1),
    isMe: t === CONFIG.primaryTeam,
    isOpp: t === opp
  }));

  const reverseSort = ['PPDA', 'xGA', 'Losses', 'LowLosses', 'MediumLosses', 'HighLosses', 'Goals against', 'Shots against', 'Shots against_ontarget'];
  if (reverseSort.some(r => metric.includes(r))) {
    data.sort((a, b) => a.value - b.value);
  } else {
    data.sort((a, b) => b.value - a.value);
  }

  const ctx = document.getElementById('horizontalBarChart');
  if (!ctx) return;
  if (charts.hBar) charts.hBar.destroy();

  const maxValue = data.length > 0 ? Math.max(...data.map(d => d.value)) : 1;

  charts.hBar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => cleanTeamName(d.team)),
      datasets: [{
        data: data.map(d => d.value.toFixed(2)),
        backgroundColor: data.map(d => d.isMe ? getBrandColor('primary') : (d.isOpp ? getBrandColor('secondary') : '#cbd5e1')),
        borderRadius: 3
      }]
    },
    plugins: [{
      id: 'rightAlignedValues',
      afterDatasetsDraw(chart) {
        const ctx = chart.ctx;
        ctx.save();
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillStyle = '#111827';

        const meta = chart.getDatasetMeta(0);
        if (!meta || !meta.data || meta.data.length === 0) return;

        chart.data.datasets[0].data.forEach((value, index) => {
          if (!meta.data[index]) return;
          const yPos = meta.data[index].y;
          let v = parseFloat(value);
          if (isNaN(v)) return;

          let text = v.toFixed(2);
          if (metric.includes('%')) text = v.toFixed(1) + ' %';
          else if (v > 30 && !metric.includes('%')) text = Math.round(v);

          ctx.fillText(text, chart.width - 5, yPos);
        });
        ctx.restore();
      }
    }],
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 50 } },
      plugins: {
        legend: { display: false },
        datalabels: { display: false },
        tooltip: { callbacks: { label: (c) => ` ${c.raw}` } }
      },
      scales: {
        x: { display: true, grid: { display: false }, max: maxValue * 1.15 },
        y: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 11, family: 'sans-serif' } } }
      }
    }
  });
}

function renderTriptychCharts() {
  if (!document.getElementById('recoveriesChart')) return;

  const opp = document.getElementById('global-opponent') ? document.getElementById('global-opponent').value : '';
  const myName = cleanTeamName(CONFIG.primaryTeam);
  const oppName = opp ? cleanTeamName(opp) : 'Vyberte soupeře v hlavičce';

  const getAvgSafe = (team, keys) => {
    if (!team) return 0;
    const tM = MATCHES.filter(m => m.team === team);
    if (!tM.length) return 0;

    let sum = 0, count = 0;
    tM.forEach(m => {
      let val = undefined;
      for (let k of keys) {
        if (m[k] !== undefined && m[k] !== null && m[k] !== '') { val = m[k]; break; }
      }
      if (val !== undefined) {
        let parsed = parseFloat(val.toString().replace(',', '.'));
        if (!isNaN(parsed)) { sum += parsed; count++; }
      }
    });
    return count > 0 ? sum / count : 0;
  };

  const axisFont = { family: "'Roboto', sans-serif", size: 13, weight: 'bold' };
  const axisColor = '#111827';

  // 1. Struktura obranného bloku
  const myLow = getAvgSafe(CONFIG.primaryTeam, ['LowRecoveries', 'lowrecoveries']);
  const myMed = getAvgSafe(CONFIG.primaryTeam, ['MediumRecoveries', 'mediumrecoveries']);
  const myHigh = getAvgSafe(CONFIG.primaryTeam, ['HighRecoveries', 'highrecoveries']);

  const opLow = getAvgSafe(opp, ['LowRecoveries', 'lowrecoveries']);
  const opMed = getAvgSafe(opp, ['MediumRecoveries', 'mediumrecoveries']);
  const opHigh = getAvgSafe(opp, ['HighRecoveries', 'highrecoveries']);

  if (charts.recoveries) charts.recoveries.destroy();
  charts.recoveries = new Chart(document.getElementById('recoveriesChart'), {
    type: 'bar',
    data: {
      labels: [myName, oppName],
      datasets: [
        { label: 'Vysoko (Presink)', data: [myHigh, opHigh], backgroundColor: '#ef4444' },
        { label: 'Střed', data: [myMed, opMed], backgroundColor: '#eab308' },
        { label: 'Nízko (Vápno)', data: [myLow, opLow], backgroundColor: '#3b82f6' }
      ]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      scales: {
        x: { stacked: true, display: false },
        y: { stacked: true, ticks: { font: axisFont, color: axisColor } }
      },
      plugins: {
        legend: { position: 'top', labels: { font: { family: "'Roboto', sans-serif", size: 11, weight: 'bold' }, color: '#374151', boxWidth: 12 } },
        tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${c.raw.toFixed(1)}` } },
        datalabels: { display: false }
      }
    }
  });

  // 2. Územní dominance (Field Tilt)
  const myTilt = (getAvgSafe(CONFIG.primaryTeam, ['Passes to final third']) / (getAvgSafe(CONFIG.primaryTeam, ['Passes', 'passes']) || 1)) * 100;
  const opTilt = (getAvgSafe(opp, ['Passes to final third']) / (getAvgSafe(opp, ['Passes', 'passes']) || 1)) * 100;

  if (charts.fieldTilt) charts.fieldTilt.destroy();
  charts.fieldTilt = new Chart(document.getElementById('fieldTiltChart'), {
    type: 'bar',
    data: {
      labels: [myName, oppName],
      datasets: [{
        data: [myTilt, opTilt],
        backgroundColor: [getBrandColor('primary'), getBrandColor('secondary')],
        borderRadius: 4, barThickness: 24
      }]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      scales: {
        x: { max: 40, display: false },
        y: { ticks: { font: axisFont, color: axisColor }, grid: { display: false } }
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => ` ${c.raw.toFixed(1)} % ze všech přihrávek` } },
        datalabels: { display: false }
      }
    }
  });

  // 3. Vektor ofenzivní hrozby
  const myCrossRaw = getAvgSafe(CONFIG.primaryTeam, ['Crosses', 'crosses']);
  const mySmartRaw = getAvgSafe(CONFIG.primaryTeam, ['Smart passes']);
  const myShotsOutRaw = getAvgSafe(CONFIG.primaryTeam, ['Shotsfromoutside']);

  const opCrossRaw = getAvgSafe(opp, ['Crosses', 'crosses']);
  const opSmartRaw = getAvgSafe(opp, ['Smart passes']);
  const opShotsOutRaw = getAvgSafe(opp, ['Shotsfromoutside']);

  const maxCross = 25, maxSmart = 3, maxShotsOut = 10;
  const calcPct = (val, max) => Math.min(100, (val / max) * 100);

  if (charts.attackVector) charts.attackVector.destroy();
  charts.attackVector = new Chart(document.getElementById('attackVectorChart'), {
    type: 'bar',
    data: {
      labels: ['Centry', 'Chytré přihrávky', 'Stř. z dálky'],
      datasets: [
        {
          label: myName,
          data: [calcPct(myCrossRaw, maxCross), calcPct(mySmartRaw, maxSmart), calcPct(myShotsOutRaw, maxShotsOut)],
          realData: [myCrossRaw, mySmartRaw, myShotsOutRaw],
          backgroundColor: getBrandColor('primary'), borderRadius: 3
        },
        {
          label: oppName,
          data: [calcPct(opCrossRaw, maxCross), calcPct(opSmartRaw, maxSmart), calcPct(opShotsOutRaw, maxShotsOut)],
          realData: [opCrossRaw, opSmartRaw, opShotsOutRaw],
          backgroundColor: getBrandColor('secondary'), borderRadius: 3
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { grid: { display: false }, ticks: { font: axisFont, color: axisColor } },
        y: { max: 100, display: false }
      },
      plugins: {
        legend: { position: 'top', labels: { font: { family: "'Roboto', sans-serif", size: 11, weight: 'bold' }, color: '#374151', boxWidth: 12 } },
        tooltip: {
          callbacks: {
            label: function(context) {
              const realValue = context.dataset.realData[context.dataIndex];
              return ` ${context.dataset.label}: ${realValue.toFixed(1)}`;
            }
          }
        },
        datalabels: { display: false }
      }
    }
  });
}

function renderRadarChart(opp) {
  const getAvg = (team) => {
    const tM = MATCHES.filter(m => m.team === team && m.xg > 0);
    if (!tM.length) return { xg: 0, xga: 0, poss: 0, ppda: 15, high: 0, final3rd: 0, cross: 0, counter: 0 };
    return {
      xg: tM.reduce((s, m) => s + (Number(m.xg) || 0), 0) / tM.length,
      xga: tM.reduce((s, m) => s + (Number(m.xga) || 0), 0) / tM.length,
      poss: tM.reduce((s, m) => s + (Number(m.possession) || 0), 0) / tM.length,
      ppda: tM.reduce((s, m) => s + (Number(m.ppda) || 0), 0) / tM.length,
      high: tM.reduce((s, m) => s + (Number(m['HighRecoveries']) || 0), 0) / tM.length,
      final3rd: tM.reduce((s, m) => s + (Number(m['Passes to final third']) || 0), 0) / tM.length,
      cross: tM.reduce((s, m) => s + (Number(m['Crosses']) || 0), 0) / tM.length,
      counter: tM.reduce((s, m) => s + (Number(m['Counterattacks']) || 0), 0) / tM.length
    };
  };

  const my = getAvg(CONFIG.primaryTeam);
  const op = getAvg(opp);

  const scales = { xg: 3.5, high: 25, counter: 8, cross: 25, xga: 3.5, ppda: 16, poss: 70, final3rd: 75 };
  const norm = (val, max) => Math.min(100, Math.max(0, (val / max) * 100));
  const normRev = (val, max) => Math.min(100, Math.max(0, ((max - val) / max) * 100));

  const ctx = document.getElementById('radarChart');
  if (!ctx) return;
  if (charts.radar) charts.radar.destroy();

  charts.radar = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: [
        'Útok (xG)', 'Zisky vysoko', 'Protiútoky', 'Centry',
        'Obrana (xGA - reverz.)', 'Presink (PPDA - reverz.)', 'Držení míče (%)', 'Přihrávky do fin. 1/3'
      ],
      datasets: [
        {
          label: cleanTeamName(CONFIG.primaryTeam),
          data: [
            norm(my.xg, scales.xg), norm(my.high, scales.high), norm(my.counter, scales.counter), norm(my.cross, scales.cross),
            normRev(my.xga, scales.xga), normRev(my.ppda, scales.ppda), norm(my.poss, scales.poss), norm(my.final3rd, scales.final3rd)
          ],
          realData: [my.xg, my.high, my.counter, my.cross, my.xga, my.ppda, my.poss, my.final3rd],
          borderColor: getBrandColor('primary'), backgroundColor: getBrandColor('primary', 0.3), borderWidth: 3, pointRadius: 4
        },
        {
          label: opp ? cleanTeamName(opp) : 'Soupeř',
          data: [
            norm(op.xg, scales.xg), norm(op.high, scales.high), norm(op.counter, scales.counter), norm(op.cross, scales.cross),
            normRev(op.xga, scales.xga), normRev(op.ppda, scales.ppda), norm(op.poss, scales.poss), norm(op.final3rd, scales.final3rd)
          ],
          realData: [op.xg, op.high, op.counter, op.cross, op.xga, op.ppda, op.poss, op.final3rd],
          borderColor: getBrandColor('secondary'), backgroundColor: getBrandColor('secondary', 0.3), borderWidth: 3, pointRadius: 4
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        datalabels: { display: false },
        legend: { position: 'bottom', labels: { font: { weight: 'bold' }, padding: 20 } },
        tooltip: {
          callbacks: {
            label: function(context) {
              const dataset = context.chart.data.datasets[context.datasetIndex];
              const realValue = dataset.realData[context.dataIndex];
              return ` ${dataset.label}: ${realValue.toFixed(1)}`;
            }
          }
        }
      },
      scales: {
        r: {
          min: 0, max: 100,
          ticks: { display: false },
          grid: { color: 'rgba(0,0,0,0.08)' },
          angleLines: { color: 'rgba(0,0,0,0.1)' },
          pointLabels: { font: { size: 11, weight: 'bold' }, color: '#374151' }
        }
      }
    }
  });
}

// =========================================================
// HRÁČSKÝ PIZZA GRAF + KARTA HRÁČE + RATING BADGE
// =========================================================

function renderRatingBadge(rating, playerName = '', teamName = '', overrideGroup = 'AUTO') {
  if (rating === null || rating === undefined) {
    return `<span class="rating-badge rating-none" title="Méně než 300 minut">—</span>`;
  }

  let colorClass = 'rating-low';
  if (rating >= 8.0) colorClass = 'rating-elite';
  else if (rating >= 7.0) colorClass = 'rating-good';
  else if (rating >= 6.2) colorClass = 'rating-avg';

  const formatted = rating.toFixed(1).replace('.', ',');
  const safePlayer = String(playerName).replace(/'/g, "\\'");
  const safeTeam = String(teamName).replace(/'/g, "\\'");

  return `<span class="rating-badge ${colorClass} rating-badge-clickable"
                title="Klikni pro rozpad ratingu"
                onclick="openRatingBreakdown('${safePlayer}', '${safeTeam}', '${overrideGroup}')">
            ${formatted}
          </span>`;
}

function renderPizzaChart(playerName, teamName, canvasId, cardContainerId) {
  if (!teamName || teamName === 'global-opponent') {
    const globalOppSelect = document.getElementById('global-opponent');
    teamName = globalOppSelect ? globalOppSelect.value : '';
  }

  const card = cardContainerId ? document.getElementById(cardContainerId) : null;
  if (!playerName) {
    if (card) card.style.display = 'none';
    if (charts[canvasId]) charts[canvasId].destroy();
    return;
  }

  if (!PLAYERS_DATA || PLAYERS_DATA.length === 0) {
    console.error("CHYBA: Hráčská data (PLAYERS_DATA) se ještě nestáhla!");
    return;
  }

  const playerData = PLAYERS_DATA.find(d => {
    if (!d.Player || d.Player.trim() !== playerName.trim()) return false;
    if (!teamName) return true;
    const pTeam = (d['Team'] || d['Team within selected timeframe'] || d['team'] || "").trim();
    return pTeam === teamName.trim();
  });

  if (!playerData) {
    console.error("CHYBA: Hráč '" + playerName + "' nebyl v datech vůbec nalezen!");
    return;
  }

  const posStr = String(playerData['Position'] || playerData.Pozice || '').toUpperCase();
  const isGK = posStr.includes('GK');

  // A) Vyplnění karty hráče
  if (card) {
    card.style.display = 'block';
    const setVal = (cls, val) => { const el = card.querySelector(cls); if (el) el.textContent = val; };

    const nameEl = card.querySelector('.card-name');
if (nameEl) {
      const pTeam = (playerData['Team'] || playerData['Team within selected timeframe'] || playerData['team'] || '').trim();
      nameEl.innerHTML = `<div class="flex justify-between items-center gap-2"><span>${playerData.Player}</span>${renderRatingBadge(playerData.rating, playerData.Player, pTeam)}</div>`;
    }
    // Přepínač pozice pro přepočet ratingu přímo na kartě
    card.dataset.ratingOverride = 'AUTO';
    const pTeam = (playerData['Team'] || playerData['Team within selected timeframe'] || playerData['team'] || '').trim();
    const safeP = String(playerData.Player || '').replace(/'/g, "\\'");
    const safeT = pTeam.replace(/'/g, "\\'");

    let overrideRow = card.querySelector('.card-rating-override-row');
    if (!overrideRow) {
      overrideRow = document.createElement('div');
      overrideRow.className = 'card-rating-override-row flex items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs';
      card.querySelector('.card-pos-age')?.after(overrideRow);
    }

if (!isGK && playerData.rating !== null && playerData.rating !== undefined) {
      const groups = ['AUTO', 'CB', 'FB', 'CM', 'AMW', 'CF'];
      overrideRow.style.display = 'flex';
      overrideRow.innerHTML = `
        <span class="text-[10px] font-bold uppercase text-slate-400">Rating jako:</span>
        <select onchange="onCardRatingGroupChange('${cardContainerId}', '${safeP}', '${safeT}', this.value)"
                class="bg-white border border-slate-300 rounded px-2 py-0.5 text-xs font-bold text-slate-700 cursor-pointer outline-none focus:border-brand-secondary">
          ${groups.map(g => `<option value="${g}">${g === 'AUTO' ? `Auto (${playerData.ratingGroup || '-'})` : g}</option>`).join('')}
        </select>`;
    } else {
      overrideRow.style.display = 'none';
    }
    setVal('.card-pos-age', `${playerData['Position'] || playerData.Pozice || ''} • ${playerData.Age || ''} let`);
    setVal('.card-minutes', `${playerData['Minutes played'] || playerData['Minutes'] || 0}' / ${playerData['Matches played'] || playerData['Matches'] || 0} z.`);
    setVal('.card-yellow', playerData['Yellow cards'] || 0);
    setVal('.card-red', playerData['Red cards'] || 0);

    const goalsXgBox = card.querySelector('.card-goals-xg')?.closest('.card-stat-item');
    const spContainer = card.querySelector('.card-set-pieces');
    const gkContainer = card.querySelector('.card-gk-stats');

    if (isGK) {
      if (goalsXgBox) goalsXgBox.style.display = 'none';
      if (spContainer) spContainer.style.display = 'none';

      if (gkContainer) {
        gkContainer.style.display = 'block';
        setVal('.gk-clean-sheets', getSafeMetric(playerData, ['Clean sheets_GK', 'Clean sheets']) || 0);
        setVal('.gk-conceded', getSafeMetric(playerData, ['Conceded goals_GK', 'Conceded goals']) || 0);
        setVal('.gk-shots', getSafeMetric(playerData, ['Shots against_GK', 'Shots against']) || 0);
      }
    } else {
      if (goalsXgBox) goalsXgBox.style.display = 'flex';
      if (gkContainer) gkContainer.style.display = 'none';

      let goals = playerData['Goals'] || 0;
      let xg = parseFloat(playerData['xG']) || 0;
      setVal('.card-goals-xg', `${goals} (${xg.toFixed(2)} xG)`);

      let rohy = parseFloat(playerData['Corners per 90'] || playerData['Corners']) || 0;
      let primaky = parseFloat(playerData['Free kicks per 90'] || playerData['Free kicks']) || 0;
      let penalty = parseFloat(playerData['Penalties taken'] || playerData['Penalties']) || 0;

      if (spContainer) {
        if ((rohy + primaky + penalty) > 0) {
          spContainer.style.display = 'block';
          setVal('.sp-corners', rohy.toFixed(2));
          setVal('.sp-freekicks', primaky.toFixed(2));
          setVal('.sp-penalties', penalty.toFixed(0));
        } else {
          spContainer.style.display = 'none';
        }
      }
    }
  }

  // B) Výpočet percentilů pro Pizza graf
  let currentMinMins = parseInt(document.getElementById('min-minutes-slider')?.value) || 0;
  let currentPosFilter = document.getElementById('position-filter-select')?.value || 'All';

  let activeLabels, activeBgColors, activeBdColors, currentPercentiles, currentRawValues;

  if (isGK) {
    const gkPool = PLAYERS_DATA.filter(p => {
      const sameCat = !playerData.Kategorie || !p.Kategorie || String(p.Kategorie).trim() === String(playerData.Kategorie).trim();
      const pMins = getSafeMetric(p, ['Minutes played', 'Minutes']) || 0;
      const pPos = String(p['Position'] || p.Pozice || '').toUpperCase();
      return sameCat && pMins >= currentMinMins && pPos.includes('GK');
    });

    activeLabels = GK_METRICS.map(m => m.label);
    activeBgColors = GK_METRICS.map(m => m.color);
    activeBdColors = GK_METRICS.map(m => m.border);
    currentRawValues = [];
    currentPercentiles = [];

    GK_METRICS.forEach(m => {
      const val = m.getValue(playerData);
      currentRawValues.push(Number(val.toFixed(2)));

      const poolVals = gkPool.map(p => m.getValue(p)).sort((a, b) => a - b);
      if (poolVals.length <= 1) {
        currentPercentiles.push(50);
        return;
      }
      const rank = poolVals.filter(v => v < val).length;
      let pct = Math.round((rank / (poolVals.length - 1)) * 100);
      if (m.invert) pct = 100 - pct;
      currentPercentiles.push(pct);
    });
  } else {
    activeLabels = pizzaLabels;
    activeBgColors = bgColors;
    activeBdColors = bdColors;

    let refGroup = getReferenceGroup(playerData.Kategorie, currentMinMins, currentPosFilter);

    currentPercentiles = metricKeys.map(key => {
      let rawValue = parseFloat(playerData[key]);
      if (isNaN(rawValue)) return 0;
      let refValues = refGroup.map(p => parseFloat(p[key]));
      return calculateDynamicPercentile(rawValue, refValues);
    });

    currentRawValues = metricKeys.map(key => {
      let val = parseFloat(playerData[key]);
      return isNaN(val) ? '-' : val;
    });
  }

  const canvasEl = document.getElementById(canvasId);
  if (!canvasEl) {
    console.error("CHYBA: Plátno (canvas) s ID '" + canvasId + "' nebylo v HTML nalezeno!");
    return;
  }

  const ctx = canvasEl.getContext('2d');
  if (charts[canvasId]) charts[canvasId].destroy();

  charts[canvasId] = new Chart(ctx, {
    type: 'polarArea',
    data: {
      labels: activeLabels,
      datasets: [
        {
          data: currentPercentiles,
          order: 2,
          backgroundColor: activeBgColors,
          borderColor: activeBdColors,
          borderWidth: 1.5,
          datalabels: { display: false }
        },
        {
          data: Array(activeLabels.length).fill(114),
          order: 1,
          backgroundColor: 'rgba(0,0,0,0)',
          borderColor: 'rgba(0,0,0,0)',
          borderWidth: 0,
          datalabels: {
            labels: {
              nameLabel: {
                clip: false, align: 'center', anchor: 'end', offset: 0, textAlign: 'center',
                color: function(context) { return activeBdColors[context.dataIndex]; },
                font: { weight: '600', size: 10 },
                formatter: function(value, context) { return context.chart.data.labels[context.dataIndex]; },
                rotation: function(context) {
                  const total = context.chart.data.labels.length;
                  const step = 360 / total;
                  let angle = (context.dataIndex * step) + (step / 2) - 90;
                  let tanAngle = angle + 90;
                  let normAngle = (tanAngle % 360 + 360) % 360;
                  if (normAngle > 90 && normAngle < 270) return tanAngle + 180;
                  return tanAngle;
                }
              }
            }
          }
        },
        {
          data: Array(activeLabels.length).fill(60),
          order: 0,
          backgroundColor: 'rgba(0,0,0,0)',
          borderColor: 'rgba(0,0,0,0)',
          borderWidth: 0,
          datalabels: {
            labels: {
              valueBox: {
                anchor: 'end',
                align: 'center',
                backgroundColor: 'white',
                borderColor: '#333',
                borderWidth: 1,
                borderRadius: 4,
                color: '#333',
                font: { weight: 'bold', size: 10 },
                padding: { top: 3, bottom: 3, left: 5, right: 5 },
                formatter: function(value, context) { return currentRawValues[context.dataIndex] ?? ''; }
              }
            }
          }
        }
      ]
    },
    options: {
      devicePixelRatio: 3,
      responsive: true,
      maintainAspectRatio: false,
      startAngle: isGK ? -90 : 0,
      layout: { padding: 50 },
      interaction: { mode: 'index', intersect: true },
      scales: { r: { min: 0, max: 100, ticks: { display: false } } },
      plugins: {
        legend: { display: false },
        datalabels: { events: [] },
        tooltip: {
          displayColors: false,
          filter: function(item) { return item.datasetIndex === 0; },
          callbacks: {
            label: function(context) {
              let index = context.dataIndex;
              return `${context.chart.data.labels[index].join(' ')}: ${currentRawValues[index]} (${context.raw}. PR)`;
            }
          }
        }
      }
    }
  });

  if (typeof RatingEngine !== 'undefined') {
    RatingEngine.inspect(playerData.Player);
  }
}
function onCardRatingGroupChange(cardContainerId, playerName, teamName, targetGroup) {
  const card = document.getElementById(cardContainerId);
  if (!card || typeof RatingEngine === 'undefined') return;

  const playerData = PLAYERS_DATA.find(d => {
    if (!d.Player || d.Player.trim() !== playerName.trim()) return false;
    if (!teamName) return true;
    const pTeam = (d['Team'] || d['Team within selected timeframe'] || d['team'] || '').trim();
    return pTeam === teamName.trim();
  });
  if (!playerData) return;

  card.dataset.ratingOverride = targetGroup;
  const evalData = (targetGroup && targetGroup !== 'AUTO')
    ? RatingEngine.evaluateAs(playerData, targetGroup)
    : { rating: playerData.rating };

  const nameEl = card.querySelector('.card-name');
  if (nameEl) {
    nameEl.innerHTML = `<div class="flex justify-between items-center gap-2"><span>${playerData.Player}</span>${renderRatingBadge(evalData.rating, playerData.Player, teamName, targetGroup)}</div>`;
  }
}

function openRatingBreakdown(playerName, teamName, overrideGroup = 'AUTO') {
  let modal = document.getElementById('rb-modal-overlay');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'rb-modal-overlay';
    modal.className = 'rb-modal-overlay';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeRatingBreakdown();
    });
    document.body.appendChild(modal);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeRatingBreakdown();
    });
  }

  const player = PLAYERS_DATA.find(d => {
    if (!d.Player || d.Player.trim() !== playerName.trim()) return false;
    if (!teamName) return true;
    const pTeam = (d['Team'] || d['Team within selected timeframe'] || d['team'] || '').trim();
    return pTeam === teamName.trim();
  });

  const evalData = (player && overrideGroup && overrideGroup !== 'AUTO' && typeof RatingEngine !== 'undefined')
    ? RatingEngine.evaluateAs(player, overrideGroup)
    : (player ? {
        ratingGroup: player.ratingGroup,
        ratingZ: player.ratingZ,
        rating: player.rating,
        ratingBreakdown: player.ratingBreakdown
      } : null);

  if (!player || !evalData || !evalData.ratingBreakdown || !evalData.ratingBreakdown.length) {
    modal.innerHTML = `
      <div class="rb-modal-box">
        <div class="rb-header">
          <div>
            <div class="text-lg font-black text-gray-900">${playerName}</div>
            <p class="text-xs text-gray-500 mt-1">Rozpad ratingu není k dispozici (méně než 300 minut nebo chybí pozice).</p>
          </div>
          <button class="rb-close-btn" onclick="closeRatingBreakdown()">×</button>
        </div>
      </div>`;
    modal.classList.add('open');
    return;
  }

  const sorted = [...evalData.ratingBreakdown].sort((a, b) => b.Prispevek - a.Prispevek);
  const mins = parseInt(player['Minutes played'] || player['Minutes']) || 0;
  const maxZ = (typeof RatingEngine !== 'undefined' && RatingEngine.PARAMS.clampZMax) ? RatingEngine.PARAMS.clampZMax : 2.5;

  const safeP = String(player.Player || '').replace(/'/g, "\\'");
  const safeT = String(teamName || '').replace(/'/g, "\\'");
const isGK = player.ratingGroup === 'GK' || String(player.Position || player.Pozice || '').toUpperCase().includes('GK');
  const groups = ['AUTO', 'CB', 'FB', 'CM', 'AMW', 'CF'];
  const selectHtml = isGK ? '' : `
    <select onchange="openRatingBreakdown('${safeP}', '${safeT}', this.value)"
            style="font-size:11px; font-weight:700; padding:2px 6px; border-radius:6px; border:1px solid #cbd5e1; background:#fff; color:#0f172a; cursor:pointer;">
      ${groups.map(g => `<option value="${g}" ${g === overrideGroup ? 'selected' : ''}>${g === 'AUTO' ? `Auto (${player.ratingGroup || '-'})` : `Jako ${g}`}</option>`).join('')}
    </select>`;

  const rowsHtml = sorted.map(item => {
    const z = item.Z_score;
    const isPos = z >= 0;
    const pct = Math.min(50, (Math.abs(z) / maxZ) * 50);
    const barStyle = isPos
      ? `left: 50%; width: ${pct}%;`
      : `left: ${50 - pct}%; width: ${pct}%;`;

    const sign = item.Prispevek > 0 ? '+' : '';
    const contribClass = item.Prispevek >= 0 ? 'pos' : 'neg';

    return `
      <div class="rb-row">
        <div class="rb-metric-name">
          ${item.Metrika} <span class="rb-weight">(${item.Vaha})</span>
        </div>
        <div class="rb-vals" title="Hráč vs. medián ligy">
          <strong>${item.Hodnota}</strong> / ${item.MedianLigy}
        </div>
        <div class="rb-bar-track" title="Z-score: ${z > 0 ? '+' : ''}${z}">
          <div class="rb-bar-center"></div>
          <div class="rb-bar-fill ${isPos ? 'rb-pos' : 'rb-neg'}" style="${barStyle}"></div>
        </div>
        <div class="rb-contrib ${contribClass}">
          ${sign}${item.Prispevek.toFixed(2)}
        </div>
      </div>`;
  }).join('');

  modal.innerHTML = `
    <div class="rb-modal-box">
      <div class="rb-header">
        <div>
          <div class="text-lg font-black text-gray-900">
            ${player.Player} <span class="text-sm font-semibold text-gray-500">(${evalData.ratingGroup})</span>
          </div>
          <div class="rb-badges">
            <span class="rb-badge">Rating: ${evalData.rating.toFixed(1).replace('.', ',')}</span>
            <span class="rb-badge">Z_final: ${evalData.ratingZ > 0 ? '+' : ''}${evalData.ratingZ}</span>
            <span class="rb-badge">${mins} min</span>
            ${selectHtml}
          </div>
        </div>
        <button class="rb-close-btn" onclick="closeRatingBreakdown()">×</button>
      </div>
      <div class="text-[11px] text-gray-400 uppercase font-bold mb-2 flex justify-between">
        <span>Metrika (váha)</span>
        <span>Hráč / Medián · Příspěvek do Z</span>
      </div>
      <div>${rowsHtml}</div>
    </div>`;

  modal.classList.add('open');
}

function closeRatingBreakdown() {
  const modal = document.getElementById('rb-modal-overlay');
  if (modal) modal.classList.remove('open');
}