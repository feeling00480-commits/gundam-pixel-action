// High-craft WebGL2 480x270 Shared-Depth Pixel Renderer
// Passes (all writing exact physical depth into one shared 24-bit depth buffer):
//   1. Ruined Urban Ground + Flooded Puddles + Dynamic Ripples + Contact Shadows + Scorch Marks
//   2. Instanced Articulated Voxel Stacks (AC Mecha, Ruined Overpass/Buildings, Destructibles)
//   3. GPU-Instanced Directional Grass Sea (~26k blades, Unified Vector Wind/Downwash Field, Kajiya-Kay Rim)
//   4. Shared-Depth Metal Slug Chunky Pixel VFX & Debris Billboards (strict physical depth, zero positive bias)
//   5. Crisp Nearest-Neighbor Blit from 480x270 FBO to viewport

import {
  LOGICAL_W, LOGICAL_H, FBO_W, FBO_H, WORLD_W, WORLD_H,
  COS_E, SIN_E, DEPTH_SCALE,
} from './math.js';
import { createVfxAtlasCanvas, ATLAS_COLS, ATLAS_ROWS } from './fx_atlas.js';

export const MAX_LIGHTS = 16;
export const MAX_WINDS = 12;
export const MAX_RIPPLES = 24;
export const MAX_SHADOWS = 56;
export const MAX_SCORCHES = 36;
export const MAX_PARTICLES = 1600;

function _cmpParticleDepth(a, b) {
  return b._d - a._d;
}

// Shared GLSL snippet: World-locked 4x4 Bayer dithering, soft highlight compression V = m / (1 + 0.68m),
// stepped cloud shadow field, and exact oblique orthographic projection.
const COMMON_GLSL = /* glsl */ `
const float COS_E = ${COS_E.toFixed(6)};
const float SIN_E = ${SIN_E.toFixed(6)};
const float DEPTH_SCALE = ${DEPTH_SCALE.toFixed(1)};

float bayer4x4(vec2 worldPx) {
  int x = int(mod(floor(worldPx.x), 4.0));
  int y = int(mod(floor(worldPx.y), 4.0));
  int idx = y * 4 + x;
  const float m[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0;
}

// Soft highlight compression from @BeyondTheBoxCN: V = m / (1 + 0.68m)
// Preserves warm honey-gold / sunset saturation instead of clipping to chalky white
vec3 softCompressLight(vec3 m) {
  float mag = max(m.r, max(m.g, m.b));
  if (mag <= 0.0001) return vec3(0.0);
  float v = mag / (1.0 + 0.68 * mag);
  return m * (v / mag);
}

// Stepped drifting overcast cloud shadows across the ruined city
float cloudShadow(vec2 wxy, float time) {
  vec2 p = wxy * 0.0042 + vec2(time * 0.032, time * 0.017);
  float s1 = sin(p.x * 2.1 + cos(p.y * 1.7)) * 0.5 + 0.5;
  float s2 = sin(p.x * 4.3 - p.y * 3.1 + 1.4) * 0.5 + 0.5;
  float c = s1 * 0.65 + s2 * 0.35;
  // Crisp stepped shadow edge (with world-locked Bayer transition)
  float b = bayer4x4(wxy * 0.5);
  return smoothstep(0.46, 0.54, c + (b - 0.5) * 0.07);
}

vec4 projectOblique(vec3 wpos, vec2 cam, float zoom, vec2 res) {
  float sx = (wpos.x - cam.x) * zoom;
  float sy = (-(wpos.y - cam.y) * SIN_E + wpos.z * COS_E) * zoom;
  float depthAway = (-(wpos.y - cam.y) * COS_E - wpos.z * SIN_E) / DEPTH_SCALE;
  return vec4(
    sx / (res.x * 0.5),
    sy / (res.y * 0.5),
    clamp(depthAway, -0.999, 0.999),
    1.0
  );
}
`;

// ======================== 1. GROUND & FLOODED PUDDLES SHADER ========================
const GROUND_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
${COMMON_GLSL}

layout(location = 0) in vec2 aPos; // 0..WORLD_W, 0..WORLD_H

uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uRes;
uniform int uSpaceMode;
uniform int uSpaceFlip;

out vec2 vWorldXY;
out vec2 vUv;
out vec2 vScreenUv;

