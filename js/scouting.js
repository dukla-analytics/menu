// =========================================================
// scouting.js – Ligový skauting: filtry, 2D scatter, žebříček, shortlist
// =========================================================

const SCOUT_STATE = {
  pos: 'ALL',
  mode: 'natural',        // 'natural' | 'all'
  minMins: 300,
  maxAge: 'ALL',
  team: 'ALL',
  hideOurTeam: false,
  onlyShortlist: false,
  search: '',
  sortCol: 'evalRating',
  sortDesc: true,
  scatterX: null,
  scatterY: null,
  selectedPlayer: null,   // { name, team }
  shortlist: new Set(),
  initialized: false
};

// Metriky dostupné pro 2D Scatter plot
const SCOUT_METRICS_META = {
  'evalRating': { label: 'Rating (Z-score)', fmt: 'rating' },
  'Minutes played': { label: 'Odehrané minuty', fmt: 'int' },
  'Goals': { label: 'Góly (celkem)', fmt: 'int' },
  'Goals per 90': { label: 'Góly / 90', fmt: 'dec2' },
  'xG per 90': { label: 'xG / 90', fmt: 'dec2' },
  'xA per 90': { label: 'xA / 90', fmt: 'dec2' },
  'Shots per 90': { label: 'Střely / 90', fmt: 'dec2' },
  'Touches in box per 90': { label: 'Doteky ve vápně / 90', fmt: 'dec2' },
  'Shot assists per 90': { label: 'Přihr. na střelu / 90', fmt: 'dec2' },
  'Deep completions per 90': { label: 'Deep completions / 90', fmt: 'dec2' },
  'Successful dribbles per 90': { label: 'Úsp. driblinky / 90', fmt: 'dec2' },
  'Progressive runs per 90': { label: 'Vyvezení míče / 90', fmt: 'dec2' },
  'Successful attacking actions per 90': { label: 'Úsp. útočné akce / 90', fmt: 'dec2' },
  'Progressive passes per 90': { label: 'Progr. přihr. / 90', fmt: 'dec2' },
  'Passes to final third per 90': { label: 'Přihr. do fin. 1/3 / 90', fmt: 'dec2' },
  'Accurate passes %': { label: 'Přesnost přihrávek %', fmt: 'pct' },
  'Accurate forward passes %': { label: 'Přesnost přihr. vpřed %', fmt: 'pct' },
  'Accurate crosses %': { label: 'Přesnost centrů %', fmt: 'pct' },
  'Accurate long passes %': { label: 'Přesnost dlouhých přihr. %', fmt: 'pct' },
  'Defensive duels won %': { label: 'Obr. souboje %', fmt: 'pct' },
  'Aerial duels won %': { label: 'Hlavičky %', fmt: 'pct' },
  'Successful defensive actions per 90': { label: 'Úsp. obr. akce / 90', fmt: 'dec2' },
  'PAdj Interceptions': { label: 'Zachycené míče (PAdj)', fmt: 'dec2' },
  'Offensive duels won %': { label: 'Ofenz. souboje %', fmt: 'pct' },
  'Accurate progressive passes %': { label: 'Přesnost progr. přihr. %', fmt: 'pct' },
  // GK
  'Save rate %': { label: 'Save rate %', fmt: 'pct' },
  'Prevented goals per 90': { label: 'Prevented goals / 90', fmt: 'signed2' },
  'Exits per 90': { label: 'Výběhy / 90', fmt: 'dec2' },
  'Conceded goals per 90': { label: 'Obdržené góly / 90', fmt: 'dec2', invert: true }
};

const SCOUT_OUTFIELD_SCATTER_KEYS = [
  'evalRating', 'xG per 90', 'xA per 90', 'Goals per 90', 'Shots per 90',
  'Touches in box per 90', 'Shot assists per 90', 'Deep completions per 90',
  'Successful dribbles per 90', 'Progressive runs per 90', 'Successful attacking actions per 90',
  'Progressive passes per 90', 'Passes to final third per 90', 'Accurate passes %',
  'Accurate forward passes %', 'Accurate crosses %', 'Defensive duels won %',
  'Aerial duels won %', 'Successful defensive actions per 90', 'PAdj Interceptions',
  'Offensive duels won %', 'Accurate progressive passes %',
];

const SCOUT_GK_SCATTER_KEYS = [
  'evalRating', 'Save rate %', 'Prevented goals per 90', 'Exits per 90',
  'Conceded goals per 90', 'Progressive passes per 90', 'Accurate long passes %',
  'Accurate passes %', 'PAdj Interceptions'
];

