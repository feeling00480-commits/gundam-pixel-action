// Core math, deterministic PRNG, value/fbm noise, and oblique 2.5D projection constants

// Logical camera view span in world units (keeps tactical framing & world coordinates consistent)
export let LOGICAL_W = 640;
export const LOGICAL_H = 360;

// Crisp 2D Pixel-Art offscreen framebuffer (dynamically adapts width & mobile height to match phone/tablet/PC!)
export let FBO_W = 800;
export let FBO_H = 450;

export function setViewportAspect(aspect, targetFboH = FBO_H) {
  const a = clamp(Number.isFinite(aspect) ? aspect : (16 / 9), 1.15, 2.5);
  const nextH = Math.max(270, Math.round(targetFboH / 2) * 2);
  const nextW = Math.max(414, Math.round((nextH * a) / 2) * 2);
  if (nextW === FBO_W && nextH === FBO_H) return false;
  FBO_W = nextW;
  FBO_H = nextH;
  LOGICAL_W = LOGICAL_H * (FBO_W / FBO_H);
  return true;
}

// World arena dimensions (+50% expanded ruined urban district: 1536x1536 -> 2.25x area!)
export const WORLD_W = 1536;
export const WORLD_H = 1536;

// Oblique orthographic camera elevation angle (degrees above horizontal ground)
// Camera looks from (+Y, +Z) toward (-Y, -Z):
//   screenX     =  (X - camX)
//   screenY_up  = -(Y - camY) * SIN_E + Z * COS_E
//   depth_away  = -(Y - camY) * COS_E - Z * SIN_E  (smaller = closer to camera = wins GL_LESS)
export const ELEV_DEG = 39;
export const ELEV_RAD = (ELEV_DEG * Math.PI) / 180;
export const COS_E = Math.cos(ELEV_RAD);
export const SIN_E = Math.sin(ELEV_RAD);
export const DEPTH_SCALE = 1400.0; // maps depth_away safely into [-1, 1]

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function wrapAngle(a) {
  if (!Number.isFinite(a)) return 0;
  const twoPi = Math.PI * 2;
  return (((a + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
}

export function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

export function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2i(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2i(ix, iy);
  const b = hash2i(ix + 1, iy);
  const c = hash2i(ix, iy + 1);
  const d = hash2i(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm2D(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

// Convert screen logical pixel (sx, sy from top-left) to world (x, y) at a given Z plane
export function screenToWorld(sx, sy, camX, camY, zoom = 1.0, zPlane = 0) {
  const cx = (sx - LOGICAL_W * 0.5) / zoom;
  const cyUp = (LOGICAL_H * 0.5 - sy) / zoom;
  const wx = camX + cx;
  const wy = camY + (zPlane * COS_E - cyUp) / SIN_E;
  return { x: wx, y: wy };
}

// Convert world (x, y, z) to screen logical pixel (sx, sy from top-left)
export function worldToScreen(wx, wy, wz, camX, camY, zoom = 1.0) {
  const cx = (wx - camX) * zoom;
  const cyUp = (-(wy - camY) * SIN_E + wz * COS_E) * zoom;
  return {
    x: LOGICAL_W * 0.5 + cx,
    y: LOGICAL_H * 0.5 - cyUp,
  };
}

// Build 3x3 rotation matrix from yaw (around Z), pitch (around local X), roll (around local Y)
// Returns column-major 9-float array
export function buildRot3(yaw, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Rz(yaw) * Rx(pitch) * Ry(roll)
  const r00 = cy * cr - sy * sp * sr;
  const r01 = -sy * cp;
  const r02 = cy * sr + sy * sp * cr;

  const r10 = sy * cr + cy * sp * sr;
  const r11 = cy * cp;
  const r12 = sy * sr - cy * sp * cr;

  const r20 = -cp * sr;
  const r21 = sp;
  const r22 = cp * cr;

  return [
    r00, r10, r20,
    r01, r11, r21,
    r02, r12, r22,
  ];
}

export function transformVec3(rot, vx, vy, vz) {
  return {
    x: rot[0] * vx + rot[3] * vy + rot[6] * vz,
    y: rot[1] * vx + rot[4] * vy + rot[7] * vz,
    z: rot[2] * vx + rot[5] * vy + rot[8] * vz,
  };
}