void main() {
  vUv = aPos / vec2(${WORLD_W.toFixed(1)}, ${WORLD_H.toFixed(1)});
  if (uSpaceMode == 1) {
    vec2 ndc = vUv * 2.0 - 1.0;
    vScreenUv = vUv;
    float sx = ndc.x * (uRes.x * 0.5);
    float sy = ndc.y * (uRes.y * 0.5);
    vWorldXY = vec2(uCam.x + sx / max(0.25, uZoom), uCam.y - sy / (max(0.25, uZoom) * SIN_E));
    gl_Position = vec4(ndc, 0.996, 1.0);
  } else {
    vWorldXY = aPos;
    vScreenUv = vUv;
    gl_Position = projectOblique(vec3(aPos.x, aPos.y, 0.0), uCam, uZoom, uRes);
  }
}
`;

const GROUND_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
${COMMON_GLSL}

in vec2 vWorldXY;
in vec2 vUv;
in vec2 vScreenUv;

uniform sampler2D uMapAlbedo;  // RGB albedo, A = concrete wear / height hint
uniform sampler2D uMapMasks;   // R = waterMask, G = grassMask, B = waterEdgeFoam, A = roadMask
uniform float uTime;
uniform vec2 uCam;
uniform int uSpaceMode;
uniform int uSpaceFlip;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbColor;
uniform vec3 uShadowTint;

uniform int uLightCount;
uniform vec4 uLightPosRad[${MAX_LIGHTS}];   // xyz = pos, w = radius
uniform vec4 uLightColInt[${MAX_LIGHTS}];   // rgb = color, w = intensity

uniform int uRippleCount;
uniform vec4 uRipples[${MAX_RIPPLES}];      // xy = pos, z = age (0..1), w = maxRadius

uniform int uShadowCount;
uniform vec4 uShadows[${MAX_SHADOWS}];      // xy = pos, z = radius, w = altitude

uniform int uScorchCount;
uniform vec4 uScorches[${MAX_SCORCHES}];    // xy = pos, z = radius, w = strength

uniform vec4 uMechDownwash;                 // xy = mech pos, z = altitude, w = downwash strength

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 fragGbuf;

float spaceHash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 wxy = floor(vWorldXY);
  float bayer = bayer4x4(gl_FragCoord.xy);

  // ============ DEEP SPACE A BAOA QU FORTRESS & STARFIELD BACKDROP ============
  if (uSpaceMode == 1) {
    vec2 px = floor(gl_FragCoord.xy);
    // 1. Deep cosmos obsidian-indigo gradient + distant A Baoa Qu amber/violet nebula bands
    float ny = vScreenUv.y;
    vec3 col = mix(vec3(0.022, 0.032, 0.068), vec3(0.048, 0.056, 0.115), clamp(ny * 1.15 + (bayer - 0.5) * 0.08, 0.0, 1.0));
    vec2 np = px * 0.0085 + uCam * 0.00055;
    float neb1 = sin(np.x * 1.6 + cos(np.y * 1.9 + 0.6)) * 0.5 + 0.5;
    float neb2 = sin(np.x * 3.1 - np.y * 2.4 + 2.1) * 0.5 + 0.5;
    float neb = clamp(neb1 * 0.62 + neb2 * 0.38, 0.0, 1.0);
    float nebStep = step(bayer * 0.55 + 0.34, neb);
    vec3 nebTint = mix(vec3(0.07, 0.10, 0.20), vec3(0.16, 0.09, 0.14), smoothstep(0.3, 0.85, vScreenUv.x));
    col = mix(col, nebTint, nebStep * 0.52);

    // 2. Distant A Baoa Qu Asteroid Fortress silhouette (early bounding-box guard skips trig on ~90% of pixels!)
    vec2 fUv = vScreenUv + (uCam - vec2(768.0, 768.0)) * vec2(-0.000045, 0.000045);
    if (uSpaceFlip == 1) fUv.y = 1.0 - fUv.y;
    vec2 fRel = (fUv - vec2(0.76, 0.82)) / vec2(0.28, 0.18);
    float fR2 = dot(fRel, fRel);
    float fDist = 2.0;
    if (fR2 < 1.85) {
      float fAng = atan(fRel.y, fRel.x);
      float fJag = 0.86 + 0.14 * sin(fAng * 5.0 + 1.2) + 0.08 * cos(fAng * 11.0 - 0.5);
      fDist = sqrt(fR2) / fJag;
      if (fDist < 1.0) {
        float fShade = step(bayer * 0.45 + 0.25, 0.45 - fRel.x * 0.35 + fRel.y * 0.25);
        col = mix(vec3(0.045, 0.052, 0.080), vec3(0.105, 0.102, 0.132), fShade);
        // Soft calm A Baoa Qu fortress bunker lights (fast ALU hash, zero sin() per pixel!)
        float fHash = spaceHash21(floor(px * 0.35));
        if (fHash > 0.988) {
          float blink = 0.82 + 0.18 * sin(uTime * 1.3 + fHash * 90.0);
          col = mix(col, vec3(0.68, 0.56, 0.34) * blink, 0.65);
        } else if (fHash > 0.984 && sin(uTime * 1.9 + fHash * 140.0) > 0.94) {
          col = mix(col, vec3(0.72, 0.38, 0.52), 0.45);
        }
      } else if (fDist < 1.18) {
        float rim = (1.18 - fDist) / 0.18;
        col += vec3(0.07, 0.05, 0.04) * step(bayer, rim * 0.55);
      }
    }

    // 3. 3-Layer Parallax Pixel Starfield (fast ALU-only hash — ~4x faster on mobile GPUs!)
    if (fDist >= 1.0) {
      for (int L = 0; L < 3; L++) {
        float par = (L == 0) ? 0.06 : ((L == 1) ? 0.14 : 0.26);
        vec2 sp = floor(px + uCam * vec2(par, -par * SIN_E)) + vec2(float(L) * 19.1, float(L) * 31.7);
        float h = spaceHash21(sp);
        float thresh = (L == 0) ? 0.99856 : ((L == 1) ? 0.99916 : 0.99955);
        if (h > thresh) {
          float tw = 0.86 + 0.14 * sin(uTime * (0.65 + float(L) * 0.35) + h * 180.0);
          vec3 sCol = (fract(h * 17.3) > 0.72) ? vec3(0.88, 0.78, 0.62)
                    : ((fract(h * 29.1) > 0.55) ? vec3(0.64, 0.78, 0.90) : vec3(0.82, 0.85, 0.90));
          col = max(col, sCol * tw * (0.38 + float(L) * 0.14));
        }
      }
    }

    // 4. Faint World-Locked Zero-G Tactical Sector Grid (critical for spatial motion feel in Zero-G!)
    vec2 gMod = mod(abs(wxy), 128.0);
    float onGrid = max(step(gMod.x, 1.2), step(gMod.y, 1.2));
    float nearCross = step(min(gMod.x, 128.0 - gMod.x), 4.5) * step(min(gMod.y, 128.0 - gMod.y), 4.5);
    float inArena = step(140.0, vWorldXY.x) * step(vWorldXY.x, ${WORLD_W.toFixed(1)} - 140.0)
                  * step(140.0, vWorldXY.y) * step(vWorldXY.y, ${WORLD_H.toFixed(1)} - 140.0);
    col += vec3(0.06, 0.14, 0.22) * onGrid * (0.28 + nearCross * 0.55) * (0.35 + 0.65 * inArena);

    // Arena perimeter warning dashed border line in Space
    float edgeX = min(abs(vWorldXY.x - 165.0), abs(vWorldXY.x - (${WORLD_W.toFixed(1)} - 165.0)));
    float edgeY = min(abs(vWorldXY.y - 165.0), abs(vWorldXY.y - (${WORLD_H.toFixed(1)} - 165.0)));
    if ((edgeX < 2.2 || edgeY < 2.2) && vWorldXY.x >= 162.0 && vWorldXY.x <= ${WORLD_W.toFixed(1)} - 162.0 && vWorldXY.y >= 162.0 && vWorldXY.y <= ${WORLD_H.toFixed(1)} - 162.0) {
      float dash = step(0.5, fract((vWorldXY.x + vWorldXY.y) * 0.04 + uTime * 0.4));
      col = mix(col, vec3(0.85, 0.34, 0.28), dash * 0.72);
    }

    // 5. Fast capped dynamic point-light dust glow in Space (4 brightest lights; 3D models still get full lighting!)
    vec3 dynLight = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      if (i >= uLightCount) break;
      vec3 lpos = uLightPosRad[i].xyz;
      float lrad = uLightPosRad[i].w * 1.35;
      vec2 dl = vWorldXY - lpos.xy;
      float d2 = dot(dl, dl);
      if (d2 < lrad * lrad) {
        float att = 1.0 - sqrt(d2) / lrad;
        dynLight += uLightColInt[i].rgb * (att * att * uLightColInt[i].w);
      }
    }
    col += softCompressLight(dynLight) * 0.24;
    fragColor = vec4(col, 1.0);
    fragGbuf = vec4(0.5, 0.5, 0.0, 0.0);
    return;
  }

  vec4 mapC = texture(uMapAlbedo, vUv);
  vec4 masks = texture(uMapMasks, vUv);

  float waterMask = masks.r;
  float waterEdge = masks.b;
  bayer = bayer4x4(wxy);

  // Base surface color (cracked asphalt, concrete plaza, rubble)
  vec3 col = mapC.rgb;

  // Apply persistent explosion scorch marks on non-water ground
  if (waterMask < 0.5) {
    float scorch = 0.0;
    for (int i = 0; i < ${MAX_SCORCHES}; i++) {
      if (i >= uScorchCount) break;
      vec4 sc = uScorches[i];
      vec2 ds = vWorldXY - sc.xy;
      float sr = max(1.0, sc.z);
      float d2 = dot(ds, ds);
      if (d2 < sr * sr) {
        float d = sqrt(d2) / sr;
        float n = fract(sin(dot(floor(wxy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        float s = (1.0 - d) * sc.w * (0.75 + 0.45 * n);
        scorch = max(scorch, s);
      }
    }
    float ditheredScorch = step(bayer, clamp(scorch, 0.0, 0.92));
    col = mix(col, vec3(0.08, 0.08, 0.095), ditheredScorch * 0.72);
  }

  // Cloud shadow & directional sunset illumination
  float cShad = cloudShadow(wxy, uTime);
  float sunFactor = mix(0.36, 1.0, cShad);

  // Contact / cast shadows from mech, drones, buildings
  float objShadow = 0.0;
  for (int i = 0; i < ${MAX_SHADOWS}; i++) {
    if (i >= uShadowCount) break;
    vec4 sh = uShadows[i];
    // Cast shadow offset opposite to golden sunset direction
    vec2 castCenter = sh.xy - uSunDir.xy * (sh.w * 0.55);
    vec2 rel = (vWorldXY - castCenter) / vec2(sh.z, sh.z * 0.72);
    float d2 = dot(rel, rel);
    if (d2 < 1.0) {
      float fall = 1.0 - d2;
      objShadow = max(objShadow, fall * (0.78 - min(0.38, sh.w * 0.004)));
    }
  }
  float objShadStep = step(bayer * 0.55 + 0.15, objShadow);
  sunFactor *= (1.0 - objShadStep * 0.58);

  // Dynamic point lights (explosions, muzzle flash, thruster glow, missiles)
  vec3 dynLight = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec3 lpos = uLightPosRad[i].xyz;
    float lrad = uLightPosRad[i].w;
    vec3 dl = vec3(vWorldXY, 0.0) - lpos;
    float d2 = dot(dl, dl);
    if (d2 < lrad * lrad) {
      float att = 1.0 - sqrt(d2) / lrad;
      att = att * att * uLightColInt[i].w;
      dynLight += uLightColInt[i].rgb * att;
    }
  }
  vec3 compLight = softCompressLight(dynLight);

  if (waterMask > 0.5) {
    // ============ FLOODED URBAN PUDDLE (strictly inside waterMask) ============
    // Deep reflective slate-teal urban puddle reflecting overcast sky & golden sunset horizon
    float ditherGrad = clamp((vUv.y - 0.32) * 1.5 + (bayer - 0.5) * 0.14, 0.0, 1.0);
    vec3 skyCold = vec3(0.10, 0.15, 0.20);
    vec3 skyWarm = vec3(0.24, 0.21, 0.19);
    vec3 waterCol = mix(skyCold, skyWarm, ditherGrad * cShad * 0.85);
    // Fine 1-2px horizontal micro-ripples & subtle golden sunset specular glints
    float micro = fract(sin(dot(floor(wxy * vec2(0.25, 1.0) + vec2(uTime * 1.4, 0.0)), vec2(12.9898, 78.233))) * 43758.5453);
    float glint = step(0.94, micro) * cShad * step(0.35, bayer);
    waterCol = mix(waterCol, uSunColor * 0.72, glint * 0.55);

    // Overlapping concentric water ripples from footsteps, QB, missiles, explosions
    float waveSum = 0.0;
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      if (i >= uRippleCount) break;
      vec4 rp = uRipples[i];
      vec2 dr = vWorldXY - rp.xy;
      float maxR = rp.w + 3.0;
      float d2 = dot(dr, dr);
      if (d2 < maxR * maxR) {
        float dist = sqrt(d2);
        float curR = rp.z * rp.w;
        float band = abs(dist - curR);
        float fade = (1.0 - rp.z);
        if (band < 2.2 && fade > 0.02) {
          waveSum += (1.0 - band / 2.2) * fade;
        }
        // Secondary inner concentric ring
        float curR2 = max(0.0, (rp.z - 0.18) * rp.w * 0.85);
        float band2 = abs(dist - curR2);
        if (rp.z > 0.18 && band2 < 1.6) {
          waveSum += (1.0 - band2 / 1.6) * fade * 0.65;
        }
      }
    }

    // Continuous twin-vortex downwash ripples when mech hovers/boosts over water!
    if (uMechDownwash.w > 0.05) {
      vec2 dm = vWorldXY - uMechDownwash.xy;
      float dm2 = dot(dm, dm);
      if (dm2 < 2704.0) {
        float dMech = sqrt(dm2);
        float fall = (1.0 - dMech / 52.0) * uMechDownwash.w;
        float rings = sin(dMech * 0.62 - uTime * 14.0) * 0.5 + 0.5;
        float dual = sin(dMech * 0.38 - uTime * 10.5 + 1.5) * 0.5 + 0.5;
        waveSum += step(0.68, rings * 0.65 + dual * 0.35) * fall * 1.15;
      }
    }

    // Shoreline white-cyan foam + ripple crests
    float crest = step(bayer * 0.45 + 0.25, waveSum);
    float foam = step(0.45, waterEdge) * (0.45 + 0.55 * step(0.35, waveSum));
    vec3 rippleCol = mix(vec3(0.56, 0.78, 0.84), vec3(0.95, 0.88, 0.74), cShad * 0.55);
    waterCol = mix(waterCol, rippleCol, clamp(crest * 0.82 + foam * 0.45, 0.0, 0.92));

    // Dynamic firelight reflection on water (amplified warm honey-gold shimmer!)
    float fireSparkle = 0.7 + 0.55 * step(bayer, 0.45 + micro * 0.4);
    waterCol += compLight * vec3(1.15, 0.92, 0.65) * fireSparkle * 0.95;

    // Darken under cast shadows
    waterCol *= (1.0 - objShadStep * 0.38);
    fragColor = vec4(waterCol, 1.0);
    fragGbuf = vec4(0.5, 0.5, 0.0, 0.0);
  } else {
    // ============ CRACKED ASPHALT & RUINED CONCRETE ============
    vec3 lit = col * (uAmbColor + uSunColor * sunFactor * 0.88);
    // Cold slate overcast shadow shift
    lit = mix(lit * uShadowTint, lit, sunFactor);

    // Apply soft-compressed dynamic firelight with world-locked Bayer dithering
    float ditherLight = step(bayer, clamp(length(compLight) * 0.95, 0.0, 1.0));
    vec3 fireContrib = compLight * mix(0.65, 1.15, ditherLight);
    lit += col * fireContrib * 1.35 + fireContrib * 0.22;

    // Quantized subtle pixel tonal cohesion
    lit = floor(lit * 42.0 + bayer * 0.65) / 42.0;
    fragColor = vec4(lit, 1.0);
    fragGbuf = vec4(0.5, 0.5, 0.0, 0.0);
  }
}
`;

// ======================== 2. INSTANCED ARTICULATED VOXEL SHADER ========================
// Renders unit voxel cubes (1x1x1 world px) with baked smooth normals, AO, material IDs,
// and live 2D Slice Explode View (uExplode > 0 vertically separates every Z slice!).
const VOXEL_VS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

layout(location = 0) in vec3 aCubePos;    // -0.5..+0.5 cube vertex
layout(location = 1) in vec3 aCubeNorm;   // face normal

// Per-instance attributes (12 floats = 3 vec4s)
layout(location = 2) in vec4 iPosSlice;   // xyz = local voxel pos, w = localSliceZ
layout(location = 3) in vec4 iNormMat;    // xyz = baked smooth normal, w = matId
layout(location = 4) in vec4 iColAo;      // rgb = base color, w = baked AO

uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uRes;

uniform vec3 uObjPos;
uniform mat3 uObjRot;
uniform float uVoxelSize;
uniform float uExplode;     // 0 = solid, >0 = 2.15x vertical slice reveal!

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;
out float vMatId;
out float vAo;