// Dynamické sloupce a presety scatteru podle postu
const SCOUT_CONFIG = {
  CB: {
    label: 'Stopeři (CB)',
    columns: [
      { key: 'Defensive duels won %', label: 'Obr. soub. %' },
      { key: 'Aerial duels won %', label: 'Hlavičky %' },
      { key: 'PAdj Interceptions', label: 'Zisky (PAdj)' },
      { key: 'Progressive passes per 90', label: 'Progr. přihr.' },
      { key: 'Accurate forward passes %', label: 'Vpřed %' }
    ],
    presets: [
      { name: 'Konstruktivní stoper', x: 'Defensive duels won %', y: 'Progressive passes per 90' },
      { name: 'Vzduch & Čtení hry', x: 'Aerial duels won %', y: 'PAdj Interceptions' }
    ]
  },
  FB: {
    label: 'Krajní obránci (FB)',
    columns: [
      { key: 'Defensive duels won %', label: 'Obr. soub. %' },
      { key: 'PAdj Interceptions', label: 'Zisky (PAdj)' },
      { key: 'Successful dribbles per 90', label: 'Driblink / 90' },
      { key: 'Passes to final third per 90', label: 'Fin. 1/3 / 90' },
      { key: 'xA per 90', label: 'xA / 90' }
    ],
    presets: [
      { name: 'Ofenzivní wingback', x: 'Successful dribbles per 90', y: 'xA per 90' },
      { name: 'Defenzivní jistota', x: 'Defensive duels won %', y: 'Passes to final third per 90' }
    ]
  },
  CM: {
    label: 'Střední záložníci (CM)',
    columns: [
      { key: 'Progressive passes per 90', label: 'Progr. přihr.' },
      { key: 'Passes to final third per 90', label: 'Fin. 1/3 / 90' },
      { key: 'Accurate passes %', label: 'Přihr. %' },
      { key: 'PAdj Interceptions', label: 'Zisky (PAdj)' },
      { key: 'Defensive duels won %', label: 'Obr. soub. %' }
    ],
    presets: [
      { name: 'Box-to-box motor', x: 'PAdj Interceptions', y: 'Progressive passes per 90' },
      { name: 'Dirigent tempa', x: 'Accurate passes %', y: 'Passes to final third per 90' }
    ]
  },
  AMW: {
    label: 'Křídla & Podhroti (AMW)',
    columns: [
      { key: 'xG per 90', label: 'xG / 90' },
      { key: 'xA per 90', label: 'xA / 90' },
      { key: 'Successful dribbles per 90', label: 'Driblink / 90' },
      { key: 'Touches in box per 90', label: 'Vápno / 90' },
      { key: 'Successful defensive actions per 90', label: 'Obr. akce' }
    ],
    presets: [
      { name: 'Rozdílové křídlo', x: 'Successful dribbles per 90', y: 'xA per 90' },
      { name: 'Gólová hrozba', x: 'Touches in box per 90', y: 'xG per 90' }
    ]
  },
  CF: {
    label: 'Hrotoví útočníci (CF)',
    columns: [
      { key: 'Goals', label: 'Góly' },
      { key: 'xG per 90', label: 'xG / 90' },
      { key: 'Shots per 90', label: 'Střely / 90' },
      { key: 'Touches in box per 90', label: 'Vápno / 90' },
      { key: 'xA per 90', label: 'xA / 90' }
    ],
    presets: [
      { name: 'Zabiják ve vápně', x: 'Touches in box per 90', y: 'xG per 90' },
      { name: 'Komplexní devítka', x: 'xA per 90', y: 'xG per 90' }
    ]
  },
  GK: {
    label: 'Brankáři (GK)',
    columns: [
      { key: 'Save rate %', label: 'Save rate %' },
      { key: 'Prevented goals per 90', label: 'Prev. g. / 90' },
      { key: 'Exits per 90', label: 'Výběhy / 90' },
      { key: 'Progressive passes per 90', label: 'Progr. přihr.' },
      { key: 'Accurate long passes %', label: 'Dlouhé %' }
    ],
    presets: [
      { name: 'Chytání nad plán', x: 'Save rate %', y: 'Prevented goals per 90' },
      { name: 'Moderní brankář', x: 'Exits per 90', y: 'Progressive passes per 90' }
    ]
  },
  ALL: {
    label: 'Všichni hráči',
    columns: [
      { key: 'Goals', label: 'Góly' },
      { key: 'Accurate passes %', label: 'Přihr. %' },
      { key: 'Progressive passes per 90', label: 'Progr. přihr.' },
      { key: 'Offensive duels won %', label: 'Ofenz. soub. %' },
      { key: 'Defensive duels won %', label: 'Obr. soub. %' }
    ],
    presets: [
      { name: 'Soubojovost', x: 'Offensive duels won %', y: 'Defensive duels won %' },
      { name: 'Konstruktivita', x: 'Progressive passes per 90', y: 'Accurate progressive passes %' }
    ]
  },
};

