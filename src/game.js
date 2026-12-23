import { drawPixelHud, loadPixelHud } from './pixel-hud.js';
import { drawMotion, pose, combatPose, strikes } from './motion.js?v=1.5.6';
// UC 0079 // 廢墟都市戰線 — Dual-Faction FHD 1920x1080 2D Pixel Action Roguelite
// - Title Menu -> [Play: ZEON MS-06J Zaku II vs EFSF RGM-79[G] Ground GM] & [Live 3D Pixel Mecha Hangar]
// - Official Artwork Pixel-Filtered Portraits (Bayer dithered + quantized military palette)
// - Faction Bosses: Wave 2+ spawns RX-79[G] Ground Gundam (for ZEON) or MS-07B-3 Gouf Custom (for EFSF)!
// - Armored Vehicles: M61A5 Type-61 5+ (EFSF) & HT-01B Magella Attack (ZEON)!

import {
  LOGICAL_W, LOGICAL_H, FBO_W, FBO_H, WORLD_W, WORLD_H, setViewportAspect,
  clamp, lerp, wrapAngle, lerpAngle, buildRot3, transformVec3,
  screenToWorld, worldToScreen,
} from './math.js';
import { PixelRenderer, MAX_PARTICLES } from './renderer.js?v=1.8.8';
import { buildHeavyGear, buildZakuParts, buildGmGroundParts } from './assets_mech.js';
import {
  buildGoufCustomParts, buildGroundGundamParts,
  buildMagellaAttackParts, buildType61TankParts,
  buildSupplyCrateMesh, buildWreckedCarMesh, buildMilitaryTruckMesh,
  buildFuelClusterMesh, buildBarrierMesh, buildSandbagBunkerMesh,
  buildRuinedBusMesh, buildHedgehogMesh, buildAmmoPalletMesh,
  buildGeneratorMesh, buildWreckedApcMesh,
  buildSpaceAsteroidMesh, buildSpaceDebrisMesh,
} from './assets_units.js?v=1.8';
import {
  generateRuinedCityMap, buildGrassFieldData, buildRuinedStructures,
} from './assets_city.js';
import { loadPixelPortraits, getPixelPortrait, getPortraitDataUrl } from './portraits.js?v=1.8';
import { loadScultaGlb } from './glb_loader.js';
import { loadSkinnedGlb, loadCombatRig } from './rigged_glb.js?v=1.5.2';
import { SoundEngine } from './audio.js?v=1.6';
import { t, getLang, setLang } from './i18n.js?v=1.8.4';

window.__bootAlive = true;
(function () {
  const f = document.getElementById('boot-bar-fill');
  const p = document.getElementById('boot-pct');
  const s = document.getElementById('boot-status');
  if (f) f.style.width = '12%';
  if (p) p.textContent = '12%';
  if (s) s.textContent = 'BUILDING PIXEL RENDERER...';
})();

const MAX_HOVER_ALTITUDE = 42;
const MAX_WAIST_TWIST = (70 * Math.PI) / 180; // ±70° (140° total waist twist!)
const BASE_MISSILE_CD = 5.0;
const BASE_WHIP_CD = 5.0;
const BASE_RELOAD_DUR = 1.85;
const MELEE_DASH_MAX_DIST = 68; // Matches Quick Boost distance (~68 world units)
const MELEE_HITSTUN_DUR = 0.5;   // 0.5s stagger on every melee hit (global player + enemies)
const MELEE_PROTECT_HITS = 6;    // 2 full 3-hit combos (6 hits) triggers stagger protection!
const MELEE_PROTECT_DUR = 1.5;   // 1.5s white Super-Armor protection immunity!
const MELEE_CHAIN_WINDOW = 2.4;  // Chain counter resets if unhit for 2.4s
const WHIP_PARALYSIS_DUR = 2.0;  // 2.0s electric paralysis after Heat Rod pull!

const LIGHTING_PRESETS = [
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
const SPACE_LIGHTING = {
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
const MAP_CONFIGS = {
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

function getActiveMap() {
  return MAP_CONFIGS[state.mapId] || MAP_CONFIGS.ruins;
}
function isSpaceMap() {
  return !!getActiveMap().spaceMode;
}

// Faction Metadata & Loadout Tables
const FACTIONS = {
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
const BASE_DASH_CD = .44;
const standardChassis = {tier:'C',baseAp:900,speed:1,boost:100,regen:1,dashCd:1,armorPct:0,meleeMult:1.0};
const PLAYABLE_UNITS = {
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
    id:'char',faction:'zeon',unitName:'MS-06R // 夏亞專用高機動薩克 II',
    titleColor:'#ffada4',accent:'#ee554d',portraitKey:'char',
    rifleLabel:'120mm MG',meleeLabel:'電熱斧三連斬',meleeColor:[.24,1,.42],
    hasSpecialWeapons:false,
    builtin3:{weapon:'bazooka',ammo:4,twin:false,dmg:400,cd:7.0,labelKey:'wpn.zaku_bazooka_short'},
    baseAmmo:120,baseDmg:34,baseFireCd:.076,
    tier:'A',baseAp:1460,speed:1.50,boost:172,regen:1.55,dashCd:.60,armorPct:12,meleeMult:1.45
  },
  gouf: {
    id: 'gouf', faction: 'zeon',
    unitName: 'MS-07B-3 // 古夫特裝型',
    titleColor: '#8cc8ff', accent: '#66b8ff', portraitKey: 'gouf',
    rifleLabel: '75mm 格林機砲', meleeLabel: '電熱軍刀三連斬',
    meleeColor: [1.0, 0.56, 0.18],
    hasSpecialWeapons: false, tripleGunSub: true,
    tier:'B',baseAp:1080,speed:1.26,boost:134,regen:1.28,dashCd:.78,armorPct:4,meleeMult:1.45,
    baseAmmo: 140, baseDmg: 23, baseFireCd: 0.064,
  },
  dom: {
    id: 'dom', faction: 'zeon',
    unitName: 'MS-09 // 德姆',
    titleColor: '#d4bfff', accent: '#a78bfa', portraitKey: 'dom',
    rifleLabel: '巨人火箭筒', meleeLabel: '電熱軍刀三連斬',
    meleeColor: [1.0, 0.88, 0.24],
    hasSpecialWeapons: false, hoverGlide: true, explosivePrimary: true, scatterBeamSub: true,
    tier:'B', baseAp: 1220, speed: 1.18, boost: 122, regen: 1.18, dashCd: 0.88, armorPct: 6, meleeMult: 1.20,
    baseAmmo: 12, baseDmg: 245, baseFireCd: 0.78,
  },
  kampfer: {
    id: 'kampfer', faction: 'zeon',
    unitName: 'MS-18E // 肯普法',
    titleColor: '#9ce0ff', accent: '#38bdf8', portraitKey: 'kampfer',
    rifleLabel: '霰彈槍', meleeLabel: '光束劍三連斬',
    meleeColor: [1.0, 0.38, 0.65],
    hasSpecialWeapons: false, hoverGlide: true, shotgunPellets: 10, shotgunShortRange: true,
    builtin3:{weapon:'bazooka',ammo:3,twin:true,dmg:195,cd:8.0,speed:470,lat:10.2,zOff:0,labelKey:'wpn.twin_bazooka'},
    sturmFaustSub: true,
    tier:'B', baseAp: 820, speed: 1.42, boost: 156, regen: 1.46, dashCd: 0.66, armorPct: 0, meleeMult: 1.20,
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
    builtin3:{weapon:'asr',ammo:3,twin:false,dmg:360,cd:7.5,labelKey:'wpn.efsf_cannon_short'},
    tier:'B',baseAp:1340,speed:0.98,boost:102,regen:1.02,dashCd:1.04,armorPct:12,meleeMult:1.20,
    baseAmmo: 100, baseDmg: 28, baseFireCd: 0.084,
  },
  ref_gm79: {
    id:'ref_gm79', faction:'efsf', unitName:'RGM-79 // 吉姆', portraitKey:'gm79',
    accent:'#7cdace',titleColor:'#a0ede0',rifleLabel:'光束噴槍',meleeLabel:'光束劍三連斬',
    meleeColor:[1,.38,.65],hasSpecialWeapons:true,...standardChassis,baseAp:880,speed:1.04,boost:104,baseAmmo:24,
    baseDmg:100,baseFireCd:.44,vulcan:true,bazookaOnly:true,beam:{length:19,speed:640,width:2.1}
  },
  ref_rx78: {
    id:'ref_rx78', faction:'efsf', unitName:'RX-78-2 // 鋼彈', portraitKey:'rx78',
    accent:'#ffd56b',titleColor:'#ffe082',rifleLabel:'光束步槍',meleeLabel:'光束劍三連斬',
    meleeColor:[1,.38,.65],hasSpecialWeapons:false,
    builtin3:{weapon:'bazooka',ammo:4,twin:false,dmg:400,cd:7.0,labelKey:'wpn.efsf_bazooka_short'},
    baseAmmo:14,
    tier:'A',baseAp:1600,speed:1.38,boost:158,regen:1.42,dashCd:.66,armorPct:16,meleeMult:1.45,
    baseDmg:305,baseFireCd:.76,vulcan:true,beam:{length:135,range:760,speed:1350,width:2.1}
  },
  guncannon: {
    id:'guncannon', faction:'efsf', unitName:'RX-77-2 // 鋼加農', portraitKey:'guncannon',
    accent:'#f87171', titleColor:'#fca5a5', rifleLabel:'光束步槍', meleeLabel:'重拳三連擊',
    meleeColor:[1.0, 0.72, 0.28], hasSpecialWeapons:false,
    builtin3:{weapon:'bazooka',ammo:3,twin:true,dmg:215,cd:7.5,speed:580,lat:5.0,zOff:3,labelKey:'wpn.shoulder_cannon'},
    vulcan:true, baseAmmo:12,
    tier:'B', baseAp:1500, speed:0.90, boost:92, regen:0.94, dashCd:1.14, armorPct:16, meleeMult:1.0,
    baseDmg:248, baseFireCd:.90, beam:{length:135,range:760,speed:1350,width:2.1}
  },
};

function getActiveUnit() {
  return PLAYABLE_UNITS[state.unitId] || PLAYABLE_UNITS.zaku;
}

function getTierDiffRate(unit = getActiveUnit()) {
  if (unit.tier === 'A') return 1.75;
  if (unit.tier === 'B') return 1.35;
  return 1.0;
}

function getDifficultyMult(wave = state.wave) {
  const rate = getTierDiffRate();
  return 1.0 + Math.max(0, wave - 1) * 0.16 * rate;
}

// 6-Unit Showcase Hangar Catalog
const HANGAR_CATALOG = [
  {
    id: 'zaku', faction: 'PRINCIPALITY OF ZEON · 吉翁公國軍', color: '#8ce8a6',
    name: 'MS-06J 陸戰型薩克 II', role: '可操控主力 MS · 頭頂高 17.5m', portrait: 'zaku',
    desc: '吉翁陸戰主力機。配置雙手 120mm 圓盤彈鼓機槍、電熱斧、雙腳踝 3 聯裝飛彈艙，空投可替換 280mm 薩克巴祖卡與 ASR-78 對艦步槍。',
    hasPoses: true,
  },
  {
    id:'char',faction:'PRINCIPALITY OF ZEON · 赤色彗星',color:'#ff8579',
    name:'MS-06R 夏亞專用高機動薩克 II',role:'可操控 · 高機動試作機',portrait:'char',
    desc:'指揮官天線、大型雙噴嘴背包與小腿推進器。移速提升 45%，推進容量 165，衝刺冷卻縮短 35%。',
    hasPoses:true,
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

const UPGRADE_POOL = [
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
];

function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// ======================== DOM ELEMENTS & VIEWPORT ========================
const stageEl = document.getElementById('stage');
const glCanvas = document.getElementById('gl-canvas');
const hudCanvas = document.getElementById('hud-canvas');
const cockpitCanvas = document.getElementById('cockpit-canvas');
const cockpitCtx = cockpitCanvas.getContext('2d');
const hudCtx = hudCanvas.getContext('2d');
const perfEl = document.getElementById('perf');

const topLeftEl = document.getElementById('top-left');
const topRightEl = document.getElementById('top-right');
const bottomRightEl = document.getElementById('bottom-right');
const hudPortraitImg = document.getElementById('hud-portrait');
const hudUnitTitle = document.getElementById('hud-unit-title');
const hudUnitSub = document.getElementById('hud-unit-sub');
const hudKeys1 = document.getElementById('hud-keys-1');

const btnZoom = document.getElementById('btn-zoom');
const btnLight = document.getElementById('btn-light');
const btnMenu = document.getElementById('btn-menu');
const btnMute = document.getElementById('btn-mute');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnTouchMode = document.getElementById('btn-touch-mode');
const btnAimMode = document.getElementById('btn-aim-mode');
const btnBindTabKm = document.getElementById('btn-bind-tab-km');
const btnBindTabKb = document.getElementById('btn-bind-tab-kb');
const btnBindTabPad = document.getElementById('btn-bind-tab-pad');

const touchControlsEl = document.getElementById('touch-controls');
const touchJoyZone = document.getElementById('touch-joy-zone');
const touchJoyBase = document.getElementById('touch-joy-base');
const touchJoyKnob = document.getElementById('touch-joy-knob');
const touchBtnPause = document.getElementById('touch-btn-pause');
const tbtnW1 = document.getElementById('tbtn-w1');
const tbtnW2 = document.getElementById('tbtn-w2');
const tbtnW3 = document.getElementById('tbtn-w3');
const tbtnSub = document.getElementById('tbtn-sub');
const tbtnJump = document.getElementById('tbtn-jump');
const tbtnDash = document.getElementById('tbtn-dash');
const tbtnW1Sub = document.getElementById('tbtn-w1-sub');
const tbtnW2Sub = document.getElementById('tbtn-w2-sub');
const tbtnW3Sub = document.getElementById('tbtn-w3-sub');
const tbtnW3IconHeavy = document.getElementById('tbtn-w3-icon-heavy');
const tbtnW3IconWhip = document.getElementById('tbtn-w3-icon-whip');
const tbtnSubSub = document.getElementById('tbtn-sub-sub');
const tbtnJumpSub = document.getElementById('tbtn-jump-sub');
const tbtnDashSub = document.getElementById('tbtn-dash-sub');

const titleOverlay = document.getElementById('title-overlay');
const mapOverlay = document.getElementById('map-overlay');
const factionOverlay = document.getElementById('faction-overlay');
const unitOverlay = document.getElementById('unit-overlay');
const unitSelectTitle = document.getElementById('unit-select-title');
const unitGroupZeon = document.getElementById('unit-group-zeon');
const unitGroupEfsf = document.getElementById('unit-group-efsf');
const pauseOverlay = document.getElementById('pause-overlay');
const pauseHeader = document.getElementById('pause-header');
const pauseMainList = document.getElementById('pause-main-list');
const pauseControlsPanel = document.getElementById('pause-controls-panel');
const pauseSettingsPanel = document.getElementById('pause-settings-panel');
const pauseGamepadPanel = document.getElementById('pause-gamepad-panel');
const gpBindGridEl = document.getElementById('gp-bind-grid');
const hangarUi = document.getElementById('hangar-ui');
const upgOverlay = document.getElementById('upgrade-overlay');
const upgTitle = document.getElementById('upg-title');
const upgCardsEl = document.getElementById('upg-cards');
const goOverlay = document.getElementById('gameover-overlay');
const goTitle = document.getElementById('go-title');
const goSub = document.getElementById('go-sub');
const goStats = document.getElementById('go-stats');
const goBest = document.getElementById('go-best');
const goActionsEl = document.getElementById('go-actions');
const titleBestEl = document.getElementById('title-best-record');
const webglLostOverlay = document.getElementById('webgl-lost-overlay');
const webglLostTitleEl = document.getElementById('webgl-lost-title');
const webglLostDescEl = document.getElementById('webgl-lost-desc');
const btnWebglReload = document.getElementById('btn-webgl-reload');
let _goUnlockTimer = null;

const hangarPortraitImg = document.getElementById('hangar-portrait');
const hangarFactionEl = document.getElementById('hangar-faction');
const hangarNameEl = document.getElementById('hangar-name');
const hangarRoleEl = document.getElementById('hangar-role');
const hangarDescEl = document.getElementById('hangar-desc');
const hangarTabsEl = document.getElementById('hangar-tabs');
const hangarWeaponRowEl = document.getElementById('hangar-weapon-row');
const hangarWeaponLabelEl = document.getElementById('hangar-weapon-label');
const hangarWeaponListEl = document.getElementById('hangar-weapon-list');
const hangarActionRowEl = document.getElementById('hangar-action-row');
const hangarActionListEl = document.getElementById('hangar-action-list');
const hangarVehicleNoteEl = document.getElementById('hangar-vehicle-note');
const btnHangarSpin = document.getElementById('btn-hangar-spin');
const btnHangarFront = document.getElementById('btn-hangar-front');
const btnHangarBackView = document.getElementById('btn-hangar-backview');
const hangarStatsEl = document.getElementById('hangar-stats');
const hangarDemoBadgeEl = document.getElementById('hangar-demo-badge');
const btnHangarRig = document.getElementById('btn-hangar-rig');
const hangarRigLegend = document.getElementById('hangar-rig-legend');

const bossCommsEl = document.getElementById('boss-comms');
const bossCommsPilotEl = document.getElementById('boss-comms-pilot');
const bossCommsTextEl = document.getElementById('boss-comms-text');
const bossCommsImgEl = document.getElementById('boss-comms-img');
const bossCommsSigEl = document.getElementById('boss-comms-sig');

// Preload all 6 Mega-Boss CRT pilot portraits so comms appear with zero pop-in
const PILOT_COMMS_URLS = {
  char_intro: './assets/portraits/pilot_char_intro.webp',
  char_damaged: './assets/portraits/pilot_char_damaged.webp',
  char_retreat: './assets/portraits/pilot_char_retreat.webp',
  amuro_intro: './assets/portraits/pilot_amuro_intro.webp',
  amuro_damaged: './assets/portraits/pilot_amuro_damaged.webp',
  amuro_retreat: './assets/portraits/pilot_amuro_retreat.webp',
};
for (const url of [
  ...Object.values(PILOT_COMMS_URLS),
  './assets/portraits/gameover_crack_pixel.webp?v=1.5',
  './assets/ui/card_back_efsf.webp',
  './assets/ui/card_back_zeon.webp',
  './assets/ui/icon_bazooka.webp',
  './assets/ui/icon_rifle.webp',
  './assets/ui/icon_saber.webp',
  './assets/ui/icon_missile.webp',
  './assets/ui/icon_legs.webp',
  './assets/ui/icon_thruster.webp',
  './assets/ui/icon_shield.webp',
]) {
  const pre = new Image();
  pre.src = url;
}

// High-detail transparent titanium-silver weapon blueprint icons for V5 Cockpit HUD
const HUD_WEAPON_KEYS = [
  'beam_rifle', 'beam_saber', 'bazooka', 'vulcan',
  'zaku_mg', 'heat_hawk', 'missile_pod', 'shotgun',
  'efsf_mg', 'beam_spray', 'asr', 'heat_saber',
  'whip', 'sturm_faust', 'scatter_beam', 'fist',
];
const HUD_WEAPON_IMGS = {};
for (const wk of HUD_WEAPON_KEYS) {
  const img = new Image();
  img.src = `./assets/ui/hud_weapons/${wk}.webp`;
  HUD_WEAPON_IMGS[wk] = img;
}
let pixelHud = null;
const pixelHudReady = loadPixelHud().then(kit => { pixelHud = kit; }).catch(error => {
  console.error('[Cockpit]', error);
});

const renderer = new PixelRenderer(glCanvas);
const sfx = new SoundEngine();

const SETTINGS_STORAGE_KEY = 'gundam_pixel_settings_v1';
const RECORDS_STORAGE_KEY = 'gundam_pixel_records_v1';

function savePersistedSettings() {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
      muted: !!sfx.muted,
      lightPresetIdx: state.lightPresetIdx,
      userZoomOverride: state.userZoomOverride,
    }));
  } catch {}
}

function loadPersistedSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.muted === 'boolean') {
      sfx.muted = saved.muted;
      if (sfx.bgmEl) sfx.bgmEl.muted = saved.muted;
    }
    if (Number.isInteger(saved.lightPresetIdx) && saved.lightPresetIdx >= 0 && saved.lightPresetIdx < LIGHTING_PRESETS.length) {
      state.lightPresetIdx = saved.lightPresetIdx;
      state.lightFrom = null;
      state.lightBlend = 1.0;
    }
    if (saved.userZoomOverride === null) {
      state.userZoomOverride = null;
    } else if (typeof saved.userZoomOverride === 'number' && saved.userZoomOverride >= 0.5 && saved.userZoomOverride <= 2.0) {
      state.userZoomOverride = saved.userZoomOverride;
      state.targetZoom = saved.userZoomOverride;
      state.zoom = saved.userZoomOverride;
    }
  } catch {}
}

function defaultRecords() {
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

function loadRecords() {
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

function saveRecords(rec) {
  try {
    window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(rec));
  } catch {}
}

function recordRunProgress(isFinal = false) {
  const rec = loadRecords();
  const wave = Math.max(1, Number(state.wave) || 1);
  const kills = Math.max(0, Number(state.totalKills) || 0);
  const isNewBestWave = wave > rec.bestWave;
  const isNewBestKills = kills > rec.bestKills;
  if (isNewBestWave) rec.bestWave = wave;
  if (isNewBestKills) rec.bestKills = kills;
  const mapKey = state.mapId === 'abaoaqu' ? 'abaoaqu' : 'ruins';
  if (!rec.bestByMap[mapKey]) rec.bestByMap[mapKey] = { wave: 0, kills: 0 };
  if (wave > rec.bestByMap[mapKey].wave) rec.bestByMap[mapKey].wave = wave;
  if (kills > rec.bestByMap[mapKey].kills) rec.bestByMap[mapKey].kills = kills;
  if (isFinal) {
    rec.runs += 1;
    rec.totalKills += kills;
  }
  saveRecords(rec);
  syncTitleBestRecordUi(rec);
  return { rec, isNewBestWave, isNewBestKills };
}

function syncTitleBestRecordUi(rec = loadRecords()) {
  if (!titleBestEl) return;
  if (rec.bestWave > 0) {
    titleBestEl.textContent = t('title.best', { wave: rec.bestWave, kills: rec.bestKills });
  } else {
    titleBestEl.textContent = '';
  }
}

if (btnWebglReload) {
  btnWebglReload.addEventListener('click', () => {
    window.location.reload();
  });
}

renderer.onContextLost = () => {
  if (state.mode === 'playing') {
    recordRunProgress(false);
    state.paused = true;
  }
  sfx.setBackgroundHidden(true);
  if (webglLostTitleEl) webglLostTitleEl.textContent = t('webgl.lost_title');
  if (webglLostDescEl) webglLostDescEl.textContent = t('webgl.lost_desc');
  if (btnWebglReload) btnWebglReload.textContent = t('webgl.reload');
  if (webglLostOverlay) webglLostOverlay.classList.add('open');
};

renderer.onContextRestored = () => {
  window.location.reload();
};

let viewCssW = 1280;
let viewCssH = 720;
let viewDpr = 1;
let uiScale = 0.65;
let rawViewScale = 1.0;
let cockpitWidth = 1280;
let cockpitHeight = 96;
let desktopCoreWidth = 672;
let touchCoreWidth = 460;
const COCKPIT_ASPECT = 304 / 2200;
// The horizontal rail at each screen edge occupies the bottom 80 art pixels.
const COCKPIT_RAIL_ASPECT = 80 / 2200;
let safeInsetLeft = 0;
let safeInsetRight = 0;
let _stateRef = null;

const IS_MOBILE_DEVICE = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || Boolean(window.matchMedia?.('(pointer: coarse)').matches) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
function isMobilePerfMode() {
  const minSide = Math.min(window.innerWidth || 1280, window.innerHeight || 720);
  const touchActive = !!(_stateRef && (_stateRef.touchMode === 'on' || (_stateRef.touchMode === 'auto' && _stateRef.isTouchDevice)));
  return IS_MOBILE_DEVICE || (touchActive && minSide <= 600);
}
function getActiveMaxParticles() {
  return isMobilePerfMode() ? 560 : Math.min(1400, MAX_PARTICLES);
}
function getActiveMaxLights() {
  return isMobilePerfMode() ? 10 : 16;
}
function getActiveGrassCount() {
  return isMobilePerfMode() ? 24000 : grassField.count;
}

function getZoomPresets() {
  return (isTouchUiEnabled() || isMobilePerfMode()) ? [0.8, 1.2, 1.5] : [0.8, 1.0, 1.2];
}

function getDefaultZoom() {
  return getZoomPresets()[1]; // Default stays unchanged: 1.0x on PC, 1.2x on Mobile/Touch (0.8x available via Settings)
}

function getPreferredBattleZoom() {
  return state.userZoomOverride !== null ? state.userZoomOverride : getDefaultZoom();
}

function resizeViewports() {
  const vw = window.visualViewport ? Math.round(window.visualViewport.width) : window.innerWidth;
  const vh = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
  const rawAspect = vw / Math.max(1, vh);
  const clampedAspect = clamp(rawAspect, 1.15, 2.5);
  const mobilePerf = isMobilePerfMode();
  setViewportAspect(clampedAspect, mobilePerf ? 360 : 450);

  if (rawAspect > 2.5) {
    viewCssH = vh;
    viewCssW = Math.floor(vh * 2.5);
  } else if (rawAspect < 1.15) {
    viewCssW = vw;
    viewCssH = Math.floor(vw / 1.15);
  } else {
    // 100% edge-to-edge full screen across all modern phones (19.5:9 / 20:9), tablets (4:3 / 16:10), and PCs (16:9 / 21:9)!
    viewCssW = vw;
    viewCssH = vh;
  }
  // Use native Retina 2x DPR on 2D HUD canvas even on mobile (3D FBO stays at 360p -> crisp HUD with zero 3D perf loss!)
  viewDpr = Math.min(2, window.devicePixelRatio || 1);
  // Prevent 8K 2D canvas allocations on ultra-high-res 4K@2x displays
  if (!mobilePerf && viewCssW * viewDpr > 3840) {
    viewDpr = Math.max(1, 3840 / Math.max(1, viewCssW));
  }

  // Unified resolution-independent UI scale:
  // - PC: 0.65x of 720p baseline (= ~1.0x native at 1920x1080 FHD, 1.30x at 2K, 1.95x at 4K -> crisp & compact!)
  // - Mobile/Touch: keeps full mobile-tuned ergonomic scaling untouched!
  rawViewScale = clamp(Math.min(viewCssW / 1280, viewCssH / 720), 0.42, 3.2);
  uiScale = mobilePerf ? rawViewScale : clamp(rawViewScale * 0.65, 0.52, 2.4);
  const pcModalScale = mobilePerf ? 1.0 : clamp(rawViewScale * 0.68, 0.72, 1.9);
  document.documentElement.style.setProperty('--ui-scale', uiScale.toFixed(4));
  document.documentElement.style.setProperty('--pc-scale', pcModalScale.toFixed(4));
  document.documentElement.style.setProperty('--view-scale', rawViewScale.toFixed(4));
  const rootCs = getComputedStyle(document.documentElement);
  safeInsetLeft = parseFloat(rootCs.getPropertyValue('--sai-left')) || 0;
  safeInsetRight = parseFloat(rootCs.getPropertyValue('--sai-right')) || 0;

  glCanvas.width = FBO_W;
  glCanvas.height = FBO_H;
  glCanvas.style.width = `${viewCssW}px`;
  glCanvas.style.height = `${viewCssH}px`;
  if (typeof renderer !== 'undefined' && renderer) renderer.resizeFbo();

  hudCanvas.width = Math.round(viewCssW * viewDpr);
  hudCanvas.height = Math.round(viewCssH * viewDpr);
  hudCanvas.style.width = `${viewCssW}px`;
  hudCanvas.style.height = `${viewCssH}px`;
  desktopCoreWidth = .70 * Math.min(viewCssW, 960 * rawViewScale, viewCssH * 1.4);
  touchCoreWidth = Math.min(vw * .60, vh * 1.25, 530);
  cockpitWidth = vw;
  cockpitHeight = Math.ceil(Math.max(desktopCoreWidth, touchCoreWidth) * COCKPIT_ASPECT);
  cockpitCanvas.width = Math.round(cockpitWidth * viewDpr);
  cockpitCanvas.height = Math.round(cockpitHeight * viewDpr);
  cockpitCanvas.style.width = `${cockpitWidth}px`;
  cockpitCanvas.style.height = `${cockpitHeight}px`;
  document.documentElement.style.setProperty('--touch-hud-height', `${Math.ceil(touchCoreWidth * COCKPIT_ASPECT)}px`);
  document.documentElement.style.setProperty('--touch-rail-height', `${Math.ceil(touchCoreWidth * COCKPIT_RAIL_ASPECT)}px`);
  scheduleFitOverlays();
}

// Universal Zero-Scroll Viewport Auto-Fit: Guarantees Hangar & ALL Modals scale cleanly to fit ANY resolution without vertical scrolling!
let _fitOverlayRaf = 0;
function fitAllOverlaysToViewport() {
  _fitOverlayRaf = 0;
  const vw = window.visualViewport ? Math.round(window.visualViewport.width) : window.innerWidth;
  const vh = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
  if (vw < 100 || vh < 100) return;

  // 1. Hangar Showcase (3-Column Split): dynamically fit Middle Dossier AND maximize Right Roster portrait tile size with ZERO scroll!
  const hUi = document.getElementById('hangar-ui');
  if (hUi && hUi.classList.contains('open')) {
    let hs = clamp(Math.min(vw / 1160, vh / 660), 0.36, 1.55);
    hUi.style.setProperty('--hs', hs.toFixed(4));
    const dos = document.getElementById('hangar-dossier');
    if (dos) {
      for (let iter = 0; iter < 3; iter++) {
        const ch = dos.clientHeight;
        const sh = dos.scrollHeight;
        if (ch > 0 && sh > ch + 1) {
          hs = Math.max(0.28, hs * (ch / sh) * 0.96);
          hUi.style.setProperty('--hs', hs.toFixed(4));
        } else {
          break;
        }
      }
    }
    // Auto-Maximize square headshot size in Right Roster across 3 categories (MS / Warships / MA)!
    const roster = document.getElementById('hangar-roster');
    if (roster) {
      const cs = getComputedStyle(roster);
      const padX = (parseFloat(cs.paddingLeft) || 8) + (parseFloat(cs.paddingRight) || 8);
      const padY = (parseFloat(cs.paddingTop) || 8) + (parseFloat(cs.paddingBottom) || 8);
      const rw = Math.max(40, roster.clientWidth - padX);
      const rh = Math.max(80, roster.clientHeight - padY);
      const gap = Math.max(3, 5 * hs);
      const catCounts = [10, 5, 4]; // MS (10), Warships (5), MA/Support (4)
      // Reserve exact vertical budget for 3 single-line category headers + section spacing
      const headersH = 3 * (16 * hs + 6 * hs) + 2 * (6 * hs);
      const availH = Math.max(60, rh - headersH);
      let bestCols = 3, bestTile = 24;
      for (const cols of [2, 3, 4, 5]) {
        const totalRows = catCounts.reduce((acc, n) => acc + Math.ceil(n / cols), 0);
        const vGaps = catCounts.reduce((acc, n) => acc + Math.max(0, Math.ceil(n / cols) - 1), 0) * gap;
        const byW = (rw - (cols - 1) * gap) / cols;
        const byH = (availH - vGaps) / totalRows;
        const tile = Math.floor(Math.min(byW, byH));
        if (tile > bestTile) { bestTile = tile; bestCols = cols; }
      }
      hUi.style.setProperty('--roster-cols', String(bestCols));
      hUi.style.setProperty('--roster-tile', `${Math.max(22, bestTile)}px`);
    }
  }

  // 2. All Modal Overlays (Title, Map, Faction, Unit, Settings, Controls, Pause, Supply Drop, Game Over):
  //    Scale down proportionally whenever natural content exceeds 94% viewport height/width (ZERO vertical scrolling!)
  const boxes = document.querySelectorAll(
    '.modal-backdrop.open > .modal-box, .modal-backdrop.open > .pause-box, #title-overlay.open > .title-clean-wrap, #gameover-overlay.open > .go-stage'
  );
  boxes.forEach((box) => {
    box.style.transform = 'none';
    box.style.transformOrigin = 'center center';
    const rect = box.getBoundingClientRect();
    const bw = Math.max(box.scrollWidth, rect.width);
    const bh = Math.max(box.scrollHeight, rect.height);
    if (bw > 0 && bh > 0) {
      const s = Math.min(1, (vw * 0.95) / bw, (vh * 0.94) / bh);
      if (s < 0.995) {
        box.style.transform = `scale(${s.toFixed(4)})`;
      }
    }
  });
}
function scheduleFitOverlays() {
  if (!_fitOverlayRaf) _fitOverlayRaf = requestAnimationFrame(fitAllOverlaysToViewport);
}
// Auto-fit immediately whenever any overlay opens/closes or updates its internal content!
if (typeof MutationObserver !== 'undefined') {
  const _ovObs = new MutationObserver(() => scheduleFitOverlays());
  document.querySelectorAll('.modal-backdrop, #hangar-ui, #title-overlay').forEach((el) => {
    _ovObs.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
  });
  ['hangar-dossier', 'hangar-roster', 'unit-overlay', 'settings-overlay', 'controls-overlay', 'upgrade-overlay'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) _ovObs.observe(el, { childList: true, subtree: true });
  });
}

window.addEventListener('resize', resizeViewports);
window.addEventListener('orientationchange', () => setTimeout(resizeViewports, 80));
if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeViewports);
resizeViewports();

// ======================== UPLOAD ALL 6 MASTER-GRADE VOXEL UNITS ========================
function uploadPlayableRig(baked) {
  return {
    scale: baked.scale,
    pelvis: renderer.uploadVoxelMesh(baked.pelvis),
    legR: renderer.uploadVoxelMesh(baked.legR),
    legL: renderer.uploadVoxelMesh(baked.legL),
    torso: renderer.uploadVoxelMesh(baked.torso),
    armR_rifle: renderer.uploadVoxelMesh(baked.armR_rifle),
    armL_rifle: renderer.uploadVoxelMesh(baked.armL_rifle),
    armR_melee: renderer.uploadVoxelMesh(baked.armR_melee),
    armL_melee: renderer.uploadVoxelMesh(baked.armL_melee),
    armR_heavyA: renderer.uploadVoxelMesh(baked.armR_heavyA),
    armL_heavyA: renderer.uploadVoxelMesh(baked.armL_heavyA),
    armR_heavyB: renderer.uploadVoxelMesh(baked.armR_heavyB),
    armL_heavyB: renderer.uploadVoxelMesh(baked.armL_heavyB),
    backpack: renderer.uploadVoxelMesh(baked.backpack),
    stowedMelee: baked.stowedMelee ? renderer.uploadVoxelMesh(baked.stowedMelee) : null,
    stowedRifle: baked.stowedRifle ? renderer.uploadVoxelMesh(baked.stowedRifle) : null,
    totalVoxels:
      baked.pelvis.totalVoxels + baked.legR.totalVoxels + baked.legL.totalVoxels +
      baked.torso.totalVoxels + baked.armR_rifle.totalVoxels + baked.armL_rifle.totalVoxels +
      baked.backpack.totalVoxels,
  };
}

function uploadBossRig(baked) {
  if (baked.articulated) {
    return {
      scale: baked.scale,
      articulated: true,
      pelvis: renderer.uploadVoxelMesh(baked.pelvis),
      legR: renderer.uploadVoxelMesh(baked.legR),
      legL: renderer.uploadVoxelMesh(baked.legL),
      torso: renderer.uploadVoxelMesh(baked.torso),
      backpack: renderer.uploadVoxelMesh(baked.backpack),
      armR_sword: renderer.uploadVoxelMesh(baked.armR_sword),
      armL_gatling: renderer.uploadVoxelMesh(baked.armL_gatling),
    };
  }
  return {
    scale: baked.scale,
    pelvis: renderer.uploadVoxelMesh(baked.pelvis),
    legR: renderer.uploadVoxelMesh(baked.legR),
    legL: renderer.uploadVoxelMesh(baked.legL),
    upper: renderer.uploadVoxelMesh(baked.upper),
  };
}

const zakuRig = uploadPlayableRig(buildZakuParts());
const gmRig = uploadPlayableRig(buildGmGroundParts());
const goufRig = uploadBossRig(buildGoufCustomParts());
const gundamRig = uploadBossRig(buildGroundGundamParts());

const magellaBaked = buildMagellaAttackParts();
const magellaMeshes = {
  scale: magellaBaked.scale,
  hull: renderer.uploadVoxelMesh(magellaBaked.hull),
  turret: renderer.uploadVoxelMesh(magellaBaked.turret),
};

const tankBaked = buildType61TankParts(false);
const tankSkirtBaked = buildType61TankParts(true);
const tankMeshes = {
  scale: tankBaked.scale,
  hull: renderer.uploadVoxelMesh(tankBaked.hull),
  hullSkirt: renderer.uploadVoxelMesh(tankSkirtBaked.hull),
  turret: renderer.uploadVoxelMesh(tankBaked.turret),
};

// ======================== BOOT PRELOADER PROGRESS ========================
const bootLoaderEl = document.getElementById('boot-loader');
const bootBarFillEl = document.getElementById('boot-bar-fill');
const bootPctEl = document.getElementById('boot-pct');
const bootStatusEl = document.getElementById('boot-status');
let _bootDone = false;
let _bootCompletedItems = 0;
const _bootTotalItems = 31; // 6 Sculta CAD + 7 Space Models + 11 Hero Rigs + 6 Heavy Gear + 1 Title Logo

function setBootProgress(pct, label) {
  if (_bootDone) return;
  const p = clamp(Math.round(pct), 6, 100);
  if (bootBarFillEl) bootBarFillEl.style.width = `${p}%`;
  if (bootPctEl) bootPctEl.textContent = `${p}%`;
  if (bootStatusEl && label) bootStatusEl.textContent = label;
}

function tickBootAsset(tag) {
  _bootCompletedItems++;
  const pct = 18 + Math.round((_bootCompletedItems / _bootTotalItems) * 80);
  setBootProgress(pct, `LOADING MS ASSETS (${Math.min(_bootCompletedItems, _bootTotalItems)}/${_bootTotalItems}) · ${tag}`);
}

function finishBootLoader() {
  if (_bootDone) return;
  _bootDone = true;
  window.__bootReady = true;
  if (bootBarFillEl) bootBarFillEl.style.width = '100%';
  if (bootPctEl) bootPctEl.textContent = '100%';
  if (bootStatusEl) bootStatusEl.textContent = 'ALL SYSTEMS ONLINE // READY';
  resizeViewports();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (typeof window.__bootDismiss === 'function') window.__bootDismiss();
      else if (bootLoaderEl) {
        bootLoaderEl.classList.add('done');
        setTimeout(() => { if (bootLoaderEl) bootLoaderEl.style.display = 'none'; }, 400);
      }
    });
  });
}

setBootProgress(18, 'WEBGL PIXEL ENGINE ONLINE...');
// Safety fallback so slow connections never stall on the boot screen
setTimeout(finishBootLoader, 12000);

const spaceModels = {
  ball: null,
  oggo: null,
  ship_whitebase: null,
  ship_salamis: null,
  ship_magellan: null,
  ship_musai: null,
  ship_chibe: null,
};

function uploadGroupedGlb(parsed, dynamicGroups = null) {
  const parts = {};
  const list = [];
  const dynSet = dynamicGroups ? new Set(dynamicGroups) : null;
  const staticChunks = [];
  let staticFloats = 0, staticVerts = 0, staticTris = 0;
  for (const [k, part] of Object.entries(parsed)) {
    if (!part || !part.triCount || !part.data) continue;
    if (dynSet && !dynSet.has(k)) {
      staticChunks.push(part.data);
      staticFloats += part.data.length;
      staticVerts += part.vertexCount || Math.round(part.data.length / 11);
      staticTris += part.triCount;
    } else {
      const mesh = renderer.uploadTriMesh(part, 1.0);
      parts[k] = mesh;
      list.push({ group: k, mesh });
    }
  }
  if (staticFloats > 0) {
    const merged = new Float32Array(staticFloats);
    let off = 0;
    for (let i = 0; i < staticChunks.length; i++) {
      merged.set(staticChunks[i], off);
      off += staticChunks[i].length;
    }
    const hullMesh = renderer.uploadTriMesh({ data: merged, vertexCount: staticVerts, triCount: staticTris }, 1.0);
    parts.hull = hullMesh;
    list.unshift({ group: 'hull', mesh: hullMesh });
  }
  return { parts, list };
}

// Upgrade all 6 Mobile Suits, Armored Tanks & 7 UC Space Pods/Warships with smooth Sculta CAD .glb meshes!
async function loadScultaCadUnits() {
  const applyRig = (targetRig, parsed, partNames) => {
    let tris = 0;
    for (const k of partNames) {
      if (parsed[k]) {
        targetRig[k] = renderer.uploadTriMesh(parsed[k], 1.0);
        tris += parsed[k].triCount;
      }
    }
    targetRig.isScultaCad = true;
    targetRig.totalTris = tris;
  };
  const trackedGlb = (url, scale, tag) => loadScultaGlb(url, scale).finally(() => tickBootAsset(tag));
  try {
    const [zakuP, gmP, goufP, gundamP, magP, t61P, ballP, oggoP, wbP, salP, maglP, musP, chiP] = await Promise.all([
      trackedGlb('./assets/models/zaku.glb', zakuRig.scale, 'MS-06J'),
      trackedGlb('./assets/models/gm.glb', gmRig.scale, 'RGM-79[G]'),
      trackedGlb('./assets/models/gouf.glb', goufRig.scale, 'MS-07B-3'),
      trackedGlb('./assets/models/gundam.glb', gundamRig.scale, 'RX-79[G]'),
      trackedGlb('./assets/models/magella.glb', magellaMeshes.scale, 'MAGELLA'),
      trackedGlb('./assets/models/type61.glb', tankMeshes.scale, 'TYPE-61'),
      trackedGlb('./assets/models/ball.glb', 1.0, 'RB-79 BALL'),
      trackedGlb('./assets/models/oggo.glb', 1.0, 'MP-02A OGGO'),
      trackedGlb('./assets/models/ship_whitebase.glb', 1.0, 'WHITE BASE'),
      trackedGlb('./assets/models/ship_salamis.glb', 1.0, 'SALAMIS'),
      trackedGlb('./assets/models/ship_magellan.glb', 1.0, 'MAGELLAN'),
      trackedGlb('./assets/models/ship_musai.glb', 1.0, 'MUSAI'),
      trackedGlb('./assets/models/ship_chibe.glb', 1.0, 'CHIBE'),
    ]);
    const playableKeys = [
      'pelvis', 'legR', 'legL', 'torso', 'backpack',
      'armR_rifle', 'armL_rifle', 'armR_melee', 'armL_melee',
      'armR_heavyA', 'armL_heavyA', 'armR_heavyB', 'armL_heavyB',
      'stowedMelee', 'stowedRifle',
    ];
    applyRig(zakuRig, zakuP, playableKeys);
    applyRig(gmRig, gmP, playableKeys);
    applyRig(goufRig, goufP, ['pelvis', 'legR', 'legL', 'torso', 'backpack', 'armR_sword', 'armL_gatling']);
    applyRig(gundamRig, gundamP, ['pelvis', 'legR', 'legL', 'upper']);
    applyRig(magellaMeshes, magP, ['hull', 'turret']);
    applyRig(tankMeshes, t61P, ['hull', 'hullSkirt', 'turret']);
    // Merge all static warship/pod sub-parts into 1 VBO per ship (preserves 100% of baked PartID 1px ink lines, cuts draw calls by ~75%!)
    spaceModels.ball = uploadGroupedGlb(ballP, ['turret']);
    spaceModels.oggo = uploadGroupedGlb(oggoP, ['turret']);
    spaceModels.ship_whitebase = uploadGroupedGlb(wbP, ['hatch_main_l', 'hatch_main_r', 'cannon_main', 'shield_l_u', 'shield_l_d', 'shield_r_u', 'shield_r_d', 'mega_l', 'mega_r']);
    spaceModels.ship_salamis = uploadGroupedGlb(salP, []);
    spaceModels.ship_magellan = uploadGroupedGlb(maglP, []);
    spaceModels.ship_musai = uploadGroupedGlb(musP, []);
    spaceModels.ship_chibe = uploadGroupedGlb(chiP, []);
  } catch (err) {
    console.error('Sculta GLB load failed, using voxel fallback:', err);
  }
}
// High-Detail Hero GLB Mobile Suits (GPU-Skinned & Auto-Articulated Multi-Limb) + Rigged Showcase Units
const heroModels = {
  heavy:buildHeavyGear(renderer),
  zaku: null,
  gouf: null,
  gm: null,

  gundam: null,
  ref_gm79: null,
  ref_rx78: null,
  refRx78Saber: null,
};

async function loadHeroGlbUnits() {
  const gl = renderer.gl;
  const tasks = [
    ...Object.entries({char:[null,.72],zaku:['zakuOlive',.72],gouf:['goufSteel',0],dom:[null,.55],kampfer:[null,.55],gm:['gmDesert',.92],gundam:['gundamClean',0],guncannon:[null,.55]})
      .map(([id,[gradeMode,detailLevel]])=>[id,()=>loadCombatRig(gl,'./assets/models/hero_'+id+'.glb',{bindId:id,gradeMode,detailLevel})]),
    ['ref_gm79', () => loadSkinnedGlb(gl,'./assets/models/ref_gm79.glb',{bindId:'ref_gm79',detailLevel:.75})],
    ['ref_rx78', () => loadCombatRig(gl,'./assets/models/ref_rx78_rifle.glb',{bindId:'ref_rx78',gradeMode:'rxArmor',detailLevel:.75})],
    ['refRx78Saber', () => loadSkinnedGlb(gl, './assets/models/ref_rx78_saber.glb', { bindId: 'saber', targetHeight: 43.5, detailLevel: 0.75 })],
  ];
  const trackedGear = (url, tag) => loadScultaGlb(url, 1.0).finally(() => tickBootAsset(tag));
  const blenderTask = (async () => {
    try {
      const [canP, efsfBazP, podsP, zBazP, zAsrP, charPodP] = await Promise.all([
        trackedGear('./assets/models/cannon_180mm.glb', '180MM'),
        trackedGear('./assets/models/efsf_bazooka.glb', 'EFSF-BAZ'),
        trackedGear('./assets/models/zaku_leg_pods.glb', 'LEG-PODS'),
        trackedGear('./assets/models/zaku_bazooka.glb', 'ZAKU-BAZ'),
        trackedGear('./assets/models/zaku_asr.glb', 'ASR-78'),
        trackedGear('./assets/models/char_shield_pod.glb', 'SHIELD-POD'),
      ]);
      if (canP.cannon) heroModels.heavy.cannon = renderer.uploadTriMesh(canP.cannon, 1.0);
      if (efsfBazP.bazooka) heroModels.heavy.efsfBazooka = renderer.uploadTriMesh(efsfBazP.bazooka, 1.0);
      if (podsP.podL) heroModels.heavy.zakuPodL = renderer.uploadTriMesh(podsP.podL, 1.0);
      if (podsP.podR) heroModels.heavy.zakuPodR = renderer.uploadTriMesh(podsP.podR, 1.0);
      if (zBazP.bazooka) heroModels.heavy.bazooka = renderer.uploadTriMesh(zBazP.bazooka, 1.0);
      if (zAsrP.asr) heroModels.heavy.asr = renderer.uploadTriMesh(zAsrP.asr, 1.0);
      if (charPodP.pod) heroModels.heavy.charShieldPod = renderer.uploadTriMesh(charPodP.pod, 1.0);
    } catch (err) {
      console.error('Blender heavy/pod GLB load failed:', err);
    }
  })();
  await Promise.allSettled([
    blenderTask,
    ...tasks.map(async ([key, fn]) => {
      try {
        heroModels[key] = await fn();
      } catch (err) {
        console.error(`Hero GLB load failed (${key}):`, err);
      } finally {
        tickBootAsset(key.toUpperCase());
      }
    }),
  ]);
}

const titleLogoReady = new Promise((resolve) => {
  const img = document.querySelector('.title-logo-img');
  if (!img || (img.complete && img.naturalWidth > 0)) { tickBootAsset('TITLE'); resolve(); return; }
  const done = () => { tickBootAsset('TITLE'); resolve(); };
  img.addEventListener('load', done, { once: true });
  img.addEventListener('error', done, { once: true });
});

Promise.allSettled([loadScultaCadUnits(), loadHeroGlbUnits(), titleLogoReady, pixelHudReady]).then(() => {
  finishBootLoader();
});

const supplyCrateMesh = renderer.uploadVoxelMesh(buildSupplyCrateMesh());
const carRustMesh = renderer.uploadVoxelMesh(buildWreckedCarMesh('#6e5544'));
const carSlateMesh = renderer.uploadVoxelMesh(buildWreckedCarMesh('#4d5a64'));
const truckMesh = renderer.uploadVoxelMesh(buildMilitaryTruckMesh());
const fuelMesh = renderer.uploadVoxelMesh(buildFuelClusterMesh());
const barrierMesh = renderer.uploadVoxelMesh(buildBarrierMesh());
const sandbagMesh = renderer.uploadVoxelMesh(buildSandbagBunkerMesh());
const busMesh = renderer.uploadVoxelMesh(buildRuinedBusMesh());
const hedgehogMesh = renderer.uploadVoxelMesh(buildHedgehogMesh());
const ammoPalletMesh = renderer.uploadVoxelMesh(buildAmmoPalletMesh());
const generatorMesh = renderer.uploadVoxelMesh(buildGeneratorMesh());
const apcWreckMesh = renderer.uploadVoxelMesh(buildWreckedApcMesh());
const spaceAsteroidMeshes = [
  renderer.uploadVoxelMesh(buildSpaceAsteroidMesh(0)),
  renderer.uploadVoxelMesh(buildSpaceAsteroidMesh(1)),
  renderer.uploadVoxelMesh(buildSpaceAsteroidMesh(2)),
];
const spaceDebrisMesh = renderer.uploadVoxelMesh(buildSpaceDebrisMesh());

const cityBaked = buildRuinedStructures();
const cityMeshes = {
  overpass: renderer.uploadVoxelMesh(cityBaked.overpass),
  ruinA: renderer.uploadVoxelMesh(cityBaked.ruinA),
  ruinB: renderer.uploadVoxelMesh(cityBaked.ruinB),
  lRuin: renderer.uploadVoxelMesh(cityBaked.lRuin),
  containerRed: renderer.uploadVoxelMesh(cityBaked.containerRed),
  containerTeal: renderer.uploadVoxelMesh(cityBaked.containerTeal),
  containerOlive: renderer.uploadVoxelMesh(cityBaked.containerOlive),
  rubbleWall: renderer.uploadVoxelMesh(cityBaked.rubbleWall),
  streetlamp: renderer.uploadVoxelMesh(cityBaked.streetlamp),
  pillboxBunker: renderer.uploadVoxelMesh(cityBaked.pillboxBunker),
  industrialSilo: renderer.uploadVoxelMesh(cityBaked.industrialSilo),
  collapsedBridge: renderer.uploadVoxelMesh(cityBaked.collapsedBridge),
  watchTower: renderer.uploadVoxelMesh(cityBaked.watchTower),
};

// ======================== EVENLY DISTRIBUTED 1536×1536 RUINED URBAN DISTRICT ========================
const MAP_CX = WORLD_W * 0.5; // 768
const MAP_CY = WORLD_H * 0.5; // 768

function makeBoxStatic(mesh, x, y, yaw, halfX, halfY, zMax, shadowR) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const rx = halfX * c + halfY * s;
  const ry = halfX * s + halfY * c;
  return {
    mesh, x, y, z: 0, rot: buildRot3(yaw),
    colliders: [{ x0: x - rx, x1: x + rx, y0: y - ry, y1: y + ry, z0: 0, z1: zMax }],
    shadow: { x, y, z: Math.max(10, zMax - 2), radius: shadowR },
  };
}
function makeOverpassStatic(x, y) {
  return {
    mesh: cityMeshes.overpass, x, y, z: 0, rot: buildRot3(0),
    colliders: [
      { x0: x - 44, x1: x - 32, y0: y - 10, y1: y + 10, z0: 0, z1: 22 },
      { x0: x + 32, x1: x + 44, y0: y - 10, y1: y + 10, z0: 0, z1: 22 },
      { x0: x - 58, x1: x + 52, y0: y - 17, y1: y + 17, z0: 21, z1: 28 },
    ],
    shadow: { x, y, z: 26, radius: 54 },
  };
}
function makeLRuinStatic(x, y, rotSteps) {
  const yaw = rotSteps * Math.PI * 0.5;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const rotBox = (lx0, lx1, ly0, ly1) => {
    const pts = [[lx0, ly0], [lx1, ly0], [lx0, ly1], [lx1, ly1]].map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
    return {
      x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
      y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])),
      z0: 0, z1: 18,
    };
  };
  return {
    mesh: cityMeshes.lRuin, x, y, z: 0, rot: buildRot3(yaw),
    colliders: [rotBox(-18, 16, -14, -9), rotBox(-18, -13, -14, 14)],
    shadow: { x, y, z: 16, radius: 22 },
  };
}
function makeLampStatic(x, y, yaw = 0) {
  return {
    mesh: cityMeshes.streetlamp, x, y, z: 0, rot: buildRot3(yaw), colliders: [],
    lampLight: { x: x - Math.sin(yaw) * 10, y: y + Math.cos(yaw) * 10, z: 27 },
  };
}

const staticBuildings = [
  // 2 Jumpable Collapsed Highway Overpasses (North & South Grand Boulevard!)
  makeOverpassStatic(768, 560),
  makeOverpassStatic(768, 996),

  // 8 Multi-Story Brutalist Corner Buildings evenly framing inner blocks & outer quadrants
  makeBoxStatic(cityMeshes.ruinA, 540, 520, 0, 25, 21, 34, 36),
  makeBoxStatic(cityMeshes.ruinB, 996, 518, Math.PI, 25, 21, 28, 34),
  makeBoxStatic(cityMeshes.ruinB, 536, 1016, Math.PI * 0.5, 25, 21, 28, 34),
  makeBoxStatic(cityMeshes.ruinA, 1002, 1018, -Math.PI * 0.5, 25, 21, 34, 36),
  makeBoxStatic(cityMeshes.ruinB, 258, 252, 0, 25, 21, 28, 34),
  makeBoxStatic(cityMeshes.ruinA, 1278, 256, Math.PI, 25, 21, 34, 36),
  makeBoxStatic(cityMeshes.ruinA, 260, 1278, Math.PI * 0.5, 25, 21, 34, 36),
  makeBoxStatic(cityMeshes.ruinB, 1276, 1280, -Math.PI * 0.5, 25, 21, 28, 34),

  // 8 L-Shaped Bombed-Out Corner Ruin Walls evenly distributed across all 4 quadrants & flanks
  makeLRuinStatic(610, 646, 0),
  makeLRuinStatic(936, 892, 2),
  makeLRuinStatic(988, 672, 1),
  makeLRuinStatic(566, 904, 3),
  makeLRuinStatic(430, 442, 0),
  makeLRuinStatic(1106, 444, 1),
  makeLRuinStatic(434, 1094, 3),
  makeLRuinStatic(1102, 1096, 2),

  // 4 Reinforced Concrete Military Pillbox Bunkers guarding the N/S/E/W tactical lanes
  makeBoxStatic(cityMeshes.pillboxBunker, 628, 338, 0, 17, 13, 16, 22),
  makeBoxStatic(cityMeshes.pillboxBunker, 908, 1198, Math.PI, 17, 13, 16, 22),
  makeBoxStatic(cityMeshes.pillboxBunker, 342, 622, -Math.PI * 0.5, 17, 13, 16, 22),
  makeBoxStatic(cityMeshes.pillboxBunker, 1194, 914, Math.PI * 0.5, 17, 13, 16, 22),

  // 4 Twin Industrial Storage Silos anchoring the outer industrial districts
  makeBoxStatic(cityMeshes.industrialSilo, 246, 510, 0.12, 18, 10, 24, 24),
  makeBoxStatic(cityMeshes.industrialSilo, 1290, 520, -0.10, 18, 10, 24, 24),
  makeBoxStatic(cityMeshes.industrialSilo, 248, 1028, -0.08, 18, 10, 24, 24),
  makeBoxStatic(cityMeshes.industrialSilo, 1288, 1030, 0.14, 18, 10, 24, 24),

  // 4 Bombed-Out Steel Radar / Guard Towers on the cardinal mid-outer sectors
  makeBoxStatic(cityMeshes.watchTower, 914, 336, 0, 12, 12, 23, 18),
  makeBoxStatic(cityMeshes.watchTower, 624, 1196, Math.PI, 12, 12, 23, 18),
  makeBoxStatic(cityMeshes.watchTower, 340, 912, 0.2, 12, 12, 23, 18),
  makeBoxStatic(cityMeshes.watchTower, 1196, 624, -0.2, 12, 12, 23, 18),

  // 9 Industrial Shipping Containers (Red / Teal / Military Olive) evenly distributed across avenues
  makeBoxStatic(cityMeshes.containerRed,   858, 678,  0.08, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerTeal,  652, 868, -0.12, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerOlive, 480, 742,  1.46, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerRed,  1058, 792, -1.50, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerTeal,  496, 260,  0.06, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerOlive,1036, 268, -0.14, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerOlive, 500, 1272, 0.10, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerRed,  1040, 1268,-0.08, 18, 8, 15, 21),
  makeBoxStatic(cityMeshes.containerTeal, 1256, 768,  1.54, 18, 8, 15, 21),

  // 4 Collapsed Highway Concrete Slabs & 6 Crumbling Rubble Walls breaking up long sightlines
  makeBoxStatic(cityMeshes.collapsedBridge, 690, 446,  0.22, 19, 9, 13, 21),
  makeBoxStatic(cityMeshes.collapsedBridge, 852, 1106, -2.90, 19, 9, 13, 21),
  makeBoxStatic(cityMeshes.collapsedBridge, 438, 826,  1.42, 19, 9, 13, 21),
  makeBoxStatic(cityMeshes.collapsedBridge,1104, 712, -1.68, 19, 9, 13, 21),

  makeBoxStatic(cityMeshes.rubbleWall, 540, 796,  1.52, 18, 4, 13, 18),
  makeBoxStatic(cityMeshes.rubbleWall, 868, 924, -0.06, 18, 4, 13, 18),
  makeBoxStatic(cityMeshes.rubbleWall, 768, 412,  0.04, 18, 4, 13, 18),
  makeBoxStatic(cityMeshes.rubbleWall, 768, 1138,-0.05, 18, 4, 13, 18),
  makeBoxStatic(cityMeshes.rubbleWall, 286, 768,  1.55, 18, 4, 13, 18),
  makeBoxStatic(cityMeshes.rubbleWall, 1020, 610, 0.10, 18, 4, 13, 18),

  // 12 Warm Streetlamps lining the central plaza & outer ring avenues
  makeLampStatic(658, 650, 0),
  makeLampStatic(878, 650, 0),
  makeLampStatic(658, 886, Math.PI),
  makeLampStatic(878, 886, Math.PI),
  makeLampStatic(404, 650, 0),
  makeLampStatic(1132, 650, 0),
  makeLampStatic(404, 886, Math.PI),
  makeLampStatic(1132, 886, Math.PI),
  makeLampStatic(658, 398, 0),
  makeLampStatic(878, 398, 0),
  makeLampStatic(658, 1138, Math.PI),
  makeLampStatic(878, 1138, Math.PI),
];

const cityMap = generateRuinedCityMap();
renderer.uploadCityTextures(cityMap.albedo, cityMap.masks, cityMap.width, cityMap.height);

const buildingFootprints = [];
for (const sb of staticBuildings) {
  for (const c of sb.colliders) {
    if (c.z0 < 3) buildingFootprints.push(c);
  }
}
const grassField = buildGrassFieldData(cityMap, buildingFootprints, IS_MOBILE_DEVICE ? 24000 : 64000);
renderer.uploadGrassField(grassField.data, grassField.count);

// ======================== LOAD OFFICIAL PIXEL-FILTERED PORTRAITS ========================
function applyPortraitsToDom() {
  const bind = (id, key) => {
    const el = document.getElementById(id);
    const url = getPortraitDataUrl(key);
    if (el && url) el.src = url;
  };
  bind('title-img-zaku', 'zaku');
  bind('title-img-gouf', 'gouf');
  bind('title-img-gm', 'gm');
  bind('title-img-gundam', 'gundam');
  bind('fac-img-char','char');
  bind('fac-img-zaku', 'zaku');
  bind('fac-img-gouf', 'gouf');
  bind('fac-img-dom', 'dom');
  bind('fac-img-kampfer', 'kampfer');
  bind('fac-img-gm79','gm79');
  bind('fac-img-rx78','rx78');
  bind('fac-img-guncannon','guncannon');
  bind('fac-img-gm', 'gm');
  bind('fac-img-gundam', 'gundam');
  bind('emblem-efsf-img', 'emblem_efsf');
  bind('emblem-zeon-img', 'emblem_zeon');
  refreshActivePortraitDom();
}

function refreshActivePortraitDom() {
  const unit = getActiveUnit();
  const pUrl = getPortraitDataUrl(unit.portraitKey);
  if (pUrl) hudPortraitImg.src = pUrl;
  if (state.mode === 'hangar') {
    const item = HANGAR_CATALOG[state.hangarIdx];
    const hUrl = getPortraitDataUrl(item.portrait);
    if (hUrl) hangarPortraitImg.src = hUrl;
  }
}
loadPixelPortraits(applyPortraitsToDom);

// ======================== GAME STATE ========================
let nextEntityId = 100;

const state = {
  mode: 'title', // 'title' | 'map' | 'faction' | 'unit' | 'hangar' | 'playing'
  mapId: 'ruins', // 'ruins' | 'abaoaqu'
  faction: 'zeon',
  unitId: 'zaku', // 'zaku' | 'gouf' | 'gm' | 'gundam'
  time: 0,
  hitstop: 0,
  shake: 0,
  zoom: 1.0,
  targetZoom: 1.0,
  userZoomOverride: null,
  lightPresetIdx: 0,
  lightFrom: null,
  lightBlend: 1.0,
  lightFadeDur: 2.8,
  camX: MAP_CX,
  camY: MAP_CY,
  mouseScreenX: LOGICAL_W * 0.65,
  mouseScreenY: LOGICAL_H * 0.46,
  mouseGroundX: MAP_CX + 80,
  mouseGroundY: MAP_CY,
  mouseGroundZ: 0,
  mouseDownL: false,
  mouseDownR: false,
  keys: new Set(),
  lockedTarget: null,
  missileMarkers: [],

  // Showcase Hangar State
  hangarIdx: 0,
  hangarAngle: 1.32,
  hangarAutoSpin: true,
  hangarViewMode: 'spin', // 'front' | 'back' | 'spin'
  hangarPose: 0, // Used for Rig Check / Ref Skeletal Anims
  hangarWeapon: 'rifle', // Direct-select weapon key: 'rifle' | 'melee' | 'bazooka' | 'asr' | 'launcher' | 'gatling'
  hangarAction: 'idle',  // Direct-select action key: 'idle' | 'attack' | 'walk' | 'air' | 'dash'
  hangarAttackTimer: 0,  // 3.0s auto-play weapon demonstration countdown
  hangarAttackStart: 0,
  hangarRigMode: 0, // 0=OFF, 1=T-POSE, 2=T-POSE + Part-Color Rig Check!

  // Roguelite Wave & Boss State
  paused: false,
  pauseMenuOpen: false,
  pauseSubPanel: 'main', // 'main' | 'controls' | 'settings'
  settingsFromTitle: false,
  touchMode: (() => {
    try {
      const s = window.localStorage.getItem('gundam_pixel_touch');
      return (s === 'on' || s === 'off' || s === 'auto') ? s : 'auto';
    } catch { return 'auto'; }
  })(),
  isTouchDevice: ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || Boolean(window.matchMedia?.('(pointer: coarse)').matches),
  aimMode: (() => { try { return window.localStorage.getItem('gundam_pixel_aim_mode_v1') === 'semi' ? 'semi' : 'manual'; } catch { return 'manual'; } })(),
  mouseButtonsDown: new Set(),
  quickReturnWeapon: null,
  quickReturnTimer: 0,
  touchMoveX: 0,
  touchMoveY: 0,
  touchFire1: false,
  touchFire2: false,
  touchFire3: false,
  touchSubHeld: false,
  touchJumpHeld: false,
  autoFireMg: false,
  gamepadActive: false,
  gpMoveX: 0, gpMoveY: 0, gpAimX: 0, gpAimY: 0,
  gpFire1: false, gpFire2: false, gpFire3: false, gpJumpHeld: false,
  lastSkill23Time: -99,
  upgradeOpenTs: 0,
  gameOverTs: 0,
  upgradePending: false,
  waveClearing: false,
  upgradeChoosing: false,
  upgradeTimer: 0,
  bonusBuffQueue: 0,
  bonusBuffActive: false,
  bonusBuffReason: '',
  bonusBuffTimer: 0,
  dying: false,
  dyingElapsed: 0,
  dyingStage: 0,
  gameOver: false,
  countdownTimer: 0,
  goFlashTimer: 0,
  wave: 1,
  waveKills: 0,
  waveQuota: 5,
  totalKills: 0,
  normalBossesDefeated: 0,
  bossEncounterCount: 0,
  megaBossEncounters: 0,
  spawnTimer: 1.8,
  pendingUpgrades: [],
  waveBannerTimer: 0,
  waveBannerText: '',
  activeBoss: null,
  activeBosses: [],
};
_stateRef = state;
if (isMobilePerfMode()) resizeViewports();

const mech = {
  x: MAP_CX - 18, y: MAP_CY + 8, z: 0,
  vx: 0, vy: 0, vz: 0,
  legYaw: 0, aimYaw: 0,
  pitch: 0, roll: 0,
  stridePhase: 0, grounded: true,
  footImpact: 0, landingSquat: 0, lastStepIndex: 0,
  ap: 1000, maxAp: 1000, hitFlash: 0, invulnTimer: 0,
  boost: 100, maxBoost: 100, boostRegenDelay: 0, overheated: false, isHovering: false,
  qbTimer: 0, qbCooldown: 0,

  weapon: 1,
  specialWeapon: null, // 'bazooka' | 'asr' | null
  specialAmmo: 0, specialMaxAmmo: 0, specialCooldown: 0, twinBazReloadTimer: 0,
  ammo: 100, maxAmmo: 100, reloadTimer: 0, reloadMult: 1.0,
  fireCooldown: 0, missileCooldown: 0, missileMaxCd: BASE_MISSILE_CD, recoilR: 0,
  whipCooldown: 0, whipMaxCd: BASE_WHIP_CD, whipTime: 0,

  axeSwingTime: 0, axeSwingDur: 0.36, axeComboStep: 0, axeHitApplied: false, axeCooldown: 0,
  meleeDashTimer: 0, meleeDashCooldown: 0, meleeDashTx: 0, meleeDashTy: 0, meleeDashStop: 16,

  // Global Melee Hitstun, Heat Rod Paralysis & 6-Hit White Protection State
  hitstunTimer: 0, paralysisTimer: 0,
  meleeHitChain: 0, meleeChainWindow: 0, stunImmuneTimer: 0, statusVfxTimer: 0,

  mgDmgMult: 1.0, mgRateMult: 1.0, axeDmgMult: 1.0, axeRangeMult: 1.0, axeSpeedMult: 1.0, specialDmgMult: 1.0,
  vulcanBurstTimer: 0,
  missileCount: 6, missileCdMult: 1.0, boostRegenMult: 1.0, speedMult: 1.0, qbCdMult: 1.0,

  stepRippleTimer: 0,
  muzzlePos: { x: MAP_CX - 18, y: MAP_CY + 8, z: 20 },
};

let destructibles = [];
let pickups = [];
let projectiles = [];
let activeWhips = [];
let particles = [];
let ripples = [];
let windWaves = [];
let scorches = [];
let flashLights = [];
let delayedBlasts = [];
let spaceFleet = [];
let whiteBaseEvent = null;
let spaceBeamSweeps = [];
let spaceBeamSweepCd = 4.5;
let hangarShots = [];
let hangarShotCd = 0;
let hangarVulcanCd = 0;
let hangarVulcanStep = 0;
let hangarBeamSfxPlayed = false;
const hangarMuzzlePos = { x: 0, y: 0, z: 22, valid: false };
let floatingAsh = [];

for (let i = 0; i < (IS_MOBILE_DEVICE ? 44 : 115); i++) {
  floatingAsh.push({
    x: 160 + Math.random() * (WORLD_W - 320),
    y: 160 + Math.random() * (WORLD_H - 320),
    z: 8 + Math.random() * 56,
    vx: 9 + Math.random() * 14,
    vy: 2 + Math.random() * 6,
    phase: Math.random() * Math.PI * 2,
    size: 2.8, sprite: 22, r: 0.95, g: 0.85, b: 0.72, alpha: 0.65,
  });
}

// 8 Perimeter Avenue Reinforcement Spawn Gates across the expanded 1536×1536 city!
const SPAWN_GATES = [
  { x: MAP_CX, y: 210, jitterX: 140, jitterY: 20 },
  { x: MAP_CX, y: WORLD_H - 210, jitterX: 140, jitterY: 20 },
  { x: 210, y: MAP_CY, jitterX: 20, jitterY: 140 },
  { x: WORLD_W - 210, y: MAP_CY, jitterX: 20, jitterY: 140 },
  { x: 340, y: 220, jitterX: 60, jitterY: 20 },
  { x: WORLD_W - 340, y: 220, jitterX: 60, jitterY: 20 },
  { x: 340, y: WORLD_H - 220, jitterX: 60, jitterY: 20 },
  { x: WORLD_W - 340, y: WORLD_H - 220, jitterX: 60, jitterY: 20 },
];

// ======================== UI MODE NAVIGATION (TITLE / FACTION / HANGAR / PLAY) ========================
function isTouchUiEnabled() {
  if (state.touchMode === 'on') return true;
  if (state.touchMode === 'off') return false;
  return state.isTouchDevice && !state.gamepadActive;
}

let _resetJoyTracking = null;

function clearTouchInputs() {
  state.touchMoveX = 0;
  state.touchMoveY = 0;
  state.touchFire1 = false;
  state.touchFire2 = false;
  state.touchFire3 = false;
  state.touchSubHeld = false;
  state.touchJumpHeld = false;
  if (_resetJoyTracking) _resetJoyTracking();
  if (touchJoyBase) touchJoyBase.classList.remove('visible');
  if (touchJoyKnob) touchJoyKnob.style.transform = 'translate(0px, 0px)';
  [tbtnW1, tbtnW2, tbtnW3, tbtnSub, tbtnJump, tbtnDash].forEach((b) => b && b.classList.remove('pressed'));
}

function syncTouchUiVisibility() {
  if (!touchControlsEl) return;
  const touchOn = isTouchUiEnabled();
  const show = touchOn && state.mode === 'playing' && !state.paused && !state.gameOver && !state.dying && !state.pauseMenuOpen;
  touchControlsEl.classList.toggle('active', show);
  if (bossCommsEl) bossCommsEl.classList.toggle('touch-mode', touchOn);
  if (!show) clearTouchInputs();
}

// ======================== MEGA-BOSS IN-BATTLE CRT COMMS ========================
const commsState = {
  active: false,
  fullText: '',
  shownChars: 0,
  charAccum: 0,
  holdTimer: 0,
};

function hideMegaBossComms() {
  commsState.active = false;
  commsState.fullText = '';
  commsState.shownChars = 0;
  commsState.charAccum = 0;
  commsState.holdTimer = 0;
  if (bossCommsEl) {
    bossCommsEl.classList.remove('open', 'phase-intro', 'phase-damaged', 'phase-retreat', 'faction-zeon', 'faction-efsf');
  }
}

function triggerMegaBossComms(bossOrPilot, phase = 'intro', overrideTier = null) {
  if (!bossCommsEl) return;
  let pilotKey = 'char';
  let tier = 1;
  if (typeof bossOrPilot === 'string') {
    pilotKey = bossOrPilot === 'amuro' ? 'amuro' : 'char';
    tier = (overrideTier && overrideTier >= 2) ? 2 : 1;
  } else if (bossOrPilot) {
    if (!bossOrPilot.isMegaBoss) return;
    pilotKey = bossOrPilot.type === 'boss_char' ? 'char' : 'amuro';
    tier = (bossOrPilot.encounterNum || 1) >= 2 ? 2 : 1;
  }

  const line = t(`comms.${pilotKey}.${tier}.${phase}`);
  const imgUrl = PILOT_COMMS_URLS[`${pilotKey}_${phase}`] || PILOT_COMMS_URLS[`${pilotKey}_intro`];

  bossCommsEl.classList.toggle('touch-mode', isTouchUiEnabled());
  bossCommsEl.classList.toggle('faction-zeon', pilotKey === 'char');
  bossCommsEl.classList.toggle('faction-efsf', pilotKey === 'amuro');
  bossCommsEl.classList.remove('phase-intro', 'phase-damaged', 'phase-retreat');
  bossCommsEl.classList.add(`phase-${phase}`);
  if (bossCommsPilotEl) bossCommsPilotEl.textContent = t(`comms.pilot.${pilotKey}`);
  if (bossCommsSigEl) bossCommsSigEl.textContent = phase === 'retreat' ? 'SIGNAL ERR' : (phase === 'damaged' ? 'WARN ●' : 'REC ●');
  if (bossCommsImgEl) bossCommsImgEl.src = imgUrl;
  if (bossCommsTextEl) bossCommsTextEl.textContent = '';

  commsState.active = true;
  commsState.fullText = line;
  commsState.shownChars = 0;
  commsState.charAccum = 0;
  commsState.holdTimer = 3.8;

  bossCommsEl.classList.add('open');
  sfx.playCommsBeep(phase !== 'intro');
}

function tickMegaBossComms(dt) {
  if (!commsState.active) return;
  if (state.mode !== 'playing' || state.gameOver) {
    hideMegaBossComms();
    return;
  }
  if (state.pauseMenuOpen) return; // Hold current line while ESC pause menu is open

  const full = commsState.fullText;
  if (commsState.shownChars < full.length) {
    commsState.charAccum += dt * 38;
    const next = Math.min(full.length, Math.floor(commsState.charAccum));
    if (next !== commsState.shownChars) {
      commsState.shownChars = next;
      if (bossCommsTextEl) bossCommsTextEl.textContent = full.slice(0, next);
    }
  } else {
    commsState.holdTimer -= dt;
    if (commsState.holdTimer <= 0) {
      hideMegaBossComms();
    }
  }
}

function setHudVisible(vis) {
  stageEl.classList.toggle('playing', vis && !state.pauseMenuOpen && !isTouchUiEnabled());
  syncTouchUiVisibility();
}

function showPausePanel(panel) {
  state.pauseSubPanel = panel;
  if (panel !== 'gamepad') cancelGamepadBind();
  pauseMainList.classList.toggle('hidden-group', panel !== 'main');
  pauseControlsPanel.classList.toggle('open', panel === 'controls');
  pauseSettingsPanel.classList.toggle('open', panel === 'settings');
  if (pauseGamepadPanel) pauseGamepadPanel.classList.toggle('open', panel === 'gamepad');
  pauseHeader.textContent =
    panel === 'controls' ? t('pause.header.controls') :
    panel === 'settings' ? t('pause.header.settings') :
    panel === 'gamepad' ? t('pause.header.gamepad') :
    t('pause.header.main');
  if (panel === 'gamepad') {
    _bindConfigTab = state.gamepadActive ? 'pad' : (isPcManualMode() ? 'km' : 'kb');
    renderGamepadBindUi();
  }
  const setBackBtn = document.getElementById('btn-pause-set-back');
  if (setBackBtn) {
    setBackBtn.textContent = state.settingsFromTitle ? t('pause.back_title') : t('pause.back_pause');
  }
}

function openTitleSettings() {
  state.settingsFromTitle = true;
  state.pauseMenuOpen = true;
  titleOverlay.classList.remove('open');
  showPausePanel('settings');
  pauseOverlay.classList.add('open');
}

function openPauseMenu() {
  if (state.mode !== 'playing' || state.gameOver || upgOverlay.classList.contains('open')) return;
  state.settingsFromTitle = false;
  state.pauseMenuOpen = true;
  state.paused = true;
  state.shake = 0;
  state.hitstop = 0;
  state.mouseDownL = false;
  state.mouseDownR = false;
  state.keys.clear();
  showPausePanel('main');
  pauseOverlay.classList.add('open');
  stageEl.classList.remove('playing');
  syncTouchUiVisibility();
}

function closePauseMenu() {
  const fromTitle = state.settingsFromTitle;
  state.pauseMenuOpen = false;
  state.settingsFromTitle = false;
  pauseOverlay.classList.remove('open');
  if (fromTitle && state.mode === 'title') {
    titleOverlay.classList.add('open');
  } else if (state.mode === 'playing' && !state.gameOver && !upgOverlay.classList.contains('open')) {
    state.paused = false;
    stageEl.classList.toggle('playing', !isTouchUiEnabled());
  }
  syncTouchUiVisibility();
}

function showTitleMenu() {
  sfx.stopBgm();
  hideMegaBossComms();
  state.mode = 'title';
  state.paused = true;
  state.dying = false;
  state.dyingElapsed = 0;
  state.dyingStage = 0;
  state.gameOver = false;
  mech.destroyed = false;
  state.pauseMenuOpen = false;
  state.settingsFromTitle = false;
  state.shake = 0;
  state.hitstop = 0;
  state.targetZoom = 1.0;
  setHudVisible(false);
  titleOverlay.classList.add('open');
  if (mapOverlay) mapOverlay.classList.remove('open');
  factionOverlay.classList.remove('open');
  unitOverlay.classList.remove('open');
  pauseOverlay.classList.remove('open');
  hangarUi.classList.remove('open');
  upgOverlay.classList.remove('open');
  if (_goUnlockTimer) { clearTimeout(_goUnlockTimer); _goUnlockTimer = null; }
  if (goActionsEl) goActionsEl.classList.remove('ready');
  goOverlay.classList.remove('open');
  syncTitleBestRecordUi();
}

function showMapSelect() {
  sfx.stopBgm();
  state.mode = 'map';
  state.paused = true;
  setHudVisible(false);
  titleOverlay.classList.remove('open');
  if (mapOverlay) mapOverlay.classList.add('open');
  factionOverlay.classList.remove('open');
  unitOverlay.classList.remove('open');
  hangarUi.classList.remove('open');
}

function showFactionSelect() {
  sfx.stopBgm();
  state.mode = 'faction';
  state.paused = true;
  setHudVisible(false);
  titleOverlay.classList.remove('open');
  if (mapOverlay) mapOverlay.classList.remove('open');
  factionOverlay.classList.add('open');
  unitOverlay.classList.remove('open');
  hangarUi.classList.remove('open');
}

function showUnitSelect(factionId) {
  sfx.playBgm(factionId);
  state.mode = 'unit';
  state.faction = factionId;
  state.paused = true;
  setHudVisible(false);
  titleOverlay.classList.remove('open');
  if (mapOverlay) mapOverlay.classList.remove('open');
  factionOverlay.classList.remove('open');
  unitOverlay.classList.add('open');
  hangarUi.classList.remove('open');

  const isZeon = factionId === 'zeon';
  unitSelectTitle.textContent = t('unit.header');
  unitGroupZeon.classList.toggle('hidden-group', !isZeon);
  unitGroupEfsf.classList.toggle('hidden-group', isZeon);
}

function openHangar() {
  state.mode = 'hangar';
  state.paused = true;
  state.shake = 0;
  state.hitstop = 0;
  state.targetZoom = window.innerWidth <= 920 || window.innerHeight <= 540 ? 2.25 : 2.65;
  state.hangarAngle = 1.32;
  state.hangarAutoSpin = true;
  state.hangarViewMode = 'spin';
  state.hangarAttackTimer = 0;
  state.hangarAction = 'idle';
  setHudVisible(false);
  titleOverlay.classList.remove('open');
  if (mapOverlay) mapOverlay.classList.remove('open');
  factionOverlay.classList.remove('open');
  unitOverlay.classList.remove('open');
  hangarUi.classList.add('open');
  syncHangarViewTabs();
  selectHangarUnit(state.hangarIdx);
}

function syncHangarViewTabs() {
  if (btnHangarFront) btnHangarFront.classList.toggle('active', !state.hangarAutoSpin && state.hangarViewMode === 'front');
  if (btnHangarBackView) btnHangarBackView.classList.toggle('active', !state.hangarAutoSpin && state.hangarViewMode === 'back');
  if (btnHangarSpin) {
    btnHangarSpin.classList.toggle('spin-on', state.hangarAutoSpin);
    btnHangarSpin.classList.toggle('active', false);
    btnHangarSpin.textContent = t('hangar.spin_tab', { val: state.hangarAutoSpin ? 'ON' : 'OFF' });
  }
}

function renderHangarStats(unitId) {
  if (!hangarStatsEl) return;
  const u = PLAYABLE_UNITS[unitId];
  if (!u) {
    hangarStatsEl.innerHTML = '';
    hangarStatsEl.style.display = 'none';
    return;
  }
  hangarStatsEl.style.display = 'flex';
  const ap = u.baseAp || 900;
  const spd = u.speed || 1.0;
  const apScore = Math.max(2, Math.min(10, Math.round((ap - 620) / 95)));
  const spdScore = Math.max(2, Math.min(10, Math.round((spd - 0.72) / 0.085)));
  const tierScore = u.tier === 'A' ? 10 : (u.tier === 'B' ? 8 : 6);
  const tierLabel = u.tier === 'A' ? t('hangar.tier.A') : (u.tier === 'B' ? t('hangar.tier.B') : t('hangar.tier.C'));
  const makeRow = (lbl, val, filled, col) => {
    let segs = '';
    for (let i = 0; i < 10; i++) {
      segs += `<span class="hangar-stat-seg" style="${i < filled ? `background:${col};` : ''}"></span>`;
    }
    return `<div class="hangar-stat-row"><span class="hangar-stat-lbl">${lbl}</span><span class="hangar-stat-segs">${segs}</span><span class="hangar-stat-val">${val}</span></div>`;
  };
  hangarStatsEl.innerHTML =
    makeRow(t('hangar.stat.ap'), `${ap}`, apScore, '#52e8a8') +
    makeRow(t('hangar.stat.spd'), `${spd.toFixed(2)}×`, spdScore, '#68e0ff') +
    makeRow(t('hangar.stat.tier'), tierLabel, tierScore, '#ffce4e');
}

let _lastHangarUiMs = 0;
function updateHangarDemoUi(force = false) {
  const now = performance.now();
  if (!force && now - _lastHangarUiMs < 70) return;
  _lastHangarUiMs = now;
  const playing = state.hangarAttackTimer > 0 && state.hangarAction === 'attack';
  if (hangarDemoBadgeEl) {
    if (playing) {
      const item = HANGAR_CATALOG[state.hangarIdx];
      const wList = item ? (HANGAR_WEAPONS[item.id] || []) : [];
      const wObj = wList.find((w) => w.key === state.hangarWeapon);
      hangarDemoBadgeEl.textContent = `▶ ${wObj ? t(wObj.labelKey || wObj.label) : ''} (${state.hangarAttackTimer.toFixed(1)}s)`;
      hangarDemoBadgeEl.classList.add('active');
    } else {
      hangarDemoBadgeEl.classList.remove('active');
    }
  }
  const activeBtn = hangarWeaponListEl?.querySelector('.hangar-wep-btn.playing');
  if (activeBtn) {
    const playEl = activeBtn.querySelector('.hangar-wep-play');
    const barEl = activeBtn.querySelector('.hangar-wep-bar');
    if (playing) {
      if (playEl) playEl.textContent = `▶ ${state.hangarAttackTimer.toFixed(1)}s`;
      if (barEl) barEl.style.width = `${Math.max(0, Math.min(100, (state.hangarAttackTimer / 3.0) * 100))}%`;
    }
  }
}

function renderHangarSelectors() {
  const item = HANGAR_CATALOG[state.hangarIdx];
  if (!item) return;
  hangarWeaponListEl.innerHTML = '';
  hangarActionListEl.innerHTML = '';

  const isHeroMs = !!HANGAR_WEAPONS[item.id];
  if (!item.hasPoses) {
    hangarWeaponRowEl.style.display = 'none';
    hangarActionRowEl.style.display = 'none';
    hangarVehicleNoteEl.style.display = 'block';
    updateHangarDemoUi();
    return;
  }

  hangarVehicleNoteEl.style.display = 'none';

  // Articulated Hero MS: Clickable 3-Second Auto-Play Weapon Cards + Compact Basic Pose Row!
  if (isHeroMs) {
    const weapons = HANGAR_WEAPONS[item.id];
    if (!weapons.some((w) => w.key === state.hangarWeapon)) {
      state.hangarWeapon = weapons[0].key;
    }
    hangarWeaponRowEl.style.display = 'block';
    hangarActionRowEl.style.display = item.hideBasicPoses ? 'none' : 'flex';
    hangarWeaponLabelEl.textContent = t('hangar.sec.weapons');

    const slotTags = ['[1]', '[2]', '[3]', '[4]', '[5]'];
    weapons.forEach((w, wi) => {
      const isSelected = state.hangarWeapon === w.key;
      const isPlaying = isSelected && state.hangarAction === 'attack' && state.hangarAttackTimer > 0;
      const b = document.createElement('button');
      b.className = 'hangar-wep-btn' + (isPlaying ? ' playing' : (isSelected ? ' selected' : ''));
      b.innerHTML = `
        <div class="hangar-wep-top">
          <span>${slotTags[wi] || '[W]'}</span>
          <span class="hangar-wep-play">${isPlaying ? `▶ ${state.hangarAttackTimer.toFixed(1)}s` : '▶ 3s'}</span>
        </div>
        <div class="hangar-wep-name">${t(w.labelKey || w.label)}</div>
        <div class="hangar-wep-bar" style="width:${isPlaying ? Math.round((state.hangarAttackTimer / 3.0) * 100) : 0}%"></div>
      `;
      b.addEventListener('click', () => {
        state.hangarWeapon = w.key;
        state.hangarAction = 'attack';
        state.hangarAttackTimer = 3.0;
        state.hangarAttackStart = state.time;
        hangarShotCd = 0.05;
        hangarVulcanCd = 0.05;
        hangarVulcanStep = 0;
        hangarBeamSfxPlayed = false;
        sfx.playHitClank();
        renderHangarSelectors();
      });
      hangarWeaponListEl.appendChild(b);
    });

    const actions = [
      { key: 'idle', label: t('hangar.act.idle') },
      { key: 'walk', label: t('hangar.act.walk') },
      { key: 'dash', label: t('hangar.act.dash') },
      { key: 'air',  label: t('hangar.act.air') },
    ];
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.className = 'hangar-pose-btn' + (state.hangarAction === a.key ? ' active' : '');
      b.textContent = a.label;
      b.addEventListener('click', () => {
        state.hangarAttackTimer = 0;
        state.hangarAction = a.key;
        renderHangarSelectors();
      });
      hangarActionListEl.appendChild(b);
    });
    updateHangarDemoUi();
    return;
  }
}

function selectHangarUnit(idx) {
  state.hangarIdx = idx;
  state.hangarPose = 0;
  state.hangarAttackTimer = 0;
  hangarShots = [];
  hangarShotCd = 0;
  hangarVulcanCd = 0;
  hangarVulcanStep = 0;
  hangarBeamSfxPlayed = false;
  hangarMuzzlePos.valid = false;
  const item = HANGAR_CATALOG[idx];
  const weapons = HANGAR_WEAPONS[item.id];
  state.hangarWeapon = weapons ? weapons[0].key : 'rifle';
  state.hangarAction = 'idle';
  const compactH = window.innerWidth <= 920 || window.innerHeight <= 540;
  const baseZ = item.hangarZoom || (compactH ? 2.25 : 2.65);
  state.targetZoom = compactH && item.hangarZoom ? Math.max(1.2, item.hangarZoom * 0.85) : baseZ;
  const isEfsf = item.faction.includes('EARTH FEDERATION');
  hangarFactionEl.textContent = isEfsf ? t('hangar.fac.efsf') : t('hangar.fac.zeon');
  hangarFactionEl.classList.toggle('efsf', isEfsf);
  hangarNameEl.textContent = t(`hc.${item.id}.name`);
  hangarRoleEl.textContent = t(`hc.${item.id}.role`);
  hangarDescEl.textContent = t(`hc.${item.id}.desc`);
  renderHangarStats(item.id);
  renderHangarSelectors();
  const url = getPortraitDataUrl(item.portrait);
  if (url) hangarPortraitImg.src = url;
  // Rebuild Right-Column Categorized Unit Roster: MS / Warships / MA (Ball, Oggo & Support)!
  hangarTabsEl.innerHTML = '';
  const groups = [
    { key: 'ms',   labelKey: 'hangar.cat.ms',   cls: '',     match: (u) => !u.isShip && !u.isSpaceUnit && u.hasPoses },
    { key: 'ship', labelKey: 'hangar.cat.ship', cls: 'ship', match: (u) => !!u.isShip },
    { key: 'ma',   labelKey: 'hangar.cat.ma',   cls: 'ma',   match: (u) => (!u.isShip && u.isSpaceUnit) || !u.hasPoses },
  ];
  groups.forEach((g) => {
    const sec = document.createElement('div');
    sec.className = 'hangar-cat-group';
    const title = document.createElement('div');
    title.className = `hangar-cat-title ${g.cls}`;
    title.textContent = t(g.labelKey);
    const grid = document.createElement('div');
    grid.className = 'hangar-cat-grid';
    const items = HANGAR_CATALOG
      .map((u, i) => ({ u, i }))
      .filter(({ u }) => g.match(u))
      .sort((a, b) => (b.u.isSpaceUnit ? 1 : 0) - (a.u.isSpaceUnit ? 1 : 0));
    items.forEach(({ u, i }) => {
      const b = document.createElement('button');
      const uIsZeon = u.faction.includes('ZEON');
      const cls = u.isShip ? 'ship' : (!u.hasPoses ? 'veh' : (uIsZeon ? 'zeon' : 'efsf'));
      b.className = `hangar-thumb-btn ${cls}` + (i === idx ? ' active' : '');
      b.title = t(`hc.${u.id}.name`);
      const img = document.createElement('img');
      const thumbUrl = getPortraitDataUrl(u.portrait);
      if (thumbUrl) img.src = thumbUrl;
      img.alt = u.name;
      b.appendChild(img);
      b.addEventListener('click', () => selectHangarUnit(i));
      grid.appendChild(b);
    });
    sec.appendChild(title);
    sec.appendChild(grid);
    hangarTabsEl.appendChild(sec);
  });
  scheduleFitOverlays();
}

function startGameWithFaction(factionId, unitId = null) {
  const resolvedUnitId = unitId || (factionId === 'efsf' ? 'gm' : 'zaku');
  const unit = PLAYABLE_UNITS[resolvedUnitId] || PLAYABLE_UNITS.zaku;
  state.faction = unit.faction;
  state.unitId = unit.id;
  state.mode = 'playing';
  state.targetZoom = getPreferredBattleZoom();
  state.zoom = state.targetZoom;
  try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch {}
  btnZoom.textContent = t('set.zoom_btn', { val: state.targetZoom.toFixed(1) });
  btnZoom.classList.toggle('active', Math.abs(state.targetZoom - getDefaultZoom()) > 0.05);

  const fac = FACTIONS[state.faction];
  const wl = getLocalizedWeaponLabel(unit);
  topLeftEl.style.borderLeftColor = unit.accent;
  hudUnitTitle.textContent = getLocalizedUnitName(unit.id);
  hudUnitTitle.style.color = unit.titleColor;
  hudUnitSub.textContent = `${t(`fac.${state.faction}`)} · FHD 1920×1080`;
  const slot3Hint = unit.hasSpecialWeapons ? `&nbsp; <kbd>3</kbd> ${t('upg.tag.weapon')}` : '';
  hudKeys1.innerHTML = `<kbd>1</kbd> ${wl.rifle} (<kbd>R</kbd>) &nbsp; <kbd>2</kbd> ${wl.melee} ${slot3Hint} &nbsp; <kbd>RMB</kbd> ${unit.vulcan ? t('wpn.vulcan') + ' ∞' : t('wpn.missiles')}`;
  refreshActivePortraitDom();

  titleOverlay.classList.remove('open');
  if (mapOverlay) mapOverlay.classList.remove('open');
  factionOverlay.classList.remove('open');
  unitOverlay.classList.remove('open');
  pauseOverlay.classList.remove('open');
  hangarUi.classList.remove('open');
  state.pauseMenuOpen = false;
  setHudVisible(true);

  resetRun();
  sfx.playSortie();
}

function getLocalizedUnitName(unitId) {
  const keyMap = { zaku: 'zaku', gouf: 'gouf', char: 'char', dom: 'dom', kampfer: 'kampfer', gm: 'gm', gundam: 'gundam', ref_gm79: 'gm79', ref_rx78: 'rx78', guncannon: 'guncannon' };
  const k = keyMap[unitId];
  return k ? t(`unit.${k}.name`) : unitId;
}

function getLocalizedWeaponLabel(unit) {
  const rMap = {
    '120mm MG': 'wpn.120mg',
    '100mm MG': 'wpn.100mg',
    '75mm 格林機砲': 'wpn.gatling',
    '光束噴槍': 'wpn.spray',
    '光束步槍': 'wpn.beam_rifle',
    '巨人火箭筒': 'wpn.giant_bazooka',
    '霰彈槍': 'wpn.shotgun',
  };
  const mMap = {
    '電熱斧三連斬': 'wpn.heat_hawk',
    '電熱軍刀三連斬': 'wpn.heat_sword',
    '光束劍三連斬': 'wpn.beam_saber',
    '重拳三連擊': 'wpn.fist',
  };
  return {
    rifle: t(rMap[unit.rifleLabel] || unit.rifleLabel),
    melee: t(mMap[unit.meleeLabel] || unit.meleeLabel),
  };
}

function getLocalizedHeavy(factionId, which) {
  if (factionId === 'zeon') {
    return which === 'A'
      ? { key: 'bazooka', name: t('wpn.zaku_bazooka'), short: t('wpn.zaku_bazooka_short'), ammo: 6, desc: t('wpn.zaku_bazooka_desc') }
      : { key: 'asr', name: t('wpn.zaku_asr'), short: t('wpn.zaku_asr_short'), ammo: 5, desc: t('wpn.zaku_asr_desc') };
  }
  return which === 'A'
    ? { key: 'bazooka', name: t('wpn.efsf_bazooka'), short: t('wpn.efsf_bazooka_short'), ammo: 6, desc: t('wpn.efsf_bazooka_desc') }
    : { key: 'asr', name: t('wpn.efsf_cannon'), short: t('wpn.efsf_cannon_short'), ammo: 5, desc: t('wpn.efsf_cannon_desc') };
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  // Update simplified unit card weapon descriptions
  const unitKeys = ['zaku', 'gouf', 'char', 'dom', 'kampfer', 'gm', 'gundam', 'gm79', 'rx78', 'guncannon'];
  for (const k of unitKeys) {
    const el = document.getElementById(`desc-${k}`);
    if (el) {
      el.innerHTML = `• ${t('unit.weapons_prefix')}${t(`unit.${k}.weapons`)}<br/>• ${t('unit.airdrop_prefix')}${t(`unit.${k}.airdrop`)}`;
    }
  }

  // Update Language toggle button active state
  const curLang = getLang();
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === curLang);
  });

  // Update Settings buttons
  if (btnTouchMode) {
    btnTouchMode.textContent = t(`set.touch.${state.touchMode}`);
    btnTouchMode.classList.toggle('active', state.touchMode === 'on');
  }
  syncAimModeUi();
  if (btnZoom) {
    const shownZoom = state.mode === 'playing' ? state.targetZoom : getPreferredBattleZoom();
    btnZoom.textContent = t('set.zoom_btn', { val: shownZoom.toFixed(1) });
    btnZoom.classList.toggle('active', Math.abs(shownZoom - getDefaultZoom()) > 0.05);
  }
  if (btnLight) btnLight.textContent = `[G] ${t(`light.${state.lightPresetIdx}`)}`;
  if (btnMute) {
    btnMute.textContent = t('set.mute_btn', { val: sfx.muted ? 'OFF' : 'ON' });
    btnMute.classList.toggle('active', sfx.muted);
  }
  syncTitleBestRecordUi();
  syncFullscreenUi();
  syncTouchUiVisibility();

  // Update Pause header & back button
  if (pauseOverlay.classList.contains('open')) {
    showPausePanel(state.pauseSubPanel);
  } else {
    pauseHeader.textContent = t('pause.header.main');
  }

  // Update Hangar view tabs & selectors
  syncHangarViewTabs();
  if (btnHangarRig) btnHangarRig.textContent = t(`hangar.rig.${state.hangarRigMode}`);
  if (state.mode === 'hangar') {
    selectHangarUnit(state.hangarIdx);
  }

  // Update Controls loadout hint when playing
  if (state.mode === 'playing') {
    const unit = getActiveUnit();
    const wl = getLocalizedWeaponLabel(unit);
    const slot3Hint = unit.hasSpecialWeapons ? `&nbsp; <kbd>3</kbd> ${t('upg.tag.weapon')}` : '';
    hudKeys1.innerHTML = `<kbd>1</kbd> ${wl.rifle} (<kbd>R</kbd>) &nbsp; <kbd>2</kbd> ${wl.melee} ${slot3Hint} &nbsp; <kbd>RMB</kbd> ${unit.vulcan ? t('wpn.vulcan') + ' ∞' : t('wpn.missiles')}`;
  }
}

document.getElementById('btn-pause-resume').addEventListener('click', () => { sfx.unlock(); closePauseMenu(); });
document.getElementById('btn-pause-restart').addEventListener('click', () => { sfx.unlock(); closePauseMenu(); resetRun(); });
document.getElementById('btn-pause-controls').addEventListener('click', () => { sfx.unlock(); showPausePanel('controls'); });
document.getElementById('btn-pause-settings').addEventListener('click', () => { sfx.unlock(); showPausePanel('settings'); });
document.getElementById('btn-pause-menu').addEventListener('click', () => { sfx.unlock(); showTitleMenu(); });
document.getElementById('btn-pause-ctrl-back').addEventListener('click', () => { sfx.unlock(); showPausePanel('main'); });
document.getElementById('btn-pause-set-back').addEventListener('click', () => {
  sfx.unlock();
  if (state.settingsFromTitle) closePauseMenu();
  else showPausePanel('main');
});
const btnOpenGpConfig = document.getElementById('btn-open-gp-config');
if (btnOpenGpConfig) btnOpenGpConfig.addEventListener('click', () => { sfx.unlock(); showPausePanel('gamepad'); });
const btnPauseGpBack = document.getElementById('btn-pause-gp-back');
if (btnPauseGpBack) btnPauseGpBack.addEventListener('click', () => { sfx.unlock(); showPausePanel('settings'); });
const btnGpReset = document.getElementById('btn-gp-reset');
if (btnGpReset) btnGpReset.addEventListener('click', () => { sfx.unlock(); resetGamepadMap(); });

document.querySelectorAll('[data-lang]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.unlock();
    setLang(btn.getAttribute('data-lang'));
    applyI18n();
  });
});

function isFullscreenActive() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}
function syncFullscreenUi() {
  if (!btnFullscreen) return;
  const on = isFullscreenActive();
  btnFullscreen.textContent = t('set.fullscreen_btn', { val: on ? 'ON' : 'OFF' });
  btnFullscreen.classList.toggle('active', on);
}
function enterFullscreenSafe() {
  try {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req && !isFullscreenActive()) {
      const p = req.call(el, { navigationUI: 'hide' });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch {}
}
function toggleFullscreen() {
  try {
    if (isFullscreenActive()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) { const p = ex.call(document); if (p && typeof p.catch === 'function') p.catch(() => {}); }
    } else {
      enterFullscreenSafe();
    }
  } catch {}
}
document.addEventListener('fullscreenchange', () => { syncFullscreenUi(); resizeViewports(); });
document.addEventListener('webkitfullscreenchange', () => { syncFullscreenUi(); resizeViewports(); });
if (btnFullscreen) btnFullscreen.addEventListener('click', () => { sfx.unlock(); toggleFullscreen(); });

document.getElementById('btn-start-play').addEventListener('click', () => {
  sfx.unlock();
  if (IS_MOBILE_DEVICE) enterFullscreenSafe();
  showMapSelect();
});
document.getElementById('btn-map-back')?.addEventListener('click', showTitleMenu);
document.getElementById('choose-map-ruins')?.addEventListener('click', () => { sfx.unlock(); state.mapId = 'ruins'; showFactionSelect(); });
document.getElementById('choose-map-abaoaqu')?.addEventListener('click', () => { sfx.unlock(); state.mapId = 'abaoaqu'; showFactionSelect(); });
document.getElementById('btn-open-settings').addEventListener('click', () => { sfx.unlock(); openTitleSettings(); });
document.getElementById('btn-open-hangar').addEventListener('click', () => { sfx.unlock(); openHangar(); });
document.getElementById('btn-faction-back').addEventListener('click', showMapSelect);
document.getElementById('choose-faction-efsf').addEventListener('click', () => { sfx.unlock(); showUnitSelect('efsf'); });
document.getElementById('choose-faction-zeon').addEventListener('click', () => { sfx.unlock(); showUnitSelect('zeon'); });
document.getElementById('btn-unit-back').addEventListener('click', () => { sfx.unlock(); showFactionSelect(); });
for(const unit of Object.values(PLAYABLE_UNITS)){
  const key=({zaku:'zeon',gm:'efsf'})[unit.id] ?? unit.portraitKey;
  const card=document.getElementById('pick-'+key);
  card.addEventListener('click',()=>{sfx.unlock();startGameWithFaction(unit.faction,unit.id);});
}
document.getElementById('btn-hangar-back').addEventListener('click', showTitleMenu);
if (btnHangarFront) {
  btnHangarFront.addEventListener('click', () => {
    state.hangarAutoSpin = false;
    state.hangarViewMode = 'front';
    state.hangarAngle = 1.32;
    syncHangarViewTabs();
  });
}
if (btnHangarBackView) {
  btnHangarBackView.addEventListener('click', () => {
    state.hangarAutoSpin = false;
    state.hangarViewMode = 'back';
    state.hangarAngle = 1.32 + Math.PI;
    syncHangarViewTabs();
  });
}
if (btnHangarSpin) {
  btnHangarSpin.addEventListener('click', () => {
    state.hangarAutoSpin = !state.hangarAutoSpin;
    state.hangarViewMode = state.hangarAutoSpin ? 'spin' : 'front';
    syncHangarViewTabs();
  });
}
if (btnHangarRig) {
  btnHangarRig.addEventListener('click', () => {
    state.hangarRigMode = (state.hangarRigMode + 1) % 3;
    if (state.hangarRigMode !== 2) state.hangarPose = 0;
    renderHangarSelectors();
    btnHangarRig.textContent = t(`hangar.rig.${state.hangarRigMode}`);
    btnHangarRig.classList.toggle('active', state.hangarRigMode > 0);
    if (hangarRigLegend) hangarRigLegend.style.display = state.hangarRigMode === 2 ? 'block' : 'none';
  });
}

// ======================== ENEMY & BOSS FACTORY ========================
function createEnemyMs(msType, x, y, z = 0, wave = 1, perched = false) {
  const diff = getDifficultyMult(wave);
  const hp = Math.round((400 + (wave - 1) * 70) * (0.58 + 0.42 * diff));
  const a = Math.atan2(mech.y - y, mech.x - x);
  return {
    id: nextEntityId++,
    type: msType, // 'gm', 'ref_gm79', or 'zaku'
    label: msType === 'ref_gm79' ? 'RGM-79 GM' : (msType === 'gm' ? 'RGM-79[G]' : (isSpaceMap() ? 'MS-06F' : 'MS-06J')),
    isEnemy: true,
    isMs: true,
    x, y, z, vx: 0, vy: 0,
    perched,
    hp, maxHp: hp,
    radius: 13, height: 42,
    legYaw: a, aimYaw: a,
    stride: Math.random() * 6.28,
    footImpact: 0, lastStepIndex: 0,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    strafeTimer: 1.0 + Math.random() * 1.4,
    fireCd: 1.1 + Math.random() * 1.1,
    burstLeft: 0, burstCd: 0,
    evadeCd: 1.5 + Math.random() * 1.5,
    evadeTimer: 0,
    smokeCd: 0,
    hitFlash: 0,
    hitstunTimer: 0, paralysisTimer: 0, armorBreakTimer: 0,
    meleeHitChain: 0, meleeChainWindow: 0, stunImmuneTimer: 0, statusVfxTimer: 0,
  };
}

function createEnemyTank(tankType, x, y, wave = 1) {
  const diff = getDifficultyMult(wave);
  const isPod = tankType === 'ball' || tankType === 'oggo';
  // Fire-support units (Ball, Oggo, Type-61, Magella): ~45% of regular mook MS HP!
  const hp = Math.round((165 + (wave - 1) * 28) * (0.58 + 0.42 * diff));
  const a = Math.atan2(mech.y - y, mech.x - x);
  const labelMap = { type61: 'M61A5 TYPE-61', magella: 'HT-01B MAGELLA', ball: 'RB-79 BALL', oggo: 'MP-02A OGGO' };
  return {
    id: nextEntityId++,
    type: tankType, // 'type61' | 'magella' | 'ball' | 'oggo'
    label: labelMap[tankType] || tankType.toUpperCase(),
    isEnemy: true,
    isTank: true,
    isSpacePod: isPod,
    skirt: Math.random() < 0.55,
    x, y, z: isPod ? 12 : 0, vx: 0, vy: 0,
    bobPhase: Math.random() * Math.PI * 2,
    hp, maxHp: hp,
    radius: isPod ? 11 : 12, height: isPod ? 14 : 12,
    hullYaw: a, turretYaw: a,
    flankSign: Math.random() < 0.5 ? 1 : -1,
    fireCd: 1.5 + Math.random() * 1.3,
    mgCd: 1.0 + Math.random() * 0.6,
    smokeCd: 0,
    hitFlash: 0,
    hitstunTimer: 0, paralysisTimer: 0, armorBreakTimer: 0,
    meleeHitChain: 0, meleeChainWindow: 0, stunImmuneTimer: 0, statusVfxTimer: 0,
  };
}

const BOSS_META = {
  boss_gundam:    { labelKey: 'unit.gundam.name',    portraitKey: 'gundam',    hpMult: 1.00, spd: 86 },
  boss_guncannon: { labelKey: 'unit.guncannon.name', portraitKey: 'guncannon', hpMult: 1.12, spd: 72 },
  boss_gouf:      { labelKey: 'unit.gouf.name',      portraitKey: 'gouf',      hpMult: 1.00, spd: 90 },
  boss_dom:       { labelKey: 'unit.dom.name',       portraitKey: 'dom',       hpMult: 1.05, spd: 102, hoverGlide: true },
  boss_kampfer:   { labelKey: 'unit.kampfer.name',   portraitKey: 'kampfer',   hpMult: 0.78, spd: 116, hoverGlide: true },
  boss_ref_rx78:  { labelKey: 'unit.rx78.name',      portraitKey: 'rx78',      hpMult: 1.00, spd: 106, isMegaBoss: true },
  boss_char:      { labelKey: 'unit.char.name',      portraitKey: 'char',      hpMult: 1.00, spd: 120, isMegaBoss: true },
};

function getLivingBosses() {
  state.activeBosses = state.activeBosses.filter((b) => b && b.hp > 0);
  // Keep Mega-Boss first so primary boss reference & top HUD slot always highlight A-tier ace!
  state.activeBosses.sort((a, b) => (b.isMegaBoss ? 1 : 0) - (a.isMegaBoss ? 1 : 0));
  state.activeBoss = state.activeBosses[0] || null;
  return state.activeBosses;
}

function pickRandomBTierBossTypes(faction, count) {
  const pool = isSpaceMap()
    ? (faction === 'zeon' ? ['boss_guncannon'] : ['boss_dom', 'boss_kampfer'])
    : (faction === 'zeon' ? ['boss_gundam', 'boss_guncannon'] : ['boss_gouf', 'boss_dom', 'boss_kampfer']);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(i < shuffled.length ? shuffled[i] : pool[Math.floor(Math.random() * pool.length)]);
  }
  return out;
}

function createBossUnit(bossType, wave, sx, sy, squadHpScale, encounterNum = 0, bossEncTotal = 1) {
  const meta = BOSS_META[bossType] || BOSS_META.boss_gundam;
  const isMegaBoss = !!meta.isMegaBoss;
  const diff = getDifficultyMult(wave);
  const activeTier = getActiveUnit().tier;
  const tierBase = activeTier === 'A' ? 1.32 : (activeTier === 'B' ? 1.14 : 1.0);
  const tierScale = (0.66 + 0.34 * diff) * tierBase;
  const encBoost = Math.pow(1.09, Math.max(0, bossEncTotal - 1));
  const baseHp = isMegaBoss
    ? ((bossType === 'boss_ref_rx78' ? 3450 : 3300) + Math.max(0, wave - 2) * 360) * tierScale * encBoost
    : (2050 + Math.max(0, wave - 2) * 260) * tierScale * encBoost * (meta.hpMult || 1.0) * squadHpScale;
  const hp = Math.round(baseHp);
  // Progressive Ranged Armor vs Weapon 1 starting Boss #3 (bypassed 100% by Melee & Weapon 3!)
  const rangedArmorPct = bossEncTotal >= 9
    ? Math.min(0.45, 0.35 + Math.floor((bossEncTotal - 6) / 3) * 0.05)
    : (bossEncTotal >= 6 ? 0.32 : (bossEncTotal >= 4 ? 0.24 : (bossEncTotal >= 3 ? 0.16 : 0)));
  const a = Math.atan2(mech.y - sy, mech.x - sx);

  return {
    id: nextEntityId++,
    type: bossType,
    label: t(meta.labelKey),
    portraitKey: meta.portraitKey,
    hoverGlide: !!meta.hoverGlide,
    bossSpd: meta.spd || 86,
    isEnemy: true,
    isBoss: true,
    isMegaBoss,
    bossEncNum: bossEncTotal,
    rangedArmorPct,
    armorBreakTimer: 0,
    encounterNum: isMegaBoss ? encounterNum : 0,
    damagedDialogShown: false,
    isMs: true,
    x: sx, y: sy, z: 0, vx: 0, vy: 0,
    hp, maxHp: hp,
    radius: 16, height: 45,
    legYaw: a, aimYaw: a,
    stride: 0,
    footImpact: 0, lastStepIndex: 0,
    strafeDir: Math.random() < 0.5 ? 1 : -1, strafeTimer: 1.1,
    fireCd: 1.1 + Math.random() * 0.5, burstLeft: 0, burstCd: 0,
    heavyCd: isMegaBoss ? 2.6 : (3.0 + Math.random() * 1.1),
    whipCd: 4.5, whipTime: 0,
    slashTime: 0, slashDur: 0.56, slashHitDone: false,
    gatlingRecoil: 0,
    muzzlePos: { x: sx, y: sy, z: 22 },
    evadeCd: isMegaBoss ? 1.25 : (bossType === 'boss_kampfer' ? 1.2 : 1.8),
    evadeTimer: 0,
    smokeCd: 0, hitFlash: 0,
    hitstunTimer: 0, paralysisTimer: 0,
    meleeHitChain: 0, meleeChainWindow: 0, stunImmuneTimer: 0, statusVfxTimer: 0,
  };
}

function spawnFactionBoss(wave) {
  state.bossEncounterCount++;
  const enc = state.bossEncounterCount; // 1, 2, 3, 4, 5, 6, 7, 8, 9, ...
  const isMegaWave = (enc % 3 === 0);
  const spawnList = [];

  if (isMegaWave) {
    state.normalBossesDefeated = 0;
    state.megaBossEncounters++;
    const megaType = state.faction === 'zeon' ? 'boss_ref_rx78' : 'boss_char';
    spawnList.push(megaType);
    // Boss #3 -> A only; Boss #6 -> A + 1x B; Boss #9 -> A + 2x B; ...
    const escortCount = Math.max(0, Math.floor(enc / 3) - 1);
    if (escortCount > 0) {
      spawnList.push(...pickRandomBTierBossTypes(state.faction, escortCount));
    }
  } else {
    // Boss #1 -> Space: Guncannon/Dom | Earth: Ground Gundam/Gouf Custom; #2 -> 1x Random B; #4-5 -> 2x Random B...
    const bCount = 1 + Math.floor(enc / 3);
    if (enc === 1) {
      spawnList.push(isSpaceMap()
        ? (state.faction === 'zeon' ? 'boss_guncannon' : 'boss_dom')
        : (state.faction === 'zeon' ? 'boss_gundam' : 'boss_gouf'));
    } else {
      spawnList.push(...pickRandomBTierBossTypes(state.faction, bCount));
    }
  }

  const gate = SPAWN_GATES[0]; // Dramatic north avenue entry!
  const total = spawnList.length;
  const bScale = total >= 3 ? 0.72 : (total === 2 ? 0.84 : 1.0);
  let megaBossRef = null;
  const spawned = [];

  for (let i = 0; i < total; i++) {
    const spreadX = (i - (total - 1) * 0.5) * 86 + (Math.random() - 0.5) * 18;
    let sx = clamp(MAP_CX + spreadX, 240, WORLD_W - 240);
    let sy = gate.y + 30 + (i % 2) * 18;
    // In A Baoa Qu Space Mega-Boss waves: Boss enters from flank paired with White Base!
    if (isMegaWave && isSpaceMap() && i === 0) {
      if (state.faction === 'zeon') { sx = 280; sy = 430; }
      else { sx = WORLD_W - 280; sy = 340; }
    }
    const boss = createBossUnit(spawnList[i], wave, sx, sy, bScale, state.megaBossEncounters, enc);
    destructibles.push(boss);
    state.activeBosses.push(boss);
    spawned.push(boss);
    if (boss.isMegaBoss) megaBossRef = boss;
    addWindShockwave(sx, sy, boss.isMegaBoss ? 160 : 120, boss.isMegaBoss ? 2.2 : 1.7, 280);
  }

  // Space Mega-Boss Special Event: SCV-70 White Base enters from the flank!
  if (isMegaWave && isSpaceMap()) {
    spawnWhiteBaseBossEvent(wave);
  }

  getLivingBosses();
  state.waveBannerTimer = 3.5;
  if (megaBossRef) {
    const esc = total - 1;
    const title = esc > 0 ? `${megaBossRef.label} (+${esc}× B-ACE)` : megaBossRef.label;
    state.waveBannerText = t('banner.megaboss_in', { boss: title });
  } else {
    const names = spawned.map((b) => b.label).join(' & ');
    state.waveBannerText = t('banner.boss_in', { boss: names });
  }
  sfx.playBossWarning();
  if (megaBossRef) {
    triggerMegaBossComms(megaBossRef, 'intro');
  }
}

function spawnReinforcementUnit() {
  const candidates = SPAWN_GATES.filter((g) => Math.hypot(g.x - mech.x, g.y - mech.y) > 190);
  const gate = candidates.length > 0
    ? candidates[Math.floor(Math.random() * candidates.length)]
    : SPAWN_GATES[Math.floor(Math.random() * SPAWN_GATES.length)];

  const sx = clamp(gate.x + (Math.random() - 0.5) * gate.jitterX, 195, WORLD_W - 195);
  const sy = clamp(gate.y + (Math.random() - 0.5) * gate.jitterY, 195, WORLD_H - 195);

  const msType = state.faction === 'zeon' ? (isSpaceMap() ? 'ref_gm79' : 'gm') : 'zaku';
  const tankType = getActiveMap().enemySupport[state.faction] || (state.faction === 'zeon' ? 'type61' : 'magella');
  const msChance = clamp(0.56 + state.wave * 0.04, 0.56, 0.72);
  const unit = Math.random() < msChance
    ? createEnemyMs(msType, sx, sy, isSpaceMap() ? 12 : 0, state.wave, false)
    : createEnemyTank(tankType, sx, sy, state.wave);

  destructibles.push(unit);
  addParticle({
    x: sx, y: sy, z: 6, vx: 0, vy: 0, vz: 18,
    size: 16, growRate: 14, sprite: 22, age: 0, life: 0.4,
    r: 0.9, g: 0.85, b: 0.75, alpha: 0.7,
  });
}

function resetRun() {
  upgOverlay.classList.remove('open');
  if (_goUnlockTimer) { clearTimeout(_goUnlockTimer); _goUnlockTimer = null; }
  if (goActionsEl) goActionsEl.classList.remove('ready');
  goOverlay.classList.remove('open');
  if (state.mode === 'playing') sfx.playBgm(state.faction);

  state.paused = false;
  state.upgradePending = false;
  state.waveClearing = false;
  state.upgradeChoosing = false;
  state.upgradeTimer = 0;
  state.dying = false;
  state.dyingElapsed = 0;
  state.dyingStage = 0;
  state.gameOver = false;
  mech.destroyed = false;
  state.targetZoom = getPreferredBattleZoom();
  state.shake = 0;
  state.hitstop = 0;
  state.countdownTimer = 3.0;
  state.goFlashTimer = 0;
  state.keys.clear();
  clearTouchInputs();
  state.autoFireMg = false;
  state.mouseDownL = false;
  state.mouseDownR = false;
  syncTouchUiVisibility();
  state.wave = 1;
  state.waveKills = 0;
  state.waveQuota = 5; // Crisp pace -> Boss arrives right at Wave 2!
  state.totalKills = 0;
  state.normalBossesDefeated = 0;
  state.bossEncounterCount = 0;
  state.megaBossEncounters = 0;
  hideMegaBossComms();
  state.spawnTimer = 2.8;
  state.activeBoss = null;
  state.activeBosses = [];
  state.missileMarkers = [];
  state.bonusBuffQueue = 0;
  state.bonusBuffActive = false;
  state.bonusBuffReason = '';
  state.bonusBuffTimer = 0;
  whiteBaseEvent = null;

  state.waveBannerTimer = 0;
  state.waveBannerText = '';

  const unit = getActiveUnit();
  const inSpace = isSpaceMap();
  // Safe South-Bottom Spawn: on Space map launch cleanly well ahead of our Friendly Flagship bow (zero ship overlap!)
  const spawnX = MAP_CX;
  const spawnY = inSpace ? 1095 : (WORLD_H - 255);
  Object.assign(mech, {
    x: spawnX, y: spawnY, z: inSpace ? 12 : 0, vx: 0, vy: 0, vz: 0,
    grounded: !inSpace,
    legYaw: -Math.PI * 0.5, aimYaw: -Math.PI * 0.5,
    stridePhase: 0, footImpact: 0, landingSquat: 0, lastStepIndex: -1,
    pitch:0,roll:0,qbTimer:0,qbCooldown:0,fireCooldown:0,
    ap: unit.baseAp, maxAp: unit.baseAp, hitFlash: 0, invulnTimer: 0,
    boost: 100, maxBoost: 100, overheated: false, boostRegenDelay: 0,
    weapon: 1, specialWeapon: null, specialAmmo: 0, specialMaxAmmo: 0, specialCooldown: 0, twinBazReloadTimer: 0,
    ammo: unit.baseAmmo, maxAmmo: unit.baseAmmo, reloadTimer: 0, reloadMult: 1.0,
    missileCooldown: 0, missileMaxCd: BASE_MISSILE_CD, whipCooldown: 0, whipMaxCd: BASE_WHIP_CD, whipTime: 0,
    vulcanCooldown:0, vulcanBurstTimer:0, vulcanSide:1, salvoTime:0, airBlend:0, dashBlend:0, reverse:1, recoilR:0,
    axeSwingTime: 0, axeComboStep: 0, axeCooldown: 0,
    meleeDashTimer: 0, meleeDashCooldown: 0, meleeDashTx: 0, meleeDashTy: 0, meleeDashStop: 16,
    hitstunTimer: 0, paralysisTimer: 0,
    meleeHitChain: 0, meleeChainWindow: 0, stunImmuneTimer: 0, statusVfxTimer: 0,
    mgDmgMult: 1.0, mgRateMult: 1.0, axeDmgMult: 1.0, axeRangeMult: 1.0, axeSpeedMult: 1.0, specialDmgMult: 1.0,
    missileCount: 6, missileCdMult: 1.0, boostRegenMult: 1.0, speedMult: 1.0, qbCdMult: 1.0,
  });
  mech.speedMult=unit.speed??1;
  mech.boost=mech.maxBoost=unit.boost??100;
  mech.boostRegenMult=unit.regen??1;
  mech.qbCdMult=unit.dashCd??1;
  if (unit.builtin3) {
    mech.specialWeapon = unit.builtin3.weapon;
    mech.specialAmmo = unit.builtin3.ammo;
    mech.specialMaxAmmo = unit.builtin3.ammo;
    mech.twinBazReloadTimer = 0;
  }
  mech.beamReady=0;
  state.beamClick=false;
  // Frame player clearly near the bottom of the screen looking North toward the battlefield
  state.camX = spawnX;
  state.camY = spawnY - 115;

  projectiles = [];
  activeWhips = [];
  particles = [];
  pickups = [];
  scorches = [];
  delayedBlasts = [];
  flashLights = [];
  windWaves = [];

  const msType = state.faction === 'zeon' ? (isSpaceMap() ? 'ref_gm79' : 'gm') : 'zaku';
  const tankType = getActiveMap().enemySupport[state.faction] || (state.faction === 'zeon' ? 'type61' : 'magella');

  // Initialize A Baoa Qu Opposing 3-Ship Battle Lines (1 Flagship + 2 Cruisers each, 2x size, Player Faction ALWAYS at Bottom!)
  spaceFleet = [];
  whiteBaseEvent = null;
  if (inSpace) {
    const playerSide = state.faction;
    const enemySide = playerSide === 'efsf' ? 'zeon' : 'efsf';
    const mkShip = (side, shipClass, homeX, homeY, yaw, phase) => {
      const shipId = side === 'efsf'
        ? (shipClass === 'flagship' ? 'ship_magellan' : 'ship_salamis')
        : (shipClass === 'flagship' ? 'ship_chibe' : 'ship_musai');
      const label = side === 'efsf'
        ? (shipClass === 'flagship' ? '麥哲倫級旗艦' : '薩拉米斯級巡洋艦')
        : (shipClass === 'flagship' ? '契貝級旗艦' : '姆賽級巡洋艦');
      const isFriendly = (side === playerSide);
      const baseHp = shipClass === 'flagship' ? 2700 : 1400;
      const maxHp = Math.round(baseHp * (isFriendly ? 1.35 : 1.0));
      return {
        id: nextEntityId++,
        shipId, type: shipId, side, shipClass, label,
        isWarship: true, isEnemy: false, isFriendly,
        x: homeX, y: homeY, z: 14, homeX, homeY, yaw,
        scale: shipClass === 'flagship' ? 2.95 : 2.65,
        phase, hp: maxHp, maxHp,
        radius: shipClass === 'flagship' ? 76 : 58, height: 64,
        hitFlash: 0, smokeCd: 0,
        fireCd: (isFriendly ? 5.2 : 4.2) + Math.random() * 4.2,
        shellCd: 3.5 + Math.random() * 3.5,
        patrolX: homeX, patrolY: homeY, patrolCd: 1.5 + Math.random() * 2.5,
        baseYaw: yaw,
        respawnDelay: shipClass === 'flagship' ? 30.0 : 15.0,
        respawnTimer: 0, entering: false,
      };
    };
    // Player Faction Battle Line at BOTTOM (higher Y = lower screen, facing UP -PI/2, clear behind player spawn!)
    spaceFleet.push(
      mkShip(playerSide, 'cruiser',  405, 1400, -Math.PI * 0.5, 0.4),
      mkShip(playerSide, 'flagship', 768, 1372, -Math.PI * 0.5, 1.5),
      mkShip(playerSide, 'cruiser', 1131, 1400, -Math.PI * 0.5, 2.7),
    );
    // Enemy Faction Battle Line at TOP (lower Y = upper screen, facing DOWN +PI/2!)
    spaceFleet.push(
      mkShip(enemySide, 'cruiser',  405, 140, Math.PI * 0.5, 0.9),
      mkShip(enemySide, 'flagship', 768, 168, Math.PI * 0.5, 2.1),
      mkShip(enemySide, 'cruiser', 1131, 140, Math.PI * 0.5, 3.4),
    );
  }
  spaceBeamSweeps = [];
  spaceBeamSweepCd = 4.5;

  const makeProp = (type, x, y, yaw) => {
    const id = nextEntityId++;
    if (type === 'asteroid0' || type === 'asteroid1' || type === 'asteroid2') {
      const vi = type === 'asteroid1' ? 1 : (type === 'asteroid2' ? 2 : 0);
      return {
        id, type: 'asteroid', label: 'ASTEROID', mesh: spaceAsteroidMeshes[vi],
        x, y, z: 4 + Math.random() * 10, yaw,
        driftVx: (Math.random() - 0.5) * 8.5, driftVy: (Math.random() - 0.5) * 8.5,
        spinSpeed: (Math.random() - 0.5) * 0.45, bobPhase: Math.random() * Math.PI * 2,
        hp: vi === 1 ? 190 : 125, maxHp: vi === 1 ? 190 : 125,
        radius: vi === 1 ? 16 : 13, height: 18, hitFlash: 0,
      };
    }
    if (type === 'spaceDebris') {
      return {
        id, type: 'spaceDebris', label: 'HULL DEBRIS', mesh: spaceDebrisMesh,
        x, y, z: 5 + Math.random() * 9, yaw,
        driftVx: (Math.random() - 0.5) * 10, driftVy: (Math.random() - 0.5) * 10,
        spinSpeed: (Math.random() - 0.5) * 0.55, bobPhase: Math.random() * Math.PI * 2,
        hp: 110, maxHp: 110, radius: 13, height: 15, hitFlash: 0,
      };
    }
    if (type === 'bus')        return { id, type, label: 'RUINED BUS',  mesh: busMesh,        x, y, z: 0, yaw, hp: 185, maxHp: 185, radius: 17, height: 15, hitFlash: 0 };
    if (type === 'apc')        return { id, type, label: 'APC WRECK',   mesh: apcWreckMesh,   x, y, z: 0, yaw, hp: 165, maxHp: 165, radius: 14, height: 12, hitFlash: 0 };
    if (type === 'truck')      return { id, type, label: 'SUPPLY TRUCK',mesh: truckMesh,      x, y, z: 0, yaw, hp: 140, maxHp: 140, radius: 14, height: 13, hitFlash: 0 };
    if (type === 'carRust')    return { id, type: 'car', label: 'WRECK',mesh: carRustMesh,    x, y, z: 0, yaw, hp: 90,  maxHp: 90,  radius: 11, height: 10, hitFlash: 0 };
    if (type === 'carSlate')   return { id, type: 'car', label: 'WRECK',mesh: carSlateMesh,   x, y, z: 0, yaw, hp: 90,  maxHp: 90,  radius: 11, height: 10, hitFlash: 0 };
    if (type === 'hedgehog')   return { id, type, label: 'HEDGEHOGS',   mesh: hedgehogMesh,   x, y, z: 0, yaw, hp: 125, maxHp: 125, radius: 11, height: 10, hitFlash: 0 };
    if (type === 'sandbag')    return { id, type, label: 'SANDBAGS',    mesh: sandbagMesh,    x, y, z: 0, yaw, hp: 110, maxHp: 110, radius: 11, height: 8,  hitFlash: 0 };
    if (type === 'barrier')    return { id, type, label: 'BARRIER',     mesh: barrierMesh,    x, y, z: 0, yaw, hp: 85,  maxHp: 85,  radius: 10, height: 8,  hitFlash: 0 };
    if (type === 'ammoPallet') return { id, type, label: 'AMMO CRATES', mesh: ammoPalletMesh, x, y, z: 0, yaw, hp: 75,  maxHp: 75,  radius: 10, height: 11, hitFlash: 0 };
    if (type === 'generator')  return { id, type, label: 'GENERATOR',   mesh: generatorMesh,  x, y, z: 0, yaw, hp: 50,  maxHp: 50,  radius: 10, height: 12, hitFlash: 0 };
    return                            { id, type: 'fuel', label: 'FUEL DRUMS', mesh: fuelMesh, x, y, z: 0, yaw, hp: 28,  maxHp: 28,  radius: 9,  height: 10, hitFlash: 0 };
  };

  if (inSpace) {
    destructibles = [
      createEnemyMs(msType, 920, 740, 12, 1, false),
      createEnemyMs(msType, 768, 560, 14, 1, false),
      createEnemyMs(msType, 610, 790, 12, 1, false),
      createEnemyTank(tankType, 885, 845, 1),
      createEnemyTank(tankType, 625, 690, 1),
      createEnemyTank(tankType, 768, 885, 1),
    ];
    // Adaptive Floating Destructible Asteroids & Warship Hull Debris (Mobile: 44 slightly larger, PC: 58 — dense cover, ~35% lighter!)
    const rockTypes = ['asteroid0', 'asteroid1', 'asteroid2', 'spaceDebris'];
    const rockCount = IS_MOBILE_DEVICE ? 44 : 58;
    for (let i = 0; i < rockCount; i++) {
      let rx = 205 + Math.random() * (WORLD_W - 410);
      let ry = 285 + Math.random() * 910;
      if (Math.hypot(rx - spawnX, ry - spawnY) < 155) {
        rx = rx < spawnX ? Math.max(210, rx - 180) : Math.min(WORLD_W - 210, rx + 180);
      }
      const rType = rockTypes[i % rockTypes.length];
      const prop = makeProp(rType, rx, ry, Math.random() * Math.PI * 2);
      if (IS_MOBILE_DEVICE && prop.type === 'asteroid') { prop.scale = 1.18; prop.radius = Math.round(prop.radius * 1.15); }
      destructibles.push(prop);
    }
    for (const sh of spaceFleet) {
      if (!sh.isFriendly && sh.hp > 0) destructibles.push(sh);
    }
  } else {
  destructibles = [
    // Initial enemy vanguard positioned UP NORTH in the central/upper plaza (never surrounding player at south spawn!)
    createEnemyMs(msType, 920, 740, 0, 1, false),
    createEnemyMs(msType, 768, 560, 28, 1, true), // perched on North Overpass!
    createEnemyMs(msType, 610, 790, 0, 1, false),
    createEnemyTank(tankType, 885, 845, 1),
    createEnemyTank(tankType, 625, 690, 1),
    createEnemyTank(tankType, 768, 885, 1),

    // === 54 DIVERSE DESTRUCTIBLE COVER PROPS EVENLY DISTRIBUTED ACROSS ALL 9 SECTORS ===
    // 1) Central Plaza & Main Crossroads
    makeProp('bus',        832, 720,  0.14),
    makeProp('apc',        692, 836, -0.45),
    makeProp('truck',      812, 804,  0.22),
    makeProp('hedgehog',   746, 692,  0.08),
    makeProp('sandbag',    798, 846,  0.15),
    makeProp('barrier',    686, 738,  1.45),
    makeProp('ammoPallet', 846, 762, -0.18),
    makeProp('generator',  710, 678,  0.25),
    makeProp('fuel',       848, 822,  0.40),
    makeProp('fuel',       664, 796,  1.10),

    // 2) North Sector (around North Overpass & North Avenue)
    makeProp('bus',        716, 488, -0.10),
    makeProp('carRust',    828, 492,  1.35),
    makeProp('hedgehog',   766, 368,  0.05),
    makeProp('sandbag',    688, 356,  0.40),
    makeProp('ammoPallet', 842, 344, -0.22),
    makeProp('fuel',       792, 444,  0.70),

    // 3) South Sector (around South Overpass & South Avenue)
    makeProp('apc',        822, 1054,  0.32),
    makeProp('truck',      702, 1072, -0.18),
    makeProp('barrier',    766, 1188,  0.06),
    makeProp('sandbag',    838, 1180, -0.35),
    makeProp('generator',  692, 1172,  0.15),
    makeProp('fuel',       752, 1068,  0.95),

    // 4) West Sector (West Boulevard)
    makeProp('bus',        442, 718,  0.08),
    makeProp('carSlate',   482, 820, -0.42),
    makeProp('hedgehog',   344, 760,  1.52),
    makeProp('ammoPallet', 382, 692,  0.20),
    makeProp('barrier',    406, 840,  0.12),
    makeProp('fuel',       474, 774,  0.55),

    // 5) East Sector (East Boulevard)
    makeProp('apc',        1088, 762, -0.25),
    makeProp('truck',      1014, 728,  0.16),
    makeProp('hedgehog',   1186, 772,  1.48),
    makeProp('sandbag',    1098, 846, -1.20),
    makeProp('generator',  1026, 850,  0.10),
    makeProp('fuel',       1148, 738,  0.30),

    // 6) North-West Quadrant
    makeProp('truck',      342, 418,  0.35),
    makeProp('carRust',    478, 348, -0.28),
    makeProp('sandbag',    372, 514,  0.65),
    makeProp('ammoPallet', 512, 430,  0.12),
    makeProp('fuel',       406, 368,  0.80),

    // 7) North-East Quadrant
    makeProp('bus',        1156, 368, -0.15),
    makeProp('carSlate',   1038, 422,  0.55),
    makeProp('barrier',    1146, 518,  1.50),
    makeProp('generator',  1058, 344, -0.20),
    makeProp('fuel',       1178, 456,  0.25),

    // 8) South-West Quadrant
    makeProp('apc',        376, 1148,  0.48),
    makeProp('carRust',    486, 1188, -0.16),
    makeProp('hedgehog',   364, 1026,  0.30),
    makeProp('ammoPallet', 474, 1032, -0.40),
    makeProp('fuel',       414, 1168,  1.05),

    // 9) South-East Quadrant
    makeProp('truck',      1156, 1162, -0.30),
    makeProp('carSlate',   1036, 1168,  0.85),
    makeProp('sandbag',    1152, 1036,  2.50),
    makeProp('barrier',    1042, 1044,  0.18),
    makeProp('generator',  1186, 1104, -0.12),
    makeProp('fuel',       1088, 1132,  0.60),
  ];
  }
}

function spawnWhiteBaseBossEvent(wave) {
  const diff = getDifficultyMult(wave);
  const isZeonPlayer = (state.faction === 'zeon');
  const activeTier = getActiveUnit().tier;
  const tierBase = activeTier === 'A' ? 1.32 : (activeTier === 'B' ? 1.14 : 1.0);
  const tierScale = (0.70 + 0.30 * diff) * tierBase;
  const encBoost = Math.pow(1.12, Math.max(0, state.megaBossEncounters - 1));
  // Raid-Boss Capital Ship HP (~2.5x tougher than normal battle-line Flagships; scales with Wave, Tier & Encounter!)
  const maxHp = Math.round((6800 + Math.max(0, wave - 2) * 720) * tierScale * encBoost);
  // Symmetrical Mega-Boss Companion Flagship Intruder:
  //   ZEON faces Amuro's RX-78-2 + SCV-70 White Base (enters Left flank)
  //   E.F.S.F. faces Char's Red Comet + Char's Chibe Heavy Cruiser (enters Right flank)
  const wb = {
    id: nextEntityId++,
    shipId: isZeonPlayer ? 'ship_whitebase' : 'ship_chibe',
    type: isZeonPlayer ? 'ship_whitebase' : 'ship_chibe',
    side: isZeonPlayer ? 'efsf' : 'zeon',
    portraitKey: isZeonPlayer ? 'whitebase' : 'chibe',
    shipClass: 'bossship',
    label: isZeonPlayer ? 'SCV-70 白色基地' : '契貝級重巡洋艦 · 赤色彗星',
    isWarship: true, isWhiteBase: true, isEnemy: false, isFriendly: false,
    x: isZeonPlayer ? -110 : (WORLD_W + 110),
    y: 470, z: 16,
    homeY: 470, dirX: isZeonPlayer ? 1 : -1, cruiseSpd: 32,
    yaw: isZeonPlayer ? 0 : Math.PI, scale: 2.95, phase: 0,
    hp: maxHp, maxHp, radius: 78, height: 68,
    hitFlash: 0, smokeCd: 0,
    mainCd: 2.6, megaCd: 4.8, vulcanCd: 0.2, vulcanBurst: 0, vulcanStep: 0,
    wbMainDeploy: 0, wbMegaDeploy: 0, wbDeployTimer: 0,
    mainAimYaw: isZeonPlayer ? 0 : Math.PI,
    megaAimYawL: isZeonPlayer ? 0 : Math.PI,
    megaAimYawR: isZeonPlayer ? 0 : Math.PI,
    retreating: false,
  };
  whiteBaseEvent = wb;
  destructibles.push(wb);
  state.waveBannerTimer = 3.8;
  state.waveBannerText = isZeonPlayer
    ? '警報！SCV-70 白色基地側面入場！擊退木馬可獲額外強化'
    : '警報！赤色彗星直屬「契貝重巡洋艦」側面入場！擊退可獲額外強化';
}

function queueBonusBuff(reason, immediate = false) {
  state.bonusBuffQueue++;
  state.bonusBuffReason = reason;
  if (immediate && !state.paused && !state.upgradePending && !state.gameOver) {
    state.bonusBuffTimer = 1.15;
  }
}

function damageFriendlyShip(sh, dmg, ix, iy, iz) {
  if (!sh || sh.hp <= 0 || sh.retreating) return;
  sh.hp = Math.max(0, sh.hp - dmg);
  sh.hitFlash = 1.0;
  for (let i = 0; i < 4; i++) {
    const a = Math.random() * Math.PI * 2;
    addParticle({
      x: ix ?? sh.x, y: iy ?? sh.y, z: iz ?? (sh.z + 20),
      vx: Math.cos(a) * (40 + Math.random() * 60), vy: Math.sin(a) * (40 + Math.random() * 60),
      vz: 24 + Math.random() * 44, gravity: 140, size: 6, scaleY: 0.45,
      sprite: 18, alignVel: true, age: 0, life: 0.24, r: 1, g: 0.85, b: 0.45, alpha: 1, emissive: true,
    });
  }
  if (sh.hp <= 0) {
    spawnMetalSlugExplosion(sh.x, sh.y, sh.z + 22, true);
    for (let b = 1; b <= 4; b++) {
      delayedBlasts.push({
        delay: b * 0.16,
        fn: () => spawnMetalSlugExplosion(sh.x + (Math.random() - 0.5) * 65, sh.y + (Math.random() - 0.5) * 55, sh.z + 14 + b * 6, true),
      });
    }
    addWindShockwave(sh.x, sh.y, 190, 2.2, 310);
    state.shake = Math.min(12, state.shake + 7);
    if (sh.isWhiteBase) {
      state.waveBannerTimer = 3.2;
      state.waveBannerText = '白色基地嚴重受損撤退！護衛額外強化失敗';
      whiteBaseEvent = null;
    } else {
      sh.respawnTimer = sh.respawnDelay || (sh.shipClass === 'flagship' ? 30.0 : 15.0);
      state.waveBannerTimer = 2.4;
      state.waveBannerText = `我方${sh.label}擊沉！${Math.round(sh.respawnTimer)}秒後增援`;
    }
  }
}

function openWaveUpgrade(isBonus = false) {
  if (upgOverlay.classList.contains('open') || state.gameOver || state.mode !== 'playing') return;
  state.paused = true;
  state.bonusBuffActive = !!isBonus;
  state.shake = 0;
  state.hitstop = 0;
  state.mouseDownL = false;
  state.mouseDownR = false;
  const fac = FACTIONS[state.faction];
  const unit = getActiveUnit();
  const heavyA = getLocalizedHeavy(state.faction, 'A');
  const heavyB = getLocalizedHeavy(state.faction, 'B');

  const heavyDrops = (unit.bazookaOnly ? [heavyA] : [heavyA, heavyB]).map((weapon, wi) => ({
    id: wi === 0 ? 'drop_a' : 'drop_b', isWeaponDrop: true,
    name: `${t('upg.drop_prefix')}${weapon.name}`,
    desc: unit.bazookaOnly ? t('wpn.efsf_bazooka_only_desc', { ammo: weapon.ammo }) : weapon.desc,
    apply(m) {
      m.specialWeapon = weapon.key;
      m.specialAmmo = m.specialMaxAmmo = weapon.ammo;
      m.ap = Math.min(m.maxAp, m.ap + 250);
      m.weapon = 3;
    },
  }));

  const shuffledPassives = UPGRADE_POOL
    .map((u) => ({
      ...u,
      name: t(`upg.${u.id}.name`),
      desc: t(`upg.${u.id}.desc`),
    }))
    .sort(() => Math.random() - 0.5);
  const picks = [];
  if (!isBonus && unit.hasSpecialWeapons && Math.random() < 0.80) {
    picks.push(heavyDrops[Math.floor(Math.random() * heavyDrops.length)], shuffledPassives[0], shuffledPassives[1]);
  } else {
    // Bonus Buff & Gouf Custom: ALL 3 cards boost self-combat stats!
    picks.push(shuffledPassives[0], shuffledPassives[1], shuffledPassives[2]);
  }
  state.pendingUpgrades = picks.sort(() => Math.random() - 0.5);

  const nextWave = state.wave + 1;
  const bossNext = (nextWave % 2 === 0);
  const nextEnc = state.bossEncounterCount + 1;
  const isMegaNext = bossNext && (nextEnc % 3 === 0);
  let nextBossName;
  if (isMegaNext) {
    const aceName = state.faction === 'zeon' ? t('unit.rx78.name') : t('unit.char.name');
    const esc = Math.max(0, Math.floor(nextEnc / 3) - 1);
    nextBossName = esc > 0 ? `${aceName} + ${esc}× B-ACE` : aceName;
  } else if (nextEnc === 1) {
    nextBossName = isSpaceMap()
      ? (state.faction === 'zeon' ? t('unit.guncannon.name') : t('unit.dom.name'))
      : (state.faction === 'zeon' ? t('unit.gundam.name') : t('unit.gouf.name'));
  } else {
    const cnt = 1 + Math.floor(nextEnc / 3);
    nextBossName = `${t(`fac.enemy.${state.faction}`)} B-ACE ×${cnt}`;
  }
  if (isBonus) {
    upgTitle.textContent = '★ 特別作戰獎勵 · 額外強化補給 ★';
    document.getElementById('upg-sub').textContent = state.bonusBuffReason || 'SCV-70 白色基地特別作戰獎勵！選擇 1 項額外強化';
  } else {
    upgTitle.textContent = t('upg.title', { wave: state.wave, faction: t(`fac.${state.faction}`) });
    document.getElementById('upg-sub').textContent = bossNext
      ? (isMegaNext
        ? t('upg.sub.megaboss', { wave: nextWave, boss: nextBossName })
        : t('upg.sub.boss', { wave: nextWave, boss: nextBossName }))
      : t('upg.sub.normal');
  }

  const keyLabels = ['Z', 'X', 'V'];
  const cardBackUrl = state.faction === 'zeon' ? 'assets/ui/card_back_zeon.webp' : 'assets/ui/card_back_efsf.webp';
  const UPGRADE_VISUALS = {
    drop_a:         { icon: 'assets/ui/icon_bazooka.webp',  accent: '#ff7644', serial: 'DROP-03' },
    drop_b:         { icon: 'assets/ui/icon_bazooka.webp',  accent: '#ff7644', serial: 'DROP-04' },
    mg_power:       { icon: 'assets/ui/icon_rifle.webp',    accent: '#5cd6ff', serial: 'MOD-01' },
    axe_power:      { icon: 'assets/ui/icon_saber.webp',    accent: '#ff72b2', serial: 'MOD-02' },
    missile_salvo:  { icon: 'assets/ui/icon_missile.webp',  accent: '#ffba42', serial: 'MOD-03' },
    thruster_boost: { icon: 'assets/ui/icon_thruster.webp', accent: '#68e0ff', serial: 'MOD-04' },
    armor_repair:   { icon: 'assets/ui/icon_shield.webp',   accent: '#52e8a8', serial: 'MOD-05' },
    mobility_tune:  { icon: 'assets/ui/icon_legs.webp',     accent: '#ffce4e', serial: 'MOD-06' },
  };
  state.upgradeChoosing = false;
  upgCardsEl.innerHTML = '';
  const cardEls = [];
  state.pendingUpgrades.forEach((u, idx) => {
    const vis = UPGRADE_VISUALS[u.id] || { icon: 'assets/ui/icon_rifle.webp', accent: '#5cd6ff', serial: 'MOD-00' };
    const card = document.createElement('div');
    card.className = 'upg-card';
    card.style.setProperty('--card-accent', vis.accent);
    card.innerHTML = `
      <div class="upg-card-inner">
        <div class="upg-card-face upg-card-front">
          <div class="upg-top-row">
            <span class="upg-key">[${keyLabels[idx]}] ${u.isWeaponDrop ? t('upg.tag.weapon') : t('upg.tag.passive')}</span>
            <span class="upg-serial">${vis.serial}</span>
          </div>
          <div class="upg-icon-box"><img class="upg-icon-img" src="${vis.icon}" alt="${u.name}" /></div>
          <div class="upg-name">${u.name}</div>
          <div class="upg-desc">${u.desc}</div>
        </div>
        <div class="upg-card-face upg-card-back" style="background-image:url('${cardBackUrl}')"></div>
      </div>
    `;
    card.addEventListener('click', () => chooseUpgrade(idx));
    upgCardsEl.appendChild(card);
    cardEls.push(card);
  });
  state.upgradeOpenTs = performance.now();
  upgOverlay.classList.add('open');
  syncTouchUiVisibility();
  // Staggered 3D card flip-in choreography (left -> center -> right) with tactile metallic flip SFX
  cardEls.forEach((el, idx) => {
    setTimeout(() => {
      if (!upgOverlay.classList.contains('open')) return;
      el.classList.add('flipped');
      sfx.playCardFlip(idx);
    }, 95 + idx * 130);
  });
}

function chooseUpgrade(index) {
  if (!state.paused || state.gameOver || state.mode !== 'playing' || state.upgradeChoosing) return;
  if (performance.now() - state.upgradeOpenTs < 550) return; // Anti-mis-tap guard during 3D flip!
  const u = state.pendingUpgrades[index];
  if (!u) return;
  state.upgradeChoosing = true;
  const cards = upgCardsEl.querySelectorAll('.upg-card');
  cards.forEach((el, i) => {
    el.classList.add(i === index ? 'chosen' : 'dismissed');
  });
  sfx.playQuickBoost();

  setTimeout(() => {
    if (state.mode !== 'playing' || state.gameOver) {
      state.upgradeChoosing = false;
      return;
    }
    u.apply(mech);
    // Wave Clear Automatic Field Repair (+18% Max AP; +15% on Bonus Buff)
    const wasBonus = state.bonusBuffActive;
    state.bonusBuffActive = false;
    const waveHeal = Math.round(mech.maxAp * (wasBonus ? 0.15 : 0.18));
    mech.ap = Math.min(mech.maxAp, mech.ap + waveHeal);
    addFlashLight(mech.x, mech.y, mech.z + 18, 0.35, 1.0, 0.65, 85, 2.2, 0.28);
    mech.missileMaxCd = BASE_MISSILE_CD * mech.missileCdMult;
    mech.whipMaxCd = BASE_WHIP_CD * mech.missileCdMult;
    state.upgradeChoosing = false;
    upgOverlay.classList.remove('open');

    if (wasBonus) {
      state.bonusBuffQueue = Math.max(0, state.bonusBuffQueue - 1);
      if (state.bonusBuffQueue > 0) {
        setTimeout(() => openWaveUpgrade(true), 120);
        return;
      }
      state.paused = false;
      syncTouchUiVisibility();
      return;
    }

    state.wave++;
    recordRunProgress(false);
    state.waveKills = 0;
    const tierExtra = getTierDiffRate() > 1.5 ? 2 : (getTierDiffRate() > 1.2 ? 1 : 0);
    state.waveQuota = 5 + (state.wave - 1) * (2 + tierExtra);
    state.upgradePending = false;
    state.waveClearing = false;
    state.upgradeTimer = 0;

    // If E.F.S.F. earned a White Base Protection Bonus Buff on this wave, pop it right before starting the next wave!
    if (state.bonusBuffQueue > 0) {
      state.paused = false;
      setTimeout(() => openWaveUpgrade(true), 140);
    } else {
      state.paused = false;
      syncTouchUiVisibility();
    }

    if (state.wave % 2 === 0 && getLivingBosses().length === 0) {
      spawnFactionBoss(state.wave);
      spawnReinforcementUnit();
      spawnReinforcementUnit();
    } else {
      state.waveBannerTimer = 2.4;
      state.waveBannerText = t('banner.waveN', { wave: state.wave, enemy: t(`fac.enemy.${state.faction}`) });
      for (let i = 0; i < 3; i++) spawnReinforcementUnit();
    }
  }, 240);
}

// ======================== VFX & METAL SLUG EXPLOSIONS ========================
let particleOverwriteCursor = 0;
function addParticle(p) {
  const cap = getActiveMaxParticles();
  if (particles.length >= cap) {
    particles[particleOverwriteCursor % cap] = p;
    particleOverwriteCursor = (particleOverwriteCursor + 1) % cap;
    return;
  }
  particles.push(p);
}
function beamSparks(p) {
  const rifle=!!p.beam.range;
  const count=rifle?24:10;
  const angle=Math.atan2(-p.vy,-p.vx);
  const z=Math.max(1,p.z);
  // Scatter back off the surface, with a few wider, faster splinters.
  for(let i=0;i<count;i++){
    const a=angle+((i+Math.random())/count-.5)*4.5;
    const speed=(48+Math.random()*108)*(rifle?1:.72);
    const bright=i%3===0;
    addParticle({x:p.x,y:p.y,z,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,
      vz:(z<4?25:-38)+Math.random()*112,gravity:310,drag:2.6,bounce:.22,
      size:(bright?8:5)*(rifle?1:.8),scaleY:.46,alignVel:true,sprite:18,
      age:0,life:.12+Math.random()*(rifle?.22:.14),
      r:1,g:bright?.86:.32,b:bright?.94:.78,alpha:1,emissive:true});
  }
  addFlashLight(p.x,p.y,z,1,.25,.59,rifle?56:36,1.8,.12);
  addParticle({x:p.x,y:p.y,z,vx:0,vy:0,vz:0,size:rifle?19:13,
    sprite:16,rot:angle,age:0,life:.105,r:1,g:.7,b:.94,alpha:1,emissive:true});
}
function addRipple(x, y, maxRadius = 38) {
  if (ripples.length >= 24) ripples.shift();
  ripples.push({ x, y, age: 0, maxRadius, speed: 1.45 });
}
function addWindShockwave(x, y, maxRadius = 100, strength = 1.65, speed = 260) {
  if (windWaves.length >= 32) windWaves.shift();
  windWaves.push({ x, y, radius: maxRadius, ringRadius: 4, strength, speed, maxLife: maxRadius / Math.max(1, speed), age: 0 });
}
function addFlashLight(x, y, z, r, g, b, radius, intensity, life) {
  if (flashLights.length >= 48) flashLights.shift();
  flashLights.push({ x, y, z, r, g, b, radius, intensity, maxLife: life, life });
}
function addScorch(x, y, radius, strength = 0.85) {
  if (cityMap.isWater(x, y)) return;
  if (scorches.length >= 36) scorches.shift();
  scorches.push({ x, y, radius, strength });
}

function triggerMsFootstep(ent, isPlayer, sideSign, heavyLanding = false) {
  const rightA = ent.legYaw + Math.PI * 0.5;
  const footX = ent.x + Math.cos(rightA) * (sideSign * 4.8);
  const footY = ent.y + Math.sin(rightA) * (sideSign * 4.8);
  const inWater = ent.z < 1.5 && cityMap.isWater(footX, footY);

  ent.footImpact = heavyLanding ? 1.0 : 0.85;
  addWindShockwave(footX, footY, heavyLanding ? 82 : 34, heavyLanding ? 1.35 : 0.58, heavyLanding ? 235 : 145);

  if (isPlayer) {
    sfx.playFootstep(inWater, heavyLanding);
    state.shake = Math.min(5.5, state.shake + (heavyLanding ? 2.1 : 0.52));
  } else if (ent.isBoss && Math.hypot(ent.x - mech.x, ent.y - mech.y) < 280) {
    sfx.playFootstep(inWater, false);
    state.shake = Math.min(4.0, state.shake + 0.28);
  }

  if (inWater) {
    addRipple(footX, footY, heavyLanding ? 52 : 30);
    const splashCnt = heavyLanding ? 5 : 2;
    for (let i = 0; i < splashCnt; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 16 + Math.random() * (heavyLanding ? 36 : 22);
      addParticle({
        x: footX, y: footY, z: 2,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, vz: (heavyLanding ? 36 : 24) + Math.random() * 14,
        gravity: 145, size: heavyLanding ? 12 : 9, sprite: 28, animStart: 28, animFrames: 4,
        age: 0, life: 0.30 + Math.random() * 0.1, r: 1, g: 1, b: 1, alpha: 0.85,
      });
    }
  } else {
    const puffCnt = heavyLanding ? 6 : (isPlayer ? 3 : 2);
    for (let i = 0; i < puffCnt; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (heavyLanding ? 22 : 12) + Math.random() * 18;
      addParticle({
        x: footX + (Math.random() - 0.5) * 5, y: footY + (Math.random() - 0.5) * 5, z: ent.z + 1.5,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, vz: 8 + Math.random() * 10,
        drag: 2.8, size: (heavyLanding ? 12 : 8.5) + Math.random() * 3, growRate: 11,
        sprite: 22, age: 0, life: (heavyLanding ? 0.44 : 0.34) + Math.random() * 0.1,
        r: 0.78, g: 0.74, b: 0.68, alpha: heavyLanding ? 0.78 : 0.60,
      });
    }
  }
}

function spawnMetalSlugExplosion(x, y, z, big = true) {
  sfx.playMetalSlugExplosion(big);
  if (state.mode === 'playing' && (!state.paused || state.gameOver)) {
    state.shake = Math.min(11, state.shake + (big ? 7.2 : 3.4));
  }
  if (big && !state.paused) state.hitstop = Math.max(state.hitstop, 0.03);
  addWindShockwave(x, y, big ? 128 : 70, big ? 1.9 : 1.05, big ? 280 : 220);

  if (cityMap.isWater(x, y) || cityMap.isWater(x + 14, y) || cityMap.isWater(x - 14, y)) {
    addRipple(x, y, big ? 74 : 42);
    for (let i = 0; i < (big ? 10 : 5); i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 22 + Math.random() * 52;
      addParticle({
        x, y, z: 2, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, vz: 48 + Math.random() * 55,
        gravity: 165, size: 13 + Math.random() * 8, sprite: 28, animStart: 28, animFrames: 4,
        age: 0, life: 0.42 + Math.random() * 0.2, r: 1, g: 1, b: 1, alpha: 0.92, rot: Math.random() * 6.28,
      });
    }
  } else {
    addScorch(x, y, big ? 28 : 15, big ? 0.92 : 0.65);
  }

  addFlashLight(x, y, z + 10, 1.0, 0.58, 0.18, big ? 150 : 85, big ? 3.8 : 2.1, big ? 0.56 : 0.28);
  addParticle({
    x, y, z: Math.max(2, z + 2), vx: 0, vy: 0, vz: 0, gravity: 0,
    size: big ? 20 : 12, growRate: big ? 132 : 78, sprite: 20, age: 0, life: 0.22,
    r: 1.0, g: 0.92, b: 0.72, alpha: 0.95, emissive: true,
  });

  const mobileScale = isMobilePerfMode() ? 0.62 : 1.0;
  const lobeCount = Math.max(3, Math.round((big ? 10 : 4) * mobileScale));
  for (let i = 0; i < lobeCount; i++) {
    const delay = i * (big ? 0.022 : 0.018);
    const ang = (i / lobeCount) * Math.PI * 2 + Math.random() * 0.6;
    const spread = i === 0 ? 0 : (big ? 5 + Math.random() * 15 : 3 + Math.random() * 7);
    const liftZ = z + (i === 0 ? 4 : 3 + i * (big ? 3.6 : 1.8));
    delayedBlasts.push({
      delay,
      fn: () => {
        const useAlt = i % 2 === 1 && !big;
        addParticle({
          x: x + Math.cos(ang) * spread, y: y + Math.sin(ang) * spread, z: liftZ,
          vx: Math.cos(ang) * (big ? 16 : 10), vy: Math.sin(ang) * (big ? 16 : 10),
          vz: (big ? 30 : 18) + Math.random() * 26, gravity: -12, drag: 2.2,
          size: (big ? 27 : 16) + Math.random() * (big ? 15 : 7), growRate: big ? 18 : 10,
          sprite: useAlt ? 24 : 0, animStart: useAlt ? 24 : 0, animFrames: useAlt ? 4 : 8,
          age: 0, life: (big ? 0.46 : 0.28) + Math.random() * 0.16,
          r: 1, g: 1, b: 1, alpha: 1, emissive: true, rot: (Math.random() - 0.5) * 0.5,
          spawnSmokeOnEnd: big && i < (isMobilePerfMode() ? 3 : 6),
        });
      },
    });
  }

  const smokeCount = Math.max(2, Math.round((big ? 9 : 3) * mobileScale));
  for (let i = 0; i < smokeCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 6 + Math.random() * (big ? 20 : 9);
    addParticle({
      x: x + Math.cos(a) * sp * 0.5, y: y + Math.sin(a) * sp * 0.5, z: z + 6 + Math.random() * 10,
      vx: Math.cos(a) * sp + 10, vy: Math.sin(a) * sp, vz: 24 + Math.random() * 24,
      gravity: -6, drag: 1.4, size: (big ? 23 : 14) + Math.random() * 11, growRate: 15,
      sprite: 8, animStart: 8, animFrames: 8, age: 0, life: (big ? 0.98 : 0.55) + Math.random() * 0.45,
      r: 1, g: 0.96, b: 0.94, alpha: 0.96, rot: Math.random() * 6.28,
    });
  }

  const sparkCount = Math.max(4, Math.round((big ? 22 : 8) * mobileScale));
  for (let i = 0; i < sparkCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 48 + Math.random() * (big ? 150 : 85);
    addParticle({
      x, y, z: z + 4, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, vz: 42 + Math.random() * (big ? 115 : 65),
      gravity: 220, bounce: 0.45, size: 6 + Math.random() * 4, scaleY: 0.45, sprite: 18, alignVel: true,
      age: 0, life: 0.45 + Math.random() * 0.45, r: 1, g: 0.92, b: 0.65, alpha: 1, emissive: true,
    });
  }
  if (big) {
    const debrisCount = Math.max(5, Math.round(11 * mobileScale));
    for (let i = 0; i < debrisCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 98;
      addParticle({
        x, y, z: z + 6, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, vz: 62 + Math.random() * 95,
        gravity: 230, bounce: 0.35, size: 6.5 + Math.random() * 5, sprite: 23, rotSpeed: (Math.random() - 0.5) * 14,
        age: 0, life: 0.88 + Math.random() * 0.55, r: 1, g: 1, b: 1, alpha: 1,
      });
    }
  }
}

function damageTarget(t, dmg, impactX, impactY, impactZ, knockback = 0, kbAngle = 0, dmgKind = 'primary') {
  if (t.hp <= 0) return;
  let finalDmg = dmg;
  let deflected = false;
  // Progressive Boss Ranged Armor reduces Weapon 1 shots unless Armor-Broken by Melee! Melee & Weapon 3 bypass 100%.
  if (t.isBoss && dmgKind === 'primary' && (t.rangedArmorPct || 0) > 0 && (t.armorBreakTimer || 0) <= 0) {
    finalDmg = Math.max(1, Math.round(finalDmg * (1 - t.rangedArmorPct)));
    deflected = true;
  }
  if ((t.armorBreakTimer || 0) > 0) {
    finalDmg = Math.round(finalDmg * 1.30);
  }
  t.hp -= finalDmg;
  t.hitFlash = 1.0;
  sfx.playHitClank();

  if (deflected && Math.random() < 0.45) {
    addParticle({
      x: impactX, y: impactY, z: impactZ, vx: (Math.random() - 0.5) * 35, vy: (Math.random() - 0.5) * 35, vz: 25,
      size: 9, growRate: 18, sprite: 20, age: 0, life: 0.14,
      r: 0.48, g: 0.82, b: 1.0, alpha: 0.85, emissive: true,
    });
  }

  if (t.isMegaBoss && t.hp > 0 && !t.damagedDialogShown && t.hp <= t.maxHp * 0.35) {
    t.damagedDialogShown = true;
    triggerMegaBossComms(t, 'damaged');
  }

  if (knockback > 0 && t.isMs && !t.perched) {
    const kbResist = t.isBoss ? 0.35 : 1.0;
    t.vx = (t.vx || 0) + Math.cos(kbAngle) * knockback * kbResist;
    t.vy = (t.vy || 0) + Math.sin(kbAngle) * knockback * kbResist;
  }

  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2;
    addParticle({
      x: impactX, y: impactY, z: impactZ,
      vx: Math.cos(a) * (42 + Math.random() * 68), vy: Math.sin(a) * (42 + Math.random() * 68),
      vz: 28 + Math.random() * 55, gravity: 190, bounce: 0.4, size: 6, scaleY: 0.45,
      sprite: 18, alignVel: true, age: 0, life: 0.25 + Math.random() * 0.22,
      r: 1, g: 0.9, b: 0.55, alpha: 1, emissive: true,
    });
  }

  if (t.hp <= 0) {
    const isFuel = t.type === 'fuel' || t.type === 'generator';
    const isBig = isFuel || t.isEnemy || t.type === 'truck' || t.type === 'car' || t.type === 'bus' || t.type === 'apc';
    spawnMetalSlugExplosion(t.x, t.y, t.z + t.height * 0.35, isBig);

    if (t.isWarship) {
      // Epic 4-stage Capital Ship Metal Slug Chain Detonation!
      for (let b = 1; b <= 4; b++) {
        delayedBlasts.push({
          delay: b * 0.16,
          fn: () => spawnMetalSlugExplosion(t.x + (Math.random() - 0.5) * 72, t.y + (Math.random() - 0.5) * 60, t.z + 14 + b * 6, true),
        });
      }
      addWindShockwave(t.x, t.y, 200, 2.4, 320);
      state.shake = Math.min(13, state.shake + 8);
      // Drop supply crate safely inside the playable arena (never stranded past the top warship border!)
      pickups.push({ x: clamp(t.x, 215, WORLD_W - 215), y: clamp(t.y + (t.y < 240 ? 95 : 0), 220, WORLD_H - 220), z: Math.max(0, t.z), age: 0 });
      if (t.isWhiteBase) {
        whiteBaseEvent = null;
        state.waveBannerTimer = 3.4;
        state.waveBannerText = `${t.label}擊退！獲得額外強化補給機會！`;
        queueBonusBuff(`擊退 ${t.label}！額外強化補給獎勵`, true);
      } else {
        t.respawnTimer = t.respawnDelay || (t.shipClass === 'flagship' ? 30.0 : 15.0);
        state.waveBannerTimer = 2.6;
        state.waveBannerText = `敵軍${t.label}擊沉！${Math.round(t.respawnTimer)}秒後增援`;
      }
    } else if (t.isBoss) {
      // Epic 3-stage Boss Metal Slug Detonation + Guaranteed Supply Crate + Multi-Boss Squad Tracking!
      const remainingBosses = getLivingBosses();
      if (t.isMegaBoss) {
        triggerMegaBossComms(t, 'retreat');
      }
      for (let b = 1; b <= 3; b++) {
        delayedBlasts.push({
          delay: b * 0.16,
          fn: () => spawnMetalSlugExplosion(t.x + (Math.random() - 0.5) * 28, t.y + (Math.random() - 0.5) * 28, t.z + 12 + b * 4, true),
        });
      }
      pickups.push({ x: clamp(t.x, 215, WORLD_W - 215), y: clamp(t.y, 220, WORLD_H - 220), z: 0, age: 0 });
      state.waveBannerTimer = 2.8;
      state.waveBannerText = t.isMegaBoss
        ? t('banner.megaboss_out', { boss: t.label })
        : t('banner.boss_out', { boss: t.label });
      // Smoothly cross-fade battlefield lighting once ALL bosses on the wave are defeated!
      if (remainingBosses.length === 0) {
        if (!t.isMegaBoss) state.normalBossesDefeated++;
        const otherLights = LIGHTING_PRESETS.map((_, i) => i).filter((i) => i !== state.lightPresetIdx);
        if (otherLights.length > 0) {
          transitionToLighting(otherLights[Math.floor(Math.random() * otherLights.length)], 3.0);
        }
      }
    } else if (t.isMs || isFuel || t.type === 'truck' || t.type === 'bus' || t.type === 'apc') {
      delayedBlasts.push({
        delay: 0.14,
        fn: () => spawnMetalSlugExplosion(t.x + (Math.random() - 0.5) * 20, t.y + (Math.random() - 0.5) * 20, t.z + 10, t.isMs || isFuel),
      });
    }

    if (t.isEnemy) {
      state.totalKills++;
      state.waveKills += t.isBoss ? 2 : 1;
      if (!t.isBoss && Math.random() < (t.isMs ? 0.40 : 0.28)) {
        pickups.push({ x: clamp(t.x, 215, WORLD_W - 215), y: clamp(t.y, 220, WORLD_H - 220), z: Math.max(0, t.z), age: 0 });
      }
      // Wait for ALL Bosses on this wave to be defeated before advancing!
      const bossAlive = getLivingBosses().length > 0;
      if (state.waveKills >= state.waveQuota && !bossAlive && !state.paused && !state.gameOver && !state.upgradePending) {
        state.upgradePending = true;
        state.waveClearing = true;
        state.upgradeTimer = t.isMegaBoss ? 2.2 : 1.35;
        // Clear remaining enemy projectiles during wave-clear slow-mo so the player never takes a cheap hit!
        for (let pi = projectiles.length - 1; pi >= 0; pi--) {
          if (projectiles[pi].enemy) projectiles.splice(pi, 1);
        }
        state.waveBannerTimer = 1.6;
        state.waveBannerText = t('banner.wave_clear', { wave: state.wave });
        sfx.playCardFlip(1);
      }
    }

    const splashR = isFuel ? 84 : (t.isMs ? 54 : 36);
    const splashDmg = isFuel ? 135 : 48;
    for (const other of destructibles) {
      if (other !== t && other.hp > 0) {
        const d = Math.hypot(other.x - t.x, other.y - t.y);
        if (d < splashR) {
          delayedBlasts.push({
            delay: 0.08 + (d / splashR) * 0.12,
            fn: () => damageTarget(other, splashDmg, other.x, other.y, other.z + 6),
          });
        }
      }
    }
  }
}

// ======================== GLOBAL MELEE HITSTUN, PARALYSIS & 6-HIT WHITE PROTECTION ========================
function triggerWhiteProtectionVfx(ent) {
  const ex = ent.x, ey = ent.y, ez = (ent.z || 0) + 18;
  addFlashLight(ex, ey, ez, 1.0, 1.0, 1.0, 115, 3.4, 0.36);
  addWindShockwave(ex, ey, 95, 1.35, 250);
  addParticle({
    x: ex, y: ey, z: ez, vx: 0, vy: 0, vz: 0, size: 18, growRate: 118, sprite: 20,
    age: 0, life: 0.24, r: 1.0, g: 1.0, b: 1.0, alpha: 1.0, emissive: true,
  });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const spd = 34 + Math.random() * 44;
    addParticle({
      x: ex + Math.cos(a) * 6, y: ey + Math.sin(a) * 6, z: (ent.z || 0) + 8 + Math.random() * 18,
      vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, vz: 32 + Math.random() * 38,
      drag: 2.8, size: 7.5 + Math.random() * 4, sprite: 22,
      age: 0, life: 0.42 + Math.random() * 0.22, r: 1.0, g: 1.0, b: 1.0, alpha: 0.96, emissive: true,
    });
  }
}

function applyMeleeHitstun(ent, isPlayer) {
  if (!ent) return;
  if ((ent.stunImmuneTimer || 0) > 0) {
    // Active 1.5s White Protection: deflect stagger cleanly!
    addParticle({
      x: ent.x, y: ent.y, z: (ent.z || 0) + 20, vx: 0, vy: 0, vz: 18,
      size: 14, growRate: 44, sprite: 20, age: 0, life: 0.14,
      r: 1.0, g: 1.0, b: 1.0, alpha: 0.95, emissive: true,
    });
    return;
  }
  ent.meleeHitChain = (ent.meleeHitChain || 0) + 1;
  ent.meleeChainWindow = MELEE_CHAIN_WINDOW;

  if (ent.meleeHitChain >= MELEE_PROTECT_HITS) {
    // 2 full rounds (6 melee hits) -> trigger 1.5s White Stagger Protection!
    ent.meleeHitChain = 0;
    ent.meleeChainWindow = 0;
    ent.hitstunTimer = 0;
    ent.paralysisTimer = 0;
    ent.stunImmuneTimer = MELEE_PROTECT_DUR;
    ent.hitFlash = 1.0;
    triggerWhiteProtectionVfx(ent);
    sfx.playQuickBoost();
    return;
  }

  // Apply 0.5s Melee Hitstun (cannot move, dodge, shoot, or counterattack)
  ent.hitstunTimer = Math.max(ent.hitstunTimer || 0, MELEE_HITSTUN_DUR);
  if (isPlayer) {
    ent.axeSwingTime = 0;
    ent.meleeDashTimer = 0;
    ent.qbTimer = 0;
    ent.whipTime = 0;
  } else {
    ent.slashTime = 0;
    ent.burstLeft = 0;
    ent.evadeTimer = 0;
    ent.whipTime = 0;
  }
}

function applyParalysis(ent, isPlayer, dur = WHIP_PARALYSIS_DUR) {
  if (!ent) return;
  if ((ent.stunImmuneTimer || 0) > 0) {
    addParticle({
      x: ent.x, y: ent.y, z: (ent.z || 0) + 20, vx: 0, vy: 0, vz: 18,
      size: 15, growRate: 45, sprite: 20, age: 0, life: 0.16,
      r: 1.0, g: 1.0, b: 1.0, alpha: 0.96, emissive: true,
    });
    return;
  }
  ent.paralysisTimer = Math.max(ent.paralysisTimer || 0, dur);
  if (isPlayer) {
    ent.axeSwingTime = 0;
    ent.meleeDashTimer = 0;
    ent.qbTimer = 0;
    ent.whipTime = 0;
  } else {
    ent.slashTime = 0;
    ent.burstLeft = 0;
    ent.evadeTimer = 0;
    ent.whipTime = 0;
  }
  addFlashLight(ent.x, ent.y, (ent.z || 0) + 18, 0.45, 0.92, 1.0, 95, 2.8, 0.24);
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    addParticle({
      x: ent.x, y: ent.y, z: (ent.z || 0) + 14 + Math.random() * 12,
      vx: Math.cos(a) * (45 + Math.random() * 65), vy: Math.sin(a) * (45 + Math.random() * 65),
      vz: 24 + Math.random() * 45, gravity: 140, size: 6.5, scaleY: 0.45, sprite: 18, alignVel: true,
      age: 0, life: 0.28 + Math.random() * 0.16, r: 0.55, g: 0.95, b: 1.0, alpha: 1, emissive: true,
    });
  }
}

function tickStaggerAndStatus(ent, dt) {
  if ((ent.hitstunTimer || 0) > 0) ent.hitstunTimer = Math.max(0, ent.hitstunTimer - dt);
  if ((ent.paralysisTimer || 0) > 0) ent.paralysisTimer = Math.max(0, ent.paralysisTimer - dt);
  if ((ent.armorBreakTimer || 0) > 0) ent.armorBreakTimer = Math.max(0, ent.armorBreakTimer - dt);
  if ((ent.stunImmuneTimer || 0) > 0) ent.stunImmuneTimer = Math.max(0, ent.stunImmuneTimer - dt);
  if ((ent.meleeChainWindow || 0) > 0) {
    ent.meleeChainWindow = Math.max(0, ent.meleeChainWindow - dt);
    if (ent.meleeChainWindow <= 0) ent.meleeHitChain = 0;
  }
  ent.statusVfxTimer = Math.max(0, (ent.statusVfxTimer || 0) - dt);
  if (ent.statusVfxTimer <= 0) {
    if ((ent.stunImmuneTimer || 0) > 0) {
      // Continuous White Super-Armor Aura Particles!
      ent.statusVfxTimer = 0.065;
      const a = Math.random() * Math.PI * 2;
      addParticle({
        x: ent.x + Math.cos(a) * 10, y: ent.y + Math.sin(a) * 10, z: (ent.z || 0) + 4 + Math.random() * 20,
        vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, vz: 38 + Math.random() * 22,
        size: 6.5 + Math.random() * 3, sprite: 22, age: 0, life: 0.30,
        r: 1.0, g: 1.0, b: 1.0, alpha: 0.92, emissive: true,
      });
    } else if ((ent.paralysisTimer || 0) > 0) {
      // Continuous Crackling Electric Paralysis Sparks!
      ent.statusVfxTimer = 0.08;
      const a = Math.random() * Math.PI * 2;
      addParticle({
        x: ent.x + Math.cos(a) * 11, y: ent.y + Math.sin(a) * 11, z: (ent.z || 0) + 8 + Math.random() * 22,
        vx: (Math.random() - 0.5) * 45, vy: (Math.random() - 0.5) * 45, vz: 18 + Math.random() * 26,
        size: 6.5, scaleY: 0.45, sprite: 18, alignVel: true, age: 0, life: 0.16,
        r: Math.random() < 0.5 ? 0.55 : 1.0, g: 0.96, b: Math.random() < 0.5 ? 1.0 : 0.45, alpha: 1, emissive: true,
      });
    }
  }
}

function getHeatRodOrigin(caster, isPlayer) {
  const rig = heroModels.gouf?.inspection;
  if (rig) {
    const inp = isPlayer
      ? { ...playerMotion(), whip: 1 }
      : { ...enemyMotion(caster), whip: 1 };
    const { muzzle } = pose('gouf', rig.bones, inp);
    if (muzzle) return muzzle;
  }
  return [
    caster.x + Math.cos(caster.aimYaw) * 14,
    caster.y + Math.sin(caster.aimYaw) * 14,
    (caster.z || 0) + 24,
  ];
}

function fireHeatRod(caster, isPlayer, tx, ty, tz) {
  if (isPlayer) {
    if (state.paused || mech.whipCooldown > 0 || mech.hitstunTimer > 0 || mech.paralysisTimer > 0) return;
    mech.whipMaxCd = BASE_WHIP_CD * mech.missileCdMult;
    mech.whipCooldown = mech.whipMaxCd;
    mech.whipTime = 0.56;
    mech.axeSwingTime = 0;
    mech.meleeDashTimer = 0;
  } else {
    caster.whipTime = 0.56;
    caster.slashTime = 0;
    caster.burstLeft = 0;
  }

  const aim = Math.atan2(ty - caster.y, tx - caster.x);
  caster.aimYaw = aim;
  caster.legYaw = lerpAngle(caster.legYaw, aim, 0.55);
  const [ox, oy, oz] = getHeatRodOrigin(caster, isPlayer);

  sfx.playPlasmaBlade();
  addFlashLight(ox, oy, oz, 0.45, 0.92, 1.0, 75, 2.2, 0.16);
  activeWhips.push({
    friendly: isPlayer,
    caster,
    aim,
    originX: ox, originY: oy, originZ: oz,
    tipX: ox, tipY: oy, tipZ: oz,
    targetX: tx, targetY: ty, targetZ: tz,
    phase: 'extend',
    age: 0,
    phaseTime: 0,
    maxRange: 230,
    hooked: null,
    pullStartX: 0, pullStartY: 0,
    pullGoalX: 0, pullGoalY: 0,
  });
}

function finalizeMissionFailed() {
  if (state.gameOver) return;
  state.dying = false;
  state.gameOver = true;
  state.paused = true;
  state.gameOverTs = performance.now();
  sfx.playBgm('gameover');
  const unit = getActiveUnit();
  const code = unit.unitName.split(' ')[0];
  const titleStr = t('go.title');
  goTitle.textContent = titleStr;
  goTitle.dataset.text = titleStr;
  if (goSub) goSub.textContent = t('go.sub', { code });
  goStats.textContent = t('go.stats', { unit: getLocalizedUnitName(unit.id), wave: state.wave, kills: state.totalKills });
  const { rec, isNewBestWave, isNewBestKills } = recordRunProgress(true);
  if (goBest) {
    goBest.textContent = t('go.best', { wave: rec.bestWave, kills: rec.bestKills }) + ((isNewBestWave || isNewBestKills) ? t('go.new_record') : '');
  }
  if (_goUnlockTimer) { clearTimeout(_goUnlockTimer); _goUnlockTimer = null; }
  if (goActionsEl) goActionsEl.classList.remove('ready');
  goOverlay.classList.add('open');
  syncTouchUiVisibility();
  // Short anti-mis-tap delay after slow-motion death sequence before buttons slowly fade in!
  _goUnlockTimer = setTimeout(() => {
    _goUnlockTimer = null;
    if (state.gameOver && goActionsEl) goActionsEl.classList.add('ready');
  }, 850);
}

function tickDyingSequence(realDt) {
  state.dyingElapsed += realDt;
  // Stage 1 (0.42s): Secondary torso blast
  if (state.dyingStage < 1 && state.dyingElapsed >= 0.42) {
    state.dyingStage = 1;
    mech.hitFlash = 1.0;
    state.shake = Math.max(state.shake, 11.5);
    spawnMetalSlugExplosion(mech.x + (Math.random() - 0.5) * 14, mech.y + (Math.random() - 0.5) * 14, mech.z + 22, true);
    addFlashLight(mech.x, mech.y, mech.z + 24, 1.0, 0.65, 0.22, 130, 3.2, 0.24);
  }
  // Stage 2 (0.88s): Reactor overload blast
  if (state.dyingStage < 2 && state.dyingElapsed >= 0.88) {
    state.dyingStage = 2;
    mech.hitFlash = 1.0;
    state.shake = Math.max(state.shake, 13.5);
    spawnMetalSlugExplosion(mech.x + (Math.random() - 0.5) * 18, mech.y + (Math.random() - 0.5) * 18, mech.z + 16, true);
    addWindShockwave(mech.x, mech.y, 125, 1.8, 260);
    addFlashLight(mech.x, mech.y, mech.z + 20, 1.0, 0.82, 0.42, 165, 3.8, 0.28);
  }
  // Stage 3 (1.38s): Final Core Detonation — Mobile Suit blows apart!
  if (state.dyingStage < 3 && state.dyingElapsed >= 1.38) {
    state.dyingStage = 3;
    mech.destroyed = true;
    state.shake = 15.0;
    spawnMetalSlugExplosion(mech.x, mech.y, mech.z + 20, true);
    spawnMetalSlugExplosion(mech.x + 12, mech.y - 10, mech.z + 12, true);
    spawnMetalSlugExplosion(mech.x - 12, mech.y + 8, mech.z + 26, true);
    addWindShockwave(mech.x, mech.y, 175, 2.4, 310);
    addFlashLight(mech.x, mech.y, mech.z + 24, 1.0, 0.92, 0.65, 220, 4.8, 0.40);
    addScorch(mech.x, mech.y, 34, 0.92);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
      const sp = 75 + Math.random() * 135;
      addParticle({
        x: mech.x, y: mech.y, z: mech.z + 16 + Math.random() * 14,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 60 + Math.random() * 95,
        gravity: 210, bounce: 0.42, size: 7 + Math.random() * 5, sprite: 18, alignVel: true,
        age: 0, life: 0.55 + Math.random() * 0.35, r: 1.0, g: 0.86, b: 0.48, alpha: 1, emissive: true,
      });
    }
  }
  // Stage 4 (2.15s): Smooth fade-in to Mission Failed overlay
  if (state.dyingElapsed >= 2.15) {
    finalizeMissionFailed();
  }
}

function damagePlayer(dmg, ix, iy, iz) {
  if (state.gameOver || state.dying || state.mode !== 'playing') return;
  if (mech.invulnTimer > 0) {
    // Quick Boost I-Frame Dodge Spark!
    addParticle({
      x: mech.x, y: mech.y, z: mech.z + 20, vx: 0, vy: 0, vz: 14,
      size: 14, growRate: 60, sprite: 20, age: 0, life: 0.14,
      r: 0.72, g: 0.96, b: 1.0, alpha: 0.92, emissive: true,
    });
    return;
  }
  const waveDmgMult = 1.0 + Math.max(0, state.wave - 1) * 0.06 * getTierDiffRate();
  let scaledDmg = dmg * waveDmgMult;
  // Melee Swing Hyper-Armor: 40% damage reduction while actively slashing!
  if (mech.axeSwingTime > 0) scaledDmg *= 0.60;
  // Keep fractional AP so armor works equally well against small rapid hits.
  mech.ap = Math.max(0, Math.round(mech.ap*100 - scaledDmg*(100-getActiveUnit().armorPct))/100);
  mech.hitFlash = 0.42;
  state.shake = Math.min(9, state.shake + (dmg >= 40 ? 4.2 : 1.6));
  sfx.playHitClank();

  for (let k = 0; k < 4; k++) {
    const a = Math.random() * 6.28;
    addParticle({
      x: ix, y: iy, z: iz, vx: Math.cos(a) * 65, vy: Math.sin(a) * 65, vz: 42,
      gravity: 185, size: 6, scaleY: 0.45, sprite: 18, alignVel: true,
      age: 0, life: 0.25, r: 1, g: 0.85, b: 0.5, alpha: 1, emissive: true,
    });
  }

  if (mech.ap <= 0) {
    state.dying = true;
    state.dyingElapsed = 0;
    state.dyingStage = 0;
    state.autoFireMg = false;
    state.mouseDownL = false;
    state.mouseDownR = false;
    mech.vulcanBurstTimer = 0;
    mech.hitFlash = 1.0;
    state.hitstop = 0.08;
    state.shake = 12.5;
    // Dramatic fatal hit recoil away from impact
    const kbAng = Math.atan2(mech.y - iy, mech.x - ix);
    mech.vx = Math.cos(kbAng) * 95;
    mech.vy = Math.sin(kbAng) * 95;
    mech.pitch = -0.28;
    state.targetZoom = Math.min(1.75, state.zoom * 1.22);
    hideMegaBossComms();
    sfx.stopBgm();
    spawnMetalSlugExplosion(ix, iy, Math.max(12, iz), true);
    addWindShockwave(mech.x, mech.y, 110, 1.6, 240);
    addFlashLight(mech.x, mech.y, mech.z + 22, 1.0, 0.72, 0.28, 150, 3.6, 0.26);
    syncTouchUiVisibility();
  }
}

// ======================== INPUT & CONTROLS ========================
function startReload() {
  if (mech.reloadTimer > 0 || mech.ammo >= mech.maxAmmo) return;
  mech.reloadTimer = BASE_RELOAD_DUR * mech.reloadMult;
  sfx.playHitClank();
}

window.addEventListener('keydown', (e) => {
  sfx.unlock();
  const code = e.code;

  // Interactive Keyboard / Mouse+KB Keybinding Capture in Key Config Panel!
  if (_kbListeningAction || _kmListeningAction) {
    e.preventDefault();
    if (code === 'Escape') {
      cancelGamepadBind();
      return;
    }
    if (_kmListeningAction) {
      bindKeyInMap(kmMap, KM_ACTION_ORDER, _kmListeningAction, code, saveKmMap);
      _kmListeningAction = null;
    } else if (_kbListeningAction) {
      bindKeyInMap(kbMap, GP_ACTION_ORDER, _kbListeningAction, code, saveKbMap);
      _kbListeningAction = null;
    }
    sfx.playHitClank();
    renderGamepadBindUi();
    return;
  }

  if (state.mode === 'title' && state.settingsFromTitle && code === 'Escape') {
    closePauseMenu();
    return;
  }
  if (state.mode === 'hangar') {
    if (code === 'ArrowLeft' || code === 'KeyA') selectHangarUnit((state.hangarIdx + HANGAR_CATALOG.length - 1) % HANGAR_CATALOG.length);
    else if (code === 'ArrowRight' || code === 'KeyD') selectHangarUnit((state.hangarIdx + 1) % HANGAR_CATALOG.length);
    else if (code === 'Escape') showTitleMenu();
    return;
  }
  if (state.mode !== 'playing') return;

  if (state.gameOver) {
    if (code === 'KeyR' && performance.now() - state.gameOverTs >= 900) resetRun();
    return;
  }
  if (state.dying) return;
  if (code === 'Escape') {
    if (_gpListeningAction || _kbListeningAction || _kmListeningAction) { cancelGamepadBind(); return; }
    if (!upgOverlay.classList.contains('open')) {
      if (!state.pauseMenuOpen) openPauseMenu();
      else if (state.pauseSubPanel === 'gamepad') showPausePanel('settings');
      else if (state.pauseSubPanel !== 'main') showPausePanel('main');
      else closePauseMenu();
    }
    return;
  }
  if (state.paused) {
    if (!state.pauseMenuOpen) {
      if (code === 'KeyZ') chooseUpgrade(0);
      else if (code === 'KeyX') chooseUpgrade(1);
      else if (code === 'KeyV') chooseUpgrade(2);
    }
    return;
  }
  if (state.countdownTimer > 0) return;

  const activeMap = getActivePcBindMap();
  state.keys.add(code);
  if (code === 'Space' || code === activeMap.jump) e.preventDefault();

  if (code === 'KeyG') {
    cycleLighting();
  } else if (code === 'KeyM') {
    toggleMute();
  } else {
    dispatchPcBoundInput(code, activeMap);
  }
});

window.addEventListener('keyup', (e) => state.keys.delete(e.code));

// Mouse button capture for Key Config (Mouse+KB Manual tab!)
window.addEventListener('mousedown', (e) => {
  if (!_kmListeningAction) return;
  if (e.target && e.target.closest && e.target.closest('#btn-pause-gp-back, #btn-gp-reset, .gp-tab-btn')) return;
  e.preventDefault();
  e.stopPropagation();
  const code = `Mouse${e.button}`;
  bindKeyInMap(kmMap, KM_ACTION_ORDER, _kmListeningAction, code, saveKmMap);
  _kmListeningAction = null;
  sfx.playHitClank();
  renderGamepadBindUi();
}, true);

glCanvas.addEventListener('mousemove', (e) => {
  const rect = glCanvas.getBoundingClientRect();
  state.mouseScreenX = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
  state.mouseScreenY = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
  if (state.mode === 'hangar' && e.buttons === 1) {
    state.hangarAutoSpin = false;
    state.hangarViewMode = 'custom';
    syncHangarViewTabs();
    state.hangarAngle -= e.movementX * 0.015;
  }
});

// Hangar mouse wheel zoom + 1-finger touch drag rotation + 2-finger pinch-to-zoom on the 3D viewport!
glCanvas.addEventListener('wheel', (e) => {
  if (state.mode !== 'hangar') return;
  e.preventDefault();
  state.targetZoom = clamp(state.targetZoom - Math.sign(e.deltaY) * 0.22, 0.95, 3.8);
}, { passive: false });
let _hangarTouchX = null;
let _hangarPinchDist = null;
let _hangarPinchZoom = 2.0;
const getTouchPairDist = (touches) => Math.hypot(
  touches[1].clientX - touches[0].clientX,
  touches[1].clientY - touches[0].clientY
);
glCanvas.addEventListener('touchstart', (e) => {
  if (state.mode !== 'hangar') return;
  if (e.touches.length === 2) {
    e.preventDefault();
    _hangarTouchX = null;
    _hangarPinchDist = Math.max(10, getTouchPairDist(e.touches));
    _hangarPinchZoom = state.targetZoom;
  } else if (e.touches.length === 1) {
    _hangarPinchDist = null;
    _hangarTouchX = e.touches[0].clientX;
  }
}, { passive: false });
glCanvas.addEventListener('touchmove', (e) => {
  if (state.mode !== 'hangar') return;
  if (e.touches.length === 2) {
    e.preventDefault();
    const curDist = Math.max(10, getTouchPairDist(e.touches));
    if (_hangarPinchDist === null) {
      _hangarPinchDist = curDist;
      _hangarPinchZoom = state.targetZoom;
    } else {
      const ratio = curDist / _hangarPinchDist;
      state.targetZoom = clamp(_hangarPinchZoom * ratio, 0.95, 3.8);
    }
    return;
  }
  if (_hangarTouchX === null || e.touches.length !== 1) return;
  e.preventDefault();
  const nx = e.touches[0].clientX;
  const dx = nx - _hangarTouchX;
  _hangarTouchX = nx;
  state.hangarAutoSpin = false;
  state.hangarViewMode = 'custom';
  syncHangarViewTabs();
  state.hangarAngle -= dx * 0.018;
}, { passive: false });
glCanvas.addEventListener('touchend', (e) => {
  if (state.mode !== 'hangar') return;
  if (e.touches.length === 1) {
    // Smooth handoff from 2-finger pinch back to 1-finger rotate with zero angle jump!
    _hangarPinchDist = null;
    _hangarTouchX = e.touches[0].clientX;
  } else if (e.touches.length < 2) {
    _hangarPinchDist = null;
    _hangarTouchX = null;
  }
}, { passive: true });
glCanvas.addEventListener('touchcancel', () => {
  _hangarPinchDist = null;
  _hangarTouchX = null;
}, { passive: true });

glCanvas.addEventListener('mousedown', (e) => {
  if (state.mode !== 'playing' || state.paused || state.countdownTimer > 0) return;
  sfx.unlock();
  const code = `Mouse${e.button}`;
  state.mouseButtonsDown.add(code);
  if (e.button === 0) state.mouseDownL = true;
  if (e.button === 2) state.mouseDownR = true;
  if (isPcManualMode()) {
    dispatchPcBoundInput(code, kmMap);
  }
});
window.addEventListener('mouseup', (e) => {
  state.mouseButtonsDown.delete(`Mouse${e.button}`);
  if (e.button === 0) state.mouseDownL = false;
  if (e.button === 2) state.mouseDownR = false;
});
window.addEventListener('blur', () => {
  state.keys.clear();
  state.mouseButtonsDown.clear();
  state.mouseDownL = false;
  state.mouseDownR = false;
});
glCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

function toggleZoom() {
  const presets = getZoomPresets();
  const cur = state.mode === 'playing' ? state.targetZoom : getPreferredBattleZoom();
  let idx = presets.findIndex((z) => Math.abs(z - cur) < 0.05);
  if (idx < 0) idx = 1;
  const next = presets[(idx + 1) % presets.length];
  state.userZoomOverride = next;
  if (state.mode === 'playing') state.targetZoom = next;
  btnZoom.textContent = t('set.zoom_btn', { val: next.toFixed(1) });
  btnZoom.classList.toggle('active', Math.abs(next - getDefaultZoom()) > 0.05);
  savePersistedSettings();
}
function cloneLighting(p) {
  return {
    bg: [...p.bg],
    sunDir: [...p.sunDir],
    sunColor: [...p.sunColor],
    ambColor: [...p.ambColor],
    shadowTint: [...p.shadowTint],
    vignetteTint: [...p.vignetteTint],
    exposure: p.exposure,
  };
}

function getInterpolatedLighting() {
  const target = LIGHTING_PRESETS[state.lightPresetIdx] || LIGHTING_PRESETS[0];
  if (!state.lightFrom || state.lightBlend >= 1.0) return target;
  const u = clamp(state.lightBlend, 0, 1);
  const s = u * u * (3 - 2 * u); // Smoothstep ease-in-out
  const a = state.lightFrom;
  const lerp3 = (v0, v1) => [lerp(v0[0], v1[0], s), lerp(v0[1], v1[1], s), lerp(v0[2], v1[2], s)];
  return {
    bg: lerp3(a.bg, target.bg),
    sunDir: normalize3(lerp3(a.sunDir, target.sunDir)),
    sunColor: lerp3(a.sunColor, target.sunColor),
    ambColor: lerp3(a.ambColor, target.ambColor),
    shadowTint: lerp3(a.shadowTint, target.shadowTint),
    vignetteTint: lerp3(a.vignetteTint, target.vignetteTint),
    exposure: lerp(a.exposure, target.exposure, s),
  };
}

function transitionToLighting(nextIdx, dur = 2.8) {
  state.lightFrom = cloneLighting(getInterpolatedLighting());
  state.lightPresetIdx = nextIdx % LIGHTING_PRESETS.length;
  state.lightBlend = 0;
  state.lightFadeDur = Math.max(0.2, dur);
  if (btnLight) btnLight.textContent = `[G] ${t(`light.${state.lightPresetIdx}`)}`;
}

function cycleLighting() {
  transitionToLighting((state.lightPresetIdx + 1) % LIGHTING_PRESETS.length, 0.9);
  savePersistedSettings();
}
function toggleMute() {
  const m = sfx.toggleMute();
  btnMute.textContent = t('set.mute_btn', { val: m ? 'OFF' : 'ON' });
  btnMute.classList.toggle('active', m);
  savePersistedSettings();
}

function firePlayerHeatRod() {
  if (state.paused || state.countdownTimer > 0 || mech.hitstunTimer > 0 || mech.paralysisTimer > 0) return;
  const target = (state.lockedTarget && state.lockedTarget.hp > 0) ? state.lockedTarget : null;
  const tx = target ? target.x : state.mouseGroundX;
  const ty = target ? target.y : state.mouseGroundY;
  const tz = target ? (target.z + target.height * 0.45) : (state.mouseGroundZ + 14);
  fireHeatRod(mech, true, tx, ty, tz);
}

// ======================== MOBILE / TABLET TOUCH CONTROLS ========================
window.addEventListener('touchstart', () => {
  let changed = false;
  if (!state.isTouchDevice) { state.isTouchDevice = true; changed = true; }
  if (state.gamepadActive) {
    state.gamepadActive = false;
    clearGamepadFocus();
    changed = true;
  }
  if (changed) {
    resizeViewports();
    syncTouchUiVisibility();
  }
}, { passive: true });

if (btnTouchMode) {
  btnTouchMode.addEventListener('click', () => {
    sfx.unlock();
    const order = ['auto', 'on', 'off'];
    state.touchMode = order[(order.indexOf(state.touchMode) + 1) % order.length];
    try { window.localStorage.setItem('gundam_pixel_touch', state.touchMode); } catch {}
    state.userZoomOverride = null;
    savePersistedSettings();
    if (state.mode === 'playing') state.targetZoom = getDefaultZoom();
    resizeViewports();
    applyI18n();
  });
}

if (touchBtnPause) {
  touchBtnPause.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sfx.unlock();
    openPauseMenu();
  });
}

// Left Floating Transparent Joystick (spawns wherever thumb touches on left half — rock-solid iOS/Android multi-touch!)
let joyTouchId = null;
let joyPointerId = null;
let joyOriginX = 0;
let joyOriginY = 0;
const JOY_MAX_R = 46;
const JOY_FOLLOW_R = JOY_MAX_R * 1.35;

if (touchJoyZone && touchJoyBase && touchJoyKnob) {
  const startJoy = (cx, cy) => {
    joyOriginX = cx;
    joyOriginY = cy;
    touchJoyBase.style.left = `${joyOriginX}px`;
    touchJoyBase.style.top = `${joyOriginY}px`;
    touchJoyKnob.style.transform = 'translate(0px, 0px)';
    touchJoyBase.classList.add('visible');
    state.touchMoveX = 0;
    state.touchMoveY = 0;
  };

  const moveJoy = (cx, cy) => {
    let dx = cx - joyOriginX;
    let dy = cy - joyOriginY;
    let dist = Math.hypot(dx, dy);
    // Soft dynamic follow if thumb pulls far beyond outer ring so reverse-direction steering stays instant
    if (dist > JOY_FOLLOW_R) {
      const pull = dist - JOY_FOLLOW_R;
      const vw = window.innerWidth || 844;
      const vh = window.innerHeight || 390;
      joyOriginX = clamp(joyOriginX + (dx / dist) * pull, 34, vw * 0.48);
      joyOriginY = clamp(joyOriginY + (dy / dist) * pull, 40, vh - 34);
      touchJoyBase.style.left = `${joyOriginX.toFixed(1)}px`;
      touchJoyBase.style.top = `${joyOriginY.toFixed(1)}px`;
      dx = cx - joyOriginX;
      dy = cy - joyOriginY;
      dist = Math.hypot(dx, dy);
    }
    if (dist > JOY_MAX_R) {
      dx = (dx / dist) * JOY_MAX_R;
      dy = (dy / dist) * JOY_MAX_R;
    }
    touchJoyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const norm = Math.min(1, dist / JOY_MAX_R);
    if (norm < 0.12) {
      state.touchMoveX = 0;
      state.touchMoveY = 0;
    } else {
      state.touchMoveX = dx / JOY_MAX_R;
      state.touchMoveY = dy / JOY_MAX_R;
    }
  };

  const resetJoy = () => {
    joyTouchId = null;
    joyPointerId = null;
    state.touchMoveX = 0;
    state.touchMoveY = 0;
    touchJoyBase.classList.remove('visible');
    touchJoyKnob.style.transform = 'translate(0px, 0px)';
  };
  _resetJoyTracking = resetJoy;

  // Primary: Native Touch Events tracked on window so multi-touch & iOS Safari edge slides NEVER drop!
  touchJoyZone.addEventListener('touchstart', (e) => {
    if (state.mode !== 'playing' || state.paused || state.gameOver) return;
    e.preventDefault();
    sfx.unlock();
    if (joyTouchId !== null) return;
    const t0 = e.changedTouches[0];
    if (!t0) return;
    joyTouchId = t0.identifier;
    joyPointerId = null;
    startJoy(t0.clientX, t0.clientY);
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (joyTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const ti = e.changedTouches[i];
      if (ti.identifier === joyTouchId) {
        if (e.cancelable) e.preventDefault();
        moveJoy(ti.clientX, ti.clientY);
        break;
      }
    }
  }, { passive: false });

  const endTouchJoy = (e) => {
    if (joyTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId) {
        resetJoy();
        break;
      }
    }
  };
  window.addEventListener('touchend', endTouchJoy, { passive: true });
  window.addEventListener('touchcancel', endTouchJoy, { passive: true });

  // Secondary: Mouse/Pen Pointer fallback (desktop touch-mode testing)
  touchJoyZone.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return; // handled cleanly by native touch events above!
    if (joyPointerId !== null) return;
    if (state.mode !== 'playing' || state.paused || state.gameOver) return;
    e.preventDefault();
    sfx.unlock();
    joyPointerId = e.pointerId;
    try { touchJoyZone.setPointerCapture(e.pointerId); } catch {}
    startJoy(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.pointerId !== joyPointerId) return;
    e.preventDefault();
    moveJoy(e.clientX, e.clientY);
  });

  const endPointerJoy = (e) => {
    if (e.pointerType === 'touch' || e.pointerId !== joyPointerId) return;
    resetJoy();
  };
  window.addEventListener('pointerup', endPointerJoy);
  window.addEventListener('pointercancel', endPointerJoy);
  touchJoyZone.addEventListener('lostpointercapture', endPointerJoy);
}

// Right Fixed 5-Button Action Pad (Upper 3: WPN 1/2/3, Lower 2: SUB / JUMP)
function bindTouchBtn(el, onDown, onUp) {
  if (!el) return;
  let activePid = null;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sfx.unlock();
    if (state.mode !== 'playing' || state.paused || state.gameOver) return;
    activePid = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch {}
    el.classList.add('pressed');
    onDown?.();
  });
  const release = (e) => {
    if (activePid !== null && e.pointerId !== activePid) return;
    activePid = null;
    el.classList.remove('pressed');
    onUp?.();
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
}

// [1] Primary Weapon: Drag DOWN = Auto-Fire ON, Drag UP = Auto-Fire OFF (works for ALL primary weapons, MG + Beam!), Double-Tap = Manual Reload!
if (tbtnW1) {
  let w1Pid = null;
  let w1StartY = 0;
  let w1LastTapTs = 0;
  let w1Dragged = false;

  tbtnW1.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sfx.unlock();
    if (state.mode !== 'playing' || state.paused || state.gameOver) return;
    const nowTs = performance.now();
    // Double-tap Weapon 1 on mobile to manually reload!
    if (nowTs - w1LastTapTs < 320 && mech.ammo < mech.maxAmmo && mech.reloadTimer <= 0) {
      startReload();
    }
    w1LastTapTs = nowTs;

    w1Pid = e.pointerId;
    w1StartY = e.clientY;
    w1Dragged = false;
    try { tbtnW1.setPointerCapture(e.pointerId); } catch {}
    tbtnW1.classList.add('pressed');
    mech.weapon = 1;
    state.touchFire1 = true;
    if (state.countdownTimer <= 0 && getActiveUnit().beam) state.beamClick = true;
  });

  tbtnW1.addEventListener('pointermove', (e) => {
    if (e.pointerId !== w1Pid) return;
    const dy = e.clientY - w1StartY;
    tbtnW1.classList.toggle('pulling', dy >= 10 && !w1Dragged);
    tbtnW1.classList.toggle('pulling-up', dy <= -10 && !w1Dragged);
    if (dy >= 22 && !w1Dragged) {
      w1Dragged = true;
      tbtnW1.classList.remove('pulling', 'pulling-up');
      if (!state.autoFireMg) {
        state.autoFireMg = true;
        sfx.playHitClank();
        updateTouchButtonsUi();
      }
    } else if (dy <= -22 && !w1Dragged) {
      w1Dragged = true;
      tbtnW1.classList.remove('pulling', 'pulling-up');
      if (state.autoFireMg) {
        state.autoFireMg = false;
        sfx.playHitClank();
        updateTouchButtonsUi();
      }
    }
  });

  const endW1 = (e) => {
    if (w1Pid !== null && e.pointerId !== w1Pid) return;
    w1Pid = null;
    tbtnW1.classList.remove('pressed', 'pulling', 'pulling-up');
    state.touchFire1 = false;
  };
  tbtnW1.addEventListener('pointerup', endW1);
  tbtnW1.addEventListener('pointercancel', endW1);
}

bindTouchBtn(tbtnW2, () => {
  mech.weapon = 2;
  state.touchFire2 = true;
  state.lastSkill23Time = state.time;
  if (state.countdownTimer <= 0 && mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) {
    triggerMeleeCombo();
  }
}, () => { state.touchFire2 = false; state.lastSkill23Time = state.time; });

bindTouchBtn(tbtnW3, () => {
  if (state.countdownTimer > 0 || mech.hitstunTimer > 0 || mech.paralysisTimer > 0) return;
  state.lastSkill23Time = state.time;
  const unit = getActiveUnit();
  if (state.unitId === 'gouf') {
    firePlayerHeatRod();
  } else if (unit.builtin3) {
    if (mech.specialAmmo > 0 && mech.twinBazReloadTimer <= 0) {
      mech.weapon = 3;
      state.touchFire3 = true;
      fireSpecialWeapon();
    } else {
      state.waveBannerTimer = 1.1;
      state.waveBannerText = `${t(unit.builtin3.labelKey)} CD ${mech.twinBazReloadTimer.toFixed(1)}s`;
    }
  } else if (mech.specialWeapon && mech.specialAmmo > 0) {
    mech.weapon = 3;
    state.touchFire3 = true;
    fireSpecialWeapon();
  } else {
    state.waveBannerTimer = 1.3;
    state.waveBannerText = unit.hasSpecialWeapons ? t('banner.no_spec_yet') : t('banner.no_spec_gouf');
  }
}, () => { state.touchFire3 = false; state.lastSkill23Time = state.time; });

bindTouchBtn(tbtnSub, () => {
  state.touchSubHeld = true;
  if (state.countdownTimer > 0 || mech.hitstunTimer > 0 || mech.paralysisTimer > 0) return;
  const u = getActiveUnit();
  if (u.vulcan || u.tripleGunSub) triggerAutoSubBurst();
  else if (u.scatterBeamSub) fireScatteringBeam();
  else if (u.sturmFaustSub) fireSturmFaust();
  else fireMissilePods();
}, () => { state.touchSubHeld = false; });

bindTouchBtn(tbtnJump, () => {
  state.touchJumpHeld = true;
}, () => { state.touchJumpHeld = false; });

bindTouchBtn(tbtnDash, () => {
  if (state.countdownTimer <= 0) triggerQuickBoost();
}, null);

const _touchUiCache = {};
function _setTxt(key, el, val) {
  if (el && _touchUiCache[key] !== val) {
    _touchUiCache[key] = val;
    el.textContent = val;
  }
}
function _setCls(key, el, cls, on) {
  const b = !!on;
  if (el && _touchUiCache[key] !== b) {
    _touchUiCache[key] = b;
    el.classList.toggle(cls, b);
  }
}
function _setDisp(key, el, val) {
  if (el && _touchUiCache[key] !== val) {
    _touchUiCache[key] = val;
    el.style.display = val;
  }
}

function updateTouchButtonsUi() {
  if (!touchControlsEl || !touchControlsEl.classList.contains('active')) return;
  const unit = getActiveUnit();

  // [1] Primary Weapon (diff-cached: zero redundant mobile DOM mutations per frame!)
  _setTxt('w1s', tbtnW1Sub, mech.reloadTimer > 0 ? `${mech.reloadTimer.toFixed(1)}s` : `${mech.ammo}`);
  _setCls('w1e', tbtnW1, 'equipped', mech.weapon === 1);
  _setCls('w1a', tbtnW1, 'auto-fire', state.autoFireMg);

  // [2] Melee
  _setTxt('w2s', tbtnW2Sub, mech.axeSwingTime > 0 ? `${mech.axeComboStep + 1}/3` : '');
  _setCls('w2e', tbtnW2, 'equipped', mech.weapon === 2);

  // [3] Gouf = Heat Rod SVG, Others = Heavy Bazooka/Cannon SVG
  const isGouf = state.unitId === 'gouf';
  _setDisp('w3ih', tbtnW3IconHeavy, isGouf ? 'none' : 'block');
  _setDisp('w3iw', tbtnW3IconWhip, isGouf ? 'block' : 'none');
  if (isGouf) {
    const ready = mech.whipCooldown <= 0.01;
    _setTxt('w3s', tbtnW3Sub, ready ? '' : `${mech.whipCooldown.toFixed(1)}s`);
    _setCls('w3e', tbtnW3, 'equipped', ready);
    _setCls('w3d', tbtnW3, 'dimmed', !ready);
  } else if (unit.builtin3) {
    const ready = mech.specialAmmo > 0 && mech.twinBazReloadTimer <= 0;
    _setTxt('w3s', tbtnW3Sub, ready ? (unit.builtin3.twin ? `2×${mech.specialAmmo}` : `${mech.specialAmmo}`) : `${mech.twinBazReloadTimer.toFixed(1)}s`);
    _setCls('w3e', tbtnW3, 'equipped', mech.weapon === 3 && ready);
    _setCls('w3d', tbtnW3, 'dimmed', !ready);
  } else {
    const hasSpec = unit.hasSpecialWeapons && !!mech.specialWeapon && mech.specialAmmo > 0;
    _setTxt('w3s', tbtnW3Sub, hasSpec ? `${mech.specialAmmo}` : '');
    _setCls('w3e', tbtnW3, 'equipped', mech.weapon === 3 && hasSpec);
    _setCls('w3d', tbtnW3, 'dimmed', !hasSpec);
  }

  // [SUB] Sub-Weapon
  let subTxt;
  const isBurstSub = !!(unit.vulcan || unit.tripleGunSub);
  const burstActive = isBurstSub && mech.vulcanBurstTimer > 0.01;
  if (isBurstSub) {
    subTxt = burstActive ? `${mech.vulcanBurstTimer.toFixed(1)}s` : (mech.missileCooldown <= 0.01 ? '3.5s' : `${mech.missileCooldown.toFixed(1)}s`);
  } else if (unit.scatterBeamSub) subTxt = mech.missileCooldown <= 0.01 ? '130°' : `${mech.missileCooldown.toFixed(1)}s`;
  else if (unit.sturmFaustSub) subTxt = mech.missileCooldown <= 0.01 ? '×2' : `${mech.missileCooldown.toFixed(1)}s`;
  else subTxt = mech.missileCooldown <= 0.01 ? `${mech.missileCount}` : `${mech.missileCooldown.toFixed(1)}s`;
  _setTxt('subs', tbtnSubSub, subTxt);
  _setCls('suba', tbtnSub, 'auto-fire', burstActive);
  _setCls('subd', tbtnSub, 'dimmed', !burstActive && mech.missileCooldown > 0.01);

  // [JUMP] Jump / Hover (boost % only)
  _setTxt('jmps', tbtnJumpSub, mech.overheated ? '!' : `${Math.round((mech.boost / Math.max(1, mech.maxBoost)) * 100)}%`);
  _setCls('jmpd', tbtnJump, 'dimmed', mech.overheated);

  // [DASH] Quick Boost Dash cooldown
  const dashDim = mech.overheated || mech.qbCooldown > 0.02 || mech.boost < 18;
  _setTxt('dshs', tbtnDashSub, mech.qbCooldown > 0.05 ? `${mech.qbCooldown.toFixed(1)}s` : '');
  _setCls('dshd', tbtnDash, 'dimmed', dashDim);
}

if (btnZoom) btnZoom.addEventListener('click', toggleZoom);
if (btnLight) btnLight.addEventListener('click', cycleLighting);
if (btnMenu) btnMenu.addEventListener('click', showTitleMenu);
if (btnMute) btnMute.addEventListener('click', toggleMute);
document.getElementById('btn-retry').addEventListener('click', () => {
  if (performance.now() - state.gameOverTs < 850) return;
  sfx.unlock();
  resetRun();
});
document.getElementById('btn-go-menu').addEventListener('click', () => {
  if (performance.now() - state.gameOverTs < 850) return;
  sfx.unlock();
  showTitleMenu();
});

// ======================== PLAYER COMBAT ACTIONS (SHARED ZEON / EFSF) ========================
function triggerQuickBoost() {
  if (state.paused || mech.hitstunTimer > 0 || mech.paralysisTimer > 0 || mech.qbCooldown > 0 || mech.overheated || mech.boost < 18) return;
  mech.boost = Math.max(0, mech.boost - 18);
  if (mech.boost <= 1) mech.overheated = true;
  mech.boostRegenDelay = 0.5;
  mech.qbTimer = 0.24;
  mech.invulnTimer = 0.20; // 0.20s Quick Boost I-Frame!
  mech.qbCooldown = BASE_DASH_CD * mech.qbCdMult;

  let dx = (state.keys.has('KeyD') ? 1 : 0) - (state.keys.has('KeyA') ? 1 : 0) + state.touchMoveX + state.gpMoveX;
  let dy = (state.keys.has('KeyS') ? 1 : 0) - (state.keys.has('KeyW') ? 1 : 0) + state.touchMoveY + state.gpMoveY;
  const dl = Math.hypot(dx, dy);
  if (dl < 0.12) { dx = Math.cos(mech.aimYaw); dy = Math.sin(mech.aimYaw); }
  else { dx /= dl; dy /= dl; }

  mech.vx = dx * 290 * mech.speedMult;
  mech.vy = dy * 290 * mech.speedMult;
  mech.legYaw = Math.atan2(dy, dx);

  sfx.playQuickBoost();
  state.shake = Math.min(8, state.shake + 2.6);
  addWindShockwave(mech.x, mech.y, 120, 1.85, 290);
  if (cityMap.isWater(mech.x, mech.y)) addRipple(mech.x, mech.y, 62);
  addFlashLight(mech.x - dx * 10, mech.y - dy * 10, mech.z + 18, 1.0, 0.65, 0.25, 95, 2.8, 0.22);

  addParticle({
    x: mech.x - dx * 12, y: mech.y - dy * 12, z: mech.z + 18, vx: -dx * 65, vy: -dy * 65, vz: 6,
    size: 11, growRate: 85, sprite: 20, age: 0, life: 0.20,
    r: state.faction === 'efsf' ? 0.55 : 1.0, g: state.faction === 'efsf' ? 0.95 : 0.78, b: state.faction === 'efsf' ? 1.0 : 0.35,
    alpha: 0.95, emissive: true,
  });
  for (let i = 0; i < 8; i++) {
    const a = Math.atan2(-dy, -dx) + (Math.random() - 0.5) * 1.1;
    addParticle({
      x: mech.x - dx * 10, y: mech.y - dy * 10, z: mech.z + 10 + Math.random() * 8,
      vx: Math.cos(a) * (70 + Math.random() * 70), vy: Math.sin(a) * (70 + Math.random() * 70), vz: 12 + Math.random() * 18,
      drag: 3.5, size: 12 + Math.random() * 6, growRate: 14, sprite: 8, animStart: 8, animFrames: 8,
      age: 0, life: 0.45 + Math.random() * 0.2, r: 0.95, g: 0.92, b: 0.88, alpha: 0.85,
    });
  }
}

function playerMotion(salvo=false) {
  const weapon=salvo?3:mech.weapon;
  const heavy=salvo?null:(weapon===3?mech.specialWeapon:null);
  const effFlash=mech.stunImmuneTimer>0?Math.max(mech.hitFlash,.42+.24*Math.sin(state.time*26)):mech.hitFlash;
  return {
    x:mech.x,y:mech.y,z:mech.z,legYaw:mech.legYaw,aimYaw:mech.aimYaw,
    pitch:mech.pitch,roll:mech.roll,time:state.time,hitFlash:effFlash,
    stride:mech.stridePhase,speed:Math.hypot(mech.vx,mech.vy),reverse:mech.reverse,
    air:isSpaceMap()?Math.max(mech.airBlend,0.72):mech.airBlend,dash:mech.dashBlend,vertical:clamp(mech.vz/120,-1,1),
    impact:mech.footImpact,landing:mech.landingSquat,weapon,heavy,
    live:true,template:weapon===1&&getActiveUnit().beam?(mech.beamReady>0?2:1):undefined,
    spray:state.unitId==='ref_gm79',
    launcher:salvo,recoil:mech.recoilR,whip:mech.whipTime>0?1:0,
    reload:weapon===1?clamp(mech.reloadTimer*3,0,1):0,
    range:mech.axeRangeMult, swing:mech.axeSwingTime>0?1-mech.axeSwingTime/mech.axeSwingDur:-1,combo:mech.axeComboStep
  };
}

function currentMuzzle(){
  const id = state.unitId || (state.faction==='zeon'?'zaku':'gm');
  const rig=heroModels[id]?.inspection;
  if(rig){
    const {muzzle}=combatPose(heroModels,id,playerMotion());
    if(muzzle)return muzzle;
  }
  return [mech.muzzlePos.x,mech.muzzlePos.y,mech.muzzlePos.z];
}

function firePrimary() {
  if (mech.reloadTimer > 0) return;
  if (mech.ammo <= 0) { startReload(); return; }
  mech.ammo--;
  if (mech.ammo === 0) startReload();

  const unit = getActiveUnit();
  mech.fireCooldown = unit.baseFireCd / mech.mgRateMult;
  mech.recoilR = 1.0;
  if(unit.beam){
    mech.beamReady=.85;
    sfx.playBeam(unit.id==='ref_rx78' || unit.id==='guncannon');
  }else if(unit.shotgunPellets){
    sfx.playShotgun();
  }else if(!unit.explosivePrimary){
    sfx.playAutocannon(false);
  }

  let tx = state.lockedTarget ? state.lockedTarget.x : state.mouseGroundX;
  let ty = state.lockedTarget ? state.lockedTarget.y : state.mouseGroundY;
  const tz = state.lockedTarget ? (state.lockedTarget.z + state.lockedTarget.height * 0.5) : (state.mouseGroundZ + 4);
  const [mx,my,mz]=currentMuzzle();
  // Moderate velocity lead prediction (65%) on locked moving enemies so MG / Bazooka / Shotgun don't whiff fast bosses
  const leadSpeed = unit.explosivePrimary ? 540 : unit.shotgunPellets ? 540 : (unit.beam?.speed ?? 580);
  if (state.lockedTarget && state.lockedTarget.isEnemy && state.lockedTarget.hp > 0) {
    const rawDist = Math.hypot(tx - mx, ty - my);
    const leadT = clamp(rawDist / leadSpeed, 0, 0.40);
    tx += (state.lockedTarget.vx || 0) * leadT * 0.65;
    ty += (state.lockedTarget.vy || 0) * leadT * 0.65;
  }
  const exactAim = Math.atan2(ty - my, tx - mx) + (unit.beam?0:(Math.random() - 0.5) * 0.036);
  const distXY = Math.max(12, Math.hypot(tx - mx, ty - my));
  const speed = unit.beam?.range ? unit.beam.speed / Math.hypot(1,(tz-mz)/distXY) : unit.beam?.speed ?? 580;
  const vz = unit.beam ? (tz-mz)*speed/distXY : clamp((tz - mz) / Math.max(0.04, distXY / speed), -160, 160);

  if (unit.explosivePrimary) {
    // MS-09 Dom: 360mm Giant Bazooka primary explosive rocket!
    sfx.playMetalSlugExplosion(false);
    state.shake = Math.min(9, state.shake + 3.5);
    const rSpd = 540;
    const rVz = clamp((tz - mz) / Math.max(0.05, distXY / rSpd), -150, 150);
    projectiles.push({
      type: 'bazooka_rocket', friendly: true,
      x: mx, y: my, z: mz, vx: Math.cos(exactAim) * rSpd, vy: Math.sin(exactAim) * rSpd, vz: rVz,
      damage: Math.round(unit.baseDmg * mech.mgDmgMult), age: 0, life: 1.5, smokeTimer: 0,
    });
    addFlashLight(mx, my, mz, 1.0, 0.72, 0.28, 95, 2.5, 0.12);
    return;
  }
  if (unit.shotgunPellets) {
    // MS-18E Kampfer: High-Density 10-Pellet Shotgun Spread (+30% range)!
    const pellets = unit.shotgunPellets;
    const life = unit.shotgunShortRange ? 0.41 : 0.62;
    for (let k = 0; k < pellets; k++) {
      const spreadA = exactAim + (k - (pellets - 1) * 0.5) * 0.064 + (Math.random() - 0.5) * 0.025;
      const pSpd = 540 + (Math.random() - 0.5) * 45;
      projectiles.push({
        type: 'bullet', friendly: true,
        x: mx, y: my, z: mz, vx: Math.cos(spreadA) * pSpd, vy: Math.sin(spreadA) * pSpd, vz,
        damage: Math.round(unit.baseDmg * mech.mgDmgMult), age: 0, life, lit: (k % 2 === 0),
      });
    }
    addFlashLight(mx, my, mz, 1.0, 0.85, 0.42, 95, 2.4, 0.08);
    return;
  }

  projectiles.push({
    type: 'bullet', beam:unit.beam, friendly: true,
    x: mx, y: my, z: mz,
    vx: Math.cos(exactAim) * speed, vy: Math.sin(exactAim) * speed, vz,
    damage: Math.round(unit.baseDmg * mech.mgDmgMult), age: 0,
    life:unit.beam?.range ? (unit.beam.range+unit.beam.length)/unit.beam.speed : 1.25,
    lit: (mech.ammo % 2 === 0),
  });

  if(unit.beam){
    addFlashLight(mx,my,mz,1,.24,.57,Math.min(87,unit.beam.length+25),2,.11);
    addParticle({x:mx,y:my,z:mz,vx:0,vy:0,vz:0,size:unit.beam.width*6,sprite:16,
      rot:exactAim,age:0,life:.065,r:1,g:.28,b:.65,alpha:1,emissive:true});
    return;
  }
  addParticle({
    x: mx, y: my, z: mz, vx: mech.vx * 0.3, vy: mech.vy * 0.3, vz: 0,
    size: 14 + Math.random() * 4, sprite: Math.random() < 0.5 ? 16 : 17, rot: Math.random() * 6.28,
    age: 0, life: 0.055, r: 1, g: 0.96, b: 0.78, alpha: 1, emissive: true,
  });
  addFlashLight(mx, my, mz, 1.0, 0.76, 0.32, 74, 1.8, 0.06);

  const rightA = mech.aimYaw + Math.PI * 0.5 + (Math.random() - 0.5) * 0.4;
  addParticle({
    x: mx - Math.cos(exactAim) * 11, y: my - Math.sin(exactAim) * 11, z: mz + 2,
    vx: Math.cos(rightA) * (35 + Math.random() * 24) + mech.vx * 0.4,
    vy: Math.sin(rightA) * (35 + Math.random() * 24) + mech.vy * 0.4,
    vz: 40 + Math.random() * 25, gravity: 215, bounce: 0.5,
    size: 3.8, scaleY: 0.5, sprite: 18, rotSpeed: 16, age: 0, life: 0.72, r: 1.0, g: 0.85, b: 0.35, alpha: 1,
  });
}

function triggerAutoSubBurst() {
  if (state.paused || mech.vulcanBurstTimer > 0 || mech.missileCooldown > 0) return;
  const u = getActiveUnit();
  mech.vulcanBurstTimer = 3.5;
  mech.missileMaxCd = 2.5 * mech.missileCdMult;
  if (u.vulcan) fireVulcan();
  else if (u.tripleGunSub) fireGoufTripleGun();
}

function fireVulcan() {
  if (mech.vulcanCooldown > 0) return;
  mech.vulcanCooldown = 0.075;
  mech.vulcanSide *= -1;
  const head = heroModels[state.unitId]?.inspection && combatPose(heroModels, state.unitId, playerMotion()).joints.head;
  const offset = head && transformVec3(head.r, 1.65 * mech.vulcanSide, 1.6, 2.85);
  const x = head ? head.p[0] + offset.x : mech.x, y = head ? head.p[1] + offset.y : mech.y, z = head ? head.p[2] + offset.z : mech.z + 40;

  // Canon Head-Vulcan CIWS: auto-intercept incoming enemy missiles within 210 units!
  let interceptProj = null;
  let bestMD = 210;
  for (let k = 0; k < projectiles.length; k++) {
    const ep = projectiles[k];
    if (!ep.friendly && ep.type === 'missile') {
      const md = Math.hypot(ep.x - x, ep.y - y);
      if (md < bestMD) { bestMD = md; interceptProj = ep; }
    }
  }
  if (interceptProj) {
    const yaw = Math.atan2(interceptProj.y - y, interceptProj.x - x);
    const dx = interceptProj.x - x, dy = interceptProj.y - y, dz = interceptProj.z - z;
    const speed = 560 / Math.max(1, Math.hypot(dx, dy, dz));
    const flat = Math.hypot(dx, dy) * speed;
    projectiles.push({
      type: 'bullet', friendly: true, vulcan: true, dmgKind: 'sub', x, y, z,
      vx: flat * Math.cos(yaw), vy: flat * Math.sin(yaw), vz: dz * speed,
      damage: Math.round(10 * mech.specialDmgMult), age: 0, life: 0.45,
    });
    // Shoot down the missile cleanly!
    interceptProj.life = 0;
    spawnMetalSlugExplosion(interceptProj.x, interceptProj.y, interceptProj.z, false);
    addParticle({ x, y, z, vx: 0, vy: 0, vz: 0, size: 10.5, sprite: 16, rot: yaw, age: 0, life: 0.05, r: 1.0, g: 0.94, b: 0.12, alpha: 1, emissive: true });
    addFlashLight(x, y, z, 1.0, 0.90, 0.10, 42, 1.25, 0.045);
    sfx.playAutocannon(true);
    return;
  }

  const target = (state.lockedTarget && state.lockedTarget.hp > 0) ? state.lockedTarget : null;
  let tx = target ? target.x : state.mouseGroundX;
  let ty = target ? target.y : state.mouseGroundY;
  const tz = target ? (target.z + target.height * 0.5) : (state.mouseGroundZ + 4);
  if (target && target.isEnemy) {
    const leadT = clamp(Math.hypot(tx - x, ty - y) / 540, 0, 0.35);
    tx += (target.vx || 0) * leadT * 0.65;
    ty += (target.vy || 0) * leadT * 0.65;
  }
  const dx = tx - x, dy = ty - y, dz = tz - z;
  const yaw = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.042;
  const speed = 540 / Math.max(1, Math.hypot(dx, dy, dz));
  const flat = Math.hypot(dx, dy) * speed;
  projectiles.push({
    type: 'bullet', friendly: true, vulcan: true, dmgKind: 'sub', x, y, z,
    vx: flat * Math.cos(yaw), vy: flat * Math.sin(yaw), vz: dz * speed,
    damage: Math.round(10 * mech.specialDmgMult), age: 0, life: 0.9,
  });
  addParticle({ x, y, z, vx: 0, vy: 0, vz: 0, size: 10.5, sprite: 16, rot: yaw, age: 0, life: 0.05, r: 1.0, g: 0.94, b: 0.12, alpha: 1, emissive: true });
  addFlashLight(x, y, z, 1.0, 0.90, 0.10, 42, 1.25, 0.045);
  sfx.playAutocannon(true);
}

function fireGoufTripleGun() {
  if (mech.vulcanCooldown > 0) return;
  mech.vulcanCooldown = 0.27;
  // MS-07B-3 Gouf Custom Canon Left-Forearm 3-Barrel 35mm Machine Gun (3 parallel high-velocity shells!)
  const perpA = mech.aimYaw + Math.PI * 0.5;
  const ox = mech.x + Math.cos(mech.aimYaw) * 14 - Math.cos(perpA) * 9;
  const oy = mech.y + Math.sin(mech.aimYaw) * 14 - Math.sin(perpA) * 9;
  const oz = mech.z + 20;
  const target = (state.lockedTarget && state.lockedTarget.hp > 0) ? state.lockedTarget : null;
  let tx = target ? target.x : state.mouseGroundX;
  let ty = target ? target.y : state.mouseGroundY;
  const tz = target ? (target.z + target.height * 0.5) : (state.mouseGroundZ + 4);
  if (target && target.isEnemy) {
    const leadT = clamp(Math.hypot(tx - ox, ty - oy) / 560, 0, 0.35);
    tx += (target.vx || 0) * leadT * 0.65;
    ty += (target.vy || 0) * leadT * 0.65;
  }
  const baseYaw = Math.atan2(ty - oy, tx - ox);
  const distXY = Math.max(12, Math.hypot(tx - ox, ty - oy));
  const spd = 560;
  const vz = clamp((tz - oz) / Math.max(0.04, distXY / spd), -150, 150);
  const dmg = Math.round(12 * mech.specialDmgMult);
  for (let b = -1; b <= 1; b++) {
    const yaw = baseYaw + b * 0.022 + (Math.random() - 0.5) * 0.012;
    const lx = ox + Math.cos(perpA) * (b * 2.4);
    const ly = oy + Math.sin(perpA) * (b * 2.4);
    projectiles.push({
      type: 'bullet', friendly: true, vulcan: true, dmgKind: 'sub',
      x: lx, y: ly, z: oz + (b === 0 ? 1.5 : -0.5),
      vx: Math.cos(yaw) * spd, vy: Math.sin(yaw) * spd, vz,
      damage: dmg, age: 0, life: 0.78,
    });
  }
  addParticle({ x: ox, y: oy, z: oz, vx: 0, vy: 0, vz: 0, size: 14, sprite: 16, rot: baseYaw, age: 0, life: 0.06, r: 1.0, g: 0.78, b: 0.20, alpha: 1, emissive: true });
  addFlashLight(ox, oy, oz, 1.0, 0.76, 0.18, 54, 1.5, 0.055);
  sfx.playAutocannon(true);
}

function fireScatteringBeam() {
  if (state.paused || mech.missileCooldown > 0) return;
  mech.missileMaxCd = 6.0 * mech.missileCdMult;
  mech.missileCooldown = mech.missileMaxCd;

  const range = MELEE_DASH_MAX_DIST * mech.speedMult + 35 * mech.axeRangeMult + 18;
  const halfCone = (65 * Math.PI) / 180; // 130-degree forward fan cone
  const ox = mech.x + Math.cos(mech.aimYaw) * 10;
  const oy = mech.y + Math.sin(mech.aimYaw) * 10;
  const oz = mech.z + 24;

  sfx.playBeam(true);
  state.shake = Math.min(8, state.shake + 3.2);
  addFlashLight(ox, oy, oz, 1.0, 0.94, 0.45, 165, 4.0, 0.28);
  addWindShockwave(ox, oy, 110, 1.5, 260);

  // Golden 130° Scattering Beam Flash Rays VFX
  for (let i = 0; i < 22; i++) {
    const u = i / 21;
    const ang = mech.aimYaw + (u - 0.5) * (halfCone * 2);
    const spd = 290 + (i % 3) * 55;
    addParticle({
      x: ox, y: oy, z: oz + (Math.random() - 0.5) * 4,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, vz: (Math.random() - 0.5) * 24,
      drag: 1.6, size: 12 + (i % 2) * 4, growRate: 16, sprite: 16, rot: ang,
      age: 0, life: clamp(range / spd, 0.22, 0.40),
      r: 1.0, g: 0.95, b: 0.48, alpha: 0.96, emissive: true,
    });
  }

  for (const t of destructibles) {
    if (!t.isEnemy || t.hp <= 0) continue;
    const dx = t.x - mech.x, dy = t.y - mech.y;
    const d = Math.hypot(dx, dy) - (t.radius || 0);
    if (d <= range) {
      const angDiff = Math.abs(wrapAngle(Math.atan2(dy, dx) - mech.aimYaw));
      if (angDiff <= halfCone) {
        damageTarget(t, Math.round(75 * mech.specialDmgMult), t.x, t.y, (t.z || 0) + 18, 0, 0, 'sub');
        if (t.hp > 0) applyParalysis(t, false, 2.0);
      }
    }
  }
}

function fireSturmFaust() {
  if (state.paused || mech.missileCooldown > 0) return;
  mech.missileMaxCd = BASE_MISSILE_CD * mech.missileCdMult;
  mech.missileCooldown = mech.missileMaxCd;

  const target = state.lockedTarget;
  const aimX = target ? target.x : state.mouseGroundX;
  const aimY = target ? target.y : state.mouseGroundY;
  const aimZ = target ? (target.z + target.height * 0.48) : (state.mouseGroundZ + 6);
  state.missileMarkers.push({ x: aimX, y: aimY, z: aimZ, targetRef: target, life: 0.9, maxLife: 0.9 });

  for (let i = 0; i < 2; i++) {
    delayedBlasts.push({
      delay: i * 0.085,
      fn: () => {
        if (state.gameOver || state.mode !== 'playing') return;
        sfx.playMissileLaunch();
        const side = i === 0 ? 1 : -1;
        const perpA = mech.aimYaw + Math.PI * 0.5;
        const lx = mech.x + Math.cos(mech.aimYaw) * 14 + Math.cos(perpA) * 6.5 * side;
        const ly = mech.y + Math.sin(mech.aimYaw) * 14 + Math.sin(perpA) * 6.5 * side;
        const lz = mech.z + 21;
        let tx = (target && target.hp > 0) ? target.x : aimX;
        let ty = (target && target.hp > 0) ? target.y : aimY;
        const tz = (target && target.hp > 0) ? (target.z + target.height * 0.48) : aimZ;
        const rSpd = 490;
        if (target && target.isEnemy && target.hp > 0) {
          const leadT = clamp(Math.hypot(tx - lx, ty - ly) / rSpd, 0, 0.4);
          tx += (target.vx || 0) * leadT * 0.85;
          ty += (target.vy || 0) * leadT * 0.85;
        }
        const a = Math.atan2(ty - ly, tx - lx) + side * 0.025;
        const dXY = Math.max(12, Math.hypot(tx - lx, ty - ly));
        const vz = clamp((tz - lz) / Math.max(0.05, dXY / rSpd), -160, 160);
        projectiles.push({
          type: 'bazooka_rocket', friendly: true, dmgKind: 'sub',
          x: lx, y: ly, z: lz, vx: Math.cos(a) * rSpd, vy: Math.sin(a) * rSpd, vz,
          damage: Math.round(205 * mech.specialDmgMult), age: 0, life: 1.5, smokeTimer: 0,
        });
        addFlashLight(lx, ly, lz, 1.0, 0.72, 0.30, 85, 2.2, 0.12);
        addParticle({
          x: lx, y: ly, z: lz, vx: -Math.cos(a) * 26, vy: -Math.sin(a) * 26, vz: 14,
          size: 13, growRate: 12, sprite: 22, age: 0, life: 0.28, r: 1, g: 0.92, b: 0.82, alpha: 0.95,
        });
      },
    });
  }
}

function fireMissilePods() {
  if(getActiveUnit().vulcan) return;
  if (state.paused || mech.missileCooldown > 0) return;
  mech.missileMaxCd = BASE_MISSILE_CD * mech.missileCdMult;
  mech.missileCooldown = mech.missileMaxCd;

  const target = state.lockedTarget;
  const aimX = target ? target.x : state.mouseGroundX;
  const aimY = target ? target.y : state.mouseGroundY;
  const aimZ = target ? (target.z + target.height * 0.45) : state.mouseGroundZ;
  const count = mech.missileCount;
  if(state.faction==='efsf')mech.salvoTime=.48+count*.048;

  state.missileMarkers.push({ x: aimX, y: aimY, z: aimZ, targetRef: target, life: 1.1, maxLife: 1.1 });

  for (let i = 0; i < count; i++) {
    delayedBlasts.push({
      delay: i * 0.048,
      fn: () => {
        if (state.gameOver || state.mode !== 'playing') return;
        sfx.playMissileLaunch();
        const side = (i % 2 === 0) ? 1 : -1;
        const sideAngle = mech.legYaw + Math.PI * 0.5 * side;
        let launchX = mech.x + Math.cos(sideAngle) * 10 + Math.cos(mech.aimYaw) * 4;
        let launchY = mech.y + Math.sin(sideAngle) * 10 + Math.sin(mech.aimYaw) * 4;
        let launchZ = state.faction === 'zeon' ? (mech.z + 7 + (i % 3) * 2) : (mech.z + 24 + (i % 2) * 3);
        const uid = state.unitId;
        if (uid === 'char' && heroModels.char?.inspection) {
          const { joints } = combatPose(heroModels, 'char', playerMotion());
          if (joints.shoulderR) {
            const tx = [-8.2, -6.2, -4.2, -2.2, -0.2][i % 5];
            const { p, r } = joints.shoulderR;
            const off = transformVec3(r, tx, 1.9, 5.3);
            launchX = p[0] + off.x; launchY = p[1] + off.y; launchZ = p[2] + off.z;
          }
        } else if (state.faction==='efsf' && heroModels[uid]?.inspection) {
          const { equipment } = pose(uid, heroModels[uid].inspection.bones, playerMotion(true));
          if (equipment.supplyLauncher) {
            const tube = [[2.67,3.83],[2.66,5.77],[.92,7.51],[-1.02,7.51],[-2.77,5.76],[-2.77,3.81]][i%6];
            const { p, r } = equipment.supplyLauncher;
            const off = transformVec3(r, tube[0], 4.3, tube[1]);
            launchX = p[0] + off.x; launchY = p[1] + off.y; launchZ = p[2] + off.z;
          }
        }
        const fan = (i - (count - 1) * 0.5) * 0.26;
        const initA = mech.aimYaw + fan;
        const tightScatter = target ? 3 : 7;

        projectiles.push({
          type: 'missile', friendly: true, dmgKind: 'sub',
          x: launchX, y: launchY, z: launchZ,
          vx: Math.cos(initA) * 125, vy: Math.sin(initA) * 125, vz: 95 + (i % 3) * 16,
          targetRef: target, tx: aimX + (Math.random() - 0.5) * tightScatter,
          ty: aimY + (Math.random() - 0.5) * tightScatter, tz: aimZ + 2,
          damage: Math.round(75 * mech.specialDmgMult), age: 0, life: 2.2, smokeTimer: 0,
        });
        addParticle({
          x: launchX, y: launchY, z: launchZ,
          vx: -Math.cos(mech.aimYaw) * 22, vy: -Math.sin(mech.aimYaw) * 22, vz: 18,
          size: 12, growRate: 12, sprite: 22, age: 0, life: 0.26, r: 1, g: 0.92, b: 0.8, alpha: 0.95,
        });
      },
    });
  }
}

function fireSpecialWeapon() {
  const unit = getActiveUnit();
  const b3 = unit.builtin3;
  if (state.paused || mech.specialCooldown > 0 || !mech.specialWeapon || mech.specialAmmo <= 0) return;
  if (b3 && mech.twinBazReloadTimer > 0) return;

  const [mx,my,mz]=currentMuzzle();
  const isBazooka = mech.specialWeapon === 'bazooka';
  const projSpeed = isBazooka ? 470 : 980;
  let tx = state.lockedTarget ? state.lockedTarget.x : state.mouseGroundX;
  let ty = state.lockedTarget ? state.lockedTarget.y : state.mouseGroundY;
  const tz = state.lockedTarget ? (state.lockedTarget.z + state.lockedTarget.height * 0.48) : (state.mouseGroundZ + 6);
  // Velocity lead prediction on moving enemy targets so Bazooka & 180mm Cannon hit reliably!
  if (state.lockedTarget && state.lockedTarget.isEnemy && state.lockedTarget.hp > 0) {
    const rawDist = Math.hypot(tx - mx, ty - my);
    const leadT = clamp(rawDist / projSpeed, 0, 0.45);
    tx += (state.lockedTarget.vx || 0) * leadT * 0.85;
    ty += (state.lockedTarget.vy || 0) * leadT * 0.85;
  }
  const aim = Math.atan2(ty - my, tx - mx);
  mech.aimYaw = aim; // Snap upper body toward fired shot cleanly
  const distXY = Math.max(14, Math.hypot(tx - mx, ty - my));

  mech.specialAmmo--;
  mech.recoilR = 1.4;

  if (isBazooka) {
    mech.specialCooldown = b3?.twin ? 0.78 : 0.85;
    sfx.playMetalSlugExplosion(false);
    state.shake = Math.min(11, state.shake + 5.2);
    const speed = b3?.speed || projSpeed;
    const vz = clamp((tz - mz) / Math.max(0.05, distXY / speed), -150, 150);
    if (b3?.twin) {
      const perpX = -Math.sin(aim), perpY = Math.cos(aim);
      const lat = b3.lat || 10.2;
      const zOff = b3.zOff || 0;
      for (const side of [-1, 1]) {
        const sAim = aim + side * 0.015;
        projectiles.push({
          type: 'bazooka_rocket', friendly: true, dmgKind: 'heavy',
          x: mx + perpX * lat * side, y: my + perpY * lat * side, z: mz + zOff,
          vx: Math.cos(sAim) * speed, vy: Math.sin(sAim) * speed, vz,
          damage: Math.round((b3.dmg || 190) * mech.specialDmgMult), age: 0, life: 1.8, smokeTimer: 0,
        });
      }
    } else {
      projectiles.push({
        type: 'bazooka_rocket', friendly: true, dmgKind: 'heavy',
        x: mx, y: my, z: mz, vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed, vz,
        damage: Math.round((b3 ? b3.dmg : 350) * mech.specialDmgMult), age: 0, life: 1.8, smokeTimer: 0,
      });
    }
    addParticle({
      x: mx, y: my, z: mz, vx: Math.cos(aim) * 40, vy: Math.sin(aim) * 40, vz: 6,
      size: 22, growRate: 24, sprite: 16, rot: Math.random() * 6.28,
      age: 0, life: 0.12, r: 1, g: 0.92, b: 0.65, alpha: 1, emissive: true,
    });
    addFlashLight(mx, my, mz, 1.0, 0.72, 0.28, 120, 3.0, 0.16);
    const bx = mech.x - Math.cos(aim) * 18, by = mech.y - Math.sin(aim) * 18;
    for (let i = 0; i < 6; i++) {
      const ba = aim + Math.PI + (Math.random() - 0.5) * 0.7;
      addParticle({
        x: bx, y: by, z: mz + 2, vx: Math.cos(ba) * (75 + Math.random() * 60), vy: Math.sin(ba) * (75 + Math.random() * 60),
        vz: 10 + Math.random() * 14, drag: 3.2, size: 14 + Math.random() * 6, growRate: 18,
        sprite: i < 2 ? 24 : 8, animStart: i < 2 ? 24 : 8, animFrames: i < 2 ? 4 : 8,
        age: 0, life: 0.42 + Math.random() * 0.2, r: 1, g: 0.9, b: 0.8, alpha: 0.92,
      });
    }
    addWindShockwave(mech.x, mech.y, 92, 1.4, 240);
  } else {
    mech.specialCooldown = 0.95;
    sfx.playMetalSlugExplosion(false);
    sfx.playAutocannon();
    state.shake = Math.min(11, state.shake + 6.0);
    mech.vx -= Math.cos(aim) * 85;
    mech.vy -= Math.sin(aim) * 85;
    const speed = 980;
    const vz = clamp((tz - mz) / Math.max(0.03, distXY / speed), -240, 240);
    projectiles.push({
      type: 'asr_slug', friendly: true, dmgKind: 'heavy',
      x: mx, y: my, z: mz, vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed, vz,
      damage: Math.round((b3 ? b3.dmg : 400) * mech.specialDmgMult), age: 0, life: 0.9, hitIds: new Set(), trailTimer: 0,
    });
    addParticle({
      x: mx, y: my, z: mz, vx: 0, vy: 0, vz: 0, size: 28, growRate: 28, sprite: 17, rot: aim,
      age: 0, life: 0.11, r: 1, g: 0.98, b: 0.82, alpha: 1, emissive: true,
    });
    addParticle({
      x: mx + Math.cos(aim) * 14, y: my + Math.sin(aim) * 14, z: mz,
      vx: Math.cos(aim) * 40, vy: Math.sin(aim) * 40, vz: 0, size: 12, growRate: 95, sprite: 20,
      age: 0, life: 0.20, r: 1.0, g: 0.92, b: 0.65, alpha: 0.95, emissive: true,
    });
    addFlashLight(mx, my, mz, 1.0, 0.9, 0.55, 145, 3.6, 0.15);
    addWindShockwave(mx, my, 105, 1.6, 300);
  }

  if (mech.specialAmmo <= 0) {
    if (b3) {
      mech.twinBazReloadTimer = Math.max(2.5, b3.cd * mech.missileCdMult);
      delayedBlasts.push({
        delay: 0.25,
        fn: () => {
          if (mech.specialAmmo <= 0 && mech.weapon === 3) mech.weapon = 1;
        },
      });
    } else {
      const usedName = mech.specialWeapon === 'bazooka'
        ? getLocalizedHeavy(state.faction, 'A').short
        : getLocalizedHeavy(state.faction, 'B').short;
      delayedBlasts.push({
        delay: 0.35,
        fn: () => {
          if (mech.specialAmmo <= 0) {
            mech.specialWeapon = null;
            if (mech.weapon === 3) mech.weapon = 1;
            state.waveBannerTimer = 1.8;
            state.waveBannerText = t('banner.spec_empty', { weapon: usedName, rifle: getLocalizedWeaponLabel(getActiveUnit()).rifle });
          }
        },
      });
    }
  }
}

function triggerMeleeCombo() {
  if (mech.hitstunTimer > 0 || mech.paralysisTimer > 0 || mech.axeCooldown > 0 || mech.axeSwingTime > 0) return;
  startStrike(0);
}

function startStrike(step) {
  mech.axeComboStep = step;
  mech.axeSwingDur = strikes[step].duration / mech.axeSpeedMult;
  mech.axeSwingTime = mech.axeSwingDur;
  mech.axeCooldown = mech.axeSwingDur + (step === 2 ? 0.22 / mech.axeSpeedMult : 0);
  mech.axeHitApplied = false;
  mech.meleeDashTimer = 0;
  sfx.playPlasmaBlade();

  // Only Strike 1 (step === 0) can trigger the weakened short-range cursor-targeted dash (with independent anti-spam CD)!
  if (step === 0) {
    const target = (state.lockedTarget && state.lockedTarget.hp > 0) ? state.lockedTarget : null;
    const tx = target ? target.x : state.mouseGroundX;
    const ty = target ? target.y : state.mouseGroundY;
    const stopDist = target ? (target.radius + 18) : 14;
    const dx = tx - mech.x;
    const dy = ty - mech.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 4) {
      const ang = Math.atan2(dy, dx);
      mech.aimYaw = ang;
      mech.legYaw = lerpAngle(mech.legYaw, ang, 0.72);
    }

    const maxDash = MELEE_DASH_MAX_DIST * mech.speedMult; // Matches normal Quick Boost distance (~68 units), slightly slower & controlled!
    const travel = clamp(dist - stopDist, 0, maxDash);
    const dashDur = Math.min(0.24, strikes[0].hit * mech.axeSwingDur * 1.15);

    if (mech.meleeDashCooldown <= 0 && travel > 8) {
      const speed = clamp(travel / dashDur, 180, 255) * mech.speedMult;
      mech.vx = Math.cos(mech.aimYaw) * speed;
      mech.vy = Math.sin(mech.aimYaw) * speed;
      mech.meleeDashTimer = dashDur;
      mech.meleeDashCooldown = 1.45; // Independent of weapon-swap so Strike 1 dash cannot be cancel-spammed!
      mech.meleeDashTx = tx;
      mech.meleeDashTy = ty;
      mech.meleeDashStop = stopDist;

      // Subtle weakened thruster puff for Strike 1 gap-closer
      const bx = mech.x - Math.cos(mech.aimYaw) * 10;
      const by = mech.y - Math.sin(mech.aimYaw) * 10;
      addWindShockwave(mech.x, mech.y, 58, 0.85, 200);
      addFlashLight(bx, by, mech.z + 17, 1.0, 0.68, 0.28, 56, 1.4, 0.12);
      addParticle({
        x: bx, y: by, z: mech.z + 17, vx: -Math.cos(mech.aimYaw) * 42, vy: -Math.sin(mech.aimYaw) * 42, vz: 4,
        size: 7.5, growRate: 48, sprite: 20, age: 0, life: 0.14,
        r: state.faction === 'efsf' ? 0.55 : 1.0, g: state.faction === 'efsf' ? 0.95 : 0.78, b: state.faction === 'efsf' ? 1.0 : 0.35,
        alpha: 0.85, emissive: true,
      });
    } else {
      const lunge = 68 * mech.speedMult;
      mech.vx = Math.cos(mech.aimYaw) * lunge;
      mech.vy = Math.sin(mech.aimYaw) * lunge;
    }
  } else {
    // Strikes 2 & 3: NO dash effect — normal grounded follow-up steps only
    const lunge = [0, 34, 56][step] * mech.speedMult;
    mech.vx = Math.cos(mech.aimYaw) * lunge;
    mech.vy = Math.sin(mech.aimYaw) * lunge;
  }

  if (step === 2 && mech.grounded) { mech.vz = 68; mech.grounded = false; }
}

function executeMeleeStrikeHit() {
  const step = mech.axeComboStep;
  const isSlam = step === 2;
  const reach = (isSlam ? 45 : 35) * mech.axeRangeMult;
  const sx = mech.x + Math.cos(mech.aimYaw) * reach * 0.82;
  const sy = mech.y + Math.sin(mech.aimYaw) * reach * 0.82;
  const sz = mech.z + (isSlam ? 14 : 20);
  const mc = getActiveUnit().meleeColor;

  addFlashLight(sx, sy, sz, mc[0], mc[1], mc[2], isSlam ? 120 : 95, isSlam ? 3.5 : 2.8, 0.22);
  addWindShockwave(sx, sy, isSlam ? 115 : 88, isSlam ? 1.8 : 1.4, 260);
  if (isSlam) {
    addScorch(sx, sy, 20, 0.78);
    if (cityMap.isWater(sx, sy)) addRipple(sx, sy, 54);
    state.shake = Math.min(9, state.shake + 4.0);
  }

  const activeUnit = getActiveUnit();
  const baseDmg = (isSlam ? 215 : 145) * (activeUnit.meleeMult || 1.0) * mech.axeDmgMult;

  // Melee Blade Cleave: slice incoming small enemy projectiles out of the air!
  for (let pi = projectiles.length - 1; pi >= 0; pi--) {
    const ep = projectiles[pi];
    if (!ep.friendly && !ep.beam && Math.hypot(ep.x - sx, ep.y - sy) < reach + 20 && Math.abs(ep.z - sz) < 34) {
      addParticle({
        x: ep.x, y: ep.y, z: ep.z, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, vz: 28,
        size: 11, growRate: 24, sprite: 20, age: 0, life: 0.14, r: 1.0, g: 0.92, b: 0.45, alpha: 0.95, emissive: true,
      });
      projectiles.splice(pi, 1);
    }
  }

  let landed = false;
  for (const t of destructibles) {
    if (t.hp <= 0) continue;
    const d = Math.hypot(t.x - sx, t.y - sy);
    if (d < t.radius + reach && Math.abs((t.z + t.height * 0.45) - sz) < 34) {
      // Execution Bonus (+40%) on Paralyzed / Heavy-Stunned enemies (Gouf Heat Rod / Dom Scatter Beam combo!)
      const isCrowdControlled = (t.paralysisTimer || 0) > 0 || (t.hitstunTimer || 0) > 0.35;
      const dmg = Math.round(baseDmg * (isCrowdControlled ? 1.40 : 1.0));
      const wasAlive = t.hp > 0;
      // Melee applies 4.0s Armor Break (+30% all damage taken & shatters Boss ranged armor!)
      if (t.isEnemy) {
        t.armorBreakTimer = Math.max(t.armorBreakTimer || 0, 4.0);
        if (t.isBoss) {
          addParticle({
            x: t.x, y: t.y, z: t.z + 24, vx: 0, vy: 0, vz: 22,
            size: 18, growRate: 34, sprite: 20, age: 0, life: 0.22,
            r: 1.0, g: 0.65, b: 0.18, alpha: 0.95, emissive: true,
          });
        }
      }
      damageTarget(t, dmg, t.x, t.y, t.z + 14, isSlam ? 180 : 110, mech.aimYaw, 'melee');
      if (t.isEnemy && t.hp > 0) applyMeleeHitstun(t, false);
      // Melee Grunt Kill Sustain (+25 AP)
      if (wasAlive && t.hp <= 0 && t.isEnemy && !t.isBoss) {
        mech.ap = Math.min(mech.maxAp, mech.ap + 25);
      }
      landed = true;
    }
  }
  if (landed) {
    // Refund +18% Boost per landed slash so player can always Quick Boost out cleanly!
    mech.boost = Math.min(mech.maxBoost, mech.boost + mech.maxBoost * 0.18);
    mech.overheated = false;
    state.hitstop = Math.max(state.hitstop, isSlam ? 0.048 : 0.028);
    state.shake = Math.min(10, state.shake + 4.5);
  }
}

// ======================== COLLISION HELPERS ========================
function getFloorHeightAt(x, y, currentZ) {
  if (!getActiveMap().hasBuildings) return 0;
  let floorZ = 0;
  for (const sb of staticBuildings) {
    for (const c of sb.colliders) {
      if (x >= c.x0 - 8 && x <= c.x1 + 8 && y >= c.y0 - 8 && y <= c.y1 + 8) {
        if (currentZ >= c.z1 - 5) floorZ = Math.max(floorZ, c.z1);
      }
    }
  }
  return floorZ;
}

function getCursorSurface(sx, sy) {
  if (getActiveMap().hasBuildings) {
    for (const zTest of [34, 28, 24, 16, 15]) {
      const p = screenToWorld(sx, sy, state.camX, state.camY, state.zoom, zTest);
      for (const sb of staticBuildings) {
        for (const c of sb.colliders) {
          if (Math.abs(c.z1 - zTest) <= 2 && p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1) {
            return { x: p.x, y: p.y, z: c.z1 };
          }
        }
      }
    }
  }
  const baseZ = isSpaceMap() ? 12 : 0;
  const g = screenToWorld(sx, sy, state.camX, state.camY, state.zoom, baseZ);
  return { x: g.x, y: g.y, z: baseZ };
}

function resolveBuildingCollisions(ent, radius) {
  if (!getActiveMap().hasBuildings) return;
  for (const sb of staticBuildings) {
    for (const c of sb.colliders) {
      if (ent.z >= c.z1 - 4 || ent.z + 32 <= c.z0) continue;
      const cx = clamp(ent.x, c.x0, c.x1);
      const cy = clamp(ent.y, c.y0, c.y1);
      const dx = ent.x - cx, dy = ent.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2) || 0.001;
        const push = radius - d;
        ent.x += (dx / d) * push;
        ent.y += (dy / d) * push;
      }
    }
  }
}

function hitBuilding(x, y, z) {
  if (!getActiveMap().hasBuildings) return false;
  for (const sb of staticBuildings) {
    for (const c of sb.colliders) {
      if (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1 && z >= c.z0 && z <= c.z1) return true;
    }
  }
  return false;
}

// ======================== SIMULATION UPDATE ========================
function update(dt) {
  state.time += dt;
  state.zoom = lerp(state.zoom, state.targetZoom, Math.min(1, dt * 8));

  // Always decay screen shake cleanly (including during hitstop or post-death), and hard-zero on Pause / non-playing modes!
  if (state.mode !== 'playing' || (state.paused && !state.gameOver)) {
    state.shake = 0;
  } else if (state.shake > 0) {
    state.shake = Math.max(0, state.shake - dt * (state.dying ? 14 : 26));
    if (state.shake < 0.05) state.shake = 0;
  }

  // Idle / Hangar Background Updates
  for (const a of floatingAsh) {
    a.x += (a.vx + Math.sin(state.time + a.phase) * 5) * dt;
    a.y += (a.vy + Math.cos(state.time * 0.8 + a.phase) * 3) * dt;
    a.z += Math.sin(state.time * 1.4 + a.phase) * 4 * dt;
    if (a.x > WORLD_W - 140) a.x -= (WORLD_W - 280);
    if (a.y > WORLD_H - 140) a.y -= (WORLD_H - 280);
  }

  if (state.mode === 'hangar') {
    if (state.hangarAutoSpin) state.hangarAngle += dt * 0.72;
    if (state.hangarAttackTimer > 0) {
      state.hangarAttackTimer = Math.max(0, state.hangarAttackTimer - dt);
      if (state.hangarAttackTimer <= 0) {
        state.hangarAction = 'idle';
        renderHangarSelectors();
      } else {
        updateHangarDemoUi();
      }
    }
    // Live Hangar Weapon Firing: Exact 3D Muzzle Alignment + Twin 880mm Shells + 1s Continuous Warship Beams!
    const hItem = HANGAR_CATALOG[state.hangarIdx];
    if (state.hangarAction === 'attack' && state.hangarAttackTimer > 0 && hItem && !state.hangarRigMode) {
      hangarShotCd -= dt;
      hangarVulcanCd -= dt;
      const w = state.hangarWeapon;
      const ang = state.hangarAngle;
      const tDemo = Math.max(0, state.time - state.hangarAttackStart);
      const spawnHangarShot = (x, y, z, yaw, kind, speed, opts = {}) => {
        hangarShots.push({
          kind, x, y, z,
          vx: Math.cos(yaw) * speed, vy: Math.sin(yaw) * speed, vz: opts.vz || 0,
          age: 0, life: opts.life || 0.72,
          size: opts.size || 0,
          length: opts.length || 78, width: opts.width || 1.0,
          isZeonBeam: !!opts.isZeonBeam,
          colOut: opts.colOut || 'rgba(255,44,160,0.40)', colIn: opts.colIn || '#ff64c4',
        });
      };
      // White Base Full Barrage (全武裝展開齊射): Sweeping Port & Starboard Anti-Aircraft Vulcan Curtain!
      if (hItem.id === 'ship_whitebase' && w === 'wb_all' && hangarVulcanCd <= 0) {
        const wbV = getWhiteBaseHangarDeploy();
        if (wbV.firing) {
          const rotV = buildRot3(ang - Math.PI * 0.5);
          const scV = hItem.hangarScale || 0.56;
          const hxV = MAP_CX, hyV = MAP_CY, hzV = 10 + Math.sin(state.time * 2.0) * 1.8;
          const toWV = (lx, ly, lz) => {
            const v = transformVec3(rotV, lx * scV, ly * scV, lz * scV);
            return [hxV + v.x, hyV + v.y, hzV + v.z];
          };
          // 4 AA Vulcan mounts per flank: prow cheeks (hull__aa_l/r) + outer catapult-leg side batteries!
          const mounts = [
            [5.3, 19.3, 6.45],
            [18.2, 21.5, 2.8],
            [4.5, 23.2, 5.9],
            [18.0, 32.5, 2.0],
          ];
          const m = mounts[hangarVulcanStep % mounts.length];
          const sweep = Math.sin(tDemo * 7.2) * 0.68; // Smooth wide left/right sweeping barrage fan (±39°)!
          const spread = (Math.random() - 0.5) * 0.11;
          const vzFan = 10 + Math.sin(tDemo * 11.0 + hangarVulcanStep) * 28;
          // Starboard (+X -> ang - PI/2) & Port (-X -> ang + PI/2) simultaneous twin-flank sweep!
          const [rx, ry, rz] = toWV( m[0], m[1], m[2]);
          const [lx, ly, lz] = toWV(-m[0], m[1], m[2]);
          spawnHangarShot(rx, ry, rz, ang - Math.PI * 0.5 + sweep + spread, 'vulcan_tracer', 390, { vz: vzFan, life: 0.44, size: 7.2 });
          spawnHangarShot(lx, ly, lz, ang + Math.PI * 0.5 - sweep - spread, 'vulcan_tracer', 390, { vz: vzFan, life: 0.44, size: 7.2 });
          if (hangarVulcanStep % 2 === 0) sfx.playAutocannon(true);
          hangarVulcanStep++;
          hangarVulcanCd = 0.055;
        }
      }
      if (hangarShotCd <= 0 && w !== 'melee' && w !== 'whip' && w !== 'scatter') {
        if (hItem.isSpaceUnit) {
          const rotH = buildRot3(ang - Math.PI * 0.5);
          const sc = hItem.hangarScale || 0.72;
          const hx = MAP_CX, hy = MAP_CY, hz = 10 + Math.sin(state.time * 2.0) * 1.8;
          const toW = (lx, ly, lz) => {
            const v = transformVec3(rotH, lx * sc, ly * sc, lz * sc);
            return [hx + v.x, hy + v.y, hz + v.z];
          };
          if (hItem.id === 'ship_whitebase') {
            const wb = getWhiteBaseHangarDeploy();
            if (wb.firing) {
              if ((w === 'wb_mega' || w === 'wb_all') && !hangarBeamSfxPlayed) {
                hangarBeamSfxPlayed = true;
                sfx.playBeamMagnum();
              }
              if (w === 'wb_880' || w === 'wb_all') {
                // White Base 880mm Twin Main Cannon: Fires TWO distinct parallel shells per volley from both exact barrel tips!
                const [sxL, syL, szL] = toW(-1.65, 26.2, 9.65);
                const [sxR, syR, szR] = toW( 1.65, 26.2, 9.65);
                spawnHangarShot(sxL, syL, szL, ang, 'twin_shell', 310, { vz: 22, life: 0.78, size: 9.4 });
                spawnHangarShot(sxR, syR, szR, ang, 'twin_shell', 310, { vz: 22, life: 0.78, size: 9.4 });
                sfx.playMissileLaunch();
                hangarShotCd = 0.72;
              } else {
                hangarShotCd = 0.25;
              }
            } else {
              hangarShotCd = 0.05;
            }
          } else if (hItem.isShip) {
            // Warship Mega-Particle Cannons use 1.0s continuous long-exposure beams rendered directly on turret barrels!
            if (!hangarBeamSfxPlayed && tDemo >= 0.05) {
              hangarBeamSfxPlayed = true;
              sfx.playBeamMagnum();
            }
            hangarShotCd = 0.5;
          } else if (hItem.id === 'ball') {
            const [sx, sy, sz] = toW(0, 12.8, 19.75);
            spawnHangarShot(sx, sy, sz, ang, 'shell', 340, { life: 0.68 });
            sfx.playMissileLaunch();
            hangarShotCd = 0.56;
          } else if (hItem.id === 'oggo') {
            if (w === 'rocket') {
              const [sx1, sy1, sz1] = toW(-9.0, 4.4, 14.0);
              const [sx2, sy2, sz2] = toW(-7.8, 4.4, 12.4);
              spawnHangarShot(sx1, sy1, sz1, ang + (Math.random() - 0.5) * 0.06, 'rocket', 290, { life: 0.72 });
              spawnHangarShot(sx2, sy2, sz2, ang + (Math.random() - 0.5) * 0.06, 'rocket', 290, { life: 0.72 });
              sfx.playMissileLaunch();
              hangarShotCd = 0.56;
            } else {
              const [sx, sy, sz] = toW(5.6, 11.0, 17.9);
              spawnHangarShot(sx, sy, sz, ang + (Math.random() - 0.5) * 0.05, 'bullet', 420, { life: 0.52 });
              sfx.playAutocannon(false);
              hangarShotCd = 0.14;
            }
          }
        } else {
          // Playable Mobile Suits: Use exact live 3D weapon muzzle captured directly from drawMotion (zero extra skeleton solve!)
          const rightA = ang + Math.PI * 0.5;
          const mx = hangarMuzzlePos.valid ? hangarMuzzlePos.x : (MAP_CX + Math.cos(ang) * 18);
          const my = hangarMuzzlePos.valid ? hangarMuzzlePos.y : (MAP_CY + Math.sin(ang) * 18);
          const mz = hangarMuzzlePos.valid ? hangarMuzzlePos.z : 22;
          const isBeamMs = (hItem.id === 'ref_rx78' || hItem.id === 'guncannon' || hItem.id === 'ref_gm79') && (w === 'rifle' || w === 'spray');
          if (isBeamMs) {
            const spray = w === 'spray';
            spawnHangarShot(mx, my, mz, ang, 'beam', spray ? 560 : 760, {
              length: spray ? 34 : 110, width: 1.0, life: 0.40, isZeonBeam: false,
              colOut: 'rgba(255,44,160,0.40)', colIn: '#ff64c4',
            });
            sfx.playBeam(!spray);
            hangarShotCd = spray ? 0.42 : 0.62;
          } else if (hItem.id === 'kampfer' && w === 'rifle') {
            for (let pi = 0; pi < 8; pi++) {
              const spread = (pi - 3.5) * 0.065;
              spawnHangarShot(mx, my, mz, ang + spread, 'bullet', 430, { life: 0.34 });
            }
            sfx.playShotgun();
            hangarShotCd = 0.56;
          } else if (w === 'bazooka' || w === 'launcher' || (hItem.id === 'dom' && w === 'rifle') || (hItem.id === 'kampfer' && w === 'asr')) {
            const isGuncannon240 = hItem.id === 'guncannon' && w === 'bazooka';
            const isKampferTwin  = hItem.id === 'kampfer' && w === 'bazooka';
            if (isGuncannon240 || isKampferTwin) {
              const lat = isGuncannon240 ? 5.0 : 9.8;
              const fwd = isGuncannon240 ? 14.0 : 12.0;
              const sz  = isGuncannon240 ? 31.5 : 27.5;
              for (const sgn of [-1, 1]) {
                spawnHangarShot(MAP_CX + Math.cos(ang) * fwd + Math.cos(rightA) * sgn * lat, MAP_CY + Math.sin(ang) * fwd + Math.sin(rightA) * sgn * lat, sz, ang, isGuncannon240 ? 'twin_shell' : 'rocket', 320, { life: 0.68, size: 9.8 });
              }
            } else {
              spawnHangarShot(mx, my, mz, ang, 'rocket', 310, { life: 0.70 });
            }
            sfx.playMissileLaunch();
            hangarShotCd = 0.70;
          } else if (w === 'asr') {
            spawnHangarShot(mx, my, mz, ang, 'slug', 560, { life: 0.52 });
            sfx.playMissileLaunch();
            hangarShotCd = 0.72;
          } else {
            spawnHangarShot(mx, my, mz, ang + (Math.random() - 0.5) * 0.05, 'bullet', 460, { life: 0.48 });
            sfx.playAutocannon(false);
            hangarShotCd = w === 'gatling' ? 0.095 : 0.13;
          }
        }
      }
    }
    for (let i = hangarShots.length - 1; i >= 0; i--) {
      const s = hangarShots[i];
      s.age += dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.age >= s.life) hangarShots.splice(i, 1);
    }
    // Frame the 3D MS or Giant Warship dead-center inside the narrower LEFT ~37.5% blueprint viewport at ANY zoom/aspect!
    const compact = window.innerWidth <= 920 || window.innerHeight <= 540;
    const xOffset = (LOGICAL_W * (compact ? 0.295 : 0.295)) / Math.max(1.0, state.zoom);
    state.camX = lerp(state.camX, MAP_CX + xOffset, Math.min(1, dt * 8));
    state.camY = lerp(state.camY, MAP_CY - (hItem?.isShip ? 6 : 14), Math.min(1, dt * 8));
    return;
  }
  if (state.mode !== 'playing') {
    state.camX = MAP_CX + Math.sin(state.time * 0.18) * 55;
    state.camY = MAP_CY + Math.cos(state.time * 0.14) * 35;
    return;
  }
  if (state.paused) {
    // Freeze right on the current battlefield frame during Wave Supply Drop / Game Over!
    return;
  }

  // 3-Second Battle Start Countdown (white "戰鬥開始" + 3..2..1 before combat unlocks!)
  if (state.countdownTimer > 0) {
    const prevSec = Math.ceil(state.countdownTimer);
    state.countdownTimer = Math.max(0, state.countdownTimer - dt);
    const curSec = Math.ceil(state.countdownTimer);
    if (curSec > 0 && curSec < prevSec) sfx.playHitClank();
    state.camX = lerp(state.camX, clamp(mech.x, 240, WORLD_W - 240), Math.min(1, dt * 6));
    state.camY = lerp(state.camY, clamp(mech.y - 115, 210, WORLD_H - 210), Math.min(1, dt * 6));
    if (state.countdownTimer <= 0) {
      state.goFlashTimer = 0.85;
      sfx.playQuickBoost();
      const fac = FACTIONS[state.faction];
      state.waveBannerTimer = 2.4;
      state.waveBannerText = t('banner.wave1', { enemy: t(`fac.enemy.${state.faction}`) });
    }
    return;
  }
  if (state.goFlashTimer > 0) state.goFlashTimer = Math.max(0, state.goFlashTimer - dt);

  if (state.hitstop > 0) { state.hitstop -= dt; return; }

  state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  if (state.bonusBuffTimer > 0 && !state.upgradePending) {
    state.bonusBuffTimer -= dt;
    if (state.bonusBuffTimer <= 0) {
      state.bonusBuffTimer = 0;
      if (!state.gameOver && state.mode === 'playing' && state.bonusBuffQueue > 0 && !state.paused) {
        openWaveUpgrade(true);
        return;
      }
    }
  }
  if (state.upgradeTimer > 0) {
    state.upgradeTimer -= dt;
    if (state.upgradeTimer <= 0) {
      state.upgradeTimer = 0;
      state.waveClearing = false;
      if (!state.gameOver && state.mode === 'playing' && state.upgradePending) {
        openWaveUpgrade();
        return;
      }
    } else if (state.waveClearing) {
      // Cinematic 0.35x slow-motion during Wave Clear transition before Supply Drop cards flip in!
      dt *= 0.35;
    }
  }
  for (let i = state.missileMarkers.length - 1; i >= 0; i--) {
    state.missileMarkers[i].life -= dt;
    if (state.missileMarkers[i].life <= 0) state.missileMarkers.splice(i, 1);
  }
  if (delayedBlasts.length > 96) delayedBlasts.splice(0, delayedBlasts.length - 96);
  for (let i = delayedBlasts.length - 1; i >= 0; i--) {
    delayedBlasts[i].delay -= dt;
    if (delayedBlasts[i].delay <= 0) {
      const fn = delayedBlasts[i].fn;
      delayedBlasts.splice(i, 1);
      fn();
    }
  }

  // Endless 4-side reinforcement spawner (scales faster with higher Tier I / II / III difficulty!)
  const activeEnemies = destructibles.reduce((acc, d) => acc + (d.isEnemy && d.hp > 0 ? 1 : 0), 0);
  const diffMult = getDifficultyMult(state.wave);
  const tierBonusCap = state.wave >= 2 ? (getTierDiffRate() > 1.5 ? 2 : (getTierDiffRate() > 1.2 ? 1 : 0)) : 0;
  const maxActive = Math.min(13, 5 + state.wave + tierBonusCap);
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && activeEnemies < maxActive) {
    spawnReinforcementUnit();
    state.spawnTimer = Math.max(1.15, (4.2 - state.wave * 0.35) / Math.sqrt(diffMult));
  }

  // Cursor & FCS Lock-On (Mobile Touch Auto-Aim OR Gamepad OR PC Semi-Auto Mode!)
  if (isSemiAutoAimEnabled()) {
    const rsLen = state.gamepadActive ? Math.hypot(state.gpAimX, state.gpAimY) : 0;
    const hasManualStickAim = rsLen > 0.22;
    const stickAimA = hasManualStickAim ? Math.atan2(state.gpAimY, state.gpAimX) : 0;

    let bestVisible = null, bestVisScore = Infinity;
    let bestAny = null, bestAnyScore = Infinity;
    for (const t of destructibles) {
      const isHostileShip = t.isWarship && !t.isFriendly;
      if ((!t.isEnemy && !isHostileShip) || t.hp <= 0) continue;
      const dRaw = Math.hypot(t.x - mech.x, t.y - mech.y);
      if (dRaw > 540) continue;
      const d = (isHostileShip && !t.isWhiteBase) ? (dRaw + 95) : dRaw;
      if (hasManualStickAim) {
        const angDiff = Math.abs(wrapAngle(Math.atan2(t.y - mech.y, t.x - mech.x) - stickAimA));
        if (angDiff > 0.62) continue; // ~35° Right-Stick directional lock cone
        const score = d * (0.65 + angDiff * 1.4);
        const sp = worldToScreen(t.x, t.y, t.z + t.height * 0.5, state.camX, state.camY, state.zoom);
        const onScreen = sp.x >= 14 && sp.x <= LOGICAL_W - 14 && sp.y >= 14 && sp.y <= LOGICAL_H - 14;
        if (onScreen && score < bestVisScore) { bestVisScore = score; bestVisible = t; }
        if (score < bestAnyScore) { bestAnyScore = score; bestAny = t; }
      } else {
        const sp = worldToScreen(t.x, t.y, t.z + t.height * 0.5, state.camX, state.camY, state.zoom);
        const onScreen = sp.x >= 14 && sp.x <= LOGICAL_W - 14 && sp.y >= 14 && sp.y <= LOGICAL_H - 14;
        if (onScreen && d < bestVisScore) { bestVisScore = d; bestVisible = t; }
        if (d < bestAnyScore) { bestAnyScore = d; bestAny = t; }
      }
    }
    const bestEnemy = bestVisible || bestAny;
    if (bestEnemy) {
      state.lockedTarget = bestEnemy;
      state.mouseGroundX = bestEnemy.x;
      state.mouseGroundY = bestEnemy.y;
      state.mouseGroundZ = bestEnemy.z;
      const sp = worldToScreen(bestEnemy.x, bestEnemy.y, bestEnemy.z + bestEnemy.height * 0.5, state.camX, state.camY, state.zoom);
      state.mouseScreenX = sp.x;
      state.mouseScreenY = sp.y;
    } else {
      state.lockedTarget = null;
      const mvX = state.touchMoveX + state.gpMoveX;
      const mvY = state.touchMoveY + state.gpMoveY;
      const jLen = Math.hypot(mvX, mvY);
      const aimA = hasManualStickAim ? stickAimA : (jLen > 0.15 ? Math.atan2(mvY, mvX) : mech.aimYaw);
      state.mouseGroundX = mech.x + Math.cos(aimA) * 110;
      state.mouseGroundY = mech.y + Math.sin(aimA) * 110;
      state.mouseGroundZ = mech.z;
      const sp = worldToScreen(state.mouseGroundX, state.mouseGroundY, mech.z + 18, state.camX, state.camY, state.zoom);
      state.mouseScreenX = sp.x;
      state.mouseScreenY = sp.y;
    }
  } else {
    const curSurf = getCursorSurface(state.mouseScreenX, state.mouseScreenY);
    state.mouseGroundX = curSurf.x;
    state.mouseGroundY = curSurf.y;
    state.mouseGroundZ = curSurf.z;

    // Enlarged PC Reticle Soft-Lock (ringR = 78px): any enemy inside the enlarged reticle auto-locks!
    const lockRadius = Math.max(88, 78 / Math.max(0.45, viewCssW / LOGICAL_W));
    let bestEnemy = null, bestEnemyDist = lockRadius;
    let bestProp = null, bestPropDist = lockRadius * 0.58;
    for (const t of destructibles) {
      if (t.hp <= 0) continue;
      const sp = worldToScreen(t.x, t.y, t.z + t.height * 0.5, state.camX, state.camY, state.zoom);
      const d = Math.hypot(sp.x - state.mouseScreenX, sp.y - state.mouseScreenY);
      if (t.isEnemy || (t.isWarship && !t.isFriendly)) {
        if (d < bestEnemyDist) { bestEnemyDist = d; bestEnemy = t; }
      } else if (d < bestPropDist) {
        bestPropDist = d; bestProp = t;
      }
    }
    state.lockedTarget = bestEnemy || bestProp;
  }

  // Player Physics, Reload, Waist Twist Limit & Heavy MS Locomotion
  tickStaggerAndStatus(mech, dt);
  const playerIncap = state.dying || mech.hitstunTimer > 0 || mech.paralysisTimer > 0;
  mech.hitFlash = Math.max(0, mech.hitFlash - dt * 11);
  mech.invulnTimer = Math.max(0, mech.invulnTimer - dt);
  mech.footImpact = Math.max(0, mech.footImpact - dt * 5.6);
  mech.landingSquat = Math.max(0, mech.landingSquat - dt * 3.8);
  mech.qbTimer = Math.max(0, mech.qbTimer - dt);
  mech.qbCooldown = Math.max(0, mech.qbCooldown - dt);
  mech.beamReady=Math.max(0,mech.beamReady-dt);
  mech.fireCooldown = Math.max(0, mech.fireCooldown - dt);
  mech.specialCooldown = Math.max(0, mech.specialCooldown - dt);
  mech.salvoTime=Math.max(0,(mech.salvoTime||0)-dt);
  mech.vulcanCooldown = Math.max(0, mech.vulcanCooldown - dt);
  mech.missileCooldown = Math.max(0, mech.missileCooldown - dt);
  mech.whipCooldown = Math.max(0, mech.whipCooldown - dt);
  mech.whipTime = Math.max(0, mech.whipTime - dt);
  mech.axeCooldown = Math.max(0, mech.axeCooldown - dt);
  mech.meleeDashCooldown = Math.max(0, mech.meleeDashCooldown - dt);
  if (mech.weapon !== 2) {
    if (mech.axeSwingTime > 0) {
      // Prevent weapon-swap canceling to spam Strike 1 dash!
      mech.axeCooldown = Math.max(mech.axeCooldown, 0.55);
    }
    mech.axeSwingTime = 0;
    mech.meleeDashTimer = 0;
  }
  if (mech.meleeDashTimer > 0) {
    mech.meleeDashTimer = Math.max(0, mech.meleeDashTimer - dt);
    const rem = Math.hypot(mech.meleeDashTx - mech.x, mech.meleeDashTy - mech.y);
    if (rem <= mech.meleeDashStop) {
      mech.meleeDashTimer = 0;
      mech.vx *= 0.25;
      mech.vy *= 0.25;
    }
  }
  mech.recoilR = Math.max(0, mech.recoilR - dt * 8.5);

  if (mech.reloadTimer > 0) {
    mech.reloadTimer -= dt;
    if (mech.reloadTimer <= 0) { mech.reloadTimer = 0; mech.ammo = mech.maxAmmo; sfx.playHitClank(); }
  }
  if (mech.twinBazReloadTimer > 0) {
    mech.twinBazReloadTimer -= dt;
    if (mech.twinBazReloadTimer <= 0) {
      const b3 = getActiveUnit().builtin3;
      mech.twinBazReloadTimer = 0;
      if (b3) {
        mech.specialWeapon = b3.weapon;
        mech.specialAmmo = mech.specialMaxAmmo = b3.ammo;
      }
      sfx.playHitClank();
    }
  }

  if (mech.axeSwingTime > 0) {
    mech.axeSwingTime = Math.max(0, mech.axeSwingTime - dt);
    const progress = 1.0 - mech.axeSwingTime / mech.axeSwingDur;
    if (!mech.axeHitApplied && progress >= strikes[mech.axeComboStep].hit) {
      mech.axeHitApplied = true;
      executeMeleeStrikeHit();
    }
    if (mech.axeSwingTime === 0 && mech.axeComboStep < 2) startStrike(mech.axeComboStep+1);
  }

  let ix = playerIncap ? 0 : ((state.keys.has('KeyD') ? 1 : 0) - (state.keys.has('KeyA') ? 1 : 0) + state.touchMoveX + state.gpMoveX);
  let iy = playerIncap ? 0 : ((state.keys.has('KeyS') ? 1 : 0) - (state.keys.has('KeyW') ? 1 : 0) + state.touchMoveY + state.gpMoveY);
  const ilen = Math.hypot(ix, iy);
  if (ilen > 1) { ix /= ilen; iy /= ilen; }

  const inSpace = isSpaceMap();
  const moveSpeed = (inSpace ? 152 : (mech.grounded ? 122 : 158)) * mech.speedMult;
  const isBraking = ilen === 0;
  const accel = (mech.qbTimer > 0 || mech.axeSwingTime > 0)
    ? 140
    : (inSpace ? (isBraking ? 155 : 460) : (mech.grounded ? (isBraking ? 560 : 420) : 450));
  if (mech.qbTimer <= 0 && mech.axeSwingTime <= 0) {
    mech.vx += clamp(ix * moveSpeed - mech.vx, -accel * dt, accel * dt);
    mech.vy += clamp(iy * moveSpeed - mech.vy, -accel * dt, accel * dt);
  } else if (mech.meleeDashTimer <= 0) {
    mech.vx *= Math.pow(inSpace ? 0.36 : 0.24, dt);
    mech.vy *= Math.pow(inSpace ? 0.36 : 0.24, dt);
  }

  const pcMap = getActivePcBindMap();
  const wantsHover = !playerIncap && (isInputCodeHeld(pcMap.jump) || state.touchJumpHeld || state.gpJumpHeld) && !mech.overheated && mech.boost > 0.5;
  mech.isHovering = wantsHover;
  if (inSpace) {
    // A Baoa Qu Zero-G: SPACE = AMBAC Vertical-Layer Dodge (surges up to Z=38 to evade Mega-Particle Beams & crossfire!)
    if (wantsHover) {
      mech.boost = Math.max(0, mech.boost - 34 * dt);
      mech.boostRegenDelay = 0.42;
      if (mech.boost <= 0.5) { mech.overheated = true; mech.boostRegenDelay = 1.0; }
      mech.vz = lerp(mech.vz, (MAX_HOVER_ALTITUDE - mech.z) * 7.5, Math.min(1, dt * 12));
    } else {
      const cruiseZ = 12 + Math.sin(state.time * 2.2) * 2.2;
      mech.vz = lerp(mech.vz, (cruiseZ - mech.z) * 5.2, Math.min(1, dt * 10));
    }
    if (mech.boostRegenDelay > 0) mech.boostRegenDelay -= dt;
    else {
      const regenRate = (mech.overheated ? 34 : 52) * mech.boostRegenMult;
      mech.boost = Math.min(mech.maxBoost, mech.boost + regenRate * dt);
      if (mech.overheated && mech.boost >= mech.maxBoost * 0.32) mech.overheated = false;
    }
    mech.x = clamp(mech.x + mech.vx * dt, 180, WORLD_W - 180);
    mech.y = clamp(mech.y + mech.vy * dt, 180, WORLD_H - 180);
    mech.z = clamp(mech.z + mech.vz * dt, 6, MAX_HOVER_ALTITUDE);
    mech.grounded = false;
  } else {
    if (wantsHover) {
      mech.boost = Math.max(0, mech.boost - 36 * dt);
      mech.boostRegenDelay = 0.45;
      if (mech.boost <= 0.5) { mech.overheated = true; mech.boostRegenDelay = 1.05; }
      const headroom = MAX_HOVER_ALTITUDE - mech.z;
      mech.vz = headroom > 8 ? Math.min(120, mech.vz + 460 * dt) : lerp(mech.vz, clamp(headroom * 5.0, -30, 35), Math.min(1, dt * 12));
      mech.grounded = false;
    } else {
      mech.vz -= 290 * dt;
    }

    if (mech.boostRegenDelay > 0) mech.boostRegenDelay -= dt;
    else {
      const regenRate = (mech.grounded ? (mech.overheated ? 34 : 52) : 9) * mech.boostRegenMult;
      mech.boost = Math.min(mech.maxBoost, mech.boost + regenRate * dt);
      if (mech.overheated && mech.boost >= mech.maxBoost * 0.32) mech.overheated = false;
    }

    mech.x = clamp(mech.x + mech.vx * dt, 180, WORLD_W - 180);
    mech.y = clamp(mech.y + mech.vy * dt, 180, WORLD_H - 180);
    resolveBuildingCollisions(mech, 12);

    const floorZ = getFloorHeightAt(mech.x, mech.y, mech.z);
    mech.z += mech.vz * dt;
    if (mech.z > MAX_HOVER_ALTITUDE) { mech.z = MAX_HOVER_ALTITUDE; if (mech.vz > 0) mech.vz = 0; }
    if (mech.z <= floorZ) {
      if (!mech.grounded && mech.vz < -50) {
        mech.landingSquat = clamp(-mech.vz / 165, 0.45, 1.0);
        triggerMsFootstep(mech, true, 0, true);
      }
      mech.z = floorZ; mech.vz = 0; mech.grounded = true;
    } else if (mech.z > floorZ + 1.5) mech.grounded = false;
  }

  // Update A Baoa Qu Drifting Asteroids, Opposing 2x Battle Fleets (15s/30s Respawn), White Base Boss Event & Cross-Fire Mega-Particle Beams!
  if (inSpace) {
    for (const d of destructibles) {
      if (d.hp > 0 && (d.type === 'asteroid' || d.type === 'spaceDebris')) {
        d.x += (d.driftVx || 0) * dt;
        d.y += (d.driftVy || 0) * dt;
        d.yaw += (d.spinSpeed || 0) * dt;
        d.z = 8 + Math.sin(state.time * 1.3 + (d.bobPhase || 0)) * 3.2;
        if (d.x < 195 || d.x > WORLD_W - 195) d.driftVx = -(d.driftVx || 0);
        if (d.y < 195 || d.y > WORLD_H - 195) d.driftVy = -(d.driftVy || 0);
      }
    }

    // 1. Update Opposing 3-Ship Battle Lines (Slow Local Maneuvering + Cross-Fire Mega-Particle Beams & Heavy Artillery!)
    for (const sh of spaceFleet) {
      if (sh.hp <= 0) {
        sh.respawnTimer = Math.max(0, (sh.respawnTimer || 0) - dt);
        if (sh.respawnTimer <= 0) {
          const diff = getDifficultyMult(state.wave);
          const baseHp = (sh.shipClass === 'flagship' ? 2700 : 1400) + (state.wave - 1) * (sh.shipClass === 'flagship' ? 260 : 140);
          sh.maxHp = Math.round(baseHp * (0.72 + 0.28 * diff) * (sh.isFriendly ? 1.35 : 1.0));
          sh.hp = sh.maxHp;
          sh.hitFlash = 0;
          sh.x = sh.homeX;
          sh.y = sh.isFriendly ? (WORLD_H + 140) : -140;
          sh.patrolX = sh.homeX; sh.patrolY = sh.homeY;
          sh.entering = true;
          sh.fireCd = 3.5 + Math.random() * 2.5;
          sh.shellCd = 3.0 + Math.random() * 2.5;
          if (!sh.isFriendly && !destructibles.includes(sh)) destructibles.push(sh);
        }
        continue;
      }
      sh.hitFlash = Math.max(0, (sh.hitFlash || 0) - dt * 6);
      const baseYaw = sh.baseYaw ?? (sh.isFriendly ? -Math.PI * 0.5 : Math.PI * 0.5);
      if (sh.entering) {
        const dyH = sh.homeY - sh.y;
        sh.yaw = baseYaw;
        if (Math.abs(dyH) < 5) { sh.y = sh.homeY; sh.entering = false; }
        else sh.y += Math.sign(dyH) * Math.min(Math.abs(dyH), 95 * dt);
      } else {
        // Slow capital-ship tactical maneuvering within a local patrol pocket (±110 X, ±52 Y around station)!
        sh.patrolCd = (sh.patrolCd || 0) - dt;
        const dpx = (sh.patrolX ?? sh.homeX) - sh.x;
        const dpy = (sh.patrolY ?? sh.homeY) - sh.y;
        const dp = Math.hypot(dpx, dpy);
        if (sh.patrolCd <= 0 || dp < 14) {
          sh.patrolCd = 4.2 + Math.random() * 3.8;
          sh.patrolX = clamp(sh.homeX + (Math.random() - 0.5) * 210, 220, WORLD_W - 220);
          sh.patrolY = clamp(sh.homeY + (Math.random() - 0.5) * 96, sh.isFriendly ? 1285 : 110, sh.isFriendly ? 1425 : 260);
        }
        if (dp > 2) {
          const moveSpd = sh.shipClass === 'flagship' ? 18 : 24;
          sh.x += (dpx / dp) * Math.min(dp, moveSpd * dt);
          sh.y += (dpy / dp) * Math.min(dp, moveSpd * dt);
        }
        // Subtle hull heading swivel toward opposing fleet / player (±18° around base battle-line bearing)
        const desiredYaw = !sh.isFriendly
          ? (baseYaw + clamp(wrapAngle(Math.atan2(mech.y - sh.y, mech.x - sh.x) - baseYaw), -0.32, 0.32))
          : (baseYaw + Math.sin(state.time * 0.35 + sh.phase) * 0.22);
        sh.yaw = lerpAngle(sh.yaw, desiredYaw, Math.min(1, dt * 0.9));
      }
      sh.z = 14 + Math.sin(state.time * 0.75 + sh.phase) * 3.0;
      if (sh.hp < sh.maxHp * 0.45) {
        sh.smokeCd = (sh.smokeCd || 0) - dt;
        if (sh.smokeCd <= 0) {
          sh.smokeCd = 0.22;
          addParticle({
            x: sh.x + (Math.random() - 0.5) * 44, y: sh.y + (Math.random() - 0.5) * 36, z: sh.z + 24,
            vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14, vz: 20,
            size: 15, growRate: 12, sprite: 8, animStart: 8, animFrames: 8,
            age: 0, life: 0.75, r: 0.78, g: 0.72, b: 0.70, alpha: 0.85,
          });
        }
      }
      if (!sh.entering && !state.waveClearing) {
        // A. Opposing Warship Main Cannon Mega-Particle Beam Cross-Fire (slimmer razor-sharp beams!)
        sh.fireCd -= dt;
        if (sh.fireCd <= 0 && spaceBeamSweeps.length < 4) {
          sh.fireCd = (sh.shipClass === 'flagship' ? 7.0 : 9.2) + Math.random() * 4.2;
          const oppShips = spaceFleet.filter((o) => o.isFriendly !== sh.isFriendly && o.hp > 0 && !o.entering);
          let tx = sh.x + (Math.random() - 0.5) * 260;
          let ty = sh.isFriendly ? 160 : (WORLD_H - 160);
          if (!sh.isFriendly && Math.random() < 0.55) {
            tx = clamp(mech.x + (Math.random() - 0.5) * 130, 220, WORLD_W - 220);
            ty = mech.y;
          } else if (oppShips.length > 0) {
            const pick = oppShips[Math.floor(Math.random() * oppShips.length)];
            tx = pick.x + (Math.random() - 0.5) * 60;
            ty = pick.y;
          }
          const rawAng = Math.atan2(ty - sh.y, tx - sh.x);
          const ang = sh.yaw + clamp(wrapAngle(rawAng - sh.yaw), -0.46, 0.46);
          const muzzleOff = sh.shipClass === 'flagship' ? 92 : 72;
          const x0 = sh.x + Math.cos(sh.yaw) * muzzleOff;
          const y0 = sh.y + Math.sin(sh.yaw) * muzzleOff;
          spaceBeamSweeps.push({
            sourceShip: sh, isFriendly: sh.isFriendly, side: sh.side,
            x0, y0, x1: x0 + Math.cos(ang) * 1380, y1: y0 + Math.sin(ang) * 1380,
            ang, halfWidth: sh.shipClass === 'flagship' ? 15 : 12,
            age: 0, warnDur: 1.9, fireDur: 1.0, fadeDur: 0.55, tickCd: 0,
          });
          if (!sh.isFriendly) sfx.playBossWarning();
        }
        // B. Secondary Warship Artillery Shell Barrage against Opposing Fleet & Player!
        sh.shellCd = (sh.shellCd ?? 4.0) - dt;
        if (sh.shellCd <= 0) {
          sh.shellCd = (sh.shipClass === 'flagship' ? 4.4 : 6.0) + Math.random() * 2.8;
          const oppShips = spaceFleet.filter((o) => o.isFriendly !== sh.isFriendly && o.hp > 0 && !o.entering);
          let tx = sh.x, ty = sh.isFriendly ? 180 : (WORLD_H - 180), tz = 18;
          if (!sh.isFriendly && Math.hypot(mech.x - sh.x, mech.y - sh.y) < 720 && Math.random() < 0.62) {
            tx = mech.x; ty = mech.y; tz = mech.z + 14;
          } else if (oppShips.length > 0) {
            const pick = oppShips[Math.floor(Math.random() * oppShips.length)];
            tx = pick.x + (Math.random() - 0.5) * 45; ty = pick.y; tz = pick.z + 16;
          }
          const sAng = Math.atan2(ty - sh.y, tx - sh.x) + (Math.random() - 0.5) * 0.08;
          const distS = Math.max(90, Math.hypot(tx - sh.x, ty - sh.y));
          const mOff = sh.shipClass === 'flagship' ? 76 : 58;
          const fx = sh.x + Math.cos(sh.yaw) * mOff, fy = sh.y + Math.sin(sh.yaw) * mOff;
          const spd = 290;
          projectiles.push({
            type: 'tank_shell', friendly: sh.isFriendly, fromWarship: true,
            damage: sh.isFriendly ? 78 : 26, shipDamage: 92,
            x: fx, y: fy, z: sh.z + 18,
            vx: Math.cos(sAng) * spd, vy: Math.sin(sAng) * spd,
            vz: clamp((tz - (sh.z + 18)) / Math.max(0.15, distS / spd), -45, 45),
            age: 0, life: 3.4,
          });
          addFlashLight(fx, fy, sh.z + 18, 1.0, 0.72, 0.25, 68, 1.8, 0.10);
        }
      }
    }

    // 2. Update SCV-70 White Base Boss Event:
    //    - Advances toward Friendly Warship Line (ZEON) or Enemy Line (EFSF)!
    //    - Priority: Player FIRST, Friendly Warships SECOND (when Hostile)!
    //    - 360° Turret-Tracking 880mm Twin Cannon + Single-Side Broadside/Rearward Mega-Particle Beams + Sweeping Vulcan Curtain!
    if (whiteBaseEvent) {
      const wb = whiteBaseEvent;
      wb.hitFlash = Math.max(0, (wb.hitFlash || 0) - dt * 6);
      if (wb.hp <= 0) {
        whiteBaseEvent = null;
      } else if (wb.retreating) {
        wb.x += wb.dirX * 115 * dt;
        wb.yaw = wb.dirX > 0 ? 0 : Math.PI;
        wb.wbMainDeploy = lerp(wb.wbMainDeploy, 0, Math.min(1, dt * 4));
        wb.wbMegaDeploy = lerp(wb.wbMegaDeploy, 0, Math.min(1, dt * 4));
        if (wb.x < -220 || wb.x > WORLD_W + 220) whiteBaseEvent = null;
      } else {
        // Advance steadily toward opposing fleet line while slowly strafing/maneuvering laterally!
        const targetFleetShips = spaceFleet.filter((o) => o.isFriendly !== wb.isFriendly && o.hp > 0);
        const goalY = wb.isFriendly ? 470 : 1035; // Advance close to friendly fleet line (ZEON) or enemy line (EFSF)!
        const goalShip = targetFleetShips.length > 0
          ? targetFleetShips.reduce((a, b) => (Math.hypot(a.x - wb.x, a.y - wb.y) < Math.hypot(b.x - wb.x, b.y - wb.y) ? a : b))
          : null;
        const desiredY = goalShip ? clamp(goalShip.y + (wb.isFriendly ? 290 : -310), 340, 1110) : goalY;

        let mvX = wb.dirX * wb.cruiseSpd;
        let mvY = clamp(desiredY - wb.y, -24, 24) * 0.95;
        if (wb.x > WORLD_W - 250 && wb.dirX > 0) wb.dirX = -1;
        else if (wb.x < 250 && wb.dirX < 0) wb.dirX = 1;
        // Once well inside the arena, gently blend movement speed so White Base cruises steadily at ~28-34 u/s
        const mvLen = Math.hypot(mvX, mvY) || 1;
        const maxSpd = wb.x < 170 ? 48 : wb.cruiseSpd;
        if (mvLen > maxSpd) { mvX = (mvX / mvLen) * maxSpd; mvY = (mvY / mvLen) * maxSpd; }
        wb.x += mvX * dt;
        wb.y = clamp(wb.y + mvY * dt, 260, 1160);
        const moveYaw = Math.atan2(mvY, mvX);
        wb.yaw = lerpAngle(wb.yaw, moveYaw, Math.min(1, dt * 1.4));
        wb.z = 16 + Math.sin(state.time * 1.1) * 3.0;
        const wantDeploy = (wb.wbDeployTimer > 0) ? 1 : 0;
        wb.wbDeployTimer = Math.max(0, wb.wbDeployTimer - dt);
        wb.wbMainDeploy = lerp(wb.wbMainDeploy, wantDeploy, Math.min(1, dt * 3.5));
        wb.wbMegaDeploy = lerp(wb.wbMegaDeploy, wantDeploy, Math.min(1, dt * 3.5));

        if (wb.hp < wb.maxHp * 0.45) {
          wb.smokeCd = (wb.smokeCd || 0) - dt;
          if (wb.smokeCd <= 0) {
            wb.smokeCd = 0.20;
            addParticle({
              x: wb.x + (Math.random() - 0.5) * 52, y: wb.y + (Math.random() - 0.5) * 44, z: wb.z + 28,
              vx: 0, vy: 0, vz: 22, size: 15, growRate: 12, sprite: 8, animStart: 8, animFrames: 8,
              age: 0, life: 0.72, r: 0.80, g: 0.72, b: 0.68, alpha: 0.88,
            });
          }
        }

        // Target Selection: Hostile WB -> Player FIRST, Player's Friendly Warships SECOND; Allied WB -> Enemy Boss/MS FIRST, Enemy Warships SECOND!
        let tgtX = mech.x, tgtY = mech.y, tgtZ = mech.z + 16;
        if (!wb.isFriendly) {
          const distToPlayer = Math.hypot(mech.x - wb.x, mech.y - wb.y);
          const playerValid = !state.dying && !state.gameOver && distToPlayer < 720;
          if (!playerValid && goalShip) {
            tgtX = goalShip.x; tgtY = goalShip.y; tgtZ = goalShip.z + 18;
          } else {
            tgtX = mech.x; tgtY = mech.y; tgtZ = mech.z + 16;
          }
        } else {
          let bestE = null, bestD = Infinity;
          for (const en of destructibles) {
            if (!en.isEnemy || en.hp <= 0) continue;
            const d = Math.hypot(en.x - wb.x, en.y - wb.y);
            if (d < bestD) { bestD = d; bestE = en; }
          }
          if (bestE) { tgtX = bestE.x; tgtY = bestE.y; tgtZ = (bestE.z || 12) + 16; }
          else if (goalShip) { tgtX = goalShip.x; tgtY = goalShip.y; tgtZ = goalShip.z + 18; }
          else { tgtX = wb.x + Math.cos(wb.yaw) * 400; tgtY = wb.y + Math.sin(wb.yaw) * 400; }
        }
        const aimToTarget = Math.atan2(tgtY - wb.y, tgtX - wb.x);
        wb.mainAimYaw = lerpAngle(wb.mainAimYaw ?? wb.yaw, aimToTarget, Math.min(1, dt * 4.5));
        const relAim = wrapAngle(aimToTarget - wb.yaw);
        wb.megaAimYawL = lerpAngle(wb.megaAimYawL ?? wb.yaw, relAim > -0.65 ? aimToTarget : wb.yaw, Math.min(1, dt * 3.8));
        wb.megaAimYawR = lerpAngle(wb.megaAimYawR ?? wb.yaw, relAim <  0.65 ? aimToTarget : wb.yaw, Math.min(1, dt * 3.8));

        const inArena = wb.x > 130 && wb.x < WORLD_W - 130 && !state.waveClearing;
        if (inArena) {
          const rotWB = buildRot3(wb.yaw - Math.PI * 0.5);
          const toWB = (lx, ly, lz) => {
            const v = transformVec3(rotWB, lx * wb.scale, ly * wb.scale, lz * wb.scale);
            return [wb.x + v.x, wb.y + v.y, wb.z + v.z];
          };

          // A. Primary Artillery / Missile Salvo:
          //    - White Base: 360° Turret-Rotating 880mm Twin Main Cannon (2 parallel heavy shells!)
          //    - Char's Chibe: 8-Missile Homing Salvo (4 port + 4 starboard fanning outward!)
          wb.mainCd -= dt;
          if (wb.mainCd <= 0) {
            wb.wbDeployTimer = Math.max(wb.wbDeployTimer, 3.2);
            let sxT = tgtX, syT = tgtY, szT = tgtZ;
            if (goalShip && Math.hypot(mech.x - wb.x, mech.y - wb.y) > 420 && Math.random() < 0.25) {
              sxT = goalShip.x; syT = goalShip.y; szT = goalShip.z + 18;
            }
            const aimA = Math.atan2(syT - wb.y, sxT - wb.x);
            wb.mainAimYaw = aimA;
            if (wb.shipId === 'ship_chibe') {
              // Char's Chibe: 8-Missile Fan Salvo (4 Port + 4 Starboard curving toward Player / Friendly Fleet!)
              wb.mainCd = 4.6 + Math.random() * 1.4;
              const targetIsPlayer = (sxT === mech.x && syT === mech.y);
              for (let mi = 0; mi < 8; mi++) {
                const sideSgn = (mi < 4) ? -1 : 1;
                const slot = mi % 4;
                const [mx, my, mz] = toWB(sideSgn * (10.5 + slot * 1.1), 16.0 - slot * 7.5, 9.0 + (slot % 2) * 1.8);
                const launchAng = wb.yaw + sideSgn * (0.65 + slot * 0.24);
                projectiles.push({
                  type: 'missile', friendly: false, fromWarship: true,
                  damage: 14, shipDamage: 24,
                  x: mx, y: my, z: mz,
                  vx: Math.cos(launchAng) * 185, vy: Math.sin(launchAng) * 185, vz: 26 + slot * 8,
                  targetX: sxT, targetY: syT, targetZ: szT,
                  targetPlayer: targetIsPlayer,
                  smokeTimer: 0, age: 0, life: 3.1,
                });
              }
              addFlashLight(wb.x, wb.y, wb.z + 24, 1.0, 0.56, 0.22, 110, 2.4, 0.16);
              sfx.playMissileLaunch();
            } else {
              // White Base: 360° 880mm Twin Main Cannon (2 parallel heavy shells!)
              wb.mainCd = 3.8 + Math.random() * 1.4;
              const distT = Math.max(80, Math.hypot(sxT - wb.x, syT - wb.y));
              const spd = 310;
              const [pivX, pivY, pivZ] = toWB(0, 13.6, 9.65);
              const perpA = aimA + Math.PI * 0.5;
              for (const sgn of [-1, 1]) {
                const fx = pivX + Math.cos(aimA) * 34 + Math.cos(perpA) * sgn * 5.2;
                const fy = pivY + Math.sin(aimA) * 34 + Math.sin(perpA) * sgn * 5.2;
                projectiles.push({
                  type: 'tank_shell', friendly: false, fromWarship: true,
                  damage: 28, shipDamage: 88,
                  x: fx, y: fy, z: pivZ,
                  vx: Math.cos(aimA) * spd, vy: Math.sin(aimA) * spd,
                  vz: clamp((szT - pivZ) / Math.max(0.12, distT / spd), -65, 65),
                  age: 0, life: 2.6,
                });
              }
              sfx.playMissileLaunch();
            }
          }

          // B. MEGA Particle Main Cannons:
          //    - White Base: Dual forward OR Single-Side broadside/rearward Pink Mega-Particle Beams!
          //    - Char's Chibe: 360° Fore/Aft Triple-Turret Emerald-Green Mega-Particle Beams!
          wb.megaCd -= dt;
          if (wb.megaCd <= 0) {
            wb.megaCd = 6.8 + Math.random() * 1.8;
            wb.wbDeployTimer = Math.max(wb.wbDeployTimer, 4.2);
            const aimA = Math.atan2(tgtY - wb.y, tgtX - wb.x);
            const rel = wrapAngle(aimA - wb.yaw);
            if (wb.shipId === 'ship_chibe') {
              // Forward triple turret when target is ahead/flank, Aft heavy turret when target is behind!
              const useAft = Math.abs(rel) > 1.85;
              const [pivX, pivY] = useAft ? toWB(0, -24.0, 12.0) : toWB(0, 32.0, 9.2);
              const bx = pivX + Math.cos(aimA) * 24;
              const by = pivY + Math.sin(aimA) * 24;
              spaceBeamSweeps.push({
                sourceShip: wb, isFriendly: false, side: 'zeon',
                x0: bx, y0: by, x1: bx + Math.cos(aimA) * 1240, y1: by + Math.sin(aimA) * 1240,
                ang: aimA, halfWidth: 13,
                age: 0, warnDur: 1.75, fireDur: 1.0, fadeDur: 0.55, tickCd: 0,
              });
            } else {
              const sidesToFire = Math.abs(rel) <= 0.65
                ? [-23.2, 23.2]
                : (rel > 0 ? [-23.2] : [23.2]);
              for (const sideX of sidesToFire) {
                const [pivX, pivY] = toWB(sideX, 2.0, 7.8);
                const bx = pivX + Math.cos(aimA) * 22;
                const by = pivY + Math.sin(aimA) * 22;
                spaceBeamSweeps.push({
                  sourceShip: wb, isFriendly: false, side: 'efsf',
                  x0: bx, y0: by, x1: bx + Math.cos(aimA) * 1180, y1: by + Math.sin(aimA) * 1180,
                  ang: aimA, halfWidth: 11,
                  age: 0, warnDur: 1.75, fireDur: 1.0, fadeDur: 0.55, tickCd: 0,
                });
              }
            }
            sfx.playBossWarning();
          }

          // C. Port & Starboard Sweeping Anti-Aircraft Vulcan Curtain (Both White Base & Char's Chibe!)
          if (wb.vulcanBurst > 0) {
            wb.vulcanBurst -= dt;
            wb.vulcanCd -= dt;
            if (wb.vulcanCd <= 0) {
              wb.vulcanCd = 0.14;
              const sweep = Math.sin(state.time * 6.5) * 0.62;
              const mounts = wb.shipId === 'ship_chibe'
                ? [[11.5, 16.0, 5.5], [14.5, -4.0, 6.0], [9.5, 28.0, 4.5]]
                : [[18.2, 21.5, 2.8], [5.3, 19.3, 6.45], [18.0, 32.5, 2.0]];
              const m = mounts[wb.vulcanStep % mounts.length];
              wb.vulcanStep++;
              const [rx, ry, rz] = toWB( m[0], m[1], m[2]);
              const [lx, ly, lz] = toWB(-m[0], m[1], m[2]);
              const rA = wb.yaw - Math.PI * 0.5 + sweep;
              const lA = wb.yaw + Math.PI * 0.5 - sweep;
              projectiles.push({
                type: 'enemy_bolt', friendly: false, vulcan: true, damage: 9,
                x: rx, y: ry, z: rz, vx: Math.cos(rA) * 320, vy: Math.sin(rA) * 320, vz: 0, age: 0, life: 0.95,
              });
              projectiles.push({
                type: 'enemy_bolt', friendly: false, vulcan: true, damage: 9,
                x: lx, y: ly, z: lz, vx: Math.cos(lA) * 320, vy: Math.sin(lA) * 320, vz: 0, age: 0, life: 0.95,
              });
            }
          } else {
            wb.vulcanCd -= dt;
            if (wb.vulcanCd <= 0) {
              wb.vulcanBurst = 2.0;
              wb.vulcanCd = 0.05;
              wb.wbDeployTimer = Math.max(wb.wbDeployTimer, 2.4);
            }
          }
        }
      }
    }

    // 3. Update All Active Warship Mega-Particle Beams (1.9s Warning -> 1.0s Continuous Hold -> 0.55s Fade-Out!)
    for (let i = spaceBeamSweeps.length - 1; i >= 0; i--) {
      const sw = spaceBeamSweeps[i];
      if (sw.age < sw.warnDur && sw.sourceShip && sw.sourceShip.hp <= 0) {
        spaceBeamSweeps.splice(i, 1);
        continue;
      }
      sw.age += dt;
      const totalDur = sw.warnDur + sw.fireDur + (sw.fadeDur || 0.55);
      if (sw.age >= sw.warnDur && sw.age < sw.warnDur + sw.fireDur) {
        if (sw.age - dt < sw.warnDur) {
          if (!sw.isFriendly) state.shake = Math.min(9, state.shake + 4.2);
          sfx.playBeamMagnum();
        }
        sw.tickCd -= dt;
        if (sw.tickCd <= 0) {
          sw.tickCd = 0.18;
          const dx = sw.x1 - sw.x0, dy = sw.y1 - sw.y0;
          const len2 = dx * dx + dy * dy || 1;
          const distToLine = (px, py) => {
            const u = clamp(((px - sw.x0) * dx + (py - sw.y0) * dy) / len2, 0, 1);
            return Math.hypot(px - (sw.x0 + dx * u), py - (sw.y0 + dy * u));
          };
          // ALL Warship Mega-Particle Beams (both Enemy & Friendly cross-fire!) damage Player if caught in the firing corridor!
          if (!state.dying && mech.z < 25 && mech.invulnTimer <= 0 && distToLine(mech.x, mech.y) < sw.halfWidth + 9) {
            damagePlayer(sw.isFriendly ? 58 : 75);
          }
          // Enemy Warship Beams damage Friendly Warships & Allied White Base!
          if (!sw.isFriendly) {
            for (const fsh of spaceFleet) {
              if (!fsh.isFriendly || fsh.hp <= 0 || fsh.entering) continue;
              if (distToLine(fsh.x, fsh.y) < sw.halfWidth + fsh.radius * 0.72) {
                damageFriendlyShip(fsh, 64, fsh.x, fsh.y, fsh.z + 18);
              }
            }
            if (whiteBaseEvent && whiteBaseEvent.isFriendly && whiteBaseEvent.hp > 0 && distToLine(whiteBaseEvent.x, whiteBaseEvent.y) < sw.halfWidth + 55) {
              damageFriendlyShip(whiteBaseEvent, 32, whiteBaseEvent.x, whiteBaseEvent.y, whiteBaseEvent.z + 20);
            }
          }
          // Friendly Warship Beams damage Enemy MS, Bosses, Enemy Warships & Asteroids!
          for (const en of destructibles) {
            if (en.hp <= 0 || en === sw.sourceShip) continue;
            if (!sw.isFriendly && (en.isEnemy || en.isWarship)) continue;
            if ((en.z || 0) < 30 && distToLine(en.x, en.y) < sw.halfWidth + (en.radius || 12)) {
              const dmg = en.isBoss ? 24 : (en.isWhiteBase ? 30 : (en.isWarship ? 66 : (en.isEnemy ? 52 : 130)));
              damageTarget(en, dmg, en.x, en.y, (en.z || 10) + 12, 0, sw.ang, 'heavy');
            }
          }
        }
      } else if (sw.age >= totalDur) {
        spaceBeamSweeps.splice(i, 1);
      }
    }
  }

  for (let i = pickups.length - 1; i >= 0; i--) {
    const pk = pickups[i];
    pk.age += dt;
    const dxPk = mech.x - pk.x, dyPk = mech.y - pk.y;
    const distPk = Math.hypot(dxPk, dyPk);
    // Magnetic Tractor Pull within 145 units (smoothly pulls supply crate into MS even during Zero-G drift!)
    if (distPk < 145 && distPk > 1) {
      const pullSpd = lerp(195, 480, clamp(1 - distPk / 145, 0, 1));
      pk.x += (dxPk / distPk) * Math.min(distPk, pullSpd * dt);
      pk.y += (dyPk / distPk) * Math.min(distPk, pullSpd * dt);
      pk.z = lerp(pk.z || 0, mech.z + 10, Math.min(1, dt * 8));
    }
    if (distPk < 38) {
      mech.ap = Math.min(mech.maxAp, mech.ap + 240);
      mech.boost = mech.maxBoost;
      mech.overheated = false;
      sfx.playQuickBoost();
      addFlashLight(mech.x, mech.y, mech.z + 14, 0.35, 1.0, 0.6, 85, 2.4, 0.28);
      pickups.splice(i, 1);
    } else if (pk.age > 24) pickups.splice(i, 1);
  }

  // 140° Waist Limit
  const aimTargetX = state.lockedTarget ? state.lockedTarget.x : state.mouseGroundX;
  const aimTargetY = state.lockedTarget ? state.lockedTarget.y : state.mouseGroundY;
  mech.aimYaw = lerpAngle(mech.aimYaw, Math.atan2(aimTargetY - mech.y, aimTargetX - mech.x), Math.min(1, dt * 18));

  const speedXY = Math.hypot(mech.vx, mech.vy);
  if (speedXY > 10) {
    const moveYaw = Math.atan2(mech.vy, mech.vx);
    const moveVsAim = wrapAngle(moveYaw - mech.aimYaw);
    let desiredLegYaw = moveYaw, strideSign = 1;
    if (Math.abs(moveVsAim) > Math.PI * 0.55) { desiredLegYaw = wrapAngle(moveYaw + Math.PI); strideSign = -1; }
    mech.legYaw = lerpAngle(mech.legYaw, desiredLegYaw, Math.min(1, dt * 8.5));
    if (mech.grounded && mech.qbTimer <= 0) {
      if (getActiveUnit().hoverGlide) {
        // Hover-glide MS (MS-09 Dom & MS-18E Kampfer): smooth ground thruster dust puffs, NO heavy footstep thuds!
        if (Math.random() < 0.45) {
          addParticle({
            x: mech.x + (Math.random() - 0.5) * 14, y: mech.y + (Math.random() - 0.5) * 14, z: mech.z + 2,
            vx: -mech.vx * 0.22 + (Math.random() - 0.5) * 16, vy: -mech.vy * 0.22 + (Math.random() - 0.5) * 16, vz: 10 + Math.random() * 10,
            drag: 2.8, size: 10 + Math.random() * 4, growRate: 12, sprite: 22, age: 0, life: 0.34,
            r: 0.85, g: 0.88, b: 0.94, alpha: 0.58,
          });
        }
      } else {
        // Deliberate 55-ton 18m Mobile Suit cadence (~2.1 heavy steps/sec)
        mech.reverse = strideSign;
        mech.stridePhase += dt * (2.6 + speedXY * 0.032) * strideSign;
        const stepIdx = Math.floor((mech.stridePhase - Math.PI * 0.5) / Math.PI);
        if (stepIdx !== mech.lastStepIndex) {
          mech.lastStepIndex = stepIdx;
          const sideSign = (stepIdx % 2 === 0) ? 1 : -1;
          triggerMsFootstep(mech, true, sideSign, false);
        }
      }
    }
  } else if (mech.grounded) {
    // Smoothly settle legs back into planted heroic stance when stopping
    const nearestNeutral = Math.round(mech.stridePhase / Math.PI) * Math.PI;
    mech.stridePhase = lerp(mech.stridePhase, nearestNeutral, Math.min(1, dt * 6.5));
    mech.lastStepIndex = Math.floor((mech.stridePhase - Math.PI * 0.5) / Math.PI);
  }
  const waistDelta = wrapAngle(mech.aimYaw - mech.legYaw);
  if (Math.abs(waistDelta) > MAX_WAIST_TWIST) {
    const excess = Math.abs(waistDelta) - MAX_WAIST_TWIST;
    mech.legYaw = wrapAngle(mech.aimYaw - Math.sign(waistDelta) * MAX_WAIST_TWIST);
    if (mech.grounded && speedXY <= 10) mech.stridePhase += excess * 2.8;
  }

  const fwdDot = (mech.vx * Math.cos(mech.aimYaw) + mech.vy * Math.sin(mech.aimYaw)) / 180;
  const rightDot = (mech.vx * -Math.sin(mech.aimYaw) + mech.vy * Math.cos(mech.aimYaw)) / 180;
  mech.pitch = lerp(mech.pitch, clamp(-fwdDot * 0.22 - (wantsHover ? 0.16 : 0), -0.34, 0.20), Math.min(1, dt * 8.5));
  mech.roll = lerp(mech.roll, clamp(rightDot * 0.20, -0.26, 0.26), Math.min(1, dt * 8.5));

  const kbFire1 = isInputCodeHeld(pcMap.fire1);
  const kbFire2 = isInputCodeHeld(pcMap.melee);
  const kbFire3 = isInputCodeHeld(pcMap.heavy);
  if (kbFire2 || kbFire3) state.lastSkill23Time = state.time;
  if (mech.axeSwingTime > 0) state.lastSkill23Time = state.time;
  // Auto-return to Primary Weapon 1 after Melee or Heavy attack completes!
  if (state.quickReturnWeapon !== null) {
    if (mech.axeSwingTime > 0 || kbFire2 || kbFire3) {
      state.quickReturnTimer = Math.max(state.quickReturnTimer, 0.14);
    } else {
      state.quickReturnTimer -= dt;
      if (state.quickReturnTimer <= 0) {
        mech.weapon = state.quickReturnWeapon;
        state.quickReturnWeapon = null;
        state.quickReturnTimer = 0;
      }
    }
  }
  if (kbFire1 && !kbFire2 && !kbFire3 && mech.axeSwingTime <= 0 && mech.weapon !== 1) {
    mech.weapon = 1;
    state.quickReturnWeapon = null;
    state.quickReturnTimer = 0;
  }
  if (state.autoFireMg && mech.weapon !== 1 && !state.touchFire2 && !state.touchFire3 && !state.gpFire2 && !state.gpFire3 && !kbFire2 && !kbFire3 && mech.axeSwingTime <= 0 && (state.time - state.lastSkill23Time) >= 0.5) {
    mech.weapon = 1;
  }
  const activeUnit = getActiveUnit();
  const autoTarget = state.lockedTarget;
  const autoRangeOk = !autoTarget || !activeUnit.shotgunShortRange ||
    Math.hypot(autoTarget.x - mech.x, autoTarget.y - mech.y) <= 210 + (autoTarget.radius || 12);
  const autoPrimaryShouldFire = state.autoFireMg && mech.weapon === 1 &&
    autoTarget && autoTarget.isEnemy && autoTarget.hp > 0 && autoRangeOk;
  if (mech.vulcanBurstTimer > 0) {
    mech.vulcanBurstTimer = Math.max(0, mech.vulcanBurstTimer - dt);
    if (!playerIncap) {
      if (activeUnit.vulcan) fireVulcan();
      else if (activeUnit.tripleGunSub) fireGoufTripleGun();
    }
    if (mech.vulcanBurstTimer <= 0) {
      mech.missileMaxCd = 2.5 * mech.missileCdMult;
      mech.missileCooldown = mech.missileMaxCd;
    }
  }
  if (activeUnit.beam && mech.weapon===1) {
    if((state.beamClick || state.touchFire1 || state.gpFire1 || kbFire1 || autoPrimaryShouldFire) && !playerIncap && mech.fireCooldown<=0 && !mech.salvoTime) firePrimary();
  } else if ((state.touchFire1 || state.touchFire2 || state.touchFire3 || state.gpFire1 || state.gpFire2 || state.gpFire3 || kbFire1 || kbFire2 || kbFire3 || autoPrimaryShouldFire) && !playerIncap) {
    if (mech.weapon === 1 && mech.fireCooldown <= 0 && (state.touchFire1 || state.gpFire1 || kbFire1 || autoPrimaryShouldFire)) firePrimary();
    else if (mech.weapon === 2 && mech.axeCooldown <= 0 && mech.axeSwingTime <= 0 && (state.touchFire2 || state.gpFire2 || kbFire2)) triggerMeleeCombo();
    else if (mech.weapon === 3 && mech.specialCooldown <= 0 && (state.touchFire3 || state.gpFire3 || kbFire3)) fireSpecialWeapon();
  }

  state.beamClick=false;
  mech.stepRippleTimer -= dt;
  mech.airBlend=lerp(mech.airBlend||0,Number(!mech.grounded),Math.min(1,dt*(mech.grounded?20:9)));
  mech.dashBlend=lerp(mech.dashBlend||0,Number(mech.qbTimer>0||mech.meleeDashTimer>0),Math.min(1,dt*18));
  const highThrust = wantsHover || mech.qbTimer > 0;
  if (highThrust && Math.random() < 0.92) {
    const backX = mech.x - Math.cos(mech.aimYaw) * 9, backY = mech.y - Math.sin(mech.aimYaw) * 9;
    addParticle({
      x: backX + (Math.random() - 0.5) * 7, y: backY + (Math.random() - 0.5) * 7, z: mech.z + 20 + (Math.random() - 0.5) * 3,
      vx: -mech.vx * 0.25 - Math.cos(mech.aimYaw) * 35 + (Math.random() - 0.5) * 18,
      vy: -mech.vy * 0.25 - Math.sin(mech.aimYaw) * 35 + (Math.random() - 0.5) * 18,
      vz: wantsHover ? -80 : -16, size: wantsHover ? 11.5 : 8.5, growRate: 6, sprite: 19,
      age: 0, life: 0.14 + Math.random() * 0.06, r: 1.0, g: wantsHover ? 0.82 : 0.72, b: wantsHover ? 0.36 : 0.28,
      alpha: 0.96, emissive: true,
    });
  }
  if (mech.grounded && mech.qbTimer > 0 && mech.stepRippleTimer <= 0) {
    mech.stepRippleTimer = 0.08;
    if (mech.z < 1 && cityMap.isWater(mech.x, mech.y)) addRipple(mech.x, mech.y, 38);
  }

  // Enemy AI (GM, Zaku, Boss RX-79[G], Boss Gouf Custom, Type-61, Magella Attack!)
  for (let idx = destructibles.length - 1; idx >= 0; idx--) {
    const t = destructibles[idx];
    if (t.hp <= 0) {
      destructibles.splice(idx, 1);
      continue;
    }
    t.hitFlash = Math.max(0, t.hitFlash - dt * 7);

    if (t.isEnemy && t.hp < t.maxHp * 0.42) {
      t.smokeCd = (t.smokeCd || 0) - dt;
      if (t.smokeCd <= 0) {
        t.smokeCd = 0.18;
        addParticle({
          x: t.x + (Math.random() - 0.5) * 8, y: t.y + (Math.random() - 0.5) * 8, z: t.z + t.height * 0.55,
          vx: 8, vy: 2, vz: 22, size: 10, growRate: 10, sprite: 8, animStart: 8, animFrames: 8,
          age: 0, life: 0.65, r: 0.72, g: 0.7, b: 0.72, alpha: 0.85,
        });
      }
    }
    if (!t.isEnemy) continue;
    tickStaggerAndStatus(t, dt);
    if ((t.whipTime || 0) > 0) t.whipTime = Math.max(0, t.whipTime - dt);
    const enemyIncap = (t.hitstunTimer || 0) > 0 || (t.paralysisTimer || 0) > 0;
    if (enemyIncap) {
      t.vx = (t.vx || 0) * Math.pow(0.06, dt);
      t.vy = (t.vy || 0) * Math.pow(0.06, dt);
      if (!t.perched) {
        t.x = clamp(t.x + t.vx * dt, 185, WORLD_W - 185);
        t.y = clamp(t.y + t.vy * dt, 185, WORLD_H - 185);
        resolveBuildingCollisions(t, t.isMs ? 14 : 12);
      }
      t.footImpact = Math.max(0, (t.footImpact || 0) - dt * 5.2);
      t.gatlingRecoil = Math.max(0, (t.gatlingRecoil || 0) - dt * 10);
      continue;
    }

    // E.F.S.F. Space Event: Enemies prioritize attacking Allied White Base unless intercepted at close range by Player!
    const distMech = Math.hypot(mech.x - t.x, mech.y - t.y) || 1;
    const focusWB = (whiteBaseEvent && whiteBaseEvent.isFriendly && whiteBaseEvent.hp > 0 && !whiteBaseEvent.retreating && whiteBaseEvent.x > 140 && whiteBaseEvent.x < WORLD_W - 140 && distMech > 175);
    const tgtX = focusWB ? whiteBaseEvent.x : mech.x;
    const tgtY = focusWB ? whiteBaseEvent.y : mech.y;
    const tgtVx = focusWB ? (whiteBaseEvent.dirX * whiteBaseEvent.cruiseSpd) : mech.vx;
    const tgtVy = focusWB ? 0 : mech.vy;
    t.targetZ = focusWB ? (whiteBaseEvent.z + 10) : mech.z;
    const dxP = tgtX - t.x, dyP = tgtY - t.y;
    const distP = Math.hypot(dxP, dyP) || 1;
    const angToPlayer = Math.atan2(dyP, dxP);

    if (t.isMs) {
      const leadT = clamp(distP / 280, 0, 0.55);
      const aimX = tgtX + tgtVx * leadT * 0.65;
      const aimY = tgtY + tgtVy * leadT * 0.65;
      t.aimYaw = lerpAngle(t.aimYaw, Math.atan2(aimY - t.y, aimX - t.x), Math.min(1, dt * (t.isBoss ? 8.5 : 6.5)));
      t.evadeCd = Math.max(0, t.evadeCd - dt);
      t.evadeTimer = Math.max(0, t.evadeTimer - dt);

      if (!t.perched) {
        if (t.evadeCd <= 0) {
          let threat = null;
          for (const p of projectiles) {
            if (p.friendly && !p.stopped && Math.hypot(p.x - t.x, p.y - t.y) < 88) { threat = p; break; }
          }
          if (threat || (mech.axeSwingTime > 0 && distP < 95)) {
            t.evadeCd = t.isMegaBoss ? (1.15 + Math.random() * 0.6) : (t.isBoss ? (1.7 + Math.random() * 0.9) : (2.6 + Math.random() * 1.4));
            t.evadeTimer = 0.28;
            const dodgeDir = Math.random() < 0.5 ? 1 : -1;
            const perpA = angToPlayer + Math.PI * 0.5 * dodgeDir;
            const dSpd = t.type === 'boss_char' ? 325 : (t.isMegaBoss ? 295 : (t.isBoss ? 265 : 215));
            t.vx = Math.cos(perpA) * dSpd - Math.cos(angToPlayer) * 40;
            t.vy = Math.sin(perpA) * dSpd - Math.sin(angToPlayer) * 40;
            t.legYaw = Math.atan2(t.vy, t.vx);
            addParticle({
              x: t.x, y: t.y, z: t.z + 18, vx: -t.vx * 0.3, vy: -t.vy * 0.3, vz: 8,
              size: 11, growRate: 60, sprite: 20, age: 0, life: 0.18,
              r: t.type === 'boss_char' ? 1.0 : (t.type === 'boss_gouf' ? 0.5 : 0.95),
              g: t.type === 'boss_char' ? 0.45 : 0.92,
              b: t.type === 'boss_char' ? 0.45 : 1.0,
              alpha: 0.9, emissive: true,
            });
            addWindShockwave(t.x, t.y, 72, 1.2, 230);
          }
        }

        if (t.evadeTimer > 0) {
          t.vx *= Math.pow(0.25, dt); t.vy *= Math.pow(0.25, dt);
        } else {
          t.strafeTimer -= dt;
          if (t.strafeTimer <= 0) { t.strafeTimer = 1.1 + Math.random() * 1.3; t.strafeDir = -t.strafeDir; }
          const desiredDist = (t.type === 'boss_gouf' || t.type === 'boss_char' || t.type === 'boss_kampfer') ? 105 : (t.type === 'boss_guncannon' ? 185 : 140);
          const radial = clamp((distP - desiredDist) / 65, -0.55, 1.0);
          const tangA = angToPlayer + Math.PI * 0.5 * t.strafeDir;
          const spdCap = t.bossSpd || (t.type === 'boss_char' ? 118 : (t.type === 'boss_ref_rx78' ? 104 : (t.isBoss ? 86 : 62)));
          t.vx = lerp(t.vx || 0, (Math.cos(angToPlayer) * radial + Math.cos(tangA) * 0.75) * spdCap, Math.min(1, dt * 6));
          t.vy = lerp(t.vy || 0, (Math.sin(angToPlayer) * radial + Math.sin(tangA) * 0.75) * spdCap, Math.min(1, dt * 6));
        }

        t.x = clamp(t.x + t.vx * dt, 185, WORLD_W - 185);
        t.y = clamp(t.y + t.vy * dt, 185, WORLD_H - 185);
        resolveBuildingCollisions(t, 14);
        const spd = Math.hypot(t.vx, t.vy);
        t.footImpact = Math.max(0, (t.footImpact || 0) - dt * 5.2);
        if (spd > 8) {
          t.legYaw = lerpAngle(t.legYaw, Math.atan2(t.vy, t.vx), Math.min(1, dt * 7.5));
          if (t.evadeTimer <= 0) {
            if (t.hoverGlide) {
              if (Math.random() < 0.35) {
                addParticle({
                  x: t.x + (Math.random() - 0.5) * 12, y: t.y + (Math.random() - 0.5) * 12, z: t.z + 2,
                  vx: -t.vx * 0.2, vy: -t.vy * 0.2, vz: 9 + Math.random() * 8,
                  drag: 2.8, size: 9 + Math.random() * 4, growRate: 10, sprite: 22, age: 0, life: 0.32,
                  r: 0.85, g: 0.88, b: 0.94, alpha: 0.52,
                });
              }
            } else {
              t.stride += dt * (2.5 + spd * 0.032);
              const eStepIdx = Math.floor((t.stride - Math.PI * 0.5) / Math.PI);
              if (eStepIdx !== t.lastStepIndex) {
                t.lastStepIndex = eStepIdx;
                triggerMsFootstep(t, false, (eStepIdx % 2 === 0) ? 1 : -1, false);
              }
            }
          }
        }
      }

      const wDiff = wrapAngle(t.aimYaw - t.legYaw);
      if (Math.abs(wDiff) > MAX_WAIST_TWIST) t.legYaw = wrapAngle(t.aimYaw - Math.sign(wDiff) * MAX_WAIST_TWIST);

      // Primary Burst Fire (Gouf Custom fires rapid 9-round 75mm Gatling Shield streams from exact barrel muzzle!)
      if (t.gatlingRecoil > 0) t.gatlingRecoil = Math.max(0, t.gatlingRecoil - dt * 10);
      if (t.slashTime > 0) {
        t.slashTime = Math.max(0, t.slashTime - dt);
        const sp = 1.0 - t.slashTime / (t.slashDur || 0.56);
        if (!t.slashHitDone && sp >= strikes[t.slashStep].hit) {
          t.slashHitDone = true;
          const fx = t.x + Math.cos(t.aimYaw) * 24, fy = t.y + Math.sin(t.aimYaw) * 24, fz = t.z + 20;
          addFlashLight(fx, fy, fz, .78, .85, .94, 105, 3, .18);
          addWindShockwave(fx, fy, 92, 1.5, 250);
          sfx.playPlasmaBlade();
          if (distP < 92) {
            damagePlayer([12,14,16][t.slashStep], mech.x, mech.y, mech.z + 18);
            applyMeleeHitstun(mech, true);
          }
        }
        if (!t.slashTime && t.slashStep < 2) {
          t.slashStep++;
          t.slashTime = t.slashDur = strikes[t.slashStep].duration * 1.4;
          t.slashHitDone = false;
        }
      }

      t.fireCd -= dt;
      if (t.fireCd <= 0 && distP < 410 && !(t.slashTime > 0)) {
        if (t.type === 'boss_ref_rx78' || t.type === 'boss_guncannon') {
          t.fireCd = (t.type === 'boss_ref_rx78' ? 1.35 : 1.55) + Math.random() * 0.55;
          t.burstLeft = 1;
        } else if (t.type === 'boss_dom') {
          t.fireCd = 1.65 + Math.random() * 0.65;
          t.burstLeft = 1;
        } else if (t.type === 'boss_kampfer') {
          t.fireCd = 1.30 + Math.random() * 0.55;
          t.burstLeft = 1;
        } else if (t.type === 'ref_gm79') {
          t.fireCd = 1.85 + Math.random() * 1.0;
          t.burstLeft = 2;
        } else {
          t.fireCd = t.isMegaBoss ? (1.15 + Math.random() * 0.55) : (t.isBoss ? (1.35 + Math.random() * 0.75) : (1.65 + Math.random() * 1.1));
          t.burstLeft = t.type === 'boss_gouf' ? 7 : (t.type === 'boss_char' ? 6 : 5);
        }
        t.burstCd = 0;
      }
      if (t.burstLeft > 0 && !(t.slashTime > 0)) {
        t.burstCd -= dt;
        if (t.burstCd <= 0) {
          t.burstLeft--;
          t.burstCd = t.type === 'ref_gm79' ? 0.26 : (t.type === 'boss_gouf' ? 0.082 : (t.type === 'boss_char' ? 0.088 : (t.type === 'boss_gundam' ? 0.112 : 0.105)));
          t.gatlingRecoil = 1.0;
          const a = t.aimYaw + (Math.random() - 0.5) * (t.type === 'ref_gm79' ? 0.062 : ((t.type === 'boss_ref_rx78' || t.type === 'boss_guncannon') ? 0.028 : 0.055));
          const useMuz = Number.isFinite(t.muzzlePos?.x);
          const fx = useMuz ? t.muzzlePos.x : (t.x + Math.cos(a) * 16);
          const fy = useMuz ? t.muzzlePos.y : (t.y + Math.sin(a) * 16);
          const fz = useMuz ? t.muzzlePos.z : (t.z + 21);
          if (t.type === 'boss_ref_rx78' || t.type === 'boss_guncannon' || t.type === 'ref_gm79') {
            // Player-equivalent Beam Rifle / GM Beam Spray Gun (GM balanced directly against Enemy Zaku II!)
            const isSpray = t.type === 'ref_gm79';
            const bSpd = isSpray ? 345 : (t.type === 'boss_ref_rx78' ? 680 : 620);
            const dz = clamp(((t.targetZ ?? mech.z) + 18 - fz) / Math.max(0.08, distP / bSpd), -160, 160);
            projectiles.push({
              type: 'enemy_beam', friendly: false, damage: isSpray ? 22 : (t.type === 'boss_ref_rx78' ? 30 : 26),
              beam: { length: isSpray ? 26 : 88, range: isSpray ? 340 : 560, speed: bSpd, width: isSpray ? 1.35 : 1.9 },
              x: fx, y: fy, z: fz, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, vz: dz,
              age: 0, life: isSpray ? 1.05 : 1.15,
            });
            addFlashLight(fx, fy, fz, 1.0, 0.38, 0.78, isSpray ? 58 : 86, isSpray ? 1.6 : 2.4, 0.12);
            addParticle({
              x: fx, y: fy, z: fz, vx: 0, vy: 0, vz: 0, size: isSpray ? 11 : 15, sprite: 16, rot: a,
              age: 0, life: 0.08, r: 1.0, g: 0.36, b: 0.72, alpha: 1, emissive: true,
            });
            sfx.playBeam(!isSpray);
          } else if (t.type === 'boss_dom') {
            // Player-equivalent MS-09 Dom 360mm Giant Bazooka (real smoke-trail explosive rocket!)
            const rSpd = 315;
            projectiles.push({
              type: 'bazooka_rocket', friendly: false, damage: 34, smokeTimer: 0,
              x: fx, y: fy, z: fz, vx: Math.cos(a) * rSpd, vy: Math.sin(a) * rSpd,
              vz: clamp((mech.z + 16 - fz) / Math.max(0.08, distP / rSpd), -85, 85), age: 0, life: 1.7,
            });
            addFlashLight(fx, fy, fz, 1.0, 0.72, 0.3, 88, 2.3, 0.12);
            sfx.playMetalSlugExplosion(false);
          } else if (t.type === 'boss_kampfer') {
            // Player-equivalent MS-18E Kampfer Shotgun (nerfed to 6 pellets, faster punchy spread!)
            for (let k = 0; k < 6; k++) {
              const sa = a + (k - 2.5) * 0.072;
              const pSpd = 350 + (k % 2) * 24;
              projectiles.push({
                type: 'enemy_bolt', friendly: false, damage: 11, lit: (k % 2 === 0),
                x: fx, y: fy, z: fz, vx: Math.cos(sa) * pSpd, vy: Math.sin(sa) * pSpd,
                vz: clamp((mech.z + 16 - fz) / Math.max(0.08, distP / pSpd), -85, 85), age: 0, life: 0.88,
              });
            }
            addFlashLight(fx, fy, fz, 1.0, 0.82, 0.4, 85, 2.1, 0.08);
            sfx.playAutocannon();
          } else {
            const spd = t.isBoss ? 345 : 275;
            projectiles.push({
              type: 'enemy_bolt', friendly: false, damage: t.isBoss ? 19 : 18,
              lit: (t.burstLeft % 2 === 0),
              x: fx, y: fy, z: fz, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
              vz: clamp((mech.z + 18 - fz) / Math.max(0.08, distP / spd), -85, 85), age: 0, life: 1.5,
            });
            addParticle({
              x: fx, y: fy, z: fz, vx: 0, vy: 0, vz: 0, size: t.type === 'boss_gouf' ? 15 : 12, sprite: Math.random() < 0.5 ? 16 : 17, rot: Math.random() * 6.28,
              age: 0, life: 0.06, r: 1, g: 0.82, b: 0.48, alpha: 1, emissive: true,
            });
            if (t.type === 'boss_gouf') addFlashLight(fx, fy, fz, 1.0, 0.55, 0.25, 68, 1.7, 0.06);
          }
        }
      }

      // Boss Special Heavy & Sub-Weapons (ALL A/B Bosses now use nerfed player-equivalent arsenals!)
      if (t.isBoss) {
        t.cannonTime = Math.max(0, (t.cannonTime || 0) - dt);
        t.heavyCd -= dt;
        if (t.heavyCd <= 0 && distP < 420) {
          const bossTempo = clamp(1.0 - Math.max(0, (t.bossEncNum || 1) - 4) * 0.035, 0.74, 1.0);
          t.heavyCd = (t.isMegaBoss ? (2.6 + Math.random() * 1.1) : (3.3 + Math.random() * 1.3)) * bossTempo;
          let fx = t.x + Math.cos(t.aimYaw) * 20, fy = t.y + Math.sin(t.aimYaw) * 20, fz = t.z + 22;
          const launchEnemyMissiles = (count, dmg, zLaunch) => {
            for (let mi = 0; mi < count; mi++) {
              const fan = (mi - (count - 1) * 0.5) * 0.38;
              const initA = t.aimYaw + fan;
              projectiles.push({
                type: 'missile', friendly: false, damage: dmg, smokeTimer: 0,
                x: t.x + Math.cos(initA) * 12, y: t.y + Math.sin(initA) * 12, z: t.z + zLaunch + (mi % 2) * 3,
                vx: Math.cos(initA) * 110, vy: Math.sin(initA) * 110, vz: 85 + (mi % 2) * 18,
                tx: mech.x, ty: mech.y, tz: mech.z + 20, age: 0, life: 2.3,
              });
            }
            sfx.playMissileLaunch();
          };

          if (t.type === 'boss_gundam') {
            // RX-79[G] Ground Gundam: 180mm Piercing Cannon (asr_slug) OR 3-Missile Homing Salvo OR close Beam Saber!
            if (distP < 120 && Math.random() < 0.45) {
              t.vx = Math.cos(angToPlayer) * 290; t.vy = Math.sin(angToPlayer) * 290;
              t.evadeTimer = 0.26; t.slashStep = 0; t.slashDur = strikes[0].duration * 1.38;
              t.slashTime = t.slashDur; t.slashHitDone = false; t.burstLeft = 0;
              sfx.playQuickBoost();
            } else if (Math.random() < 0.58) {
              t.cannonTime = 0.68; t.gatlingRecoil = 1.4;
              const gMuz = heroModels.gundam?.inspection ? pose('gundam', heroModels.gundam.inspection.bones, enemyMotion(t)).muzzle : null;
              if (gMuz) [fx, fy, fz] = gMuz;
              const spd = 560; // Balanced high-speed 180mm piercing cannon slug (player is 980)
              projectiles.push({
                type: 'asr_slug', friendly: false, damage: 36, trailTimer: 0,
                x: fx, y: fy, z: fz, vx: Math.cos(t.aimYaw) * spd, vy: Math.sin(t.aimYaw) * spd,
                vz: clamp((mech.z + 16 - fz) / Math.max(0.06, distP / spd), -120, 120), age: 0, life: 1.4,
              });
              addFlashLight(fx, fy, fz, 1.0, 0.9, 0.52, 115, 3.0, 0.15);
              sfx.playMetalSlugExplosion(false);
            } else {
              launchEnemyMissiles(3, 20, 24);
            }
          } else if (t.type === 'boss_ref_rx78') {
            // RX-78-2 Mega-Boss: Beam Saber Dash Cleave OR Federation Hyper Bazooka OR 60mm Head Vulcan Sweep!
            if (distP < 165) {
              t.vx = Math.cos(angToPlayer) * 335; t.vy = Math.sin(angToPlayer) * 335;
              t.evadeTimer = 0.28; t.slashStep = 0; t.slashDur = strikes[0].duration * 1.3;
              t.slashTime = t.slashDur; t.slashHitDone = false; t.burstLeft = 0;
              sfx.playQuickBoost();
            } else if (Math.random() < 0.55) {
              // Player-equivalent Federation Hyper Bazooka (bazooka_rocket with smoke trail!)
              t.cannonTime = 0.65; t.gatlingRecoil = 1.4;
              const spd = 345;
              projectiles.push({
                type: 'bazooka_rocket', friendly: false, damage: 38, smokeTimer: 0,
                x: fx, y: fy, z: fz + 4, vx: Math.cos(t.aimYaw) * spd, vy: Math.sin(t.aimYaw) * spd,
                vz: clamp((mech.z + 16 - (fz + 4)) / Math.max(0.08, distP / spd), -85, 85), age: 0, life: 1.8,
              });
              addFlashLight(fx, fy, fz + 4, 1.0, 0.72, 0.3, 100, 2.6, 0.14);
              sfx.playMetalSlugExplosion(false);
            } else {
              // 60mm Head Vulcan sweeping burst!
              for (let v = 0; v < 6; v++) {
                const va = t.aimYaw + (v - 2.5) * 0.052;
                const vSpd = 410;
                projectiles.push({
                  type: 'vulcan', friendly: false, vulcan: true, damage: 9,
                  x: t.x + Math.cos(va) * 14, y: t.y + Math.sin(va) * 14, z: t.z + 34,
                  vx: Math.cos(va) * vSpd, vy: Math.sin(va) * vSpd,
                  vz: clamp((mech.z + 18 - (t.z + 34)) / Math.max(0.08, distP / vSpd), -90, 90),
                  age: 0, life: 0.9,
                });
              }
              sfx.playAutocannon(true);
            }
          } else if (t.type === 'boss_char') {
            // MS-06R Char Mega-Boss: Red Comet Heat Hawk Rush OR 280mm Zaku Bazooka + 3 Homing Shield Missiles!
            if (distP < 155) {
              t.vx = Math.cos(angToPlayer) * 360; t.vy = Math.sin(angToPlayer) * 360;
              t.evadeTimer = 0.28; t.slashStep = 0; t.slashDur = strikes[0].duration * 1.25;
              t.slashTime = t.slashDur; t.slashHitDone = false; t.burstLeft = 0;
              sfx.playQuickBoost();
            } else {
              t.cannonTime = 0.65; t.gatlingRecoil = 1.4;
              const spd = 350;
              projectiles.push({
                type: 'bazooka_rocket', friendly: false, damage: 40, smokeTimer: 0,
                x: fx, y: fy, z: fz + 4, vx: Math.cos(t.aimYaw) * spd, vy: Math.sin(t.aimYaw) * spd,
                vz: clamp((mech.z + 16 - (fz + 4)) / Math.max(0.08, distP / spd), -85, 85), age: 0, life: 1.8,
              });
              addFlashLight(fx, fy, fz + 4, 1.0, 0.58, 0.25, 105, 2.7, 0.14);
              sfx.playMetalSlugExplosion(false);
              // Shoulder Shield 5-Tube Pod Homing Salvo (nerfed to 3 curved homing missiles!)
              launchEnemyMissiles(3, 20, 28);
            }
          } else if (t.type === 'boss_guncannon') {
            // RX-77-2 Guncannon Boss: Close Power Punch OR Twin 240mm Shoulder Cannons (bazooka_rocket x2) OR 60mm Vulcan!
            if (distP < 105) {
              t.vx = Math.cos(angToPlayer) * 260; t.vy = Math.sin(angToPlayer) * 260;
              t.evadeTimer = 0.24; t.slashStep = 0; t.slashDur = strikes[0].duration * 1.4;
              t.slashTime = t.slashDur; t.slashHitDone = false; t.burstLeft = 0;
            } else if (Math.random() < 0.70) {
              t.cannonTime = 0.65; t.gatlingRecoil = 1.4;
              const spd = 365;
              const perpX = -Math.sin(t.aimYaw), perpY = Math.cos(t.aimYaw);
              for (const side of [-1, 1]) {
                const sx2 = t.x + Math.cos(t.aimYaw) * 16 + perpX * 5.2 * side;
                const sy2 = t.y + Math.sin(t.aimYaw) * 16 + perpY * 5.2 * side;
                projectiles.push({
                  type: 'bazooka_rocket', friendly: false, damage: 28, smokeTimer: 0,
                  x: sx2, y: sy2, z: t.z + 32, vx: Math.cos(t.aimYaw) * spd, vy: Math.sin(t.aimYaw) * spd,
                  vz: clamp((mech.z + 14 - (t.z + 32)) / Math.max(0.08, distP / spd), -85, 85), age: 0, life: 1.8,
                });
              }
              addFlashLight(fx, fy, t.z + 32, 1.0, 0.8, 0.35, 95, 2.6, 0.15);
              sfx.playMetalSlugExplosion(false);
            } else {
              for (let v = 0; v < 5; v++) {
                const va = t.aimYaw + (v - 2) * 0.055;
                const vSpd = 395;
                projectiles.push({
                  type: 'vulcan', friendly: false, vulcan: true, damage: 8,
                  x: t.x + Math.cos(va) * 14, y: t.y + Math.sin(va) * 14, z: t.z + 34,
                  vx: Math.cos(va) * vSpd, vy: Math.sin(va) * vSpd,
                  vz: clamp((mech.z + 18 - (t.z + 34)) / Math.max(0.08, distP / vSpd), -90, 90),
                  age: 0, life: 0.9,
                });
              }
              sfx.playAutocannon(true);
            }
          } else if (t.type === 'boss_dom') {
            // MS-09 Dom Boss: Close-mid 130° Chest Scattering Beam Flash OR Heat Saber Dash Slash!
            if (distP < 150 && Math.random() < 0.55) {
              const ox = t.x + Math.cos(t.aimYaw) * 10, oy = t.y + Math.sin(t.aimYaw) * 10, oz = t.z + 24;
              sfx.playBeam(true);
              addFlashLight(ox, oy, oz, 1.0, 0.94, 0.45, 150, 3.6, 0.26);
              const halfCone = (65 * Math.PI) / 180;
              for (let k = 0; k < 14; k++) {
                const ang = t.aimYaw + (k / 13 - 0.5) * (halfCone * 2);
                const spd = 270 + (k % 3) * 45;
                addParticle({
                  x: ox, y: oy, z: oz, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, vz: 0,
                  drag: 1.6, size: 12, growRate: 14, sprite: 16, rot: ang, age: 0, life: 0.34,
                  r: 1.0, g: 0.95, b: 0.48, alpha: 0.95, emissive: true,
                });
              }
              const angDiff = Math.abs(wrapAngle(angToPlayer - t.aimYaw));
              if (distP <= 130 && angDiff <= halfCone) {
                damagePlayer(18, mech.x, mech.y, mech.z + 18);
                applyParalysis(mech, true, 1.15);
              }
            } else {
              t.vx = Math.cos(angToPlayer) * 320; t.vy = Math.sin(angToPlayer) * 320;
              t.evadeTimer = 0.28; t.slashStep = 0; t.slashDur = strikes[0].duration * 1.4;
              t.slashTime = t.slashDur; t.slashHitDone = false; t.burstLeft = 0;
              sfx.playQuickBoost();
            }
          } else if (t.type === 'boss_kampfer') {
            // MS-18E Kampfer Boss: Beam Saber Rush OR Twin Shoulder Bazooka OR Twin Sturm Fausts!
            if (distP < 155) {
              t.vx = Math.cos(angToPlayer) * 350; t.vy = Math.sin(angToPlayer) * 350;
              t.evadeTimer = 0.28; t.slashStep = 0; t.slashDur = strikes[0].duration * 1.28;
              t.slashTime = t.slashDur; t.slashHitDone = false; t.burstLeft = 0;
              sfx.playQuickBoost();
            } else {
              t.cannonTime = 0.65; t.gatlingRecoil = 1.4;
              const spd = 345;
              const perpX = -Math.sin(t.aimYaw), perpY = Math.cos(t.aimYaw);
              for (const side of [-1, 1]) {
                const sx2 = t.x + Math.cos(t.aimYaw) * 16 + perpX * 9.5 * side;
                const sy2 = t.y + Math.sin(t.aimYaw) * 16 + perpY * 9.5 * side;
                projectiles.push({
                  type: 'bazooka_rocket', friendly: false, damage: 26, smokeTimer: 0,
                  x: sx2, y: sy2, z: t.z + 26, vx: Math.cos(t.aimYaw) * spd, vy: Math.sin(t.aimYaw) * spd,
                  vz: clamp((mech.z + 14 - (t.z + 26)) / Math.max(0.08, distP / spd), -80, 80), age: 0, life: 1.8,
                });
              }
              addFlashLight(fx, fy, t.z + 26, 1.0, 0.72, 0.3, 95, 2.5, 0.14);
              sfx.playMetalSlugExplosion(false);
            }
          } else {
            // Gouf Custom: Mid-range Heat Rod Grapple (pull + 2s paralysis) or Heat Sword Rush Cleave!
            t.whipCd = Math.max(0, (t.whipCd || 0) - 1.5);
            if (distP > 95 && distP < 230 && (t.whipCd || 0) <= 0) {
              t.whipCd = 5.5 + Math.random() * 2.0;
              fireHeatRod(t, false, mech.x, mech.y, mech.z + 18);
            } else {
              t.vx = Math.cos(angToPlayer) * 310;
              t.vy = Math.sin(angToPlayer) * 310;
              t.evadeTimer = 0.28;
              t.slashStep = 0;
              t.slashDur = strikes[0].duration * 1.4;
              t.slashTime = t.slashDur;
              t.slashHitDone = false;
              t.burstLeft = 0;
              sfx.playQuickBoost();
            }
          }
        }
      }
    } else if (t.isTank) {
      // M61A5 Type-61, HT-01B Magella Attack, AND A Baoa Qu Space Pods (RB-79 Ball & MP-02A Oggo!)
      const isPod = !!t.isSpacePod;
      const desiredDist = isPod ? 155 : 175;
      const radial = clamp((distP - desiredDist) / 70, -0.45, 1.0);
      const tangA = angToPlayer + Math.PI * 0.5 * t.flankSign;
      const moveSpd = isPod ? 74 : 44;
      t.vx = lerp(t.vx || 0, (Math.cos(angToPlayer) * radial + Math.cos(tangA) * (isPod ? 0.68 : 0.45)) * moveSpd, Math.min(1, dt * (isPod ? 2.8 : 3.5)));
      t.vy = lerp(t.vy || 0, (Math.sin(angToPlayer) * radial + Math.sin(tangA) * (isPod ? 0.68 : 0.45)) * moveSpd, Math.min(1, dt * (isPod ? 2.8 : 3.5)));
      t.x = clamp(t.x + t.vx * dt, 185, WORLD_W - 185);
      t.y = clamp(t.y + t.vy * dt, 185, WORLD_H - 185);
      if (isPod) {
        t.z = 12 + Math.sin(state.time * 2.4 + (t.bobPhase || 0)) * 3.5;
      } else {
        resolveBuildingCollisions(t, 12);
      }
      if (isPod) {
        t.hullYaw = lerpAngle(t.hullYaw, angToPlayer, Math.min(1, dt * 4.5));
      } else if (Math.hypot(t.vx, t.vy) > 4) {
        t.hullYaw = lerpAngle(t.hullYaw, Math.atan2(t.vy, t.vx), Math.min(1, dt * 3.5));
      }

      const leadT = clamp(distP / 245, 0, 0.65);
      const aimA = Math.atan2((tgtY + tgtVy * leadT * 0.6) - t.y, (tgtX + tgtVx * leadT * 0.6) - t.x);
      t.turretYaw = lerpAngle(t.turretYaw, aimA, Math.min(1, dt * (isPod ? 4.8 : 3.2)));

      t.fireCd -= dt;
      if (t.fireCd <= 0 && distP < 380) {
        const spd = isPod ? 275 : 248;
        if (t.type === 'ball') {
          // RB-79 Ball: Top 180mm Low-Recoil Cannon Shell!
          t.fireCd = 2.0 + Math.random() * 1.1;
          const fx = t.x + Math.cos(t.turretYaw) * 14, fy = t.y + Math.sin(t.turretYaw) * 14;
          projectiles.push({
            type: 'tank_shell', friendly: false, damage: 38, x: fx, y: fy, z: t.z + 10,
            vx: Math.cos(t.turretYaw) * spd, vy: Math.sin(t.turretYaw) * spd,
            vz: clamp(((t.targetZ ?? mech.z) + 12 - (t.z + 10)) / Math.max(0.08, distP / spd), -65, 65), age: 0, life: 1.9,
          });
          addFlashLight(fx, fy, t.z + 10, 1.0, 0.72, 0.28, 72, 2.0, 0.10);
        } else if (t.type === 'oggo') {
          // MP-02A Oggo: Rocket Pod ONLY (balanced directly against RB-79 Ball's 180mm Cannon!)
          t.fireCd = 2.05 + Math.random() * 1.05;
          const rightA = t.turretYaw + Math.PI * 0.5;
          const fx = t.x + Math.cos(t.turretYaw) * 10 - Math.cos(rightA) * 4.2;
          const fy = t.y + Math.sin(t.turretYaw) * 10 - Math.sin(rightA) * 4.2;
          projectiles.push({
            type: 'bazooka_rocket', friendly: false, damage: 36, smokeTimer: 0,
            x: fx, y: fy, z: t.z + 8,
            vx: Math.cos(t.turretYaw) * 265, vy: Math.sin(t.turretYaw) * 265,
            vz: clamp(((t.targetZ ?? mech.z) + 12 - (t.z + 8)) / Math.max(0.08, distP / 265), -65, 65),
            age: 0, life: 1.9,
          });
          addFlashLight(fx, fy, t.z + 8, 1.0, 0.62, 0.22, 70, 1.9, 0.10);
        } else if (t.type === 'type61') {
          t.fireCd = 2.3 + Math.random() * 1.2;
          const rightA = t.turretYaw + Math.PI * 0.5;
          for (const side of [-2.2, 2.2]) {
            const fx = t.x + Math.cos(t.turretYaw) * 17 + Math.cos(rightA) * side;
            const fy = t.y + Math.sin(t.turretYaw) * 17 + Math.sin(rightA) * side;
            projectiles.push({
              type: 'tank_shell', friendly: false, damage: 34, x: fx, y: fy, z: 7,
              vx: Math.cos(t.turretYaw) * spd, vy: Math.sin(t.turretYaw) * spd,
              vz: clamp((mech.z + 12 - 7) / Math.max(0.08, distP / spd), -65, 65), age: 0, life: 1.9,
            });
          }
          addFlashLight(t.x + Math.cos(t.turretYaw) * 16, t.y + Math.sin(t.turretYaw) * 16, 9, 1.0, 0.65, 0.2, 70, 2.0, 0.10);
        } else {
          t.fireCd = 2.3 + Math.random() * 1.2;
          const fx = t.x + Math.cos(t.turretYaw) * 20, fy = t.y + Math.sin(t.turretYaw) * 20;
          projectiles.push({
            type: 'tank_shell', friendly: false, damage: 44, x: fx, y: fy, z: 9,
            vx: Math.cos(t.turretYaw) * (spd + 20), vy: Math.sin(t.turretYaw) * (spd + 20),
            vz: clamp((mech.z + 12 - 9) / Math.max(0.08, distP / spd), -65, 65), age: 0, life: 1.9,
          });
          addFlashLight(t.x + Math.cos(t.turretYaw) * 16, t.y + Math.sin(t.turretYaw) * 16, 9, 1.0, 0.65, 0.2, 70, 2.0, 0.10);
        }
      }
      // Magella Base 3-Barrel Nose Autocannon
      if (t.type === 'magella') {
        t.mgCd -= dt;
        if (t.mgCd <= 0 && distP < 270) {
          t.mgCd = 1.6 + Math.random() * 0.9;
          const fx = t.x + Math.cos(t.hullYaw) * 12, fy = t.y + Math.sin(t.hullYaw) * 12;
          projectiles.push({
            type: 'enemy_bolt', friendly: false, damage: 14, x: fx, y: fy, z: 5,
            vx: Math.cos(t.hullYaw) * 260, vy: Math.sin(t.hullYaw) * 260, vz: 0, age: 0, life: 1.35,
          });
        }
      }
    }
  }

  // Update Active Gouf Heat Rod Grapple Wires (Extend -> Latch & Pull + 2s Paralysis -> Retract!)
  for (let i = activeWhips.length - 1; i >= 0; i--) {
    const w = activeWhips[i];
    w.age += dt;
    w.phaseTime += dt;
    const c = w.caster;
    if (!c || (w.friendly ? state.gameOver : c.hp <= 0) || (c.hitstunTimer || 0) > 0 || (c.paralysisTimer || 0) > 0) {
      activeWhips.splice(i, 1);
      continue;
    }
    const [ox, oy, oz] = getHeatRodOrigin(c, w.friendly);
    w.originX = ox; w.originY = oy; w.originZ = oz;
    c.whipTime = Math.max(c.whipTime || 0, 0.08);

    if (w.phase === 'extend') {
      const spd = 1280;
      const stepDist = spd * dt;
      w.tipX += Math.cos(w.aim) * stepDist;
      w.tipY += Math.sin(w.aim) * stepDist;
      const curDist = Math.hypot(w.tipX - ox, w.tipY - oy);
      w.tipZ = lerp(oz, w.targetZ, clamp(curDist / Math.max(40, w.maxRange), 0, 1));

      let caught = null;
      if (w.friendly) {
        for (const t of destructibles) {
          if (!t.isEnemy || t.hp <= 0) continue;
          if (Math.hypot(t.x - w.tipX, t.y - w.tipY) < (t.radius || 13) + 14) {
            caught = t; break;
          }
        }
      } else {
        if (Math.hypot(mech.x - w.tipX, mech.y - w.tipY) < 22) caught = mech;
      }

      if (caught) {
        w.hooked = caught;
        w.phase = 'pull';
        w.phaseTime = 0;
        w.pullStartX = caught.x;
        w.pullStartY = caught.y;
        const angFromCaster = Math.atan2(caught.y - c.y, caught.x - c.x);
        const stopD = (caught.radius || 13) + 24;
        w.pullGoalX = clamp(c.x + Math.cos(angFromCaster) * stopD, 185, WORLD_W - 185);
        w.pullGoalY = clamp(c.y + Math.sin(angFromCaster) * stopD, 185, WORLD_H - 185);
        if (w.friendly) {
          damageTarget(caught, Math.round(85 * Math.max(mech.axeDmgMult, mech.specialDmgMult)), caught.x, caught.y, (caught.z || 0) + 16, 0, w.aim, 'heavy');
          if (caught.hp > 0) applyParalysis(caught, false, WHIP_PARALYSIS_DUR);
        } else {
          damagePlayer(18, mech.x, mech.y, mech.z + 18);
          applyParalysis(mech, true, WHIP_PARALYSIS_DUR);
        }
        state.shake = Math.min(8, state.shake + 2.5);
      } else if (curDist >= w.maxRange || hitBuilding(w.tipX, w.tipY, w.tipZ)) {
        w.phase = 'retract';
        w.phaseTime = 0;
        w.retractStartX = w.tipX;
        w.retractStartY = w.tipY;
        w.retractStartZ = w.tipZ;
      }
    } else if (w.phase === 'pull') {
      const h = w.hooked;
      const pullDur = 0.24;
      const u = clamp(w.phaseTime / pullDur, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      if (h && (w.friendly ? h.hp > 0 : !state.gameOver)) {
        h.x = lerp(w.pullStartX, w.pullGoalX, ease);
        h.y = lerp(w.pullStartY, w.pullGoalY, ease);
        h.vx = 0; h.vy = 0;
        resolveBuildingCollisions(h, h.isMs || !w.friendly ? 14 : 12);
        w.tipX = h.x;
        w.tipY = h.y;
        w.tipZ = (h.z || 0) + 18;
      }
      if (u >= 1) {
        w.phase = 'retract';
        w.phaseTime = 0;
        w.retractStartX = w.tipX;
        w.retractStartY = w.tipY;
        w.retractStartZ = w.tipZ;
      }
    } else {
      const retDur = 0.13;
      const u = clamp(w.phaseTime / retDur, 0, 1);
      w.tipX = lerp(w.retractStartX, ox, u);
      w.tipY = lerp(w.retractStartY, oy, u);
      w.tipZ = lerp(w.retractStartZ, oz, u);
      if (u >= 1) {
        c.whipTime = 0;
        activeWhips.splice(i, 1);
      }
    }
  }

  // Projectiles Update
  if (projectiles.length > 260) projectiles.splice(0, projectiles.length - 260);
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.age += dt;
    if (p.age >= p.life) { projectiles.splice(i, 1); continue; }

    let reachedGoal = false;
    if (p.type === 'missile') {
      let gx = p.tx, gy = p.ty, gz = p.tz;
      if (p.friendly) {
        if (p.targetRef && p.targetRef.hp > 0) { gx = p.targetRef.x; gy = p.targetRef.y; gz = p.targetRef.z + p.targetRef.height * 0.45; }
      } else if (p.targetPlayer === false && Number.isFinite(p.targetX)) {
        gx = p.targetX; gy = p.targetY; gz = p.targetZ || 20;
      } else {
        gx = mech.x; gy = mech.y; gz = mech.z + 20;
      }
      const dx = gx - p.x, dy = gy - p.y, dz = gz - p.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      if (dist < (p.friendly ? 10 : 14) && p.age > 0.16) reachedGoal = true;
      else {
        const mSpd = p.friendly ? 340 : 245;
        const turnRate = p.friendly ? (p.age < 0.16 ? 2.4 : 11.5) : (p.age < 0.20 ? 1.8 : 4.8);
        p.vx = lerp(p.vx, (dx / dist) * mSpd, Math.min(1, dt * turnRate));
        p.vy = lerp(p.vy, (dy / dist) * mSpd, Math.min(1, dt * turnRate));
        p.vz = lerp(p.vz, (dz / dist) * mSpd, Math.min(1, dt * turnRate));
      }
      p.smokeTimer -= dt;
      if (p.smokeTimer <= 0) {
        p.smokeTimer = 0.02;
        addParticle({
          x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, vz: 6,
          size: 8.5, growRate: 8, sprite: 22, age: 0, life: 0.36, r: 0.96, g: 0.92, b: 0.86, alpha: 0.86,
        });
      }
    } else if (p.type === 'bazooka_rocket') {
      p.smokeTimer -= dt;
      if (p.smokeTimer <= 0) {
        p.smokeTimer = 0.018;
        addParticle({
          x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, vz: 8,
          size: 11, growRate: 12, sprite: 22, age: 0, life: 0.45, r: 1.0, g: 0.92, b: 0.82, alpha: 0.92,
        });
      }
    } else if (p.type === 'asr_slug') {
      p.trailTimer -= dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.012;
        addParticle({
          x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, size: 9, growRate: 45, sprite: 20,
          age: 0, life: 0.16, r: 1.0, g: 0.88, b: 0.55, alpha: 0.8, emissive: true,
        });
      }
    }

    // Fast beams can cross an entire tank in one slow frame. Test along the
    // segment, stopping at the first obstacle or armor surface.
    if(p.beam || p.vulcan){
      // Only the leading edge collides. The tail keeps moving after impact.
      if(p.stopped) continue;
      const speed=Math.hypot(p.vx,p.vy,p.vz);
      if(!Number.isFinite(speed) || speed < 1e-3){ projectiles.splice(i,1); continue; }
      const range=p.beam?.range;
      const remaining=range ? range/speed-(p.age-dt) : Infinity;
      const travel=Math.max(0, Math.min(dt,remaining));
      const steps=clamp(Math.ceil(speed*travel/4), 1, 64);
      let elapsed=0;
      for(let step=0;step<steps;step++){
        elapsed+=travel/steps;
        p.x+=p.vx*travel/steps; p.y+=p.vy*travel/steps; p.z+=p.vz*travel/steps;
        if(p.z<=0||hitBuilding(p.x,p.y,p.z))break;
        if(p.friendly){
          const bonus = p.vulcan ? 2 : 4;
          let target = null;
          for (let j = 0; j < destructibles.length; j++) {
            const t = destructibles[j];
            if (t.hp <= 0 || p.z < t.z - 4 || p.z > t.z + t.height + 6) continue;
            const dx = p.x - t.x, dy = p.y - t.y, r = t.radius + bonus;
            if (dx * dx + dy * dy < r * r) { target = t; break; }
          }
          if(target){
            damageTarget(target,p.damage,p.x,p.y,p.z,p.vulcan?6:p.beam.width*10,Math.atan2(p.vy,p.vx),p.dmgKind||(p.vulcan?'sub':'primary'));
            reachedGoal=true;
            break;
          }
        } else {
          if(p.z>=mech.z && p.z<=mech.z+40 && (p.x-mech.x)**2+(p.y-mech.y)**2<(13+(p.vulcan?2:4))**2){
            damagePlayer(p.damage,p.x,p.y,p.z);
            reachedGoal=true;
            break;
          }
          if (whiteBaseEvent && whiteBaseEvent.isFriendly && whiteBaseEvent.hp > 0 && (p.x - whiteBaseEvent.x) ** 2 + (p.y - whiteBaseEvent.y) ** 2 < 68 * 68) {
            damageFriendlyShip(whiteBaseEvent, p.damage || 16, p.x, p.y, p.z);
            reachedGoal = true;
            break;
          }
        }
      }
      if(reachedGoal||p.z<=0||hitBuilding(p.x,p.y,p.z)){
        if(p.vulcan) addFlashLight(p.x,p.y,p.z,1,.8,.3,16,.7,.045);
        else beamSparks(p);
        if(!range) projectiles.splice(i,1);
        else {
          p.stopped=true;
          p.impact=true;
          p.life=p.age-dt+elapsed+p.beam.length/speed;
        }
      } else if(remaining<=dt){
        p.stopped=true;
      }
      continue;
    }
    // Swept multi-step movement for ultra-fast piercing 180mm Cannon & ASR-78 slugs (prevents tunneling!)
    if (p.type === 'asr_slug' && p.friendly) {
      const spd = Math.hypot(p.vx, p.vy, p.vz);
      const steps = clamp(Math.ceil((spd * dt) / 8), 1, 10);
      let blocked = false;
      for (let s = 0; s < steps; s++) {
        p.x += (p.vx * dt) / steps;
        p.y += (p.vy * dt) / steps;
        p.z += (p.vz * dt) / steps;
        for (const t of destructibles) {
          if (t.hp <= 0 || p.hitIds.has(t.id)) continue;
          const rLim = t.radius + 14;
          const adx = p.x - t.x, ady = p.y - t.y;
          if (adx > rLim || adx < -rLim || ady > rLim || ady < -rLim) continue;
          if (adx * adx + ady * ady < rLim * rLim && p.z >= t.z - 6 && p.z <= t.z + t.height + 10) {
            p.hitIds.add(t.id);
            damageTarget(t, p.damage, p.x, p.y, p.z, 190, Math.atan2(p.vy, p.vx), p.dmgKind || 'heavy');
            spawnMetalSlugExplosion(p.x, p.y, p.z, false);
            state.hitstop = Math.max(state.hitstop, 0.036);
          }
        }
        if (p.z <= 0 || hitBuilding(p.x, p.y, p.z)) {
          spawnMetalSlugExplosion(p.x, p.y, Math.max(1, p.z), false);
          blocked = true;
          break;
        }
      }
      if (blocked) projectiles.splice(i, 1);
      continue;
    }

    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;

    let hit = reachedGoal;
    if (!hit && p.friendly) {
      for (const t of destructibles) {
        if (t.hp <= 0) continue;
        if (p.hitIds && p.hitIds.has(t.id)) continue;
        const radBonus = p.type === 'bazooka_rocket' ? 16 : (p.type === 'missile' ? 9 : 5);
        const rLim = t.radius + radBonus;
        const adx = p.x - t.x, ady = p.y - t.y;
        if (adx > rLim || adx < -rLim || ady > rLim || ady < -rLim) continue;
        if (adx * adx + ady * ady < rLim * rLim && p.z >= t.z - 4 && p.z <= t.z + t.height + 6) {
          const pk = p.dmgKind || (p.type === 'missile' ? 'sub' : 'primary');
          const hitDmg = (p.fromWarship && t.isWhiteBase) ? 40 : ((p.fromWarship && t.isWarship && p.shipDamage) ? p.shipDamage : p.damage);
          damageTarget(t, hitDmg, p.x, p.y, p.z, p.type === 'bazooka_rocket' ? 160 : (p.type === 'missile' ? 65 : 14), Math.atan2(p.vy, p.vx), pk);
          if (p.type === 'missile' || p.type === 'tank_shell') spawnMetalSlugExplosion(p.x, p.y, p.z, false);
          if (p.type === 'bazooka_rocket') {
            spawnMetalSlugExplosion(p.x, p.y, p.z, true);
            const splashDmg = Math.round(220 * (pk === 'heavy' || pk === 'sub' ? mech.specialDmgMult : mech.mgDmgMult));
            for (const other of destructibles) {
              if (other !== t && other.hp > 0 && Math.hypot(other.x - p.x, other.y - p.y) < 84) {
                damageTarget(other, splashDmg, other.x, other.y, other.z + 10, 120, Math.atan2(other.y - p.y, other.x - p.x), pk);
              }
            }
          }
          hit = true;
          break;
        }
      }
      // Friendly Warship Artillery Cross-Fire can also hit Player MS if caught in the barrage!
      if (!hit && p.fromWarship && p.age > 0.14) {
        const dxyP = Math.hypot(p.x - mech.x, p.y - mech.y);
        if (dxyP < 14 && p.z >= mech.z && p.z <= mech.z + 40) {
          damagePlayer(24, p.x, p.y, p.z);
          spawnMetalSlugExplosion(p.x, p.y, p.z, false);
          hit = true;
        }
      }
    } else if (!hit && !p.friendly) {
      const dxy = Math.hypot(p.x - mech.x, p.y - mech.y);
      const hitRad = p.type === 'bazooka_rocket' ? 16 : (p.type === 'asr_slug' ? 15 : 13);
      if (dxy < hitRad && p.z >= mech.z && p.z <= mech.z + 40) {
        damagePlayer(p.damage || 18, p.x, p.y, p.z);
        if (p.type === 'tank_shell' || p.type === 'bazooka_rocket' || p.type === 'asr_slug' || p.type === 'missile') {
          spawnMetalSlugExplosion(p.x, p.y, p.z, p.type === 'bazooka_rocket');
        }
        hit = true;
      } else if (whiteBaseEvent && whiteBaseEvent.isFriendly && whiteBaseEvent.hp > 0 && Math.hypot(p.x - whiteBaseEvent.x, p.y - whiteBaseEvent.y) < whiteBaseEvent.radius) {
        damageFriendlyShip(whiteBaseEvent, p.damage || 16, p.x, p.y, p.z);
        if (p.type === 'tank_shell' || p.type === 'bazooka_rocket' || p.type === 'missile') {
          spawnMetalSlugExplosion(p.x, p.y, p.z, false);
        }
        hit = true;
      } else if (inSpace) {
        for (const fsh of spaceFleet) {
          if (!fsh.isFriendly || fsh.hp <= 0 || fsh.entering) continue;
          if (Math.hypot(p.x - fsh.x, p.y - fsh.y) < fsh.radius * 0.88) {
            const sDmg = p.fromWarship ? (p.shipDamage || 85) : (p.damage || 16);
            damageFriendlyShip(fsh, sDmg, p.x, p.y, p.z);
            if (p.type === 'tank_shell' || p.type === 'bazooka_rocket') spawnMetalSlugExplosion(p.x, p.y, p.z, false);
            hit = true;
            break;
          }
        }
      }
    }

    if (reachedGoal || (!hit && (p.z <= 0 || hitBuilding(p.x, p.y, p.z)))) {
      hit = true;
      const iz = Math.max(1, p.z);
      if (p.type === 'bazooka_rocket') {
        spawnMetalSlugExplosion(p.x, p.y, iz, true);
        if (p.friendly) {
          const pk = p.dmgKind || 'primary';
          const splashDmg = Math.round(220 * (pk === 'heavy' || pk === 'sub' ? mech.specialDmgMult : mech.mgDmgMult));
          delayedBlasts.push({ delay: 0.11, fn: () => spawnMetalSlugExplosion(p.x + (Math.random() - 0.5) * 16, p.y + (Math.random() - 0.5) * 16, iz + 6, true) });
          for (const t of destructibles) {
            if (t.hp > 0 && Math.hypot(t.x - p.x, t.y - p.y) < 84) damageTarget(t, splashDmg, t.x, t.y, t.z + 10, 130, Math.atan2(t.y - p.y, t.x - p.x), pk);
          }
        } else if (Math.hypot(mech.x - p.x, mech.y - p.y) < 52) {
          damagePlayer(Math.round((p.damage || 34) * 0.65), p.x, p.y, iz);
        }
      } else if (p.type === 'asr_slug' || p.type === 'missile' || p.type === 'tank_shell') {
        spawnMetalSlugExplosion(p.x, p.y, iz, false);
        if (p.type === 'missile') {
          if (p.friendly) {
            let directTarget = null;
            if (reachedGoal && p.targetRef && p.targetRef.hp > 0 && Math.hypot(p.targetRef.x - p.x, p.targetRef.y - p.y) < p.targetRef.radius + 22) {
              directTarget = p.targetRef;
              damageTarget(directTarget, p.damage || 75, p.x, p.y, iz, 65, Math.atan2(p.vy, p.vx), 'sub');
            }
            for (const t of destructibles) {
              if (t !== directTarget && t.hp > 0 && Math.hypot(t.x - p.x, t.y - p.y) < 38) damageTarget(t, Math.round(45 * mech.specialDmgMult), t.x, t.y, t.z + 8, 0, 0, 'sub');
            }
          } else if (Math.hypot(mech.x - p.x, mech.y - p.y) < 30) {
            damagePlayer(p.damage || 20, p.x, p.y, iz);
          }
        }
      } else if (iz <= 2 && cityMap.isWater(p.x, p.y)) {
        addRipple(p.x, p.y, 24);
        addParticle({
          x: p.x, y: p.y, z: 2, vx: 0, vy: 0, vz: 28, gravity: 140, size: 9,
          sprite: 28, animStart: 28, animFrames: 4, age: 0, life: 0.28, r: 1, g: 1, b: 1, alpha: 0.9,
        });
      } else {
        addParticle({
          x: p.x, y: p.y, z: iz + 2, vx: 0, vy: 0, vz: 14, size: 10,
          sprite: 24, animStart: 24, animFrames: 4, age: 0, life: 0.16, r: 1, g: 1, b: 1, alpha: 1, emissive: true,
        });
      }
    }
    if (hit) projectiles.splice(i, 1);
  }

  // Particles, Ripples, Winds, Lights
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      if (p.spawnSmokeOnEnd) {
        const spMode = isSpaceMap();
        addParticle({
          x: p.x, y: p.y, z: p.z,
          vx: (Math.random() - 0.5) * (spMode ? 28 : 12) + (spMode ? 0 : 8),
          vy: (Math.random() - 0.5) * (spMode ? 28 : 12),
          vz: spMode ? (Math.random() - 0.5) * 26 : (18 + Math.random() * 14),
          size: p.size * 0.85, growRate: 12, sprite: 8, animStart: 8, animFrames: 8,
          age: 0, life: (spMode ? 0.55 : 0.85) + Math.random() * 0.35, r: 0.95, g: 0.92, b: 0.9, alpha: spMode ? 0.68 : 0.9,
        });
      }
      // O(1) swap-and-pop removal (renderer sorts particles back-to-front anyway!)
      const last = particles.length - 1;
      if (i !== last) particles[i] = particles[last];
      particles.pop();
      continue;
    }
    if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; }
    if (p.gravity && !isSpaceMap()) p.vz -= p.gravity * dt;
    p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; p.z += (p.vz || 0) * dt;
    if (!isSpaceMap() && p.z < 0.5 && p.bounce) {
      p.z = 0.5; p.vz = Math.abs(p.vz) * p.bounce; p.vx *= 0.65; p.vy *= 0.65;
      if (cityMap.isWater(p.x, p.y) && Math.random() < 0.35) addRipple(p.x, p.y, 14);
    }
    if (p.growRate) p.size += p.growRate * dt;
    if (p.rotSpeed) p.rot = (p.rot || 0) + p.rotSpeed * dt;
    if (p.alignVel) p.rot = Math.atan2(-(p.vy || 0) * 0.6293 + (p.vz || 0) * 0.7771, p.vx || 0.001);
    if (p.animFrames) p.sprite = p.animStart + Math.min(p.animFrames - 1, Math.floor((p.age / p.life) * p.animFrames));
  }
  for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].age += dt * ripples[i].speed; if (ripples[i].age >= 1.0) ripples.splice(i, 1); }
  for (let i = windWaves.length - 1; i >= 0; i--) {
    const w = windWaves[i]; w.age += dt; w.ringRadius += w.speed * dt; w.strength *= Math.pow(0.18, dt);
    if (w.age >= w.maxLife || w.strength < 0.05) windWaves.splice(i, 1);
  }
  for (let i = flashLights.length - 1; i >= 0; i--) { flashLights[i].life -= dt; if (flashLights[i].life <= 0) flashLights.splice(i, 1); }

  const lookAheadX = clamp((aimTargetX - mech.x) * 0.13, -52, 52);
  const lookAheadY = clamp((aimTargetY - mech.y) * 0.13, -38, 38);
  state.camX = lerp(state.camX, clamp(mech.x + lookAheadX, 240, WORLD_W - 240), Math.min(1, dt * 7.0));
  state.camY = lerp(state.camY, clamp(mech.y + lookAheadY - mech.z * 0.85, 210, WORLD_H - 210), Math.min(1, dt * 7.0));
}

// ======================== HELPER: PUSH 4-PART PROXIMITY-CLUSTERED HERO GLB ========================
// Uses rock-solid 3D proximity-clustered split (pelvis, legR, legL, upper) so ZERO shoulder/armor/weapon
// islands ever detach or fly off, while preserving 140° waist aiming, bipedal leg stride, recoil & slash twists!
// Column-major 3x3 matrix multiply matching buildRot3 / transformVec3
function mulRot3(a, b) {
  return new Float32Array([
    a[0] * b[0] + a[3] * b[1] + a[6] * b[2],
    a[1] * b[0] + a[4] * b[1] + a[7] * b[2],
    a[2] * b[0] + a[5] * b[1] + a[8] * b[2],
    a[0] * b[3] + a[3] * b[4] + a[6] * b[5],
    a[1] * b[3] + a[4] * b[4] + a[7] * b[5],
    a[2] * b[3] + a[5] * b[4] + a[8] * b[5],
    a[0] * b[6] + a[3] * b[7] + a[6] * b[8],
    a[1] * b[6] + a[4] * b[7] + a[7] * b[8],
    a[2] * b[6] + a[5] * b[7] + a[8] * b[8],
  ]);
}

const RIG_TINTS = {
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

function pushPlayableMsDraws(voxelDraws, rig, x, y, z, legYaw, aimYaw, pitch, roll, stridePhase, grounded, speedXY, weapon, specialWeapon, recoilR, reloadTimer, meleeState, hitFlash, outMuzzle, weightState = null) {
  const s = rig.scale;
  const footImpact = weightState ? (weightState.footImpact || 0) : 0;
  const landingSquat = weightState ? (weightState.landingSquat || 0) : 0;
  const isBoosting = weightState ? !!weightState.isBoosting : false;

  const walkBlend = (grounded && !isBoosting) ? clamp(speedXY / 55, 0, 1) : 0;
  const idleBlend = grounded ? (1.0 - walkBlend) : 0;
  const sn = Math.sin(stridePhase);
  const cs = Math.cos(stridePhase);
  const absSn = Math.abs(sn);

  // Heavy double-frequency hip drop at foot-plant peaks (|sin|=1) + hydraulic footImpact + landing squat
  const walkHipDrop = -Math.pow(absSn, 1.55) * 2.25 * walkBlend - footImpact * 1.15;
  const squatDrop = -landingSquat * 3.4;
  const stanceSetDrop = -0.55 * grounded;
  const idleBreath = Math.sin(state.time * 2.15) * 0.32 * idleBlend;

  const legRotYaw = legYaw - Math.PI * 0.5;
  const baseAimRotYaw = aimYaw - Math.PI * 0.5;

  // Lateral weight transfer onto planted leg + subtle hip lead twist
  const latShift = sn * 0.85 * walkBlend;
  const rightDirX = -Math.sin(legYaw);
  const rightDirY = Math.cos(legYaw);
  const px = x + rightDirX * latShift;
  const py = y + rightDirY * latShift;
  const hipZ = z + 44.0 * s + walkHipDrop + squatDrop + stanceSetDrop;

  let torsoYawOffset = 0, torsoPitchExtra = 0;
  let axeArmYawOff = 0, axeArmPitchOff = 0, axeArmRollOff = 0, leftArmGuardYaw = 0;

  if (weapon === 1 || weapon === 3) {
    torsoYawOffset = (specialWeapon === 'bazooka' && weapon === 3) ? -0.11 : -0.15;
  } else if (meleeState && meleeState.swingTime > 0) {
    // Articulated 3-Hit Combo sweeping dynamically from the Lowered Side-Rest Duelist Stance!
    // (For outward -X arm: yaw > 0 pulls back, yaw < 0 whips across front; roll > 0 lifts arm UP!)
    const p = 1.0 - meleeState.swingTime / meleeState.swingDur;
    const step = meleeState.comboStep;
    if (step === 0) {
      if (p < 0.24) { const u = p / 0.24; torsoYawOffset = lerp(0.14, -0.68, u); axeArmYawOff = lerp(0.04, 0.48, u); axeArmRollOff = lerp(-0.04, 0.48, u); axeArmPitchOff = lerp(0, 0.12, u); }
      else if (p < 0.58) { const u = (p - 0.24) / 0.34, e = 1 - Math.pow(1 - u, 3); torsoYawOffset = lerp(-0.68, 1.05, e); torsoPitchExtra = -0.22 * Math.sin(u * Math.PI); axeArmYawOff = lerp(0.48, -1.32, e); axeArmRollOff = lerp(0.48, 0.62, e); axeArmPitchOff = lerp(0.12, 0.24, e); }
      else { const u = (p - 0.58) / 0.42; torsoYawOffset = lerp(1.05, 0.14, u); axeArmYawOff = lerp(-1.32, 0.04, u); axeArmRollOff = lerp(0.62, -0.04, u); axeArmPitchOff = lerp(0.24, 0, u); }
    } else if (step === 1) {
      if (p < 0.22) { const u = p / 0.22; torsoYawOffset = lerp(0.20, 0.96, u); axeArmYawOff = lerp(0.04, -1.18, u); axeArmRollOff = lerp(-0.04, 0.56, u); }
      else if (p < 0.58) { const u = (p - 0.22) / 0.36, e = 1 - Math.pow(1 - u, 3); torsoYawOffset = lerp(0.96, -0.88, e); torsoPitchExtra = -0.20 * Math.sin(u * Math.PI); axeArmYawOff = lerp(-1.18, 0.72, e); axeArmRollOff = lerp(0.56, 0.32, e); axeArmPitchOff = lerp(0, -0.16, e); }
      else { const u = (p - 0.58) / 0.42; torsoYawOffset = lerp(-0.88, 0.14, u); axeArmYawOff = lerp(0.72, 0.04, u); axeArmRollOff = lerp(0.32, -0.04, u); axeArmPitchOff = lerp(-0.16, 0, u); }
    } else {
      if (p < 0.30) { const u = p / 0.30; torsoPitchExtra = lerp(0, 0.26, u); torsoYawOffset = lerp(0.14, -0.24, u); axeArmRollOff = lerp(-0.04, 1.48, u); axeArmYawOff = lerp(0.04, -0.28, u); axeArmPitchOff = lerp(0, 0.32, u); }
      else if (p < 0.60) { const u = (p - 0.30) / 0.30, e = u * u * (3 - 2 * u); torsoPitchExtra = lerp(0.26, -0.40, e); torsoYawOffset = lerp(-0.24, 0.36, e); axeArmRollOff = lerp(1.48, 0.18, e); axeArmYawOff = lerp(-0.28, -1.18, e); axeArmPitchOff = lerp(0.32, -0.42, e); }
      else { const u = (p - 0.60) / 0.40; torsoPitchExtra = lerp(-0.40, 0, u); torsoYawOffset = lerp(0.36, 0.14, u); axeArmRollOff = lerp(0.18, -0.04, u); axeArmYawOff = lerp(-1.18, 0.04, u); axeArmPitchOff = lerp(-0.42, 0, u); }
    }
    leftArmGuardYaw = -torsoYawOffset * 0.45;
  } else {
    // Heroic Lowered Side-Rest Melee Ready Stance (ROBOT魂 ver. A.N.I.M.E. silhouette!)
    const sway = Math.sin(state.time * 2.6) * 0.03;
    torsoYawOffset = 0.14;
    axeArmYawOff = 0.04;
    axeArmPitchOff = sway;
    axeArmRollOff = -0.04 - sway * 0.6;
    leftArmGuardYaw = -0.26;
  }

  // Pelvis orientation: subtle hip lead yaw, forward squat tilt, and weight-shift roll onto planted leg
  const pelvisWalkYaw = -sn * 0.075 * walkBlend;
  const pelvisWalkRoll = -sn * 0.052 * walkBlend;
  const pelvisPitch = pitch * 0.32 - 0.03 * walkBlend - landingSquat * 0.08;
  const pelvisRot = buildRot3(legRotYaw + pelvisWalkYaw, pelvisPitch, roll * 0.30 + pelvisWalkRoll);
  voxelDraws.push({ mesh: rig.pelvis, x: px, y: py, z: hipZ, rot: pelvisRot, hitFlash });

  // Asymmetric heavy leg stride + vertical boot lift on swinging leg + heroic Gunpla A-stance splay!
  const splay = 0.055 + landingSquat * 0.085 + (grounded ? 0 : 0.025);
  let legPitchR, legPitchL, legLiftR = 0, legLiftL = 0;
  if (!grounded || isBoosting) {
    // Dynamic Gundam thruster pose: right knee slightly forward, left leg swept back
    legPitchR = -0.18;
    legPitchL = -0.44;
  } else {
    const fwdSwing = 0.44 * walkBlend;
    const backPush = 0.35 * walkBlend;
    legPitchR = (sn >= 0 ? sn * fwdSwing : sn * backPush) + landingSquat * 0.14 + idleBlend * 0.03;
    legPitchL = (-sn >= 0 ? -sn * fwdSwing : -sn * backPush) + landingSquat * 0.14 - idleBlend * 0.04;
    // Lift the swinging boot visibly off the asphalt during swing-through
    legLiftR = Math.max(0, cs) * 2.25 * walkBlend;
    legLiftL = Math.max(0, -cs) * 2.25 * walkBlend;
  }
  const hipOffsetR = transformVec3(pelvisRot, -6.2 * s, 0, 0);
  const hipOffsetL = transformVec3(pelvisRot, 6.2 * s, 0, 0);
  voxelDraws.push({
    mesh: rig.legR,
    x: px + hipOffsetR.x, y: py + hipOffsetR.y, z: hipZ + hipOffsetR.z + legLiftR,
    rot: buildRot3(legRotYaw + pelvisWalkYaw * 0.45, legPitchR, roll * 0.18 + splay),
    hitFlash,
  });
  voxelDraws.push({
    mesh: rig.legL,
    x: px + hipOffsetL.x, y: py + hipOffsetL.y, z: hipZ + hipOffsetL.z + legLiftL,
    rot: buildRot3(legRotYaw + pelvisWalkYaw * 0.45, legPitchL, roll * 0.18 - splay),
    hitFlash,
  });

  // Counter-rotating heavy upper torso swagger + forward combat march poise + landing compression lean
  const torsoWalkYaw = sn * 0.065 * walkBlend;
  const torsoWalkRoll = sn * 0.040 * walkBlend;
  const torsoWalkPitch = -0.042 * grounded - 0.068 * walkBlend - footImpact * 0.042 - landingSquat * 0.14 + idleBreath * 0.04;
  const waistZ = hipZ + 4.0 * s + idleBreath;
  const torsoRot = buildRot3(
    baseAimRotYaw + torsoYawOffset + torsoWalkYaw,
    pitch + torsoPitchExtra + torsoWalkPitch,
    roll + torsoWalkRoll
  );
  voxelDraws.push({ mesh: rig.torso, x: px, y: py, z: waistZ, rot: torsoRot, hitFlash });

  // Delayed heavy weapon/arm inertia bob (trails hip impact slightly to convey 55-ton steel mass)
  const delayedStep = Math.pow(Math.abs(Math.sin(stridePhase - 0.38)), 1.5);
  const armInertiaZ = -delayedStep * 1.05 * walkBlend - footImpact * 0.65 - landingSquat * 1.1;
  const armInertiaPitch = -footImpact * 0.048 - landingSquat * 0.09 + idleBreath * 0.03;

  if (weapon === 1) {
    const reloadTilt = reloadTimer > 0 ? Math.sin(state.time * 12) * 0.14 + 0.28 : 0;
    const recoilY = -recoilR * 4.5 * s;
    const gunRot = buildRot3(
      baseAimRotYaw + torsoYawOffset + torsoWalkYaw * 0.65,
      pitch + torsoWalkPitch * 0.55 + armInertiaPitch + recoilR * 0.10 + reloadTilt,
      roll + torsoWalkRoll * 0.5
    );
    const shR = transformVec3(torsoRot, -14.0 * s, recoilY, 17.0 * s + armInertiaZ);
    const shL = transformVec3(torsoRot, 14.0 * s, recoilY * 0.9, 17.0 * s + armInertiaZ);
    voxelDraws.push({ mesh: rig.armR_rifle, x: px + shR.x, y: py + shR.y, z: waistZ + shR.z, rot: gunRot, hitFlash });
    voxelDraws.push({ mesh: rig.armL_rifle, x: px + shL.x, y: py + shL.y, z: waistZ + shL.z, rot: gunRot, hitFlash });
    if (outMuzzle) {
      const mOff = transformVec3(gunRot, (rig === zakuRig ? 10.5 : 5.5) * s, 52.0 * s, -8.5 * s);
      outMuzzle.x = px + shR.x + mOff.x; outMuzzle.y = py + shR.y + mOff.y; outMuzzle.z = waistZ + shR.z + mOff.z;
    }
    if (rig.stowedMelee) {
      const stowOff = transformVec3(pelvisRot, 10.2 * s, -1.5 * s, -1.5 * s);
      voxelDraws.push({ mesh: rig.stowedMelee, x: px + stowOff.x, y: py + stowOff.y, z: hipZ + stowOff.z, rot: pelvisRot });
    }
  } else if (weapon === 3 && specialWeapon) {
    const isBaz = specialWeapon === 'bazooka';
    const recoilY = -recoilR * (isBaz ? 3.5 : 7.0) * s;
    const gunRot = buildRot3(
      baseAimRotYaw + torsoYawOffset + torsoWalkYaw * 0.6,
      pitch + torsoWalkPitch * 0.5 + armInertiaPitch + recoilR * 0.14,
      roll + torsoWalkRoll * 0.5
    );
    const shR = transformVec3(torsoRot, -14.0 * s, recoilY, 17.0 * s + armInertiaZ);
    const shL = transformVec3(torsoRot, 14.0 * s, recoilY * 0.9, 17.0 * s + armInertiaZ);
    voxelDraws.push({ mesh: isBaz ? rig.armR_heavyA : rig.armR_heavyB, x: px + shR.x, y: py + shR.y, z: waistZ + shR.z, rot: gunRot, hitFlash });
    voxelDraws.push({ mesh: isBaz ? rig.armL_heavyA : rig.armL_heavyB, x: px + shL.x, y: py + shL.y, z: waistZ + shL.z, rot: gunRot, hitFlash });
    if (outMuzzle) {
      const mOff = isBaz ? transformVec3(gunRot, 3.0 * s, 55.0 * s, 7.5 * s) : transformVec3(gunRot, 10.5 * s, 75.0 * s, -8.0 * s);
      outMuzzle.x = px + shR.x + mOff.x; outMuzzle.y = py + shR.y + mOff.y; outMuzzle.z = waistZ + shR.z + mOff.z;
    }
  } else {
    const shR = transformVec3(torsoRot, -14.0 * s, 1.5 * s, 17.2 * s + armInertiaZ * 0.7);
    const axeRot = buildRot3(baseAimRotYaw + torsoYawOffset * 0.55 + torsoWalkYaw * 0.5 + axeArmYawOff, pitch + torsoPitchExtra + torsoWalkPitch * 0.5 + axeArmPitchOff, roll + torsoWalkRoll + axeArmRollOff);
    voxelDraws.push({ mesh: rig.armR_melee, x: px + shR.x, y: py + shR.y, z: waistZ + shR.z, rot: axeRot, hitFlash });
    const shL = transformVec3(torsoRot, 14.0 * s, 0, 17.0 * s + armInertiaZ * 0.7);
    voxelDraws.push({ mesh: rig.armL_melee, x: px + shL.x, y: py + shL.y, z: waistZ + shL.z, rot: buildRot3(baseAimRotYaw + torsoYawOffset + leftArmGuardYaw, pitch + 0.15 + torsoWalkPitch * 0.5, roll + torsoWalkRoll), hitFlash });
    if (rig.stowedRifle) {
      const rsOff = transformVec3(torsoRot, 0, -11.5 * s, 13.0 * s);
      voxelDraws.push({ mesh: rig.stowedRifle, x: px + rsOff.x, y: py + rsOff.y, z: waistZ + rsOff.z, rot: buildRot3(baseAimRotYaw + torsoYawOffset + torsoWalkYaw, torsoWalkPitch, 0.35 + torsoWalkRoll) });
    }
  }

  const bpOff = rig.isScultaCad ? { x: 0, y: 0, z: 0 } : transformVec3(torsoRot, 0, -3.2 * s, 1.5 * s);
  voxelDraws.push({ mesh: rig.backpack, x: px + bpOff.x, y: py + bpOff.y, z: waistZ + bpOff.z, rot: torsoRot, hitFlash });
}

function pushGoufCustomDraws(voxelDraws, rig, x, y, z, legYaw, aimYaw, stride, speedXY, evading, hitFlash, footImpact = 0, combatState = null, outMuzzle = null) {
  const gs = rig.scale;
  const walkBlend = evading ? 0 : clamp(speedXY / 55, 0, 1);
  const idleBlend = evading ? 0 : (1.0 - walkBlend);
  const sn = Math.sin(stride);
  const cs = Math.cos(stride);
  const walkDrop = -Math.pow(Math.abs(sn), 1.55) * 2.3 * walkBlend - footImpact * 1.1;
  const idleBreath = Math.sin(state.time * 2.0 + x * 0.05) * 0.34 * idleBlend;

  const rightDirX = -Math.sin(legYaw);
  const rightDirY = Math.cos(legYaw);
  const px = x + rightDirX * (sn * 0.9 * walkBlend);
  const py = y + rightDirY * (sn * 0.9 * walkBlend);
  const hipZ = z + 44.0 * gs + walkDrop - 0.55;

  const legRotYaw = legYaw - Math.PI * 0.5;
  const baseAimYaw = aimYaw - Math.PI * 0.5;
  const baseLean = evading ? -0.24 : (-0.045 - 0.07 * walkBlend - footImpact * 0.04);
  const splay = 0.065;

  const pYaw = -sn * 0.075 * walkBlend;
  const pRoll = -sn * 0.052 * walkBlend;
  const pRot = buildRot3(legRotYaw + pYaw, baseLean * 0.4, pRoll);
  voxelDraws.push({ mesh: rig.pelvis, x: px, y: py, z: hipZ, rot: pRot, hitFlash });

  const offR = transformVec3(pRot, -6.2 * gs, 0, 0);
  const offL = transformVec3(pRot, 6.2 * gs, 0, 0);
  const legPitchR = evading ? -0.20 : ((sn >= 0 ? sn * 0.44 : sn * 0.35) * walkBlend + idleBlend * 0.03);
  const legPitchL = evading ? -0.44 : ((-sn >= 0 ? -sn * 0.44 : -sn * 0.35) * walkBlend - idleBlend * 0.04);
  const liftR = evading ? 0 : Math.max(0, cs) * 2.2 * walkBlend;
  const liftL = evading ? 0 : Math.max(0, -cs) * 2.2 * walkBlend;
  voxelDraws.push({ mesh: rig.legR, x: px + offR.x, y: py + offR.y, z: hipZ + offR.z + liftR, rot: buildRot3(legRotYaw + pYaw * 0.45, legPitchR, splay), hitFlash });
  voxelDraws.push({ mesh: rig.legL, x: px + offL.x, y: py + offL.y, z: hipZ + offL.z + liftL, rot: buildRot3(legRotYaw + pYaw * 0.45, legPitchL, -splay), hitFlash });

  // Articulated Norris Packard Gouf Custom Arm & Torso Kinematics:
  // Modes: 'guard' (heroic Gatling Shield angled guard + low-back swept Heat Sword),
  //        'gatling' (left Gatling Shield locked forward firing + right sword counter-poise),
  //        'slash' (dynamic 3-phase wide diagonal Heat Sword cleave!)
  const firing = combatState && combatState.firing;
  const recoil = combatState ? (combatState.recoil || 0) : 0;
  const slashTime = combatState ? (combatState.slashTime || 0) : 0;
  const slashDur = combatState ? (combatState.slashDur || 0.56) : 0.56;
  const hangarPose = combatState ? (combatState.hangarPose ?? -1) : -1;

  let torsoYawOff = 0.14; // slightly angled presenting iconic left Gatling Shield
  let torsoPitchExtra = 0;
  let swordYawOff = 0.04, swordPitchOff = 0.0, swordRollOff = -0.04;
  let gatYawOff = -0.10, gatPitchOff = -0.36, gatRollOff = 0.14;
  let gatRecoilY = 0;

  if (slashTime > 0) {
    // 3-Stage Explosive Diagonal Heat Sword Cleave sweeping from lowered side-rest!
    // (Outward -X arm: yaw > 0 winds back, yaw < 0 whips across front; roll > 0 raises blade!)
    const p = 1.0 - slashTime / slashDur;
    if (p < 0.25) {
      const u = p / 0.25;
      torsoYawOff = lerp(0.14, -0.72, u);
      torsoPitchExtra = lerp(0, 0.14, u);
      swordYawOff = lerp(0.04, 0.52, u);
      swordRollOff = lerp(-0.04, 0.56, u);
      swordPitchOff = lerp(0, 0.12, u);
      gatYawOff = lerp(-0.10, 0.42, u);
      gatPitchOff = lerp(-0.36, -0.42, u);
    } else if (p < 0.62) {
      const u = (p - 0.25) / 0.37;
      const e = 1 - Math.pow(1 - u, 3);
      torsoYawOff = lerp(-0.72, 0.98, e);
      torsoPitchExtra = -0.24 * Math.sin(u * Math.PI);
      swordYawOff = lerp(0.52, -1.28, e);
      swordRollOff = lerp(0.56, 0.64, e);
      swordPitchOff = lerp(0.12, 0.22, e);
      gatYawOff = lerp(0.42, 0.55, e);
      gatPitchOff = -0.42;
    } else {
      const u = (p - 0.62) / 0.38;
      torsoYawOff = lerp(0.98, 0.14, u);
      swordYawOff = lerp(-1.28, 0.04, u);
      swordRollOff = lerp(0.64, -0.04, u);
      swordPitchOff = lerp(0.22, 0, u);
      gatYawOff = lerp(0.55, -0.10, u);
      gatPitchOff = lerp(-0.42, -0.36, u);
    }
  } else if (hangarPose === 2) {
    // Hangar Showcase Pose 2: Dynamic Mid-Cleave Heat Sword Duelist Pose!
    torsoYawOff = -0.26;
    torsoPitchExtra = -0.10;
    swordYawOff = -0.68;
    swordRollOff = 0.54 + Math.sin(state.time * 2.5) * 0.04;
    swordPitchOff = 0.16;
    gatYawOff = 0.38;
    gatPitchOff = -0.34;
    gatRollOff = 0.16;
  } else if (firing || hangarPose === 1) {
    // Active 75mm 6-Barrel Gatling Suppression Aim (matching ROBOT魂 ver. A.N.I.M.E. firing silhouette!)
    torsoYawOff = 0.24;
    const vib = firing ? (Math.sin(state.time * 55) * 0.025 + recoil * 0.06) : 0;
    gatYawOff = -0.22; // aligns Gatling barrels dead-straight onto aimYaw!
    gatPitchOff = 0.08 + vib;
    gatRollOff = 0.04;
    gatRecoilY = -recoil * 3.2 * gs;
    // Right arm extends cleanly OUTWARD to the right side for firing balance!
    swordYawOff = 0.16;
    swordPitchOff = 0.04;
    swordRollOff = 0.26 + Math.sin(state.time * 3.0) * 0.03;
  } else {
    // Classic ROBOT魂 ver. A.N.I.M.E. Guard Pose (Heat Sword lowered cleanly at right side, heavy Gatling Shield hanging ready!)
    const sway = Math.sin(state.time * 2.4) * 0.03;
    torsoYawOff = 0.14;
    gatYawOff = -0.10;
    gatPitchOff = -0.38 + sway;
    gatRollOff = 0.14;
    swordYawOff = 0.04;
    swordPitchOff = -sway * 0.6;
    swordRollOff = -0.04 - sway * 0.5;
  }

  const waistZ = hipZ + 4.0 * gs + idleBreath;
  const torsoRot = buildRot3(
    baseAimYaw + torsoYawOff + sn * 0.065 * walkBlend,
    baseLean + torsoPitchExtra,
    sn * 0.040 * walkBlend
  );
  voxelDraws.push({ mesh: rig.torso, x: px, y: py, z: waistZ, rot: torsoRot, hitFlash });

  const bpOff = rig.isScultaCad ? { x: 0, y: 0, z: 0 } : transformVec3(torsoRot, 0, -1.5 * gs, 1.0 * gs);
  voxelDraws.push({ mesh: rig.backpack, x: px + bpOff.x, y: py + bpOff.y, z: waistZ + bpOff.z, rot: torsoRot, hitFlash });

  // Delayed heavy arm bob
  const armBobZ = -Math.pow(Math.abs(Math.sin(stride - 0.35)), 1.5) * 1.0 * walkBlend - footImpact * 0.6;

  // Right Arm (-X): Articulated Heat Sword Arm
  const shR = transformVec3(torsoRot, -14.5 * gs, 0, 16.5 * gs + armBobZ);
  const swordRot = buildRot3(
    baseAimYaw + torsoYawOff * 0.7 + swordYawOff,
    baseLean + torsoPitchExtra + swordPitchOff,
    swordRollOff
  );
  voxelDraws.push({ mesh: rig.armR_sword, x: px + shR.x, y: py + shR.y, z: waistZ + shR.z, rot: swordRot, hitFlash });

  // Left Arm (+X): Articulated 75mm 6-Barrel Gatling Shield Arm
  const shL = transformVec3(torsoRot, 14.5 * gs, gatRecoilY, 16.5 * gs + armBobZ);
  const gatRot = buildRot3(
    baseAimYaw + torsoYawOff + gatYawOff,
    baseLean + gatPitchOff,
    gatRollOff
  );
  voxelDraws.push({ mesh: rig.armL_gatling, x: px + shL.x, y: py + shL.y, z: waistZ + shL.z, rot: gatRot, hitFlash });

  // Exact 6-barrel Gatling rotary muzzle tip in world coordinates!
  if (outMuzzle) {
    const mOff = transformVec3(gatRot, 6.0 * gs, 56.5 * gs, -13.4 * gs);
    outMuzzle.x = px + shL.x + mOff.x;
    outMuzzle.y = py + shL.y + mOff.y;
    outMuzzle.z = waistZ + shL.z + mOff.z;
  }
}

function pushBossMsDraws(voxelDraws, rig, x, y, z, legYaw, aimYaw, stride, speedXY, evading, hitFlash, footImpact = 0, rigMode = 0) {
  const gs = rig.scale;
  const walkBlend = evading ? 0 : clamp(speedXY / 55, 0, 1);
  const idleBlend = evading ? 0 : (1.0 - walkBlend);
  const sn = Math.sin(stride);
  const cs = Math.cos(stride);
  const walkDrop = -Math.pow(Math.abs(sn), 1.55) * 2.3 * walkBlend - footImpact * 1.1;
  const idleBreath = Math.sin(state.time * 2.0 + x * 0.05) * 0.32 * idleBlend;

  const rightDirX = -Math.sin(legYaw);
  const rightDirY = Math.cos(legYaw);
  const px = x + rightDirX * (sn * 0.9 * walkBlend);
  const py = y + rightDirY * (sn * 0.9 * walkBlend);
  const hipZ = z + 44.0 * gs + walkDrop - 0.55;

  const legRotYaw = legYaw - Math.PI * 0.5;
  const torsoRotYaw = aimYaw - Math.PI * 0.5;
  const lean = evading ? -0.26 : (-0.045 - 0.07 * walkBlend - footImpact * 0.04);
  const splay = 0.06;

  const pYaw = -sn * 0.075 * walkBlend;
  const pRoll = -sn * 0.052 * walkBlend;
  const pRot = buildRot3(legRotYaw + pYaw, lean * 0.4, pRoll);
  voxelDraws.push({ mesh: rig.pelvis, x: px, y: py, z: hipZ, rot: pRot, hitFlash });

  const offR = transformVec3(pRot, -6.2 * gs, 0, 0);
  const offL = transformVec3(pRot, 6.2 * gs, 0, 0);
  const legPitchR = evading ? -0.20 : ((sn >= 0 ? sn * 0.44 : sn * 0.35) * walkBlend + idleBlend * 0.03);
  const legPitchL = evading ? -0.44 : ((-sn >= 0 ? -sn * 0.44 : -sn * 0.35) * walkBlend - idleBlend * 0.04);
  const liftR = evading ? 0 : Math.max(0, cs) * 2.2 * walkBlend;
  const liftL = evading ? 0 : Math.max(0, -cs) * 2.2 * walkBlend;

  voxelDraws.push({ mesh: rig.legR, x: px + offR.x, y: py + offR.y, z: hipZ + offR.z + liftR, rot: buildRot3(legRotYaw + pYaw * 0.45, legPitchR, splay), hitFlash });
  voxelDraws.push({ mesh: rig.legL, x: px + offL.x, y: py + offL.y, z: hipZ + offL.z + liftL, rot: buildRot3(legRotYaw + pYaw * 0.45, legPitchL, -splay), hitFlash });
  voxelDraws.push({
    mesh: rig.upper, x: px, y: py, z: hipZ + 4.0 * gs + idleBreath,
    rot: buildRot3(torsoRotYaw + sn * 0.065 * walkBlend, lean, sn * 0.040 * walkBlend),
    hitFlash,
  });
}

// ======================== ASSEMBLE RENDER FRAME ========================
// Reusable frame scratch buffers (zero per-frame array churn -> smooth mobile GC!)
const _frameVoxelDraws = [];
const _frameShadows = [];
const _frameLights = [];
const _frameWinds = [];
const _frameRipples = [];
const _frameScorches = [];
const _frameParticles = [];
const _frameObj = {
  camX: 0, camY: 0, zoom: 1, time: 0, lighting: null, spaceMode: false,
  voxelDraws: _frameVoxelDraws, lights: _frameLights, winds: _frameWinds,
  ripples: _frameRipples, shadows: _frameShadows, scorches: _frameScorches,
  mechDownwash: { x: 0, y: 0, z: 0, strength: 0 },
  particles: _frameParticles,
  maxLights: 16, maxParticles: MAX_PARTICLES, grassDrawCount: 64000,
};

// Smooth ease envelope (0 -> 1 -> 1 -> 0) over a 3.0s Hangar Weapon Demo for White Base hatches & cannons!
function getWhiteBaseHangarDeploy() {
  if (state.hangarAction !== 'attack' || state.hangarAttackTimer <= 0) return { main: 0, mega: 0, firing: 0, beamPower: 0, tDemo: 0 };
  const tDemo = clamp(state.time - state.hangarAttackStart, 0, 3.0);
  const openT = clamp(tDemo / 0.50, 0, 1);
  const closeT = clamp((3.0 - tDemo) / 0.50, 0, 1);
  const env = Math.min(openT, closeT);
  const smooth = env * env * (3 - 2 * env);
  const firing = (tDemo >= 0.50 && tDemo <= 2.35) ? 1 : 0;
  // Continuous 1.0s full-power Mega-Particle Beam (0.50s..1.50s) + 0.85s smooth fade-out (1.50s..2.35s)!
  let beamPower = 0;
  if (tDemo >= 0.50 && tDemo < 1.50) {
    beamPower = clamp((tDemo - 0.50) / 0.10, 0, 1);
  } else if (tDemo >= 1.50 && tDemo < 2.35) {
    beamPower = clamp(1 - (tDemo - 1.50) / 0.85, 0, 1);
  }
  const w = state.hangarWeapon;
  return {
    main: (w === 'wb_880' || w === 'wb_all') ? smooth : 0,
    mega: (w === 'wb_mega' || w === 'wb_all') ? smooth : 0,
    firing,
    beamPower: (w === 'wb_mega' || w === 'wb_all') ? beamPower : 0,
    tDemo,
  };
}

// Unified Sculta-GLB Space Model Drawer (supports Ball, Oggo, Salamis, Magellan, Musai, Chibe, and White Base's 9 articulated weapon groups!)
function pushSpaceModelDraws(voxelDraws, modelId, x, y, z, yaw, scale = 1.0, opts = {}) {
  const mdl = spaceModels[modelId];
  if (!mdl) return;
  const rot = buildRot3(yaw - Math.PI * 0.5);
  const hitFlash = opts.hitFlash || 0;
  const dMain = opts.wbMainDeploy || 0;
  const dMega = opts.wbMegaDeploy || 0;
  const recoil = opts.recoil || 0;
  const turretRot = opts.turretYaw !== undefined ? buildRot3(opts.turretYaw - Math.PI * 0.5) : rot;

  for (let i = 0; i < mdl.list.length; i++) {
    const { group, mesh } = mdl.list[i];
    let lx = 0, ly = 0, lz = 0;
    let useRot = rot;
    let dx = 0, dy = 0, dz = 0;
    let pivoted = false;
    if (modelId === 'ship_whitebase') {
      if (group === 'hatch_main_l') lx = -3.15 * dMain;
      else if (group === 'hatch_main_r') lx = 3.15 * dMain;
      else if (group === 'cannon_main') {
        ly = 6.0 * dMain - recoil * 1.4; lz = 4.6 * dMain;
        if (opts.wbMainYaw !== undefined && dMain > 0.35) {
          useRot = buildRot3(opts.wbMainYaw - Math.PI * 0.5);
          const pShip = transformVec3(rot, 0, (7.6 + ly) * scale, (3.8 + lz) * scale);
          const pRaw  = transformVec3(useRot, 0, 7.6 * scale, 3.8 * scale);
          dx = pShip.x - pRaw.x; dy = pShip.y - pRaw.y; dz = pShip.z - pRaw.z;
          pivoted = true;
        }
      } else if (group === 'shield_l_u' || group === 'shield_r_u') lz = 4.6 * dMega;
      else if (group === 'shield_l_d' || group === 'shield_r_d') lz = -4.2 * dMega;
      else if (group === 'mega_l') {
        lx = -7.6 * dMega; ly = -recoil * 0.8;
        if (opts.wbMegaYawL !== undefined && dMega > 0.45) {
          useRot = buildRot3(opts.wbMegaYawL - Math.PI * 0.5);
          const pShip = transformVec3(rot, (-15.6 + lx) * scale, 2.0 * scale, 7.6 * scale);
          const pRaw  = transformVec3(useRot, -15.6 * scale, 2.0 * scale, 7.6 * scale);
          dx = pShip.x - pRaw.x; dy = pShip.y - pRaw.y; dz = pShip.z - pRaw.z;
          pivoted = true;
        }
      } else if (group === 'mega_r') {
        lx = 7.6 * dMega; ly = -recoil * 0.8;
        if (opts.wbMegaYawR !== undefined && dMega > 0.45) {
          useRot = buildRot3(opts.wbMegaYawR - Math.PI * 0.5);
          const pShip = transformVec3(rot, (15.6 + lx) * scale, 2.0 * scale, 7.6 * scale);
          const pRaw  = transformVec3(useRot, 15.6 * scale, 2.0 * scale, 7.6 * scale);
          dx = pShip.x - pRaw.x; dy = pShip.y - pRaw.y; dz = pShip.z - pRaw.z;
          pivoted = true;
        }
      }
    } else if ((modelId === 'ball' || modelId === 'oggo') && group === 'turret') {
      useRot = turretRot;
      ly = -recoil * 1.2;
    }
    if (!pivoted && (lx !== 0 || ly !== 0 || lz !== 0)) {
      const off = transformVec3(useRot, lx * scale, ly * scale, lz * scale);
      dx = off.x; dy = off.y; dz = off.z;
    }
    voxelDraws.push({ mesh, x: x + dx, y: y + dy, z: z + dz, rot: useRot, voxelSize: scale, hitFlash });
  }
}

function buildRenderFrame() {
  const allowShake = state.mode === 'playing' && (!state.paused || state.gameOver) && state.shake > 0.1;
  const shakeX = allowShake ? (Math.random() - 0.5) * state.shake * 1.6 : 0;
  const shakeY = allowShake ? (Math.random() - 0.5) * state.shake * 1.6 : 0;
  const camX = state.camX + shakeX;
  const camY = state.camY + shakeY;

  const voxelDraws = _frameVoxelDraws; voxelDraws.length = 0;
  const shadows = _frameShadows; shadows.length = 0;
  const lights = _frameLights; lights.length = 0;
  const winds = _frameWinds; winds.length = 0;
  const culledRipples = _frameRipples; culledRipples.length = 0;
  const culledScorches = _frameScorches; culledScorches.length = 0;
  const renderParticles = _frameParticles; renderParticles.length = 0;

  const hangarItem = state.mode === 'hangar' ? HANGAR_CATALOG[state.hangarIdx] : null;
  const activeSpaceMode = (state.mode === 'hangar') ? !!hangarItem?.isSpaceUnit : (state.mode === 'playing' && isSpaceMap());

  // Static Ruined City Architecture (skipped cleanly in Deep Space Mode!)
  const invZoom = 1.0 / Math.max(0.62, state.zoom * 0.85);
  const cullX = 460 * invZoom;
  const cullY = 390 * invZoom;
  const fxCullX = cullX + 40;
  const fxCullY = cullY + 40;
  if (!activeSpaceMode) {
    for (let i = 0; i < staticBuildings.length; i++) {
      const sb = staticBuildings[i];
      if (Math.abs(sb.x - camX) > cullX || Math.abs(sb.y - camY) > cullY) continue;
      voxelDraws.push({ mesh: sb.mesh, x: sb.x, y: sb.y, z: sb.z, rot: sb.rot });
      if (sb.shadow) shadows.push(sb.shadow);
      if (sb.lampLight) {
        const flicker = 0.88 + 0.12 * Math.sin(state.time * 9.0 + sb.x);
        lights.push({ x: sb.lampLight.x, y: sb.lampLight.y, z: sb.lampLight.z, r: 1.0, g: 0.68, b: 0.30, radius: 85, intensity: 0.95 * flicker });
      }
    }
  }

  // === HANGAR SHOWCASE MODE: Render Selected Unit Up-Close on Rotating Turntable ===
  if (state.mode === 'hangar') {
    const item = hangarItem;
    const hx = MAP_CX, hy = MAP_CY, hz = item?.isSpaceUnit ? (10 + Math.sin(state.time * 2.0) * 1.8) : 0;
    const ang = state.hangarAngle;
    const inspection = heroModels[item.id]?.inspection;
    if (inspection) {
      if (state.hangarRigMode) {
        drawInspection(voxelDraws, inspection, item.id, hx, hy, ang);
        hangarMuzzlePos.valid = false;
      } else {
        drawMotion(voxelDraws, heroModels, item.id, previewMotion(item.id, hx, hy, ang), hangarMuzzlePos);
        hangarMuzzlePos.valid = Number.isFinite(hangarMuzzlePos.x);
      }
      shadows.push({ x: hx, y: hy, z: 22, radius: 22 });
    } else if (item.isSpaceUnit && spaceModels[item.id]) {
      const sc = item.hangarScale || 0.72;
      let wbDep = { main: 0, mega: 0, firing: 0, tDemo: 0 };
      let recoil = 0;
      if (item.id === 'ship_whitebase') {
        wbDep = getWhiteBaseHangarDeploy();
        if (wbDep.firing && (state.hangarWeapon === 'wb_880' || state.hangarWeapon === 'wb_all')) {
          recoil = Math.max(0, 1 - ((wbDep.tDemo % 0.65) * 4.5));
        }
      } else if (state.hangarAction === 'attack' && state.hangarAttackTimer > 0) {
        const td = Math.max(0, state.time - state.hangarAttackStart);
        recoil = Math.max(0, 1 - ((td % 0.45) * 6.0));
      }
      pushSpaceModelDraws(voxelDraws, item.id, hx, hy, hz, ang, sc, {
        wbMainDeploy: wbDep.main, wbMegaDeploy: wbDep.mega, recoil,
      });
      if (item.isShip) {
        lights.push({ x: hx - Math.cos(ang) * 28, y: hy - Math.sin(ang) * 28, z: hz + 6, r: 0.45, g: 0.78, b: 1.0, radius: 95, intensity: 0.75 });
      }
    } else if (item.id === 'magella') {
      voxelDraws.push({ mesh: magellaMeshes.hull, x: hx, y: hy, z: hz, rot: buildRot3(ang - Math.PI * 0.5) });
      voxelDraws.push({ mesh: magellaMeshes.turret, x: hx, y: hy, z: hz + 9.0 * magellaMeshes.scale, rot: buildRot3(ang - Math.PI * 0.5) });
      shadows.push({ x: hx, y: hy, z: 10, radius: 18 });
    } else if (item.id === 'type61') {
      voxelDraws.push({ mesh: tankMeshes.hullSkirt, x: hx, y: hy, z: hz, rot: buildRot3(ang - Math.PI * 0.5) });
      voxelDraws.push({ mesh: tankMeshes.turret, x: hx, y: hy, z: hz + 8.0 * tankMeshes.scale, rot: buildRot3(ang - Math.PI * 0.5) });
      shadows.push({ x: hx, y: hy, z: 9, radius: 16 });
    }

    // Render Live Hangar Demo Bullets, Rockets & Heavy Shells in the shared-depth pixel VFX pipeline!
    for (let i = 0; i < hangarShots.length; i++) {
      const s = hangarShots[i];
      if (s.kind === 'beam') {
        if (s.isZeonBeam) lights.push({ x: s.x, y: s.y, z: s.z, r: 0.25, g: 1.0, b: 0.45, radius: 42, intensity: 1.25 });
        else lights.push({ x: s.x, y: s.y, z: s.z, r: 1.0, g: 0.25, b: 0.65, radius: 42, intensity: 1.25 });
        continue;
      }
      const rotS = Math.atan2(-s.vy * 0.6293 + s.vz * 0.7771, s.vx);
      if (s.kind === 'rocket') {
        renderParticles.push({ x: s.x, y: s.y, z: s.z, size: 13.5, scaleY: 0.56, sprite: 19, rot: rotS, r: 1.0, g: 0.82, b: 0.22, alpha: 1, emissive: true });
        lights.push({ x: s.x, y: s.y, z: s.z, r: 1.0, g: 0.64, b: 0.18, radius: 64, intensity: 1.6 });
      } else if (s.kind === 'vulcan_tracer') {
        const sz = s.size || 7.2;
        renderParticles.push({ x: s.x, y: s.y, z: s.z, size: sz, scaleY: 1.0, sprite: 18, rot: rotS, r: 1.0, g: 0.86, b: 0.14, alpha: 1, emissive: true });
        renderParticles.push({ x: s.x, y: s.y, z: s.z + 0.12, size: sz * 0.48, scaleY: 0.85, sprite: 18, rot: rotS, r: 1.0, g: 1.0, b: 0.82, alpha: 1, emissive: true });
      } else if (s.kind === 'twin_shell') {
        const sz = s.size || 9.4;
        renderParticles.push({ x: s.x, y: s.y, z: s.z, size: sz, scaleY: 0.90, sprite: 18, rot: rotS, r: 1.0, g: 0.72, b: 0.06, alpha: 1, emissive: true });
        renderParticles.push({ x: s.x, y: s.y, z: s.z + 0.15, size: sz * 0.52, scaleY: 0.74, sprite: 18, rot: rotS, r: 1.0, g: 1.0, b: 0.78, alpha: 1, emissive: true });
        lights.push({ x: s.x, y: s.y, z: s.z, r: 1.0, g: 0.74, b: 0.18, radius: 46, intensity: 1.1 });
      } else if (s.kind === 'shell' || s.kind === 'slug') {
        renderParticles.push({ x: s.x, y: s.y, z: s.z, size: 15.0, scaleY: 0.92, sprite: 18, rot: rotS, r: 1.0, g: 0.86, b: 0.10, alpha: 1, emissive: true });
        renderParticles.push({ x: s.x, y: s.y, z: s.z + 0.15, size: 8.5, scaleY: 0.76, sprite: 18, rot: rotS, r: 1.0, g: 1.0, b: 0.76, alpha: 1, emissive: true });
        lights.push({ x: s.x, y: s.y, z: s.z, r: 1.0, g: 0.78, b: 0.20, radius: 56, intensity: 1.4 });
      } else {
        renderParticles.push({ x: s.x, y: s.y, z: s.z, size: 10.6, scaleY: 1.0, sprite: 18, rot: rotS, r: 1.0, g: 0.90, b: 0.04, alpha: 1, emissive: true });
        renderParticles.push({ x: s.x, y: s.y, z: s.z + 0.15, size: 5.4, scaleY: 0.84, sprite: 18, rot: rotS, r: 1.0, g: 1.0, b: 0.64, alpha: 1, emissive: true });
      }
    }

    // Subtle neutral gallery rim light (preserves deep arcade military palette without washing out colors!)
    lights.push({ x: hx - 25, y: hy + 30, z: 36, r: 0.92, g: 0.94, b: 0.98, radius: 135, intensity: activeSpaceMode ? 0.42 : 0.22 });
    _frameObj.camX = camX; _frameObj.camY = camY; _frameObj.zoom = state.zoom; _frameObj.time = state.time;
    _frameObj.lighting = activeSpaceMode ? SPACE_LIGHTING : LIGHTING_PRESETS[state.lightPresetIdx];
    _frameObj.spaceMode = activeSpaceMode;
    _frameObj.spaceFlip = false;
    _frameObj.mechDownwash.x = 0; _frameObj.mechDownwash.y = 0; _frameObj.mechDownwash.z = 99; _frameObj.mechDownwash.strength = 0;
    _frameObj.maxLights = getActiveMaxLights();
    _frameObj.maxParticles = getActiveMaxParticles();
    _frameObj.grassDrawCount = activeSpaceMode ? 0 : getActiveGrassCount();
    return _frameObj;
  }

  // === A BAOA QU OPPOSING 2x CAPITAL SHIP BATTLE LINES & WHITE BASE BOSS EVENT ===
  if (activeSpaceMode) {
    for (let i = 0; i < spaceFleet.length; i++) {
      const sh = spaceFleet[i];
      if (sh.hp <= 0) continue;
      if (Math.abs(sh.x - camX) > cullX + 165 || Math.abs(sh.y - camY) > cullY + 185) continue;
      pushSpaceModelDraws(voxelDraws, sh.shipId, sh.x, sh.y, sh.z, sh.yaw, sh.scale, {
        hitFlash: sh.hitFlash || 0,
      });
    }
    if (whiteBaseEvent && whiteBaseEvent.hp > 0) {
      const wb = whiteBaseEvent;
      if (Math.abs(wb.x - camX) <= cullX + 185 && Math.abs(wb.y - camY) <= cullY + 195) {
        pushSpaceModelDraws(voxelDraws, wb.shipId || 'ship_whitebase', wb.x, wb.y, wb.z, wb.yaw, wb.scale, {
          hitFlash: wb.hitFlash || 0,
          wbMainDeploy: wb.wbMainDeploy || 0,
          wbMegaDeploy: wb.wbMegaDeploy || 0,
          wbMainYaw: wb.mainAimYaw,
          wbMegaYawL: wb.megaAimYawL,
          wbMegaYawR: wb.megaAimYawR,
        });
      }
    }
  }

  // === PLAY / TITLE BACKGROUND SCENE ===
  const playerRig = state.unitId === 'gouf' ? goufRig : state.unitId === 'gundam' ? gundamRig : (state.faction === 'zeon' ? zakuRig : gmRig);
  const speedXY = Math.hypot(mech.vx, mech.vy);

  if (state.mode === 'playing' && !state.gameOver && !mech.destroyed) {
    const id = state.unitId || (state.faction==='zeon'?'zaku':'gm');
    if(heroModels[id]){
      const salvo=state.faction==='efsf'&&mech.salvoTime>0&&mech.axeSwingTime<=0;
      drawMotion(voxelDraws,heroModels,id,playerMotion(salvo),mech.muzzlePos);
    } else pushPlayableMsDraws(
      voxelDraws, playerRig, mech.x, mech.y, mech.z,
      mech.legYaw, mech.aimYaw, mech.pitch, mech.roll,
      mech.stridePhase, mech.grounded, speedXY,
      mech.weapon, mech.specialWeapon, mech.recoilR, mech.reloadTimer,
      { swingTime: mech.axeSwingTime, swingDur: mech.axeSwingDur, comboStep: mech.axeComboStep },
      mech.hitFlash, mech.muzzlePos,
      { footImpact: mech.footImpact, landingSquat: mech.landingSquat, isBoosting: mech.qbTimer > 0, dash:mech.dashBlend, air:mech.airBlend, vertical:clamp(mech.vz/120,-1,1), reverse:mech.reverse }
    );
    shadows.push({ x: mech.x, y: mech.y, z: mech.z + 20, radius: 19 });
  }

  const altFade = clamp(1.0 - mech.z / 76, 0.25, 1.0);
  const thrustPower = state.mode === 'playing'
    ? clamp(0.42 + (speedXY / 180) * 0.55 + (mech.isHovering ? 1.15 : 0) + (mech.qbTimer > 0 ? 0.95 : 0), 0.35, 2.0) * altFade
    : 0;
  if (thrustPower > 0.05) {
    const sideX = -Math.sin(mech.aimYaw) * 15, sideY = Math.cos(mech.aimYaw) * 15;
    winds.push({ x: mech.x + sideX, y: mech.y + sideY, radius: 62, strength: thrustPower, type: 1, spin: 1 });
    winds.push({ x: mech.x - sideX, y: mech.y - sideY, radius: 62, strength: thrustPower, type: 1, spin: -1 });
    lights.push({
      x: mech.x - Math.cos(mech.aimYaw) * 8, y: mech.y - Math.sin(mech.aimYaw) * 8, z: mech.z + 18,
      r: 1.0, g: 0.64, b: 0.24, radius: mech.isHovering ? 88 : 54,
      intensity: 0.5 + (mech.isHovering ? 1.45 : 0) + (mech.qbTimer > 0 ? 1.3 : 0),
    });
  }

  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (Math.abs(pk.x - camX) > cullX || Math.abs(pk.y - camY) > cullY) continue;
    const hoverZ = pk.z + 2 + Math.sin(state.time * 5 + pk.x) * 2;
    voxelDraws.push({ mesh: supplyCrateMesh, x: pk.x, y: pk.y, z: hoverZ, rot: buildRot3(state.time * 1.8) });
    lights.push({ x: pk.x, y: pk.y, z: hoverZ + 6, r: 0.35, g: 1.0, b: 0.62, radius: 48, intensity: 1.1 });
  }

  // Render All Enemies, Bosses, Tanks & Diverse Urban Cover Props (viewport-culled!)
  for (const t of destructibles) {
    if (t.hp <= 0 || t.isWarship) continue;
    if (Math.abs(t.x - camX) > cullX || Math.abs(t.y - camY) > cullY) continue;
    const tSpd = Math.hypot(t.vx || 0, t.vy || 0);
    const unitId=t.type?.replace(/^boss_/,'');
    if(t.isMs && heroModels[unitId]?.inspection){
      t.muzzlePos??={};
      drawMotion(voxelDraws,heroModels,unitId,enemyMotion(t),t.muzzlePos);
      shadows.push({x:t.x,y:t.y,z:t.z+21,radius:t.isBoss?22:19});
      if(t.isBoss)lights.push({x:t.x,y:t.y,z:t.z+26,r:unitId==='gouf' ? 0.45:1,g:.8,b:unitId==='gouf'?1:.45,radius:64,intensity:.75});
    } else if (t.type === 'gm' || t.type === 'zaku') {
      const rig = t.type === 'gm' ? gmRig : zakuRig;
      pushPlayableMsDraws(voxelDraws, rig, t.x, t.y, t.z, t.legYaw, t.aimYaw, t.evadeTimer > 0 ? -0.24 : 0, 0, t.stride, true, tSpd, 1, null, 0, 0, null, t.hitFlash, null, { footImpact: t.footImpact || 0, isBoosting: t.evadeTimer > 0 });
      shadows.push({ x: t.x, y: t.y, z: t.z + 20, radius: 19 });
    } else if (t.type === 'boss_gouf') {
      pushGoufCustomDraws(
        voxelDraws, goufRig, t.x, t.y, t.z, t.legYaw, t.aimYaw, t.stride, tSpd, t.evadeTimer > 0,
        t.hitFlash, t.footImpact || 0,
        { firing: t.burstLeft > 0, recoil: t.gatlingRecoil || 0, slashTime: t.slashTime || 0, slashDur: t.slashDur || 0.56 },
        t.muzzlePos
      );
      shadows.push({ x: t.x, y: t.y, z: t.z + 22, radius: 22 });
      lights.push({ x: t.x, y: t.y, z: t.z + 26, r: 0.45, g: 0.78, b: 1.0, radius: 64, intensity: 0.75 });
    } else if (t.type === 'boss_gundam') {
      pushBossMsDraws(voxelDraws, gundamRig, t.x, t.y, t.z, t.legYaw, t.aimYaw, t.stride, tSpd, t.evadeTimer > 0, t.hitFlash, t.footImpact || 0);
      shadows.push({ x: t.x, y: t.y, z: t.z + 22, radius: 22 });
      lights.push({ x: t.x, y: t.y, z: t.z + 26, r: 1.0, g: 0.85, b: 0.45, radius: 64, intensity: 0.75 });
    } else if (t.type === 'ball' || t.type === 'oggo') {
      const tFlash = (t.stunImmuneTimer || 0) > 0 ? Math.max(t.hitFlash || 0, 0.42 + 0.24 * Math.sin(state.time * 26)) : t.hitFlash;
      pushSpaceModelDraws(voxelDraws, t.type, t.x, t.y, t.z, t.hullYaw, t.type === 'ball' ? 0.95 : 0.88, {
        turretYaw: t.turretYaw, hitFlash: tFlash,
      });
    } else if (t.type === 'type61') {
      const tFlash = (t.stunImmuneTimer || 0) > 0 ? Math.max(t.hitFlash || 0, 0.42 + 0.24 * Math.sin(state.time * 26)) : t.hitFlash;
      voxelDraws.push({ mesh: t.skirt ? tankMeshes.hullSkirt : tankMeshes.hull, x: t.x, y: t.y, z: t.z, rot: buildRot3(t.hullYaw - Math.PI * 0.5), hitFlash: tFlash });
      voxelDraws.push({ mesh: tankMeshes.turret, x: t.x, y: t.y, z: t.z + 8.0 * tankMeshes.scale, rot: buildRot3(t.turretYaw - Math.PI * 0.5), hitFlash: tFlash });
      shadows.push({ x: t.x, y: t.y, z: t.z + 7, radius: 13 });
    } else if (t.type === 'magella') {
      const tFlash = (t.stunImmuneTimer || 0) > 0 ? Math.max(t.hitFlash || 0, 0.42 + 0.24 * Math.sin(state.time * 26)) : t.hitFlash;
      voxelDraws.push({ mesh: magellaMeshes.hull, x: t.x, y: t.y, z: t.z, rot: buildRot3(t.hullYaw - Math.PI * 0.5), hitFlash: tFlash });
      voxelDraws.push({ mesh: magellaMeshes.turret, x: t.x, y: t.y, z: t.z + 9.0 * magellaMeshes.scale, rot: buildRot3(t.turretYaw - Math.PI * 0.5), hitFlash: tFlash });
      shadows.push({ x: t.x, y: t.y, z: t.z + 8, radius: 15 });
    } else if (t.mesh) {
      voxelDraws.push({ mesh: t.mesh, x: t.x, y: t.y, z: t.z, rot: buildRot3(t.yaw), hitFlash: t.hitFlash });
      if (t.type === 'bus' || t.type === 'truck' || t.type === 'apc' || t.type === 'car' || t.type === 'fuel' || t.type === 'generator') {
        const sr = t.type === 'bus' ? 22 : (t.type === 'truck' || t.type === 'apc' ? 17 : (t.type === 'car' ? 14 : 10));
        shadows.push({ x: t.x, y: t.y, z: 10, radius: sr });
      }
    }
  }

  // Viewport-cull winds, ripples, scorches, dynamic lights, particles, projectiles & ash!
  for (let i = 0; i < windWaves.length; i++) {
    const w = windWaves[i];
    if (Math.abs(w.x - camX) > fxCullX + w.radius || Math.abs(w.y - camY) > fxCullY + w.radius) continue;
    winds.push({ x: w.x, y: w.y, radius: w.radius, ringRadius: w.ringRadius, strength: w.strength, type: 2 });
  }
  for (let i = 0; i < ripples.length; i++) {
    const r = ripples[i];
    if (Math.abs(r.x - camX) > fxCullX || Math.abs(r.y - camY) > fxCullY) continue;
    culledRipples.push(r);
  }
  for (let i = 0; i < scorches.length; i++) {
    const sc = scorches[i];
    if (Math.abs(sc.x - camX) > fxCullX || Math.abs(sc.y - camY) > fxCullY) continue;
    culledScorches.push(sc);
  }
  for (let i = 0; i < flashLights.length; i++) {
    const fl = flashLights[i];
    if (Math.abs(fl.x - camX) > fxCullX + fl.radius || Math.abs(fl.y - camY) > fxCullY + fl.radius) continue;
    const fade = fl.life / fl.maxLife;
    lights.push({ x: fl.x, y: fl.y, z: fl.z, r: fl.r, g: fl.g, b: fl.b, radius: fl.radius, intensity: fl.intensity * fade * (0.85 + Math.random() * 0.25) });
  }
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    if (Math.abs(pt.x - camX) > fxCullX || Math.abs(pt.y - camY) > fxCullY) continue;
    renderParticles.push(pt);
  }

  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    if (Math.abs(p.x - camX) > fxCullX || Math.abs(p.y - camY) > fxCullY) continue;
    // Exact screen-space (+X right, +Y up) flight angle — fixes diagonal double-flip distortion!
    const rot = Math.atan2(-p.vy * 0.6293 + p.vz * 0.7771, p.vx);
    if(p.beam){
      lights.push({x:p.x,y:p.y,z:p.z,r:1,g:.22,b:.59,radius:36,intensity:1.35});
    }else if(p.vulcan){
      renderParticles.push({x:p.x,y:p.y,z:p.z,size:8.8,scaleY:.92,sprite:18,rot,r:1.0,g:0.92,b:0.02,alpha:1,emissive:true});
      renderParticles.push({x:p.x,y:p.y,z:p.z+.12,size:4.5,scaleY:.80,sprite:18,rot,r:1.0,g:1.0,b:0.65,alpha:1,emissive:true});
      lights.push({x:p.x,y:p.y,z:p.z,r:1.0,g:0.90,b:0.08,radius:26,intensity:0.72});
    }else if (p.type === 'bullet') {
      // High-saturation bright vivid YELLOW flattened American football + tight bright lemon-white center glint
      renderParticles.push({ x: p.x, y: p.y, z: p.z, size: 10.6, scaleY: 1.0, sprite: 18, rot, r: 1.0, g: 0.90, b: 0.02, alpha: 1, emissive: true });
      renderParticles.push({ x: p.x, y: p.y, z: p.z + 0.15, size: 5.4, scaleY: 0.85, sprite: 18, rot, r: 1.0, g: 1.0, b: 0.62, alpha: 1, emissive: true });
      if (p.lit) lights.push({ x: p.x, y: p.y, z: p.z, r: 1.0, g: 0.86, b: 0.12, radius: 30, intensity: 0.75 });
    } else if (p.type === 'bazooka_rocket') {
      renderParticles.push({ x: p.x, y: p.y, z: p.z, size: 15.5, scaleY: 0.56, sprite: 19, rot, r: 1.0, g: p.friendly ? 0.84 : 0.42, b: p.friendly ? 0.22 : 0.14, alpha: 1, emissive: true });
      lights.push({ x: p.x, y: p.y, z: p.z, r: 1.0, g: p.friendly ? 0.62 : 0.34, b: 0.14, radius: 72, intensity: 1.9 });
    } else if (p.type === 'asr_slug') {
      renderParticles.push({ x: p.x, y: p.y, z: p.z, size: 17.0, scaleY: 0.88, sprite: 18, rot, r: 1.0, g: p.friendly ? 0.92 : 0.38, b: p.friendly ? 0.05 : 0.08, alpha: 1, emissive: true });
      renderParticles.push({ x: p.x, y: p.y, z: p.z + 0.15, size: 10.0, scaleY: 0.72, sprite: 18, rot, r: 1.0, g: p.friendly ? 1.0 : 0.85, b: p.friendly ? 0.78 : 0.32, alpha: 1, emissive: true });
      lights.push({ x: p.x, y: p.y, z: p.z, r: 1.0, g: p.friendly ? 0.88 : 0.45, b: 0.22, radius: 64, intensity: 1.55 });
    } else if (p.type === 'missile') {
      renderParticles.push({ x: p.x, y: p.y, z: p.z, size: 11.5, scaleY: 0.56, sprite: 19, rot, r: 1.0, g: p.friendly ? 0.86 : 0.38, b: p.friendly ? 0.35 : 0.15, alpha: 1, emissive: true });
      lights.push({ x: p.x, y: p.y, z: p.z, r: 1.0, g: p.friendly ? 0.65 : 0.35, b: 0.18, radius: 44, intensity: 1.0 });
    } else if (p.type === 'tank_shell') {
      // High-saturation vivid orange-red shell football + hot yellow center glint
      renderParticles.push({ x: p.x, y: p.y, z: p.z, size: 13.5, scaleY: 1.0, sprite: 18, rot, r: 1.0, g: 0.22, b: 0.02, alpha: 1, emissive: true });
      renderParticles.push({ x: p.x, y: p.y, z: p.z + 0.15, size: 7.0, scaleY: 0.85, sprite: 18, rot, r: 1.0, g: 0.92, b: 0.25, alpha: 1, emissive: true });
      lights.push({ x: p.x, y: p.y, z: p.z, r: 1.0, g: 0.38, b: 0.08, radius: 44, intensity: 1.15 });
    } else {
      // High-saturation blazing BRIGHT RED flattened American football + tight hot-orange-red center glint (zero muddy dark red or pale pink!)
      renderParticles.push({ x: p.x, y: p.y, z: p.z, size: 10.8, scaleY: 1.0, sprite: 18, rot, r: 1.0, g: 0.05, b: 0.03, alpha: 1, emissive: true });
      renderParticles.push({ x: p.x, y: p.y, z: p.z + 0.15, size: 5.2, scaleY: 0.82, sprite: 18, rot, r: 1.0, g: 0.48, b: 0.22, alpha: 1, emissive: true });
      if (p.lit) lights.push({ x: p.x, y: p.y, z: p.z, r: 1.0, g: 0.12, b: 0.06, radius: 30, intensity: 0.78 });
    }
  }

  for (let i = 0; i < floatingAsh.length; i++) {
    const a = floatingAsh[i];
    if (Math.abs(a.x - camX) > cullX || Math.abs(a.y - camY) > cullY) continue;
    renderParticles.push(a);
  }

  _frameObj.camX = camX; _frameObj.camY = camY; _frameObj.zoom = state.zoom; _frameObj.time = state.time;
  _frameObj.lighting = activeSpaceMode ? SPACE_LIGHTING : getInterpolatedLighting();
  _frameObj.spaceMode = activeSpaceMode;
  _frameObj.spaceFlip = (state.mode === 'playing' && activeSpaceMode && state.faction === 'zeon');
  _frameObj.mechDownwash.x = mech.x; _frameObj.mechDownwash.y = mech.y; _frameObj.mechDownwash.z = mech.z; _frameObj.mechDownwash.strength = activeSpaceMode ? 0 : thrustPower;
  _frameObj.maxLights = getActiveMaxLights();
  _frameObj.maxParticles = getActiveMaxParticles();
  _frameObj.grassDrawCount = activeSpaceMode ? 0 : getActiveGrassCount();
  return _frameObj;
}

// ======================== RETRO PIXEL-ART HUD + BOSS BAR ========================
function drawPixelBox(ctx, x, y, w, h, fill, border, inner = '#1d2733') {
  ctx.fillStyle = '#090c10';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = border;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = inner;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
}

function drawPixelGauge(ctx, x, y, w, h, ratio, color, segments = 20) {
  ctx.fillStyle = '#0c1016';
  ctx.fillRect(x, y, w, h);
  const segW = (w - (segments + 1)) / segments;
  const lit = Math.round(clamp(ratio, 0, 1) * segments);
  for (let i = 0; i < segments; i++) {
    ctx.fillStyle = i < lit ? color : '#1d2630';
    ctx.fillRect(Math.round(x + 1 + i * (segW + 1)), y + 1, Math.max(2, Math.floor(segW)), h - 2);
  }
}

// Project both edges of the moving blade into the same camera as the voxel pass.
function drawTrail(ctx,frame,{name,rays,alpha}){
  const tint={axe:'#46ff7b',saber:'#ff459f',sword:'#c6d0dc'}[name];
  const project=p=>worldToScreen(...p,frame.camX,frame.camY,frame.zoom);
  const points=rays.map(([hilt,tip],i)=>{
    const a=project(hilt), b=project(tip);
    const u=i/(rays.length-1);
    const width=Math.pow(u,.84)*Math.pow(1-u,.28)*1.86;
    return (radius,weight)=>{
      const f=radius+weight*width;
      return [a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f];
    };
  });
  function ribbon(radius,inner,outer,color,opacity){
    ctx.beginPath();
    for(const p of points)ctx.lineTo(...p(radius,outer));
    for(let i=points.length-1;i>=0;i--)ctx.lineTo(...points[i](radius,inner));
    ctx.closePath();
    ctx.globalAlpha=opacity*alpha;
    ctx.fillStyle=color;
    ctx.fill();
  }
  ribbon(1,-.63,.1,tint,.12);
  ribbon(1,-.43,.045,tint,.26);
  ribbon(1,-.25,0,tint,.53);
  ribbon(1,-.09,-.012,'#fffaff',.94);
  ribbon(1.068,-.022,0,tint,.84);
  ribbon(.8,-.016,0,'#fffaff',.65);
  ribbon(.63,-.02,0,tint,.68);
}
function drawHeatRodWire(ctx, frame, x0, y0, z0, x1, y1, z1, time, taut = false) {
  const segs = 20;
  const pts = [];
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  const amp = taut ? 1.8 : 7.5;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const env = Math.sin(u * Math.PI);
    const wave = Math.sin(u * 14.0 - time * 32.0) * amp * env;
    const wx = lerp(x0, x1, u) + px * wave;
    const wy = lerp(y0, y1, u) + py * wave;
    const wz = lerp(z0, z1, u) + Math.cos(u * 10.0 - time * 24.0) * (taut ? 1.2 : 3.2) * env;
    const sp = worldToScreen(wx, wy, wz, frame.camX, frame.camY, frame.zoom);
    pts.push([sp.x, sp.y]);
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = '#090d12';
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#7f90a3';
  ctx.stroke();
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const jx = (i > 0 && i < segs) ? (Math.sin(i * 19.3 + time * 65) * (taut ? 3.2 : 2.0)) : 0;
    const jy = (i > 0 && i < segs) ? (Math.cos(i * 23.7 + time * 58) * (taut ? 3.2 : 2.0)) : 0;
    if (i === 0) ctx.moveTo(x + jx, y + jy);
    else ctx.lineTo(x + jx, y + jy);
  });
  ctx.lineWidth = taut ? 2.0 : 1.4;
  ctx.strokeStyle = taut ? '#e6ffff' : '#6cf0ff';
  ctx.stroke();
  const [tx, ty] = pts[pts.length - 1];
  ctx.fillStyle = '#090d12';
  ctx.fillRect(tx - 4.5, ty - 4.5, 9, 9);
  ctx.fillStyle = '#d8f9ff';
  ctx.fillRect(tx - 3, ty - 3, 6, 6);
  ctx.restore();
}

function drawStatusOverlay(ctx, frame, ent, sxScale, syScale) {
  const hasImmune = (ent.stunImmuneTimer || 0) > 0;
  const hasPara = (ent.paralysisTimer || 0) > 0;
  const hasStun = (ent.hitstunTimer || 0) > 0;
  if (!hasImmune && !hasPara && !hasStun) return;

  const sp = worldToScreen(ent.x, ent.y, (ent.z || 0) + 20, frame.camX, frame.camY, frame.zoom);
  const cx = sp.x * sxScale, cy = sp.y * syScale;

  if (hasImmune) {
    const pulse = 0.72 + 0.28 * Math.sin(state.time * 24);
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const gp = worldToScreen(ent.x + Math.cos(a) * 18, ent.y + Math.sin(a) * 18, (ent.z || 0) + 2, frame.camX, frame.camY, frame.zoom);
      if (i === 0) ctx.moveTo(gp.x * sxScale, gp.y * syScale);
      else ctx.lineTo(gp.x * sxScale, gp.y * syScale);
    }
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * pulse})`;
    ctx.stroke();
    ctx.font = '900 11px "Microsoft JhengHei", Consolas, monospace';
    ctx.textAlign = 'center';
    const protTxt = t('hud.status.protect', { sec: ent.stunImmuneTimer.toFixed(1) });
    ctx.fillStyle = '#06090d';
    ctx.fillText(protTxt, cx + 1, cy - 38);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(protTxt, cx, cy - 39);
    ctx.restore();
  } else if (hasPara) {
    ctx.save();
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      const baseA = state.time * 9 + b * 2.1;
      for (let k = 0; k <= 4; k++) {
        const ang = baseA + k * 0.45;
        const r = (14 + (k % 2 ? 7 : -3)) * frame.zoom;
        const lx = cx + Math.cos(ang) * r;
        const ly = cy + Math.sin(ang) * r * 0.75 + (k - 2) * 5;
        if (k === 0) ctx.moveTo(lx, ly);
        else ctx.lineTo(lx, ly);
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = b === 0 ? '#ffffff' : '#6cf0ff';
      ctx.stroke();
    }
    ctx.font = '900 11px "Microsoft JhengHei", Consolas, monospace';
    ctx.textAlign = 'center';
    const paraTxt = t('hud.status.para', { sec: ent.paralysisTimer.toFixed(1) });
    ctx.fillStyle = '#06090d';
    ctx.fillText(paraTxt, cx + 1, cy - 38);
    ctx.fillStyle = '#7bf2ff';
    ctx.fillText(paraTxt, cx, cy - 39);
    ctx.restore();
  } else if (hasStun) {
    ctx.save();
    ctx.font = '900 11px "Microsoft JhengHei", Consolas, monospace';
    ctx.textAlign = 'center';
    const stunTxt = t('hud.status.stun');
    ctx.fillStyle = '#06090d';
    ctx.fillText(stunTxt, cx + 1, cy - 38);
    ctx.fillStyle = '#ffe078';
    ctx.fillText(stunTxt, cx, cy - 39);
    ctx.restore();
  }
}

function beamGlow(ctx,{x,y},radius){
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius <= 0.1) return;
  const halo=ctx.createRadialGradient(x,y,0,x,y,radius);
  halo.addColorStop(0,'#ffffff');
  halo.addColorStop(.13,'#fff0ffef');
  halo.addColorStop(.34,'#ff67d18a');
  halo.addColorStop(1,'#ff239900');
  ctx.fillStyle=halo;
  ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}

// ======================== V5 STEEL-GRAY ARMORED COCKPIT HUD HELPERS ========================
function hudPoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function drawArmorPlate(ctx, pts, y0, y1, topCol, midCol, botCol, strokeCol, lineWidth = 1.4) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, topCol);
  g.addColorStop(0.5, midCol);
  g.addColorStop(1, botCol);
  ctx.save();
  hudPoly(ctx, pts);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeCol;
  ctx.stroke();
  ctx.restore();
}

function drawHudHazardStripes(ctx, x, y, w, h, col = '#8a96a3', dir = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = col;
  const step = 8;
  for (let sx = x - h; sx < x + w + h; sx += step) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + 3.5, y + h);
    ctx.lineTo(sx + 3.5 + dir * h * 0.7, y);
    ctx.lineTo(sx + dir * h * 0.7, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawHudLedSlit(ctx, x, y, w, h, col = '#b8c8d8') {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillRect(x + 1, y + 0.4, Math.max(1, w - 2), Math.max(0.8, h * 0.42));
}

function drawHudSegBar(ctx, x, y, w, h, ratio, count, colOn, colOff = 'rgba(28, 34, 42, 0.90)', skew = 2) {
  const gap = 1.8;
  const sw = (w - gap * (count - 1)) / count;
  const lit = Math.round(clamp(ratio, 0, 1) * count);
  for (let i = 0; i < count; i++) {
    const sx = x + i * (sw + gap);
    hudPoly(ctx, [[sx + skew, y], [sx + sw + skew, y], [sx + sw, y + h], [sx, y + h]]);
    ctx.fillStyle = i < lit ? colOn : colOff;
    ctx.fill();
    if (i < lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(sx + skew, y, sw, 1.1);
    }
  }
}

function drawHudMicroIcon(ctx, kind, cx, cy, r, col) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = Math.max(1.05, r * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.quadraticCurveTo(r * 0.72, -r * 0.45, r * 0.36, -r * 0.05);
    ctx.quadraticCurveTo(r * 0.88, -r * 0.25, r * 0.76, r * 0.42);
    ctx.quadraticCurveTo(r * 0.56, r * 1.05, 0, r * 1.05);
    ctx.quadraticCurveTo(-r * 0.75, r * 1.0, -r * 0.76, r * 0.35);
    ctx.quadraticCurveTo(-r * 0.72, -r * 0.35, 0, -r * 1.15);
    ctx.fill();
    ctx.fillStyle = '#14191f';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.15);
    ctx.quadraticCurveTo(r * 0.35, r * 0.35, 0, r * 0.78);
    ctx.quadraticCurveTo(-r * 0.35, r * 0.35, 0, -r * 0.15);
    ctx.fill();
  } else if (kind === 'reticle') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 1.08, 0); ctx.lineTo(-r * 0.42, 0);
    ctx.moveTo(r * 0.42, 0); ctx.lineTo(r * 1.08, 0);
    ctx.moveTo(0, -r * 1.08); ctx.lineTo(0, -r * 0.42);
    ctx.moveTo(0, r * 0.42); ctx.lineTo(0, r * 1.08);
    ctx.stroke();
  } else if (kind === 'blast') {
    ctx.beginPath();
    const pts = [
      [-0.95, 0.65], [-0.35, 0.18], [-0.88, -0.25], [-0.22, -0.12],
      [-0.45, -0.88], [0.02, -0.28], [0.45, -0.92], [0.26, -0.15],
      [0.95, -0.32], [0.38, 0.16], [0.92, 0.65], [0.2, 0.36],
      [0, 0.68], [-0.2, 0.36],
    ];
    ctx.moveTo(pts[0][0] * r, pts[0][1] * r);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * r, pts[i][1] * r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function getWeaponArtKey(unit, slotIdx) {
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
    if (mech.specialWeapon === 'asr') return 'asr';
    if (mech.specialWeapon === 'bazooka') return 'bazooka';
    return unit.hasSpecialWeapons ? 'bazooka' : 'asr';
  }
  // Slot 4 (Sub-weapon)
  if (unit.vulcan || unit.tripleGunSub) return 'vulcan';
  if (unit.scatterBeamSub) return 'scatter_beam';
  if (unit.sturmFaustSub) return 'sturm_faust';
  return 'missile_pod';
}

function drawArmoredWingGauge(ctx, side, cw, ch, ratio, labelTop, valText, subText, warn, compactMob, cockpitScale = 1) {
  const isLeft = side === 'left';
  const yCenter = compactMob ? (isLeft ? ch * 0.42 : ch * 0.34) : ch * 0.50;
  const gH = compactMob ? (isLeft ? 228 : 196) : 264;
  const yTop = Math.round(yCenter - gH * 0.5);
  const yBot = yTop + gH;
  const saiL = compactMob ? Math.round(safeInsetLeft / Math.max(0.35, cockpitScale)) : 0;
  const saiR = compactMob ? Math.round(safeInsetRight / Math.max(0.35, cockpitScale)) : 0;
  const xEdge = isLeft ? (8 + saiL) : (cw - 8 - saiR);
  const dir = isLeft ? 1 : -1;
  const bend = compactMob ? 10 : 12;
  const thick = compactMob ? 21 : 24;

  const outer = [
    [xEdge, yTop + 7],
    [xEdge + dir * (thick + 5), yTop - 5],
    [xEdge + dir * (thick + 10), yTop + 7],
    [xEdge + dir * (thick - bend + 8), yTop + Math.round(gH * 0.28)],
    [xEdge + dir * (thick - bend + 8), yBot - Math.round(gH * 0.28)],
    [xEdge + dir * (thick + 10), yBot - 7],
    [xEdge + dir * (thick + 5), yBot + 5],
    [xEdge, yBot - 7],
  ];
  drawArmorPlate(ctx, outer, yTop, yBot, '#2b323b', '#1b2027', '#11151b', warn ? '#d85864' : '#6c7986', 1.4);

  const inner = [
    [xEdge + dir * 4, yTop + 10],
    [xEdge + dir * (thick + 3), yTop + 3],
    [xEdge + dir * (thick - bend + 4), yTop + Math.round(gH * 0.29)],
    [xEdge + dir * (thick - bend + 4), yBot - Math.round(gH * 0.29)],
    [xEdge + dir * (thick + 3), yBot - 3],
    [xEdge + dir * 4, yBot - 10],
  ];
  hudPoly(ctx, inner);
  ctx.fillStyle = 'rgba(10, 13, 18, 0.92)';
  ctx.fill();

  const segs = compactMob ? 16 : 22;
  const padY = 12;
  const spanY = gH - padY * 2;
  const segH = Math.max(2, (spanY / segs) - 2);
  const lit = Math.round(clamp(ratio, 0, 1) * segs);
  const bw = compactMob ? 10 : 12;
  for (let i = 0; i < segs; i++) {
    const frac = i / Math.max(1, segs - 1);
    const sy = yBot - padY - (i + 1) * (spanY / segs);
    const curveX = Math.max(0, (Math.abs(frac - 0.5) * 2 - 0.42) / 0.58) * bend;
    const bx0 = xEdge + dir * (7 + curveX);
    const isLit = i < lit;
    let col;
    if (isLeft) {
      col = warn ? '#ff5264' : (frac > 0.72 ? '#5ae2c8' : (frac > 0.25 ? '#48d68c' : '#e85868'));
    } else {
      col = warn ? '#ff5648' : (frac > 0.65 ? '#e89642' : (frac > 0.35 ? '#66c2ea' : '#58a8d8'));
    }
    ctx.fillStyle = isLit ? col : 'rgba(34, 42, 52, 0.56)';
    const rx = isLeft ? bx0 : bx0 - bw;
    ctx.fillRect(rx, sy, bw, segH);
    if (isLit) {
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(rx, sy, bw, 1);
    }
  }

  const ledCol = warn ? '#ff5864' : (isLeft ? '#84dcb4' : '#8ac6e0');
  drawHudLedSlit(ctx, isLeft ? xEdge + 2 : xEdge - 4, yCenter - 20, 2, 40, ledCol);

  const tx = isLeft ? (xEdge + thick + 11) : (xEdge - thick - 11);
  ctx.save();
  ctx.textAlign = isLeft ? 'left' : 'right';
  ctx.font = '900 10px Consolas, "Microsoft JhengHei", monospace';
  ctx.fillStyle = warn ? '#ff8e98' : '#aebbc8';
  ctx.fillText(labelTop, tx, yTop + 14);
  ctx.font = '900 14px Consolas, monospace';
  ctx.fillStyle = warn ? '#ffd6da' : '#eef4fa';
  ctx.fillText(valText, tx, yTop + 30);
  ctx.font = '700 9px Consolas, "Microsoft JhengHei", monospace';
  ctx.fillStyle = warn ? '#ff9688' : '#9aa8b6';
  ctx.fillText(subText, tx, yBot - 5);
  ctx.restore();
}

function drawTopLeftUnitChip(ctx, unit, locUnitName, apRatio, overheated) {
  // Flush against top-left edge ("機體名稱靠邊")!
  const x = 10, y = 10;
  const h = 50;
  const imgSz = 42;
  ctx.font = '900 11.5px "Microsoft JhengHei UI", "Microsoft JhengHei", Consolas, monospace';
  const nameW = Math.ceil(ctx.measureText(locUnitName).width);
  const w = Math.max(168, Math.min(256, imgSz + 22 + nameW + 10));
  const pts = [
    [x, y], [x + w - 8, y], [x + w, y + 8],
    [x + w, y + h], [x + 8, y + h], [x, y + h - 8],
  ];
  const alertEdge = overheated || apRatio < 0.28;
  drawArmorPlate(ctx, pts, y, y + h, '#252c34', '#161b22', '#0f1318', alertEdge ? '#d85864' : '#6c7a88', 1.4);

  const uPort = getPixelPortrait(unit.portraitKey);
  if (uPort) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(x + 4, y + 4, imgSz, imgSz);
    ctx.drawImage(uPort, x + 4, y + 4, imgSz, imgSz);
  }
  ctx.strokeStyle = alertEdge ? '#e87882' : '#8fa0b0';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 4, y + 4, imgSz, imgSz);

  const tx0 = x + imgSz + 11;
  ctx.fillStyle = '#f0f5fa';
  ctx.fillText(locUnitName, tx0, y + 18);

  const facTag = state.faction === 'efsf' ? 'E.F.S.F.' : 'ZEON';
  const envTag = isSpaceMap() ? '0G SPACE' : `ALT ${String(Math.round(mech.z)).padStart(2, '0')}m`;
  ctx.font = '700 9.2px Consolas, monospace';
  ctx.fillStyle = '#a4b4c4';
  ctx.fillText(`${facTag} · ${envTag}`, tx0, y + 32);

  const statusTxt = overheated ? '⚠ OVERHEAT' : (apRatio < 0.28 ? '⚠ LOW AP' : 'SYS ONLINE');
  ctx.fillStyle = alertEdge ? '#ff808c' : '#70d8a4';
  ctx.fillText(statusTxt, tx0, y + 44);
}

function drawTopRightRadar(ctx, cw, touchHudMode, cockpitScale) {
  // Positioned cleanly in TOP-RIGHT ("雷達移動到右上") — on Touch UI, docked cleanly to the left of #touch-btn-pause!
  const sz = touchHudMode ? 80 : 88;
  let rightOffset = 12;
  if (touchHudMode) {
    const pauseEl = document.getElementById('touch-btn-pause');
    const pRect = pauseEl ? pauseEl.getBoundingClientRect() : null;
    const pauseCssRight = (pRect && pRect.width > 0) ? (viewCssW - pRect.left + 8) : 54;
    rightOffset = Math.max(58, Math.round(pauseCssRight / Math.max(0.35, cockpitScale)));
  }
  const x = Math.round(cw - sz - rightOffset);
  const y = 10;
  const cut = 12;
  const oct = [
    [x + cut, y], [x + sz - cut, y], [x + sz, y + cut], [x + sz, y + sz - cut],
    [x + sz - cut, y + sz], [x + cut, y + sz], [x, y + sz - cut], [x, y + cut],
  ];
  drawArmorPlate(ctx, oct, y, y + sz, '#20262e', '#14191f', '#0d1116', '#6c7a88', 1.5);

  const cx = x + sz * 0.5;
  const cy = y + sz * 0.5;
  const r = sz * 0.39;
  const range = isSpaceMap() ? 680 : 540;

  ctx.save();
  // Clip inside inner octagon
  hudPoly(ctx, [
    [x + cut + 1, y + 2], [x + sz - cut - 1, y + 2], [x + sz - 2, y + cut + 1], [x + sz - 2, y + sz - cut - 1],
    [x + sz - cut - 1, y + sz - 2], [x + cut + 1, y + sz - 2], [x + 2, y + sz - cut - 1], [x + 2, y + cut + 1],
  ]);
  ctx.clip();

  // Concentric radar rings & crosshairs
  ctx.strokeStyle = 'rgba(150, 172, 192, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
  ctx.stroke();

  // Live rotating tactical scan sweep cone
  const swAng = (state.time * 2.1) % (Math.PI * 2);
  ctx.fillStyle = 'rgba(164, 204, 228, 0.14)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, swAng - 0.52, swAng);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(196, 226, 244, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(swAng) * r, cy + Math.sin(swAng) * r);
  ctx.stroke();

  // Space Warships on radar (compact colored bars)
  if (isSpaceMap() && spaceFleet.length > 0) {
    for (const sh of spaceFleet) {
      if (sh.hp <= 0) continue;
      const dx = clamp((sh.x - mech.x) / range, -0.94, 0.94);
      const dy = clamp((sh.y - mech.y) / range, -0.94, 0.94);
      const rx = cx + dx * r, ry = cy + dy * r;
      ctx.fillStyle = sh.isFriendly ? '#6ec6e8' : '#ff6a4c';
      const wBar = sh.shipClass === 'flagship' ? 6 : 4;
      ctx.fillRect(rx - wBar * 0.5, ry - 2, wBar, 4);
    }
  }
  // Intruder Boss Flagship on radar
  if (isSpaceMap() && whiteBaseEvent && whiteBaseEvent.hp > 0 && !whiteBaseEvent.retreating) {
    const dx = clamp((whiteBaseEvent.x - mech.x) / range, -0.94, 0.94);
    const dy = clamp((whiteBaseEvent.y - mech.y) / range, -0.94, 0.94);
    ctx.fillStyle = '#ff9848';
    ctx.fillRect(cx + dx * r - 3.5, cy + dy * r - 2.5, 7, 5);
  }
  // Supply Crates / Pickups on radar (tiny mint dots)
  for (const pk of pickups) {
    const dx = (pk.x - mech.x) / range;
    const dy = (pk.y - mech.y) / range;
    if (dx * dx + dy * dy > 1.0) continue;
    ctx.fillStyle = '#5ee8a4';
    ctx.fillRect(cx + dx * r - 1.2, cy + dy * r - 1.2, 2.4, 2.4);
  }
  // Enemy MS / Tanks / Bosses on radar
  for (const t of destructibles) {
    if (!t.isEnemy || t.hp <= 0) continue;
    let dx = (t.x - mech.x) / range;
    let dy = (t.y - mech.y) / range;
    const d = Math.hypot(dx, dy);
    if (d > 0.95) { dx = (dx / d) * 0.95; dy = (dy / d) * 0.95; }
    const rx = cx + dx * r, ry = cy + dy * r;
    if (t.isBoss) {
      ctx.fillStyle = '#f2c850';
      hudPoly(ctx, [[rx, ry - 3.6], [rx + 3.4, ry], [rx, ry + 3.6], [rx - 3.4, ry]]);
      ctx.fill();
    } else {
      ctx.fillStyle = t.isMs ? '#ff5060' : '#f29e4c';
      ctx.beginPath();
      ctx.arc(rx, ry, t.isMs ? 2.2 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Player center directional chevron
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((mech.aimYaw ?? 0) + Math.PI * 0.5);
  ctx.fillStyle = '#e6f2fc';
  hudPoly(ctx, [[0, -4], [3.2, 3.2], [0, 1.5], [-3.2, 3.2]]);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawV5WeaponConsole(ctx, xCenter, yBottom, slots) {
  const cw = 122, ch = 68, gap = 7, padX = 12, padTop = 18, padBot = 8;
  const totalW = cw * 4 + gap * 3 + padX * 2;
  const totalH = ch + padTop + padBot;
  const x0 = Math.round(xCenter - totalW * 0.5);
  const y0 = yBottom - totalH;
  const bev = 14;

  // Double-bevel chamfered steel-gray chassis housing
  const outerPts = [
    [x0 + bev, y0 + 4],
    [xCenter - 72, y0 + 4], [xCenter - 62, y0 - 3],
    [xCenter + 62, y0 - 3], [xCenter + 72, y0 + 4],
    [x0 + totalW - bev, y0 + 4], [x0 + totalW, y0 + bev + 4],
    [x0 + totalW, yBottom - 2], [x0 + totalW - 8, yBottom],
    [x0 + 8, yBottom], [x0, yBottom - 2], [x0, y0 + bev + 4],
  ];
  ctx.save();
  hudPoly(ctx, outerPts);
  const bgG = ctx.createLinearGradient(0, y0, 0, yBottom);
  bgG.addColorStop(0, 'rgba(30, 36, 43, 0.90)');
  bgG.addColorStop(0.55, 'rgba(18, 22, 28, 0.93)');
  bgG.addColorStop(1, 'rgba(11, 14, 18, 0.96)');
  ctx.fillStyle = bgG;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(128, 144, 160, 0.72)';
  ctx.stroke();

  // Inner thin chamfer contour line
  hudPoly(ctx, [
    [x0 + bev + 2, y0 + 7.5], [x0 + totalW - bev - 2, y0 + 7.5],
    [x0 + totalW - 3.5, y0 + bev + 5], [x0 + totalW - 3.5, yBottom - 3.5],
    [x0 + 3.5, yBottom - 3.5], [x0 + 3.5, y0 + bev + 5],
  ]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(92, 108, 124, 0.34)';
  ctx.stroke();

  ctx.font = '900 8.5px Consolas, "Microsoft JhengHei", monospace';
  ctx.fillStyle = '#ccd7e2';
  ctx.textAlign = 'center';
  ctx.fillText('WEAPONS', xCenter, y0 + 9.2);
  ctx.textAlign = 'left';
  ctx.restore();

  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i];
    const bx = x0 + padX + i * (cw + gap);
    const by = y0 + padTop;
    const isAct = sl.active;
    const isWarn = sl.warn;
    const isAuto = sl.autoLit;
    const cCut = 6;
    const cardPts = [
      [bx + cCut, by], [bx + cw - cCut, by], [bx + cw, by + cCut],
      [bx + cw, by + ch - cCut], [bx + cw - cCut, by + ch], [bx + cCut, by + ch],
      [bx, by + ch - cCut], [bx, by + cCut],
    ];

    ctx.save();
    hudPoly(ctx, cardPts);
    const cg = ctx.createLinearGradient(bx, by, bx, by + ch);
    if (isAuto) {
      cg.addColorStop(0, 'rgba(72, 62, 34, 0.62)');
      cg.addColorStop(1, 'rgba(20, 18, 12, 0.90)');
    } else if (isAct) {
      cg.addColorStop(0, 'rgba(66, 80, 96, 0.56)');
      cg.addColorStop(0.5, 'rgba(30, 38, 48, 0.72)');
      cg.addColorStop(1, 'rgba(20, 26, 34, 0.88)');
    } else {
      cg.addColorStop(0, 'rgba(34, 41, 49, 0.62)');
      cg.addColorStop(0.5, 'rgba(20, 25, 31, 0.76)');
      cg.addColorStop(1, 'rgba(13, 17, 22, 0.88)');
    }
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.lineWidth = (isAct || isAuto) ? 1.6 : 1.05;
    ctx.strokeStyle = isAuto ? '#e8c468' : (isWarn ? '#d85864' : (isAct ? '#d4e2ee' : 'rgba(112, 126, 140, 0.52)'));
    ctx.stroke();
    ctx.restore();

    const padIn = 7;
    const keyY = by + 11.5;
    ctx.font = '900 8.2px Consolas, monospace';
    ctx.fillStyle = isAuto ? '#f0d47e' : (isAct ? '#d8e6f2' : '#7e8f9f');
    ctx.fillText(sl.id, bx + padIn, keyY);

    const idW = ctx.measureText(sl.id).width;
    ctx.font = '700 8.8px "Microsoft JhengHei", sans-serif';
    ctx.fillStyle = sl.dim ? '#6c7a88' : (isAct || isAuto ? '#f4f8fc' : '#bcc8d4');
    // Clip long weapon names cleanly inside card width
    const maxNameW = cw - padIn * 2 - idW - 6;
    let dispName = sl.name;
    while (dispName.length > 2 && ctx.measureText(dispName).width > maxNameW) {
      dispName = dispName.slice(0, -1);
    }
    ctx.fillText(dispName, bx + padIn + idW + 5, keyY);

    // Hairline divider
    ctx.strokeStyle = isAct ? 'rgba(212, 226, 238, 0.32)' : 'rgba(128, 142, 156, 0.20)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(bx + padIn, by + 15.5);
    ctx.lineTo(bx + cw - padIn, by + 15.5);
    ctx.stroke();

    // High-detail transparent weapon blueprint sprite
    const spr = HUD_WEAPON_IMGS[sl.art];
    if (spr && spr.complete && spr.naturalWidth > 0) {
      const boxW = cw - padIn * 2 - 4;
      const boxH = 28;
      const fit = Math.min(boxW / spr.naturalWidth, boxH / spr.naturalHeight);
      const dw = spr.naturalWidth * fit;
      const dh = spr.naturalHeight * fit;
      const dx = bx + (cw - dw) * 0.5;
      const dy = by + 17.5 + (boxH - dh) * 0.5;
      ctx.save();
      ctx.globalAlpha = sl.dim ? 0.24 : (isAct || isAuto ? 1.0 : 0.76);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(spr, dx, dy, dw, dh);
      ctx.restore();
    }

    // Bottom telemetry row: bold current value + muted "/ max"
    const rowY = by + 55.5;
    ctx.font = '900 11px Consolas, "Microsoft JhengHei", monospace';
    ctx.fillStyle = isWarn ? '#ff7266' : (isAuto ? '#ffe082' : (sl.dim ? '#6c7a88' : (isAct ? '#f2f7fc' : '#ced8e2')));
    ctx.fillText(sl.valMain, bx + padIn, rowY);
    if (sl.valSub) {
      const mw = ctx.measureText(sl.valMain).width;
      ctx.font = '700 8px Consolas, monospace';
      ctx.fillStyle = '#7e8c9a';
      ctx.fillText(sl.valSub, bx + padIn + mw + 2, rowY);
    }

    // Right status pill OR micro vector icon
    if (sl.badge) {
      ctx.save();
      const bw = 31, bh = 10.5;
      const rx = bx + cw - padIn - bw, ry = rowY - bh + 1.5;
      ctx.fillStyle = isAuto ? 'rgba(240, 200, 88, 0.16)' : 'rgba(130, 152, 168, 0.14)';
      ctx.strokeStyle = isAuto ? 'rgba(240, 200, 88, 0.72)' : (isAct ? 'rgba(196, 214, 228, 0.65)' : 'rgba(128, 144, 158, 0.45)');
      ctx.lineWidth = 0.9;
      ctx.fillRect(rx, ry, bw, bh);
      ctx.strokeRect(rx, ry, bw, bh);
      ctx.font = '900 6.8px Consolas, monospace';
      ctx.fillStyle = isAuto ? '#ffe082' : (isAct ? '#dce8f2' : '#9aa8b6');
      ctx.textAlign = 'center';
      ctx.fillText(sl.badge, rx + bw * 0.5, ry + 7.6);
      ctx.restore();
    } else if (sl.microIcon && !sl.dim) {
      drawHudMicroIcon(ctx, sl.microIcon, bx + cw - padIn - 5.5, rowY - 4, 4.5, isWarn ? '#ff7266' : '#9aa8b6');
    }

    // Sleek slim glowing bar at bottom
    const barX = bx + padIn, barY = by + 60, barW = cw - padIn * 2, barH = 3.2;
    ctx.fillStyle = 'rgba(42, 50, 60, 0.80)';
    ctx.fillRect(barX, barY, barW, barH);
    const fillW = Math.round(barW * clamp(sl.ratio, 0, 1));
    if (fillW > 0) {
      ctx.fillStyle = isWarn ? '#ff5c54' : (isAuto ? '#f0ca68' : (isAct ? '#d4e2ee' : '#8b99a8'));
      ctx.fillRect(barX, barY, fillW, barH);
    }
  }
}

function drawCockpitContacts(ctx,cx,radCy,rxR,ryR) {
  const s = v => v * 3;
  // Live Radar Blips (Warships, Intruder Ship, Pickups, Enemy MS/Tanks/Bosses)
  const range = isSpaceMap() ? 680 : 540;
  if (isSpaceMap() && spaceFleet.length > 0) {
    for (const sh of spaceFleet) {
      if (sh.hp <= 0) continue;
      const dx = clamp((sh.x - mech.x) / range, -0.94, 0.94);
      const dy = clamp((sh.y - mech.y) / range, -0.94, 0.94);
      ctx.fillStyle = sh.isFriendly ? '#6ec6e8' : '#ff6a4c';
      const wB = sh.shipClass === 'flagship' ? s(5.5) : s(3.8);
      ctx.fillRect(cx + dx * rxR - wB * 0.5, radCy + dy * ryR - s(1.6), wB, s(3.2));
    }
  }
  if (isSpaceMap() && whiteBaseEvent && whiteBaseEvent.hp > 0 && !whiteBaseEvent.retreating) {
    const dx = clamp((whiteBaseEvent.x - mech.x) / range, -0.94, 0.94);
    const dy = clamp((whiteBaseEvent.y - mech.y) / range, -0.94, 0.94);
    ctx.fillStyle = '#ff9848';
    ctx.fillRect(cx + dx * rxR - s(3), radCy + dy * ryR - s(2), s(6), s(4));
  }
  for (const pk of pickups) {
    const dx = (pk.x - mech.x) / range;
    const dy = (pk.y - mech.y) / range;
    if (dx * dx + dy * dy > 1.0) continue;
    ctx.fillStyle = '#5ef0a8';
    ctx.fillRect(cx + dx * rxR - s(1.2), radCy + dy * ryR - s(1.2), s(2.4), s(2.4));
  }
  for (const t of destructibles) {
    if (!t.isEnemy || t.hp <= 0) continue;
    let dx = (t.x - mech.x) / range;
    let dy = (t.y - mech.y) / range;
    const d = Math.hypot(dx, dy);
    if (d > 0.94) { dx = (dx / d) * 0.94; dy = (dy / d) * 0.94; }
    const bx = cx + dx * rxR, by = radCy + dy * ryR;
    if (t.isBoss) {
      ctx.fillStyle = '#f6d058';
      const dr = s(3.2);
      hudPoly(ctx, [[bx, by - dr], [bx + dr, by], [bx, by + dr], [bx - dr, by]]);
      ctx.fill();
    } else {
      ctx.fillStyle = t.isMs ? '#ff5060' : '#f29e4c';
      ctx.beginPath(); ctx.arc(bx, by, s(t.isMs ? 2.1 : 1.6), 0, Math.PI * 2); ctx.fill();
    }
  }
}

const cockpitReferenceArt = ['beam_rifle', 'beam_saber', 'bazooka', 'vulcan'];
function drawBattleCockpit(coreWidth, slots, waveInfo) {
  if (!pixelHud) return;
  drawPixelHud(cockpitCtx, pixelHud, {
    width: cockpitWidth,
    bottom: cockpitHeight,
    coreWidth,
    ap: mech.ap,
    maxAp: mech.maxAp,
    boost: clamp(mech.boost / mech.maxBoost, 0, 1),
    overheated: mech.overheated,
    time: state.time,
    contacts: drawCockpitContacts,
    waveInfo,
    slots: slots?.map((slot,i) => ({
      key: slot.id,
      value: slot.valMain,
      progress: slot.ratio,
      warn: slot.warn,
      active: slot.active,
      auto: slot.autoLit,
      disabled: slot.dim,
      unavailable: slot.art !== cockpitReferenceArt[i],
      icon: slot.art === cockpitReferenceArt[i] ? null : HUD_WEAPON_IMGS[slot.art],
    })),
  });
}

function drawHud(frame) {
  const ctx = hudCtx;
  cockpitCtx.setTransform(cockpitCanvas.width/cockpitWidth, 0, 0, cockpitCanvas.height/cockpitHeight, 0, 0);
  cockpitCtx.clearRect(0, 0, cockpitWidth, cockpitHeight);
  ctx.save();
  ctx.setTransform(viewDpr, 0, 0, viewDpr, 0, 0);
  ctx.clearRect(0, 0, viewCssW, viewCssH);
  ctx.save();
  ctx.scale(viewCssW/LOGICAL_W,viewCssH/LOGICAL_H);
  if(state.mode==='playing') for(const p of projectiles){
    if(!p.beam)continue;
    const rifle=!!p.beam.range;
    const tailTime=p.beam.length/Math.hypot(p.vx,p.vy,p.vz);
    // Both ends follow the original shot path, independent of later muzzle motion.
    const headTime=p.stopped ? p.life-tailTime : p.age;
    const span=headTime-Math.max(0,p.age-tailTime);
    const at=t=>worldToScreen(p.x-p.vx*t,p.y-p.vy*t,p.z-p.vz*t,frame.camX,frame.camY,frame.zoom);
    const head=at(0),tail=at(span);
    ctx.save();
    if(rifle){
      ctx.globalAlpha=clamp((p.life-p.age)/.035,0,1);
      ctx.globalCompositeOperation='lighter';
      const radius=frame.zoom*(10+Math.sin(p.age*79));
      beamGlow(ctx,tail,radius*.55);
      beamGlow(ctx,head,radius*(p.impact?1.32:.82));
    }
    ctx.lineCap='round';
    ctx.beginPath();
    ctx.moveTo(tail.x,tail.y);
    ctx.lineTo(head.x,head.y);
    const layers=rifle
      ? [[6,'#fa35b010'],[3.8,'#ff289024'],[2,'#ff389da8'],[.85,'#fff6ff']]
      : [[3.8,'#ff289041'],[2,'#ff389d'],[.85,'#fff6ff']];
    for(const [width,color] of layers){
      ctx.lineWidth=frame.zoom*p.beam.width*width;
      ctx.strokeStyle=color;
      ctx.stroke();
    }
    ctx.restore();
  }
  for(const draw of frame.voxelDraws)if(draw.trail)drawTrail(ctx,frame,draw.trail);
  for(const w of activeWhips){
    drawHeatRodWire(ctx,frame,w.originX,w.originY,w.originZ,w.tipX,w.tipY,w.tipZ,state.time,w.phase==='pull');
  }
  if (state.mode === 'hangar' && HANGAR_CATALOG[state.hangarIdx]?.id === 'gouf' && state.hangarWeapon === 'whip' && !state.hangarRigMode) {
    const ang = state.hangarAngle;
    const [ox, oy, oz] = heroModels.gouf?.inspection
      ? (pose('gouf', heroModels.gouf.inspection.bones, previewMotion('gouf', MAP_CX, MAP_CY, ang)).muzzle || [MAP_CX, MAP_CY, 24])
      : [MAP_CX, MAP_CY, 24];
    const ext = state.hangarAction === 'attack' ? (0.35 + 0.65 * Math.abs(Math.sin(state.time * 3.8))) : 1.0;
    const reach = 74 * ext;
    drawHeatRodWire(ctx, frame, ox, oy, oz, ox + Math.cos(ang) * reach, oy + Math.sin(ang) * reach, oz - 6, state.time, false);
  }
  if (state.mode === 'hangar' && HANGAR_CATALOG[state.hangarIdx]?.id === 'dom' && state.hangarWeapon === 'scatter' && state.hangarAction === 'attack' && !state.hangarRigMode) {
    const ang = state.hangarAngle;
    const tDemo = Math.max(0, state.time - state.hangarAttackStart);
    const pulse = 1.0 - (tDemo % 0.95) / 0.95; // crisp repeating burst over the 3s demo
    const alpha = Math.pow(clamp(pulse, 0, 1), 1.35);
    if (alpha > 0.04) {
      const ox = MAP_CX + Math.cos(ang) * 7;
      const oy = MAP_CY + Math.sin(ang) * 7;
      const oz = 24.5;
      const oScr = worldToScreen(ox, oy, oz, frame.camX, frame.camY, frame.zoom);
      const coneLen = 82 * (0.55 + 0.45 * (1 - pulse));
      const halfCone = (65 * Math.PI) / 180; // 130° cone
      const steps = 10;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.moveTo(oScr.x, oScr.y);
      for (let i = 0; i <= steps; i++) {
        const a = ang - halfCone + (halfCone * 2 * i) / steps;
        const p = worldToScreen(ox + Math.cos(a) * coneLen, oy + Math.sin(a) * coneLen, oz - 2, frame.camX, frame.camY, frame.zoom);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 244, 178, ${(alpha * 0.58).toFixed(3)})`;
      ctx.fill();
      // Bright chest emitter starburst
      const coreR = (8 + 14 * alpha) * (state.zoom / 2.2);
      const grad = ctx.createRadialGradient(oScr.x, oScr.y, 1, oScr.x, oScr.y, coreR);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.98).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(255, 232, 118, ${(alpha * 0.82).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 210, 80, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(oScr.x, oScr.y, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // Hangar Live Firing Beams — sleek consistent thickness (E.F.S.F. = Pink, ZEON = Green) & zero per-frame gradient churn!
  if (state.mode === 'hangar' && hangarShots.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < hangarShots.length; i++) {
      const s = hangarShots[i];
      if (s.kind !== 'beam') continue;
      const spd = Math.hypot(s.vx, s.vy, s.vz) || 1;
      const tailSpan = Math.min(s.age, s.length / spd);
      const head = worldToScreen(s.x, s.y, s.z, frame.camX, frame.camY, frame.zoom);
      const tail = worldToScreen(s.x - s.vx * tailSpan, s.y - s.vy * tailSpan, s.z - s.vz * tailSpan, frame.camX, frame.camY, frame.zoom);
      const alpha = clamp((s.life - s.age) / 0.08, 0, 1);
      ctx.globalAlpha = alpha;
      const wScale = frame.zoom * (s.width || 1.0);
      ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y);
      ctx.lineWidth = wScale * 4.6; ctx.strokeStyle = s.colOut; ctx.stroke();
      ctx.lineWidth = wScale * 2.0; ctx.strokeStyle = s.colIn; ctx.stroke();
      ctx.lineWidth = wScale * 0.85; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      // Fast zero-allocation muzzle/tip soft glow discs (eliminates 60fps gradient stutter!)
      ctx.fillStyle = s.colOut;
      ctx.beginPath(); ctx.arc(head.x, head.y, wScale * 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(tail.x, tail.y, wScale * 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // ALL 5 UC WARSHIPS: Continuous 1.0s Long-Exposure Mega-Particle Beams + Slow Graceful Fade-Out (locked to exact 3D turret barrel tips!)
  // E.F.S.F. (White Base, Salamis, Magellan) = Pink | ZEON (Musai, Chibe) = Emerald Green!
  if (state.mode === 'hangar' && state.hangarAction === 'attack' && state.hangarAttackTimer > 0) {
    const hItem = HANGAR_CATALOG[state.hangarIdx];
    if (hItem?.isShip) {
      const tDemo = clamp(state.time - state.hangarAttackStart, 0, 3.0);
      let power = 0;
      if (hItem.id === 'ship_whitebase') {
        power = getWhiteBaseHangarDeploy().beamPower;
      } else {
        // 0.05s..1.05s = 1.0s full-power hold; 1.05s..1.90s = slow smooth fade-out!
        if (tDemo >= 0.05 && tDemo < 1.05) power = clamp((tDemo - 0.05) / 0.10, 0, 1);
        else if (tDemo >= 1.05 && tDemo < 1.90) power = clamp(1 - (tDemo - 1.05) / 0.85, 0, 1);
      }
      if (power > 0.02) {
        const ang = state.hangarAngle;
        const rotH = buildRot3(ang - Math.PI * 0.5);
        const sc = hItem.hangarScale || 0.62;
        const hx = MAP_CX, hy = MAP_CY, hz = 10 + Math.sin(state.time * 2.0) * 1.8;
        const toW = (lx, ly, lz) => {
          const v = transformVec3(rotH, lx * sc, ly * sc, lz * sc);
          return [hx + v.x, hy + v.y, hz + v.z];
        };
        const isZeonShip = hItem.id === 'ship_musai' || hItem.id === 'ship_chibe';
        const cOut = isZeonShip ? 'rgba(42,255,112,0.40)' : 'rgba(255,44,160,0.40)';
        const cIn  = isZeonShip ? '#58ff8a' : '#ff64c4';
        const cCore = isZeonShip ? '#f2fff6' : '#ffffff';
        // Exact 3D turret barrel tips computed directly from build_uc_warships.py & build_whitebase.py!
        const barrels = hItem.id === 'ship_whitebase'
          ? [[-24.35, 9.35, 7.8], [-22.05, 9.35, 7.8], [22.05, 9.35, 7.8], [24.35, 9.35, 7.8]]
          : (hItem.id === 'ship_salamis'
            ? [[0, 33.2, 6.85]]
            : (hItem.id === 'ship_magellan'
              ? [[-0.92, 49.8, 5.64], [0.92, 49.8, 5.64], [-0.83, 22.5, 9.40], [0.83, 22.5, 9.40]]
              : (hItem.id === 'ship_musai'
                ? [[-1.11, 12.95, 7.95], [1.11, 12.95, 7.95], [-1.11, 3.95, 12.35], [1.11, 3.95, 12.35], [-1.11, -5.05, 17.35], [1.11, -5.05, 17.35]]
                : [[-1.24, 40.5, 9.20], [0, 40.5, 9.20], [1.24, 40.5, 9.20]]))); // Chibe 3-barrel heavy main turret!
        const shimmer = 0.90 + 0.10 * Math.sin(state.time * 42);
        const wMul = frame.zoom * (0.28 + 0.72 * power) * shimmer;
        const beamLen = 175 * clamp((tDemo - (hItem.id === 'ship_whitebase' ? 0.50 : 0.05)) / 0.12, 0.2, 1.0);
        ctx.save();
        ctx.globalAlpha = power;
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let bi = 0; bi < barrels.length; bi++) {
          const [ox, oy, oz] = barrels[bi];
          const p0 = toW(ox, oy, oz);
          const p1 = toW(ox, oy + beamLen, oz + (hItem.id === 'ship_whitebase' ? 0 : 8.5));
          const a = worldToScreen(p0[0], p0[1], p0[2], frame.camX, frame.camY, frame.zoom);
          const b = worldToScreen(p1[0], p1[1], p1[2], frame.camX, frame.camY, frame.zoom);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          ctx.lineWidth = wMul * 4.4; ctx.strokeStyle = cOut; ctx.stroke();
          ctx.lineWidth = wMul * 1.9; ctx.strokeStyle = cIn; ctx.stroke();
          ctx.lineWidth = wMul * 0.80; ctx.strokeStyle = cCore; ctx.stroke();
          ctx.fillStyle = cOut;
          ctx.beginPath(); ctx.arc(a.x, a.y, wMul * 3.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = cCore;
          ctx.beginPath(); ctx.arc(a.x, a.y, wMul * 1.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
  }
  // A Baoa Qu Live Opposing Warship Mega-Particle Beams (1.9s Warning -> 1.0s Full Continuous Beam -> 0.55s Slow Fade-Out!)
  // Canon Colors: E.F.S.F. = Pink | ZEON = Emerald Green!
  if (state.mode === 'playing' && isSpaceMap() && spaceBeamSweeps.length > 0) {
    for (const sw of spaceBeamSweeps) {
      const a = worldToScreen(sw.x0, sw.y0, 18, frame.camX, frame.camY, frame.zoom);
      const b = worldToScreen(sw.x1, sw.y1, 18, frame.camX, frame.camY, frame.zoom);
      const isZeonBeam = sw.side === 'zeon';
      ctx.save();
      if (sw.age < sw.warnDur) {
        const frac = sw.age / sw.warnDur;
        const flash = 0.45 + 0.55 * Math.abs(Math.sin(state.time * (8 + frac * 14)));
        const warnAlpha = sw.isFriendly ? 0.85 : 1.0;
        ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.lineWidth = sw.halfWidth * 1.20 * frame.zoom;
        ctx.strokeStyle = isZeonBeam
          ? `rgba(48, 255, 128, ${((0.08 + 0.10 * flash) * warnAlpha).toFixed(3)})`
          : `rgba(255, 48, 138, ${((0.09 + 0.12 * flash) * warnAlpha).toFixed(3)})`;
        ctx.stroke();
        ctx.setLineDash([12, 8]);
        ctx.lineDashOffset = -state.time * 85;
        ctx.lineWidth = Math.max(1.5, frame.zoom * 1.5);
        ctx.strokeStyle = isZeonBeam
          ? `rgba(98, 255, 158, ${((0.45 + 0.35 * flash) * warnAlpha).toFixed(3)})`
          : `rgba(255, 118, 178, ${((0.45 + 0.35 * flash) * warnAlpha).toFixed(3)})`;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const elapsedFire = sw.age - sw.warnDur;
        const fadeDur = sw.fadeDur || 0.55;
        const power = elapsedFire <= sw.fireDur
          ? clamp(elapsedFire / 0.08, 0.2, 1.0)
          : clamp(1 - (elapsedFire - sw.fireDur) / fadeDur, 0, 1);
        const wBase = sw.halfWidth * 1.15 * frame.zoom * (0.30 + 0.70 * power) * (0.94 + 0.06 * Math.sin(state.time * 42));
        const cOuter = isZeonBeam ? `rgba(38, 255, 110, ${(0.34 * power).toFixed(3)})` : `rgba(255, 36, 150, ${(0.34 * power).toFixed(3)})`;
        const cMid   = isZeonBeam ? `rgba(92, 255, 148, ${(0.90 * power).toFixed(3)})` : `rgba(255, 96, 198, ${(0.90 * power).toFixed(3)})`;
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.lineWidth = wBase * 1.30; ctx.strokeStyle = cOuter; ctx.stroke();
        ctx.lineWidth = wBase * 0.66; ctx.strokeStyle = cMid; ctx.stroke();
        ctx.lineWidth = wBase * 0.26; ctx.strokeStyle = `rgba(255, 252, 255, ${(0.96 * power).toFixed(3)})`; ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();

  if (state.mode !== 'playing') { ctx.restore(); return; }

  const fac = FACTIONS[state.faction];
  const unit = getActiveUnit();
  const sxScale = viewCssW / LOGICAL_W;
  const syScale = viewCssH / LOGICAL_H;

  // Render Global Hitstun / Paralysis / White Protection Overlays for Player & All Enemies
  if (!state.gameOver) drawStatusOverlay(ctx, frame, mech, sxScale, syScale);
  for (const t of destructibles) {
    if (t.isEnemy && t.hp > 0) drawStatusOverlay(ctx, frame, t, sxScale, syScale);
  }

  // Melee Dash+Slash Effective Range Ring (shown whenever weapon [2] Melee is equipped!)
  let inMeleeRange = false;
  if (!state.paused && mech.weapon === 2) {
    const dashReady = mech.meleeDashCooldown <= 0;
    const dashReach = dashReady ? (MELEE_DASH_MAX_DIST * mech.speedMult) : 0;
    const slashReach = 35 * mech.axeRangeMult + 18;
    const totalReach = dashReach + slashReach;

    const target = (state.lockedTarget && state.lockedTarget.hp > 0) ? state.lockedTarget : null;
    const aimX = target ? target.x : state.mouseGroundX;
    const aimY = target ? target.y : state.mouseGroundY;
    const effDist = Math.hypot(aimX - mech.x, aimY - mech.y) - (target ? target.radius : 0);
    inMeleeRange = effDist <= totalReach;

    // Ground-plane projected range ring around the player MS
    ctx.save();
    ctx.beginPath();
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sp = worldToScreen(
        mech.x + Math.cos(a) * totalReach,
        mech.y + Math.sin(a) * totalReach,
        mech.z + 2,
        state.camX, state.camY, state.zoom
      );
      const rx = sp.x * sxScale, ry = sp.y * syScale;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = inMeleeRange ? 2.2 : 1.5;
    ctx.strokeStyle = inMeleeRange
      ? (dashReady ? 'rgba(255, 206, 86, 0.78)' : 'rgba(255, 168, 88, 0.60)')
      : 'rgba(130, 150, 170, 0.34)';
    ctx.stroke();
    ctx.restore();
  }

  // Missile Target Beacons
  for (const m of state.missileMarkers) {
    const gx = (m.targetRef && m.targetRef.hp > 0) ? m.targetRef.x : m.x;
    const gy = (m.targetRef && m.targetRef.hp > 0) ? m.targetRef.y : m.y;
    const gz = (m.targetRef && m.targetRef.hp > 0) ? (m.targetRef.z + m.targetRef.height * 0.45) : m.z;
    const sp = worldToScreen(gx, gy, gz, state.camX, state.camY, state.zoom);
    const px = Math.round(sp.x * sxScale), py = Math.round(sp.y * syScale);
    const r = Math.round(10 + (m.life / m.maxLife) * 8);
    ctx.strokeStyle = 'rgba(255, 178, 64, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - r, py - r, r * 2, r * 2);
  }

  // Reticle (+50% enlarged on PC so enemies inside the ring auto-lock cleanly!)
  if (!state.paused) {
    const mx = Math.round(state.mouseScreenX * sxScale);
    const my = Math.round(state.mouseScreenY * syScale);
    const locked = !!state.lockedTarget;
    const boostRatio = mech.boost / mech.maxBoost;
    const misReady = 1.0 - clamp(mech.missileCooldown / Math.max(0.1, mech.missileMaxCd), 0, 1);
    const autoAimUi = isSemiAutoAimEnabled();
    const rScale = autoAimUi ? 1.0 : (3.0 * Math.max(0.75, rawViewScale));
    const ringR = Math.round(26 * rScale);
    const crossScale = autoAimUi ? 1.0 : (1.75 * Math.max(0.75, rawViewScale));

    const isMelee = mech.weapon === 2;
    const meleeLit = isMelee && inMeleeRange;
    const meleeDim = isMelee && !inMeleeRange;

    // Subtle soft-lock capture boundary on PC so player clearly sees auto-aim coverage!
    if (!autoAimUi && !meleeDim) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, my, ringR, 0, Math.PI * 2);
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = locked ? 'rgba(255, 92, 58, 0.55)' : 'rgba(242, 219, 166, 0.24)';
      ctx.stroke();
      ctx.restore();
    }

    ctx.lineWidth = autoAimUi ? 2 : 2.5;
    ctx.beginPath();
    ctx.arc(mx, my, ringR, Math.PI * 0.65, Math.PI * (0.65 + 0.7 * boostRatio));
    ctx.strokeStyle = meleeDim
      ? 'rgba(100, 118, 136, 0.35)'
      : (mech.overheated ? '#ff3d3d' : (mech.isHovering ? '#ffb74d' : '#72e6ff'));
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mx, my, ringR, -Math.PI * 0.35, -Math.PI * 0.35 + Math.PI * 0.7 * misReady);
    ctx.strokeStyle = meleeDim
      ? 'rgba(100, 118, 136, 0.28)'
      : (misReady >= 1 ? '#f5b041' : 'rgba(245, 176, 65, 0.35)');
    ctx.stroke();

    if (meleeLit) {
      // Bright glowing melee-in-range reticle (fast dual-stroke glow instead of slow mobile shadowBlur!)
      ctx.save();
      const mr = Math.round(18 * rScale);
      ctx.strokeStyle = 'rgba(255, 190, 66, 0.35)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffe57f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.stroke();
      const arm = Math.round(10 * crossScale), gap = Math.round(5 * crossScale);
      ctx.fillStyle = '#fff1a8';
      ctx.fillRect(mx - gap - arm, my - 1, arm, 3);
      ctx.fillRect(mx + gap, my - 1, arm, 3);
      ctx.fillRect(mx - 1, my - gap - arm, 3, arm);
      ctx.fillRect(mx - 1, my + gap, 3, arm);
      ctx.fillRect(mx - 2, my - 2, 4, 4);
      ctx.font = '700 11px Consolas, "Microsoft JhengHei", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe680';
      ctx.fillText(t('hud.can_slash'), mx, my + ringR + 14);
      ctx.restore();
    } else if (meleeDim) {
      // Dimmed out-of-range melee reticle (cannot reach in one dash-slash)
      const arm = Math.round(7 * crossScale), gap = Math.round(5 * crossScale);
      ctx.fillStyle = 'rgba(124, 140, 158, 0.48)';
      ctx.fillRect(mx - gap - arm, my - 1, arm, 2);
      ctx.fillRect(mx + gap, my - 1, arm, 2);
      ctx.fillRect(mx - 1, my - gap - arm, 2, arm);
      ctx.fillRect(mx - 1, my + gap, 2, arm);
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    } else {
      const arm = Math.round(9 * crossScale), gap = Math.round(5 * crossScale);
      ctx.fillStyle = locked ? '#ff5733' : '#f2dba6';
      ctx.fillRect(mx - gap - arm, my - 1, arm, 2);
      ctx.fillRect(mx + gap, my - 1, arm, 2);
      ctx.fillRect(mx - 1, my - gap - arm, 2, arm);
      ctx.fillRect(mx - 1, my + gap, 2, arm);
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    }

    if (mech.reloadTimer > 0) {
      const rRatio = 1.0 - mech.reloadTimer / (BASE_RELOAD_DUR * mech.reloadMult);
      const ry = my + ringR + 6;
      ctx.fillStyle = '#090c10';
      ctx.fillRect(mx - 26, ry, 52, 8);
      ctx.fillStyle = '#f5b041';
      ctx.fillRect(mx - 25, ry + 1, Math.round(50 * rRatio), 6);
      ctx.font = '700 10px Consolas, monospace';
      ctx.fillStyle = '#ffe094';
      ctx.fillText('RELOAD', mx - 18, ry + 18);
    }
  }

  // Space Battle-Line Warship HP Bars & Respawn Countdowns
  if (isSpaceMap() && spaceFleet.length > 0) {
    for (const sh of spaceFleet) {
      const sp = worldToScreen(sh.hp > 0 ? sh.x : sh.homeX, sh.hp > 0 ? sh.y : sh.homeY, 54, state.camX, state.camY, state.zoom);
      const px = Math.round(sp.x * sxScale), py = Math.round(sp.y * syScale);
      if (px < -40 || px > viewCssW + 40 || py < 30 || py > viewCssH - 30) continue;
      const bw = sh.shipClass === 'flagship' ? 88 : 66;
      if (sh.hp > 0) {
        const hpR = clamp(sh.hp / sh.maxHp, 0, 1);
        ctx.fillStyle = 'rgba(9, 13, 18, 0.84)';
        ctx.fillRect(px - bw * 0.5, py - 14, bw, 8);
        ctx.fillStyle = sh.isFriendly ? '#38bdf8' : '#ff5733';
        ctx.fillRect(px - bw * 0.5 + 1, py - 13, Math.round((bw - 2) * hpR), 6);
        ctx.font = '700 10px Consolas, "Microsoft JhengHei", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = sh.isFriendly ? '#bae6fd' : '#fecdd3';
        ctx.fillText(sh.shipClass === 'flagship' ? '旗艦' : '巡洋艦', px, py - 17);
        ctx.textAlign = 'left';
      } else if (sh.respawnTimer > 0) {
        ctx.font = '700 10px Consolas, "Microsoft JhengHei", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = sh.isFriendly ? '#7dd3fc' : '#fda4af';
        ctx.fillText(`${sh.shipClass === 'flagship' ? '旗艦' : '巡洋艦'}增援 ${Math.ceil(sh.respawnTimer)}s`, px, py - 12);
        ctx.textAlign = 'left';
      }
    }
  }

  // Off-Screen Enemy Chevrons & Micro HP Bars
  for (const t of destructibles) {
    if (!t.isEnemy || t.hp <= 0) continue;
    const sp = worldToScreen(t.x, t.y, t.z + t.height * 0.5, state.camX, state.camY, state.zoom);
    const px = Math.round(sp.x * sxScale), py = Math.round(sp.y * syScale);
    if (px < 12 || px > viewCssW - 12 || py < 12 || py > viewCssH - 12) {
      const cx = viewCssW * 0.5, cy = viewCssH * 0.5;
      const ang = Math.atan2(py - cy, px - cx);
      const ex = clamp(cx + Math.cos(ang) * (viewCssW * 0.46), 24, viewCssW - 24);
      const ey = clamp(cy + Math.sin(ang) * (viewCssH * 0.44), 60, viewCssH - 76);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = t.isBoss ? '#ff2a55' : (t.isMs ? '#ff5430' : '#f2b144');
      const sz = t.isBoss ? 12 : 9;
      ctx.beginPath();
      ctx.moveTo(sz, 0); ctx.lineTo(-5, -6); ctx.lineTo(-3, 0); ctx.lineTo(-5, 6); ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (t.hp < t.maxHp && !t.isBoss) {
      const hpR = clamp(t.hp / t.maxHp, 0, 1);
      const oy = t.isMs ? 36 : 22;
      ctx.fillStyle = '#090c10';
      ctx.fillRect(px - 22, py - oy, 44, 7);
      ctx.fillStyle = '#ff5733';
      ctx.fillRect(px - 21, py - oy + 1, Math.round(42 * hpR), 5);
    }
  }

  // FCS Lock-On Frame
  if (state.lockedTarget) {
    const t = state.lockedTarget;
    const sp = worldToScreen(t.x, t.y, t.z + t.height * 0.5, state.camX, state.camY, state.zoom);
    const sx = Math.round(sp.x * sxScale), sy = Math.round(sp.y * syScale);
    const r = t.isBoss ? 30 : (t.isMs ? 26 : 20);
    ctx.fillStyle = t.isBoss ? '#ff2a55' : (t.isEnemy ? '#ff5430' : '#f2b84b');
    ctx.fillRect(sx - r, sy - r, 8, 2); ctx.fillRect(sx - r, sy - r, 2, 8);
    ctx.fillRect(sx + r - 8, sy - r, 8, 2); ctx.fillRect(sx + r - 2, sy - r, 2, 8);
    ctx.fillRect(sx - r, sy + r - 2, 8, 2); ctx.fillRect(sx - r, sy + r - 8, 2, 8);
    ctx.fillRect(sx + r - 8, sy + r - 2, 8, 2); ctx.fillRect(sx + r - 2, sy + r - 8, 2, 8);

    const hpR = clamp(t.hp / t.maxHp, 0, 1);
    ctx.fillStyle = '#090c10';
    ctx.fillRect(sx - 25, sy - r - 11, 50, 7);
    ctx.fillStyle = t.isEnemy ? '#ff5733' : '#f0b849';
    ctx.fillRect(sx - 24, sy - r - 10, Math.round(48 * hpR), 5);

    ctx.font = '700 11px Consolas, "Microsoft JhengHei", monospace';
    const tag = `LOCK // ${t.label}`;
    const tw = Math.ceil(ctx.measureText(tag).width) + 12;
    drawPixelBox(ctx, sx + r + 6, sy - 11, tw, 18, '#10161e', t.isEnemy ? '#ff5430' : '#f2b84b');
    ctx.fillStyle = t.isEnemy ? '#ff9c80' : '#ffe098';
    ctx.fillText(tag, sx + r + 12, sy + 2);
  }

  // Screen-Space V5 Steel-Gray Armored Cockpit HUD (1:1 WYSIWYG proportions across Phone -> 720p -> 1080p -> 4K!)
  const touchHudMode = isTouchUiEnabled();
  const cockpitScale = rawViewScale;
  const cw = viewCssW / cockpitScale;
  const ch = viewCssH / cockpitScale;
  const wl = getLocalizedWeaponLabel(unit);

  const HUD_ALPHA = 0.95;
  ctx.save();
  ctx.scale(cockpitScale, cockpitScale);
  ctx.globalAlpha = HUD_ALPHA;

  // Top-Left Unit Portrait Chip removed on both PC & Mobile for maximum unobstructed battlefield!
  // Mobile Touch Mode moves Wave/Kills into the bottom cockpit console, so top starts cleanly at y=8 for Boss bars.
  let bossHudBottomY = 8;
  if (!touchHudMode) {
    const hw = 342;
    const hh = 25;
    const hx = Math.round(cw * 0.5 - hw * 0.5);
    drawArmorPlate(ctx, [[hx - 12, 0], [hx + hw + 12, 0], [hx + hw, hh], [hx, hh]], 0, hh, '#2b323b', '#1b2027', '#11151b', '#6a7886', 1.4);
    drawHudHazardStripes(ctx, hx - 52, 5, 34, 6, '#909ca8', 1);
    drawHudHazardStripes(ctx, hx + hw + 18, 5, 34, 6, '#909ca8', -1);
    drawHudLedSlit(ctx, hx + 14, hh - 2, 36, 1.8, '#b4c4d4');
    drawHudLedSlit(ctx, hx + hw - 50, hh - 2, 36, 1.8, '#b4c4d4');
    ctx.font = '900 11px Consolas, "Microsoft JhengHei", monospace';
    ctx.fillStyle = '#edf3f8';
    ctx.fillText(`WAVE ${state.wave}`, hx + 10, 17);
    ctx.fillStyle = '#e8c870';
    ctx.fillText(`${unit.tier} ${getDifficultyMult(state.wave).toFixed(1)}×`, hx + 72, 17);
    ctx.fillStyle = '#c4cfd9';
    ctx.fillText(t('hud.kills', { cur: state.waveKills, max: state.waveQuota }), hx + 134, 17);
    ctx.fillStyle = '#edf3f8';
    ctx.textAlign = 'right';
    ctx.fillText(t('hud.total', { total: state.totalKills }), hx + hw - 10, 17);
    ctx.textAlign = 'left';
    bossHudBottomY = hh + 6;
  }

  const livingBosses = getLivingBosses();
  if (livingBosses.length > 0) {
    const multi = livingBosses.length > 1;
    const bw = Math.min(multi ? 386 : 400, cw - 36);
    const bh = multi ? 34 : 40;
    const bGap = 4;
    const bxx = Math.round(cw * 0.5 - bw * 0.5);
    const pSz = bh - 8;
    const bossStartY = bossHudBottomY;
    for (let bi = 0; bi < livingBosses.length; bi++) {
      const b = livingBosses[bi];
      const byy = bossStartY + bi * (bh + bGap);
      const bPts = [
        [bxx + 9, byy], [bxx + bw - 9, byy], [bxx + bw, byy + 9],
        [bxx + bw, byy + bh - 5], [bxx + bw - 5, byy + bh], [bxx + 5, byy + bh],
        [bxx, byy + bh - 5], [bxx, byy + 9],
      ];
      drawArmorPlate(
        ctx, bPts, byy, byy + bh,
        b.isMegaBoss ? '#321c22' : '#2b191e',
        b.isMegaBoss ? '#221318' : '#1d1115',
        '#130b0e',
        b.isMegaBoss ? '#e0a84c' : '#c85868',
        1.6
      );
      drawHudLedSlit(ctx, bxx + 12, byy + 1, 38, 2, b.isMegaBoss ? '#f0ca68' : '#e06878');
      const bPort = getPixelPortrait(b.portraitKey);
      if (bPort) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bPort, bxx + 6, byy + 4, pSz, pSz);
        ctx.strokeStyle = b.isMegaBoss ? '#e0bd68' : '#d46878';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(bxx + 6, byy + 4, pSz, pSz);
      }
      const tx0 = bxx + pSz + 13;
      ctx.font = multi ? '900 10px Consolas, "Microsoft JhengHei", monospace' : '900 11px Consolas, "Microsoft JhengHei", monospace';
      ctx.fillStyle = b.isMegaBoss ? '#f2d478' : '#f29aa6';
      const bPrefix = b.isMegaBoss ? t('hud.megaboss_prefix') : t('hud.boss_prefix');
      ctx.fillText(`${bPrefix} // ${b.label}`, tx0, byy + (multi ? 12 : 14));
      const isBroken = (b.armorBreakTimer || 0) > 0;
      const hasRDef = !isBroken && (b.rangedArmorPct || 0) > 0;
      ctx.textAlign = 'right';
      if (isBroken) {
        ctx.fillStyle = '#f2c458';
        ctx.fillText(`[${t('hud.armor_break')}] ${Math.ceil(b.hp)}/${b.maxHp}`, bxx + bw - 10, byy + (multi ? 12 : 14));
      } else if (hasRDef) {
        ctx.fillStyle = '#8cc8e8';
        ctx.fillText(`[${t('hud.ranged_def', { pct: Math.round(b.rangedArmorPct * 100) })}] ${Math.ceil(b.hp)}/${b.maxHp}`, bxx + bw - 10, byy + (multi ? 12 : 14));
      } else {
        ctx.fillStyle = '#eedce0';
        ctx.fillText(`${Math.ceil(b.hp)}/${b.maxHp}`, bxx + bw - 10, byy + (multi ? 12 : 14));
      }
      ctx.textAlign = 'left';
      drawHudSegBar(
        ctx, tx0, byy + (multi ? 18 : 22), bw - (tx0 - bxx) - 10, multi ? 8 : 10,
        b.hp / b.maxHp, 24,
        isBroken ? '#f0aa3c' : (b.isMegaBoss ? '#e86842' : '#e64c62'),
        'rgba(42, 20, 26, 0.92)', 2.4
      );
    }
    bossHudBottomY = bossStartY + livingBosses.length * (bh + bGap) + 3;
  }

  // Mega-Boss Intruder Flagship Objective Bar (SCV-70 White Base / Char's Chibe Cruiser)
  if (isSpaceMap() && whiteBaseEvent && whiteBaseEvent.hp > 0 && !whiteBaseEvent.retreating) {
    const wb = whiteBaseEvent;
    const isChibe = wb.shipId === 'ship_chibe';
    const wbW = Math.min(358, cw - 36);
    const wbH = 31;
    const wbX = Math.round(cw * 0.5 - wbW * 0.5);
    const wbY = bossHudBottomY;
    drawArmorPlate(
      ctx,
      [[wbX + 7, wbY], [wbX + wbW - 7, wbY], [wbX + wbW, wbY + 7], [wbX + wbW, wbY + wbH], [wbX, wbY + wbH], [wbX, wbY + 7]],
      wbY, wbY + wbH,
      isChibe ? '#2a1d19' : '#2a1820',
      isChibe ? '#1c1412' : '#1d1016',
      '#120d0c',
      isChibe ? '#b8684c' : '#c86082',
      1.4
    );
    const spsz = wbH - 6;
    const wbPort = getPixelPortrait(wb.portraitKey || 'whitebase');
    if (wbPort) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(wbPort, wbX + 5, wbY + 3, spsz, spsz);
      ctx.strokeStyle = isChibe ? '#c88c70' : '#d48ca4';
      ctx.lineWidth = 1;
      ctx.strokeRect(wbX + 5, wbY + 3, spsz, spsz);
    }
    const stx = wbX + spsz + 11;
    ctx.font = '700 9.5px Consolas, "Microsoft JhengHei", monospace';
    ctx.fillStyle = isChibe ? '#e0b8a0' : '#eab0c4';
    ctx.fillText(`擊退目標 // ${wb.label} · 額外BUFF`, stx, wbY + 11.5);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ecd6a8';
    ctx.fillText(`${Math.ceil(wb.hp)}/${wb.maxHp}`, wbX + wbW - 9, wbY + 11.5);
    ctx.textAlign = 'left';
    drawHudSegBar(ctx, stx, wbY + 18, wbW - (stx - wbX) - 9, 7, wb.hp / wb.maxHp, 20, isChibe ? '#e06c44' : '#e05892', 'rgba(40, 22, 18, 0.92)', 2);
    bossHudBottomY = wbY + wbH + 4;
  }

  if (state.waveBannerTimer > 0 && state.countdownTimer <= 0) {
    const a = clamp(state.waveBannerTimer / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = a * HUD_ALPHA;
    ctx.font = '700 12px Consolas, "Microsoft JhengHei", monospace';
    const tw = Math.ceil(ctx.measureText(state.waveBannerText).width) + 28;
    const bxx = Math.round(cw * 0.5 - tw * 0.5);
    const byy = bossHudBottomY;
    drawArmorPlate(ctx, [[bxx + 6, byy], [bxx + tw - 6, byy], [bxx + tw, byy + 6], [bxx + tw, byy + 26], [bxx + tw - 6, byy + 26], [bxx + 6, byy + 26], [bxx, byy + 26], [bxx, byy + 6]], byy, byy + 26, '#232a33', '#161b22', '#10141a', '#d8a650', 1.3);
    ctx.fillStyle = '#f2da9e';
    ctx.fillText(state.waveBannerText, bxx + 14, byy + 17);
    ctx.restore();
  }

  // Pulsing Warship Mega-Particle Beam Sweep Warning Strip
  if (isSpaceMap() && spaceBeamSweeps.some((sw) => sw.age < sw.warnDur)) {
    const pulse = 0.58 + 0.42 * Math.abs(Math.sin(state.time * 12));
    ctx.save();
    ctx.globalAlpha = pulse * HUD_ALPHA;
    ctx.font = '700 11.5px Consolas, "Microsoft JhengHei", monospace';
    const warnTxt = `${t('space.beam_warn')}  ·  ${t('space.ambac')}`;
    const tw = Math.ceil(ctx.measureText(warnTxt).width) + 28;
    const bxx = Math.round(cw * 0.5 - tw * 0.5);
    const byy = bossHudBottomY + (state.waveBannerTimer > 0 ? 31 : 0);
    drawArmorPlate(ctx, [[bxx + 6, byy], [bxx + tw - 6, byy], [bxx + tw, byy + 6], [bxx + tw, byy + 24], [bxx, byy + 24], [bxx, byy + 6]], byy, byy + 24, '#321420', '#220e16', '#15090e', '#e05888', 1.4);
    ctx.fillStyle = '#ffd2e4';
    ctx.fillText(warnTxt, bxx + 14, byy + 16);
    ctx.restore();
  }

  // White-Text Battle Start & 3-Second Countdown Overlay
  if (state.countdownTimer > 0 || state.goFlashTimer > 0) {
    ctx.save();
    const cx = Math.round(cw * 0.5);
    const cy = Math.round(ch * 0.42);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (state.countdownTimer > 0) {
      const sec = Math.ceil(state.countdownTimer);
      const frac = state.countdownTimer - Math.floor(state.countdownTimer);
      const pop = 1.0 + Math.pow(frac, 3) * 0.22;
      const cdTitle = t('hud.countdown');
      ctx.font = '900 32px "Microsoft JhengHei", Consolas, sans-serif';
      ctx.fillStyle = '#070a0f';
      ctx.fillText(cdTitle, cx + 3, cy - 36 + 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(cdTitle, cx, cy - 36);
      ctx.save();
      ctx.translate(cx, cy + 30);
      ctx.scale(pop, pop);
      ctx.font = '900 72px Consolas, "Microsoft JhengHei", monospace';
      ctx.fillStyle = '#070a0f';
      ctx.fillText(String(sec), 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(sec), 0, 0);
      ctx.restore();
    } else {
      const cdGo = t('hud.countdown_go');
      const a = clamp(state.goFlashTimer / 0.85, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = '900 44px "Microsoft JhengHei", Consolas, sans-serif';
      ctx.fillStyle = '#070a0f';
      ctx.fillText(cdGo, cx + 3, cy + 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(cdGo, cx, cy);
    }
    ctx.restore();
  }

  // Touch buttons sit above the compact cockpit. Keep wave info in the bottom row.
  if (touchHudMode) {
    drawBattleCockpit(touchCoreWidth, null, [
      `WAVE ${state.wave}`,
      `${unit.tier} ${getDifficultyMult(state.wave).toFixed(1)}×`,
      t('hud.kills', {cur:state.waveKills, max:state.waveQuota}),
      t('hud.total', {total:state.totalKills}),
    ]);
    ctx.restore();
    updateTouchButtonsUi();
    ctx.restore();
    return;
  }

  // 5. Bottom-Center PC V5 High-Craftsmanship Gunmetal-Gray WEAPONS Console!
  let k1Tag, k2Tag, k3Tag, k4Tag;
  if (state.gamepadActive) {
    k1Tag = getGamepadBtnLabel(gpMap.fire1).split('/')[0].trim();
    k2Tag = getGamepadBtnLabel(gpMap.melee).split('/')[0].trim();
    k3Tag = getGamepadBtnLabel(gpMap.heavy).split('/')[0].trim();
    k4Tag = getGamepadBtnLabel(gpMap.sub).split('/')[0].trim();
  } else {
    const m = getActivePcBindMap();
    k1Tag = getInputCodeLabel(m.fire1);
    k2Tag = getInputCodeLabel(m.melee);
    k3Tag = getInputCodeLabel(m.heavy);
    k4Tag = getInputCodeLabel(m.sub);
  }

  // Slot 1: Primary Ranged
  const act1 = mech.weapon === 1;
  const auto1 = state.autoFireMg;
  const reloading1 = mech.reloadTimer > 0;
  const lowAmmo1 = !reloading1 && mech.ammo <= mech.maxAmmo * 0.2;
  const slot1 = {
    id: k1Tag,
    name: wl.rifle,
    art: getWeaponArtKey(unit, 1),
    valMain: reloading1 ? `${mech.reloadTimer.toFixed(1)}s` : String(mech.ammo).padStart(2, '0'),
    valSub: reloading1 ? '' : `/ ${mech.maxAmmo}`,
    ratio: reloading1 ? (1.0 - mech.reloadTimer / (BASE_RELOAD_DUR * mech.reloadMult)) : (mech.ammo / Math.max(1, mech.maxAmmo)),
    badge: auto1 ? 'AUTO' : (reloading1 ? 'RLD' : 'READY'),
    active: act1,
    autoLit: auto1,
    warn: lowAmmo1,
  };

  // Slot 2: Melee
  const act2 = mech.weapon === 2 || mech.axeSwingTime > 0;
  const dashReady = mech.meleeDashCooldown <= 0;
  const dashRatio = 1.0 - clamp(mech.meleeDashCooldown / 1.45, 0, 1);
  const slot2 = {
    id: k2Tag,
    name: wl.melee.replace(/三連斬|三連擊/, ''),
    art: getWeaponArtKey(unit, 2),
    valMain: mech.axeSwingTime > 0 ? `${mech.axeComboStep + 1}/3` : `${Math.round(dashRatio * 100)}%`,
    valSub: '',
    ratio: dashRatio,
    microIcon: 'flame',
    active: act2,
  };

  // Slot 3: Heavy / Special / Gouf Whip
  const isGoufUnit = state.unitId === 'gouf';
  const hasSpec = unit.hasSpecialWeapons && !!mech.specialWeapon && mech.specialAmmo > 0;
  const act3 = mech.weapon === 3;
  let slot3;
  if (isGoufUnit) {
    const whipReady = mech.whipCooldown <= 0.01;
    const whipRatio = 1.0 - clamp(mech.whipCooldown / Math.max(0.1, mech.whipMaxCd), 0, 1);
    slot3 = {
      id: k3Tag,
      name: t('wpn.whip'),
      art: 'whip',
      valMain: whipReady ? '100%' : `${mech.whipCooldown.toFixed(1)}s`,
      valSub: '',
      ratio: whipRatio,
      badge: whipReady ? 'READY' : '',
      microIcon: whipReady ? '' : 'reticle',
      active: act3,
    };
  } else if (unit.builtin3) {
    const b3 = unit.builtin3;
    const bazReady = mech.specialAmmo > 0 && mech.twinBazReloadTimer <= 0;
    const bazMaxCd = Math.max(2.5, b3.cd * mech.missileCdMult);
    const bazRatio = bazReady
      ? (mech.specialAmmo / Math.max(1, mech.specialMaxAmmo))
      : (1.0 - clamp(mech.twinBazReloadTimer / bazMaxCd, 0, 1));
    slot3 = {
      id: k3Tag,
      name: t(b3.labelKey),
      art: getWeaponArtKey(unit, 3),
      valMain: bazReady ? (b3.twin ? `2×${mech.specialAmmo}` : String(mech.specialAmmo).padStart(2, '0')) : `${mech.twinBazReloadTimer.toFixed(1)}s`,
      valSub: bazReady ? (b3.twin ? '' : `/ ${String(mech.specialMaxAmmo).padStart(2, '0')}`) : '',
      ratio: bazRatio,
      microIcon: 'blast',
      active: act3 && bazReady,
    };
  } else {
    const specShort = mech.specialWeapon === 'bazooka'
      ? getLocalizedHeavy(state.faction, 'A').short
      : getLocalizedHeavy(state.faction, 'B').short;
    slot3 = {
      id: k3Tag,
      name: hasSpec ? specShort : (unit.hasSpecialWeapons ? t('hud.slot3_empty').replace(/^\[3\]\s*/, '') : '—'),
      art: getWeaponArtKey(unit, 3),
      valMain: hasSpec ? String(mech.specialAmmo).padStart(2, '0') : '—',
      valSub: hasSpec ? `/ ${String(mech.specialMaxAmmo).padStart(2, '0')}` : '',
      ratio: hasSpec ? (mech.specialAmmo / Math.max(1, mech.specialMaxAmmo)) : 0,
      microIcon: hasSpec ? 'blast' : '',
      active: act3 && hasSpec,
      dim: !hasSpec,
    };
  }

  // Slot 4: Sub-Weapon (Vulcan / Triple 35mm / Scattering Beam / Sturm Faust / Missile Pod)
  const isBurstSub = !!(unit.vulcan || unit.tripleGunSub);
  const burstActive = isBurstSub && mech.vulcanBurstTimer > 0.01;
  const subCd = mech.missileCooldown;
  const subMax = mech.missileMaxCd;
  const misReady = burstActive || subCd <= 0.01;
  const misRatio = burstActive
    ? clamp(mech.vulcanBurstTimer / 3.5, 0, 1)
    : (1.0 - clamp(subCd / Math.max(0.1, subMax), 0, 1));
  const subName = unit.vulcan ? t('wpn.vulcan')
    : unit.tripleGunSub ? t('wpn.triple_35mm')
    : unit.scatterBeamSub ? t('wpn.scatter_beam')
    : unit.sturmFaustSub ? `${t('wpn.sturm_faust')}×2`
    : `MSL×${mech.missileCount}`;
  const slot4 = {
    id: k4Tag,
    name: subName,
    art: getWeaponArtKey(unit, 4),
    valMain: burstActive ? `${mech.vulcanBurstTimer.toFixed(1)}s` : (misReady ? (isBurstSub ? '∞' : `×${mech.missileCount}`) : `${subCd.toFixed(1)}s`),
    valSub: '',
    ratio: misRatio,
    badge: burstActive ? 'AUTO' : '',
    microIcon: burstActive ? '' : 'reticle',
    active: false,
    autoLit: burstActive,
  };

  drawBattleCockpit(desktopCoreWidth, [slot1, slot2, slot3, slot4]);

  ctx.restore();
  updateTouchButtonsUi();
  ctx.restore();
}

// ======================== MAIN LOOP ========================
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;

glCanvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  console.warn('[WebGL] Context lost — pausing frame updates until restored.');
});
glCanvas.addEventListener('webglcontextrestored', () => {
  console.info('[WebGL] Context restored — resizing viewport.');
  resizeViewports();
});
document.addEventListener('visibilitychange', () => {
  sfx.setBackgroundHidden(document.hidden);
  if (!document.hidden) lastTime = performance.now();
});

// ======================== NATIVE GAMEPAD CONTROLLER (RAZER EDGE / XBOX / PS / SWITCH) ========================
// Customizable button map (Razer Edge default: L2=Sub, R2=Heavy/W3, L1=Auto-Fire, R1=Reload, X=W1, Y=Melee, A=Jump, B=Dash)
const GP_STORAGE_KEY = 'gundam_pixel_gp_map_v2';
const GP_DEFAULT_MAP = {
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
const GP_ACTION_ORDER = ['fire1', 'melee', 'heavy', 'sub', 'autoFire', 'dash', 'jump', 'reload', 'zoom'];
const GP_BTN_LABELS = {
  0: 'A / ×', 1: 'B / ○', 2: 'X / □', 3: 'Y / △',
  4: 'L1 / LB', 5: 'R1 / RB', 6: 'L2 / LT', 7: 'R2 / RT',
  8: 'VIEW', 9: 'START', 10: 'L3', 11: 'R3',
  12: 'D-UP', 13: 'D-DN', 14: 'D-LT', 15: 'D-RT',
};

function loadGamepadMap() {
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

function isSemiAutoAimEnabled() {
  return isTouchUiEnabled() || state.gamepadActive || state.aimMode === 'semi';
}

function isPcManualMode() {
  return !isTouchUiEnabled() && state.aimMode === 'manual';
}

function getActivePcBindMap() {
  return isPcManualMode() ? kmMap : kbMap;
}

function isInputCodeHeld(code) {
  if (!code) return false;
  if (code.startsWith('Mouse')) return state.mouseButtonsDown.has(code);
  return state.keys.has(code);
}

function dispatchPcBoundInput(code, map) {
  if (!code || !map) return;
  if (code === map.fire1) {
    state.quickReturnWeapon = null;
    state.quickReturnTimer = 0;
    mech.weapon = 1;
    if (getActiveUnit().beam && mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) state.beamClick = true;
  } else if (code === map.melee) {
    state.lastSkill23Time = state.time;
    if (mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) {
      if (mech.weapon !== 2) state.quickReturnWeapon = 1;
      mech.weapon = 2;
      triggerMeleeCombo();
      state.quickReturnTimer = 0.52;
    }
  } else if (code === map.sub) {
    if (mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) {
      const u = getActiveUnit();
      if (u.vulcan || u.tripleGunSub) triggerAutoSubBurst();
      else if (u.scatterBeamSub) fireScatteringBeam();
      else if (u.sturmFaustSub) fireSturmFaust();
      else fireMissilePods();
    }
  } else if (code === map.heavy) {
    state.lastSkill23Time = state.time;
    if (mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) {
      const unit = getActiveUnit();
      if (state.unitId === 'gouf') {
        firePlayerHeatRod();
      } else if (unit.builtin3) {
        if (mech.specialAmmo > 0 && mech.twinBazReloadTimer <= 0) {
          if (mech.weapon !== 3) state.quickReturnWeapon = 1;
          mech.weapon = 3;
          fireSpecialWeapon();
          state.quickReturnTimer = 0.45;
        } else {
          state.waveBannerTimer = 1.1;
          state.waveBannerText = `${t(unit.builtin3.labelKey)} CD ${mech.twinBazReloadTimer.toFixed(1)}s`;
        }
      } else if (!unit.hasSpecialWeapons) {
        state.waveBannerTimer = 1.4;
        state.waveBannerText = t('banner.no_spec_gouf');
      } else if (mech.specialWeapon && mech.specialAmmo > 0) {
        if (mech.weapon !== 3) state.quickReturnWeapon = 1;
        mech.weapon = 3;
        fireSpecialWeapon();
        state.quickReturnTimer = 0.45;
      } else {
        state.waveBannerTimer = 1.3;
        state.waveBannerText = t('banner.no_spec_yet');
      }
    }
  } else if (map.autoFire && code === map.autoFire) {
    state.autoFireMg = !state.autoFireMg;
    sfx.playHitClank();
    state.waveBannerTimer = 1.15;
    state.waveBannerText = t(state.autoFireMg ? 'gp.autofire_on' : 'gp.autofire_off');
  } else if (code === map.reload) {
    startReload();
  } else if (code === map.dash || (map.dash === 'ShiftLeft' && code === 'ShiftRight')) {
    triggerQuickBoost();
  } else if (code === map.zoom) {
    toggleZoom();
  }
}

function syncAimModeUi() {
  if (!btnAimMode) return;
  const isTouch = isTouchUiEnabled();
  if (isTouch) {
    btnAimMode.textContent = t('set.aim.mobile');
    btnAimMode.classList.add('active');
    btnAimMode.disabled = true;
    btnAimMode.style.opacity = '0.75';
  } else {
    btnAimMode.disabled = false;
    btnAimMode.style.opacity = '';
    const isSemi = state.aimMode === 'semi';
    btnAimMode.textContent = t(isSemi ? 'set.aim.semi' : 'set.aim.manual');
    btnAimMode.classList.toggle('active', isSemi);
  }
}

const KM_STORAGE_KEY = 'gundam_pixel_km_map_v1';
const KM_ACTION_ORDER = ['fire1', 'melee', 'sub', 'heavy', 'jump', 'dash', 'reload', 'zoom'];
const KM_DEFAULT_MAP = {
  fire1:  'Mouse0',
  melee:  'Mouse2',
  sub:    'KeyQ',
  heavy:  'KeyE',
  jump:   'Space',
  dash:   'ShiftLeft',
  reload: 'KeyR',
  zoom:   'KeyC',
};

const KB_STORAGE_KEY = 'gundam_pixel_kb_map_v1';
const KB_DEFAULT_MAP = {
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

function loadStringBindMap(storageKey, defaults, order) {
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

function saveKmMap() {
  try { window.localStorage.setItem(KM_STORAGE_KEY, JSON.stringify(kmMap)); } catch {}
}

function saveKbMap() {
  try { window.localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(kbMap)); } catch {}
}

function bindKeyInMap(map, order, actionKey, newCode, saveFn) {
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

function getInputCodeLabel(code) {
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

let gpMap = loadGamepadMap();
let kbMap = loadStringBindMap(KB_STORAGE_KEY, KB_DEFAULT_MAP, GP_ACTION_ORDER);
let kmMap = loadStringBindMap(KM_STORAGE_KEY, KM_DEFAULT_MAP, KM_ACTION_ORDER);
let _bindConfigTab = 'km'; // 'km' (Mouse+KB Manual) | 'kb' (Keyboard Semi-Auto) | 'pad' (Gamepad Semi-Auto)
let _gpListeningAction = null;
let _kbListeningAction = null;
let _kmListeningAction = null;
let _gpBindWaitRelease = false;

if (btnAimMode) {
  btnAimMode.addEventListener('click', () => {
    if (isTouchUiEnabled()) return;
    sfx.unlock();
    state.aimMode = state.aimMode === 'semi' ? 'manual' : 'semi';
    try { window.localStorage.setItem('gundam_pixel_aim_mode_v1', state.aimMode); } catch {}
    sfx.playHitClank();
    syncAimModeUi();
  });
}

function setBindConfigTab(tab) {
  _bindConfigTab = tab;
  cancelGamepadBind();
  renderGamepadBindUi();
}
if (btnBindTabKm)  btnBindTabKm.addEventListener('click',  () => { sfx.unlock(); sfx.playHitClank(); setBindConfigTab('km'); });
if (btnBindTabKb)  btnBindTabKb.addEventListener('click',  () => { sfx.unlock(); sfx.playHitClank(); setBindConfigTab('kb'); });
if (btnBindTabPad) btnBindTabPad.addEventListener('click', () => { sfx.unlock(); sfx.playHitClank(); setBindConfigTab('pad'); });

function saveGamepadMap() {
  try { window.localStorage.setItem(GP_STORAGE_KEY, JSON.stringify(gpMap)); } catch {}
}

function getGamepadBtnLabel(idx) {
  return GP_BTN_LABELS[idx] || `BTN ${idx}`;
}

function cancelGamepadBind() {
  if (_gpListeningAction || _kbListeningAction || _kmListeningAction) {
    _gpListeningAction = null;
    _kbListeningAction = null;
    _kmListeningAction = null;
    _gpBindWaitRelease = false;
    renderGamepadBindUi();
  }
}

function resetGamepadMap() {
  if (_bindConfigTab === 'km') {
    kmMap = { ...KM_DEFAULT_MAP };
    saveKmMap();
  } else if (_bindConfigTab === 'kb') {
    kbMap = { ...KB_DEFAULT_MAP };
    saveKbMap();
  } else {
    gpMap = { ...GP_DEFAULT_MAP };
    saveGamepadMap();
  }
  _gpListeningAction = null;
  _kbListeningAction = null;
  _kmListeningAction = null;
  _gpBindWaitRelease = false;
  sfx.playHitClank();
  renderGamepadBindUi();
}

function startListeningGamepadBind(actionKey) {
  if (_gpListeningAction === actionKey) { cancelGamepadBind(); return; }
  _kbListeningAction = null;
  _kmListeningAction = null;
  _gpListeningAction = actionKey;
  _gpBindWaitRelease = true;
  sfx.playHitClank();
  renderGamepadBindUi();
}

function startListeningKbBind(actionKey) {
  if (_kbListeningAction === actionKey) { cancelGamepadBind(); return; }
  _gpListeningAction = null;
  _kmListeningAction = null;
  _gpBindWaitRelease = false;
  _kbListeningAction = actionKey;
  sfx.playHitClank();
  renderGamepadBindUi();
}

function startListeningKmBind(actionKey) {
  if (_kmListeningAction === actionKey) { cancelGamepadBind(); return; }
  _gpListeningAction = null;
  _kbListeningAction = null;
  _gpBindWaitRelease = false;
  _kmListeningAction = actionKey;
  sfx.playHitClank();
  renderGamepadBindUi();
}

function renderGamepadBindUi() {
  if (btnBindTabKm)  btnBindTabKm.classList.toggle('active', _bindConfigTab === 'km');
  if (btnBindTabKb)  btnBindTabKb.classList.toggle('active', _bindConfigTab === 'kb');
  if (btnBindTabPad) btnBindTabPad.classList.toggle('active', _bindConfigTab === 'pad');
  if (!gpBindGridEl) return;
  gpBindGridEl.innerHTML = '';

  const order = _bindConfigTab === 'km' ? KM_ACTION_ORDER : GP_ACTION_ORDER;
  for (const act of order) {
    const isList =
      (_bindConfigTab === 'km' && _kmListeningAction === act) ||
      (_bindConfigTab === 'kb' && _kbListeningAction === act) ||
      (_bindConfigTab === 'pad' && _gpListeningAction === act);

    const row = document.createElement('div');
    row.className = 'gp-bind-row';
    row.dataset.gpAct = act;
    const lbl = document.createElement('span');
    lbl.textContent = t(`gp.act.${act}`);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `gp-bind-key${_bindConfigTab !== 'pad' ? ' kb' : ''}${isList ? ' listening' : ''}`;

    if (_bindConfigTab === 'km') {
      btn.textContent = isList ? t('gp.listening_km') : getInputCodeLabel(kmMap[act]);
      btn.addEventListener('click', (e) => { e.stopPropagation(); sfx.unlock(); startListeningKmBind(act); });
    } else if (_bindConfigTab === 'kb') {
      btn.textContent = isList ? t('gp.listening_kb') : getInputCodeLabel(kbMap[act]);
      btn.addEventListener('click', (e) => { e.stopPropagation(); sfx.unlock(); startListeningKbBind(act); });
    } else {
      btn.textContent = isList ? t('gp.listening') : getGamepadBtnLabel(gpMap[act]);
      btn.addEventListener('click', (e) => { e.stopPropagation(); sfx.unlock(); startListeningGamepadBind(act); });
    }

    row.appendChild(lbl);
    row.appendChild(btn);
    gpBindGridEl.appendChild(row);
  }
}

const _gpPrevBtn = new Array(20).fill(false);
let _gpFocusEl = null;
let _gpFocusKey = '';
let _gpFocusIdx = 0;
let _gpNavCd = 0;

function clearGamepadFocus() {
  if (_gpFocusEl) { _gpFocusEl.classList.remove('gp-focus'); _gpFocusEl = null; }
  _gpFocusKey = '';
}

function getActiveMenuFocusable() {
  if (pauseOverlay && pauseOverlay.classList.contains('open')) {
    if (pauseGamepadPanel && pauseGamepadPanel.classList.contains('open')) {
      const items = [...pauseGamepadPanel.querySelectorAll('button')].filter((el) => el.offsetParent !== null);
      return { key: 'pause_gp', items, back: document.getElementById('btn-pause-gp-back') };
    }
    if (pauseControlsPanel && pauseControlsPanel.classList.contains('open')) {
      return { key: 'pause_ctrl', items: [document.getElementById('btn-pause-ctrl-back')].filter(Boolean), back: document.getElementById('btn-pause-ctrl-back') };
    }
    if (pauseSettingsPanel && pauseSettingsPanel.classList.contains('open')) {
      const items = [...pauseSettingsPanel.querySelectorAll('button')].filter((el) => el.offsetParent !== null);
      return { key: 'pause_set', items, back: document.getElementById('btn-pause-set-back') };
    }
    const items = [...pauseMainList.querySelectorAll('button')].filter((el) => el.offsetParent !== null);
    return { key: 'pause_main', items, back: document.getElementById('btn-pause-resume') };
  }
  if (upgOverlay && upgOverlay.classList.contains('open')) {
    const items = [...upgCardsEl.querySelectorAll('.upg-card')].filter((el) => el.offsetParent !== null);
    return { key: 'upgrade', items, back: null };
  }
  if (goOverlay && goOverlay.classList.contains('open')) {
    const items = [...goOverlay.querySelectorAll('button')].filter((el) => el.offsetParent !== null);
    return { key: 'gameover', items, back: document.getElementById('btn-go-menu') };
  }
  if (unitOverlay && unitOverlay.classList.contains('open')) {
    const items = [...unitOverlay.querySelectorAll('.faction-card, .px-back-btn')].filter((el) => el.offsetParent !== null);
    return { key: 'unit', items, back: document.getElementById('btn-unit-back') };
  }
  if (factionOverlay && factionOverlay.classList.contains('open')) {
    const items = [...factionOverlay.querySelectorAll('.emblem-card, .px-back-btn')].filter((el) => el.offsetParent !== null);
    return { key: 'faction', items, back: document.getElementById('btn-faction-back') };
  }
  if (mapOverlay && mapOverlay.classList.contains('open')) {
    const items = [...mapOverlay.querySelectorAll('.map-card, .px-back-btn')].filter((el) => el.offsetParent !== null);
    return { key: 'map', items, back: document.getElementById('btn-map-back') };
  }
  if (titleOverlay && titleOverlay.classList.contains('open')) {
    const items = [...titleOverlay.querySelectorAll('.title-menu-item')].filter((el) => el.offsetParent !== null);
    return { key: 'title', items, back: null };
  }
  return null;
}

function setGamepadFocus(items, idx, key) {
  if (!items || items.length === 0) { clearGamepadFocus(); return; }
  const wrapped = ((idx % items.length) + items.length) % items.length;
  const el = items[wrapped];
  if (_gpFocusEl && _gpFocusEl !== el) _gpFocusEl.classList.remove('gp-focus');
  _gpFocusEl = el;
  _gpFocusIdx = wrapped;
  _gpFocusKey = key;
  el.classList.add('gp-focus');
  try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {}
}

function getPrimaryGamepad() {
  if (!navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  if (!pads) return null;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected) return pads[i];
  }
  return null;
}

window.addEventListener('gamepadconnected', () => {
  state.gamepadActive = true;
  syncTouchUiVisibility();
  if (state.mode === 'playing') {
    state.waveBannerTimer = 2.0;
    state.waveBannerText = 'GAMEPAD CONNECTED // 搖桿已連線';
  }
});
window.addEventListener('gamepaddisconnected', () => {
  if (!getPrimaryGamepad()) {
    state.gamepadActive = false;
    state.gpMoveX = state.gpMoveY = state.gpAimX = state.gpAimY = 0;
    state.gpFire1 = state.gpFire2 = state.gpFire3 = state.gpJumpHeld = false;
    clearGamepadFocus();
    syncTouchUiVisibility();
  }
});

function pollGamepad(dt) {
  const gp = getPrimaryGamepad();
  if (!gp) {
    state.gpMoveX = state.gpMoveY = state.gpAimX = state.gpAimY = 0;
    state.gpFire1 = state.gpFire2 = state.gpFire3 = state.gpJumpHeld = false;
    return;
  }

  const btns = gp.buttons || [];
  const axes = gp.axes || [];
  const isDown = (i) => !!(btns[i] && (btns[i].pressed || btns[i].value > 0.35));
  const justPressed = (i) => isDown(i) && !_gpPrevBtn[i];

  // Interactive "Press Any Button to Bind" Capture Mode!
  if (_gpListeningAction) {
    let anyPressedNow = false;
    for (let i = 0; i < Math.min(btns.length, 16); i++) {
      if (isDown(i)) { anyPressedNow = true; break; }
    }
    if (_gpBindWaitRelease) {
      if (!anyPressedNow) _gpBindWaitRelease = false;
    } else {
      for (let i = 0; i < Math.min(btns.length, 16); i++) {
        if (i === 9) continue; // Reserve Start for Pause/Cancel
        if (justPressed(i)) {
          const oldBtn = gpMap[_gpListeningAction];
          // Auto-swap if another action already uses button i!
          for (const k of GP_ACTION_ORDER) {
            if (k !== _gpListeningAction && gpMap[k] === i) {
              gpMap[k] = oldBtn;
            }
          }
          gpMap[_gpListeningAction] = i;
          saveGamepadMap();
          const boundAct = _gpListeningAction;
          _gpListeningAction = null;
          _gpBindWaitRelease = false;
          sfx.playQuickBoost();
          renderGamepadBindUi();
          // Keep focus right on the row we just bound!
          if (gpBindGridEl) {
            const items = [...pauseGamepadPanel.querySelectorAll('button')].filter((el) => el.offsetParent !== null);
            const idx = items.findIndex((el) => el.dataset.gpAct === boundAct);
            if (idx >= 0) setGamepadFocus(items, idx, 'pause_gp');
          }
          break;
        }
      }
      if (justPressed(9)) cancelGamepadBind();
    }
    for (let i = 0; i < 20; i++) _gpPrevBtn[i] = isDown(i);
    return;
  }

  // Raw sticks (standard mapping: 0,1 = Left Stick, 2,3 = Right Stick)
  const rawLx = axes[0] || 0, rawLy = axes[1] || 0;
  const rawRx = axes[2] || 0, rawRy = axes[3] || 0;
  const dpadX = (isDown(15) ? 1 : 0) - (isDown(14) ? 1 : 0);
  const dpadY = (isDown(13) ? 1 : 0) - (isDown(12) ? 1 : 0);

  let anyInput = Math.hypot(rawLx, rawLy) > 0.22 || Math.hypot(rawRx, rawRy) > 0.22;
  if (!anyInput) {
    for (let i = 0; i < Math.min(btns.length, 18); i++) {
      if (isDown(i)) { anyInput = true; break; }
    }
  }
  if (anyInput) {
    sfx.unlock();
    if (!state.gamepadActive) {
      state.gamepadActive = true;
      syncTouchUiVisibility();
    }
  }

  _gpNavCd = Math.max(0, _gpNavCd - dt);
  const menu = getActiveMenuFocusable();

  if (menu) {
    // Menu / Modal / Upgrade Card Navigation (100% playable on Razer Edge grips!)
    state.gpMoveX = state.gpMoveY = state.gpAimX = state.gpAimY = 0;
    state.gpFire1 = state.gpFire2 = state.gpFire3 = state.gpJumpHeld = false;

    if (state.gamepadActive) {
      if (_gpFocusKey !== menu.key || !_gpFocusEl || !menu.items.includes(_gpFocusEl)) {
        setGamepadFocus(menu.items, 0, menu.key);
      }
      const navX = dpadX !== 0 ? dpadX : (Math.abs(rawLx) > 0.55 ? Math.sign(rawLx) : 0);
      const navY = dpadY !== 0 ? dpadY : (Math.abs(rawLy) > 0.55 ? Math.sign(rawLy) : 0);
      if (_gpNavCd <= 0 && (navX !== 0 || navY !== 0)) {
        const delta = (navX > 0 || navY > 0) ? 1 : -1;
        setGamepadFocus(menu.items, _gpFocusIdx + delta, menu.key);
        sfx.playHitClank();
        _gpNavCd = 0.19;
      }
      const canConfirm = (menu.key !== 'upgrade' || (performance.now() - state.upgradeOpenTs >= 450))
        && (menu.key !== 'gameover' || (performance.now() - state.gameOverTs >= 900));
      if (justPressed(0) && canConfirm && _gpFocusEl) { // A = Confirm
        _gpFocusEl.click();
      } else if (justPressed(1) && canConfirm && menu.back) { // B = Back
        menu.back.click();
      } else if (justPressed(9) && state.mode === 'playing' && !state.gameOver && menu.key.startsWith('pause')) {
        closePauseMenu();
      }
    }
  } else if (state.mode === 'hangar') {
    clearGamepadFocus();
    state.gpMoveX = state.gpMoveY = state.gpAimX = state.gpAimY = 0;
    state.gpFire1 = state.gpFire2 = state.gpFire3 = state.gpJumpHeld = false;
    if (Math.abs(rawRx) > 0.22) {
      state.hangarAutoSpin = false;
      state.hangarAngle -= rawRx * dt * 2.6;
    }
    if (justPressed(1)) showTitleMenu(); // B = Back to Title
    if (justPressed(4) || justPressed(5)) { // LB / RB = Cycle hangar units
      const tabs = [...hangarTabsEl.querySelectorAll('.hangar-thumb-btn')];
      const cur = tabs.findIndex((tEl) => tEl.classList.contains('active'));
      if (tabs.length > 0) {
        const next = ((cur + (justPressed(5) ? 1 : -1)) + tabs.length) % tabs.length;
        tabs[next].click();
      }
    }
  } else if (state.mode === 'playing' && !state.paused && !state.gameOver && !state.dying) {
    clearGamepadFocus();
    // Pause (Start = Btn 9)
    if (justPressed(9)) { openPauseMenu(); }

    // Left Stick + D-Pad Movement
    const lMag = Math.hypot(rawLx, rawLy);
    let mx = dpadX !== 0 ? dpadX : (lMag > 0.16 ? rawLx : 0);
    let my = dpadY !== 0 ? dpadY : (lMag > 0.16 ? rawLy : 0);
    const mLen = Math.hypot(mx, my);
    if (mLen > 1) { mx /= mLen; my /= mLen; }
    state.gpMoveX = mx;
    state.gpMoveY = my;

    // Right Stick Aiming
    const rMag = Math.hypot(rawRx, rawRy);
    state.gpAimX = rMag > 0.22 ? rawRx : 0;
    state.gpAimY = rMag > 0.22 ? rawRy : 0;

    // Jump / Hover (default A = 0)
    state.gpJumpHeld = isDown(gpMap.jump);

    // Quick Boost Dash (default R1 = 5)
    if (justPressed(gpMap.dash) && state.countdownTimer <= 0) triggerQuickBoost();

    // Auto-Fire Toggle (default L1 = 4)
    if (justPressed(gpMap.autoFire)) {
      state.autoFireMg = !state.autoFireMg;
      if (state.autoFireMg) mech.weapon = 1;
      sfx.playHitClank();
      state.waveBannerTimer = 1.25;
      state.waveBannerText = state.autoFireMg ? 'AUTO FIRE // 自動攻擊 ON' : 'AUTO FIRE // 自動攻擊 OFF';
      updateTouchButtonsUi();
    }

    // Reload (default L3 = 10, plus View/Back = 8)
    if (justPressed(gpMap.reload) || justPressed(8)) startReload();

    // Zoom Toggle (default R3 = 11)
    if (justPressed(gpMap.zoom)) toggleZoom();

    // Sub-Weapon (default L2 = 6)
    if (justPressed(gpMap.sub) && state.countdownTimer <= 0 && mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) {
      const u = getActiveUnit();
      if (u.vulcan || u.tripleGunSub) triggerAutoSubBurst();
      else if (u.scatterBeamSub) fireScatteringBeam();
      else if (u.sturmFaustSub) fireSturmFaust();
      else fireMissilePods();
    }

    // Weapon 3 / Gouf Heat Rod (default R2 = 7)
    const heavyDown = isDown(gpMap.heavy);
    state.gpFire3 = heavyDown;
    if (heavyDown) state.lastSkill23Time = state.time;
    if (justPressed(gpMap.heavy) && state.countdownTimer <= 0 && mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) {
      const unit = getActiveUnit();
      if (state.unitId === 'gouf') {
        firePlayerHeatRod();
      } else if (unit.builtin3) {
        if (mech.specialAmmo > 0 && mech.twinBazReloadTimer <= 0) {
          mech.weapon = 3;
          fireSpecialWeapon();
        } else {
          state.waveBannerTimer = 1.1;
          state.waveBannerText = `${t(unit.builtin3.labelKey)} CD ${mech.twinBazReloadTimer.toFixed(1)}s`;
        }
      } else if (mech.specialWeapon && mech.specialAmmo > 0) {
        mech.weapon = 3;
        fireSpecialWeapon();
      }
    }

    // Weapon 2 Melee (default Y = 3)
    const meleeDown = isDown(gpMap.melee);
    state.gpFire2 = meleeDown;
    if (meleeDown) state.lastSkill23Time = state.time;
    if (justPressed(gpMap.melee) && state.countdownTimer <= 0 && mech.hitstunTimer <= 0 && mech.paralysisTimer <= 0) {
      mech.weapon = 2;
      triggerMeleeCombo();
    }

    // Weapon 1 Primary Fire (default X = 2)
    const fire1Down = isDown(gpMap.fire1);
    state.gpFire1 = fire1Down;
    if (fire1Down && !meleeDown && !heavyDown) {
      mech.weapon = 1;
      if (justPressed(gpMap.fire1) && state.countdownTimer <= 0 && getActiveUnit().beam) {
        state.beamClick = true;
      }
    }
  } else {
    state.gpMoveX = state.gpMoveY = state.gpAimX = state.gpAimY = 0;
    state.gpFire1 = state.gpFire2 = state.gpFire3 = state.gpJumpHeld = false;
  }

  for (let i = 0; i < 20; i++) _gpPrevBtn[i] = isDown(i);
}

let loopErrorLogged = false;
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden || renderer.contextLost) return;
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;

  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.4) {
    const fps = Math.round(fpsFrames / fpsAccum);
    fpsFrames = 0;
    fpsAccum = 0;
    if (perfEl && pauseSettingsPanel && pauseSettingsPanel.classList.contains('open')) {
      const activeRig = state.unitId === 'gouf' ? goufRig : state.unitId === 'gundam' ? gundamRig : (state.faction === 'zeon' ? zakuRig : gmRig);
      const activeHero = heroModels[state.unitId] || (state.faction === 'zeon' ? heroModels.zaku : heroModels.gm);
      const meshLabel = activeHero
        ? `HERO GLB TRIS: ${activeHero.totalTris.toLocaleString()}`
        : (activeRig.isScultaCad
          ? `3D→2D PIXEL TRIS: ${activeRig.totalTris.toLocaleString()}`
          : `UNIT VOXELS: ${activeRig.totalVoxels.toLocaleString()}`);
      perfEl.textContent = `FPS: ${fps} | FBO: ${FBO_W}×${FBO_H}${isMobilePerfMode() ? ' (MOBILE)' : ''}${state.gamepadActive ? ' [GP]' : ''} | ${meshLabel} | GRASS: ${getActiveGrassCount().toLocaleString()} | FX: ${particles.length}`;
    }
  }

  try {
    pollGamepad(dt);
    if (state.lightBlend < 1.0) {
      state.lightBlend = Math.min(1.0, state.lightBlend + dt / Math.max(0.1, state.lightFadeDur));
    }
    tickMegaBossComms(dt);
    if (state.dying) {
      tickDyingSequence(dt);
      update(dt * 0.24);
    } else {
      update(dt);
    }
    const frame = buildRenderFrame();
    renderer.render(frame);
    drawHud(frame);
  } catch (err) {
    if (!loopErrorLogged) {
      loopErrorLogged = true;
      console.error('[Loop Error]', err);
    }
  }
}

// Initialize title screen with live ruined city backdrop
loadPersistedSettings();
applyI18n();
showTitleMenu();
requestAnimationFrame(loop);


function drawInspection(draws, rig, id, x, y, angle) {
  const rot = buildRot3(angle - Math.PI * 0.5);
  const draw = (mesh, pivot, name, local = null) => {
    if (!mesh) return;
    const offset = transformVec3(rot, ...pivot);
    const tintKey = name.replace('shoulder', 'upperArm').replace('hand', 'forearm').replace('foot', 'shin');
    draws.push({
      mesh, x: x + offset.x, y: y + offset.y, z: offset.z,
      rot: local ? mulRot3(rot, local) : rot,
      rigTint: state.hangarRigMode === 2 ? RIG_TINTS[tintKey] : null
    });
  };
  for (const [name, [, pivot]] of Object.entries(rig.bones)) {
    const grip=id==='gm'&&name==='handR'&&[1,3].includes(state.hangarPose);
    draw(rig.limbs[name],pivot,name,grip?buildRot3(0,Math.PI/2):null);
  }
  if (id === 'zaku') {
    if (heroModels.heavy?.zakuPodL && rig.bones.shinL) draw(heroModels.heavy.zakuPodL, rig.bones.shinL[1], 'shinL');
    if (heroModels.heavy?.zakuPodR && rig.bones.shinR) draw(heroModels.heavy.zakuPodR, rig.bones.shinR[1], 'shinR');
  } else if (id === 'char' && heroModels.heavy?.charShieldPod && rig.bones.shoulderR) {
    draw(heroModels.heavy.charShieldPod, rig.bones.shoulderR[1], 'shoulderR');
  }
  if (id !== 'gm' || !state.hangarPose) return;
  const gear = heroModels.gundam?.inspection?.gear;
  draw(gear?.gmShield, [16.5, 2.3, 35], 'weapon', buildRot3(Math.PI / 2));
  const held = [null, gear?.rifle, heroModels.refRx78Saber?.inspection?.gear.saber, gear?.supplyLauncher];
  const grip = state.hangarPose===2 ? [-20.1,0,34.35] : [-20.25,.8,35];
  draw(held[state.hangarPose], grip, 'weapon');
}



const HANGAR_WEAPONS = {
  ref_gm79: [{key:'spray',labelKey:'hw.spray'},{key:'melee',labelKey:'hw.saber'},{key:'bazooka',labelKey:'hw.efsf_bazooka'}],
  ref_rx78: [{key:'rifle',labelKey:'hw.rifle_shield'},{key:'melee',labelKey:'hw.saber_shield'},{key:'bazooka',labelKey:'hw.efsf_bazooka'}],
  guncannon: [{key:'rifle',labelKey:'hw.beam_rifle'},{key:'melee',labelKey:'hw.fist'},{key:'bazooka',labelKey:'hw.guncannon_240'}],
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

HANGAR_WEAPONS.char=HANGAR_WEAPONS.zaku;

function previewMotion(id, x, y, angle) {
  const time = state.hangarAction === 'attack' ? Math.max(0, state.time - state.hangarAttackStart) : state.time;
  const w = state.hangarWeapon;
  const a = state.hangarAction;
  const input = { time, x, y, legYaw: angle };

  if(id.startsWith('ref_')){
    input.spray=w==='spray';
    input.live=true;
    if(w==='rifle'||w==='spray')input.template=2;
  }
  // 1. Apply Selected Weapon
  if (w === 'melee') {
    input.weapon = 2;
  } else if (w === 'whip') {
    input.weapon = 2;
    input.whip = 1;
  } else if (w === 'bazooka') {
    input.weapon = 3;
    input.heavy = 'bazooka';
  } else if (w === 'asr') {
    input.weapon = 3;
    input.heavy = 'asr';
  } else if (w === 'launcher') {
    input.weapon = 3;
    input.launcher = true;
  } else {
    input.weapon = 1;
  }

  // 2. Apply Selected Action (works cleanly with EVERY weapon!)
  if (a === 'attack') {
    if (w === 'melee') {
      let phase = (time % 3.36) / 2;
      input.combo = 0;
      while (input.combo < 2 && phase >= strikes[input.combo].duration) {
        phase -= strikes[input.combo++].duration;
      }
      input.swing = Math.min(1, phase / strikes[input.combo].duration);
      if (input.combo === 2) {
        input.air = Math.sin(Math.PI * Math.min(1, input.swing / 0.72));
        input.z = 7 * input.air;
      }
    } else if (w === 'asr') {
      input.recoil = Math.max(0, 1.4 - (time % 1.35) * 6);
    } else if (w === 'bazooka' || w === 'launcher') {
      input.recoil = Math.max(0, 1.0 - (time % 1.2) * 8);
    } else {
      input.recoil = Math.max(0, 1.0 - (time % (PLAYABLE_UNITS[id]?.beam ? (w==='spray'?.45:.88) : .32)) * 8);
    }
  } else if (a === 'walk') {
    input.stride = time * 5.4;
    input.speed = 85;
    input.impact = Math.max(0, 1 - ((input.stride + Math.PI / 2) % Math.PI) * 1.15);
    input.pitch = -0.15;
  } else if (a === 'air') {
    const t = time % 2.6;
    input.air = clamp(Math.min(t, 2 - t) * 4, 0, 1);
    input.z = 11 * Math.sin(Math.PI * clamp(t / 2, 0, 1));
    input.vertical = Math.cos((t * Math.PI) / 2);
    input.landing = t < 2 ? 0 : Math.max(0, 1 - (t - 2) * 4);
    input.pitch = -0.22 * input.air;
  } else if (a === 'dash') {
    input.dash = clamp(Math.min(time % 1.25, 0.87 - (time % 1.25)) * 6, 0, 1);
  }
  return input;
}


function enemyMotion(t){
  const effFlash=(t.stunImmuneTimer||0)>0?Math.max(t.hitFlash||0,.42+.24*Math.sin(state.time*26)):(t.hitFlash||0);
  const useHeavy = (t.cannonTime > 0 || t.heavyCd < 0.35);
  const heavy = useHeavy
    ? (t.type === 'boss_gundam' ? 'asr'
      : ((t.type === 'boss_char' || t.type === 'boss_ref_rx78' || t.type === 'boss_guncannon' || t.type === 'boss_kampfer') ? 'bazooka' : null))
    : null;
  const isClassic = t.type === 'ref_gm79' || t.type === 'boss_ref_rx78';
  return {
    x:t.x,y:t.y,z:t.z,legYaw:t.legYaw,aimYaw:t.aimYaw,time:state.time,
    stride:t.stride,speed:Math.hypot(t.vx,t.vy),dash:clamp(t.evadeTimer*12,0,1),
    recoil:t.gatlingRecoil||0,impact:t.footImpact||0,hitFlash:effFlash,
    whip:(t.whipTime||0)>0?1:0,
    heavy,
    live: isClassic ? true : undefined,
    spray: t.type === 'ref_gm79',
    template: (isClassic && !heavy && !(t.slashTime > 0)) ? 2 : undefined,
    combo:t.slashStep||0, swing:t.slashTime>0?1-t.slashTime/t.slashDur:-1
  };
}
