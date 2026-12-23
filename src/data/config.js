import { WORLD_W, WORLD_H } from '../math.js';

export function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export const MAP_CX = WORLD_W * 0.5; // 768
export const MAP_CY = WORLD_H * 0.5; // 768

export const MAX_HOVER_ALTITUDE = 42;
export const MAX_WAIST_TWIST = (70 * Math.PI) / 180; // ±70° (140° total waist twist!)
export const BASE_MISSILE_CD = 5.0;
export const BASE_WHIP_CD = 5.0;
export const BASE_RELOAD_DUR = 1.85;
export const MELEE_DASH_MAX_DIST = 68; // Matches Quick Boost distance (~68 world units)
export const MELEE_HITSTUN_DUR = 0.5;   // 0.5s stagger on every melee hit (global player + enemies)
export const MELEE_PROTECT_HITS = 6;    // 2 full 3-hit combos (6 hits) triggers stagger protection!
export const MELEE_PROTECT_DUR = 1.5;   // 1.5s white Super-Armor protection immunity!
export const MELEE_CHAIN_WINDOW = 2.4;  // Chain counter resets if unhit for 2.4s
export const WHIP_PARALYSIS_DUR = 2.0;  // 2.0s electric paralysis after Heat Rod pull!
export const BASE_DASH_CD = 0.44;

export const LIGHTING_PRESETS = [
  {
    name: '暖金夕陽',
    bg: [0.09, 0.11, 0.14],
    sunDir: normalize3([-0.74, -0.36, 0.56]),
    sunColor: [1.20, 0.82, 0.45],
    ambColor: [0.36, 0.42, 0.51],
    shadowTint: [0.74, 0.82, 0.96],
    vignetteTint: [0.48, 0.52, 0.62],
    exposure: 1.07,
  },
  {
    name: '陰鬱鉛灰',
    bg: [0.08, 0.10, 0.12],
    sunDir: normalize3([-0.55, -0.40, 0.73]),
    sunColor: [0.85, 0.87, 0.90],
    ambColor: [0.39, 0.44, 0.49],
    shadowTint: [0.70, 0.76, 0.86],
    vignetteTint: [0.42, 0.48, 0.56],
    exposure: 1.03,
  },
  {
    name: '餘燼黃昏',
    bg: [0.07, 0.07, 0.10],
    sunDir: normalize3([-0.82, -0.28, 0.40]),
    sunColor: [1.25, 0.57, 0.28],
    ambColor: [0.25, 0.29, 0.39],
    shadowTint: [0.62, 0.68, 0.88],
    vignetteTint: [0.38, 0.36, 0.50],
    exposure: 1.08,
  },
];

// Orbital High-Contrast Space Lighting (A Baoa Qu Zero-G & Space Hangar!)
export const SPACE_LIGHTING = {
  name: '阿・巴瓦・庫宇宙',
  bg: [0.022, 0.032, 0.068],
  sunDir: normalize3([-0.68, -0.42, 0.60]),
  sunColor: [1.14, 1.08, 1.00],
  ambColor: [0.34, 0.40, 0.54],
  shadowTint: [0.62, 0.72, 0.94],
  vignetteTint: [0.22, 0.30, 0.48],
  exposure: 1.08,
};

// Multi-Theater Map Architecture (Ground Ruins 1.0G vs A Baoa Qu Zero-G Space!)
export const MAP_CONFIGS = {
  ruins: {
    id: 'ruins',
    spaceMode: false,
    gravity: 290,
    hasBuildings: true,
    hasGrass: true,
    hasBeamSweep: false,
    enemySupport: { zeon: 'type61', efsf: 'magella' },
  },
  abaoaqu: {
    id: 'abaoaqu',
    spaceMode: true,
    gravity: 0,
    hasBuildings: false,
    hasGrass: false,
    hasBeamSweep: true,
    enemySupport: { zeon: 'ball', efsf: 'oggo' },
  },
};