// =========================================================
// POMOCNÉ FUNKCE (SHORTLIST, METRIKY, FORMÁTOVÁNÍ)
// =========================================================

function getShortlistStorageKey() {
  const cat = (typeof CONFIG !== 'undefined' && CONFIG.category) ? CONFIG.category : 'ALL';
  return `scout_shortlist_${cat}`;
}

function getPlayerKey(name, team) {
  return `${String(name || '').trim()}__${String(team || '').trim()}`;
}

function loadShortlist() {
  try {
    const raw = localStorage.getItem(getShortlistStorageKey());
    SCOUT_STATE.shortlist = new Set(raw ? JSON.parse(raw) : []);
  } catch (e) {
    SCOUT_STATE.shortlist = new Set();
  }
}

function saveShortlist() {
  try {
    localStorage.setItem(getShortlistStorageKey(), JSON.stringify([...SCOUT_STATE.shortlist]));
  } catch (e) {}
}

function toggleShortlistPlayer(name, team, event) {
  if (event) event.stopPropagation();
  const key = getPlayerKey(name, team);
  if (SCOUT_STATE.shortlist.has(key)) SCOUT_STATE.shortlist.delete(key);
  else SCOUT_STATE.shortlist.add(key);
  saveShortlist();
  renderScoutingView();
}

function getScoutMetric(p, key) {
  if (key === 'evalRating') return p._scoutRating;
  if (key === 'Minutes played') return parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
  if (key === 'Age') return parseInt(p.Age) || 0;

  if (key === 'Successful dribbles per 90') {
    const d = getSafeMetric(p, ['Dribbles per 90']) || 0;
    const pct = getSafeMetric(p, ['Successful dribbles %']) || 0;
    return d * (pct / 100);
  }
  if (key === 'Goals per 90') {
    const g = getSafeMetric(p, ['Goals']) || 0;
    const m = getScoutMetric(p, 'Minutes played');
    return m > 0 ? (g / m) * 90 : 0;
  }
  if (key === 'Prevented goals per 90') {
    let val = getSafeMetric(p, ['Prevented goals per 90_GK', 'Prevented goals per 90']);
    if (val === null) {
      const m = getScoutMetric(p, 'Minutes played');
      const tot = getSafeMetric(p, ['Prevented goals_GK', 'Prevented goals']) || 0;
      val = m > 0 ? (tot / m) * 90 : 0;
    }
    if (Math.abs(val) > 10) val = val / 1000;
    return val;
  }
  if (key === 'Save rate %') {
    return getSafeMetric(p, ['Save rate %_GK', 'Save rate, %_GK', 'Save rate %', 'Save rate, %']) || 0;
  }
  if (key === 'Exits per 90') {
    return getSafeMetric(p, ['Exits per 90_GK', 'Exits per 90']) || 0;
  }
  if (key === 'Conceded goals per 90') {
    const per90 = getSafeMetric(p, ['Conceded goals per 90_GK', 'Conceded goals per 90']);
    if (per90 !== null) return per90;
    const m = getScoutMetric(p, 'Minutes played');
    const tot = getSafeMetric(p, ['Conceded goals_GK', 'Conceded goals']) || 0;
    return m > 0 ? (tot / m) * 90 : 0;
  }

  return getSafeMetric(p, [key, key.replace(' %', ', %')]) || 0;
}

