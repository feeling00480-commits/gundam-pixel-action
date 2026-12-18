// Playable Master-Grade FHD Pixel Mobile Suits:
//   1. ZEON: MS-06J Zaku II (7-part articulated, 44-voxel heroic legs, 100% sealed joints)
//   2. EFSF: RGM-79[G] Ground Type GM (official 08th MS Team colors & details, full playable weapon kit!)
//
// Coordinate convention per part:
//   +Y = forward (direction facing), +Z = up, -X = unit's right side, +X = unit's left side

import { VoxelGrid, MAT } from './voxel.js';

const ZAKU = {
  green:      '#64a678',
  greenLight: '#82c295',
  greenDark:  '#437353',
  olive:      '#3c5338',
  oliveLight: '#506c4a',
  oliveDark:  '#283825',
  charcoal:   '#22272b',
  gunmetal:   '#3b424a',
  gunBright:  '#6c7682',
  whiteMark:  '#e2e6dc',
  monoEye:    '#ff2259',
  monoCore:   '#ffd6e2',
  heatCore:   '#fff6c2',
  heatHot:    '#ff8418',
  podOlive:   '#536b52',
  missileTip: '#d63e2e',
};

// Official 08th MS Team RGM-79[G] Ground Type GM palette (from 08_ef43811240.png)
const GM = {
  tan:        '#d8ceb6', // Warm sandy desert tan primary armor
  tanBright:  '#eae2ce', // Sunlit bevel highlights
  tanShade:   '#b0a68e', // Recessed armor panels
  brick:      '#c95830', // Official 08th MS Team brick-red chest flanks, chin & boots!
  brickBright:'#df7046',
  brickDark:  '#943c1e',
  yellowMark: '#e8c454', // Upper-right chest triangle emblem
  frame:      '#2b3139', // Dark charcoal head crest, cheek vents, backpack, joints & knee frame
  rifle:      '#3e4752', // 100mm Machine Gun / Rocket Launcher / 180mm Cannon
  rifleLight: '#6e7884',
  visor:      '#2cf2ca', // Bright cyan-turquoise recessed panoramic visor!
  visorBright:'#b8fff2',
  saberCore:  '#f2ffff', // Blazing white-hot Beam Saber core
  saberGlow:  '#ff5488', // Classic UC EFSF hot pink-magenta beam glow!
};

