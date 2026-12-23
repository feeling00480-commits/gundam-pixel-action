// Phased & On-Demand GLB Lazy Loader
// Eliminates upfront 11 MB GLB download blocking the title screen by loading models
// lazily per theater, faction/unit, boss wave, or hangar selection with Promise deduplication.
import { loadScultaGlb } from './glb_loader.js';
import { loadSkinnedGlb, loadCombatRig } from './rigged_glb.js?v=1.5.2';

// Cross-model gear/blade dependencies required by src/motion.js
const HERO_DEPS = {
  char: ['zaku'],
  gm: ['gundam', 'refRx78Saber', 'ref_gm79'],
  gundam: ['refRx78Saber', 'ref_gm79'],
  ref_gm79: ['ref_rx78', 'refRx78Saber'],
  ref_rx78: ['ref_gm79', 'refRx78Saber'],
  kampfer: ['refRx78Saber', 'ref_gm79'],
};

const COMBAT_RIG_CONFIGS = {
  char:      [null, 0.72],
  zaku:      ['zakuOlive', 0.72],
  gouf:      ['goufSteel', 0],
  dom:       [null, 0.55],
  kampfer:   [null, 0.55],
  gm:        ['gmDesert', 0.92],
  gundam:    ['gundamClean', 0],
  guncannon: [null, 0.55],
};

const PLAYABLE_SCULTA_KEYS = [
  'pelvis', 'legR', 'legL', 'torso', 'backpack',
  'armR_rifle', 'armL_rifle', 'armR_melee', 'armL_melee',
  'armR_heavyA', 'armL_heavyA', 'armR_heavyB', 'armL_heavyB',
  'stowedMelee', 'stowedRifle',
];

const SCULTA_CONFIGS = {
  zaku:    { url: './assets/models/zaku.glb',    parts: PLAYABLE_SCULTA_KEYS },
  gm:      { url: './assets/models/gm.glb',      parts: PLAYABLE_SCULTA_KEYS },
  gouf:    { url: './assets/models/gouf.glb',    parts: ['pelvis', 'legR', 'legL', 'torso', 'backpack', 'armR_sword', 'armL_gatling'] },
  gundam:  { url: './assets/models/gundam.glb',  parts: ['pelvis', 'legR', 'legL', 'upper'] },
  magella: { url: './assets/models/magella.glb', parts: ['hull', 'turret'] },
  type61:  { url: './assets/models/type61.glb',  parts: ['hull', 'hullSkirt', 'turret'] },
};

const SPACE_CONFIGS = {
  ball:           { url: './assets/models/ball.glb',           dyn: ['turret'] },
  oggo:           { url: './assets/models/oggo.glb',           dyn: ['turret'] },
  ship_whitebase: { url: './assets/models/ship_whitebase.glb', dyn: ['hatch_main_l', 'hatch_main_r', 'cannon_main', 'shield_l_u', 'shield_l_d', 'shield_r_u', 'shield_r_d', 'mega_l', 'mega_r'] },
  ship_salamis:   { url: './assets/models/ship_salamis.glb',   dyn: [] },
  ship_magellan:  { url: './assets/models/ship_magellan.glb',  dyn: [] },
  ship_musai:     { url: './assets/models/ship_musai.glb',     dyn: [] },
  ship_chibe:     { url: './assets/models/ship_chibe.glb',     dyn: [] },
};