// Faction Metadata & Loadout Tables
export const FACTIONS = {
  zeon: {
    id: 'zeon',
    name: '吉翁公國軍',
    unitName: 'MS-06J // 陸戰型薩克 II',
    portraitKey: 'zaku',
    accent: '#6ec288',
    rifleLabel: '120mm MG',
    meleeLabel: '電熱斧三連斬',
    meleeColor: [0.24, 1, 0.42],
    heavyA: { key: 'bazooka', name: '280mm 薩克巴祖卡', short: '280mm 巴祖卡', ammo: 6, desc: '替換 [3] 號補給武裝（6 發）：扛肩無後座火箭筒，超大範圍雙重高爆清場。' },
    heavyB: { key: 'asr',     name: 'ASR-78 對艦步槍', short: 'ASR-78 對艦砲', ammo: 5, desc: '替換 [3] 號補給武裝（5 發）：超長槍管狙擊砲，極高速直線貫穿多台敵機。' },
    enemyName: '聯邦部隊',
    bossName: 'RX-79[G] 陸戰型鋼彈',
    bossPortrait: 'gundam',
  },
  efsf: {
    id: 'efsf',
    name: '地球聯邦軍',
    unitName: 'RGM-79[G] // 陸戰型吉姆',
    portraitKey: 'gm',
    accent: '#e0894a',
    rifleLabel: '100mm MG',
    meleeLabel: '光束劍三連斬',
    meleeColor: [1.0, 0.38, 0.65],
    heavyA: { key: 'bazooka', name: '聯邦火箭發射器', short: '聯邦火箭筒', ammo: 6, desc: '替換 [3] 號補給武裝（6 發）：扛肩聯邦重火箭筒，大範圍高爆破防清場。' },
    heavyB: { key: 'asr',     name: '180mm 陸戰型加農砲', short: '180mm 加農砲', ammo: 5, desc: '替換 [3] 號補給武裝（5 發）：08MS 名物大口徑長砲，極高速直線貫穿敵軍！' },
    enemyName: '吉翁部隊',
    bossName: 'MS-07B-3 古夫特裝型',
    bossPortrait: 'gouf',
  },
};

// Player chassis stats are independent of enemy wave and boss scaling.
const standardChassis = { tier: 'C', baseAp: 900, speed: 1, boost: 100, regen: 1, dashCd: 1, armorPct: 0, meleeMult: 1.0 };

