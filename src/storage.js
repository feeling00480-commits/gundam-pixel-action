// Persistent settings, career records & customizable input bindings (localStorage)

export const SETTINGS_STORAGE_KEY = 'gundam_pixel_settings_v1';
export const RECORDS_STORAGE_KEY = 'gundam_pixel_records_v1';

// Customizable button map (Razer Edge default: L2=Sub, R2=Heavy/W3, L1=Auto-Fire, R1=Reload, X=W1, Y=Melee, A=Jump, B=Dash)
export const GP_STORAGE_KEY = 'gundam_pixel_gp_map_v2';
export const GP_DEFAULT_MAP = {
  fire1: 2,     // X / □
  melee: 3,     // Y / △
  heavy: 7,     // R2 / RT
  sub: 6,       // L2 / LT
  autoFire: 4,  // L1 / LB
  dash: 1,      // B / ○
  jump: 0,      // A / ×
  reload: 5,    // R1 / RB
  zoom: 11,     // R3
};
export const GP_ACTION_ORDER = ['fire1', 'melee', 'heavy', 'sub', 'autoFire', 'dash', 'jump', 'reload', 'zoom'];
export const GP_BTN_LABELS = {
  0: 'A / ×', 1: 'B / ○', 2: 'X / □', 3: 'Y / △',
  4: 'L1 / LB', 5: 'R1 / RB', 6: 'L2 / LT', 7: 'R2 / RT',
  8: 'VIEW', 9: 'START', 10: 'L3', 11: 'R3',
  12: 'D-UP', 13: 'D-DN', 14: 'D-LT', 15: 'D-RT',
};

export const KM_STORAGE_KEY = 'gundam_pixel_km_map_v1';
export const KM_ACTION_ORDER = ['fire1', 'melee', 'sub', 'heavy', 'jump', 'dash', 'reload', 'zoom'];
export const KM_DEFAULT_MAP = {
  fire1:  'Mouse0',
  melee:  'Mouse2',
  sub:    'KeyQ',
  heavy:  'KeyE',
  jump:   'Space',
  dash:   'ShiftLeft',
  reload: 'KeyR',
  zoom:   'KeyC',
};

export const KB_STORAGE_KEY = 'gundam_pixel_kb_map_v1';
export const KB_DEFAULT_MAP = {
  fire1:    'KeyJ',
  melee:    'KeyK',
  sub:      'KeyU',
  heavy:    'KeyI',
  jump:     'Space',
  dash:     'ShiftLeft',
  reload:   'KeyR',
  autoFire: 'KeyF',
  zoom:     'KeyC',
};

export function saveSettings({ muted, lightPresetIdx, userZoomOverride }) {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
      muted: !!muted,
      lightPresetIdx,
      userZoomOverride,
    }));
  } catch {}
}

export function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    return (saved && typeof saved === 'object') ? saved : null;
  } catch {
    return null;
  }
}

export function defaultRecords() {
  return {
    bestWave: 0,
    bestKills: 0,
    totalKills: 0,
    runs: 0,
    bestByMap: {
      ruins: { wave: 0, kills: 0 },
      abaoaqu: { wave: 0, kills: 0 },
    },
  };
}

export function loadRecords() {
  try {
    const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return defaultRecords();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaultRecords();
    const base = defaultRecords();
    base.bestWave = Math.max(0, Number(parsed.bestWave) || 0);
    base.bestKills = Math.max(0, Number(parsed.bestKills) || 0);
    base.totalKills = Math.max(0, Number(parsed.totalKills) || 0);
    base.runs = Math.max(0, Number(parsed.runs) || 0);
    if (parsed.bestByMap && typeof parsed.bestByMap === 'object') {
      for (const mapKey of ['ruins', 'abaoaqu']) {
        const m = parsed.bestByMap[mapKey];
        if (m && typeof m === 'object') {
          base.bestByMap[mapKey] = {
            wave: Math.max(0, Number(m.wave) || 0),
            kills: Math.max(0, Number(m.kills) || 0),
          };
        }
      }
    }
    return base;
  } catch {
    return defaultRecords();
  }
}

export function saveRecords(rec) {
  try {
    window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(rec));
  } catch {}
}

export function applyRunRecords({ wave, kills, mapId, isFinal = false }) {
  const rec = loadRecords();
  const safeWave = Math.max(1, Number(wave) || 1);
  const safeKills = Math.max(0, Number(kills) || 0);
  const isNewBestWave = safeWave > rec.bestWave;
  const isNewBestKills = safeKills > rec.bestKills;
  if (isNewBestWave) rec.bestWave = safeWave;
  if (isNewBestKills) rec.bestKills = safeKills;
  const mapKey = mapId === 'abaoaqu' ? 'abaoaqu' : 'ruins';
  if (!rec.bestByMap[mapKey]) rec.bestByMap[mapKey] = { wave: 0, kills: 0 };
  if (safeWave > rec.bestByMap[mapKey].wave) rec.bestByMap[mapKey].wave = safeWave;
  if (safeKills > rec.bestByMap[mapKey].kills) rec.bestByMap[mapKey].kills = safeKills;
  if (isFinal) {
    rec.runs += 1;
    rec.totalKills += safeKills;
  }
  saveRecords(rec);
  return { rec, isNewBestWave, isNewBestKills };
}

export function loadGamepadMap() {
  try {
    const raw = window.localStorage.getItem(GP_STORAGE_KEY);
    if (!raw) return { ...GP_DEFAULT_MAP };
    const parsed = JSON.parse(raw);
    const out = { ...GP_DEFAULT_MAP };
    for (const k of GP_ACTION_ORDER) {
      if (typeof parsed[k] === 'number' && parsed[k] >= 0 && parsed[k] <= 15 && parsed[k] !== 9) {
        out[k] = parsed[k];
      }
    }
    return out;
  } catch {
    return { ...GP_DEFAULT_MAP };
  }
}

export function saveGamepadMap(gpMap) {
  try { window.localStorage.setItem(GP_STORAGE_KEY, JSON.stringify(gpMap)); } catch {}
}

export function getGamepadBtnLabel(idx) {
  return GP_BTN_LABELS[idx] || `BTN ${idx}`;
}

export function loadStringBindMap(storageKey, defaults, order) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw);
    const out = { ...defaults };
    for (const k of order) {
      if (typeof parsed[k] === 'string' && parsed[k].length > 0) out[k] = parsed[k];
    }
    return out;
  } catch {
    return { ...defaults };
  }
}

export function saveStringBindMap(storageKey, map) {
  try { window.localStorage.setItem(storageKey, JSON.stringify(map)); } catch {}
}

export function bindKeyInMap(map, order, actionKey, newCode, saveFn) {
  const oldCode = map[actionKey];
  for (const k of order) {
    if (k !== actionKey && map[k] === newCode) {
      map[k] = oldCode;
      break;
    }
  }
  map[actionKey] = newCode;
  saveFn();
}

export function getInputCodeLabel(code) {
  if (!code) return '---';
  if (code === 'Mouse0') return 'LMB';
  if (code === 'Mouse1') return 'MMB';
  if (code === 'Mouse2') return 'RMB';
  if (code === 'Mouse3') return 'MB4';
  if (code === 'Mouse4') return 'MB5';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'SPACE';
  if (code === 'ShiftLeft') return 'L-SHIFT';
  if (code === 'ShiftRight') return 'R-SHIFT';
  if (code === 'ControlLeft') return 'L-CTRL';
  if (code === 'ControlRight') return 'R-CTRL';
  if (code === 'AltLeft') return 'L-ALT';
  if (code === 'AltRight') return 'R-ALT';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  return code.toUpperCase();
}