export function createModelLoader({ renderer, heroModels, spaceModels, rigs }) {
  const gl = renderer.gl;
  const heroPromises = new Map();
  const scultaPromises = new Map();
  const spacePromises = new Map();
  let heavyGearPromise = null;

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

  function applyRig(targetRig, parsed, partNames) {
    let tris = 0;
    for (const k of partNames) {
      if (parsed[k]) {
        targetRig[k] = renderer.uploadTriMesh(parsed[k], 1.0);
        tris += parsed[k].triCount;
      }
    }
    targetRig.isScultaCad = true;
    targetRig.totalTris = tris;
  }

  function ensureHeavyGear() {
    if (heavyGearPromise) return heavyGearPromise;
    heavyGearPromise = (async () => {
      try {
        const [canP, efsfBazP, podsP, zBazP, zAsrP, charPodP] = await Promise.all([
          loadScultaGlb('./assets/models/cannon_180mm.glb', 1.0),
          loadScultaGlb('./assets/models/efsf_bazooka.glb', 1.0),
          loadScultaGlb('./assets/models/zaku_leg_pods.glb', 1.0),
          loadScultaGlb('./assets/models/zaku_bazooka.glb', 1.0),
          loadScultaGlb('./assets/models/zaku_asr.glb', 1.0),
          loadScultaGlb('./assets/models/char_shield_pod.glb', 1.0),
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
    return heavyGearPromise;
  }

  function loadSingleHero(id) {
    if (heroPromises.has(id)) return heroPromises.get(id);
    const p = (async () => {
      try {
        if (id === 'ref_gm79') {
          heroModels.ref_gm79 = await loadSkinnedGlb(gl, './assets/models/ref_gm79.glb', { bindId: 'ref_gm79', detailLevel: 0.75 });
        } else if (id === 'ref_rx78') {
          heroModels.ref_rx78 = await loadCombatRig(gl, './assets/models/ref_rx78_rifle.glb', { bindId: 'ref_rx78', gradeMode: 'rxArmor', detailLevel: 0.75 });
        } else if (id === 'refRx78Saber') {
          heroModels.refRx78Saber = await loadSkinnedGlb(gl, './assets/models/ref_rx78_saber.glb', { bindId: 'saber', targetHeight: 43.5, detailLevel: 0.75 });
        } else if (COMBAT_RIG_CONFIGS[id]) {
          const [gradeMode, detailLevel] = COMBAT_RIG_CONFIGS[id];
          heroModels[id] = await loadCombatRig(gl, `./assets/models/hero_${id}.glb`, { bindId: id, gradeMode, detailLevel });
        }
      } catch (err) {
        console.error(`Hero GLB load failed (${id}):`, err);
      }
    })();
    heroPromises.set(id, p);
    return p;
  }

  function ensureHero(id) {
    if (!id) return Promise.resolve();
    const deps = HERO_DEPS[id] || [];
    const tasks = [loadSingleHero(id), ...deps.map((d) => loadSingleHero(d))];
    return Promise.allSettled(tasks);
  }

  function ensureSculta(id) {
    const cfg = SCULTA_CONFIGS[id];
    const targetRig = rigs[id];
    if (!cfg || !targetRig) return Promise.resolve();
    if (scultaPromises.has(id)) return scultaPromises.get(id);
    const p = (async () => {
      try {
        const parsed = await loadScultaGlb(cfg.url, targetRig.scale);
        applyRig(targetRig, parsed, cfg.parts);
      } catch (err) {
        console.error(`Sculta GLB load failed (${id}):`, err);
      }
    })();
    scultaPromises.set(id, p);
    return p;
  }

  function ensureSpace(id) {
    const cfg = SPACE_CONFIGS[id];
    if (!cfg) return Promise.resolve();
    if (spacePromises.has(id)) return spacePromises.get(id);
    const p = (async () => {
      try {
        const parsed = await loadScultaGlb(cfg.url, 1.0);
        spaceModels[id] = uploadGroupedGlb(parsed, cfg.dyn);
      } catch (err) {
        console.error(`Space GLB load failed (${id}):`, err);
      }
    })();
    spacePromises.set(id, p);
    return p;
  }

  function ensureHangarUnit(id) {
    if (SPACE_CONFIGS[id]) return ensureSpace(id);
    if (id === 'magella' || id === 'type61') return ensureSculta(id);
    return Promise.allSettled([ensureHero(id), ensureHeavyGear()]);
  }

  function ensureTheaterAssets(mapId) {
    if (mapId === 'abaoaqu') {
      return Promise.allSettled([
        ensureSpace('ball'),
        ensureSpace('oggo'),
        ensureSpace('ship_whitebase'),
        ensureSpace('ship_salamis'),
        ensureSpace('ship_magellan'),
        ensureSpace('ship_musai'),
        ensureSpace('ship_chibe'),
        ensureHeavyGear(),
      ]);
    }
    return Promise.allSettled([
      ensureSculta('magella'),
      ensureSculta('type61'),
      ensureHeavyGear(),
    ]);
  }

  function ensureBattleAssets({ unitId, faction, isSpace }) {
    const mookId = faction === 'zeon' ? (isSpace ? 'ref_gm79' : 'gm') : 'zaku';
    const supportTask = isSpace
      ? ensureSpace(faction === 'zeon' ? 'ball' : 'oggo')
      : ensureSculta(faction === 'zeon' ? 'type61' : 'magella');

    // Priority 1: Player unit, heavy gear, enemy mook & theater support
    const p1 = Promise.allSettled([
      ensureHero(unitId),
      ensureHeavyGear(),
      ensureHero(mookId),
      supportTask,
    ]);

    // Priority 2: Background preload bosses (+ warships in space) once Priority 1 finishes
    p1.finally(() => {
      const bossIds = faction === 'zeon'
        ? ['gundam', 'guncannon', 'ref_rx78']
        : ['gouf', 'dom', 'kampfer', 'char'];
      for (const bId of bossIds) ensureHero(bId);
      if (isSpace) {
        ensureSpace('ship_whitebase');
        ensureSpace('ship_salamis');
        ensureSpace('ship_magellan');
        ensureSpace('ship_musai');
        ensureSpace('ship_chibe');
      }
    });

    return p1;
  }

  return {
    ensureHeavyGear,
    ensureHero,
    ensureSculta,
    ensureSpace,
    ensureHangarUnit,
    ensureTheaterAssets,
    ensureBattleAssets,
  };
}