export const PLAYABLE_UNITS = {
  zaku: {
    id: 'zaku', faction: 'zeon',
    unitName: 'MS-06J // 陸戰型薩克 II',
    titleColor: '#a2ebb6', accent: '#6ec288', portraitKey: 'zaku',
    rifleLabel: '120mm MG', meleeLabel: '電熱斧三連斬',
    meleeColor: [0.24, 1.0, 0.42],
    hasSpecialWeapons: true,
    ...standardChassis, baseAmmo: 90, baseDmg: 22, baseFireCd: 0.092,
  },
  char: {
    id: 'char', faction: 'zeon', unitName: 'MS-06R // 夏亞專用高機動薩克 II',
    titleColor: '#ffada4', accent: '#ee554d', portraitKey: 'char',
    rifleLabel: '120mm MG', meleeLabel: '電熱斧三連斬', meleeColor: [0.24, 1, 0.42],
    hasSpecialWeapons: false,
    builtin3: { weapon: 'bazooka', ammo: 4, twin: false, dmg: 400, cd: 7.0, labelKey: 'wpn.zaku_bazooka_short' },
    baseAmmo: 120, baseDmg: 34, baseFireCd: 0.076,
    tier: 'A', baseAp: 1460, speed: 1.50, boost: 172, regen: 1.55, dashCd: 0.60, armorPct: 12, meleeMult: 1.45,
  },
  gouf: {
    id: 'gouf', faction: 'zeon',
    unitName: 'MS-07B-3 // 古夫特裝型',
    titleColor: '#8cc8ff', accent: '#66b8ff', portraitKey: 'gouf',
    rifleLabel: '75mm 格林機砲', meleeLabel: '電熱軍刀三連斬',
    meleeColor: [1.0, 0.56, 0.18],
    hasSpecialWeapons: false, tripleGunSub: true,
    tier: 'B', baseAp: 1080, speed: 1.26, boost: 134, regen: 1.28, dashCd: 0.78, armorPct: 4, meleeMult: 1.45,
    baseAmmo: 140, baseDmg: 23, baseFireCd: 0.064,
  },
  dom: {
    id: 'dom', faction: 'zeon',
    unitName: 'MS-09 // 德姆',
    titleColor: '#d4bfff', accent: '#a78bfa', portraitKey: 'dom',
    rifleLabel: '巨人火箭筒', meleeLabel: '電熱軍刀三連斬',
    meleeColor: [1.0, 0.88, 0.24],
    hasSpecialWeapons: false, hoverGlide: true, explosivePrimary: true, scatterBeamSub: true,
    tier: 'B', baseAp: 1220, speed: 1.18, boost: 122, regen: 1.18, dashCd: 0.88, armorPct: 6, meleeMult: 1.20,
    baseAmmo: 12, baseDmg: 245, baseFireCd: 0.78,
  },
  kampfer: {
    id: 'kampfer', faction: 'zeon',
    unitName: 'MS-18E // 肯普法',
    titleColor: '#9ce0ff', accent: '#38bdf8', portraitKey: 'kampfer',
    rifleLabel: '霰彈槍', meleeLabel: '光束劍三連斬',
    meleeColor: [1.0, 0.38, 0.65],
    hasSpecialWeapons: false, hoverGlide: true, shotgunPellets: 10, shotgunShortRange: true,
    builtin3: { weapon: 'bazooka', ammo: 3, twin: true, dmg: 195, cd: 8.0, speed: 470, lat: 10.2, zOff: 0, labelKey: 'wpn.twin_bazooka' },
    sturmFaustSub: true,
    tier: 'B', baseAp: 820, speed: 1.42, boost: 156, regen: 1.46, dashCd: 0.66, armorPct: 0, meleeMult: 1.20,
    baseAmmo: 14, baseDmg: 19, baseFireCd: 0.54,
  },
  gm: {
    id: 'gm', faction: 'efsf',
    unitName: 'RGM-79[G] // 陸戰型吉姆',
    titleColor: '#ffd096', accent: '#e0894a', portraitKey: 'gm',
    rifleLabel: '100mm MG', meleeLabel: '光束劍三連斬',
    meleeColor: [1.0, 0.38, 0.65],
    hasSpecialWeapons: true,
    ...standardChassis, baseAmmo: 90, baseDmg: 22, baseFireCd: 0.092,
  },
  gundam: {
    id: 'gundam', faction: 'efsf',
    unitName: 'RX-79[G] // 陸戰型鋼彈',
    titleColor: '#ffe082', accent: '#ffd56b', portraitKey: 'gundam',
    rifleLabel: '100mm MG', meleeLabel: '光束劍三連斬',
    meleeColor: [1.0, 0.38, 0.65],
    hasSpecialWeapons: false,
    builtin3: { weapon: 'asr', ammo: 3, twin: false, dmg: 360, cd: 7.5, labelKey: 'wpn.efsf_cannon_short' },
    tier: 'B', baseAp: 1340, speed: 0.98, boost: 102, regen: 1.02, dashCd: 1.04, armorPct: 12, meleeMult: 1.20,
    baseAmmo: 100, baseDmg: 28, baseFireCd: 0.084,
  },
  ref_gm79: {
    id: 'ref_gm79', faction: 'efsf', unitName: 'RGM-79 // 吉姆', portraitKey: 'gm79',
    accent: '#7cdace', titleColor: '#a0ede0', rifleLabel: '光束噴槍', meleeLabel: '光束劍三連斬',
    meleeColor: [1, 0.38, 0.65], hasSpecialWeapons: true, ...standardChassis, baseAp: 880, speed: 1.04, boost: 104, baseAmmo: 24,
    baseDmg: 100, baseFireCd: 0.44, vulcan: true, bazookaOnly: true, beam: { length: 19, speed: 640, width: 2.1 },
  },
  ref_rx78: {
    id: 'ref_rx78', faction: 'efsf', unitName: 'RX-78-2 // 鋼彈', portraitKey: 'rx78',
    accent: '#ffd56b', titleColor: '#ffe082', rifleLabel: '光束步槍', meleeLabel: '光束劍三連斬',
    meleeColor: [1, 0.38, 0.65], hasSpecialWeapons: false,
    builtin3: { weapon: 'bazooka', ammo: 4, twin: false, dmg: 400, cd: 7.0, labelKey: 'wpn.efsf_bazooka_short' },
    baseAmmo: 14,
    tier: 'A', baseAp: 1600, speed: 1.38, boost: 158, regen: 1.42, dashCd: 0.66, armorPct: 16, meleeMult: 1.45,
    baseDmg: 305, baseFireCd: 0.76, vulcan: true, beam: { length: 135, range: 760, speed: 1350, width: 2.1 },
  },
  guncannon: {
    id: 'guncannon', faction: 'efsf', unitName: 'RX-77-2 // 鋼加農', portraitKey: 'guncannon',
    accent: '#f87171', titleColor: '#fca5a5', rifleLabel: '光束步槍', meleeLabel: '重拳三連擊',
    meleeColor: [1.0, 0.72, 0.28], hasSpecialWeapons: false,
    builtin3: { weapon: 'bazooka', ammo: 3, twin: true, dmg: 215, cd: 7.5, speed: 580, lat: 5.0, zOff: 3, labelKey: 'wpn.shoulder_cannon' },
    vulcan: true, baseAmmo: 12,
    tier: 'B', baseAp: 1500, speed: 0.90, boost: 92, regen: 0.94, dashCd: 1.14, armorPct: 16, meleeMult: 1.0,
    baseDmg: 248, baseFireCd: 0.90, beam: { length: 135, range: 760, speed: 1350, width: 2.1 },
  },
};

