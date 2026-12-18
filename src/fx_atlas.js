// Procedural Metal Slug-inspired chunky pixel-art VFX sprite atlas (256x128 -> 8x4 cells of 32x32)
// Every frame is painted pixel-by-pixel with stepped hand-crafted ramps & dark charcoal outlines
// (zero blurry radial gradients).

import { createRng, fbm2D } from './math.js';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;
export const CELL_SIZE = 32;

// Sprite indices (row * 8 + col):
// Row 0 (0..7):  Metal Slug Chunky Fireball animation (8 frames: flash -> yellow-orange lobes -> crimson rim -> dark-outlined embers)
// Row 1 (8..15): Billowing Pixel Smoke Plume animation (8 frames: warm soot -> cool charcoal puffs with sunlit upper rim & dark outline)
// Row 2 (16..23):
//   16: Muzzle Flash Star A (chunky warm gold)
//   17: Muzzle Flash Star B (rotated)
//   18: Crisp Pixel Spark / Tracer Bolt
//   19: Thruster Plasma Core (blue-white / amber)
//   20: Shockwave Impact Ring (chunky pixel ring)
//   21: Plasma Blade Slash Arc (cyan-white)
//   22: Glowing Missile Exhaust Puff
//   23: Charred Metal Shrapnel Chunk
// Row 3 (24..31):
//   24..27: Rising Secondary Fire Lobe variants (for layered Metal Slug pillars)
//   28..31: Water Splash / Dust Plume frames