void main() {
  // Expand local Z slice separation when Explode Slice View is active
  vec3 localCenter = iPosSlice.xyz;
  localCenter.z += iPosSlice.w * uExplode;

  // Slightly oversize cube (1.06) to guarantee zero subpixel cracks at oblique rotation angles
  float boxScale = uVoxelSize * 1.06;
  vec3 localPt = localCenter + aCubePos * boxScale;

  // Rotate around part pivot
  vec3 worldPos = uObjPos + uObjRot * localPt;
  vWorldPos = worldPos;

  // Blend baked beveled voxel normal with cube face normal for crisp pixel bevels
  vec3 blendedN = normalize(mix(iNormMat.xyz, aCubeNorm, 0.35));
  vNormal = normalize(uObjRot * blendedN);

  vColor = iColAo.rgb;
  vMatId = iNormMat.w;
  vAo = iColAo.w;

  gl_Position = projectOblique(worldPos, uCam, uZoom, uRes);
}
`;

const VOXEL_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in float vMatId;
in float vAo;

uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbColor;
uniform vec3 uShadowTint;
uniform float uHitFlash;

uniform int uLightCount;
uniform vec4 uLightPosRad[${MAX_LIGHTS}];
uniform vec4 uLightColInt[${MAX_LIGHTS}];

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 fragGbuf;

void main() {
  vec2 wpx = floor(vec2(vWorldPos.x, vWorldPos.y - vWorldPos.z * 0.6));
  float bayer = bayer4x4(wpx);
  int mat = int(vMatId + 0.5);

  // Emissive visors, thruster cores, plasma blades ignore shadow dimming
  if (mat == 5 || mat == 6) {
    float pulse = 0.92 + 0.14 * sin(uTime * 10.0);
    vec3 em = vColor * (1.45 * pulse);
    em = mix(em, vec3(1.0, 0.98, 0.92), uHitFlash);
    fragColor = vec4(em, 1.0);
    fragGbuf = vec4(0.5, 0.5, 0.01, 0.35);
    return;
  }

  vec3 N = normalize(vNormal);
  vec3 V = normalize(vec3(0.0, COS_E, SIN_E)); // camera view vector

  float cShad = cloudShadow(vWorldPos.xy, uTime);
  float ndl = max(0.0, dot(N, uSunDir));

  // Quantized cel-shading steps with world-locked Bayer dithering for crisp pixel-art shading
  float ditheredNdl = ndl + (bayer - 0.5) * 0.11;
  float cel = 0.0;
  if (ditheredNdl > 0.68) cel = 1.0;
  else if (ditheredNdl > 0.34) cel = 0.68;
  else if (ditheredNdl > 0.10) cel = 0.35;
  else cel = 0.08;

  cel *= mix(0.45, 1.0, cShad);

  // Material-separated specular & rim highlights
  vec3 H = normalize(uSunDir + V);
  float ndh = max(0.0, dot(N, H));
  float spec = 0.0;
  float rim = pow(1.0 - max(0.0, dot(N, V)), 2.4);

  if (mat == 1) {
    // Gunmetal / machined steel: sharp high specular glint
    spec = step(0.76, ndh + (bayer - 0.5) * 0.08) * 0.55 * mix(0.4, 1.0, cShad);
  } else if (mat == 4) {
    // Cockpit / shattered glass: crisp golden-cyan reflection
    spec = step(0.65, ndh) * 0.78;
  } else if (mat == 0) {
    // Matte military AC armor: subtle warm golden sunset edge rim
    spec = step(0.84, ndh) * 0.22 * mix(0.3, 1.0, cShad);
  }

  // Warm golden rim on sun-facing edges + cold overcast sky fill from top
  float skyFill = 0.55 + 0.45 * max(0.0, N.z);
  vec3 ambient = uAmbColor * skyFill * vAo;
  vec3 direct = uSunColor * cel * (0.45 + 0.55 * vAo);
  vec3 rimCol = uSunColor * step(0.55, rim * max(0.0, dot(N, uSunDir) + 0.35)) * 0.28 * cShad;

  // Dynamic point lights with soft compression V = m / (1 + 0.68m)
  vec3 dynAcc = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec3 lpos = uLightPosRad[i].xyz;
    float lrad = uLightPosRad[i].w;
    vec3 toL = lpos - vWorldPos;
    float d2 = dot(toL, toL);
    if (d2 < lrad * lrad) {
      float d = sqrt(d2);
      float att = 1.0 - d / lrad;
      float lnd = max(0.22, dot(N, toL / max(0.001, d)));
      dynAcc += uLightColInt[i].rgb * (att * att * uLightColInt[i].w * lnd);
    }
  }
  vec3 compLight = softCompressLight(dynAcc);

  vec3 col = vColor * (ambient + direct) + uSunColor * spec + rimCol;
  col = mix(col * uShadowTint, col, clamp(cel + 0.28, 0.0, 1.0));
  col += vColor * compLight * 1.15 + compLight * (mat == 1 ? 0.35 : 0.16);

  // Subtle dark cavity accent on low AO creases + crisp mechanical bevel highlight
  if (vAo < 0.50) col *= 0.78;
  else if (vAo > 0.94 && cel > 0.6) col *= 1.07;

  // White-gold hit flash when enemy/prop takes impact
  col = mix(col, vec3(1.0, 0.94, 0.78), uHitFlash);

  fragColor = vec4(col, 1.0);
  fragGbuf = vec4(N.x * 0.5 + 0.5, N.y * 0.5 + 0.5, 0.01, 0.35);
}
`;

// ======================== 2B. SCULTA CAD -> 2D ARCADE PIXEL-ART SPRITE PASS (MRT PART-ID + 4-BAND HARD CEL + 3D LIGHTING) ========================
const MESH_VS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aColMat; // rgb = sRGB color, w = matCode (0=armor, 1=metal, 2=emissive, 4=glass)
layout(location = 3) in float aPartId; // 1..240 unique sub-part ID for crisp 1px black pixel-art lineart!

uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uRes;
uniform vec3 uObjPos;
uniform mat3 uObjRot;
uniform float uMeshScale;

out vec3 vNormal;
out vec3 vColor;
out float vMat;
out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vLocalNorm;
flat out float vPartId;

void main() {
  vec3 scaledLocal = aPos * uMeshScale;
  vec3 worldPos = uObjPos + uObjRot * scaledLocal;
  vWorldPos = worldPos;
  vLocalPos = scaledLocal;
  vLocalNorm = aNorm;
  vNormal = normalize(uObjRot * aNorm);
  vColor = aColMat.rgb;
  vMat = aColMat.w;
  vPartId = aPartId;
  gl_Position = projectOblique(worldPos, uCam, uZoom, uRes);
}
`;

const MESH_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

in vec3 vNormal;
in vec3 vColor;
in float vMat;
in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vLocalNorm;
flat in float vPartId;

uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbColor;
uniform vec3 uShadowTint;
uniform float uHitFlash;

uniform int uLightCount;
uniform vec4 uLightPosRad[${MAX_LIGHTS}];
uniform vec4 uLightColInt[${MAX_LIGHTS}];

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 fragGbuf;

float microHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  int mat = int(vMat + 0.5);
  float bayer = bayer4x4(gl_FragCoord.xy);
  vec3 N = normalize(vNormal);

  // Emissive mono-eyes, GM cyan visors, Gouf orange cockpit vents & glowing blades:
  // Write G-Buffer alpha = 0.65 so 1px dark ink outlines NEVER eat into glowing eyes/visors!
  if (mat == 2) {
    float pulse = 0.94 + 0.10 * sin(uTime * 10.0);
    vec3 em = vColor * (1.28 * pulse);
    em = mix(em, vec3(1.0, 0.98, 0.92), uHitFlash);
    fragColor = vec4(em, 1.0);
    fragGbuf = vec4(N.x * 0.5 + 0.5, N.y * 0.5 + 0.5, vPartId / 255.0, 0.65);
    return;
  }

  vec3 V = normalize(vec3(0.0, COS_E, SIN_E));
  float cShad = cloudShadow(vWorldPos.xy, uTime);
  float ndl = max(0.0, dot(N, uSunDir));

  // Hard-edged 4-band Japanese arcade / SRW / Metal Slug pixel-art cel shading!
  // Uses narrow 4x4 Bayer dithering strictly along shadow borders (like reference GM/Zaku/Gouf sprites)
  // while keeping armor fills clean, deep, rich, and NEVER bleached into pale beige!
  float dNdl = ndl * mix(0.68, 1.0, cShad) + (bayer - 0.5) * 0.095;
  vec3 sunTint = normalize(uSunColor + vec3(0.001)) * 1.68; // preserves sunset warmth / moonlight cool without overexposing!

  vec3 shadeMult;
  float celBand;
  if (dNdl > 0.68) {
    // Band 4: Crisp sunlit armor highlight
    shadeMult = mix(vec3(1.16), sunTint * 0.72 + vec3(0.44), 0.30);
    celBand = 1.0;
  } else if (dNdl > 0.34) {
    // Band 3: Pure, true deep military base color
    shadeMult = mix(vec3(0.95), sunTint * 0.56 + vec3(0.40), 0.16);
    celBand = 0.7;
  } else if (dNdl > 0.10) {
    // Band 2: Cool-shifted heavy shadow
    shadeMult = mix(vec3(0.66), uShadowTint * 0.78, 0.52);
    celBand = 0.35;
  } else {
    // Band 1: Deep core shadow (crisp cool dark slate)
    shadeMult = mix(vec3(0.44), uShadowTint * 0.58, 0.72);
    celBand = 0.12;
  }

  vec3 baseCol = vColor;

  // Purposeful ultra-sparse arcade sprite micro-accents on matte armor (ZERO random static noise!):
  // Tiny occasional dark rivet pixel + rare warm rust/orange stencil tick like reference Gouf/Zaku/GM!
  if (mat == 0) {
    vec3 an = abs(normalize(vLocalNorm));
    vec2 triUv = (an.x >= an.y && an.x >= an.z) ? vLocalPos.yz :
                 (an.y >= an.x && an.y >= an.z) ? vLocalPos.xz : vLocalPos.xy;
    vec2 cell = floor(triUv * 1.15);
    float hAcc = microHash(vec3(cell, vPartId));
    if (hAcc > 0.986 && celBand > 0.3) {
      // Sparse 1px dark mechanical rivet
      baseCol *= 0.62;
    } else if (hAcc < 0.011 && celBand > 0.3 && (vColor.b > 0.42 || vColor.g > 0.42)) {
      // Sparse tiny orange-rust stencil/weathering accent on steel-blue/olive armor
      baseCol = mix(baseCol, vec3(0.74, 0.42, 0.22), 0.72);
    }
  }

  // Crisp metallic specular glint on gunmetal/steel & subtle edge glint on armor
  vec3 H = normalize(uSunDir + V);
  float ndh = max(0.0, dot(N, H));
  vec3 specCol = vec3(0.0);
  if (mat == 1) {
    // Dark charcoal gunmetal stays deep iron with a razor-sharp metallic pixel gleam!
    float glint = step(0.75, ndh + (bayer - 0.5) * 0.06) * mix(0.45, 1.0, cShad);
    specCol = vec3(0.32, 0.35, 0.39) * glint;
  } else if (mat == 4) {
    specCol = vec3(0.55, 0.68, 0.74) * step(0.62, ndh);
  } else {
    float rimGlint = step(0.86, ndh) * mix(0.35, 1.0, cShad);
    specCol = (baseCol * 0.22 + vec3(0.10)) * rimGlint;
  }

  // Live 3D dynamic lighting (explosions, muzzle flashes, burning wreck firelight!)
  vec3 dynAcc = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec3 lpos = uLightPosRad[i].xyz;
    float lrad = uLightPosRad[i].w;
    vec3 toL = lpos - vWorldPos;
    float d2 = dot(toL, toL);
    if (d2 < lrad * lrad) {
      float d = sqrt(d2);
      float att = 1.0 - d / lrad;
      float lnd = max(0.28, dot(N, toL / max(0.001, d)));
      dynAcc += uLightColInt[i].rgb * (att * att * uLightColInt[i].w * lnd);
    }
  }
  vec3 compLight = softCompressLight(dynAcc);

  vec3 col = baseCol * shadeMult + specCol;
  // Subtle warm sunset rim on sun-facing grazing silhouette edges
  float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8);
  col += (baseCol * 0.20 + sunTint * 0.12) * step(0.62, rim * max(0.0, dot(N, uSunDir) + 0.30)) * cShad;
  // Add dynamic 3D explosion / firelight illumination
  col += baseCol * compLight * 1.15 + compLight * (mat == 1 ? 0.30 : 0.14);

  // Clean 18-level arcade pixel palette snap (crisp pure pixel clusters, zero noisy speckle!)
  col = floor(clamp(col, 0.0, 1.0) * 18.0 + 0.5) / 18.0;
  col = mix(col, vec3(1.0, 0.94, 0.78), uHitFlash);

  fragColor = vec4(col, 1.0);
  fragGbuf = vec4(N.x * 0.5 + 0.5, N.y * 0.5 + 0.5, vPartId / 255.0, 1.0);
}
`;