export const HANGAR_CATALOG = [
  {
    id: 'zaku', faction: 'PRINCIPALITY OF ZEON · 吉翁公國軍', color: '#8ce8a6',
    name: 'MS-06J 陸戰型薩克 II', role: '可操控主力 MS · 頭頂高 17.5m', portrait: 'zaku',
    desc: '吉翁陸戰主力機。配置雙手 120mm 圓盤彈鼓機槍、電熱斧、雙腳踝 3 聯裝飛彈艙，空投可替換 280mm 薩克巴祖卡與 ASR-78 對艦步槍。',
    hasPoses: true,
  },
  {
    id: 'char', faction: 'PRINCIPALITY OF ZEON · 赤色彗星', color: '#ff8579',
    name: 'MS-06R 夏亞專用高機動薩克 II', role: '可操控 · 高機動試作機', portrait: 'char',
    desc: '指揮官天線、大型雙噴嘴背包與小腿推進器。移速提升 45%，推進容量 165，衝刺冷卻縮短 35%。',
    hasPoses: true,
  },
  {
    id: 'gouf', faction: 'PRINCIPALITY OF ZEON · 吉翁王牌頭目', color: '#7cc0ff',
    name: 'MS-07B-3 古夫特裝型', role: '聯邦路線 BOSS · 頭頂高 18.2m', portrait: 'gouf',
    desc: '諾里斯・帕卡德座機。雙肩上揚彎角尖刺裝甲、左腕 6 管 75mm 格林機砲盾牌（含後置彈鼓與彈鏈）與右腕電熱軍刀，可切換警戒／掃射／斬擊姿態。',
    hasPoses: true,
  },
  {
    id: 'dom', faction: 'PRINCIPALITY OF ZEON · 重裝氣墊型', color: '#c4b5fd',
    name: 'MS-09 德姆', role: '可操控氣墊 MS · 頭頂高 18.6m', portrait: 'dom',
    desc: '耐久與速度均衡的氣墊重裝機，膝蓋微彎即可貼地滑行。搭載 360mm 巨人火箭筒、電熱軍刀與胸部 130° 擴散光束砲（致盲暈眩 2 秒）。',
    hasPoses: true,
  },
  {
    id: 'kampfer', faction: 'PRINCIPALITY OF ZEON · 強襲氣墊型', color: '#7dd3fc',
    name: 'MS-18E 肯普法', role: '可操控強襲 MS · 頭頂高 17.7m', portrait: 'kampfer',
    desc: '逼近赤色彗星等級的超高速紙裝甲強襲機。搭載高密度 10 彈片霰彈槍、光束軍刀、內建雙管火箭筒（2×3、8秒填充）與二連裝鐵拳榴彈砲。',
    hasPoses: true,
  },
  {
    id: 'magella', faction: 'PRINCIPALITY OF ZEON · 吉翁主力戰車', color: '#8cc984',
    name: 'HT-01B 馬傑拉戰車', role: '聯邦路線裝甲敵軍 · 全長 12.5m', portrait: 'magella',
    desc: '上下分離式設計：雙體履帶車身中央嵌有 3 連裝機關砲，上方為掠翼飛行砲臺搭載長管 175mm 無後座力砲。',
    hasPoses: false,
  },
  {
    id: 'gm', faction: 'EARTH FEDERATION · 地球聯邦軍', color: '#ffb678',
    name: 'RGM-79[G] 陸戰型吉姆', role: '可操控主力 MS · 全高 18.0m', portrait: 'gm',
    desc: '第 08MS 小隊主力陸戰機。沙黃裝甲配磚紅胸口與戰靴、內嵌青綠護目鏡、小腿雙光束軍刀匣，搭載 100mm 機槍＋陸戰短盾，空投可替換 180mm 加農砲與火箭發射器。',
    hasPoses: true,
  },
  {
    id: 'gundam', faction: 'EARTH FEDERATION · 聯邦王牌頭目', color: '#ffd56b',
    name: 'RX-79[G] 陸戰型鋼彈', role: '吉翁路線 BOSS · 全高 18.0m', portrait: 'gundam',
    desc: '利用剩餘鋼彈零件打造的陸戰精銳。深藍紅黃胸甲配胸部火神砲與多管發射器、背後武器貨櫃、180mm 長管加農砲與 08 號陸戰短盾。',
    hasPoses: true,
  },
  {
    id: 'type61', faction: 'EARTH FEDERATION · 聯邦主力戰車', color: '#c4be9b',
    name: 'M61A5 61式戰車 (5+)', role: '吉翁路線裝甲敵軍 · 雙聯裝155mm', portrait: 'type61',
    desc: '聯邦軍主力重戰車（含標準 7 輪版與裝備側裙版）。低矮寬闊車體搭配雙聯裝 155mm 滑膛砲、車頂機槍與雙天線。',
    hasPoses: false,
  },
  {
    id: 'ref_gm79', faction: 'EARTH FEDERATION · 地球聯邦軍', color: '#8cddd1',
    name: 'RGM-79 吉姆', role: '可操控 · 量產型 MS', portrait: 'gm79',
    desc: '頭部搭載無限彈藥的 60mm 火神炮。光束噴槍與步槍共用 00、02 射姿。01 持槍警戒可配合步行，光束劍可切換 03 左手拔刀或右手三連斬。',
    hasPoses: true,
  },
  {
    id: 'ref_rx78', faction: 'EARTH FEDERATION · 地球聯邦軍', color: '#ffe082',
    name: 'RX-78-2 鋼彈', role: '可操控 · 試作型 MS', portrait: 'rx78',
    desc: '光束步槍單發射出長條粒子光束，另配 60mm 火神炮、吉姆盾牌與雙光束劍。可切換吉姆的兩種射擊姿勢，或以光束劍演示三連斬。',
    hasPoses: true,
  },
  {
    id: 'guncannon', faction: 'EARTH FEDERATION · 中距離砲擊型', color: '#f87171',
    name: 'RX-77-2 鋼加農', role: '可操控重裝砲擊 MS · 頭頂高 17.5m', portrait: 'guncannon',
    desc: '厚重月神鈦裝甲的高耐久火力支援機。搭載同 RX-78-2 規格光束步槍、赤手重拳格鬥、雙肩 240mm 低後座力加農砲（2×3、8秒填充）與 60mm 頭部火神炮。',
    hasPoses: true,
  },
  {
    id: 'ball', faction: 'EARTH FEDERATION · 宇宙機動艙', color: '#90c8f8',
    name: 'RB-79 鋼球', role: '宇宙機動艙 · 12.8m', portrait: 'ball',
    desc: '聯邦宇宙量產支援艙，頂置 180mm 低後座力砲。',
    hasPoses: true, isSpaceUnit: true, hideBasicPoses: true, hangarScale: 1.05, hangarZoom: 2.35,
  },
  {
    id: 'oggo', faction: 'PRINCIPALITY OF ZEON · 宇宙機動艙', color: '#e0bc5c',
    name: 'MP-02A 食人魔', role: '宇宙機動艙 · 13.0m', portrait: 'oggo',
    desc: '吉翁末期宇宙決戰機，搭載薩克機槍與 6 連火箭莢艙。',
    hasPoses: true, isSpaceUnit: true, hideBasicPoses: true, hangarScale: 0.95, hangarZoom: 2.35,
  },
  {
    id: 'ship_whitebase', faction: 'EARTH FEDERATION · 強襲揚陸艦', color: '#ffd56b',
    name: 'SCV-70 白色基地', role: '強襲揚陸艦 · 262m', portrait: 'whitebase',
    desc: '聯邦飛馬級二號艦。隱藏式 880mm 主砲與雙側 MEGA 粒子砲。',
    hasPoses: true, isSpaceUnit: true, isShip: true, hideBasicPoses: true, hangarScale: 0.62, hangarZoom: 1.55,
  },
  {
    id: 'ship_salamis', faction: 'EARTH FEDERATION · 宇宙巡洋艦', color: '#8fa4e8',
    name: '薩拉米斯級巡洋艦', role: '宇宙巡洋艦 · 228m', portrait: 'salamis',
    desc: '聯邦宇宙艦隊中堅巡洋艦，配備單管主砲與艦首發射槽。',
    hasPoses: true, isSpaceUnit: true, isShip: true, hideBasicPoses: true, hangarScale: 0.68, hangarZoom: 1.65,
  },
  {
    id: 'ship_magellan', faction: 'EARTH FEDERATION · 主力戰艦', color: '#7c9ce0',
    name: '麥哲倫級戰艦', role: '主力戰艦 · 327m', portrait: 'magellan',
    desc: '聯邦艦隊旗艦級重戰艦，多座雙連裝主砲與四聯推進器。',
    hasPoses: true, isSpaceUnit: true, isShip: true, hideBasicPoses: true, hangarScale: 0.62, hangarZoom: 1.55,
  },
  {
    id: 'ship_musai', faction: 'PRINCIPALITY OF ZEON · 宇宙輕巡洋艦', color: '#7cd878',
    name: '姆賽級輕巡洋艦', role: '宇宙輕巡洋艦 · 234m', portrait: 'musai',
    desc: '吉翁主力艦，附艦首姆賽艇與三座階梯式雙連裝 MEGA 砲。',
    hasPoses: true, isSpaceUnit: true, isShip: true, hideBasicPoses: true, hangarScale: 0.62, hangarZoom: 1.55,
  },
  {
    id: 'ship_chibe', faction: 'PRINCIPALITY OF ZEON · 宇宙重巡洋艦', color: '#f06464',
    name: '契貝級重巡洋艦', role: '宇宙重巡洋艦 · 235m', portrait: 'chibe',
    desc: '吉翁深紅重巡洋艦，雙層艦首機庫與前後三連裝主砲。',
    hasPoses: true, isSpaceUnit: true, isShip: true, hideBasicPoses: true, hangarScale: 0.62, hangarZoom: 1.55,
  },
];

