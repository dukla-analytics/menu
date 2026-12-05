function getBrandColor(type = 'primary', alpha = 1) {
  const varName = type === 'secondary' ? '--brand-secondary' : '--brand-primary';
  const hex = getComputedStyle(document.documentElement).getPropertyValue(varName).trim()
    || (type === 'secondary' ? '#7a1527' : '#d99b16');

  if (alpha >= 1) return hex;
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

let MATCHES = [];
let ALL_MATCHES = [];
let FACR_MATCHES = [];
let PLAYERS_DATA = [];
let LEAGUE_AVG = { xg: 0, xga: 0, possession: 0, ppda: 0 };

function getFacrKody() {
  const cfg = (typeof CONFIG !== 'undefined') ? CONFIG : {};
  const isYouthCategory = /^U\d{2}$/i.test(cfg.category || '');
  const base = cfg.facrKody || {};

  return Object.fromEntries(
    Object.entries(base).map(([kod, nazev]) => [
      kod,
      isYouthCategory ? `${nazev} ${cfg.category}` : nazev
    ])
  );
}

const getTeamName = (kod) => {
  let cistyKod = String(kod || '').trim();
  if (!cistyKod) return '';

  // 1. Starý číselný FAČR kód přeloží přes tabulku jako dřív
  const mapped = getFacrKody()[cistyKod];
  if (mapped) return mapped;

  // 2. Čistému názvu bez kategorie automaticky doplní U17 / U19 / U15 podle CONFIG.category
  const cfg = (typeof CONFIG !== 'undefined') ? CONFIG : {};
  const isYouthCategory = /^U\d{2}$/i.test(cfg.category || '');
  if (isYouthCategory && !new RegExp(`\\s+${cfg.category}$`, 'i').test(cistyKod)) {
    return `${cistyKod} ${cfg.category}`;
  }

  return cistyKod;
};

// Rozdělení metrik podle koncepce
const KONCEPCE = {
  "1": ["Progressive passes", "Progressive passes%", "Forward passes", "Forward passes%", "Passes to final third", "Passes to final third%", "Smart passes", "Smart passes%", "Deep completed passes", "Average pass length"],
  "2": ["Penalty area entries", "Penalty area entries_runs", "Penalty area entries_crosses", "Touches in penalty area", "Offensive duels", "Offensive duels%", "Crosses", "Crosses%", "Deep completed crosses", "Positional attacks", "Positional attacks%"],
  "3": ["xG", "Shots", "On target", "Shots on target%", "Goals", "Shotsfromoutside", "Shotsfromoutside%", "Average shot distance", "xGA"],
  "4": ["PPDA", "HighRecoveries", "Defensive duels", "Defensive duels%", "Interceptions", "Aerial duels", "Aerial duels%", "Shots against_ontarget", "xGA", "Fouls"],
  "5": ["Recoveries", "LowRecoveries", "MediumRecoveries", "HighRecoveries", "Losses", "LowLosses", "MediumLosses", "HighLosses", "Counterattacks", "Counterattacks%", "Average passes per possession"],
  "6": ["Possession %", "Passes", "Passes%", "Average passes per possession", "Match tempo", "Lateral passes", "Lateral passes%", "Long passes", "Long passes%", "Back passes", "Back passes%", "Long pass%", "Clearances"],
  "7": ["Set pieces", "Set pieces%", "Corners", "Corners%", "Free kicks", "Free kicks%", "Penalties", "Penalties%", "Throw ins", "Throw ins%"],
  "8": ["Interceptions", "HighRecoveries", "PPDA", "Defensive duels", "Defensive duels%", "Fouls", "Counterattacks", "Counterattacks%"]
};

// Překladový slovník metrik
const PREKLADY = {
  "Progressive passes": "Progresivní přihrávky",
  "Progressive passes%": "Úspěšné progr. přihrávky (%)",
  "Forward passes": "Přihrávky vpřed",
  "Forward passes%": "Úspěšné přihr. vpřed (%)",
  "Passes to final third": "Přihrávky do fin. třetiny",
  "Passes to final third%": "Úspěšné přihr. do fin. třetiny (%)",
  "Smart passes": "Chytré přihrávky",
  "Smart passes%": "Úspěšné chytré přihrávky (%)",
  "Deep completed passes": "Zkompletované přihr. hluboko",
  "Average pass length": "Průměrná délka přihrávky (m)",
  "Penalty area entries": "Vstupy do vápna",
  "Penalty area entries_runs": "Vstupy do vápna (náběhy)",
  "Penalty area entries_crosses": "Vstupy do vápna (centry)",
  "Touches in penalty area": "Dotyky ve vápně",
  "Offensive duels": "Ofenzivní souboje",
  "Offensive duels%": "Úspěšné ofenzivní souboje (%)",
  "Crosses": "Centry",
  "Crosses%": "Úspěšné centry (%)",
  "Deep completed crosses": "Úspěšné centry hluboko",
  "Positional attacks": "Postupné útoky",
  "Positional attacks%": "Zakončené postupné útoky (%)",
  "xG": "Očekávané góly (xG)",
  "Shots": "Střely",
  "On target": "Střely na branku",
  "Shots on target%": "Střely na branku (%)",
  "Goals": "Vstřelené góly",
  "Shotsfromoutside": "Střely z dálky",
  "Shotsfromoutside%": "Střely z dálky (%)",
  "Average shot distance": "Průměrná vzdálenost střely (m)",
  "xGA": "Očekávané inkasované góly (xGA)",
  "PPDA": "Intenzita presinku (PPDA)",
  "HighRecoveries": "Zisky míče vysoko",
  "Defensive duels": "Defenzivní souboje",
  "Defensive duels%": "Úspěšné defenzivní souboje (%)",
  "Interceptions": "Zachycené míče",
  "Aerial duels": "Hlavičkové souboje",
  "Aerial duels%": "Úspěšné hlavičkové souboje (%)",
  "Shots against_ontarget": "Střely proti na branku",
  "Fouls": "Fauly",
  "Shots against": "Střely proti",
  "Goals against": "Inkasované góly",
  "Recoveries": "Zisky míče (celkem)",
  "LowRecoveries": "Zisky nízko",
  "MediumRecoveries": "Zisky ve středu hřiště",
  "Losses": "Ztráty míče (celkem)",
  "LowLosses": "Ztráty nízko",
  "MediumLosses": "Ztráty ve středu hřiště",
  "HighLosses": "Ztráty vysoko",
  "Counterattacks": "Protiútoky",
  "Counterattacks%": "Zakončené protiútoky (%)",
  "Average passes per possession": "Průměr přihrávek na držení",
  "Possession %": "Držení míče (%)",
  "Passes": "Přihrávky",
  "Passes%": "Úspěšnost přihrávek (%)",
  "Match tempo": "Tempo hry (přihr./min)",
  "Lateral passes": "Přihrávky do šířky",
  "Lateral passes%": "Úspěšné přihrávky do šířky (%)",
  "Long passes": "Dlouhé přihrávky",
  "Long passes%": "Úspěšné dlouhé přihrávky (%)",
  "Back passes": "Přihrávky dozadu",
  "Back passes%": "Úspěšné přihrávky dozadu (%)",
  "Long pass%": "Podíl dlouhých přihrávek (%)",
  "Clearances": "Odkopy (Clearances)",
  "Set pieces": "Standardní situace",
  "Set pieces%": "Zakončené standardky (%)",
  "Corners": "Rohové kopy",
  "Corners%": "Zakončené rohy (%)",
  "Free kicks": "Volné kopy",
  "Free kicks%": "Zakončené volné kopy (%)",
  "Penalties": "Penalty",
  "Penalties%": "Proměněné penalty (%)",
  "Throw ins": "Auty",
  "Throw ins%": "Úspěšné auty (%)"
};

function t(key) {
  return PREKLADY[key] || key;
}

// Normalizace Wyscout týmových dat
function normalizeData(rows) {
  let lastMatchStr = '';
  let lastDateStr = '';

  return rows.map(r => {
    const teamKey = Object.keys(r).find(k => k.trim().toLowerCase() === 'team');
    const team = teamKey && r[teamKey] ? r[teamKey].toString().trim() : '';
    if (!team) return null;

    const matchKey = Object.keys(r).find(k => k.trim().toLowerCase() === 'match');
    let matchStr = matchKey && r[matchKey] ? r[matchKey].toString().trim() : '';
    if (matchStr !== '') lastMatchStr = matchStr;
    else matchStr = lastMatchStr;

    const dateKey = Object.keys(r).find(k => k.trim().toLowerCase() === 'date');
    let dateStr = dateKey && r[dateKey] ? r[dateKey].toString().trim() : '';
    if (dateStr.includes(' ')) dateStr = dateStr.split(' ')[0];

    if (dateStr.includes('-')) {
      const parts = dateStr.split('-');
      if (parts.length === 3 && parts[0].length === 4) dateStr = `${parts[2]}.${parts[1]}.${parts[0]}`;
    } else if (dateStr.includes('/')) {
      const parts = dateStr.split('/');
      if (parts.length === 3) {
        if (parts[2].length === 4) dateStr = `${parts[1]}.${parts[0]}.${parts[2]}`;
        else if (parts[0].length === 4) dateStr = `${parts[2]}.${parts[1]}.${parts[0]}`;
      }
    }

    if (dateStr !== '') lastDateStr = dateStr;
    else dateStr = lastDateStr;

    let opponent = '', isHome = 0, score = '';
    const scoreMatch = matchStr.match(/(\d+:\d+)/);
    if (scoreMatch) {
      score = scoreMatch[1];
      const teamsPart = matchStr.replace(score, '').trim();
      const teams = teamsPart.split(' - ').map(t => t.trim());
      if (teams.length >= 2) {
        isHome = (teams[0] === team) ? 1 : 0;
        opponent = isHome ? teams[1] : teams[0];
      }
    }

    let obj = {
      date: dateStr,
      team: team,
      opponent: opponent,
      isHome: isHome,
      score: score,
      xg: parseFloat(r[' xG'] || r['xG'] || 0),
      xga: parseFloat(r['xGA'] || 0),
      goals: parseInt(r['Goals'] || 0),
      goalsAgainst: parseInt(r['Conceded goals'] || 0),
      shots: parseInt(r['Shots'] || 0),
      shotsAgainst: parseInt(r['Shots against'] || 0),
      onTarget: parseInt(r['On target'] || 0),
      ppda: parseFloat(r['PPDA'] || 0),
      possession: parseFloat(r['Possession %'] || 50),
      passes: parseInt(r['Passes'] || 0),
      accPasses: parseInt(r['Passes_suc'] || 0)
    };

    Object.keys(r).forEach(k => {
      let safeKey = k.trim();
      if (safeKey.toLowerCase() === 'scheme' || safeKey.toLowerCase() === 'formation') {
        obj[safeKey] = r[k] ? String(r[k]) : '-';
        return;
      }
      if (r[k] != null && r[k] !== "") {
        let valStr = r[k].toString().replace(',', '.');
        let val = parseFloat(valStr);
        if (!isNaN(val)) obj[safeKey] = val;
      }
    });

    return obj;
  }).filter(r => r !== null);
}

// Ligové průměry
function calculateLeagueAverages() {
  let validMatchesCount = 0;
  let sums = {};
  const parseNum = (val) => {
    if (val === undefined || val === null || val === '') return NaN;
    if (typeof val === 'number') return val;
    return parseFloat(val.toString().replace(',', '.'));
  };

  MATCHES.forEach(m => {
    if (m.team) {
      validMatchesCount++;
      Object.keys(m).forEach(key => {
        let val = parseNum(m[key]);
        if (!isNaN(val)) {
          if (!sums[key]) sums[key] = 0;
          sums[key] += val;
        }
      });
    }
  });

  if (validMatchesCount === 0) return;

  Object.keys(sums).forEach(key => {
    LEAGUE_AVG[key] = sums[key] / validMatchesCount;
  });

  let totalPasses = 0, totalAccuratePasses = 0, totalShots = 0, totalOnTarget = 0;
  MATCHES.forEach(m => {
    if (m.team) {
      let p = parseNum(m.passes || m['passes'] || m['L']);
      let ap = parseNum(m.accurate_passes || m['accurate_passes'] || m['M']);
      if (!isNaN(p)) totalPasses += p;
      if (!isNaN(ap)) totalAccuratePasses += ap;

      let s = parseNum(m.shots || m['shots'] || m['I']);
      let ot = parseNum(m.on_target || m['on_target'] || m['J']);
      if (!isNaN(s)) totalShots += s;
      if (!isNaN(ot)) totalOnTarget += ot;
    }
  });

  LEAGUE_AVG.accurate_passes_pct = totalPasses > 0 ? (totalAccuratePasses / totalPasses) * 100 : 0;
  LEAGUE_AVG.on_target_pct = totalShots > 0 ? (totalOnTarget / totalShots) * 100 : 0;
}

// Načtení hráčských dat + výpočet ratingu
function loadPlayersData(onCompleteCallback) {
  Papa.parse(CONFIG.playersCsvUrl, {
    download: true,
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
    complete: function(results) {
      PLAYERS_DATA = RatingEngine.calculate(results.data, 300);
      console.log("Hráčská data úspěšně stažena, celkem řádků:", PLAYERS_DATA.length);
      if (typeof onCompleteCallback === 'function') onCompleteCallback();
    },
    error: function(err) {
      console.error("Chyba při stahování hráčských dat:", err);
    }
  });
}

// Hráčské pomocné funkce a percentily
function getSafeMetric(p, keys) {
  for (let k of keys) {
    if (p[k] !== undefined && p[k] !== '') {
      const val = parseFloat(String(p[k]).replace(',', '.'));
      if (!isNaN(val)) return val;
    }
  }
  return null;
}

function getGeneralPosition(posString) {
  if (!posString) return 'All';
  const pos = String(posString).toUpperCase().trim();
  if (pos.includes('GK') || pos.includes('BRANKÁŘ')) return 'Brankář';
  if (pos.includes('CB') || pos.includes('LB') || pos.includes('RB') || pos.includes('WB')) return 'Obrana';
  if (pos.includes('MF') || pos === 'LM' || pos === 'RM' || pos.includes('DM') || pos.includes('CM') || pos.includes('AM')) return 'Záloha';
  if (pos.includes('CF') || pos.includes('WF') || pos === 'RW' || pos === 'LW' || pos === 'ST') return 'Útok';
  return 'All';
}

function getReferenceGroup(category, minMinutes = 0, positionFilter = 'All') {
  return PLAYERS_DATA.filter(p => {
    if (p['Kategorie'] !== category) return false;
    let mins = parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
    if (mins < minMinutes) return false;
    let rawPos = p['Position'] || p['OriginalPosition'] || p['Pozice'] || "";
    let genPos = getGeneralPosition(rawPos);
    if (genPos === 'Brankář') return false;
    if (positionFilter !== 'All' && genPos !== positionFilter) return false;
    return true;
  });
}

function calculateDynamicPercentile(playerValue, referenceArray) {
  if (isNaN(playerValue) || playerValue === null) return 0;
  let validValues = referenceArray.filter(v => typeof v === 'number' && !isNaN(v)).sort((a, b) => a - b);
  if (validValues.length === 0) return 0;
  let strictlyLower = validValues.filter(v => v < playerValue).length;
  let equal = validValues.filter(v => v === playerValue).length;
  return Math.round(((strictlyLower + (0.5 * equal)) / validValues.length) * 100);
}
function cleanTeamName(name) {
  if (!name) return '';
  return String(name).replace(/\s+U\d{2}$/i, '').trim();
}
function parseCzDate(dateStr) {
  if (!dateStr) return 0;
  const clean = String(dateStr).trim().split(' ')[0];
  if (clean.includes('.')) {
    const [d, m, y] = clean.split('.');
    if (y) return new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`).getTime() || 0;
  }
  return new Date(clean).getTime() || 0;
}

function getFullTeamSchedule(teamName) {
  if (!teamName) return [];

  const wyscoutMatches = ALL_MATCHES
    .filter(m => m.team === teamName)
    .map(m => ({ ...m, hasWyscout: true }));

  const combined = [...wyscoutMatches];

  FACR_MATCHES.forEach(fm => {
    if (!fm['Score'] || !String(fm['Score']).includes(':')) return;
    const home = getTeamName(fm['Home']);
    const away = getTeamName(fm['Away']);
    if (home !== teamName && away !== teamName) return;

    const isHome = home === teamName ? 1 : 0;
    const opp = isHome ? away : home;

    // Pokud už zápas ve Wyscout datech je (stejný soupeř a stejné hřiště), nepřidáváme ho podruhé
    const alreadyExists = wyscoutMatches.some(wm => wm.opponent === opp && wm.isHome === isHome);
    if (alreadyExists) return;

    const rawScore = String(fm['Score']).split('(')[0].replace(/[^\d:]/g, '');
    const [hgStr, agStr] = rawScore.split(':');
    const hg = parseInt(hgStr);
    const ag = parseInt(agStr);
    if (isNaN(hg) || isNaN(ag)) return;

    const rawDate = fm['Date'] ? String(fm['Date']).trim().split(' ')[0] : '';

    combined.push({
      date: rawDate,
      team: teamName,
      opponent: opp,
      isHome: isHome,
      score: `${hg}:${ag}`,
      goals: isHome ? hg : ag,
      goalsAgainst: isHome ? ag : hg,
      hasWyscout: false
    });
  });

  return combined.sort((a, b) => parseCzDate(b.date) - parseCzDate(a.date));
}