export function createVfxAtlasCanvas() {
  const W = ATLAS_COLS * CELL_SIZE;
  const H = ATLAS_ROWS * CELL_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;

  function setPx(cellIdx, x, y, r, g, b, a = 255) {
    if (x < 0 || x >= CELL_SIZE || y < 0 || y >= CELL_SIZE) return;
    const col = cellIdx % ATLAS_COLS;
    const row = Math.floor(cellIdx / ATLAS_COLS);
    const gx = col * CELL_SIZE + x;
    const gy = row * CELL_SIZE + y;
    const i = (gy * W + gx) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }

  function getAlpha(cellIdx, x, y) {
    if (x < 0 || x >= CELL_SIZE || y < 0 || y >= CELL_SIZE) return 0;
    const col = cellIdx % ATLAS_COLS;
    const row = Math.floor(cellIdx / ATLAS_COLS);
    return data[((row * CELL_SIZE + y) * W + (col * CELL_SIZE + x)) * 4 + 3];
  }

  // Add a 1px crisp dark pixel outline around opaque pixels in a cell
  function addOutline(cellIdx, r, g, b, a = 240) {
    const toOutline = [];
    for (let y = 0; y < CELL_SIZE; y++) {
      for (let x = 0; x < CELL_SIZE; x++) {
        if (getAlpha(cellIdx, x, y) === 0) {
          if (
            getAlpha(cellIdx, x + 1, y) > 128 ||
            getAlpha(cellIdx, x - 1, y) > 128 ||
            getAlpha(cellIdx, x, y + 1) > 128 ||
            getAlpha(cellIdx, x, y - 1) > 128
          ) {
            toOutline.push([x, y]);
          }
        }
      }
    }
    for (const [x, y] of toOutline) {
      setPx(cellIdx, x, y, r, g, b, a);
    }
  }

  // Helper: render lumpy multi-blob Metal Slug cloud/fireball into a cell
  function drawFireballFrame(cellIdx, frameIndex, seedOffset = 0) {
    const rng = createRng(9001 + frameIndex * 137 + seedOffset);
    const t = frameIndex / 7; // 0 -> 1
    // Lobes expand and separate as t increases
    const lobes = [];
    const lobeCount = 7;
    for (let i = 0; i < lobeCount; i++) {
      const ang = (i / lobeCount) * Math.PI * 2 + frameIndex * 0.35 + seedOffset;
      const dist = (i === 0 ? 0 : (3.2 + t * 5.8 + rng() * 2.2));
      const rad = (i === 0 ? 9.5 - t * 3.0 : (5.8 + rng() * 2.8) * (1.0 - t * 0.36));
      lobes.push({
        cx: 15.5 + Math.cos(ang) * dist,
        cy: 15.5 + Math.sin(ang) * dist * 0.92 - t * 1.5,
        r: Math.max(2.2, rad),
      });
    }

    // Metal Slug signature palette ramp:
    // 0: blinding cream-white, 1: lemon-gold, 2: vivid tangerine, 3: flame red-orange, 4: deep crimson, 5: charred soot
    const palette = [
      [255, 252, 224],
      [255, 222, 74],
      [255, 138, 30],
      [226, 62, 26],
      [148, 28, 30],
      [58, 36, 38],
    ];

    for (let y = 1; y < CELL_SIZE - 1; y++) {
      for (let x = 1; x < CELL_SIZE - 1; x++) {
        // Compute max metaball field across lobes
        let field = 0;
        for (const lb of lobes) {
          const dx = x - lb.cx;
          const dy = y - lb.cy;
          const d = Math.hypot(dx, dy);
          const v = 1.0 - d / lb.r;
          if (v > field) field = v;
        }
        // Organic billowy edge perturbation
        const n = fbm2D(x * 0.24 + seedOffset, y * 0.24 + frameIndex * 0.9, 3);
        const f = field + (n - 0.5) * 0.34;

        // Cut interior holes in late dissipation frames (classic Metal Slug curling smoke rings)
        const centerDist = Math.hypot(x - 15.5, y - 16.5) / 14;
        const holeCut = t > 0.55 ? (t - 0.55) * 1.65 * (1.0 - centerDist) : 0;
        const val = f - holeCut;

        if (val > 0.08) {
          // Bias upper-left brighter (sunset/heat core), bottom-right darker (heavy soot underbelly)
          const sunBias = ((16 - x) * 0.012 + (16 - y) * 0.018);
          const heat = val * 1.35 + sunBias - t * 0.85;
          let idx;
          if (frameIndex === 0 && heat > 0.35) idx = 0;
          else if (heat > 0.72) idx = 0;
          else if (heat > 0.48) idx = 1;
          else if (heat > 0.28) idx = 2;
          else if (heat > 0.12) idx = 3;
          else if (heat > -0.04) idx = 4;
          else idx = 5;

          const c = palette[idx];
          setPx(cellIdx, x, y, c[0], c[1], c[2], 255);
        }
      }
    }
    // Signature crisp dark-brown/charcoal outline
    addOutline(cellIdx, 32, 20, 22, 245);
  }

  // Row 0: 8-frame Metal Slug fireball
  for (let f = 0; f < 8; f++) {
    drawFireballFrame(f, f, 0);
  }

  // Row 3 (24..27): Secondary fiery ember/lobe frames
  for (let f = 0; f < 4; f++) {
    drawFireballFrame(24 + f, f + 1, 77 + f * 31);
  }

  // Row 1 (8..15): Billowing chunky Metal Slug smoke puffs (warm ash top -> cold slate belly)
  for (let f = 0; f < 8; f++) {
    const cellIdx = 8 + f;
    const t = f / 7;
    const rng = createRng(4040 + f * 53);
    const puffs = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + f * 0.4;
      const dist = i === 0 ? 0 : 2.8 + t * 5.4 + rng() * 1.8;
      const rad = (i === 0 ? 8.2 : 6.2) * (1.0 - t * 0.32);
      puffs.push({ cx: 15.5 + Math.cos(a) * dist, cy: 15.5 + Math.sin(a) * dist, r: rad });
    }
    // Stepped smoke ramp (warm sunlit ash highlight -> cool ruined slate shadow)
    const smokeRamp = [
      [182, 166, 152],
      [130, 126, 130],
      [88, 90, 98],
      [56, 58, 66],
    ];
    for (let y = 1; y < CELL_SIZE - 1; y++) {
      for (let x = 1; x < CELL_SIZE - 1; x++) {
        let field = 0;
        for (const p of puffs) {
          const v = 1.0 - Math.hypot(x - p.cx, y - p.cy) / p.r;
          if (v > field) field = v;
        }
        const n = fbm2D(x * 0.25 + f * 3.1, y * 0.25, 3);
        const hole = t > 0.5 ? (t - 0.5) * 1.35 * (1.0 - Math.hypot(x - 15.5, y - 15.5) / 14) : 0;
        const val = field + (n - 0.5) * 0.28 - hole;
        if (val > 0.14) {
          const lit = val * 0.9 + (16 - x) * 0.018 + (16 - y) * 0.025;
          let idx = 3;
          if (lit > 0.65) idx = 0;
          else if (lit > 0.42) idx = 1;
          else if (lit > 0.22) idx = 2;
          const c = smokeRamp[idx];
          const alpha = t > 0.72 ? Math.round(255 * (1.0 - (t - 0.72) / 0.35)) : 255;
          setPx(cellIdx, x, y, c[0], c[1], c[2], Math.max(90, alpha));
        }
      }
    }
    if (f < 6) addOutline(cellIdx, 30, 32, 38, 220);
  }

  // Cell 16 & 17: Crisp Muzzle Flash Stars
  for (let variant = 0; variant < 2; variant++) {
    const cellIdx = 16 + variant;
    const rot = variant * 0.42;
    for (let y = 0; y < CELL_SIZE; y++) {
      for (let x = 0; x < CELL_SIZE; x++) {
        const dx = x - 15.5, dy = y - 15.5;
        const r = Math.hypot(dx, dy);
        const a = Math.atan2(dy, dx) + rot;
        const spikes = Math.pow(Math.abs(Math.cos(a * 2.5)), 3.0) * 10.5 + 4.0;
        if (r < spikes) {
          if (r < spikes * 0.42) setPx(cellIdx, x, y, 255, 253, 232, 255);
          else if (r < spikes * 0.75) setPx(cellIdx, x, y, 255, 214, 72, 255);
          else setPx(cellIdx, x, y, 244, 118, 28, 255);
        }
      }
    }
  }

  // Cell 18: Sleek Flattened American Football Tracer (pointed tips on both ends, ~2.6:1 ratio, pure white for 100% saturated tinting!)
  // Uses exact lenticular football curve |dy| <= H * (1 - (dx/L)^2) so tips are sharp & aerodynamic with zero blobby ends!
  for (let y = 0; y < CELL_SIZE; y++) {
    for (let x = 0; x < CELL_SIZE; x++) {
      const u = Math.abs(x - 15.5) / 13.2; // 0 at center -> 1 at pointed tips
      if (u < 1.0) {
        const halfH = 5.1 * (1.0 - u * u);
        const v = Math.abs(y - 15.5);
        if (v <= halfH) {
          setPx(18, x, y, 255, 255, 255, 255);
        }
      }
    }
  }

  // Cell 19: Booster Plasma Flame Core
  for (let y = 0; y < CELL_SIZE; y++) {
    for (let x = 0; x < CELL_SIZE; x++) {
      const dx = (x - 15.5) / 7.5;
      const dy = (y - 15.5) / 7.5;
      const d = Math.hypot(dx, dy);
      if (d < 1.0) {
        if (d < 0.42) setPx(19, x, y, 255, 252, 240, 255);
        else if (d < 0.72) setPx(19, x, y, 255, 196, 76, 255);
        else setPx(19, x, y, 235, 96, 36, 230);
      }
    }
  }

  // Cell 20: Crisp Pixel Shockwave Impact Ring
  for (let y = 0; y < CELL_SIZE; y++) {
    for (let x = 0; x < CELL_SIZE; x++) {
      const r = Math.hypot(x - 15.5, y - 15.5);
      if (r >= 10.2 && r <= 13.8) {
        if (r >= 11.2 && r <= 12.6) setPx(20, x, y, 255, 245, 210, 240);
        else setPx(20, x, y, 245, 165, 74, 200);
      }
    }
  }

  // Cell 21: Cyan-White Plasma Blade Arc
  for (let y = 0; y < CELL_SIZE; y++) {
    for (let x = 0; x < CELL_SIZE; x++) {
      const dx = x - 15.5, dy = y - 15.5;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      if (r > 7.5 && r < 14.5 && a > -1.35 && a < 1.35) {
        const edge = 1.0 - Math.abs(r - 11.5) / 3.2;
        if (edge > 0.55) setPx(21, x, y, 236, 255, 255, 255);
        else if (edge > 0.2) setPx(21, x, y, 108, 236, 255, 245);
        else setPx(21, x, y, 36, 152, 224, 210);
      }
    }
  }

  // Cell 22: Crisp White-Gold Missile Exhaust Puff
  for (let y = 0; y < CELL_SIZE; y++) {
    for (let x = 0; x < CELL_SIZE; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 9.0;
      const n = fbm2D(x * 0.3, y * 0.3, 2);
      if (d + (n - 0.5) * 0.32 < 0.9) {
        if (d < 0.45) setPx(22, x, y, 236, 228, 216, 235);
        else setPx(22, x, y, 166, 162, 166, 210);
      }
    }
  }

  // Cell 23: Charred Shrapnel / Rubble Chunk
  for (let y = 9; y <= 22; y++) {
    for (let x = 9; x <= 22; x++) {
      const d = Math.hypot((x - 15.5) * 1.15, (y - 15.5) * 0.9);
      const n = fbm2D(x * 0.4 + 9, y * 0.4, 2);
      if (d + (n - 0.5) * 3.0 < 5.5) {
        if (y < 14) setPx(23, x, y, 160, 148, 134, 255);
        else setPx(23, x, y, 76, 74, 80, 255);
      }
    }
  }
  addOutline(23, 24, 24, 28, 255);

  // Cells 28..31: Water Splash & Concrete Dust Plumes
  for (let f = 0; f < 4; f++) {
    const cellIdx = 28 + f;
    const t = f / 3;
    for (let y = 2; y < CELL_SIZE - 2; y++) {
      for (let x = 2; x < CELL_SIZE - 2; x++) {
        const dx = (x - 15.5) / (6.5 + t * 5.0);
        const dy = (y - 15.5) / (6.5 + t * 5.0);
        const d = Math.hypot(dx, dy);
        const n = fbm2D(x * 0.32 + f * 5.2, y * 0.32, 3);
        if (d + (n - 0.5) * 0.45 < 0.95 && d > t * 0.45) {
          if (y < 16) setPx(cellIdx, x, y, 222, 236, 242, 230);
          else setPx(cellIdx, x, y, 146, 174, 186, 200);
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}