export const HANGAR_WEAPONS = {
  ref_gm79: [{ key: 'spray', labelKey: 'hw.spray' }, { key: 'melee', labelKey: 'hw.saber' }, { key: 'bazooka', labelKey: 'hw.efsf_bazooka' }],
  ref_rx78: [{ key: 'rifle', labelKey: 'hw.rifle_shield' }, { key: 'melee', labelKey: 'hw.saber_shield' }, { key: 'bazooka', labelKey: 'hw.efsf_bazooka' }],
  guncannon: [{ key: 'rifle', labelKey: 'hw.beam_rifle' }, { key: 'melee', labelKey: 'hw.fist' }, { key: 'bazooka', labelKey: 'hw.guncannon_240' }],
  zaku: [
    { key: 'rifle',   labelKey: 'hw.zaku_mg' },
    { key: 'melee',   labelKey: 'hw.heat_hawk' },
    { key: 'bazooka', labelKey: 'hw.zaku_bazooka' },
    { key: 'asr',     labelKey: 'hw.asr' },
  ],
  gouf: [
    { key: 'gatling', labelKey: 'hw.gatling' },
    { key: 'melee',   labelKey: 'hw.heat_sword' },
    { key: 'whip',    labelKey: 'hw.whip' },
  ],
  dom: [
    { key: 'rifle',   labelKey: 'hw.giant_bazooka' },
    { key: 'melee',   labelKey: 'hw.heat_sword' },
    { key: 'scatter', labelKey: 'hw.scatter_beam' },
  ],
  kampfer: [
    { key: 'rifle',   labelKey: 'hw.shotgun' },
    { key: 'melee',   labelKey: 'hw.saber' },
    { key: 'bazooka', labelKey: 'hw.twin_bazooka' },
    { key: 'asr',     labelKey: 'hw.sturm_faust' },
  ],
  gm: [
    { key: 'rifle',    labelKey: 'hw.gm_mg' },
    { key: 'melee',    labelKey: 'hw.saber' },
    { key: 'bazooka',  labelKey: 'hw.efsf_bazooka' },
    { key: 'asr',      labelKey: 'hw.cannon_180' },
    { key: 'launcher', labelKey: 'hw.launcher_6' },
  ],
  gundam: [
    { key: 'rifle',    labelKey: 'hw.gm_mg' },
    { key: 'melee',    labelKey: 'hw.saber' },
    { key: 'bazooka',  labelKey: 'hw.efsf_bazooka' },
    { key: 'asr',      labelKey: 'hw.cannon_180' },
    { key: 'launcher', labelKey: 'hw.launcher_6' },
  ],
  ball: [
    { key: 'cannon', labelKey: 'hw.ball_180' },
  ],
  oggo: [
    { key: 'rocket', labelKey: 'hw.oggo_rocket' },
  ],
  ship_whitebase: [
    { key: 'wb_880',  labelKey: 'hw.wb_880' },
    { key: 'wb_mega', labelKey: 'hw.wb_mega' },
    { key: 'wb_all',  labelKey: 'hw.wb_all' },
  ],
  ship_salamis:  [{ key: 'ship_mega', labelKey: 'hw.ship_mega' }],
  ship_magellan: [{ key: 'ship_mega', labelKey: 'hw.ship_mega' }],
  ship_musai:    [{ key: 'ship_mega', labelKey: 'hw.ship_mega' }],
  ship_chibe:    [{ key: 'ship_mega', labelKey: 'hw.ship_mega' }],
};
HANGAR_WEAPONS.char = HANGAR_WEAPONS.zaku;