// ======================== 2C. SKINNED & TEXTURED HERO GLB PASS (MRT 1PX INK + UNIFIED GUNPLA DETAIL + 3D LIGHTING) ========================
const TEX_MESH_VS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aPartId;
layout(location = 4) in vec4 aJoints;
layout(location = 5) in vec4 aWeights;

uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uRes;
uniform vec3 uObjPos;
uniform mat3 uObjRot;
uniform int uSkinned;
uniform mat3 uShinRot;
uniform mat4 uJoints[56];
uniform vec3 uNormOff;
uniform float uNormScale;

out vec3 vNormal;
out vec2 vUv;
out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vLocalNorm;
flat out float vPartId;

void main() {
  vec3 localZup;
  vec3 localNZup;
  if (uSkinned == 1) {
    mat4 sm = uJoints[min(int(aJoints.x), 55)] * aWeights.x
            + uJoints[min(int(aJoints.y), 55)] * aWeights.y
            + uJoints[min(int(aJoints.z), 55)] * aWeights.z
            + uJoints[min(int(aJoints.w), 55)] * aWeights.w;
    vec3 gp = (sm * vec4(aPos, 1.0)).xyz;
    vec3 gn = normalize(mat3(sm) * aNorm);
    vec3 np = (gp + uNormOff) * uNormScale;
    localZup = vec3(np.x, np.z, np.y);
    localNZup = normalize(vec3(gn.x, gn.z, gn.y));
  } else {
    localZup = aPos * uNormScale;
    localNZup = normalize(aNorm);
  }
  vec3 worldPos = uObjPos + uObjRot * localZup;
  vWorldPos = worldPos;
  vLocalPos = localZup;
  vLocalNorm = localNZup;
  vNormal = normalize(uObjRot * localNZup);
  if (uSkinned == 2 && aWeights.y > 0.0) {
    vec3 knee = uObjPos + uObjRot * uNormOff;
    worldPos = mix(worldPos, knee + uShinRot * (localZup-uNormOff), aWeights.y);
    vWorldPos = worldPos;
    vNormal = normalize(mix(vNormal, uShinRot*localNZup, aWeights.y));
  }
  vUv = aUv;
  vPartId = aPartId;
  gl_Position = projectOblique(worldPos, uCam, uZoom, uRes);
}
`;

const TEX_MESH_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

in vec3 vNormal;
in vec2 vUv;
in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vLocalNorm;
flat in float vPartId;

uniform sampler2D uTex;
uniform sampler2D uEmTex;
uniform vec4 uBaseColor;
uniform int uGmShield;
uniform int uIronGun;
uniform vec4 uRigTint; // rgb = inspection tint, a = blend amount (0 in gameplay, 0.72 in Hangar Rig-Check!)
uniform int uForceEmissive;
uniform float uDetailLevel; // 0.0 for richly painted -Ren models, 0.75..0.95 for flat-shaded models to unify detail density!

uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbColor;
uniform vec3 uShadowTint;
uniform float uHitFlash;

uniform int uLightCount;
uniform vec4 uLightPosRad[${MAX_LIGHTS}];
uniform vec4 uLightColInt[${MAX_LIGHTS}];

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 fragGbuf;

float detHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec4 tc = texture(uTex, vUv) * uBaseColor;
  if (tc.a < 0.25) discard;
  vec3 emSample = texture(uEmTex, vUv).rgb;
  vec3 N = normalize(vNormal);
  float bayer = bayer4x4(gl_FragCoord.xy);

  // Bayer-dithered 3D pixel afterimage dissolve (negative alpha on uRigTint; zero conflict with positive Hangar Rig-Check)
  if (uRigTint.a < -0.01) {
    float ghostAlpha = clamp(-uRigTint.a, 0.0, 1.0);
    if (bayer > ghostAlpha) discard;
    vec3 ghostCol = mix(tc.rgb, uRigTint.rgb, 0.72) * (0.85 + 0.35 * ghostAlpha);
    fragColor = vec4(clamp(ghostCol, 0.0, 1.0), 1.0);
    fragGbuf = vec4(0.5, 0.5, 0.0, 0.0);
    return;
  }

  // Detect emissive mono-eyes, visors, beam sabers, glowing Heat Hawk edges & Gouf orange cockpit vents!
  float maxC = max(tc.r, max(tc.g, tc.b));
  float minC = min(tc.r, min(tc.g, tc.b));
  bool isEm = (uForceEmissive == 1)
           || (length(emSample) > 0.22)
           || (maxC > 0.86 && (maxC - minC) > 0.56 && tc.r > 0.80);

  if (isEm) {
    float pulse = 0.94 + 0.10 * sin(uTime * 10.0);
    vec3 em = clamp(max(tc.rgb, emSample) * (1.28 * pulse), 0.0, 1.0);
    em = mix(em, vec3(1.0, 0.98, 0.92), uHitFlash);
    fragColor = vec4(em, 1.0);
    fragGbuf = vec4(N.x * 0.5 + 0.5, N.y * 0.5 + 0.5, vPartId / 255.0, 0.65);
    return;
  }

  vec3 baseCol = tc.rgb;
  if (uIronGun == 1) {
    // Same sRGB steel palette as the bazooka. Retain the engraved texture.
    float value = dot(baseCol,vec3(.30,.59,.11));
    vec3 paint = vec3(.16,.18,.21);
    if (vPartId == 50.0 || vPartId == 55.0 || vPartId == 58.0)
      paint = vec3(.26,.29,.33);
    if (vPartId == 57.0 && vLocalPos.y > 19.9)
      paint = vec3(.58,.62,.66);
    baseCol = mix(vec3(.05,.06,.07),paint,clamp(value/.19,0.,1.));
  }
  if (uGmShield == 1) {
    // Keep the original engraved seams and fasteners under the GM field paint.
    float value = dot(baseCol, vec3(.30,.59,.11));
    vec3 paint = vLocalPos.y > 4.0 ? vec3(.93,.42,.17) : vec3(.90,.84,.70);
    if (vPartId > 74.5 || vLocalPos.x < .6) paint = vec3(.26,.27,.26);
    baseCol = paint * (.64 + .49 * value);
  }
  if (uRigTint.a > 0.01) {
    baseCol = mix(baseCol, uRigTint.rgb, uRigTint.a);
  }

  // UNIFIED GUNPLA MECHANICAL SURFACE DETAIL ENRICHMENT (for Zaku II, Ground GM, RGM-79, RX-78-2!)
  // Matches the crisp panel lines, bevel edge shading, rivets & subtle military wear of -Ren Gouf/Gundam!
  if (uDetailLevel > 0.05) {
    vec3 an = abs(normalize(vLocalNorm));
    vec2 triUv = (an.x >= an.y && an.x >= an.z) ? vLocalPos.yz :
                 (an.y >= an.x && an.y >= an.z) ? vLocalPos.xz : vLocalPos.xy;
    vec2 cell = floor(triUv * 1.45);
    float hCell = detHash(vec3(cell, vPartId));
    float hMacro = detHash(vec3(floor(cell * 0.18), vPartId * 1.7));
    float edgeRate = length(fwidth(vLocalNorm));

    // 1. Crisp 1-texel recessed Gunpla armor panel seams (non-repetitive per part!)
    vec2 pMod = mod(cell + floor(hMacro * 4.0), vec2(8.0, 10.0));
    bool onSeam = ((pMod.x < 0.5 && hMacro > 0.34) || (pMod.y < 0.5 && hMacro < 0.66)) && edgeRate < 0.38;
    if (onSeam) {
      baseCol *= mix(1.0, 0.72, uDetailLevel);
    }
    // 2. Tiny recessed corner rivets & subtle painted panel tonal variance
    if (abs(pMod.x - 1.0) < 0.5 && abs(pMod.y - 1.0) < 0.5 && hCell > 0.45 && edgeRate < 0.38) {
      baseCol *= mix(1.0, 0.66, uDetailLevel);
    }
    float panelShade = (hMacro - 0.5) * 0.14 * uDetailLevel + (hCell - 0.5) * 0.07 * uDetailLevel;
    baseCol *= (1.0 + panelShade);

    // 3. Crisp bevel edge-wear highlight on convex armor folds + dark crease AO
    float bevelWear = smoothstep(0.18, 0.50, edgeRate) * uDetailLevel;
    baseCol += (baseCol * 0.18 + vec3(0.08)) * bevelWear * step(0.45, hCell);
  }

  vec3 V = normalize(vec3(0.0, COS_E, SIN_E));
  float cShad = cloudShadow(vWorldPos.xy, uTime);
  float ndl = max(0.0, dot(N, uSunDir));
  float dNdl = ndl * mix(0.68, 1.0, cShad) + (bayer - 0.5) * 0.095;
  vec3 sunTint = normalize(uSunColor + vec3(0.001)) * 1.68;

  vec3 shadeMult;
  if (dNdl > 0.68) {
    shadeMult = mix(vec3(1.16), sunTint * 0.72 + vec3(0.44), 0.30);
  } else if (dNdl > 0.34) {
    shadeMult = mix(vec3(0.95), sunTint * 0.56 + vec3(0.40), 0.16);
  } else if (dNdl > 0.10) {
    shadeMult = mix(vec3(0.66), uShadowTint * 0.78, 0.52);
  } else {
    shadeMult = mix(vec3(0.44), uShadowTint * 0.58, 0.72);
  }

  // Crisp specular glint on dark metal/weapons & subtle rim on armor
  vec3 H = normalize(uSunDir + V);
  float ndh = max(0.0, dot(N, H));
  float luma = dot(baseCol, vec3(0.299, 0.587, 0.114));
  vec3 specCol = (luma < 0.32)
    ? vec3(0.28, 0.31, 0.36) * step(0.76, ndh + (bayer - 0.5) * 0.06) * mix(0.45, 1.0, cShad)
    : (baseCol * 0.20 + vec3(0.08)) * step(0.86, ndh) * mix(0.35, 1.0, cShad);

  // Live 3D dynamic explosion / muzzle / firelight!
  vec3 dynAcc = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec3 lpos = uLightPosRad[i].xyz;
    float lrad = uLightPosRad[i].w;
    vec3 toL = lpos - vWorldPos;
    float d2 = dot(toL, toL);
    if (d2 < lrad * lrad) {
      float d = sqrt(d2);
      float att = 1.0 - d / lrad;
      float lnd = max(0.28, dot(N, toL / max(0.001, d)));
      dynAcc += uLightColInt[i].rgb * (att * att * uLightColInt[i].w * lnd);
    }
  }
  vec3 compLight = softCompressLight(dynAcc);

  vec3 col = baseCol * shadeMult + specCol;
  float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8);
  col += (baseCol * 0.18 + sunTint * 0.11) * step(0.62, rim * max(0.0, dot(N, uSunDir) + 0.30)) * cShad;
  col += baseCol * compLight * 1.15 + compLight * 0.16;

  // Clean 18-level arcade pixel palette snap
  col = floor(clamp(col, 0.0, 1.0) * 18.0 + 0.5) / 18.0;
  col = mix(col, vec3(1.0, 0.94, 0.78), uHitFlash);

  fragColor = vec4(col, 1.0);
  fragGbuf = vec4(N.x * 0.5 + 0.5, N.y * 0.5 + 0.5, vPartId / 255.0, 1.0);
}
`;