function formatScoutVal(val, key) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const fmt = SCOUT_METRICS_META[key]?.fmt || 'dec2';
  if (fmt === 'rating') return val.toFixed(1).replace('.', ',');
  if (fmt === 'int') return Math.round(val);
  if (fmt === 'pct') return `${Math.round(val)}%`;
  if (fmt === 'signed2') return `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
  if (fmt === 'dec1') return val.toFixed(1);
  return val.toFixed(2);
}

// =========================================================
// INICIALIZACE A OVLÁDÁNÍ FILTRŮ
// =========================================================

function initScoutingTab() {
  if (!PLAYERS_DATA || PLAYERS_DATA.length === 0) return;
  loadShortlist();

  const currentCat = (typeof CONFIG !== 'undefined' && CONFIG.category) ? CONFIG.category : null;
  const catPlayers = PLAYERS_DATA.filter(p => !currentCat || !p.Kategorie || String(p.Kategorie).trim() === currentCat);

  // Naplnění roletky týmů
  const teamSelect = document.getElementById('scout-team-filter');
  if (teamSelect) {
    const teams = [...new Set(catPlayers.map(p => String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim()).filter(Boolean))].sort();
    teamSelect.innerHTML = '<option value="ALL">Všechny týmy</option>' +
      teams.map(t => `<option value="${t}">${cleanTeamName(t)}</option>`).join('');
  }

  // Naplnění roletky max. věku podle reálných dat v CSV
  const ageSelect = document.getElementById('scout-age-filter');
  if (ageSelect) {
    const ages = [...new Set(catPlayers.map(p => parseInt(p.Age)).filter(a => !isNaN(a) && a > 10 && a < 45))].sort((a, b) => a - b);
    ageSelect.innerHTML = '<option value="ALL">Bez omezení věku</option>' +
      ages.map(a => `<option value="${a}">Do ${a} let (≤ ${a})</option>`).join('');
  }

  // Nastavení výchozích os pro scatter
  applyScoutPositionDefaults(SCOUT_STATE.pos);
  SCOUT_STATE.initialized = true;
  renderScoutingView();
}

function applyScoutPositionDefaults(pos) {
  const cfg = SCOUT_CONFIG[pos];
  if (!cfg) return;
  SCOUT_STATE.scatterX = cfg.presets[0].x;
  SCOUT_STATE.scatterY = cfg.presets[0].y;
  populateScoutScatterControls();
}

function populateScoutScatterControls() {
  const xSel = document.getElementById('scout-scatter-x');
  const ySel = document.getElementById('scout-scatter-y');
  const presetBox = document.getElementById('scout-scatter-presets');
  const keys = SCOUT_STATE.pos === 'GK' ? SCOUT_GK_SCATTER_KEYS : SCOUT_OUTFIELD_SCATTER_KEYS;

  const optsHtml = keys.map(k => `<option value="${k}">${SCOUT_METRICS_META[k]?.label || k}</option>`).join('');
  if (xSel) { xSel.innerHTML = optsHtml; xSel.value = SCOUT_STATE.scatterX; }
  if (ySel) { ySel.innerHTML = optsHtml; ySel.value = SCOUT_STATE.scatterY; }

  if (presetBox) {
    const presets = SCOUT_CONFIG[SCOUT_STATE.pos].presets;
    presetBox.innerHTML = presets.map((pr, idx) => `
      <button onclick="applyScoutPreset(${idx})"
              class="px-2.5 py-1 text-xs font-bold rounded border border-gray-300 bg-white hover:border-brand-secondary hover:text-brand-secondary transition">
        ${pr.name}
      </button>
    `).join('');
  }
}

function setScoutPosition(pos) {
  SCOUT_STATE.pos = pos;
  if (pos === 'GK' || pos === 'ALL') {
    SCOUT_STATE.mode = 'natural';
  }
  SCOUT_STATE.sortCol = 'evalRating';
  SCOUT_STATE.sortDesc = true;
  applyScoutPositionDefaults(pos);
  renderScoutingView();
}

function setScoutMode(mode) {
  if ((SCOUT_STATE.pos === 'GK' || SCOUT_STATE.pos === 'ALL') && mode === 'all') return;
  SCOUT_STATE.mode = mode;
  renderScoutingView();
}

function applyScoutPreset(idx) {
  const pr = SCOUT_CONFIG[SCOUT_STATE.pos]?.presets[idx];
  if (!pr) return;
  SCOUT_STATE.scatterX = pr.x;
  SCOUT_STATE.scatterY = pr.y;
  const xSel = document.getElementById('scout-scatter-x');
  const ySel = document.getElementById('scout-scatter-y');
  if (xSel) xSel.value = pr.x;
  if (ySel) ySel.value = pr.y;
  renderScoutingView();
}

function onScoutFiltersChange() {
  const minsEl = document.getElementById('scout-min-minutes');
  const minsVal = document.getElementById('scout-min-minutes-val');
  if (minsEl) {
    SCOUT_STATE.minMins = parseInt(minsEl.value) || 0;
    if (minsVal) minsVal.textContent = SCOUT_STATE.minMins;
  }

  const ageEl = document.getElementById('scout-age-filter');
  if (ageEl) SCOUT_STATE.maxAge = ageEl.value;

  const teamEl = document.getElementById('scout-team-filter');
  if (teamEl) SCOUT_STATE.team = teamEl.value;

  const hideEl = document.getElementById('scout-hide-our-team');
  if (hideEl) SCOUT_STATE.hideOurTeam = hideEl.checked;

  const slEl = document.getElementById('scout-only-shortlist');
  if (slEl) SCOUT_STATE.onlyShortlist = slEl.checked;

  const searchEl = document.getElementById('scout-search-input');
  if (searchEl) SCOUT_STATE.search = searchEl.value.trim().toLowerCase();

  const xSel = document.getElementById('scout-scatter-x');
  const ySel = document.getElementById('scout-scatter-y');
  if (xSel && xSel.value) SCOUT_STATE.scatterX = xSel.value;
  if (ySel && ySel.value) SCOUT_STATE.scatterY = ySel.value;

  renderScoutingView();
}

function sortScoutTable(col) {
  if (SCOUT_STATE.sortCol === col) {
    SCOUT_STATE.sortDesc = !SCOUT_STATE.sortDesc;
  } else {
    SCOUT_STATE.sortCol = col;
    SCOUT_STATE.sortDesc = !(SCOUT_METRICS_META[col]?.invert);
  }
  renderScoutingView();
}

// =========================================================
// FILTROVÁNÍ A PŘEPOČET HRÁČŮ
// =========================================================

function getFilteredScoutPlayers() {
  if (!PLAYERS_DATA || PLAYERS_DATA.length === 0) return [];
  const currentCat = (typeof CONFIG !== 'undefined' && CONFIG.category) ? CONFIG.category : null;
  const ourTeam = (typeof CONFIG !== 'undefined' && CONFIG.ourTeam) ? CONFIG.ourTeam.trim() : '';

  const result = [];

  PLAYERS_DATA.forEach(p => {
    if (currentCat && p.Kategorie && String(p.Kategorie).trim() !== currentCat) return;

    const team = String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim();
    const mins = getScoutMetric(p, 'Minutes played');
    const age = parseInt(p.Age);
    const isGK = p.ratingGroup === 'GK' || String(p.Position || p.Pozice || '').toUpperCase().includes('GK');

    // 1. Minuty
    if (mins < SCOUT_STATE.minMins) return;

    // 2. Věk
    if (SCOUT_STATE.maxAge !== 'ALL' && !isNaN(age) && age > parseInt(SCOUT_STATE.maxAge)) return;

    // 3. Tým / Skrýt náš tým
    if (SCOUT_STATE.team !== 'ALL' && team !== SCOUT_STATE.team) return;
    if (SCOUT_STATE.hideOurTeam && ourTeam && team === ourTeam) return;

    // 4. Shortlist
    const pKey = getPlayerKey(p.Player, team);
    if (SCOUT_STATE.onlyShortlist && !SCOUT_STATE.shortlist.has(pKey)) return;

    // 5. Hledání jména
    if (SCOUT_STATE.search && !String(p.Player || '').toLowerCase().includes(SCOUT_STATE.search)) return;

    // 6. Post a režim ('natural' vs 'all')
if (SCOUT_STATE.pos === 'ALL') {
      // Projdou všichni hráči včetně brankářů
    } else if (SCOUT_STATE.pos === 'GK') {
      if (!isGK) return;
    } else if (SCOUT_STATE.mode === 'natural') {
      if (p.ratingGroup !== SCOUT_STATE.pos) return;
    } else {
      if (isGK) return;
    }

    // Výpočet ratingu pro zvolený post (konzistentně až od 300 minut)
    let evalRating = null;
    let overrideGroup = 'AUTO';

    if (mins >= 300) {
      if (SCOUT_STATE.mode === 'all' && p.ratingGroup !== SCOUT_STATE.pos && typeof RatingEngine !== 'undefined') {
        const evaluated = RatingEngine.evaluateAs(p, SCOUT_STATE.pos);
        evalRating = evaluated ? evaluated.rating : null;
        overrideGroup = SCOUT_STATE.pos;
      } else {
        evalRating = p.rating;
        overrideGroup = 'AUTO';
      }
    }

    result.push({
      ...p,
      _team: team,
      _mins: mins,
      _age: isNaN(age) ? null : age,
      _scoutRating: evalRating,
      _overrideGroup: overrideGroup,
      _isShortlisted: SCOUT_STATE.shortlist.has(pKey)
    });
  });

  // Řazení
  const col = SCOUT_STATE.sortCol;
  const desc = SCOUT_STATE.sortDesc;

  result.sort((a, b) => {
    let vA = (col === 'Player' || col === '_team') ? String(a[col] || '') : getScoutMetric(a, col);
    let vB = (col === 'Player' || col === '_team') ? String(b[col] || '') : getScoutMetric(b, col);

    if (typeof vA === 'string') {
      return desc ? vB.localeCompare(vA) : vA.localeCompare(vB);
    }

    // Null hodnoty (např. rating pod 300 min) vždy dolů
    const nullA = vA === null || vA === undefined || isNaN(vA);
    const nullB = vB === null || vB === undefined || isNaN(vB);
    if (nullA && nullB) return b._mins - a._mins;
    if (nullA) return 1;
    if (nullB) return -1;

    if (vA === vB) return b._mins - a._mins;
    return desc ? (vB - vA) : (vA - vB);
  });

  return result;
}

// =========================================================
// VYKRESLENÍ CELÉ ZÁLOŽKY (UI + SCATTER + TABULKA)
// =========================================================

function renderScoutingView() {
  if (!SCOUT_STATE.initialized && PLAYERS_DATA && PLAYERS_DATA.length > 0) {
    initScoutingTab();
    return;
  }

  // Aktualizace aktivních tlačítek postu
  document.querySelectorAll('.scout-pos-btn').forEach(btn => {
    const isActive = btn.dataset.pos === SCOUT_STATE.pos;
    btn.className = `scout-pos-btn px-3 py-1.5 rounded-md text-xs font-bold transition ${
      isActive
        ? 'bg-brand-secondary text-white shadow-sm'
        : 'bg-white text-gray-600 border border-gray-300 hover:border-brand-secondary hover:text-brand-secondary'
    }`;
  });

// Aktualizace režimu ('natural' vs 'all')
  const modeNatBtn = document.getElementById('scout-mode-natural');
  const modeAllBtn = document.getElementById('scout-mode-all');
  if (modeNatBtn && modeAllBtn) {
    const isAll = SCOUT_STATE.pos === 'ALL';
    const isGK = SCOUT_STATE.pos === 'GK';

    modeNatBtn.disabled = isAll;
    modeAllBtn.disabled = isAll || isGK;

    modeAllBtn.textContent = isAll
      ? 'Přepočet (zvolte post)'
      : (isGK ? 'Všichni polaři (nelze u GK)' : `Všichni polaři jako ${SCOUT_STATE.pos}`);

    modeNatBtn.className = `px-3 py-1.5 rounded-md text-xs font-bold transition ${
      isAll
        ? 'opacity-40 cursor-not-allowed text-gray-400'
        : (SCOUT_STATE.mode === 'natural' ? 'bg-brand-secondary text-white shadow-sm' : 'text-gray-600 hover:text-gray-900')
    }`;
    modeAllBtn.className = `px-3 py-1.5 rounded-md text-xs font-bold transition ${
      (isAll || isGK)
        ? 'opacity-40 cursor-not-allowed text-gray-400'
        : (SCOUT_STATE.mode === 'all' ? 'bg-brand-secondary text-white shadow-sm' : 'text-gray-600 hover:text-gray-900')
    }`;
  }

  // Počet položek v shortlistu
  const slCountEl = document.getElementById('scout-shortlist-count');
  if (slCountEl) slCountEl.textContent = SCOUT_STATE.shortlist.size;

  const players = getFilteredScoutPlayers();

  const countEl = document.getElementById('scout-results-count');
  if (countEl) countEl.textContent = players.length;

  renderScoutingScatter(players);
  renderScoutingTable(players);
}

function renderScoutingScatter(players) {
  const canvas = document.getElementById('scoutingScatterChart');
  if (!canvas) return;

  const xKey = SCOUT_STATE.scatterX;
  const yKey = SCOUT_STATE.scatterY;
  const xMeta = SCOUT_METRICS_META[xKey] || { label: xKey };
  const yMeta = SCOUT_METRICS_META[yKey] || { label: yKey };
  const ourTeam = (typeof CONFIG !== 'undefined' && CONFIG.ourTeam) ? CONFIG.ourTeam.trim() : '';

const scatterPlayers = SCOUT_STATE.pos === 'ALL'
    ? players.filter(p => p.ratingGroup !== 'GK' && !String(p.Position || p.Pozice || '').toUpperCase().includes('GK'))
    : players;

  const points = scatterPlayers
    .map(p => ({
      x: getScoutMetric(p, xKey),
      y: getScoutMetric(p, yKey),
      player: p
    }))
    .filter(pt => pt.x !== null && pt.y !== null && !isNaN(pt.x) && !isNaN(pt.y));

  // Výpočet mediánu pro kříž v grafu
  const median = (arr) => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 !== 0 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  };
  const medX = median(points.map(pt => pt.x));
  const medY = median(points.map(pt => pt.y));

  if (charts.scoutingScatter) charts.scoutingScatter.destroy();

  const medianCrosshairPlugin = {
    id: 'scoutMedianCrosshair',
    beforeDatasetsDraw(chart) {
      if (!points.length) return;
      const { ctx, chartArea: { left, right, top, bottom }, scales: { x, y } } = chart;
      const xPx = x.getPixelForValue(medX);
      const yPx = y.getPixelForValue(medY);

      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';

      if (xPx >= left && xPx <= right) {
        ctx.beginPath(); ctx.moveTo(xPx, top); ctx.lineTo(xPx, bottom); ctx.stroke();
      }
      if (yPx >= top && yPx <= bottom) {
        ctx.beginPath(); ctx.moveTo(left, yPx); ctx.lineTo(right, yPx); ctx.stroke();
      }
      ctx.restore();
    }
  };

  charts.scoutingScatter = new Chart(canvas, {
    type: 'scatter',
    data: {
      datasets: [{
        data: points,
        backgroundColor: points.map(pt => {
          const isSel = SCOUT_STATE.selectedPlayer &&
            SCOUT_STATE.selectedPlayer.name === pt.player.Player &&
            SCOUT_STATE.selectedPlayer.team === pt.player._team;
          if (isSel) return getBrandColor('secondary');
          if (pt.player._isShortlisted) return '#eab308';
          if (ourTeam && pt.player._team === ourTeam) return getBrandColor('primary', 0.85);
          return 'rgba(100, 116, 139, 0.55)';
        }),
        borderColor: points.map(pt => {
          const isSel = SCOUT_STATE.selectedPlayer &&
            SCOUT_STATE.selectedPlayer.name === pt.player.Player &&
            SCOUT_STATE.selectedPlayer.team === pt.player._team;
          if (isSel) return '#111827';
          if (pt.player._isShortlisted) return '#a16207';
          if (ourTeam && pt.player._team === ourTeam) return getBrandColor('secondary');
          return '#ffffff';
        }),
        borderWidth: points.map(pt => (pt.player._isShortlisted || (ourTeam && pt.player._team === ourTeam)) ? 2 : 1),
        pointRadius: points.map(pt => {
          const isSel = SCOUT_STATE.selectedPlayer &&
            SCOUT_STATE.selectedPlayer.name === pt.player.Player &&
            SCOUT_STATE.selectedPlayer.team === pt.player._team;
          if (isSel) return 9;
          if (pt.player._isShortlisted) return 7.5;
          if (ourTeam && pt.player._team === ourTeam) return 6.5;
          return 5;
        }),
        pointHoverRadius: 9
      }]
    },
    plugins: [medianCrosshairPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (evt, elements) => {
        if (elements && elements.length > 0) {
          const pt = points[elements[0].index];
          if (pt && pt.player) {
            selectScoutingPlayer(pt.player.Player, pt.player._team, pt.player._overrideGroup);
          }
        }
      },
      plugins: {
        legend: { display: false },
        datalabels: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => {
              const p = c.raw.player;
              const rStr = p._scoutRating !== null ? `★ ${p._scoutRating.toFixed(1).replace('.', ',')}` : '—';
              return [
                `${p.Player} (${cleanTeamName(p._team)}) · ${rStr}`,
                `${xMeta.label}: ${formatScoutVal(c.raw.x, xKey)} | ${yMeta.label}: ${formatScoutVal(c.raw.y, yKey)}`
              ];
            }
          }
        }
      },
      scales: {
        x: {
          beginAtZero: true, title: { display: true, text: `${xMeta.label} (čárkovaně = medián)`, font: { weight: 'bold', size: 11 } },
          reverse: Boolean(xMeta.invert)
        },
        y: {
          beginAtZero: true, title: { display: true, text: yMeta.label, font: { weight: 'bold', size: 11 } },
          reverse: Boolean(yMeta.invert)
        }
      }
    }
  });
}

function renderScoutingTable(players) {
  const thead = document.getElementById('scouting-table-head');
  const tbody = document.getElementById('scouting-table-body');
  if (!thead || !tbody) return;

  const cfg = SCOUT_CONFIG[SCOUT_STATE.pos];
  const ourTeam = (typeof CONFIG !== 'undefined' && CONFIG.ourTeam) ? CONFIG.ourTeam.trim() : '';

  const thSort = (colKey, label, align = 'right') => {
    const active = SCOUT_STATE.sortCol === colKey;
    const icon = active ? (SCOUT_STATE.sortDesc ? ' ▼' : ' ▲') : '';
    const cls = active ? 'text-brand-secondary font-black' : 'text-gray-500';
    return `<th onclick="sortScoutTable('${colKey}')" class="py-3 px-2 text-${align} cursor-pointer select-none hover:bg-gray-100 transition ${cls} whitespace-nowrap">${label}${icon}</th>`;
  };

  thead.innerHTML = `
    <tr>
      <th class="py-3 px-2 text-center w-8" title="Shortlist">★</th>
      <th class="py-3 px-2 text-center w-8 text-gray-400">#</th>
      ${thSort('Player', 'Hráč', 'left')}
      ${thSort('_team', 'Tým', 'left')}
      ${thSort('Age', 'Věk', 'center')}
      ${thSort('Minutes played', 'Min', 'right')}
      ${thSort('evalRating', SCOUT_STATE.mode === 'all' ? `Rating (${SCOUT_STATE.pos})` : 'Rating', 'center')}
      ${cfg.columns.map(c => thSort(c.key, c.label, 'right')).join('')}
    </tr>
  `;

  if (players.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${7 + cfg.columns.length}" class="py-8 text-center text-sm text-gray-400 italic">Zadaným filtrům neodpovídá žádný hráč.</td></tr>`;
    return;
  }

  tbody.innerHTML = players.map((p, i) => {
    const safeName = String(p.Player || '').replace(/'/g, "\\'");
    const safeTeam = String(p._team || '').replace(/'/g, "\\'");
    const isOur = ourTeam && p._team === ourTeam;
    const isSel = SCOUT_STATE.selectedPlayer &&
      SCOUT_STATE.selectedPlayer.name === p.Player &&
      SCOUT_STATE.selectedPlayer.team === p._team;

    let rowCls = 'hover:bg-gray-50 cursor-pointer transition-colors';
    if (isSel) rowCls = 'bg-brand-secondary-soft font-semibold cursor-pointer row-stripe-secondary';
    else if (isOur) rowCls = 'bg-brand-primary-soft cursor-pointer row-stripe-primary';

    const origPos = p.Position || p.OriginalPosition || p.Pozice || '-';
    const isConverted = SCOUT_STATE.mode === 'all' && p.ratingGroup !== SCOUT_STATE.pos;
    const posBadge = `<span class="ml-1.5 text-[10px] px-1.5 py-0.5 rounded font-bold ${
      isConverted ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-500'
    }" title="Původní pozice ve Wyscoutu">${origPos}</span>`;

    const badgeHtml = typeof renderRatingBadge === 'function'
      ? renderRatingBadge(p._scoutRating, p.Player, p._team, p._overrideGroup)
      : (p._scoutRating ?? '—');

    const starBtn = `
      <button onclick="toggleShortlistPlayer('${safeName}', '${safeTeam}', event)"
              class="text-base leading-none transition hover:scale-125 ${p._isShortlisted ? 'text-yellow-500' : 'text-gray-300 hover:text-yellow-400'}"
              title="${p._isShortlisted ? 'Odebrat ze shortlistu' : 'Přidat do shortlistu'}">
        ${p._isShortlisted ? '★' : '☆'}
      </button>`;

    const metricCells = cfg.columns.map(c => {
      const val = getScoutMetric(p, c.key);
      const isSortCol = SCOUT_STATE.sortCol === c.key;
      return `<td class="py-2 px-2 text-right tabular-nums ${isSortCol ? 'font-bold text-gray-900 bg-gray-50/70' : 'text-gray-700'}">${formatScoutVal(val, c.key)}</td>`;
    }).join('');

    return `
      <tr onclick="selectScoutingPlayer('${safeName}', '${safeTeam}', '${p._overrideGroup}')" class="${rowCls}">
        <td class="py-2 px-2 text-center">${starBtn}</td>
        <td class="py-2 px-2 text-center text-xs text-gray-400 tabular-nums">${i + 1}.</td>
        <td class="py-2 px-2 font-bold text-gray-900 whitespace-nowrap">${p.Player}${posBadge}</td>
        <td class="py-2 px-2 text-xs font-semibold ${isOur ? 'text-brand-primary' : 'text-gray-600'} whitespace-nowrap">${cleanTeamName(p._team)}</td>
        <td class="py-2 px-2 text-center text-xs text-gray-600 tabular-nums">${p._age ?? '—'}</td>
        <td class="py-2 px-2 text-right text-xs text-gray-600 tabular-nums">${p._mins}'</td>
        <td class="py-2 px-2 text-center" onclick="event.stopPropagation()">${badgeHtml}</td>
        ${metricCells}
      </tr>
    `;
  }).join('');
}

// =========================================================
// DETAIL HRÁČE (PIZZA GRAF + KARTA PŘÍMO V ZÁLOŽCE)
// =========================================================

function selectScoutingPlayer(playerName, teamName, overrideGroup = 'AUTO') {
  SCOUT_STATE.selectedPlayer = { name: playerName, team: teamName };

  const panel = document.getElementById('scouting-detail-panel');
  const titleEl = document.getElementById('scouting-detail-title');
  if (panel) panel.classList.remove('hidden');
  if (titleEl) titleEl.textContent = `${playerName} · ${cleanTeamName(teamName)}`;

  if (typeof renderPizzaChart === 'function') {
    renderPizzaChart(playerName, teamName, 'scouting-pizza-canvas', 'scouting-player-card');

    // Pokud jsme v režimu "Všichni polaři jako X", přepne rovnou i kartu na daný post
    if (overrideGroup && overrideGroup !== 'AUTO' && typeof onCardRatingGroupChange === 'function') {
      const card = document.getElementById('scouting-player-card');
      const sel = card?.querySelector('.card-rating-override-row select');
      if (sel) sel.value = overrideGroup;
      onCardRatingGroupChange('scouting-player-card', playerName, teamName, overrideGroup);
    }
  }

  renderScoutingView();
  panel?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeScoutingDetail() {
  SCOUT_STATE.selectedPlayer = null;
  const panel = document.getElementById('scouting-detail-panel');
  if (panel) panel.classList.add('hidden');
  if (charts['scouting-pizza-canvas']) charts['scouting-pizza-canvas'].destroy();
  renderScoutingView();
}