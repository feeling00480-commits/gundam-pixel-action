// Object Pools & O(1) swap-and-pop removal to eliminate hot-loop GC churn

export function swapRemoveAt(arr, idx) {
  const last = arr.length - 1;
  if (idx !== last) arr[idx] = arr[last];
  arr.pop();
}

export function createPool(createFn, maxPoolSize = 2048) {
  const free = [];
  return {
    acquire() {
      return free.length > 0 ? free.pop() : createFn();
    },
    release(obj) {
      if (obj && free.length < maxPoolSize) free.push(obj);
    },
    clearArray(arr) {
      while (arr.length > 0) {
        const obj = arr.pop();
        if (obj && free.length < maxPoolSize) free.push(obj);
      }
    },
  };
}

export function createParticleSlot() {
  return {
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    gravity: 0, drag: 0, bounce: 0,
    size: 8, scaleY: 1, growRate: 0,
    sprite: 0, animStart: 0, animFrames: 0,
    age: 0, life: 0.2,
    r: 1, g: 1, b: 1, alpha: 1,
    rot: 0, rotSpeed: 0,
    alignVel: false, emissive: false, spawnSmokeOnEnd: false,
    _d: 0,
  };
}

export function resetParticle(p, spec) {
  p.x = spec.x ?? 0;
  p.y = spec.y ?? 0;
  p.z = spec.z ?? 0;
  p.vx = spec.vx ?? 0;
  p.vy = spec.vy ?? 0;
  p.vz = spec.vz ?? 0;
  p.gravity = spec.gravity ?? 0;
  p.drag = spec.drag ?? 0;
  p.bounce = spec.bounce ?? 0;
  p.size = spec.size ?? 8;
  p.scaleY = spec.scaleY ?? 1;
  p.growRate = spec.growRate ?? 0;
  p.sprite = spec.sprite ?? 0;
  p.animStart = spec.animStart ?? 0;
  p.animFrames = spec.animFrames ?? 0;
  p.age = spec.age ?? 0;
  p.life = spec.life ?? 0.2;
  p.r = spec.r ?? 1;
  p.g = spec.g ?? 1;
  p.b = spec.b ?? 1;
  p.alpha = spec.alpha ?? 1;
  p.rot = spec.rot ?? 0;
  p.rotSpeed = spec.rotSpeed ?? 0;
  p.alignVel = !!spec.alignVel;
  p.emissive = !!spec.emissive;
  p.spawnSmokeOnEnd = !!spec.spawnSmokeOnEnd;
  p._d = 0;
  return p;
}

export function createRippleSlot() {
  return { x: 0, y: 0, age: 0, maxRadius: 38, speed: 1.45 };
}

export function resetRipple(obj, x, y, maxRadius = 38, speed = 1.45) {
  obj.x = x;
  obj.y = y;
  obj.age = 0;
  obj.maxRadius = maxRadius;
  obj.speed = speed;
  return obj;
}

export function createWindWaveSlot() {
  return { x: 0, y: 0, radius: 100, ringRadius: 4, strength: 1.65, speed: 260, maxLife: 0.4, age: 0 };
}

export function resetWindWave(obj, x, y, maxRadius = 100, strength = 1.65, speed = 260) {
  obj.x = x;
  obj.y = y;
  obj.radius = maxRadius;
  obj.ringRadius = 4;
  obj.strength = strength;
  obj.speed = speed;
  obj.maxLife = maxRadius / Math.max(1, speed);
  obj.age = 0;
  return obj;
}

export function createFlashLightSlot() {
  return { x: 0, y: 0, z: 0, r: 1, g: 1, b: 1, radius: 64, intensity: 1, maxLife: 0.2, life: 0.2 };
}

export function resetFlashLight(obj, x, y, z, r, g, b, radius, intensity, life) {
  obj.x = x;
  obj.y = y;
  obj.z = z;
  obj.r = r;
  obj.g = g;
  obj.b = b;
  obj.radius = radius;
  obj.intensity = intensity;
  obj.maxLife = life;
  obj.life = life;
  return obj;
}

export function createScorchSlot() {
  return { x: 0, y: 0, radius: 16, strength: 0.85 };
}

export function resetScorch(obj, x, y, radius, strength = 0.85) {
  obj.x = x;
  obj.y = y;
  obj.radius = radius;
  obj.strength = strength;
  return obj;
}

export function createDashGhostSlot() {
  return {
    age: 0, life: 0.22,
    r: 0.32, g: 0.90, b: 1.0,
    x: 0, y: 0, z: 0,
    legYaw: 0, aimYaw: 0,
    pitch: 0, roll: 0,
    stride: 0, speed: 0, reverse: 1,
    air: 0, dash: 1, vertical: 0,
    impact: 0, landing: 0,
    weapon: 1, heavy: null,
    live: true, template: undefined,
    spray: false, launcher: false, recoil: 0, whip: 0,
    combo: 0, swing: -1, range: 1,
    unitId: 'gm',
  };
}

export function resetDashGhost(g, snap, r, gCol, b, unitId, life = 0.22) {
  g.age = 0;
  g.life = life;
  g.r = r;
  g.g = gCol;
  g.b = b;
  g.x = snap.x ?? 0;
  g.y = snap.y ?? 0;
  g.z = snap.z ?? 0;
  g.legYaw = snap.legYaw ?? 0;
  g.aimYaw = snap.aimYaw ?? 0;
  g.pitch = snap.pitch ?? 0;
  g.roll = snap.roll ?? 0;
  g.stride = snap.stride ?? 0;
  g.speed = snap.speed ?? 0;
  g.reverse = snap.reverse ?? 1;
  g.air = snap.air ?? 0;
  g.dash = snap.dash ?? 1;
  g.vertical = snap.vertical ?? 0;
  g.impact = snap.impact ?? 0;
  g.landing = snap.landing ?? 0;
  g.weapon = snap.weapon ?? 1;
  g.heavy = snap.heavy ?? null;
  g.live = !!snap.live;
  g.template = snap.template;
  g.spray = !!snap.spray;
  g.launcher = !!snap.launcher;
  g.recoil = snap.recoil ?? 0;
  g.whip = snap.whip ?? 0;
  g.combo = snap.combo ?? 0;
  g.swing = snap.swing ?? -1;
  g.range = snap.range ?? 1;
  g.unitId = unitId || 'gm';
  return g;
}

export function createFloatingTextSlot() {
  return { x: 0, y: 0, z: 0, text: '', color: '#ffe078', scale: 1.0, age: 0, life: 0.72 };
}

export function resetFloatingText(ft, x, y, z, text, color = '#ffe078', scale = 1.0, life = 0.72) {
  ft.x = x;
  ft.y = y;
  ft.z = z;
  ft.text = text;
  ft.color = color;
  ft.scale = scale;
  ft.age = 0;
  ft.life = life;
  return ft;
}
