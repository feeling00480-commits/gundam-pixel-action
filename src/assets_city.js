// Procedural Ruined Urban Megacity Generator (UC 0079 Ground Warfare District):
//   1. 1024x1024 Pixel-Art Urban Ground Textures (Cracked Asphalt, Sidewalks, Strict WaterMask, GrassMask)
//   2. 40,000 Rooted Directional Grass Blades (strictly outside WaterMask, 3-6px tonal clumps)
//   3. Rich Ruined Urban Cover & Architecture:
//      - Collapsed Highway Overpass (jumpable deck Z = 26)
//      - Multi-story Brutalist Ruined Buildings (rooftops & shattered windows)
//      - L-Shaped Bombed-Out Ruin Walls (brick/concrete corner cover + rubble mounds)
//      - Concrete Rubble Walls, Industrial Shipping Containers, Bent Streetlamps & Steel Pylons

import { WORLD_W, WORLD_H, createRng, fbm2D, clamp, smoothstep } from './math.js';
import { VoxelGrid, MAT } from './voxel.js';

export function generateRuinedCityMap() {
  const W = WORLD_W;
  const H = WORLD_H;
  const albedo = new Uint8Array(W * H * 4);
  const masks = new Uint8Array(W * H * 4); // R: waterMask, G: grassMask, B: waterEdgeFoam, A: roadMask
  const waterBool = new Uint8Array(W * H);

  // Flooded street craters & sunken avenue puddles distributed across the expanded 1536x1536 district
  const puddles = [
    { x: 660,  y: 798,  rx: 96, ry: 50, rot: -0.18 },
    { x: 920,  y: 720,  rx: 86, ry: 46, rot: 0.20 },
    { x: 520,  y: 660,  rx: 68, ry: 40, rot: 0.12 },
    { x: 810,  y: 915,  rx: 76, ry: 38, rot: -0.10 },
    { x: 1080, y: 840,  rx: 74, ry: 44, rot: 0.28 },
    { x: 750,  y: 560,  rx: 62, ry: 36, rot: -0.22 },
    { x: 340,  y: 370,  rx: 76, ry: 44, rot: 0.15 },
    { x: 1180, y: 365,  rx: 78, ry: 42, rot: -0.24 },
    { x: 350,  y: 1150, rx: 82, ry: 46, rot: -0.14 },
    { x: 1175, y: 1160, rx: 80, ry: 44, rot: 0.22 },
    { x: 360,  y: 780,  rx: 72, ry: 40, rot: -0.08 },
    { x: 1190, y: 760,  rx: 74, ry: 42, rot: 0.16 },
    { x: 775,  y: 330,  rx: 68, ry: 38, rot: 0.08 },
    { x: 760,  y: 1210, rx: 72, ry: 38, rot: -0.16 },
  ];

  const CX = W * 0.5;
  const CY = H * 0.5;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const o = idx * 4;

      // 3x3 Ruined Megacity Street Grid: Central Grand Boulevards + Outer Ring Cross-Streets
      const distMainEW = Math.abs(y - CY);
      const distMainNS = Math.abs(x - CX);
      const distSubEW = Math.min(Math.abs(y - 340), Math.abs(y - (H - 340)));
      const distSubNS = Math.min(Math.abs(x - 340), Math.abs(x - (W - 340)));

      const onMainEW = distMainEW < 112;
      const onMainNS = distMainNS < 88;
      const onSubEW = distSubEW < 52;
      const onSubNS = distSubNS < 52;
      const onRoadEW = onMainEW || onSubEW;
      const onRoadNS = onMainNS || onSubNS;
      const onRoad = onRoadEW || onRoadNS;
      const onSidewalk = !onRoad && (
        distMainEW < 144 || distMainNS < 120 ||
        distSubEW < 76 || distSubNS < 76
      );

      const nLarge = fbm2D(x * 0.011, y * 0.011, 3);
      const nMed = fbm2D(x * 0.044 + 31.4, y * 0.044 + 17.2, 2);
      const nFine = fbm2D(x * 0.16 + 7.1, y * 0.16 + 9.3, 1);

      const crackRaw = Math.abs(fbm2D(x * 0.036 + 5.2, y * 0.036 + 11.8, 2) - 0.5);
      const isCrack = crackRaw < 0.020;

      let inWater = false;
      for (let pi = 0; pi < puddles.length; pi++) {
        const p = puddles[pi];
        const dx = x - p.x;
        const dy = y - p.y;
        const maxR = p.rx * 1.35;
        if (dx > maxR || dx < -maxR || dy > maxR || dy < -maxR) continue;
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        const rx = (dx * c - dy * s) / p.rx;
        const ry = (dx * s + dy * c) / p.ry;
        const d = Math.hypot(rx, ry) + (nMed - 0.5) * 0.42 + (nFine - 0.5) * 0.12;
        if (d < 0.86) {
          inWater = true;
          break;
        }
      }
      waterBool[idx] = inWater ? 1 : 0;

      let r, g, b;
      if (onRoad) {
        const grain = (nFine - 0.5) * 20 + (nLarge - 0.5) * 18;
        r = 62 + grain;
        g = 67 + grain;
        b = 74 + grain * 1.05;

        const centerLineEW = !onRoadNS && ((Math.abs(distMainEW - 3) < 2) || (onSubEW && Math.abs(distSubEW - 2) < 1.5));
        const dashLaneEW = !onRoadNS && onMainEW && Math.abs(distMainEW - 56) < 1.5 && (Math.floor(x / 22) % 2 === 0);
        const centerLineNS = !onRoadEW && ((Math.abs(distMainNS - 3) < 2) || (onSubNS && Math.abs(distSubNS - 2) < 1.5));
        const crosswalk =
          (Math.abs(distMainNS - 98) < 12 && distMainEW < 98 && (Math.floor(y / 10) % 2 === 0)) ||
          (Math.abs(distMainEW - 122) < 12 && distMainNS < 76 && (Math.floor(x / 10) % 2 === 0));

        if ((centerLineEW || centerLineNS) && nMed > 0.34) {
          r = 152 + grain * 0.5; g = 124 + grain * 0.5; b = 64;
        } else if ((dashLaneEW || crosswalk) && nMed > 0.38) {
          r = 132 + grain * 0.5; g = 136 + grain * 0.5; b = 138 + grain * 0.5;
        }
        if (isCrack) { r *= 0.54; g *= 0.55; b *= 0.58; }
      } else if (onSidewalk) {
        const seam = (x % 20 === 0 || y % 20 === 0);
        const grain = (nFine - 0.5) * 16 + (nLarge - 0.5) * 14;
        r = 96 + grain;
        g = 99 + grain;
        b = 102 + grain;
        if (seam || isCrack) { r *= 0.62; g *= 0.64; b *= 0.66; }
      } else {
        const soilMix = smoothstep(0.36, 0.62, nLarge);
        const grain = (nFine - 0.5) * 22;
        r = (84 * (1 - soilMix) + 52 * soilMix) + grain;
        g = (86 * (1 - soilMix) + 60 * soilMix) + grain;
        b = (88 * (1 - soilMix) + 50 * soilMix) + grain;
      }

      let grassMask = 0;
      if (!inWater) {
        if (!onRoad && !onSidewalk) {
          grassMask = smoothstep(0.24, 0.58, nLarge * 0.7 + nMed * 0.3);
        } else if (onSidewalk) {
          const nearCurb = Math.abs(distMainEW - 114) < 10 || Math.abs(distMainNS - 90) < 10 || Math.abs(distSubEW - 54) < 8 || Math.abs(distSubNS - 54) < 8;
          const seam = (x % 20 <= 1 || y % 20 <= 1);
          grassMask = nearCurb ? smoothstep(0.28, 0.62, nMed) * 0.94 : (seam || isCrack ? 0.68 : smoothstep(0.55, 0.78, nMed) * 0.52);
        } else {
          if (isCrack && nLarge > 0.34) grassMask = 0.75;
          else if (nLarge > 0.65 && nMed > 0.46) grassMask = 0.68;
        }
      }

      if (grassMask > 0.35 && !inWater) {
        r = r * 0.72 + 26 * 0.28;
        g = g * 0.72 + 44 * 0.28;
        b = b * 0.72 + 28 * 0.28;
      }

      albedo[o + 0] = clamp(Math.round(r), 0, 255);
      albedo[o + 1] = clamp(Math.round(g), 0, 255);
      albedo[o + 2] = clamp(Math.round(b), 0, 255);
      albedo[o + 3] = 255;

      masks[o + 0] = inWater ? 255 : 0;
      masks[o + 1] = clamp(Math.round(grassMask * 255), 0, 255);
      masks[o + 2] = 0;
      masks[o + 3] = onRoad ? 255 : 0;
    }
  }

  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const idx = y * W + x;
      const o = idx * 4;
      if (waterBool[idx]) {
        const nearDry =
          !waterBool[idx - 1] || !waterBool[idx + 1] ||
          !waterBool[idx - W] || !waterBool[idx + W] ||
          !waterBool[idx - 2] || !waterBool[idx + 2] ||
          !waterBool[idx - W * 2] || !waterBool[idx + W * 2];
        if (nearDry) masks[o + 2] = 255;
      } else {
        const nearWet =
          waterBool[idx - 2] || waterBool[idx + 2] ||
          waterBool[idx - W * 2] || waterBool[idx + W * 2];
        if (nearWet) {
          albedo[o + 0] = Math.round(albedo[o + 0] * 0.68);
          albedo[o + 1] = Math.round(albedo[o + 1] * 0.70);
          albedo[o + 2] = Math.round(albedo[o + 2] * 0.75);
          masks[o + 1] = 0;
        }
      }
    }
  }

  return {
    width: W,
    height: H,
    albedo,
    masks,
    isWater(wx, wy) {
      const ix = clamp(Math.round(wx), 0, W - 1);
      const iy = clamp(Math.round(wy), 0, H - 1);
      return waterBool[iy * W + ix] === 1;
    },
    getGrassMask(wx, wy) {
      const ix = clamp(Math.round(wx), 0, W - 1);
      const iy = clamp(Math.round(wy), 0, H - 1);
      return masks[(iy * W + ix) * 4 + 1] / 255;
    },
  };
}