// ======================== 3. GPU-INSTANCED DIRECTIONAL GRASS SEA ========================
// ~26,000 rooted blades seeded strictly outside waterMask, grouped in 3-6px tonal clumps,
// driven by Unified Vector Wind + Twin Counter-Rotating Booster Vortices + QB/Blast Waves,
// with Kajiya-Kay golden sunset tips & soft-compressed honey-gold explosion lighting.
const GRASS_VS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

// Per-vertex blade geometry (3-segment tapering blade: 7 vertices, triangle strip or triangles)
layout(location = 0) in vec2 aBlade; // x = -1..+1 half-width, y = 0..1 height along blade

// Per-instance blade attributes
layout(location = 1) in vec4 iBladePos;   // x, y = world root pos, z = height (4..10px), w = clumpTone (0..1)
layout(location = 2) in vec2 iBladePhase; // x = random phase, y = wildflower/dryness type

uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uGrassCull;

uniform int uWindCount;
uniform vec4 uWindPosRad[${MAX_WINDS}];   // xy = pos, z = radius, w = strength
uniform vec4 uWindParams[${MAX_WINDS}];   // x = type (1=vortex downwash, 2=radial shockwave), y = ringRadius, z = spinDir, w = extra

out float vT;
out float vClump;
out float vBend;
out float vDry;
out vec3 vWorldPos;
out vec2 vBendDir;

void main() {
  vec2 root = iBladePos.xy;
  // GPU Early-Out Frustum Cull: immediately discard ~82% off-screen blades BEFORE sin/cos & wind loops!
  vec2 relCam = abs(root - uCam);
  if (relCam.x > uGrassCull.x || relCam.y > uGrassCull.y) {
    vT = 0.0;
    vClump = 0.0;
    vBend = 0.0;
    vDry = 0.0;
    vWorldPos = vec3(0.0);
    vBendDir = vec2(0.0);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float h = iBladePos.z;
  float clump = iBladePos.w;
  float phase = iBladePhase.x;
  float dry = iBladePhase.y;

  // Base traveling wind wave across ruined urban cracks
  float gust1 = sin(root.x * 0.042 + root.y * 0.025 - uTime * 2.4 + phase * 1.4);
  float gust2 = cos(root.x * 0.09 - root.y * 0.065 - uTime * 3.8 + phase);
  vec2 wind = vec2(0.82 + gust1 * 0.65 + gust2 * 0.28, 0.25 + gust2 * 0.32) * 1.8;

  // Unified Vector Wind / Downwash / Shockwave Field
  float flatten = 0.0;
  for (int i = 0; i < ${MAX_WINDS}; i++) {
    if (i >= uWindCount) break;
    vec2 wpos = uWindPosRad[i].xy;
    float wrad = uWindPosRad[i].z;
    float wstr = uWindPosRad[i].w;
    vec2 rel = root - wpos;
    float d2 = dot(rel, rel);

    if (d2 < wrad * wrad && d2 > 0.000001) {
      float dist = sqrt(d2);
      vec2 dir = rel / dist;
      float wType = uWindParams[i].x;

      if (wType < 1.5) {
        // Type 1: Mech Booster Twin-Vortex Downwash!
        // Inner ring flattens grass sharply; outer wave crest swirls tangentially
        float normD = dist / wrad;
        float fall = (1.0 - normD);
        float spin = uWindParams[i].z; // +1 or -1 for counter-rotating twin eyes
        vec2 tang = vec2(-dir.y * spin, dir.x * spin);
        float innerFlat = smoothstep(0.55, 0.05, normD) * wstr;
        flatten = max(flatten, innerFlat * 0.85);
        wind += (dir * (1.15 - normD * 0.3) + tang * 0.95) * fall * wstr * 7.2;
      } else {
        // Type 2: Expanding Radial Shockwave Ring (QB / Metal Slug Explosion)
        float ringR = uWindParams[i].y;
        float band = 1.0 - clamp(abs(dist - ringR) / max(10.0, wrad * 0.32), 0.0, 1.0);
        float push = band * wstr;
        flatten = max(flatten, push * 0.72);
        wind += dir * push * 9.5;
      }
    }
  }

  float t = aBlade.y; // 0 at root, 1 at tip
  float bendMag = length(wind);
  vec2 bendDir = bendMag > 0.001 ? wind / bendMag : vec2(1.0, 0.0);
  float clampedBend = min(bendMag, h * 1.28);

  // Quadratic blade curve (root anchored strictly to crack/ground, tip sweeps with vector field)
  float bendT = t * t;
  vec2 xyOffset = bendDir * (clampedBend * bendT);
  float zHeight = h * t * max(0.22, 1.0 - flatten * 0.72 - min(0.55, clampedBend / (h * 2.2)) * t);

  // Crisp pixel-wide tapering blade cross-section
  float widthPx = (1.0 - t * 0.62) * 1.15;
  vec2 perp = vec2(-bendDir.y, bendDir.x);
  vec3 worldPos = vec3(
    root.x + xyOffset.x + perp.x * aBlade.x * widthPx,
    root.y + xyOffset.y + perp.y * aBlade.x * widthPx,
    zHeight
  );

  vT = t;
  vClump = clump;
  vBend = clamp(clampedBend / max(1.0, h), 0.0, 1.4);
  vDry = dry;
  vWorldPos = worldPos;
  vBendDir = bendDir;

  gl_Position = projectOblique(worldPos, uCam, uZoom, uRes);
}
`;

const GRASS_FS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

in float vT;
in float vClump;
in float vBend;
in float vDry;
in vec3 vWorldPos;
in vec2 vBendDir;

uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uShadowTint;

uniform int uLightCount;
uniform vec4 uLightPosRad[${MAX_LIGHTS}];
uniform vec4 uLightColInt[${MAX_LIGHTS}];

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 fragGbuf;

void main() {
  vec2 wpx = floor(vWorldPos.xy);
  float bayer = bayer4x4(wpx);
  float cShad = cloudShadow(wpx, uTime);

  // Overcast ruined-city grass palette (grouped in 3-6px tonal clumps so it never turns to mush)
  // Deep mossy emerald root -> vibrant weathered sage-olive mid -> luminous golden-wheat sunset tips
  vec3 rootCol = mix(vec3(0.08, 0.17, 0.13), vec3(0.12, 0.22, 0.15), vClump);
  vec3 midCol  = mix(vec3(0.22, 0.36, 0.21), vec3(0.34, 0.44, 0.23), vClump);
  vec3 tipCol  = mix(vec3(0.54, 0.58, 0.28), vec3(0.80, 0.66, 0.32), vDry);

  // When flattened strongly in a downwash vortex, expose darker blue-green underside of blades
  float underside = smoothstep(0.55, 1.15, vBend) * (1.0 - vT * 0.45);
  vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.58, vT));
  col = mix(col, tipCol, smoothstep(0.52, 1.0, vT));
  col = mix(col, vec3(0.09, 0.19, 0.18), underside * 0.55);

  // Kajiya-Kay style golden sunset sheen on outer wave crests & wind-swept tips!
  vec3 T = normalize(vec3(vBendDir * (0.4 + vBend * 0.8), 0.85));
  float tDotL = dot(T, uSunDir);
  float kajiya = sqrt(max(0.0, 1.0 - tDotL * tDotL));
  float sunCrest = pow(kajiya, 3.0) * smoothstep(0.35, 1.0, vT) * (0.45 + 0.55 * clamp(vBend, 0.0, 1.0));
  float sunStep = step(bayer * 0.55 + 0.2, sunCrest * cShad);

  // Base directional sunlight vs overcast cloud shadow
  float litMask = mix(0.42, 1.0, cShad);
  col *= mix(uShadowTint * 0.88, vec3(1.06, 1.01, 0.92), litMask);
  col += uSunColor * sunStep * 0.38;

  // Dynamic explosion / muzzle / booster firelight on grass tips!
  // Exact @BeyondTheBoxCN formula: soft compress V = m / (1 + 0.68m) + world-locked 4x4 Bayer dithering
  // -> turns fire-facing grass tips warm honey-gold while preserving deep green roots!
  vec3 dynAcc = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec3 lpos = uLightPosRad[i].xyz;
    float lrad = uLightPosRad[i].w;
    vec3 dl = vWorldPos - lpos;
    float d2 = dot(dl, dl);
    if (d2 < lrad * lrad) {
      float att = 1.0 - sqrt(d2) / lrad;
      // Firelight catches upper tips strongly, keeps deep roots dark green
      float tipWeight = mix(0.18, 1.35, vT * vT);
      dynAcc += uLightColInt[i].rgb * (att * att * uLightColInt[i].w * tipWeight);
    }
  }
  vec3 compFire = softCompressLight(dynAcc);
  float fireDither = step(bayer, clamp(length(compFire) * 1.15, 0.0, 1.0));
  vec3 honeyGold = compFire * vec3(1.12, 0.86, 0.42);
  col += honeyGold * mix(0.35, 1.15, fireDither);

  fragColor = vec4(col, 1.0);
  fragGbuf = vec4(0.5, 0.5, 0.0, 0.0);
}
`;

// ======================== 4. SHARED-DEPTH METAL SLUG VFX BILLBOARDS ========================
// Strictly writes exact physical depth (-(y-camY)*cosE - z*sinE)/DEPTH_SCALE with ZERO positive bias!
const VFX_VS = /* glsl */ `#version 300 es
precision highp float;
${COMMON_GLSL}

layout(location = 0) in vec2 aQuad;     // -0.5..+0.5

// Per-instance particle (12 floats = 3 vec4s)
layout(location = 1) in vec4 iPosSize;  // xyz = world pos, w = size in logical pixels
layout(location = 2) in vec4 iSprite;   // x = spriteIdx, y = rotation, z = alpha, w = additive/emissive flag
layout(location = 3) in vec4 iTint;     // rgb = tint multiplier, w = scaleY (stretch for sparks/bolts)

uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uRes;

out vec2 vUv;
out vec4 vTint;
out float vEmissive;

void main() {
  // Project billboard center with EXACT physical depth (zero positive depth bias!)
  vec4 centerClip = projectOblique(iPosSize.xyz, uCam, uZoom, uRes);

  float c = cos(iSprite.y);
  float s = sin(iSprite.y);
  vec2 scaled = vec2(aQuad.x * iPosSize.w, aQuad.y * iPosSize.w * iTint.w);
  vec2 rot = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);

  // Offset in screen pixels while preserving exact physical center depth
  vec2 ndcOffset = (rot * uZoom) / (uRes * 0.5);
  gl_Position = vec4(centerClip.xy + ndcOffset, centerClip.z, 1.0);

  // Compute atlas UV
  float idx = floor(iSprite.x + 0.5);
  float col = mod(idx, ${ATLAS_COLS.toFixed(1)});
  float row = floor(idx / ${ATLAS_COLS.toFixed(1)});
  vec2 cellUv = aQuad + 0.5;
  cellUv.y = 1.0 - cellUv.y;
  vUv = (vec2(col, row) + cellUv) / vec2(${ATLAS_COLS.toFixed(1)}, ${ATLAS_ROWS.toFixed(1)});
  vTint = vec4(iTint.rgb, iSprite.z);
  vEmissive = iSprite.w;
}
`;

const VFX_FS = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vTint;
in float vEmissive;

uniform sampler2D uAtlas;

layout(location = 0) out vec4 fragColor;

void main() {
  vec4 tex = texture(uAtlas, vUv);
  // Crisp hard alpha cutout -> writes true hardware depth to shared depth buffer!
  if (tex.a < 0.25) discard;
  vec3 col = tex.rgb * vTint.rgb;
  if (vEmissive > 0.5) {
    col *= 1.55;
  }
  fragColor = vec4(col, tex.a * vTint.a);
}
`;

// ======================== 5. CRISP NEAREST-NEIGHBOR BLIT + SUBTLE SUNSET GRADE ========================
const BLIT_VS = /* glsl */ `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const BLIT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uDepth;
uniform sampler2D uGbuf;
uniform vec2 uTexel;
uniform float uExposure;
uniform vec3 uVignetteTint;
out vec4 fragColor;

void main() {
  vec3 col = texture(uScene, vUv).rgb * uExposure;
  float dC = texture(uDepth, vUv).r;
  vec4 gC = texture(uGbuf, vUv); // rg = encoded normal, b = PartID/255, a = 1.0 unit / 0.65 emissive / 0.35 prop / 0.0 ground

  vec2 uvL = vUv - vec2(uTexel.x, 0.0);
  vec2 uvR = vUv + vec2(uTexel.x, 0.0);
  vec2 uvU = vUv + vec2(0.0, uTexel.y);
  vec2 uvD = vUv - vec2(0.0, uTexel.y);

  float dL = texture(uDepth, uvL).r;
  float dR = texture(uDepth, uvR).r;
  float dU = texture(uDepth, uvU).r;
  float dD = texture(uDepth, uvD).r;

  vec4 gL = texture(uGbuf, uvL);
  vec4 gR = texture(uGbuf, uvR);
  vec4 gU = texture(uGbuf, uvU);
  vec4 gD = texture(uGbuf, uvD);

  const vec3 INK_BLACK = vec3(0.038, 0.046, 0.068);
  const vec3 INK_INNER = vec3(0.055, 0.068, 0.095);

  if (gC.a < 0.55) {
    // 1. OUTER SILHOUETTE 1px SOLID BLACK INK (drawn outside unit silhouette so thin barrels/eyes stay 100% crisp!)
    bool nearUnit =
      (gL.a > 0.60 && dL < dC - 0.0014) ||
      (gR.a > 0.60 && dR < dC - 0.0014) ||
      (gU.a > 0.60 && dU < dC - 0.0014) ||
      (gD.a > 0.60 && dD < dC - 0.0014);
    if (nearUnit) {
      col = INK_BLACK;
    } else {
      // Subtle depth outline for ruined buildings & destructible cover
      float maxJump = max(max(dL - dC, dR - dC), max(dU - dC, dD - dC));
      if (maxJump > 0.0042) col *= 0.42;
      else if (maxJump > 0.0018) col *= 0.78;
    }
  } else if (gC.a > 0.85) {
    // 2. INNER PART-TO-PART 1px SOLID BLACK INK (between every sub-part of an MS/Tank, strictly 1px thick!)
    //    Drawn on the farther-depth pixel, or strictly on R/D side for equal-depth seams so lines NEVER double to 2px!
    bool partEdgeL = (gL.a > 0.60) && (abs(gL.b - gC.b) > 0.0025) && (dL < dC - 0.00022);
    bool partEdgeU = (gU.a > 0.60) && (abs(gU.b - gC.b) > 0.0025) && (dU < dC - 0.00022);
    bool partEdgeR = (gR.a > 0.60) && (abs(gR.b - gC.b) > 0.0025) && (dR <= dC + 0.00022);
    bool partEdgeD = (gD.a > 0.60) && (abs(gD.b - gC.b) > 0.0025) && (dD <= dC + 0.00022);

    // 3. INTRA-PART SHARP NORMAL CREASE / DEPTH FOLD (1px panel line on R/D side only)
    bool sameR = (gR.a > 0.85) && (abs(gR.b - gC.b) <= 0.0025);
    bool sameD = (gD.a > 0.85) && (abs(gD.b - gC.b) <= 0.0025);
    float nJumpR = sameR ? distance(gC.rg, gR.rg) : 0.0;
    float nJumpD = sameD ? distance(gC.rg, gD.rg) : 0.0;
    bool foldEdge = (nJumpR > 0.34) || (nJumpD > 0.34);

    if (partEdgeL || partEdgeU || partEdgeR || partEdgeD) {
      col = mix(col * 0.14, INK_INNER, 0.88);
    } else if (foldEdge) {
      col = mix(col * 0.32, INK_INNER, 0.58);
    }
  }
  // Note: gC.a in [0.55..0.85] = Emissive mono-eyes / visors / cockpit vents -> 100% protected from dark ink!

  // Subtle cinematic sunset vignette (keeps center crisp and vivid)
  vec2 d = (vUv - 0.5) * vec2(1.15, 1.0);
  float vig = 1.0 - dot(d, d) * 0.28;
  col = mix(col * uVignetteTint, col, clamp(vig, 0.0, 1.0));
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Unit cube geometry (36 verts: position + face normal)
function createUnitCubeData() {
  const faces = [
    // +Z top
    { n: [0, 0, 1], v: [[-0.5,-0.5,0.5], [0.5,-0.5,0.5], [0.5,0.5,0.5], [-0.5,-0.5,0.5], [0.5,0.5,0.5], [-0.5,0.5,0.5]] },
    // -Z bottom
    { n: [0, 0,-1], v: [[-0.5,0.5,-0.5], [0.5,0.5,-0.5], [0.5,-0.5,-0.5], [-0.5,0.5,-0.5], [0.5,-0.5,-0.5], [-0.5,-0.5,-0.5]] },
    // +Y south (facing camera)
    { n: [0, 1, 0], v: [[-0.5,0.5,-0.5], [-0.5,0.5,0.5], [0.5,0.5,0.5], [-0.5,0.5,-0.5], [0.5,0.5,0.5], [0.5,0.5,-0.5]] },
    // -Y north
    { n: [0,-1, 0], v: [[0.5,-0.5,-0.5], [0.5,-0.5,0.5], [-0.5,-0.5,0.5], [0.5,-0.5,-0.5], [-0.5,-0.5,0.5], [-0.5,-0.5,-0.5]] },
    // +X east
    { n: [1, 0, 0], v: [[0.5,-0.5,-0.5], [0.5,0.5,-0.5], [0.5,0.5,0.5], [0.5,-0.5,-0.5], [0.5,0.5,0.5], [0.5,-0.5,0.5]] },
    // -X west
    { n: [-1,0, 0], v: [[-0.5,0.5,-0.5], [-0.5,-0.5,-0.5], [-0.5,-0.5,0.5], [-0.5,0.5,-0.5], [-0.5,-0.5,0.5], [-0.5,0.5,0.5]] },
  ];
  const arr = [];
  for (const f of faces) {
    for (const p of f.v) {
      arr.push(p[0], p[1], p[2], f.n[0], f.n[1], f.n[2]);
    }
  }
  return new Float32Array(arr);
}

// 3-segment tapering grass blade geometry (15 vertices = 5 triangles)
function createGrassBladeData() {
  const segs = [
    [[-1, 0.0], [1, 0.0], [-0.8, 0.35]],
    [[1, 0.0], [0.8, 0.35], [-0.8, 0.35]],
    [[-0.8, 0.35], [0.8, 0.35], [-0.45, 0.72]],
    [[0.8, 0.35], [0.45, 0.72], [-0.45, 0.72]],
    [[-0.45, 0.72], [0.45, 0.72], [0.0, 1.0]],
  ];
  const arr = [];
  for (const tri of segs) {
    for (const v of tri) arr.push(v[0], v[1]);
  }
  return new Float32Array(arr);
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    console.error('Shader compile error:', log, '\n', src);
    throw new Error(log);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p));
  }
  return p;
}

