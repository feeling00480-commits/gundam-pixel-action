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