export function buildGrassFieldData(cityMap, buildingFootprints, targetCount = 40000) {
  const rng = createRng(20261217);
  const blades = [];

  const inBuilding = (x, y) => {
    for (const b of buildingFootprints) {
      if (x >= b.x0 - 2 && x <= b.x1 + 2 && y >= b.y0 - 2 && y <= b.y1 + 2) return true;
    }
    return false;
  };

  let attempts = 0;
  const maxAttempts = targetCount * 8;
  while (blades.length < targetCount * 6 && attempts < maxAttempts) {
    attempts++;
    const x = 110 + rng() * (WORLD_W - 220);
    const y = 110 + rng() * (WORLD_H - 220);
    if (cityMap.isWater(x, y)) continue;
    const gm = cityMap.getGrassMask(x, y);
    if (gm < 0.14 || rng() > gm) continue;
    if (inBuilding(x, y)) continue;

    const clumpTone = fbm2D(Math.floor(x / 5) * 0.45, Math.floor(y / 5) * 0.45, 2);
    const h = 5.4 + rng() * 6.8 * (0.65 + gm * 0.45);
    const phase = rng() * Math.PI * 2;
    const dry = clamp(fbm2D(x * 0.025 + 19, y * 0.025 + 4, 2) * 1.25 - 0.15, 0, 1);

    blades.push(x, y, h, clumpTone, phase, dry);
  }

  return { data: new Float32Array(blades), count: blades.length / 6 };
}

