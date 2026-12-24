import { loadScultaGlb } from './glb_loader.js?v=1.9.1';
import { loadSkinnedGlb, loadCombatRig } from './rigged_glb.js?v=1.9.1';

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


  // Each job represents one file, including parsing and GPU upload.
  const jobs = new Map();
  const pending = new Map();
  const ready = new Set();
  const gear = {
    cannon_180mm: { cannon: 'cannon' },
    efsf_bazooka: { bazooka: 'efsfBazooka' },
    zaku_leg_pods: { podL: 'zakuPodL', podR: 'zakuPodR' },
    zaku_bazooka: { bazooka: 'bazooka' },
    zaku_asr: { asr: 'asr' },
    char_shield_pod: { pod: 'charShieldPod' },
  };
  for (const id of [...Object.keys(COMBAT_RIG_CONFIGS), 'ref_gm79', 'ref_rx78', 'refRx78Saber']) {
    jobs.set(id, async () => {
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
      if (!heroModels[id]) throw new Error('Missing rig ' + id);
    });
  }
  for (const [id, mapping] of Object.entries(gear)) {
    jobs.set(id, async () => {
      const parsed = await loadScultaGlb('./assets/models/' + id + '.glb', 1);
      if (Object.keys(mapping).some(k => !parsed[k])) throw new Error('Missing part ' + id);
      for (const [part, key] of Object.entries(mapping)) {
        heroModels.heavy[key] = renderer.uploadTriMesh(parsed[part], 1);
      }
    });
  }
  for (const [id, cfg] of Object.entries(SPACE_CONFIGS)) {
    jobs.set(id, async () => {
      const parsed = await loadScultaGlb(cfg.url, 1);
      const model = uploadGroupedGlb(parsed, cfg.dyn);
      if (!model.list.length) throw new Error('Empty model ' + id);
      spaceModels[id] = model;
    });
  }
  for (const [id, cfg] of Object.entries(SCULTA_CONFIGS)) {
    jobs.set('cad:' + id, async () => {
      const parsed = await loadScultaGlb(cfg.url, rigs[id].scale);
      if (!cfg.parts.some(k => parsed[k])) throw new Error('Empty model ' + id);
      applyRig(rigs[id], parsed, cfg.parts);
    });
  }

  function ensure(id) {
    if (ready.has(id)) return Promise.resolve(true);
    if (pending.has(id)) return pending.get(id);
    if (!jobs.has(id)) return Promise.resolve(false);
    const task = Promise.resolve().then(jobs.get(id)).then(() => {
      if (gl.isContextLost()) throw new Error('WebGL context lost');
      ready.add(id);
      return true;
    }).catch(err => {
      console.warn('Model failed:', id, err);
      return false;
    }).finally(() => pending.delete(id));
    pending.set(id, task);
    return task;
  }

  async function preload({ mobile, lowMemory, progress }) {
    // Low-memory devices skip only redundant CAD backups of the playable rigs.
    const ids = [...jobs.keys()].filter(id => !lowMemory || !id.startsWith('cad:') || !jobs.has(id.slice(4)));
    const count = () => ids.filter(id => ready.has(id)).length;
    for (let pass = 0; pass < 3; pass++) {
      const queue = ids.filter(id => !ready.has(id));
      if (!queue.length) break;
      if (pass) await new Promise(resolve => setTimeout(resolve, pass * 600));
      progress(count(), ids.length, pass);
      async function worker() {
        while (queue.length) {
          await ensure(queue.shift());
          progress(count(), ids.length, pass);
          await new Promise(resolve => setTimeout(resolve, mobile ? 16 : 0));
        }
      }
      await Promise.all(Array.from({ length: lowMemory ? 1 : mobile ? 2 : 5 }, worker));
    }
    return ids.filter(id => !ready.has(id));
  }

  const ensureHero = id => Promise.all([id, ...(HERO_DEPS[id] || [])].map(ensure));
  const ensureSculta = id => ensure('cad:' + id);
  const ensureSpace = id => ensure(id);
  const ensureHeavyGear = () => Promise.all(Object.keys(gear).map(ensure));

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
    preload,
    ensureHeavyGear,
    ensureHero,
    ensureSculta,
    ensureSpace,
    ensureHangarUnit,
    ensureTheaterAssets,
    ensureBattleAssets,
  };
}