// ======================== 1. PLAYABLE ZEON: MS-06J ZAKU II ========================
export function buildZakuParts() {
  const scale = 0.52;

  const pelvis = new VoxelGrid();
  pelvis.capsule(-9.0, 0, 0, 9.0, 0, 0, 4.2, 4.2, ZAKU.charcoal, MAT.METAL_SPEC, 0.2);
  pelvis.cylinderZ(0, 0, -2, 8, 5.2, ZAKU.charcoal, MAT.METAL_SPEC);
  pelvis.angledBox(0, 5.8, -3.0, 3.2, 3.8, 6.2, 0, -0.14, 0, ZAKU.oliveDark, MAT.ARMOR_MATTE);
  pelvis.box(-2.2, 7.5, -6, 2.2, 9.5, 2, ZAKU.oliveLight, MAT.ARMOR_MATTE);
  pelvis.angledBox(-6.0, 6.0, -3.2, 3.8, 2.0, 6.8, -0.16, -0.18, -0.14, ZAKU.olive, MAT.ARMOR_MATTE);
  pelvis.angledBox(6.0, 6.0, -3.2, 3.8, 2.0, 6.8, 0.16, -0.18, 0.14, ZAKU.olive, MAT.ARMOR_MATTE);
  pelvis.angledBox(-9.8, 0.0, -3.0, 2.0, 6.0, 6.6, 0, 0, -0.22, ZAKU.olive, MAT.ARMOR_MATTE);
  pelvis.angledBox(9.8, 0.0, -3.0, 2.0, 6.0, 6.6, 0, 0, 0.22, ZAKU.olive, MAT.ARMOR_MATTE);
  pelvis.angledBox(0, -6.8, -3.2, 9.0, 2.2, 6.6, 0, 0.18, 0, ZAKU.oliveDark, MAT.ARMOR_MATTE);
  for (let i = 0; i <= 22; i++) {
    const ang = -Math.PI * 0.92 + (i / 22) * Math.PI * 1.84;
    const bx = Math.sin(ang) * 9.8;
    const by = Math.cos(ang) * 7.8;
    const bead = (i % 2 === 0);
    pelvis.ellipsoid(bx, by, 4.4, bead ? 1.5 : 1.1, bead ? 1.5 : 1.1, bead ? 1.5 : 1.1,
      bead ? ZAKU.greenLight : ZAKU.greenDark, MAT.ARMOR_MATTE);
  }

  function buildZakuLeg(sideSign) {
    const g = new VoxelGrid();
    g.ellipsoid(0, 0, 0.5, 4.6, 4.6, 4.4, ZAKU.charcoal, MAT.METAL_SPEC);
    g.capsule(0, 0, 1.0, -sideSign * 3.0, 0, 0.5, 3.6, 3.6, ZAKU.charcoal, MAT.METAL_SPEC, 0.2);

    const kx = sideSign * 3.4, ky = 2.8, kz = -21.0;
    g.capsule(0, 0, -1.0, kx, ky, kz + 2.0, 5.4, 4.6, ZAKU.green, MAT.ARMOR_MATTE, 0.16);
    g.capsule(0, 2.2, -3.5, kx, ky + 1.8, kz + 3.0, 3.4, 2.8, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.12);

    g.ellipsoid(kx, ky - 0.5, kz, 4.6, 4.6, 4.2, ZAKU.charcoal, MAT.METAL_SPEC);
    g.angledBox(kx, ky + 4.0, kz + 0.5, 3.6, 2.4, 5.2, 0, -0.18, 0, ZAKU.charcoal, MAT.ARMOR_MATTE);
    g.box(kx - 2.0, ky + 5.8, kz - 2.2, kx + 2.0, ky + 6.6, kz + 3.0, ZAKU.gunmetal, MAT.METAL_SPEC);

    const ax = sideSign * 6.2, ay = -1.2, az = -38.5;
    g.capsule(kx, ky - 0.8, kz - 1.5, ax, ay, az + 1.0, 4.5, 6.8, ZAKU.green, MAT.ARMOR_MATTE, 0.18);
    g.capsule(kx, ky + 2.5, kz - 3.5, ax, ay + 4.8, az + 2.0, 2.8, 4.0, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
    g.capsule(ax - sideSign * 0.4, ay + 0.2, az + 4.8, ax + sideSign * 0.2, ay - 0.2, az + 3.0, 6.6, 7.0, ZAKU.olive, MAT.ARMOR_MATTE, 0.15);
    g.cylinderZ(ax, ay + 0.5, -42.5, az + 2.0, 4.2, ZAKU.charcoal, MAT.METAL_SPEC);

    for (let i = 0; i <= 13; i++) {
      const t = i / 13;
      const px = kx + (ax - kx) * t + sideSign * 1.4 * Math.sin(t * Math.PI);
      const py = ky - 4.2 - Math.sin(t * Math.PI) * 4.4 + (ay - ky) * t;
      const pz = (kz + 5.5) + (az + 5.5 - (kz + 5.5)) * t;
      const bead = (i % 2 === 0);
      g.ellipsoid(px, py, pz, bead ? 1.5 : 1.1, bead ? 1.5 : 1.1, bead ? 1.5 : 1.1,
        bead ? ZAKU.greenLight : ZAKU.greenDark, MAT.ARMOR_MATTE);
    }

    const podX = ax + sideSign * 6.0, podY = ay + 0.6, podZ = az + 6.5;
    g.capsule(ax + sideSign * 2.5, podY, podZ, podX, podY, podZ, 3.2, 2.8, ZAKU.olive, MAT.ARMOR_MATTE, 0.4);
    g.angledBox(podX, podY, podZ, 2.6, 4.4, 6.2, 0, 0, sideSign * 0.15, ZAKU.podOlive, MAT.ARMOR_MATTE);
    g.angledBox(podX, podY + 4.2, podZ, 2.1, 0.9, 5.5, 0, 0, sideSign * 0.15, ZAKU.charcoal, MAT.METAL_SPEC);
    for (const dz of [-3.4, 0.0, 3.4]) {
      g.set(podX, podY + 5.0, podZ + dz, ZAKU.missileTip, MAT.EMISSIVE_AMBER);
    }

    const footYaw = sideSign * -0.22;
    g.angledBox(ax, ay + 3.4, -40.6, 5.2, 8.6, 2.8, footYaw, -0.10, 0, ZAKU.green, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay + 5.2, -40.8, 3.6, 5.2, 1.8, footYaw, -0.10, 0, ZAKU.greenLight, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay + 2.4, -42.8, 5.8, 9.6, 1.6, footYaw, 0, 0, ZAKU.charcoal, MAT.ARMOR_MATTE);
    return g.bake(scale);
  }

  const torso = new VoxelGrid();
  torso.cylinderZ(0, 0, -3, 6, 5.8, ZAKU.charcoal, MAT.METAL_SPEC);
  torso.capsule(0, 0, 0, 0, 0, 6, 6.6, 8.0, ZAKU.oliveDark, MAT.ARMOR_MATTE, 0.55);
  torso.angledBox(-6.5, 1.0, 12.5, 5.4, 7.6, 7.2, 0.12, 0.08, -0.06, ZAKU.olive, MAT.ARMOR_MATTE);
  torso.angledBox(6.5, 1.0, 12.5, 5.4, 7.6, 7.2, -0.12, 0.08, 0.06, ZAKU.olive, MAT.ARMOR_MATTE);
  torso.box(-9.5, -6, 6, 9.5, 6, 19, ZAKU.olive, MAT.ARMOR_MATTE, 0.03);
  torso.box(6, 9, 16, 8, 9, 17, ZAKU.whiteMark, MAT.ARMOR_MATTE);
  torso.angledBox(0, 6.5, 12.0, 4.3, 4.3, 6.8, 0, -0.12, 0, ZAKU.charcoal, MAT.ARMOR_MATTE);
  torso.box(-3, 9, 17, 3, 11, 19, ZAKU.gunBright, MAT.METAL_SPEC);
  torso.box(-6, -5, 19, 6, 5, 21.5, ZAKU.oliveDark, MAT.ARMOR_MATTE);
  torso.capsule(-15.5, 0, 16.8, 15.5, 0, 16.8, 4.4, 4.4, ZAKU.charcoal, MAT.METAL_SPEC, 0.15);

  // Recessed-eye MS-06J Head
  torso.ellipsoid(0, -0.2, 27.4, 5.6, 5.8, 4.2, ZAKU.green, MAT.ARMOR_MATTE);
  torso.ellipsoid(0, -0.4, 29.6, 4.4, 4.5, 2.2, ZAKU.greenLight, MAT.ARMOR_MATTE);
  torso.ellipsoid(0, -1.2, 23.0, 4.8, 4.8, 3.2, ZAKU.greenDark, MAT.ARMOR_MATTE);
  torso.angledBox(0, 4.6, 22.6, 2.6, 3.4, 1.8, 0, 0.12, 0, ZAKU.green, MAT.ARMOR_MATTE);
  torso.box(-1.5, 7.2, 21.4, 1.5, 8.0, 23.6, ZAKU.charcoal, MAT.METAL_SPEC);
  torso.carveBox(-5, 2.5, 23.8, 5, 7.5, 26.2);
  torso.cylinderZ(0, 0.0, 23.6, 26.4, 3.8, ZAKU.charcoal, MAT.METAL_SPEC);
  torso.box(-1.0, 3.2, 24.4, 1.0, 4.0, 25.6, ZAKU.monoEye, MAT.EMISSIVE_AMBER);
  torso.set(0, 4.1, 25.0, ZAKU.monoCore, MAT.EMISSIVE_AMBER);
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const hx = side * (2.8 + Math.sin(t * Math.PI * 0.85) * 3.4);
      const hy = 6.4 - t * 10.2;
      const hz = 22.0 + t * t * 3.0;
      const bead = (i % 2 === 0);
      torso.ellipsoid(hx, hy, hz, bead ? 1.25 : 0.95, bead ? 1.25 : 0.95, bead ? 1.25 : 0.95,
        bead ? ZAKU.greenLight : ZAKU.greenDark, MAT.ARMOR_MATTE);
    }
  }

  // Right Shield & Left 3-Spike Pauldron
  torso.box(-17.5, -4.5, 13.5, -11.5, 4.5, 21.0, ZAKU.greenDark, MAT.ARMOR_MATTE);
  torso.capsule(-14.0, 0, 18.0, -18.8, 0.5, 18.5, 3.6, 3.2, ZAKU.charcoal, MAT.METAL_SPEC, 0.35);
  torso.angledBox(-18.6, 0.5, 16.5, 1.7, 7.6, 14.2, 0.06, 0, -0.26, ZAKU.green, MAT.ARMOR_MATTE);
  torso.angledBox(-19.5, 0.5, 16.5, 0.8, 6.2, 12.6, 0.06, 0, -0.26, ZAKU.greenLight, MAT.ARMOR_MATTE);
  torso.angledBox(-15.5, 0.5, 29.8, 3.4, 7.6, 1.5, 0.06, 0, -0.26, ZAKU.greenLight, MAT.ARMOR_MATTE);

  torso.ellipsoid(15.2, 0, 20.0, 7.0, 7.4, 6.8, ZAKU.green, MAT.ARMOR_MATTE);
  torso.angledBox(16.0, 0, 14.8, 7.0, 7.2, 2.2, 0, 0, 0.20, ZAKU.greenDark, MAT.ARMOR_MATTE);
  for (const [dx, dy, dz] of [[0.85, 0.0, 0.98], [0.92, 0.72, 0.22], [0.92, -0.72, 0.22]]) {
    torso.capsule(
      17.4 + dx * 2.5, dy * 2.5, 20.6 + dz * 2.5,
      17.4 + dx * 10.5, dy * 10.5, 20.6 + dz * 10.5,
      2.6, 0.45, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.0
    );
  }

  function addZakuShoulderSeal(g, sideSign) {
    g.ellipsoid(0, 0, 0.5, 4.4, 4.4, 4.2, ZAKU.charcoal, MAT.METAL_SPEC);
    g.capsule(0, 0, 0.5, -sideSign * 3.5, 0, 0.5, 3.6, 3.6, ZAKU.charcoal, MAT.METAL_SPEC, 0.2);
  }

  // [1] 120mm Zaku Machine Gun (Two-Handed)
  const armR_rifle = new VoxelGrid();
  addZakuShoulderSeal(armR_rifle, -1);
  armR_rifle.capsule(0, 0, 0, -1.0, 6.5, -8.5, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armR_rifle.ellipsoid(-1.0, 7.0, -9.0, 3.6, 3.6, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_rifle.capsule(-1.0, 7.5, -9.0, 5.5, 16.5, -9.5, 3.6, 3.9, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armR_rifle.ellipsoid(6.5, 18.0, -9.5, 3.1, 3.1, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);
  const gx = 7.5, gz = -8.5;
  armR_rifle.capsule(gx - 2.0, 7.0, gz + 1.0, gx, 16.0, gz, 1.8, 2.3, ZAKU.charcoal, MAT.METAL_SPEC, 0.5);
  armR_rifle.box(gx - 2.4, 15, gz - 3, gx + 2.4, 32, gz + 3, ZAKU.gunmetal, MAT.METAL_SPEC, 0.03);
  armR_rifle.cylinderZ(gx, 24, gz + 3, gz + 7, 6.2, ZAKU.gunBright, MAT.METAL_SPEC);
  armR_rifle.cylinderZ(gx, 24, gz + 7, gz + 7, 5.2, ZAKU.gunmetal, MAT.METAL_SPEC);
  armR_rifle.box(gx - 3, 24, gz + 7, gx + 3, 24, gz + 7, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_rifle.box(gx, 21, gz + 7, gx, 27, gz + 7, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_rifle.box(gx - 2.0, 32, gz - 2.2, gx + 2.0, 41, gz + 2.2, ZAKU.gunBright, MAT.METAL_SPEC);
  armR_rifle.cylinderY(gx, 32, 51, gz, 1.75, ZAKU.gunmetal, MAT.METAL_SPEC);
  armR_rifle.box(gx - 1.8, 48, gz - 1.8, gx + 1.8, 52, gz + 1.8, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_rifle.box(gx - 4.4, 21, gz - 1, gx - 2.4, 30, gz + 2, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_rifle.set(gx - 3.4, 30.5, gz + 0.5, ZAKU.monoEye, MAT.EMISSIVE_AMBER);
  armR_rifle.box(gx + 2, 20, gz - 3.5, gx + 5.5, 25, gz - 0.5, ZAKU.charcoal, MAT.METAL_SPEC);

  const armL_rifle = new VoxelGrid();
  addZakuShoulderSeal(armL_rifle, 1);
  armL_rifle.capsule(0, 0, 0, -5.5, 9.0, -8.0, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armL_rifle.ellipsoid(-5.8, 9.5, -8.5, 3.6, 3.6, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armL_rifle.capsule(-5.8, 10.0, -8.5, -14.0, 20.5, -9.0, 3.6, 3.9, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armL_rifle.ellipsoid(-15.0, 21.8, -9.0, 3.2, 3.2, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);

  // [2] Heat Hawk — Lowered Side-Rest Duelist Stance (arm hangs naturally down & outward at right side!)
  const armR_melee = new VoxelGrid();
  addZakuShoulderSeal(armR_melee, -1);
  armR_melee.capsule(0, 0, 0, -4.2, -0.5, -11.0, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armR_melee.ellipsoid(-4.4, -0.4, -11.6, 3.5, 3.5, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_melee.capsule(-4.4, -0.2, -12.0, -7.8, 3.5, -22.2, 3.6, 3.9, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armR_melee.ellipsoid(-8.3, 4.4, -23.6, 3.1, 3.1, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);
  // Heavy Heat Hawk gripped low at the right side, shaft & glowing thermal axe head sweeping OUTWARD-FORWARD!
  armR_melee.capsule(-4.2, 3.2, -22.2, -26.5, 10.0, -28.0, 1.5, 1.7, ZAKU.gunmetal, MAT.METAL_SPEC, 0.4);
  armR_melee.angledBox(-21.5, 13.8, -26.8, 7.6, 5.4, 2.0, -0.28, -0.18, 0.22, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_melee.angledBox(-19.5, 10.6, -26.4, 4.2, 3.0, 2.4, -0.28, -0.18, 0.22, ZAKU.gunBright, MAT.METAL_SPEC);
  armR_melee.angledBox(-23.0, 18.0, -27.2, 8.8, 2.2, 1.6, -0.28, -0.18, 0.22, ZAKU.heatHot, MAT.EMISSIVE_AMBER);
  armR_melee.angledBox(-23.6, 19.6, -27.4, 8.0, 1.1, 0.9, -0.28, -0.18, 0.22, ZAKU.heatCore, MAT.EMISSIVE_AMBER);

  const armL_melee = new VoxelGrid();
  addZakuShoulderSeal(armL_melee, 1);
  armL_melee.capsule(0, 0, 0, 2.5, 6.0, -8.5, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armL_melee.ellipsoid(2.5, 6.5, -9.0, 3.6, 3.6, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armL_melee.capsule(2.5, 7.0, -9.0, 0.5, 15.5, -8.0, 3.6, 3.8, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armL_melee.ellipsoid(0.3, 17.0, -7.8, 3.1, 3.1, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);

  // [3A] 280mm Zaku Bazooka
  const armR_heavyA = new VoxelGrid();
  addZakuShoulderSeal(armR_heavyA, -1);
  armR_heavyA.capsule(0, 0, 0, -1.0, 7.5, -4.5, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armR_heavyA.ellipsoid(-1.0, 8.0, -5.0, 3.6, 3.6, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_heavyA.capsule(-1.0, 8.5, -5.0, 2.5, 16.5, 1.0, 3.6, 3.9, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armR_heavyA.ellipsoid(2.8, 18.0, 2.0, 3.1, 3.1, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);
  make_bazooka(armR_heavyA);

  const armL_heavyA = new VoxelGrid();
  addZakuShoulderSeal(armL_heavyA, 1);
  armL_heavyA.capsule(0, 0, 0, -6.5, 10.5, -3.5, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armL_heavyA.ellipsoid(-7.0, 11.0, -4.0, 3.6, 3.6, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armL_heavyA.capsule(-7.0, 11.5, -4.0, -18.5, 23.0, 2.0, 3.6, 3.9, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armL_heavyA.ellipsoid(-19.5, 24.0, 2.5, 3.2, 3.2, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);

  // [3B] ASR-78 Anti-Ship Rifle
  const armR_heavyB = new VoxelGrid();
  addZakuShoulderSeal(armR_heavyB, -1);
  armR_heavyB.capsule(0, 0, 0, -1.0, 6.5, -8.5, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armR_heavyB.ellipsoid(-1.0, 7.0, -9.0, 3.6, 3.6, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_heavyB.capsule(-1.0, 7.5, -9.0, 5.5, 16.5, -9.5, 3.6, 3.9, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armR_heavyB.ellipsoid(6.5, 18.0, -9.5, 3.1, 3.1, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);
  make_asr(armR_heavyB);

  const armL_heavyB = new VoxelGrid();
  addZakuShoulderSeal(armL_heavyB, 1);
  armL_heavyB.capsule(0, 0, 0, -5.5, 9.0, -8.0, 3.8, 3.4, ZAKU.green, MAT.ARMOR_MATTE, 0.15);
  armL_heavyB.ellipsoid(-5.8, 9.5, -8.5, 3.6, 3.6, 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armL_heavyB.capsule(-5.8, 10.0, -8.5, -14.0, 22.0, -9.0, 3.6, 3.9, ZAKU.greenLight, MAT.ARMOR_MATTE, 0.22);
  armL_heavyB.ellipsoid(-15.0, 23.2, -9.0, 3.2, 3.2, 2.8, ZAKU.charcoal, MAT.METAL_SPEC);

  const backpack = new VoxelGrid();
  backpack.angledBox(0, -5.5, 13.5, 8.0, 4.8, 7.2, 0, 0.08, 0, ZAKU.charcoal, MAT.ARMOR_MATTE);
  backpack.box(-6, -11, 8, 6, -8, 19, ZAKU.gunmetal, MAT.METAL_SPEC);
  for (const sx of [-4.5, 4.5]) {
    backpack.capsule(sx, -8.5, 7, sx, -10.0, 1.5, 2.4, 3.2, ZAKU.charcoal, MAT.METAL_SPEC, 0.1);
    backpack.ellipsoid(sx, -10.0, 1.5, 1.8, 1.8, 1.0, ZAKU.heatHot, MAT.EMISSIVE_AMBER);
  }

  const stowedMelee = new VoxelGrid();
  stowedMelee.capsule(0, 0, -12, 0, 0, 6, 1.2, 1.2, ZAKU.gunmetal, MAT.METAL_SPEC, 0.4);
  stowedMelee.box(-1, -6, -11, 2, -1, -4, ZAKU.charcoal, MAT.METAL_SPEC);

  const stowedRifle = new VoxelGrid();
  stowedRifle.box(-12, -2, -2, 12, 2, 2, ZAKU.gunmetal, MAT.METAL_SPEC);
  stowedRifle.cylinderY(0, -4, 2, 3, 5.0, ZAKU.gunBright, MAT.METAL_SPEC);

  return {
    scale,
    pelvis: pelvis.bake(scale),
    legR: buildZakuLeg(-1),
    legL: buildZakuLeg(1),
    torso: torso.bake(scale),
    armR_rifle: armR_rifle.bake(scale),
    armL_rifle: armL_rifle.bake(scale),
    armR_melee: armR_melee.bake(scale),
    armL_melee: armL_melee.bake(scale),
    armR_heavyA: armR_heavyA.bake(scale),
    armL_heavyA: armL_heavyA.bake(scale),
    armR_heavyB: armR_heavyB.bake(scale),
    armL_heavyB: armL_heavyB.bake(scale),
    backpack: backpack.bake(scale),
    stowedMelee: stowedMelee.bake(scale),
    stowedRifle: stowedRifle.bake(scale),
  };
}

// ======================== 2. PLAYABLE EFSF: MASTER-GRADE RGM-79[G] GROUND TYPE GM ========================
// Faithfully sculpted from official 08th MS Team lineart (08_ef43811240.png)!
// Warm sandy tan primary armor + brick-red chest flanks/chin/boots + vertical tan sternum block +
// recessed cyan-turquoise visor + rear-left whip antenna + outer-calf Beam Saber storage pods!
export function buildGmGroundParts() {
  const scale = 0.52;

  // 1. SEALED PELVIS + HIP AXLE + BOXY EFSF SKIRT ARMOR
  const pelvis = new VoxelGrid();
  pelvis.capsule(-8.5, 0, 0, 8.5, 0, 0, 4.0, 4.0, GM.frame, MAT.METAL_SPEC, 0.2);
  pelvis.cylinderZ(0, 0, -2, 8, 5.0, GM.frame, MAT.METAL_SPEC);
  pelvis.angledBox(0, 5.8, -3.0, 3.0, 3.6, 6.2, 0, -0.12, 0, GM.tanShade, MAT.ARMOR_MATTE);
  pelvis.box(-2.0, 7.6, -5.5, 2.0, 9.2, 2.0, GM.tanBright, MAT.ARMOR_MATTE);
  pelvis.angledBox(-6.0, 5.8, -3.2, 3.8, 2.0, 6.8, -0.14, -0.16, -0.10, GM.tan, MAT.ARMOR_MATTE);
  pelvis.angledBox(6.0, 5.8, -3.2, 3.8, 2.0, 6.8, 0.14, -0.16, 0.10, GM.tan, MAT.ARMOR_MATTE);
  pelvis.angledBox(-9.6, 0, -2.8, 1.9, 5.6, 6.4, 0, 0, -0.20, GM.tan, MAT.ARMOR_MATTE);
  pelvis.angledBox(9.6, 0, -2.8, 1.9, 5.6, 6.4, 0, 0, 0.20, GM.tan, MAT.ARMOR_MATTE);
  pelvis.angledBox(0, -6.6, -2.8, 8.8, 2.1, 6.4, 0, 0.16, 0, GM.tanShade, MAT.ARMOR_MATTE);

  // 2. HEROIC 44-VOXEL GROUND GM LEGS (with signature outer-calf vertical Beam Saber pods & stepped knees!)
  function buildGmLeg(sideSign) {
    const g = new VoxelGrid();
    g.ellipsoid(0, 0, 0.5, 4.4, 4.4, 4.2, GM.frame, MAT.METAL_SPEC);
    g.capsule(0, 0, 0.5, -sideSign * 3.0, 0, 0.5, 3.5, 3.5, GM.frame, MAT.METAL_SPEC, 0.2);

    const kx = sideSign * 3.2, ky = 2.6, kz = -21.0;
    // Angular chamfered sandy-tan thighs
    g.capsule(0, 0, -1.0, kx, ky, kz + 2.0, 5.1, 4.4, GM.tan, MAT.ARMOR_MATTE, 0.58);
    g.capsule(0, 2.2, -3.5, kx, ky + 1.8, kz + 3.0, 3.2, 2.7, GM.tanBright, MAT.ARMOR_MATTE, 0.52);

    // Multi-stepped dark-grey + tan angular knee bumper + circular side pivot discs!
    g.ellipsoid(kx, ky - 0.5, kz, 4.5, 4.5, 4.2, GM.frame, MAT.METAL_SPEC);
    g.box(kx - 4.8, ky - 1.5, kz - 1.5, kx + 4.8, ky + 1.5, kz + 1.5, GM.tanShade, MAT.ARMOR_MATTE); // circular pivot caps
    g.angledBox(kx, ky + 3.8, kz + 0.5, 3.7, 2.5, 5.4, 0, -0.18, 0, GM.tan, MAT.ARMOR_MATTE);
    g.angledBox(kx, ky + 5.2, kz + 1.2, 2.6, 1.4, 3.2, 0, -0.18, 0, GM.frame, MAT.METAL_SPEC); // dark recessed knee insert

    // Boxy-tapered sandy-tan shin (z = -21 -> -38)
    const ax = sideSign * 5.8, ay = -1.0, az = -38.0;
    g.capsule(kx, ky - 0.5, kz - 1.5, ax, ay, az + 1.0, 4.5, 5.6, GM.tan, MAT.ARMOR_MATTE, 0.60);
    g.capsule(kx, ky + 2.5, kz - 3.5, ax, ay + 4.0, az + 2.0, 2.9, 3.3, GM.tanBright, MAT.ARMOR_MATTE, 0.55);

    // SIGNATURE 08th MS TEAM OUTER-CALF VERTICAL BEAM SABER STORAGE POD!
    const podX = ax + sideSign * 5.4, podY = ay - 0.2, podZ = az + 8.5;
    g.capsule(ax + sideSign * 2.0, podY, podZ, podX, podY, podZ, 2.8, 2.4, GM.tanShade, MAT.ARMOR_MATTE, 0.5);
    g.angledBox(podX, podY, podZ, 1.8, 2.8, 6.2, 0, 0, sideSign * 0.14, GM.tan, MAT.ARMOR_MATTE);
    g.box(podX - 1.0, podY - 1.0, podZ + 5.0, podX + 1.0, podY + 1.0, podZ + 7.2, GM.frame, MAT.METAL_SPEC); // saber hilt top!

    // Split tan ankle cuff with circular side disc + solid dark inner ankle joint cylinder!
    g.angledBox(ax, ay + 0.8, az + 1.8, 5.4, 5.6, 2.4, sideSign * -0.18, 0, 0, GM.tanShade, MAT.ARMOR_MATTE);
    g.cylinderZ(ax, ay + 0.5, -42.5, az + 2.0, 4.1, GM.frame, MAT.METAL_SPEC);

    // Rich Brick-Red Wedge Boots with raised Sandy-Tan Instep Armor Plate!
    const footYaw = sideSign * -0.20;
    g.angledBox(ax, ay + 3.4, -40.8, 5.0, 8.8, 2.6, footYaw, -0.10, 0, GM.brick, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay + 4.2, -39.2, 3.4, 5.6, 1.6, footYaw, -0.16, 0, GM.tanBright, MAT.ARMOR_MATTE); // raised tan instep plate!
    g.angledBox(ax, ay + 2.4, -43.0, 5.6, 9.6, 1.5, footYaw, 0, 0, GM.frame, MAT.METAL_SPEC);
    return g.bake(scale);
  }

  // 3. OFFICIAL 08th MS TEAM RGM-79[G] TORSO + RECESSED CYAN VISOR HEAD + SHOULDER DRUMS
  const torso = new VoxelGrid();
  torso.cylinderZ(0, 0, -3, 6, 5.6, GM.frame, MAT.METAL_SPEC); // sealed waist spine
  torso.capsule(0, 0, 0, 0, 0, 6, 6.4, 7.8, GM.tan, MAT.ARMOR_MATTE, 0.65); // tan abdomen block
  // Broad Angular BRICK-RED Upper/Mid Chest Flanks (official 08th MS Team scheme!)
  torso.angledBox(-6.2, 0.8, 12.6, 5.4, 7.2, 7.2, 0.10, 0.08, -0.05, GM.brick, MAT.ARMOR_MATTE);
  torso.angledBox(6.2, 0.8, 12.6, 5.4, 7.2, 7.2, -0.10, 0.08, 0.05, GM.brick, MAT.ARMOR_MATTE);
  torso.box(-9.5, -6, 6, 9.5, 6, 19, GM.brick, MAT.ARMOR_MATTE, 0.03);
  // Official VERTICAL TAN CENTRAL STERNUM / COCKPIT BLOCK dividing the brick-red chest!
  torso.angledBox(0, 5.6, 12.2, 3.6, 4.4, 7.0, 0, -0.12, 0, GM.tan, MAT.ARMOR_MATTE);
  torso.box(-2.0, 9.2, 13.5, 2.0, 10.4, 17.5, GM.tanBright, MAT.ARMOR_MATTE);
  // Small yellow/tan inverted triangle emblem on upper-right chest (viewer's left)
  torso.box(-8.5, 9.2, 17.0, -6.5, 9.8, 18.5, GM.yellowMark, MAT.ARMOR_MATTE);
  // Dark Charcoal Louvered Side Chest Intakes
  torso.box(-10.5, 4.5, 10.5, -4.2, 9.6, 16.5, GM.frame, MAT.METAL_SPEC);
  torso.box(4.2, 4.5, 10.5, 10.5, 9.6, 16.5, GM.frame, MAT.METAL_SPEC);
  torso.box(-9.5, 9.6, 12.5, -5.0, 9.6, 12.5, GM.rifleLight, MAT.METAL_SPEC);
  torso.box(-9.5, 9.6, 15.0, -5.0, 9.6, 15.0, GM.rifleLight, MAT.METAL_SPEC);
  torso.box(5.0, 9.6, 12.5, 9.5, 9.6, 12.5, GM.rifleLight, MAT.METAL_SPEC);
  torso.box(5.0, 9.6, 15.0, 9.5, 9.6, 15.0, GM.rifleLight, MAT.METAL_SPEC);
  // Collar & Solid Shoulder Socket Drums!
  torso.box(-5.5, -4.5, 19, 5.5, 4.5, 21.5, GM.frame, MAT.METAL_SPEC);
  torso.capsule(-15.5, 0, 16.5, 15.5, 0, 16.5, 4.3, 4.3, GM.frame, MAT.METAL_SPEC, 0.25);

  // OFFICIAL 08th MS TEAM RGM-79[G] HEAD (Tan Dome + Dark Crest + Recessed Cyan Visor + Brick-Red Chin + Whip Antenna!)
  torso.cylinderZ(0, 0, 19.0, 22.8, 3.6, GM.frame, MAT.METAL_SPEC);
  torso.box(-4.6, -4.6, 21.8, 4.6, 4.6, 29.8, GM.tan, MAT.ARMOR_MATTE);
  torso.angledBox(0, -0.4, 29.8, 4.2, 5.0, 1.6, 0, -0.08, 0, GM.tanBright, MAT.ARMOR_MATTE); // overhanging brow
  torso.box(-5.3, -3.5, 23.0, 5.3, 2.5, 27.6, GM.frame, MAT.METAL_SPEC); // dark cheek/ear vent blocks!
  // Carve deep recessed panoramic visor pocket BEHIND brow & cheeks!
  torso.carveBox(-3.9, 2.6, 23.8, 3.9, 6.2, 27.8);
  torso.box(-4.0, 1.4, 23.8, 4.0, 3.0, 27.8, GM.frame, MAT.METAL_SPEC);
  // Bright Cyan-Turquoise Recessed Visor!
  torso.box(-3.6, 3.0, 24.4, 3.6, 3.8, 27.2, GM.visor, MAT.EMISSIVE_CYAN);
  torso.box(-1.5, 3.8, 25.0, 1.5, 4.0, 26.5, GM.visorBright, MAT.EMISSIVE_CYAN);
  // Official stepped BRICK-RED chin block underneath visor!
  torso.box(-3.2, 3.0, 21.6, 3.2, 4.8, 23.8, GM.tan, MAT.ARMOR_MATTE);
  torso.box(-2.0, 3.6, 21.2, 2.0, 5.4, 23.4, GM.brick, MAT.ARMOR_MATTE);
  // Raised DARK-GREY central crest sensor + forehead camera!
  torso.box(-2.0, -4.2, 30.2, 2.0, 3.8, 33.6, GM.frame, MAT.METAL_SPEC);
  torso.box(-1.0, 2.8, 31.0, 1.0, 4.0, 32.6, GM.visor, MAT.EMISSIVE_CYAN);
  // Signature short thin rod whip antenna on rear-left (+X) side of GM head!
  for (let i = 0; i <= 8; i++) {
    torso.set(3.8, -3.0 - i * 0.3, 29.5 + i, GM.rifleLight, MAT.METAL_SPEC);
  }

  // Symmetrical Blocky Chamfered Tan Shoulder Pauldrons
  torso.angledBox(-14.6, 0.2, 17.8, 4.6, 6.0, 5.0, 0, 0, -0.14, GM.tan, MAT.ARMOR_MATTE);
  torso.angledBox(14.6, 0.2, 17.8, 4.6, 6.0, 5.0, 0, 0, 0.14, GM.tan, MAT.ARMOR_MATTE);
  torso.box(-19.2, -2.5, 16.5, -18.2, 2.5, 19.5, GM.frame, MAT.ARMOR_MATTE);
  torso.box(18.2, -2.5, 16.5, 19.2, 2.5, 19.5, GM.frame, MAT.ARMOR_MATTE);

  function addGmShoulderSeal(g, sideSign) {
    g.ellipsoid(0, 0, 0.5, 4.2, 4.2, 4.0, GM.frame, MAT.METAL_SPEC);
    g.capsule(0, 0, 0.5, -sideSign * 3.5, 0, 0.5, 3.5, 3.5, GM.frame, MAT.METAL_SPEC, 0.25);
  }

  // [1] Right Arm + Detailed 100mm EFSF Ground Machine Gun
  const armR_rifle = new VoxelGrid();
  addGmShoulderSeal(armR_rifle, -1);
  armR_rifle.capsule(0, 0, 0, -1.2, 7.0, -8.2, 3.6, 3.3, GM.tan, MAT.ARMOR_MATTE, 0.55);
  armR_rifle.ellipsoid(-1.2, 7.5, -8.8, 3.5, 3.5, 3.3, GM.frame, MAT.METAL_SPEC);
  armR_rifle.capsule(-1.2, 8.0, -8.8, 4.0, 17.5, -9.0, 3.4, 3.7, GM.tanBright, MAT.ARMOR_MATTE, 0.55);
  armR_rifle.ellipsoid(4.8, 19.0, -9.0, 3.0, 3.0, 2.7, GM.frame, MAT.METAL_SPEC);
  // 100mm Ground Machine Gun (compact receiver, forward box mag, carry handle, long barrel!)
  const rx = 5.5, rz = -8.2;
  armR_rifle.box(rx - 2.2, 11, rz - 3, rx + 2.2, 33, rz + 3.2, GM.rifle, MAT.METAL_SPEC, 0.03);
  armR_rifle.angledBox(rx, 25, rz - 5.5, 1.8, 3.0, 4.2, 0, 0.25, 0, GM.frame, MAT.METAL_SPEC); // box magazine
  armR_rifle.box(rx - 1.2, 18, rz + 3.2, rx + 1.2, 29, rz + 5.2, GM.rifleLight, MAT.METAL_SPEC); // carry handle
  armR_rifle.cylinderY(rx, 33, 50, rz + 0.5, 1.65, GM.rifle, MAT.METAL_SPEC);
  armR_rifle.box(rx - 1.5, 47, rz - 1.0, rx + 1.5, 51, rz + 2.0, GM.frame, MAT.METAL_SPEC);

  // Left Arm + Welded Iconic 08th MS Team Ground Short Shield (used in both [1] MG and [2] Beam Saber!)
  const armL_shield = new VoxelGrid();
  addGmShoulderSeal(armL_shield, 1);
  armL_shield.capsule(0, 0, 0, 1.5, 7.0, -8.2, 3.6, 3.3, GM.tan, MAT.ARMOR_MATTE, 0.55);
  armL_shield.ellipsoid(1.5, 7.5, -8.8, 3.5, 3.5, 3.3, GM.frame, MAT.METAL_SPEC);
  armL_shield.capsule(1.5, 8.0, -8.8, -2.5, 18.0, -8.0, 3.4, 3.7, GM.tanBright, MAT.ARMOR_MATTE, 0.55);
  armL_shield.ellipsoid(-3.0, 19.5, -7.8, 3.0, 3.0, 2.7, GM.frame, MAT.METAL_SPEC);
  // Solid mounting bracket welded directly into the canted Ground Short Shield!
  armL_shield.capsule(-1.5, 14.0, -8.0, 2.2, 16.0, -7.5, 2.8, 2.8, GM.frame, MAT.METAL_SPEC, 0.4);
  armL_shield.angledBox(2.8, 16.5, -7.0, 1.8, 8.8, 11.4, 0.36, -0.08, 0.14, GM.tan, MAT.ARMOR_MATTE);
  armL_shield.angledBox(2.8, 18.5, -18.0, 1.8, 8.2, 3.2, 0.36, -0.08, 0.14, GM.brick, MAT.ARMOR_MATTE); // brick-red lower bumper claw!
  armL_shield.angledBox(1.5, 15.8, -7.0, 1.0, 7.6, 9.8, 0.36, -0.08, 0.14, GM.frame, MAT.METAL_SPEC);

  // [2] Right Arm + Blazing EFSF Beam Saber — Lowered Side-Rest Duelist Stance!
  const armR_melee = new VoxelGrid();
  addGmShoulderSeal(armR_melee, -1);
  armR_melee.capsule(0, 0, 0, -4.2, -0.5, -11.0, 3.6, 3.3, GM.tan, MAT.ARMOR_MATTE, 0.55);
  armR_melee.ellipsoid(-4.4, -0.4, -11.6, 3.4, 3.4, 3.3, GM.frame, MAT.METAL_SPEC);
  armR_melee.capsule(-4.4, -0.2, -12.0, -7.8, 3.5, -22.2, 3.4, 3.7, GM.tanBright, MAT.ARMOR_MATTE, 0.55);
  armR_melee.ellipsoid(-8.3, 4.4, -23.6, 3.0, 3.0, 2.7, GM.frame, MAT.METAL_SPEC);
  // Cylindrical white Beam Saber hilt gripped low at the right side + blazing pink-white blade sweeping OUTWARD-DOWN!
  armR_melee.capsule(-4.8, 3.4, -22.4, -11.8, 5.4, -24.6, 1.45, 1.45, GM.tanBright, MAT.METAL_SPEC, 0.1);
  armR_melee.capsule(-12.2, 5.6, -24.8, -39.0, 12.2, -31.8, 2.1, 1.0, GM.saberGlow, MAT.EMISSIVE_AMBER, 0.0);
  armR_melee.capsule(-12.2, 5.6, -24.8, -38.0, 12.0, -31.5, 1.0, 0.5, GM.saberCore, MAT.EMISSIVE_AMBER, 0.0);

  // [3A] EFSF Heavy Rocket Launcher (6 rounds — shoulder-mounted Federation Bazooka!)
  const armR_heavyA = new VoxelGrid();
  addGmShoulderSeal(armR_heavyA, -1);
  armR_heavyA.capsule(0, 0, 0, -1.0, 7.5, -4.5, 3.6, 3.3, GM.tan, MAT.ARMOR_MATTE, 0.55);
  armR_heavyA.ellipsoid(-1.0, 8.0, -5.0, 3.5, 3.5, 3.3, GM.frame, MAT.METAL_SPEC);
  armR_heavyA.capsule(-1.0, 8.5, -5.0, 2.5, 16.5, 1.0, 3.4, 3.7, GM.tanBright, MAT.ARMOR_MATTE, 0.55);
  armR_heavyA.ellipsoid(2.8, 18.0, 2.0, 3.0, 3.0, 2.7, GM.frame, MAT.METAL_SPEC);
  const bx = 3.0, bz = 7.5;
  armR_heavyA.box(bx - 3.2, -24, bz - 3.2, bx + 3.2, 50, bz + 3.2, GM.rifle, MAT.METAL_SPEC, 0.03);
  armR_heavyA.box(bx - 3.6, 44, bz - 3.6, bx + 3.6, 54, bz + 3.6, GM.rifleLight, MAT.METAL_SPEC); // boxy EFSF warhead muzzle!
  armR_heavyA.box(bx - 2.0, 18, bz + 3.2, bx + 2.0, 34, bz + 6.0, GM.frame, MAT.METAL_SPEC);
  armR_heavyA.box(bx - 1.0, 34, bz + 3.8, bx + 1.0, 35, bz + 5.4, GM.visor, MAT.EMISSIVE_CYAN); // cyan sensor sight!
  armR_heavyA.box(bx - 1, 16, bz - 6, bx + 1, 20, bz - 2, GM.frame, MAT.METAL_SPEC);
  armR_heavyA.box(bx + 1, 23, bz - 7, bx + 4.5, 27, bz - 2, GM.frame, MAT.METAL_SPEC);

  const armL_heavyA = new VoxelGrid();
  addGmShoulderSeal(armL_heavyA, 1);
  armL_heavyA.capsule(0, 0, 0, -6.5, 10.5, -3.5, 3.6, 3.3, GM.tan, MAT.ARMOR_MATTE, 0.55);
  armL_heavyA.ellipsoid(-7.0, 11.0, -4.0, 3.5, 3.5, 3.3, GM.frame, MAT.METAL_SPEC);
  armL_heavyA.capsule(-7.0, 11.5, -4.0, -18.5, 23.0, 2.0, 3.4, 3.7, GM.tanBright, MAT.ARMOR_MATTE, 0.55);
  armL_heavyA.ellipsoid(-19.5, 24.0, 2.5, 3.0, 3.0, 2.7, GM.frame, MAT.METAL_SPEC);

  // [3B] Iconic 08th MS Team 180mm Ground Cannon (5 rounds — massive piercing artillery rifle!)
  const armR_heavyB = new VoxelGrid();
  addGmShoulderSeal(armR_heavyB, -1);
  armR_heavyB.capsule(0, 0, 0, -1.0, 6.5, -8.5, 3.6, 3.3, GM.tan, MAT.ARMOR_MATTE, 0.55);
  armR_heavyB.ellipsoid(-1.0, 7.0, -9.0, 3.5, 3.5, 3.3, GM.frame, MAT.METAL_SPEC);
  armR_heavyB.capsule(-1.0, 7.5, -9.0, 5.5, 16.5, -9.5, 3.4, 3.7, GM.tanBright, MAT.ARMOR_MATTE, 0.55);
  armR_heavyB.ellipsoid(6.5, 18.0, -9.5, 3.0, 3.0, 2.7, GM.frame, MAT.METAL_SPEC);
  make_cannon(armR_heavyB);

  const armL_heavyB = new VoxelGrid();
  addGmShoulderSeal(armL_heavyB, 1);
  armL_heavyB.capsule(0, 0, 0, -5.5, 9.0, -8.0, 3.6, 3.3, GM.tan, MAT.ARMOR_MATTE, 0.55);
  armL_heavyB.ellipsoid(-5.8, 9.5, -8.5, 3.5, 3.5, 3.3, GM.frame, MAT.METAL_SPEC);
  armL_heavyB.capsule(-5.8, 10.0, -8.5, -14.0, 22.0, -9.0, 3.4, 3.7, GM.tanBright, MAT.ARMOR_MATTE, 0.55);
  armL_heavyB.ellipsoid(-15.0, 23.2, -9.0, 3.0, 3.0, 2.7, GM.frame, MAT.METAL_SPEC);

  // Official Compact Dark-Grey Rectangular GM Backpack
  const backpack = new VoxelGrid();
  backpack.angledBox(0, -6.0, 13.5, 7.6, 4.4, 7.2, 0, 0.06, 0, GM.frame, MAT.METAL_SPEC);
  backpack.box(-5.5, -11.0, 8, 5.5, -9.0, 18.5, GM.rifleLight, MAT.METAL_SPEC);
  for (const sx of [-4.2, 4.2]) {
    backpack.capsule(sx, -8.5, 7.0, sx, -10.0, 2.0, 2.2, 2.8, GM.frame, MAT.METAL_SPEC, 0.15);
    backpack.ellipsoid(sx, -10.0, 2.0, 1.6, 1.6, 0.9, GM.visor, MAT.EMISSIVE_CYAN);
  }

  const stowedRifle = new VoxelGrid();
  stowedRifle.box(-10, -2, -2, 10, 2, 2, GM.rifle, MAT.METAL_SPEC);
  stowedRifle.box(-4, -2, 2, 4, 2, 4, GM.rifleLight, MAT.METAL_SPEC);

  return {
    scale,
    pelvis: pelvis.bake(scale),
    legR: buildGmLeg(-1),
    legL: buildGmLeg(1),
    torso: torso.bake(scale),
    armR_rifle: armR_rifle.bake(scale),
    armL_rifle: armL_shield.bake(scale),
    armR_melee: armR_melee.bake(scale),
    armL_melee: armL_shield.bake(scale),
    armR_heavyA: armR_heavyA.bake(scale),
    armL_heavyA: armL_heavyA.bake(scale),
    armR_heavyB: armR_heavyB.bake(scale),
    armL_heavyB: armL_heavyB.bake(scale),
    backpack: backpack.bake(scale),
    stowedMelee: null, // GM stores Beam Sabers inside its outer calves!
    stowedRifle: stowedRifle.bake(scale),
  };
}

function make_bazooka(armR_heavyA){
  const bx = 3.0, bz = 7.5;
  armR_heavyA.capsule(bx, -26, bz, bx, -14, bz, 4.8, 3.2, ZAKU.gunmetal, MAT.METAL_SPEC, 0.05);
  armR_heavyA.carveBox(bx - 2.2, -28, bz - 2.2, bx + 2.2, -23, bz + 2.2);
  armR_heavyA.cylinderY(bx, -15, 52, bz, 3.3, ZAKU.gunmetal, MAT.METAL_SPEC);
  armR_heavyA.box(bx - 1.5, -10, bz + 2.5, bx + 1.5, 45, bz + 3.8, ZAKU.gunBright, MAT.METAL_SPEC);
  armR_heavyA.angledBox(bx, -6, bz + 6.5, 2.8, 7.5, 4.5, 0, 0.12, 0, ZAKU.gunBright, MAT.METAL_SPEC);
  armR_heavyA.capsule(bx, 48, bz, bx, 55, bz, 3.4, 4.3, ZAKU.gunBright, MAT.METAL_SPEC, 0.05);
  armR_heavyA.carveBox(bx - 2.0, 52, bz - 2.0, bx + 2.0, 57, bz + 2.0);
  armR_heavyA.cylinderY(bx + 4.2, 14, 26, bz + 0.5, 1.8, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_heavyA.box(bx + 3.5, 26, bz - 0.5, bx + 5.0, 27, bz + 1.5, ZAKU.monoEye, MAT.EMISSIVE_AMBER);
  armR_heavyA.box(bx - 1, 16, bz - 6, bx + 1, 20, bz - 2, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_heavyA.box(bx + 1, 23, bz - 7, bx + 4.5, 27, bz - 2, ZAKU.charcoal, MAT.METAL_SPEC);
}

function make_asr(armR_heavyB){
  const ax = 7.5, az = -8.5;
  armR_heavyB.box(ax - 2.2, 4, az - 3, ax + 2.2, 26, az + 3.5, ZAKU.gunmetal, MAT.METAL_SPEC, 0.03);
  armR_heavyB.angledBox(ax, 19, az - 6.5, 2.0, 4.2, 4.8, 0, 0.22, 0, ZAKU.oliveLight, MAT.ARMOR_MATTE);
  armR_heavyB.cylinderY(ax, 12, 28, az + 5.5, 1.9, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_heavyB.box(ax - 1, 28, az + 4.5, ax + 1, 29, az + 6.5, ZAKU.monoEye, MAT.EMISSIVE_AMBER);
  armR_heavyB.box(ax - 2.2, 26, az - 2.5, ax + 2.2, 52, az + 2.8, ZAKU.gunmetal, MAT.METAL_SPEC);
  armR_heavyB.box(ax - 2.8, 28, az - 1.5, ax + 2.8, 40, az + 1.5, '#c4cbd2', MAT.METAL_SPEC);
  armR_heavyB.cylinderY(ax, 50, 68, az + 0.5, 1.45, ZAKU.gunBright, MAT.METAL_SPEC);
  armR_heavyB.box(ax - 2.6, 66, az - 2.4, ax + 2.6, 75, az + 3.4, ZAKU.charcoal, MAT.METAL_SPEC);
  armR_heavyB.box(ax - 3.0, 68, az - 1.0, ax + 3.0, 73, az + 1.8, ZAKU.gunBright, MAT.METAL_SPEC);
}

function make_cannon(armR_heavyB){
  const cx = 7.5, cz = -8.5;
  armR_heavyB.box(cx - 2.8, 2, cz - 3.5, cx + 2.8, 30, cz + 4.0, GM.rifle, MAT.METAL_SPEC, 0.03); // heavy artillery breech
  armR_heavyB.box(cx - 2.0, 16, cz - 8.5, cx + 2.0, 25, cz - 3.5, GM.frame, MAT.METAL_SPEC);     // drum/box clip
  armR_heavyB.box(cx - 1.5, 14, cz + 4.0, cx + 1.5, 28, cz + 6.8, GM.frame, MAT.METAL_SPEC);     // target scope
  armR_heavyB.box(cx - 1.0, 28, cz + 4.5, cx + 1.0, 29, cz + 6.2, GM.visor, MAT.EMISSIVE_CYAN);
  armR_heavyB.cylinderY(cx, 30, 69, cz + 0.5, 2.2, GM.rifleLight, MAT.METAL_SPEC);               // massive 180mm barrel!
  armR_heavyB.box(cx - 3.0, 66, cz - 2.6, cx + 3.0, 75, cz + 3.6, GM.frame, MAT.METAL_SPEC);     // slotted artillery muzzle brake!
}

export function buildHeavyGear(renderer){
  const meshes={};
  for(const [name,make] of Object.entries({bazooka:make_bazooka,asr:make_asr,cannon:make_cannon})){
    const grid=new VoxelGrid();
    make(grid);
    meshes[name]=renderer.uploadVoxelMesh(grid.bake(.52));
  }
  return meshes;
}