// Rich Ruined Urban Cover & Architecture Pack
export function buildRuinedStructures() {
  const scale = 1.0;

  // 1. Collapsed Concrete Highway Overpass (elevated deck at Z = 24..28)
  const overpass = new VoxelGrid();
  for (const px of [-38, 38]) {
    overpass.box(px - 6, -10, 0, px + 6, 10, 22, '#6d7278', MAT.CONCRETE, 0.07);
    overpass.box(px - 8, -12, 0, px + 8, 12, 4, '#585d63', MAT.CONCRETE, 0.06);
  }
  overpass.box(-58, -17, 22, 58, 17, 27, '#767a80', MAT.CONCRETE, 0.06);
  overpass.box(-56, -15, 27, 56, 15, 28, '#4e545d', MAT.CONCRETE, 0.05);
  overpass.box(-48, -1, 28, 42, 1, 28, '#c29944', MAT.CONCRETE);
  overpass.box(-56, -17, 28, 22, -15, 32, '#868a90', MAT.CONCRETE, 0.06);
  overpass.box(-30, 15, 28, 52, 17, 32, '#868a90', MAT.CONCRETE, 0.06);
  overpass.carveBox(46, -17, 22, 58, -2, 32);
  overpass.carveBox(50, -17, 22, 58, 17, 32);
  for (let i = 0; i < 6; i++) {
    const ry = -12 + i * 4.5;
    overpass.box(46, Math.round(ry), 25, 62 + (i % 3) * 3, Math.round(ry), 25, '#6b3b27', MAT.RUST);
  }
  overpass.box(-46, 16, 22, -18, 17, 28, '#384c32', MAT.FOLIAGE, 0.08);
  overpass.box(10, 16, 20, 30, 17, 27, '#3f5436', MAT.FOLIAGE, 0.08);

  // 2. Ruined Brutalist Corner Building (shattered windows, balconies, rebar, HVAC)
  function buildRuinBuilding(seedShift, heightZ = 34) {
    const g = new VoxelGrid();
    const rng = createRng(700 + seedShift);
    const W = 25, D = 21;
    g.box(-W, -D, 0, W, D, heightZ, '#72767b', MAT.CONCRETE, 0.07);
    g.carveBox(-W + 3, -D + 3, 2, W - 3, D - 3, heightZ - 3);
    for (let floorZ = 6; floorZ < heightZ - 8; floorZ += 13) {
      // Concrete floor ledge / balcony trim
      g.box(-W - 1, -D - 1, floorZ - 1, W + 1, D + 1, floorZ, '#5e6369', MAT.CONCRETE, 0.05);
      for (let wx = -W + 6; wx <= W - 8; wx += 10) {
        g.carveBox(wx, D - 3, floorZ, wx + 5, D + 2, floorZ + 7);
        g.carveBox(wx, -D - 2, floorZ, wx + 5, -D + 3, floorZ + 7);
        g.box(wx, D - 1, floorZ, wx + 2, D - 1, floorZ + 1, '#3b5466', MAT.GLASS);
      }
    }
    for (let z = heightZ - 14; z <= heightZ + 2; z++) {
      const cut = Math.floor((z - (heightZ - 14)) * 1.15);
      g.carveBox(W - cut - 4, D - cut - 4, z, W + 2, D + 2, z);
    }
    for (let i = 0; i < 4; i++) {
      const rx = W - 12 + i * 3;
      g.box(rx, D - 10, heightZ - 6, rx, D - 10, heightZ + 6 + Math.floor(rng() * 6), '#663a28', MAT.RUST);
    }
    g.box(-W + 5, -D + 5, heightZ + 1, -W + 14, -D + 13, heightZ + 7, '#5a6068', MAT.METAL_SPEC, 0.05);
    g.box(-W + 2, -D + 2, heightZ + 1, W - 12, -D + 3, heightZ + 4, '#83878c', MAT.CONCRETE, 0.05);
    g.box(-W, D - 1, 0, W - 6, D + 1, 5, '#3b4f34', MAT.FOLIAGE, 0.08);
    return g.bake(scale);
  }

  // 3. L-Shaped Bombed-Out Ruin Corner Wall (tactical cover with shattered window & rubble!)
  const lRuin = new VoxelGrid();
  lRuin.box(-18, -14, 0, 16, -9, 20, '#7a7874', MAT.CONCRETE, 0.08);
  lRuin.box(-18, -14, 0, -13, 14, 18, '#73726e', MAT.CONCRETE, 0.08);
  // Shattered doorway & window cutout
  lRuin.carveBox(-4, -15, 5, 6, -8, 14);
  lRuin.carveBox(6, -15, 13, 17, -8, 21);
  lRuin.carveBox(-19, 4, 10, -12, 15, 19);
  // Rubble mound & rusted girders inside corner
  lRuin.box(-12, -8, 0, 2, 4, 4, '#646464', MAT.CONCRETE, 0.12);
  lRuin.box(-10, -6, 4, -2, 0, 7, '#6f6c68', MAT.CONCRETE, 0.10);
  lRuin.box(8, -11, 13, 8, -11, 21, '#6b3b27', MAT.RUST);
  lRuin.box(-15, 6, 10, -15, 6, 17, '#6b3b27', MAT.RUST);
  lRuin.box(-17, -14, 0, 12, -13, 4, '#3c5236', MAT.FOLIAGE, 0.09);

  // 4. Industrial Corrugated Shipping Container (great tactical cover along the avenue!)
  function buildContainer(colorHex) {
    const g = new VoxelGrid();
    g.box(-18, -8, 0, 18, 8, 15, colorHex, MAT.RUST, 0.05);
    // Vertical corrugation ribs
    for (let x = -15; x <= 15; x += 4) {
      g.box(x, -9, 1, x, 9, 14, colorHex, MAT.METAL_SPEC, 0.04);
    }
    // Rusted top grime & corner steel posts
    g.box(-18, -8, 15, 18, 8, 15, '#594235', MAT.RUST, 0.09);
    g.box(-18, -8, 0, -17, -7, 15, '#3b3e42', MAT.METAL_SPEC);
    g.box(17, 7, 0, 18, 8, 15, '#3b3e42', MAT.METAL_SPEC);
    return g.bake(scale);
  }

  // 5. Crumbling Concrete Rubble Wall
  const rubbleWall = new VoxelGrid();
  rubbleWall.box(-18, -4, 0, 18, 4, 13, '#787b80', MAT.CONCRETE, 0.08);
  rubbleWall.carveBox(4, -5, 8, 19, 5, 14);
  rubbleWall.carveBox(-19, -5, 9, -8, 5, 14);
  rubbleWall.box(-6, 0, 13, -6, 0, 19, '#6c3e2b', MAT.RUST);
  rubbleWall.box(2, 0, 13, 2, 0, 17, '#6c3e2b', MAT.RUST);
  rubbleWall.box(-14, 3, 0, 10, 5, 4, '#3c5035', MAT.FOLIAGE, 0.09);

  // 6. Rusted Bent Streetlamp
  const streetlamp = new VoxelGrid();
  streetlamp.box(-2, -2, 0, 2, 2, 4, '#5a5f66', MAT.CONCRETE);
  streetlamp.box(-1, -1, 4, 1, 1, 29, '#4a4e54', MAT.RUST);
  streetlamp.box(-1, 0, 28, 1, 10, 30, '#4a4e54', MAT.RUST);
  streetlamp.box(-2, 8, 27, 2, 11, 29, '#ffba52', MAT.EMISSIVE_AMBER);

  // 7. Reinforced Concrete Military Pillbox Bunker (UC 0079 crossroads hardpoint!)
  const pillboxBunker = new VoxelGrid();
  pillboxBunker.box(-16, -12, 0, 16, 12, 14, '#6d7276', MAT.CONCRETE, 0.08);
  pillboxBunker.box(-18, -14, 12, 18, 14, 16, '#7c8185', MAT.CONCRETE, 0.06); // overhanging blast roof
  pillboxBunker.carveBox(-11, 9, 7, 11, 14, 11);                              // horizontal armored firing embrasure
  pillboxBunker.box(-11, 8, 7, 11, 9, 11, '#1d2126', MAT.METAL_SPEC);
  pillboxBunker.box(-14, -10, 16, -4, 4, 18, '#8b8168', MAT.CONCRETE, 0.09);  // roof sandbag trim
  pillboxBunker.box(8, -8, 16, 10, -6, 26, '#484d54', MAT.METAL_SPEC);        // comms antenna mast
  pillboxBunker.box(-15, 11, 0, 14, 13, 4, '#3c5035', MAT.FOLIAGE, 0.09);

  // 8. Twin Weathered Industrial Storage Silos (cylindrical silhouette cover!)
  const industrialSilo = new VoxelGrid();
  industrialSilo.box(-18, -10, 0, 18, 10, 3, '#5c6066', MAT.CONCRETE, 0.07);
  industrialSilo.cylinderZ(-8, 0, 3, 24, 7.6, '#7b7f82', MAT.METAL_SPEC);
  industrialSilo.cylinderZ(8, 0, 3, 21, 7.2, '#6f7378', MAT.METAL_SPEC);
  industrialSilo.cylinderZ(-8, 0, 15, 17, 7.8, '#b57b34', MAT.RUST); // weathered hazard band
  industrialSilo.cylinderZ(8, 0, 13, 15, 7.4, '#8a4033', MAT.RUST);
  industrialSilo.box(-12, -3, 22, 12, 3, 24, '#474c52', MAT.RUST);   // steel top catwalk bridge
  industrialSilo.box(-16, 8, 0, 14, 10, 4, '#3a4d33', MAT.FOLIAGE, 0.09);

  // 9. Collapsed Concrete Highway Slab & Exposed Rebar Ramp (diagonal low cover!)
  const collapsedBridge = new VoxelGrid();
  collapsedBridge.angledBox(0, 0, 6.5, 19.0, 9.5, 3.2, 0, -0.26, 0.08, '#73777d', MAT.CONCRETE);
  collapsedBridge.box(-18, -8, 0, -6, 8, 8, '#5f6369', MAT.CONCRETE, 0.10);
  collapsedBridge.box(-14, -6, 0, 12, 6, 3, '#54585e', MAT.CONCRETE, 0.11);
  for (let i = -2; i <= 2; i++) {
    collapsedBridge.box(16, i * 3, 8, 23 + Math.abs(i), i * 3, 8, '#6e3d29', MAT.RUST);
  }
  collapsedBridge.box(-14, 7, 0, 8, 9, 4, '#3c5236', MAT.FOLIAGE, 0.09);

  // 10. Bombed-Out Steel Radar / Guard Tower Base (skeletal industrial frame + beacon!)
  const watchTower = new VoxelGrid();
  watchTower.box(-12, -12, 0, 12, 12, 5, '#64686e', MAT.CONCRETE, 0.08);
  for (const sx of [-9, 9]) {
    for (const sy of [-9, 9]) {
      watchTower.box(sx - 1, sy - 1, 5, sx + 1, sy + 1, 21, '#484c52', MAT.RUST);
    }
  }
  watchTower.box(-10, -10, 14, 10, 10, 16, '#595d63', MAT.METAL_SPEC, 0.05); // mid steel deck
  watchTower.box(-8, -8, 21, 8, 8, 23, '#4f555c', MAT.METAL_SPEC, 0.05);     // top radar deck
  watchTower.box(-5, -4, 23, 5, 4, 28, '#6a7078', MAT.ARMOR_MATTE);          // comms box
  watchTower.box(-1, -1, 28, 1, 1, 31, '#ff6830', MAT.EMISSIVE_AMBER);       // warning beacon

  return {
    overpass: overpass.bake(scale),
    ruinA: buildRuinBuilding(11, 34),
    ruinB: buildRuinBuilding(29, 28),
    lRuin: lRuin.bake(scale),
    containerRed: buildContainer('#7d3e34'),
    containerTeal: buildContainer('#3f5e63'),
    containerOlive: buildContainer('#536147'),
    rubbleWall: rubbleWall.bake(scale),
    streetlamp: streetlamp.bake(scale),
    pillboxBunker: pillboxBunker.bake(scale),
    industrialSilo: industrialSilo.bake(scale),
    collapsedBridge: collapsedBridge.bake(scale),
    watchTower: watchTower.bake(scale),
  };
}