export const UPGRADE_POOL = [
  {
    id: 'mg_power',
    name: '主武裝強化',
    desc: '主武裝傷害 +16%、射速 +8%（上限 +60%），換彈加速 10%。',
    apply: (m) => {
      m.mgDmgMult += 0.16;
      m.mgRateMult = Math.min(1.60, m.mgRateMult + 0.08);
      m.reloadMult = Math.max(0.45, m.reloadMult * 0.90);
    },
  },
  {
    id: 'axe_power',
    name: '近戰武裝出力過載',
    desc: '近戰連斬傷害 +35%、斬擊範圍 +14%、揮刀速度 +10%，強化破防連段。',
    apply: (m) => {
      m.axeDmgMult += 0.35;
      m.axeRangeMult = Math.min(1.85, m.axeRangeMult + 0.14);
      m.axeSpeedMult = Math.min(1.55, m.axeSpeedMult + 0.10);
    },
  },
  {
    id: 'missile_salvo',
    name: '副武／重裝出力過載',
    desc: '副武裝與 3 號重武裝傷害 +25%、冷卻縮短 15%（飛彈額外 +2 枚）。',
    apply: (m) => {
      m.specialDmgMult += 0.25;
      m.missileCount = Math.min(12, m.missileCount + 2);
      m.missileCdMult = Math.max(0.42, m.missileCdMult * 0.85);
    },
  },
  {
    id: 'thruster_boost',
    name: '高出力陸戰推進器',
    desc: '推進條上限 +22%、回復速度 +25%，制空與閃避更持久。',
    apply: (m) => { m.maxBoost = Math.round(m.maxBoost * 1.22); m.boost = m.maxBoost; m.boostRegenMult += 0.25; },
  },
  {
    id: 'armor_repair',
    name: '超硬鋼裝甲補強',
    desc: '最大 AP +18%，並立即緊急修復 35% 最大 AP。',
    apply: (m) => {
      const addAp = Math.round(m.maxAp * 0.18);
      m.maxAp += addAp;
      m.ap = Math.min(m.maxAp, m.ap + Math.round(m.maxAp * 0.35));
    },
  },
  {
    id: 'mobility_tune',
    name: '關節驅動液壓強化',
    desc: '移動與空中橫移速度 +12%，噴射閃避冷卻縮短 18%。',
    apply: (m) => { m.speedMult = Math.min(2.15, m.speedMult + 0.12); m.qbCdMult = Math.max(0.42, m.qbCdMult * 0.82); },
  },
  // Build-Defining Synergy Upgrades
  {
    id: 'qb_overdrive',
    synergy: true,
    name: '推進超頻連擊',
    desc: '推進閃避後獲得 2.2 秒超頻：主武裝不耗彈且傷害 +45% 暴擊（疊加 +20%）。',
    apply: (m) => { m.synQbOverdrive = (m.synQbOverdrive || 0) + 1; },
  },
  {
    id: 'melee_siphon',
    synergy: true,
    name: '斬擊動能回收',
    desc: '近戰擊破回復 45% 推進、重置閃避冷卻、返還 40% 副武裝冷卻並修復 35 AP（疊加增強）。',
    apply: (m) => { m.synMeleeSiphon = (m.synMeleeSiphon || 0) + 1; },
  },
  {
    id: 'chain_detonate',
    synergy: true,
    name: '反應堆連鎖爆轟',
    desc: '擊破敵機時引發電漿連鎖爆炸（傷害隨疊加與副重武裝強化提升），炸飛周遭敵軍。',
    apply: (m) => { m.synChainDetonate = (m.synChainDetonate || 0) + 1; },
  },
  {
    id: 'evade_salvo',
    synergy: true,
    name: '迴避反擊齊射',
    desc: '推進閃避時自動朝最近敵軍發射 2 枚追蹤飛彈（每層 +1 枚，冷卻 2.0s）。',
    apply: (m) => { m.synEvadeSalvo = (m.synEvadeSalvo || 0) + 1; },
  },
];