function getUniforms(gl, prog, names) {
  const out = {};
  for (const n of names) out[n] = gl.getUniformLocation(prog, n);
  return out;
}

export class PixelRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is required');
    this.gl = gl;
    this.contextLost = false;
    this.onContextLost = null;
    this.onContextRestored = null;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this.onContextLost) this.onContextLost();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (this.onContextRestored) this.onContextRestored();
    });

    // 1. Create offscreen MRT FBO: COLOR_ATTACHMENT0 (Color) + COLOR_ATTACHMENT1 (G-Buffer Normal/PartID/Flag) + 24-bit Shared Depth
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);

    this.sceneTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FBO_W, FBO_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);

    this.gbufTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.gbufTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FBO_W, FBO_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.gbufTex, 0);

    this.depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, FBO_W, FBO_H, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depthTex, 0);

    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fboW = FBO_W;
    this.fboH = FBO_H;

    // 2. Compile shader programs
    this.groundProg = createProgram(gl, GROUND_VS, GROUND_FS);
    this.groundU = getUniforms(gl, this.groundProg, [
      'uCam', 'uZoom', 'uRes', 'uMapAlbedo', 'uMapMasks', 'uTime', 'uSpaceMode', 'uSpaceFlip',
      'uSunDir', 'uSunColor', 'uAmbColor', 'uShadowTint',
      'uLightCount', 'uLightPosRad', 'uLightColInt',
      'uRippleCount', 'uRipples', 'uShadowCount', 'uShadows',
      'uScorchCount', 'uScorches', 'uMechDownwash',
    ]);

    this.voxelProg = createProgram(gl, VOXEL_VS, VOXEL_FS);
    this.voxelU = getUniforms(gl, this.voxelProg, [
      'uCam', 'uZoom', 'uRes', 'uObjPos', 'uObjRot', 'uVoxelSize', 'uExplode',
      'uTime', 'uSunDir', 'uSunColor', 'uAmbColor', 'uShadowTint', 'uHitFlash',
      'uLightCount', 'uLightPosRad', 'uLightColInt',
    ]);

    this.meshProg = createProgram(gl, MESH_VS, MESH_FS);
    this.meshU = getUniforms(gl, this.meshProg, [
      'uCam', 'uZoom', 'uRes', 'uObjPos', 'uObjRot', 'uMeshScale',
      'uTime', 'uSunDir', 'uSunColor', 'uAmbColor', 'uShadowTint', 'uHitFlash',
      'uLightCount', 'uLightPosRad', 'uLightColInt',
    ]);

    this.texMeshProg = createProgram(gl, TEX_MESH_VS, TEX_MESH_FS);
    this.texMeshU = getUniforms(gl, this.texMeshProg, [
      'uCam', 'uZoom', 'uRes', 'uObjPos', 'uObjRot', 'uSkinned', 'uShinRot', 'uJoints', 'uNormOff', 'uNormScale',
      'uTex', 'uEmTex', 'uBaseColor', 'uGmShield', 'uIronGun', 'uRigTint', 'uForceEmissive', 'uDetailLevel',
      'uTime', 'uSunDir', 'uSunColor', 'uAmbColor', 'uShadowTint', 'uHitFlash',
      'uLightCount', 'uLightPosRad', 'uLightColInt',
    ]);

    this.grassProg = createProgram(gl, GRASS_VS, GRASS_FS);
    this.grassU = getUniforms(gl, this.grassProg, [
      'uCam', 'uZoom', 'uRes', 'uTime', 'uGrassCull',
      'uSunDir', 'uSunColor', 'uShadowTint',
      'uWindCount', 'uWindPosRad', 'uWindParams',
      'uLightCount', 'uLightPosRad', 'uLightColInt',
    ]);

    this.vfxProg = createProgram(gl, VFX_VS, VFX_FS);
    this.vfxU = getUniforms(gl, this.vfxProg, ['uCam', 'uZoom', 'uRes', 'uAtlas']);

    this.blitProg = createProgram(gl, BLIT_VS, BLIT_FS);
    this.blitU = getUniforms(gl, this.blitProg, ['uScene', 'uDepth', 'uGbuf', 'uTexel', 'uExposure', 'uVignetteTint']);

    // 3. Static geometries
    this._initGroundQuad();
    this._initCubeBuffer();
    this._initVfxBuffers();
    this._initVfxAtlas();
    this.emptyVao = gl.createVertexArray();

    // Reusable typed arrays for uniform & clearBuffer uploads (zero per-frame GC churn!)
    this._clearBg = new Float32Array([0.09, 0.11, 0.14, 1.0]);
    this._clearGbuf = new Float32Array([0.5, 0.5, 0.0, 0.0]);
    this._clearDepth = new Float32Array([1.0]);
    this.lightPosRad = new Float32Array(MAX_LIGHTS * 4);
    this.lightColInt = new Float32Array(MAX_LIGHTS * 4);
    this.windPosRad = new Float32Array(MAX_WINDS * 4);
    this.windParams = new Float32Array(MAX_WINDS * 4);
    this.ripples = new Float32Array(MAX_RIPPLES * 4);
    this.shadows = new Float32Array(MAX_SHADOWS * 4);
    this.scorches = new Float32Array(MAX_SCORCHES * 4);
    this.particleData = new Float32Array(MAX_PARTICLES * 12);

    this.grassVao = null;
    this.grassCount = 0;
    this.mapAlbedoTex = null;
    this.mapMasksTex = null;
  }

  _initGroundQuad() {
    const gl = this.gl;
    this.groundVao = gl.createVertexArray();
    gl.bindVertexArray(this.groundVao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      0, 0, WORLD_W, 0, WORLD_W, WORLD_H,
      0, 0, WORLD_W, WORLD_H, 0, WORLD_H,
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  _initCubeBuffer() {
    const gl = this.gl;
    this.cubeVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVb);
    gl.bufferData(gl.ARRAY_BUFFER, createUnitCubeData(), gl.STATIC_DRAW);
  }

  _initVfxBuffers() {
    const gl = this.gl;
    this.vfxVao = gl.createVertexArray();
    gl.bindVertexArray(this.vfxVao);

    const quadVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -0.5, -0.5, 0.5, -0.5, 0.5, 0.5,
      -0.5, -0.5, 0.5, 0.5, -0.5, 0.5,
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.vfxInstVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vfxInstVb);
    gl.bufferData(gl.ARRAY_BUFFER, MAX_PARTICLES * 12 * 4, gl.DYNAMIC_DRAW);

    const stride = 12 * 4;
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, stride, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
  }

  _initVfxAtlas() {
    const gl = this.gl;
    const atlasCanvas = createVfxAtlasCanvas();
    this.vfxAtlasTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.vfxAtlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  uploadCityTextures(albedoPixels, maskPixels, w, h) {
    const gl = this.gl;
    const makeTex = (data) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };
    this.mapAlbedoTex = makeTex(albedoPixels);
    this.mapMasksTex = makeTex(maskPixels);
  }

  uploadVoxelMesh(baked) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    // Base cube geometry
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVb);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

    // Per-instance voxel data
    const instVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instVb);
    gl.bufferData(gl.ARRAY_BUFFER, baked.data, gl.STATIC_DRAW);

    const stride = 12 * 4;
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(2 + i);
      gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, stride, i * 16);
      gl.vertexAttribDivisor(2 + i, 1);
    }
    gl.bindVertexArray(null);
    return { vao, count: baked.count, totalVoxels: baked.totalVoxels, scale: baked.scale, bounds: baked.bounds };
  }

  uploadTriMesh(parsedPart, scale = 1.0) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, parsedPart.data, gl.STATIC_DRAW);

    const stride = 11 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 40);
    gl.bindVertexArray(null);
    return { vao, isTriMesh: true, vertexCount: parsedPart.vertexCount, triCount: parsedPart.triCount, scale };
  }

  uploadGrassField(bladeData, count) {
    const gl = this.gl;
    this.grassCount = count;
    this.grassVao = gl.createVertexArray();
    gl.bindVertexArray(this.grassVao);

    const bladeVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bladeVb);
    gl.bufferData(gl.ARRAY_BUFFER, createGrassBladeData(), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const instVb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instVb);
    gl.bufferData(gl.ARRAY_BUFFER, bladeData, gl.STATIC_DRAW);
    const stride = 6 * 4;
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 16);
    gl.vertexAttribDivisor(2, 1);

    gl.bindVertexArray(null);
  }

  resizeFbo() {
    if (this.contextLost || !this.gl || this.gl.isContextLost()) return;
    if (this.fboW === FBO_W && this.fboH === FBO_H) return;
    const gl = this.gl;
    this.fboW = FBO_W;
    this.fboH = FBO_H;
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FBO_W, FBO_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindTexture(gl.TEXTURE_2D, this.gbufTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FBO_W, FBO_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, FBO_W, FBO_H, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  render(frame) {
    if (this.contextLost || !this.gl || this.gl.isContextLost()) return;
    const gl = this.gl;
    if (this.fboW !== FBO_W || this.fboH !== FBO_H) this.resizeFbo();
    const {
      camX, camY, zoom, time, lighting,
      voxelDraws, lights, winds, ripples, shadows, scorches, mechDownwash, particles,
      maxLights = MAX_LIGHTS, maxParticles = MAX_PARTICLES, grassDrawCount = this.grassCount,
      spaceMode = false,
      spaceFlip = false,
    } = frame;

    // Snap camera to exact FBO texel increments for 100% shimmer-free 2D pixel-art stability!
    const pxStepX = (LOGICAL_W / zoom) / FBO_W;
    const pxStepY = (LOGICAL_H / zoom) / (FBO_H * SIN_E);
    const snapCamX = Math.round(camX / pxStepX) * pxStepX;
    const snapCamY = Math.round(camY / pxStepY) * pxStepY;

    // Pack uniform arrays
    const lightCount = Math.min(MAX_LIGHTS, maxLights, lights.length);
    for (let i = 0; i < lightCount; i++) {
      const l = lights[i];
      this.lightPosRad[i * 4 + 0] = l.x;
      this.lightPosRad[i * 4 + 1] = l.y;
      this.lightPosRad[i * 4 + 2] = l.z;
      this.lightPosRad[i * 4 + 3] = l.radius;
      this.lightColInt[i * 4 + 0] = l.r;
      this.lightColInt[i * 4 + 1] = l.g;
      this.lightColInt[i * 4 + 2] = l.b;
      this.lightColInt[i * 4 + 3] = l.intensity;
    }

    const windCount = Math.min(MAX_WINDS, winds.length);
    for (let i = 0; i < windCount; i++) {
      const w = winds[i];
      this.windPosRad[i * 4 + 0] = w.x;
      this.windPosRad[i * 4 + 1] = w.y;
      this.windPosRad[i * 4 + 2] = w.radius;
      this.windPosRad[i * 4 + 3] = w.strength;
      this.windParams[i * 4 + 0] = w.type;
      this.windParams[i * 4 + 1] = w.ringRadius || 0;
      this.windParams[i * 4 + 2] = w.spin || 1;
      this.windParams[i * 4 + 3] = 0;
    }

    const rippleCount = Math.min(MAX_RIPPLES, ripples.length);
    for (let i = 0; i < rippleCount; i++) {
      const r = ripples[i];
      this.ripples[i * 4 + 0] = r.x;
      this.ripples[i * 4 + 1] = r.y;
      this.ripples[i * 4 + 2] = r.age;
      this.ripples[i * 4 + 3] = r.maxRadius;
    }

    const shadowCount = Math.min(MAX_SHADOWS, shadows.length);
    for (let i = 0; i < shadowCount; i++) {
      const s = shadows[i];
      this.shadows[i * 4 + 0] = s.x;
      this.shadows[i * 4 + 1] = s.y;
      this.shadows[i * 4 + 2] = s.radius;
      this.shadows[i * 4 + 3] = s.z;
    }

    const scorchCount = Math.min(MAX_SCORCHES, scorches.length);
    for (let i = 0; i < scorchCount; i++) {
      const s = scorches[i];
      this.scorches[i * 4 + 0] = s.x;
      this.scorches[i * 4 + 1] = s.y;
      this.scorches[i * 4 + 2] = s.radius;
      this.scorches[i * 4 + 3] = s.strength;
    }

    // ================= BIND MRT SHARED-DEPTH PIXEL-ART FBO =================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, FBO_W, FBO_H);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    this._clearBg[0] = lighting.bg[0];
    this._clearBg[1] = lighting.bg[1];
    this._clearBg[2] = lighting.bg[2];
    gl.clearBufferfv(gl.COLOR, 0, this._clearBg);
    gl.clearBufferfv(gl.COLOR, 1, this._clearGbuf);
    gl.clearBufferfv(gl.DEPTH, 0, this._clearDepth);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // ----------------- PASS 1: GROUND + FLOODED PUDDLES -----------------
    gl.useProgram(this.groundProg);
    const gu = this.groundU;
    gl.uniform2f(gu.uCam, snapCamX, snapCamY);
    gl.uniform1f(gu.uZoom, zoom);
    gl.uniform2f(gu.uRes, LOGICAL_W, LOGICAL_H);
    gl.uniform1f(gu.uTime, time);
    gl.uniform1i(gu.uSpaceMode, spaceMode ? 1 : 0);
    gl.uniform1i(gu.uSpaceFlip, spaceFlip ? 1 : 0);
    gl.uniform3fv(gu.uSunDir, lighting.sunDir);
    gl.uniform3fv(gu.uSunColor, lighting.sunColor);
    gl.uniform3fv(gu.uAmbColor, lighting.ambColor);
    gl.uniform3fv(gu.uShadowTint, lighting.shadowTint);
    gl.uniform1i(gu.uLightCount, lightCount);
    gl.uniform4fv(gu.uLightPosRad, this.lightPosRad);
    gl.uniform4fv(gu.uLightColInt, this.lightColInt);
    gl.uniform1i(gu.uRippleCount, rippleCount);
    gl.uniform4fv(gu.uRipples, this.ripples);
    gl.uniform1i(gu.uShadowCount, shadowCount);
    gl.uniform4fv(gu.uShadows, this.shadows);
    gl.uniform1i(gu.uScorchCount, scorchCount);
    gl.uniform4fv(gu.uScorches, this.scorches);
    gl.uniform4f(gu.uMechDownwash, mechDownwash.x, mechDownwash.y, mechDownwash.z, mechDownwash.strength);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mapAlbedoTex);
    gl.uniform1i(gu.uMapAlbedo, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.mapMasksTex);
    gl.uniform1i(gu.uMapMasks, 1);

    gl.bindVertexArray(this.groundVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // ----------------- PASS 2: INSTANCED VOXEL STACKS + SCULTA CAD TRIANGLE MESHES -----------------
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // 2A) Voxel Structures & Props
    gl.useProgram(this.voxelProg);
    const vu = this.voxelU;
    gl.uniform2f(vu.uCam, snapCamX, snapCamY);
    gl.uniform1f(vu.uZoom, zoom);
    gl.uniform2f(vu.uRes, LOGICAL_W, LOGICAL_H);
    gl.uniform1f(vu.uTime, time);
    gl.uniform3fv(vu.uSunDir, lighting.sunDir);
    gl.uniform3fv(vu.uSunColor, lighting.sunColor);
    gl.uniform3fv(vu.uAmbColor, lighting.ambColor);
    gl.uniform3fv(vu.uShadowTint, lighting.shadowTint);
    gl.uniform1i(vu.uLightCount, lightCount);
    gl.uniform4fv(vu.uLightPosRad, this.lightPosRad);
    gl.uniform4fv(vu.uLightColInt, this.lightColInt);

    let hasTriMeshes = false;
    let hasTexMeshes = false;
    let lastVaoA = null;
    for (let i = 0; i < voxelDraws.length; i++) {
      const d = voxelDraws[i];
      if (!d.mesh) continue;
      if (d.mesh.isTriMesh) { hasTriMeshes = true; continue; }
      if (d.mesh.isTexMesh) { hasTexMeshes = true; continue; }
      if (d.mesh.count === 0) continue;
      gl.uniform3f(vu.uObjPos, d.x, d.y, d.z);
      gl.uniformMatrix3fv(vu.uObjRot, false, d.rot);
      gl.uniform1f(vu.uVoxelSize, d.voxelSize ?? d.mesh.scale);
      gl.uniform1f(vu.uExplode, d.explode || 0.0);
      gl.uniform1f(vu.uHitFlash, d.hitFlash || 0.0);
      if (lastVaoA !== d.mesh.vao) {
        gl.bindVertexArray(d.mesh.vao);
        lastVaoA = d.mesh.vao;
      }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, d.mesh.count);
    }

    // 2B) Crisp Beveled Sculta CAD Triangle Meshes (Mobile Suits & Armored Tanks!)
    // Note: projectOblique maps standard right-handed CCW glTF front-faces to screen-space CW!
    if (hasTriMeshes) {
      gl.frontFace(gl.CW);
      gl.useProgram(this.meshProg);
      const mu = this.meshU;
      gl.uniform2f(mu.uCam, snapCamX, snapCamY);
      gl.uniform1f(mu.uZoom, zoom);
      gl.uniform2f(mu.uRes, LOGICAL_W, LOGICAL_H);
      gl.uniform1f(mu.uTime, time);
      gl.uniform3fv(mu.uSunDir, lighting.sunDir);
      gl.uniform3fv(mu.uSunColor, lighting.sunColor);
      gl.uniform3fv(mu.uAmbColor, lighting.ambColor);
      gl.uniform3fv(mu.uShadowTint, lighting.shadowTint);
      gl.uniform1i(mu.uLightCount, lightCount);
      gl.uniform4fv(mu.uLightPosRad, this.lightPosRad);
      gl.uniform4fv(mu.uLightColInt, this.lightColInt);

      for (const d of voxelDraws) {
        if (!d.mesh || !d.mesh.isTriMesh || d.mesh.vertexCount === 0) continue;
        gl.uniform3f(mu.uObjPos, d.x, d.y, d.z);
        gl.uniformMatrix3fv(mu.uObjRot, false, d.rot);
        gl.uniform1f(mu.uMeshScale, d.voxelSize ?? d.mesh.scale);
        gl.uniform1f(mu.uHitFlash, d.hitFlash || 0.0);
        gl.bindVertexArray(d.mesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, d.mesh.vertexCount);
      }
      gl.frontFace(gl.CCW);
    }
    gl.disable(gl.CULL_FACE);

    // 2C) Skinned & Textured Hero GLB Mobile Suits (GPU Skinning + Articulated Islands + Unified Gunpla Detail!)
    if (hasTexMeshes) {
      gl.useProgram(this.texMeshProg);
      const tu = this.texMeshU;
      gl.uniform2f(tu.uCam, snapCamX, snapCamY);
      gl.uniform1f(tu.uZoom, zoom);
      gl.uniform2f(tu.uRes, LOGICAL_W, LOGICAL_H);
      gl.uniform1f(tu.uTime, time);
      gl.uniform3fv(tu.uSunDir, lighting.sunDir);
      gl.uniform3fv(tu.uSunColor, lighting.sunColor);
      gl.uniform3fv(tu.uAmbColor, lighting.ambColor);
      gl.uniform3fv(tu.uShadowTint, lighting.shadowTint);
      gl.uniform1i(tu.uLightCount, lightCount);
      gl.uniform4fv(tu.uLightPosRad, this.lightPosRad);
      gl.uniform4fv(tu.uLightColInt, this.lightColInt);
      gl.uniform1i(tu.uTex, 0);
      gl.uniform1i(tu.uEmTex, 1);

      let lastTex0 = null;
      let lastTex1 = null;
      let lastVaoC = null;
      let lastForceEm = -1;
      for (let i = 0; i < voxelDraws.length; i++) {
        const d = voxelDraws[i];
        if (!d.mesh || !d.mesh.isTexMesh || !d.mesh.parts || d.mesh.parts.length === 0) continue;
        const m = d.mesh;
        gl.uniform3f(tu.uObjPos, d.x, d.y, d.z);
        gl.uniformMatrix3fv(tu.uObjRot, false, d.rot);
        gl.uniform1i(tu.uSkinned, m.isSkinned ? 1 : d.shin ? 2 : 0);
        if (m.isSkinned) {
          const jm = d.jointMats || m.jointMats;
          gl.uniformMatrix4fv(tu.uJoints, false, jm.length > 56 * 16 ? jm.subarray(0, 56 * 16) : jm);
          gl.uniform3fv(tu.uNormOff, m.normOffset);
          gl.uniform1f(tu.uNormScale, m.normScale);
        } else if (d.shin) {
          gl.uniformMatrix3fv(tu.uShinRot,false,d.shin.r);
          gl.uniform3fv(tu.uNormOff,d.shin.offset);
          gl.uniform1f(tu.uNormScale,1);
        } else {
          gl.uniform3f(tu.uNormOff, 0, 0, 0);
          gl.uniform1f(tu.uNormScale, d.voxelSize ?? 1.0);
        }
        gl.uniform1f(tu.uDetailLevel, m.detailLevel ?? 0.0);
        gl.uniform1f(tu.uHitFlash, d.hitFlash || 0.0);
        const rt = d.rigTint;
        gl.uniform1i(tu.uGmShield, m.gmShield ? 1 : 0);
        gl.uniform1i(tu.uIronGun, m.ironGun ? 1 : 0);
        if (rt) gl.uniform4f(tu.uRigTint, rt[0], rt[1], rt[2], rt[3]);
        else gl.uniform4f(tu.uRigTint, 0, 0, 0, 0);

        const parts = m.parts;
        for (let j = 0; j < parts.length; j++) {
          const pt = parts[j];
          gl.uniform4fv(tu.uBaseColor, pt.baseColor);
          const fEm = pt.forceEmissive || 0;
          if (lastForceEm !== fEm) {
            gl.uniform1i(tu.uForceEmissive, fEm);
            lastForceEm = fEm;
          }
          if (lastTex0 !== pt.tex) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, pt.tex);
            lastTex0 = pt.tex;
          }
          if (lastTex1 !== pt.emTex) {
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, pt.emTex);
            lastTex1 = pt.emTex;
          }
          if (lastVaoC !== pt.vao) {
            gl.bindVertexArray(pt.vao);
            lastVaoC = pt.vao;
          }
          gl.drawArrays(gl.TRIANGLES, 0, pt.count);
        }
      }
    }

    // ----------------- PASS 3: DIRECTIONAL GRASS SEA -----------------
    const activeGrass = spaceMode ? 0 : Math.min(this.grassCount, grassDrawCount);
    if (this.grassVao && activeGrass > 0) {
      gl.useProgram(this.grassProg);
      const gru = this.grassU;
      const invZoom = 1.0 / Math.max(0.5, zoom);
      const gCullX = LOGICAL_W * 0.55 * invZoom + 36.0;
      const gCullY = (LOGICAL_H * 0.55 * invZoom) / SIN_E + 44.0;
      gl.uniform2f(gru.uCam, snapCamX, snapCamY);
      gl.uniform1f(gru.uZoom, zoom);
      gl.uniform2f(gru.uRes, LOGICAL_W, LOGICAL_H);
      gl.uniform1f(gru.uTime, time);
      gl.uniform2f(gru.uGrassCull, gCullX, gCullY);
      gl.uniform3fv(gru.uSunDir, lighting.sunDir);
      gl.uniform3fv(gru.uSunColor, lighting.sunColor);
      gl.uniform3fv(gru.uShadowTint, lighting.shadowTint);
      gl.uniform1i(gru.uWindCount, windCount);
      gl.uniform4fv(gru.uWindPosRad, this.windPosRad);
      gl.uniform4fv(gru.uWindParams, this.windParams);
      gl.uniform1i(gru.uLightCount, lightCount);
      gl.uniform4fv(gru.uLightPosRad, this.lightPosRad);
      gl.uniform4fv(gru.uLightColInt, this.lightColInt);

      gl.bindVertexArray(this.grassVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 15, activeGrass);
    }

    // ----------------- PASS 4: METAL SLUG SHARED-DEPTH PIXEL VFX -----------------
    const pCount = Math.min(MAX_PARTICLES, maxParticles, particles.length);
    if (pCount > 0) {
      // Precompute exact physical depth once and sort back-to-front with zero closure allocation
      if (pCount > 1) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p._d = -p.y * COS_E - p.z * SIN_E;
        }
        particles.sort(_cmpParticleDepth);
      }
      for (let i = 0; i < pCount; i++) {
        const p = particles[i];
        const o = i * 12;
        this.particleData[o + 0] = p.x;
        this.particleData[o + 1] = p.y;
        this.particleData[o + 2] = p.z;
        this.particleData[o + 3] = p.size;
        this.particleData[o + 4] = p.sprite;
        this.particleData[o + 5] = p.rot || 0;
        this.particleData[o + 6] = p.alpha ?? 1;
        this.particleData[o + 7] = p.emissive ? 1 : 0;
        this.particleData[o + 8] = p.r ?? 1;
        this.particleData[o + 9] = p.g ?? 1;
        this.particleData[o + 10] = p.b ?? 1;
        this.particleData[o + 11] = p.scaleY ?? 1;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, this.vfxInstVb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleData.subarray(0, pCount * 12));

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      // Only write VFX to COLOR_ATTACHMENT0 so semi-transparent smoke/sparks preserve unit G-Buffer ink IDs!
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      // Keep depth test AND depth write enabled (hard alpha discard in shader ensures strict occlusion!)
      gl.depthMask(true);

      gl.useProgram(this.vfxProg);
      gl.uniform2f(this.vfxU.uCam, snapCamX, snapCamY);
      gl.uniform1f(this.vfxU.uZoom, zoom);
      gl.uniform2f(this.vfxU.uRes, LOGICAL_W, LOGICAL_H);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.vfxAtlasTex);
      gl.uniform1i(this.vfxU.uAtlas, 0);

      gl.bindVertexArray(this.vfxVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, pCount);
      gl.disable(gl.BLEND);
    }

    // ================= PASS 5: CRISP NEAREST-NEIGHBOR BLIT TO VIEWPORT =================
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);

    gl.useProgram(this.blitProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.uniform1i(this.blitU.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.uniform1i(this.blitU.uDepth, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.gbufTex);
    gl.uniform1i(this.blitU.uGbuf, 2);
    gl.uniform2f(this.blitU.uTexel, 1.0 / FBO_W, 1.0 / FBO_H);
    gl.uniform1f(this.blitU.uExposure, lighting.exposure);
    gl.uniform3fv(this.blitU.uVignetteTint, lighting.vignetteTint);

    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