export const UPGRADE_VISUALS = {
  drop_a:         { icon: 'assets/ui/icon_bazooka.webp',  accent: '#ff7644', serial: 'DROP-03' },
  drop_b:         { icon: 'assets/ui/icon_bazooka.webp',  accent: '#ff7644', serial: 'DROP-04' },
  mg_power:       { icon: 'assets/ui/icon_rifle.webp',    accent: '#5cd6ff', serial: 'MOD-01' },
  axe_power:      { icon: 'assets/ui/icon_saber.webp',    accent: '#ff72b2', serial: 'MOD-02' },
  missile_salvo:  { icon: 'assets/ui/icon_missile.webp',  accent: '#ffba42', serial: 'MOD-03' },
  thruster_boost: { icon: 'assets/ui/icon_thruster.webp', accent: '#68e0ff', serial: 'MOD-04' },
  armor_repair:   { icon: 'assets/ui/icon_shield.webp',   accent: '#52e8a8', serial: 'MOD-05' },
  mobility_tune:  { icon: 'assets/ui/icon_legs.webp',     accent: '#ffce4e', serial: 'MOD-06' },
  qb_overdrive:   { icon: 'assets/ui/icon_rifle.webp',    accent: '#ffd452', serial: 'SYN-01' },
  melee_siphon:   { icon: 'assets/ui/icon_saber.webp',    accent: '#52f5c0', serial: 'SYN-02' },
  chain_detonate: { icon: 'assets/ui/icon_bazooka.webp',  accent: '#ff7048', serial: 'SYN-03' },
  evade_salvo:    { icon: 'assets/ui/icon_missile.webp',  accent: '#6ce2ff', serial: 'SYN-04' },
};

export const BOSS_META = {
  boss_gundam:    { labelKey: 'unit.gundam.name',    portraitKey: 'gundam',    hpMult: 1.00, spd: 86 },
  boss_guncannon: { labelKey: 'unit.guncannon.name', portraitKey: 'guncannon', hpMult: 1.12, spd: 72 },
  boss_gouf:      { labelKey: 'unit.gouf.name',      portraitKey: 'gouf',      hpMult: 1.00, spd: 90 },
  boss_dom:       { labelKey: 'unit.dom.name',       portraitKey: 'dom',       hpMult: 1.05, spd: 102, hoverGlide: true },
  boss_kampfer:   { labelKey: 'unit.kampfer.name',   portraitKey: 'kampfer',   hpMult: 0.78, spd: 116, hoverGlide: true },
  boss_ref_rx78:  { labelKey: 'unit.rx78.name',      portraitKey: 'rx78',      hpMult: 1.00, spd: 106, isMegaBoss: true },
  boss_char:      { labelKey: 'unit.char.name',      portraitKey: 'char',      hpMult: 1.00, spd: 120, isMegaBoss: true },
};

export const RIG_TINTS = {
  head:      [1.00, 0.82, 0.40, 0.72],
  torso:     [0.30, 0.66, 0.87, 0.72],
  backpack:  [0.65, 0.55, 0.98, 0.78],
  pelvis:    [0.96, 0.64, 0.38, 0.72],
  upperArmR: [0.98, 0.44, 0.52, 0.74],
  forearmR:  [0.95, 0.25, 0.38, 0.74],
  upperArmL: [0.22, 0.74, 0.97, 0.74],
  forearmL:  [0.06, 0.56, 0.85, 0.74],
  thighR:    [0.29, 0.87, 0.50, 0.72],
  shinR:     [0.98, 0.80, 0.08, 0.72],
  thighL:    [0.18, 0.78, 0.42, 0.72],
  shinL:     [0.92, 0.72, 0.05, 0.72],
  weapon:    [0.96, 0.45, 0.71, 0.80],
};

export const PILOT_COMMS_URLS = {
  char_intro: './assets/portraits/pilot_char_intro.webp',
  char_damaged: './assets/portraits/pilot_char_damaged.webp',
  char_retreat: './assets/portraits/pilot_char_retreat.webp',
  amuro_intro: './assets/portraits/pilot_amuro_intro.webp',
  amuro_damaged: './assets/portraits/pilot_amuro_damaged.webp',
  amuro_retreat: './assets/portraits/pilot_amuro_retreat.webp',
};

// High-detail transparent titanium-silver weapon blueprint icons for V5 Cockpit HUD
export const HUD_WEAPON_KEYS = [
  'beam_rifle', 'beam_saber', 'bazooka', 'vulcan',
  'zaku_mg', 'heat_hawk', 'missile_pod', 'shotgun',
  'efsf_mg', 'beam_spray', 'asr', 'heat_saber',
  'whip', 'sturm_faust', 'scatter_beam', 'fist',
];

export function getWeaponArtKey(unit, slotIdx, specialWeapon = null) {
  const uid = unit.id;
  if (slotIdx === 1) {
    if (uid === 'zaku' || uid === 'char') return 'zaku_mg';
    if (uid === 'gouf') return 'vulcan';
    if (uid === 'dom') return 'bazooka';
    if (uid === 'kampfer') return 'shotgun';
    if (uid === 'gm' || uid === 'gundam') return 'efsf_mg';
    if (uid === 'ref_gm79') return 'beam_spray';
    return 'beam_rifle';
  }
  if (slotIdx === 2) {
    if (uid === 'zaku' || uid === 'char') return 'heat_hawk';
    if (uid === 'gouf' || uid === 'dom') return 'heat_saber';
    if (uid === 'guncannon') return 'fist';
    return 'beam_saber';
  }
  if (slotIdx === 3) {
    if (uid === 'gouf') return 'whip';
    if (uid === 'guncannon' || uid === 'gundam') return 'asr';
    if (unit.builtin3) return unit.builtin3.weapon === 'asr' ? 'asr' : 'bazooka';
    if (specialWeapon === 'asr') return 'asr';
    if (specialWeapon === 'bazooka') return 'bazooka';
    return unit.hasSpecialWeapons ? 'bazooka' : 'asr';
  }
  // Slot 4 (Sub-weapon)
  if (unit.vulcan || unit.tripleGunSub) return 'vulcan';
  if (unit.scatterBeamSub) return 'scatter_beam';
  if (unit.sturmFaustSub) return 'sturm_faust';
  return 'missile_pod';
}
