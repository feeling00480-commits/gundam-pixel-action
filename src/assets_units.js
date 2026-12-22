// Boss Mobile Suits, Armored Tanks & Ruined City Combat Props
//   - ZEON BOSS:  MS-07B-3 Gouf Custom (Norris Packard — Steel Blue, 2x Spiked Pauldrons, Gatling Shield + Heat Sword!)
//   - EFSF BOSS:  RX-79[G] Gundam Ground Type (08th MS Team — V-Fin, Navy/Red/Yellow Chest, Weapon Container, 180mm Cannon!)
//   - ZEON TANK:  HT-01B Magella Attack (Catamaran 3-Barrel Base + Swept-Wing VTOL 175mm Recoilless Top!)
//   - EFSF TANK:  M61A5 Type-61 5+ (Standard 7-Wheel & Side-Skirt Variants!)

import { VoxelGrid, MAT } from './voxel.js';

const GOUF = {
  blueLight: '#6083a6', // Authentic RFV weathered slate-blue primary armor (pauldrons, arms, head, flared calves)
  blueHi:    '#82a5c7',
  blueDark:  '#425f7d',
  navy:      '#2b3c52', // Deep navy-charcoal chest, skirts, knees & boots
  navyDark:  '#1d293a',
  charcoal:  '#22272e', // Dark inner frame, elbow/rear-knee double hinges, backpack, ribbed hoses, soles
  gunmetal:  '#3a404a', // Heavy 75mm 6-barrel Gatling receiver, drum mag, feed belt & hilt
  gunBright: '#68717e', // Rotary barrel steel & clamp highlights
  cockpit:   '#ff7b24', // Glowing warm amber-orange V-slit chest cockpit vents!
  monoEye:   '#ff2052', // Glowing red-magenta mono-eye
  zeonWhite: '#e6ecf2', // Crisp white Zeon crest emblem on front shield face
  swordSteel:'#b8c4d0', // Solid metallic Type-D III Heat Sword blade
  swordEdge: '#ff9632', // Glowing heated thermal cutting edge
};

const RX79 = {
  white:     '#e4e7eb', // Cool pale off-white primary armor
  whiteHi:   '#f5f7fa',
  whiteShade:'#bcc2cc',
  navy:      '#273f70', // Deep navy-indigo chest & shield lower wedge
  navyDark:  '#1a2b4f',
  red:       '#cf342b', // Vivid crimson cockpit hatch, chin, V-fin crest, crotch & boots
  redBright: '#e85046',
  yellow:    '#f2c238', // Golden-yellow V-fin & chest vents!
  tealRail:  '#497a82', // Slate-teal top bar on Short Shield
  frame:     '#2b313a', // Dark grey backpack/container, joints & rifle
  rifleLight:'#6e7884',
  eyes:      '#36f58c', // Bright emerald-green Gundam eyes & forehead camera!
};

const MAGELLA = {
  tan:       '#6b8a63', // Classic Zeon military sage-olive green hull & VTOL top
  tanLight:  '#89a87c',
  tanDark:   '#4a6345',
  rust:      '#42583d', // Dark military olive recoil collar band & rear exhaust accents
  gun:       '#2e3438', // 3-barrel nose autocannon, tracks & VTOL nozzles
  gunBright: '#566066',
  glass:     '#527a99', // Bubble canopy dome
};

const T61 = {
  khaki:      '#9c957e',
  khakiLight: '#b3ac94',
  khakiDark:  '#78725e',
  track:      '#2b2e33',
  wheel:      '#5e5a4d',
  gun:        '#6e6b62',
  headlight:  '#ffe184',
};

// ======================== 1. ZEON BOSS: MS-07B-3 GOUF CUSTOM (FULLY ARTICULATED) ========================
// Faithfully sculpted from official MS-07B-3 Gouf Custom front & back views (Requiem for Vengeance / 08th MS Team):
// - Compact domed head w/ thin forehead blade fin, louvered trapezoidal snout, recessed red mono-eye & dark cheek hoses
// - Broad navy-charcoal chest w/ glowing amber-orange V-slit cockpit vents, ribbed dark waist hoses & rectangular thruster backpack
// - Separate articulated arms:
//   * Right Arm (-X): Upward-curving crescent-horn pauldron, Heat Rod wrist pod, natural duelist grip Type-D III Heat Sword
//   * Left Arm (+X): Matching crescent-horn pauldron, 35mm forearm MG, faceted hexagonal Kite Shield w/ white Zeon crest,
//     6-barrel 75mm rotary Gatling w/ 3 barrel clamp rings, rear transverse Drum Magazine & curved Ammo Feed Belt!
export function buildGoufCustomParts() {
  const scale = 0.54; // Imposing 18.2m Ace Boss presence!

  // 1) Pelvis & Multi-Piece Navy-Charcoal Skirts + Dark Ribbed Waist Hoses
  const pelvis = new VoxelGrid();
  pelvis.capsule(-9.0, 0, 0, 9.0, 0, 0, 4.2, 4.2, GOUF.charcoal, MAT.METAL_SPEC, 0.2);
  pelvis.cylinderZ(0, 0, -2, 8.5, 5.4, GOUF.charcoal, MAT.METAL_SPEC);
  // Narrow central codpiece block + angled front armor plates + wrap side skirts + flat trapezoidal rear skirt
  pelvis.angledBox(0, 6.2, -2.8, 3.0, 3.8, 6.6, 0, -0.14, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
  pelvis.angledBox(-6.0, 6.0, -3.2, 3.8, 2.1, 7.0, -0.15, -0.18, -0.12, GOUF.navy, MAT.ARMOR_MATTE);
  pelvis.angledBox(6.0, 6.0, -3.2, 3.8, 2.1, 7.0, 0.15, -0.18, 0.12, GOUF.navy, MAT.ARMOR_MATTE);
  pelvis.angledBox(-10.0, 0, -3.0, 2.1, 6.2, 6.8, 0, 0, -0.22, GOUF.navy, MAT.ARMOR_MATTE);
  pelvis.angledBox(10.0, 0, -3.0, 2.1, 6.2, 6.8, 0, 0, 0.22, GOUF.navy, MAT.ARMOR_MATTE);
  pelvis.angledBox(0, -7.0, -3.2, 9.2, 2.3, 7.2, 0, 0.16, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
  // Ribbed dark gunmetal waist power pipes curving into the lower backpack
  for (let i = 0; i <= 24; i++) {
    const ang = -Math.PI * 0.90 + (i / 24) * Math.PI * 1.80;
    const bead = (i % 2 === 0);
    pelvis.ellipsoid(Math.sin(ang) * 9.8, Math.cos(ang) * 7.8, 4.6,
      bead ? 1.55 : 1.15, bead ? 1.55 : 1.15, bead ? 1.55 : 1.15,
      bead ? GOUF.gunmetal : GOUF.charcoal, MAT.METAL_SPEC);
  }

  // 2) Heroic 44-Voxel RFV Gouf Custom Legs (stout thighs, blocky navy knee pads, exposed rear double-hinge, bell-bottom calves!)
  function buildGoufLeg(sideSign) {
    const g = new VoxelGrid();
    g.ellipsoid(0, 0, 0.5, 4.6, 4.6, 4.4, GOUF.charcoal, MAT.METAL_SPEC);
    g.capsule(0, 0, 1.0, -sideSign * 3.0, 0, 0.5, 3.6, 3.6, GOUF.charcoal, MAT.METAL_SPEC, 0.2);

    const kx = sideSign * 3.2, ky = 2.6, kz = -20.8;
    // Stout weathered slate-blue thigh
    g.capsule(0, 0, -1.0, kx, ky, kz + 2.0, 5.5, 4.8, GOUF.blueLight, MAT.ARMOR_MATTE, 0.28);
    g.capsule(0, 2.4, -3.5, kx, ky + 2.0, kz + 3.0, 3.6, 3.0, GOUF.blueHi, MAT.ARMOR_MATTE, 0.25);

    // Prominent dark navy-charcoal blocky knee pad w/ angled upper lip + exposed rear double-hinge knee frame!
    g.ellipsoid(kx, ky - 1.2, kz, 4.6, 4.8, 4.4, GOUF.charcoal, MAT.METAL_SPEC);
    g.angledBox(kx, ky - 4.2, kz, 3.6, 2.2, 4.2, 0, 0.12, 0, GOUF.gunmetal, MAT.METAL_SPEC); // rear double-hinge detail
    g.angledBox(kx, ky + 4.4, kz + 1.4, 4.0, 2.8, 6.2, 0, -0.22, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
    g.angledBox(kx, ky + 5.2, kz + 3.8, 3.2, 1.4, 2.2, 0, -0.35, 0, GOUF.navy, MAT.ARMOR_MATTE);

    // Iconic wide flared bell-bottom Gouf Custom lower leg + vertical front shin ridge + rear calf thruster vents
    const ax = sideSign * 6.4, ay = -1.2, az = -38.4;
    g.capsule(kx, ky - 0.8, kz - 1.8, ax, ay, az + 0.8, 4.8, 7.6, GOUF.blueLight, MAT.ARMOR_MATTE, 0.24);
    g.capsule(kx, ky + 2.6, kz - 3.5, ax, ay + 5.0, az + 2.2, 2.8, 4.4, GOUF.blueHi, MAT.ARMOR_MATTE, 0.30);
    // Outer/rear calf recessed thruster vents (visible in back view!)
    g.angledBox(ax + sideSign * 5.2, ay - 2.0, az + 7.5, 1.8, 2.8, 4.2, 0, 0.14, sideSign * 0.24, GOUF.charcoal, MAT.METAL_SPEC);
    g.angledBox(ax, ay - 6.0, az + 6.5, 3.4, 1.8, 4.6, 0, 0.22, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
    // Slanted ankle armor cuff & solid dark ankle drum
    g.angledBox(ax, ay + 1.0, az + 1.5, 6.2, 6.4, 2.2, sideSign * -0.18, 0, 0, GOUF.blueDark, MAT.ARMOR_MATTE);
    g.cylinderZ(ax, ay + 0.5, -42.5, az + 2.0, 4.4, GOUF.charcoal, MAT.METAL_SPEC);

    // Heavy wide dark navy-charcoal boots w/ two-piece angled toe/instep armor & squared heel
    const footYaw = sideSign * -0.20;
    g.angledBox(ax, ay + 3.8, -40.4, 5.4, 9.2, 2.8, footYaw, -0.12, 0, GOUF.navy, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay + 6.2, -41.4, 4.4, 4.2, 2.0, footYaw, -0.18, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay - 3.0, -40.8, 4.6, 3.6, 2.6, footYaw, 0.08, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay + 2.4, -43.0, 6.0, 10.2, 1.6, footYaw, 0, 0, GOUF.charcoal, MAT.METAL_SPEC);
    return g.bake(scale);
  }

  // 3) Torso & Compact Aggressive RFV Gouf Custom Head
  const torso = new VoxelGrid();
  torso.cylinderZ(0, 0, -3, 6.5, 5.8, GOUF.charcoal, MAT.METAL_SPEC);
  torso.capsule(0, 0, 0, 0, 0, 6.5, 6.8, 8.2, GOUF.navyDark, MAT.ARMOR_MATTE, 0.55);
  // Broad dark navy-charcoal sculpted chest flanks + recessed collarbone intake vents
  torso.angledBox(-6.6, 0.8, 12.6, 5.6, 7.6, 7.4, 0.12, 0.08, -0.06, GOUF.navy, MAT.ARMOR_MATTE);
  torso.angledBox(6.6, 0.8, 12.6, 5.6, 7.6, 7.4, -0.12, 0.08, 0.06, GOUF.navy, MAT.ARMOR_MATTE);
  torso.box(-9.8, -6.2, 6, 9.8, 6.0, 19.2, GOUF.navy, MAT.ARMOR_MATTE, 0.03);
  // Collarbone recessed vent slats
  torso.box(-9.0, 5.5, 16.0, -4.5, 7.8, 18.6, GOUF.charcoal, MAT.METAL_SPEC);
  torso.box(4.5, 5.5, 16.0, 9.0, 7.8, 18.6, GOUF.charcoal, MAT.METAL_SPEC);
  // Protruding central chest armor housing + iconic dual glowing AMBER-ORANGE V-slit cockpit vents!
  torso.angledBox(0, 6.4, 14.8, 4.6, 4.6, 4.8, 0, -0.18, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
  torso.angledBox(0, 7.6, 9.2, 3.8, 3.6, 3.2, 0, 0.16, 0, GOUF.charcoal, MAT.METAL_SPEC);
  torso.angledBox(-2.0, 9.6, 10.2, 1.7, 1.2, 1.2, 0.25, 0, 0.28, GOUF.cockpit, MAT.EMISSIVE_AMBER);
  torso.angledBox(2.0, 9.6, 10.2, 1.7, 1.2, 1.2, -0.25, 0, -0.28, GOUF.cockpit, MAT.EMISSIVE_AMBER);
  // Solid internal shoulder axle drum (prevents any shoulder gaps while arms rotate!)
  torso.capsule(-16.0, 0, 16.5, 16.0, 0, 16.5, 4.4, 4.4, GOUF.charcoal, MAT.METAL_SPEC, 0.15);

  // Compact, Low-Set Gouf Custom Helmet (wide dome + flared cheek rim + thin vertical commander fin + recessed red mono-eye!)
  torso.cylinderZ(0, 0, 19.0, 22.5, 4.0, GOUF.charcoal, MAT.METAL_SPEC);
  torso.ellipsoid(0, -0.2, 26.8, 6.2, 6.2, 4.0, GOUF.blueLight, MAT.ARMOR_MATTE);
  torso.ellipsoid(0, -0.4, 29.0, 4.6, 4.8, 2.2, GOUF.blueHi, MAT.ARMOR_MATTE);
  // Flared helmet cheek skirt wrapping down toward collar
  torso.angledBox(-4.8, -0.8, 23.0, 1.6, 4.8, 2.8, 0.12, 0, -0.22, GOUF.blueDark, MAT.ARMOR_MATTE);
  torso.angledBox(4.8, -0.8, 23.0, 1.6, 4.8, 2.8, -0.12, 0, 0.22, GOUF.blueDark, MAT.ARMOR_MATTE);
  // Forward trapezoidal snout w/ dark vertical intake louvers
  torso.angledBox(0, 5.4, 22.6, 2.7, 4.0, 1.9, 0, 0.12, 0, GOUF.blueLight, MAT.ARMOR_MATTE);
  torso.box(-1.6, 8.2, 21.4, 1.6, 9.4, 23.8, GOUF.charcoal, MAT.METAL_SPEC);
  // Recessed dark horizontal brow visor slit + glowing red-magenta mono-eye
  torso.carveBox(-5.6, 2.4, 23.6, 5.6, 8.0, 26.0);
  torso.cylinderZ(0, 0, 23.4, 26.2, 4.0, GOUF.charcoal, MAT.METAL_SPEC);
  torso.box(-1.1, 3.4, 24.2, 1.1, 4.3, 25.4, GOUF.monoEye, MAT.EMISSIVE_AMBER);
  // Thin sharp vertical Commander Blade Fin on crown (slightly forward of center)
  torso.capsule(0, 2.2, 29.8, 0, -1.0, 39.2, 1.15, 0.35, GOUF.blueHi, MAT.ARMOR_MATTE, 0.5);
  // Dark ribbed cheek hoses sweeping from snout back into neck under helmet rim
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const bead = (i % 2 === 0);
      torso.ellipsoid(side * (2.8 + Math.sin(t * Math.PI * 0.85) * 3.8), 7.0 - t * 10.8, 21.8 + t * t * 3.0,
        bead ? 1.25 : 0.95, bead ? 1.25 : 0.95, bead ? 1.25 : 0.95,
        bead ? GOUF.gunmetal : GOUF.charcoal, MAT.METAL_SPEC);
    }
  }

  // 4) Detailed Rectangular RFV Backpack (beveled top, twin upper vents & dual angled lower thruster bells)
  const backpack = new VoxelGrid();
  backpack.angledBox(0, -8.8, 13.5, 8.2, 4.8, 7.6, 0, 0.08, 0, GOUF.navyDark, MAT.ARMOR_MATTE);
  backpack.angledBox(0, -9.2, 20.6, 6.6, 3.8, 1.8, 0, 0.24, 0, GOUF.charcoal, MAT.METAL_SPEC);
  backpack.cylinderY(-4.6, -13.8, -11.6, 17.0, 2.0, GOUF.gunmetal, MAT.METAL_SPEC);
  backpack.cylinderY(4.6, -13.8, -11.6, 17.0, 2.0, GOUF.gunmetal, MAT.METAL_SPEC);
  backpack.box(-5.2, -13.6, 10.0, 5.2, -12.6, 14.5, GOUF.charcoal, MAT.METAL_SPEC);
  // Twin recessed angled bottom thruster nozzles
  backpack.capsule(-4.4, -9.5, 6.2, -5.2, -11.5, 2.6, 2.2, 2.8, GOUF.gunmetal, MAT.METAL_SPEC, 0.1);
  backpack.capsule(4.4, -9.5, 6.2, 5.2, -11.5, 2.6, 2.2, 2.8, GOUF.gunmetal, MAT.METAL_SPEC, 0.1);

  // Helper: Sculpt Iconic Curved Crescent-Horn Gouf Shoulder Pauldron at local arm origin (0, 0, 0)
  function addCurvedPauldron(g, sideSign) {
    // Inner shoulder ball seal
    g.ellipsoid(0, 0, 0, 4.4, 4.4, 4.4, GOUF.charcoal, MAT.METAL_SPEC);
    // Wide rounded domed slate-blue pauldron + layered dark lower trim skirt
    g.ellipsoid(sideSign * 2.2, 0, 3.2, 7.2, 7.4, 6.6, GOUF.blueLight, MAT.ARMOR_MATTE);
    g.ellipsoid(sideSign * 2.0, 0, 5.2, 5.4, 5.6, 3.2, GOUF.blueHi, MAT.ARMOR_MATTE);
    g.angledBox(sideSign * 3.0, 0, -1.8, 7.4, 7.4, 2.0, 0, 0, sideSign * 0.24, GOUF.blueDark, MAT.ARMOR_MATTE);
    // ICONIC UPWARD-CURVING CRESCENT MAIN HORN (3-segment arc sweeping OUT then sharply UP!)
    g.capsule(sideSign * 5.8, 0, 4.4, sideSign * 10.8, 0, 6.4, 3.1, 2.2, GOUF.blueHi, MAT.ARMOR_MATTE, 0.0);
    g.capsule(sideSign * 10.8, 0, 6.4, sideSign * 14.4, 0, 10.6, 2.2, 1.35, GOUF.blueHi, MAT.ARMOR_MATTE, 0.0);
    g.capsule(sideSign * 14.4, 0, 10.6, sideSign * 16.2, 0, 15.6, 1.35, 0.45, GOUF.blueLight, MAT.ARMOR_MATTE, 0.0);
    // Bold Front & Rear Conical Spikes with dark collar bases!
    g.ellipsoid(sideSign * 4.8, 4.2, 2.6, 2.4, 2.2, 2.2, GOUF.navyDark, MAT.ARMOR_MATTE);
    g.capsule(sideSign * 5.0, 4.6, 2.6, sideSign * 9.8, 9.2, 4.2, 2.0, 0.45, GOUF.blueHi, MAT.ARMOR_MATTE, 0.0);
    g.ellipsoid(sideSign * 4.8, -4.2, 2.6, 2.4, 2.2, 2.2, GOUF.navyDark, MAT.ARMOR_MATTE);
    g.capsule(sideSign * 5.0, -4.6, 2.6, sideSign * 9.8, -9.2, 4.2, 2.0, 0.45, GOUF.blueHi, MAT.ARMOR_MATTE, 0.0);
  }

  // 5) Right Arm (-X): Lowered Side-Rest Duelist Heat Sword Arm (ROBOT魂 ver. A.N.I.M.E. iconic stance!)
  // Arm hangs naturally DOWN & OUTWARD beside the right hip, holding the long curved Heat Sword low at the right side!
  const armR_sword = new VoxelGrid();
  addCurvedPauldron(armR_sword, -1);
  // Segmented slate-blue upper arm angled naturally down & outward clear of torso
  armR_sword.capsule(-0.6, 0, -1.0, -4.4, -0.4, -11.4, 3.8, 3.4, GOUF.blueLight, MAT.ARMOR_MATTE, 0.22);
  armR_sword.ellipsoid(-4.6, -0.3, -12.0, 3.4, 3.4, 3.3, GOUF.charcoal, MAT.METAL_SPEC);
  // Chunky forearm continuing down & slightly outward-forward beside the right hip
  armR_sword.capsule(-4.6, -0.2, -12.4, -8.0, 3.6, -23.0, 3.5, 3.8, GOUF.blueHi, MAT.ARMOR_MATTE, 0.25);
  // Outer-forearm Heat Rod wire-launcher housing
  armR_sword.angledBox(-9.4, 1.4, -18.0, 1.7, 3.6, 4.4, 0, 0.25, -0.24, GOUF.navyDark, MAT.METAL_SPEC);
  armR_sword.capsule(-9.8, 2.2, -19.8, -10.8, 3.6, -22.2, 1.0, 0.9, GOUF.gunBright, MAT.METAL_SPEC, 0.2);
  // 5-fingered dark manipulator fist hanging low beside the right thigh
  armR_sword.ellipsoid(-8.5, 4.6, -24.4, 3.0, 3.0, 2.9, GOUF.charcoal, MAT.METAL_SPEC);

  // Type-D III Heat Sword gripped low at the right side, sweeping cleanly OUTWARD & slightly DOWN-FORWARD!
  // Ribbed dark gunmetal hilt + rounded pommel (slightly inward behind knuckles) + stepped cross-guard
  armR_sword.capsule(-5.2, 3.8, -23.4, -11.4, 5.4, -25.4, 1.25, 1.25, GOUF.gunmetal, MAT.METAL_SPEC, 0.3);
  armR_sword.ellipsoid(-4.8, 3.6, -23.2, 1.75, 1.75, 1.75, GOUF.gunBright, MAT.METAL_SPEC); // pommel cap
  armR_sword.angledBox(-11.6, 5.5, -25.5, 1.6, 2.4, 4.4, 0.24, 0, -0.28, GOUF.gunmetal, MAT.METAL_SPEC); // cross-guard
  // Long, sleek, slightly-curved metallic broadsword sweeping OUTWARD (-X) & low (-Z) clear of the legs!
  armR_sword.capsule(-12.2, 5.6, -25.8, -28.0, 9.2, -30.2, 1.20, 1.05, GOUF.gunmetal, MAT.METAL_SPEC, 0.6);
  armR_sword.capsule(-28.0, 9.2, -30.2, -41.0, 11.4, -31.2, 1.05, 0.32, GOUF.gunmetal, MAT.METAL_SPEC, 0.6);
  // Gleaming steel flat & heated thermal cutting edge along the sweeping outer curve
  armR_sword.capsule(-13.0, 6.2, -26.8, -28.5, 9.8, -31.2, 0.85, 0.72, GOUF.swordSteel, MAT.METAL_SPEC, 0.4);
  armR_sword.capsule(-28.5, 9.8, -31.2, -40.5, 11.8, -31.8, 0.72, 0.30, GOUF.swordEdge, MAT.EMISSIVE_AMBER, 0.2);

  // 6) Left Arm (+X): Master-Grade 75mm 6-Barrel Gatling Shield Arm (Origin = Left Shoulder Joint!)
  const armL_gatling = new VoxelGrid();
  addCurvedPauldron(armL_gatling, 1);
  // Upper arm -> dark elbow hinge -> chunky forearm + 3-barrel 35mm forearm machine gun
  armL_gatling.capsule(0.6, 0, -1.0, 2.4, 5.2, -9.5, 3.8, 3.4, GOUF.blueLight, MAT.ARMOR_MATTE, 0.22);
  armL_gatling.ellipsoid(2.4, 5.8, -10.0, 3.5, 3.5, 3.4, GOUF.charcoal, MAT.METAL_SPEC);
  armL_gatling.capsule(2.4, 6.2, -10.0, 1.4, 19.0, -9.0, 3.5, 3.9, GOUF.blueHi, MAT.ARMOR_MATTE, 0.25);
  armL_gatling.ellipsoid(1.2, 20.5, -9.0, 3.0, 3.0, 2.8, GOUF.charcoal, MAT.METAL_SPEC);
  // Integrated 35mm 3-barrel forearm machine gun tucked atop left wrist!
  armL_gatling.box(-0.6, 12.5, -6.5, 3.4, 19.5, -4.2, GOUF.gunmetal, MAT.METAL_SPEC);
  armL_gatling.cylinderY(0.4, 19.5, 24.5, -5.2, 0.65, GOUF.gunBright, MAT.METAL_SPEC);
  armL_gatling.cylinderY(1.6, 19.5, 24.5, -5.2, 0.65, GOUF.gunBright, MAT.METAL_SPEC);
  armL_gatling.cylinderY(2.8, 19.5, 24.5, -5.2, 0.65, GOUF.gunBright, MAT.METAL_SPEC);

  // Heavy dark mounting bracket connecting forearm to the Gatling Shield assembly (zero gap!)
  armL_gatling.capsule(2.8, 13.5, -9.0, 7.6, 14.5, -9.0, 3.0, 3.0, GOUF.charcoal, MAT.METAL_SPEC, 0.4);
  armL_gatling.capsule(1.6, 19.5, -9.5, 5.6, 19.5, -11.5, 2.2, 2.2, GOUF.charcoal, MAT.METAL_SPEC, 0.4);

  // FACETED HEXAGONAL KITE SHIELD mounted cleanly along outer-left forearm (+X side)!
  // Main shield body + pointed front nose + tapered rear upper tip + dark frame + raised central spine + WHITE ZEON CREST!
  armL_gatling.angledBox(8.2, 16.5, -7.8, 1.8, 13.0, 7.6, -0.10, 0.04, 0.20, GOUF.navyDark, MAT.ARMOR_MATTE);
  armL_gatling.angledBox(9.3, 16.5, -7.6, 1.0, 11.4, 6.2, -0.10, 0.04, 0.20, GOUF.blueLight, MAT.ARMOR_MATTE);
  // Pointed front tip of hexagonal kite shield
  armL_gatling.angledBox(9.0, 30.2, -7.4, 1.4, 4.2, 4.4, -0.10, 0.04, 0.20, GOUF.navyDark, MAT.ARMOR_MATTE);
  armL_gatling.angledBox(9.5, 33.4, -7.2, 1.1, 2.2, 2.4, -0.10, 0.04, 0.20, GOUF.blueLight, MAT.ARMOR_MATTE);
  // Tapered rear shield crown + viewing notch + raised central ridge spine!
  armL_gatling.angledBox(7.8, 2.8, -8.2, 1.5, 3.8, 4.6, -0.10, 0.04, 0.20, GOUF.navyDark, MAT.ARMOR_MATTE);
  armL_gatling.angledBox(10.0, 16.5, -7.5, 0.9, 13.5, 1.4, -0.10, 0.04, 0.20, GOUF.blueHi, MAT.ARMOR_MATTE);
  // Upper dark viewing slit + White Zeon Crest emblem on the lower-front face of the shield!
  armL_gatling.angledBox(10.1, 8.8, -7.8, 0.8, 1.6, 3.6, -0.10, 0.04, 0.20, GOUF.charcoal, MAT.METAL_SPEC);
  armL_gatling.angledBox(10.4, 21.5, -7.4, 0.7, 3.0, 2.8, -0.10, 0.04, 0.20, GOUF.zeonWhite, MAT.ARMOR_MATTE);
  // Rear-protruding Heat Sword Scabbard Slot along the inner shield spine (authentic detail!)
  armL_gatling.capsule(6.4, 1.0, -7.8, 5.8, -8.5, -8.2, 1.3, 1.1, GOUF.gunmetal, MAT.METAL_SPEC, 0.3);

  // ICONIC 75mm 6-BARREL HEAVY ROTARY GATLING GUN (slung cleanly along the inner-lower edge of shield!)
  // Chunky angular dark gunmetal Gatling receiver housing
  armL_gatling.box(3.2, 11.0, -16.8, 9.2, 28.5, -10.0, GOUF.gunmetal, MAT.METAL_SPEC, 0.04);
  armL_gatling.box(4.2, 13.5, -17.6, 8.4, 26.5, -15.8, GOUF.charcoal, MAT.METAL_SPEC); // lower receiver rail
  // MASSIVE TRANSVERSE DRUM MAGAZINE mounted on the rear-inner side behind elbow (from front & back official views!)
  for (let dx = -3.2; dx <= 3.6; dx += 1.0) {
    const isRim = (dx < -2.0 || dx > 2.4);
    armL_gatling.ellipsoid(dx, 9.2, -13.2, 1.1, 5.4, 5.4, isRim ? GOUF.charcoal : GOUF.gunmetal, MAT.METAL_SPEC);
  }
  armL_gatling.ellipsoid(-3.4, 9.2, -13.2, 1.2, 2.6, 2.6, GOUF.gunBright, MAT.METAL_SPEC); // inner drum hub cap
  // CURVED ARTICULATED AMMUNITION FEED BELT arching smoothly from Drum Magazine into Gatling breech (step_91.png!)
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const fx = -0.5 + t * 6.8;
    const fy = 6.2 + Math.sin(t * Math.PI) * 3.8 + t * 8.2;
    const fz = -16.4 + Math.sin(t * Math.PI) * 2.2 + t * 2.4;
    armL_gatling.angledBox(fx, fy, fz, 1.3, 2.6, 1.1, 0, 0, 0.25, (i % 2 === 0) ? GOUF.gunBright : GOUF.charcoal, MAT.METAL_SPEC);
  }
  // TRUE 6-BARREL CIRCULAR ROTARY CLUSTER extending straight forward + 3 stepped barrel clamp rings!
  const gx = 6.0, gz = -13.4;
  armL_gatling.cylinderY(gx, 28.0, 54.0, gz, 1.0, GOUF.charcoal, MAT.METAL_SPEC); // central rotor spindle
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const bx = gx + Math.cos(a) * 2.15;
    const bz = gz + Math.sin(a) * 2.15;
    armL_gatling.cylinderY(bx, 28.0, 55.5, bz, 0.85, GOUF.gunBright, MAT.METAL_SPEC);
  }
  // 3 stepped barrel clamp collars + heavy perforated muzzle brake ring
  armL_gatling.cylinderY(gx, 34.0, 36.2, gz, 3.25, GOUF.gunmetal, MAT.METAL_SPEC);
  armL_gatling.cylinderY(gx, 43.0, 45.2, gz, 3.25, GOUF.gunmetal, MAT.METAL_SPEC);
  armL_gatling.cylinderY(gx, 51.5, 54.8, gz, 3.45, GOUF.charcoal, MAT.METAL_SPEC);

  return {
    scale,
    articulated: true,
    pelvis: pelvis.bake(scale),
    legR: buildGoufLeg(-1),
    legL: buildGoufLeg(1),
    torso: torso.bake(scale),
    backpack: backpack.bake(scale),
    armR_sword: armR_sword.bake(scale),
    armL_gatling: armL_gatling.bake(scale),
  };
}

// ======================== 2. EFSF BOSS: RX-79[G] GUNDAM GROUND TYPE ========================
export function buildGroundGundamParts() {
  const scale = 0.54; // Heroic Boss scale!

  // Pelvis & Classic Gundam White/Red Skirt Armor
  const pelvis = new VoxelGrid();
  pelvis.capsule(-8.5, 0, 0, 8.5, 0, 0, 4.0, 4.0, RX79.frame, MAT.METAL_SPEC, 0.2);
  pelvis.cylinderZ(0, 0, -2, 8, 5.0, RX79.frame, MAT.METAL_SPEC);
  pelvis.angledBox(0, 5.8, -3.0, 3.0, 3.6, 6.2, 0, -0.12, 0, RX79.whiteShade, MAT.ARMOR_MATTE);
  pelvis.box(-2.2, 7.4, -3.5, 2.2, 9.6, 2.2, RX79.red, MAT.ARMOR_MATTE); // iconic crimson crotch block!
  pelvis.box(-1.2, 9.6, -1.0, 1.2, 10.0, 1.0, RX79.yellow, MAT.ARMOR_MATTE); // yellow V emblem!
  pelvis.angledBox(-6.0, 5.8, -3.2, 3.8, 2.0, 6.8, -0.14, -0.16, -0.10, RX79.white, MAT.ARMOR_MATTE);
  pelvis.angledBox(6.0, 5.8, -3.2, 3.8, 2.0, 6.8, 0.14, -0.16, 0.10, RX79.white, MAT.ARMOR_MATTE);
  pelvis.angledBox(-9.6, 0, -2.8, 1.9, 5.6, 6.4, 0, 0, -0.20, RX79.white, MAT.ARMOR_MATTE);
  pelvis.angledBox(9.6, 0, -2.8, 1.9, 5.6, 6.4, 0, 0, 0.20, RX79.white, MAT.ARMOR_MATTE);
  pelvis.angledBox(0, -6.6, -2.8, 8.8, 2.1, 6.4, 0, 0.16, 0, RX79.whiteShade, MAT.ARMOR_MATTE);

  // Heroic 44-Voxel RX-79[G] Legs (Outer-Calf Beam Saber Pods + Crimson-Red Boots!)
  function buildGundamLeg(sideSign) {
    const g = new VoxelGrid();
    g.ellipsoid(0, 0, 0.5, 4.4, 4.4, 4.2, RX79.frame, MAT.METAL_SPEC);
    g.capsule(0, 0, 0.5, -sideSign * 3.0, 0, 0.5, 3.5, 3.5, RX79.frame, MAT.METAL_SPEC, 0.2);

    const kx = sideSign * 3.2, ky = 2.6, kz = -21.0;
    g.capsule(0, 0, -1.0, kx, ky, kz + 2.0, 5.1, 4.4, RX79.white, MAT.ARMOR_MATTE, 0.58);
    g.capsule(0, 2.2, -3.5, kx, ky + 1.8, kz + 3.0, 3.2, 2.7, RX79.whiteHi, MAT.ARMOR_MATTE, 0.52);

    g.ellipsoid(kx, ky - 0.5, kz, 4.5, 4.5, 4.2, RX79.frame, MAT.METAL_SPEC);
    g.angledBox(kx, ky + 3.8, kz + 0.5, 3.8, 2.6, 5.5, 0, -0.18, 0, RX79.white, MAT.ARMOR_MATTE);
    g.angledBox(kx, ky + 5.2, kz + 1.2, 2.6, 1.5, 3.4, 0, -0.18, 0, RX79.frame, MAT.METAL_SPEC);

    const ax = sideSign * 5.8, ay = -1.0, az = -38.0;
    g.capsule(kx, ky - 0.5, kz - 1.5, ax, ay, az + 1.0, 4.5, 5.6, RX79.white, MAT.ARMOR_MATTE, 0.60);
    g.capsule(kx, ky + 2.5, kz - 3.5, ax, ay + 4.0, az + 2.0, 2.9, 3.3, RX79.whiteHi, MAT.ARMOR_MATTE, 0.55);

    // Outer-Calf Beam Saber Pod
    const podX = ax + sideSign * 5.4, podY = ay - 0.2, podZ = az + 8.5;
    g.capsule(ax + sideSign * 2.0, podY, podZ, podX, podY, podZ, 2.8, 2.4, RX79.whiteShade, MAT.ARMOR_MATTE, 0.5);
    g.angledBox(podX, podY, podZ, 1.8, 2.8, 6.2, 0, 0, sideSign * 0.14, RX79.white, MAT.ARMOR_MATTE);

    g.angledBox(ax, ay + 0.8, az + 1.8, 5.4, 5.6, 2.4, sideSign * -0.18, 0, 0, RX79.whiteShade, MAT.ARMOR_MATTE);
    g.cylinderZ(ax, ay + 0.5, -42.5, az + 2.0, 4.1, RX79.frame, MAT.METAL_SPEC);

    // Vivid Crimson-Red Gundam Boots with Pale-Grey Instep Armor!
    const footYaw = sideSign * -0.20;
    g.angledBox(ax, ay + 3.4, -40.8, 5.0, 8.8, 2.6, footYaw, -0.10, 0, RX79.red, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay + 4.2, -39.2, 3.4, 5.6, 1.6, footYaw, -0.16, 0, RX79.whiteHi, MAT.ARMOR_MATTE);
    g.angledBox(ax, ay + 2.4, -43.0, 5.6, 9.6, 1.5, footYaw, 0, 0, RX79.frame, MAT.METAL_SPEC);
    return g.bake(scale);
  }

  // RX-79[G] Upper Body (V-Fin Gundam Head + Navy/Red/Yellow Asymmetric Chest + Weapon Container + 180mm Cannon!)
  const upper = new VoxelGrid();
  upper.cylinderZ(0, 0, -3, 6, 5.6, RX79.frame, MAT.METAL_SPEC);
  upper.capsule(0, 0, 0, 0, 0, 6, 6.4, 7.8, RX79.red, MAT.ARMOR_MATTE, 0.65); // crimson waist band
  // Deep Navy-Indigo Torso Chest
  upper.angledBox(-6.2, 0.8, 12.6, 5.4, 7.2, 7.2, 0.10, 0.08, -0.05, RX79.navy, MAT.ARMOR_MATTE);
  upper.angledBox(6.2, 0.8, 12.6, 5.4, 7.2, 7.2, -0.10, 0.08, 0.05, RX79.navy, MAT.ARMOR_MATTE);
  upper.box(-9.5, -6, 6, 9.5, 6, 19, RX79.navy, MAT.ARMOR_MATTE, 0.03);
  // Crimson-Red Central Cockpit Hatch + Golden-Yellow Chest Vents + Upper-Left Multi-Launcher!
  upper.angledBox(0, 5.8, 12.2, 3.6, 4.4, 6.8, 0, -0.12, 0, RX79.red, MAT.ARMOR_MATTE);
  upper.box(-9.5, 7.2, 10.0, -4.5, 9.8, 14.5, RX79.yellow, MAT.ARMOR_MATTE);
  upper.box(4.5, 7.2, 10.0, 9.5, 9.8, 14.5, RX79.yellow, MAT.ARMOR_MATTE);
  upper.box(5.0, 7.8, 15.5, 9.5, 10.2, 18.8, RX79.frame, MAT.METAL_SPEC); // chest multi-launcher & vulcan!
  upper.box(-5.5, -4.5, 19, 5.5, 4.5, 21.5, RX79.white, MAT.ARMOR_MATTE); // white collar
  upper.capsule(-15.5, 0, 16.5, 15.5, 0, 16.5, 4.3, 4.3, RX79.frame, MAT.METAL_SPEC, 0.25);

  // Signature 08th MS Team Boxy Weapon Container Backpack!
  upper.angledBox(0, -10.5, 14.0, 8.8, 6.2, 9.5, 0, 0.06, 0, RX79.frame, MAT.METAL_SPEC);
  upper.box(-7.5, -16.8, 7.0, 7.5, -14.5, 21.5, RX79.whiteShade, MAT.ARMOR_MATTE);

  // ICONIC RX-79[G] GUNDAM HEAD (Yellow V-Fin + Crimson Crest + Emerald Dual Eyes + Red Chin!)
  upper.cylinderZ(0, 0, 19.0, 22.8, 3.6, RX79.frame, MAT.METAL_SPEC);
  upper.box(-4.8, -4.8, 21.8, 4.8, 4.8, 30.2, RX79.white, MAT.ARMOR_MATTE);
  upper.carveBox(-3.8, 2.8, 24.4, 3.8, 6.0, 27.2);
  upper.box(-3.8, 2.0, 24.4, 3.8, 3.2, 27.2, RX79.frame, MAT.METAL_SPEC); // dark eye mask
  upper.box(-3.2, 3.2, 25.0, -1.0, 4.0, 26.4, RX79.eyes, MAT.EMISSIVE_CYAN); // right emerald eye
  upper.box(1.0, 3.2, 25.0, 3.2, 4.0, 26.4, RX79.eyes, MAT.EMISSIVE_CYAN);   // left emerald eye
  upper.box(-3.0, 3.4, 21.8, 3.0, 5.0, 24.4, RX79.whiteHi, MAT.ARMOR_MATTE); // faceplate
  upper.box(-1.6, 4.2, 21.2, 1.6, 5.6, 22.8, RX79.red, MAT.ARMOR_MATTE);     // crimson chin guard!
  // Head crest + emerald forehead sensor + GOLDEN-YELLOW V-FIN!
  upper.box(-1.8, -4.0, 30.2, 1.8, 3.8, 33.8, RX79.whiteHi, MAT.ARMOR_MATTE);
  upper.box(-1.0, 2.8, 31.0, 1.0, 4.2, 32.8, RX79.eyes, MAT.EMISSIVE_CYAN);
  upper.box(-1.6, 4.2, 27.6, 1.6, 6.0, 30.2, RX79.red, MAT.ARMOR_MATTE);     // central crimson V-fin jewel
  upper.capsule(0, 5.5, 28.4, -10.5, 4.0, 34.8, 1.1, 0.5, RX79.yellow, MAT.ARMOR_MATTE, 0.3); // right V-fin
  upper.capsule(0, 5.5, 28.4, 10.5, 4.0, 34.8, 1.1, 0.5, RX79.yellow, MAT.ARMOR_MATTE, 0.3);  // left V-fin

  // Blocky White Shoulders
  upper.angledBox(-14.6, 0.2, 17.8, 4.6, 6.0, 5.0, 0, 0, -0.14, RX79.white, MAT.ARMOR_MATTE);
  upper.angledBox(14.6, 0.2, 17.8, 4.6, 6.0, 5.0, 0, 0, 0.14, RX79.white, MAT.ARMOR_MATTE);

  // Right Arm (-X): Heavy 180mm Ground Cannon / Beam Rifle!
  upper.capsule(-14.5, 0, 15.0, -15.8, 8.0, 7.8, 3.6, 3.3, RX79.white, MAT.ARMOR_MATTE, 0.55);
  upper.ellipsoid(-15.8, 8.5, 7.5, 3.4, 3.4, 3.2, RX79.frame, MAT.METAL_SPEC);
  upper.capsule(-15.8, 9.0, 7.5, -11.5, 20.5, 7.0, 3.4, 3.6, RX79.whiteHi, MAT.ARMOR_MATTE, 0.55);
  upper.box(-14.0, 12, 4.5, -9.0, 36, 11.0, RX79.frame, MAT.METAL_SPEC, 0.03);
  upper.cylinderY(-11.5, 36, 62, 8.0, 2.0, RX79.rifleLight, MAT.METAL_SPEC);
  upper.box(-14.0, 58, 5.6, -9.0, 65, 10.4, RX79.frame, MAT.METAL_SPEC);

  // Left Arm (+X): Iconic 08th MS Team Short Shield (Pale-Grey Upper + Navy Lower + Teal Top Bar!)
  upper.capsule(14.5, 0, 15.0, 16.0, 7.5, 7.8, 3.6, 3.3, RX79.white, MAT.ARMOR_MATTE, 0.55);
  upper.ellipsoid(16.0, 8.0, 7.5, 3.4, 3.4, 3.2, RX79.frame, MAT.METAL_SPEC);
  upper.capsule(16.0, 8.5, 7.5, 13.5, 18.5, 8.0, 3.4, 3.6, RX79.whiteHi, MAT.ARMOR_MATTE, 0.55);
  upper.capsule(13.8, 15.0, 8.2, 17.0, 16.8, 8.4, 2.8, 2.8, RX79.frame, MAT.METAL_SPEC, 0.4);
  upper.angledBox(17.4, 17.2, 10.0, 1.8, 8.8, 9.0, 0.40, -0.08, 0.14, RX79.white, MAT.ARMOR_MATTE);
  upper.angledBox(17.4, 18.8, -1.5, 1.8, 8.4, 4.6, 0.40, -0.08, 0.14, RX79.navy, MAT.ARMOR_MATTE);
  upper.angledBox(17.4, 16.0, 19.6, 1.6, 7.2, 1.4, 0.40, -0.08, 0.14, RX79.tealRail, MAT.METAL_SPEC);

  return {
    scale,
    pelvis: pelvis.bake(scale),
    legR: buildGundamLeg(-1),
    legL: buildGundamLeg(1),
    upper: upper.bake(scale),
  };
}

// ======================== 3. ZEON TANK: HT-01B MAGELLA ATTACK ========================
// Faithfully sculpted from official 08th MS Team artwork (08th_mecha_350_001_MAGELLA_ATTACK_front)!
// Two-part separable silhouette: Catamaran 3-barrel tracked base + Swept-Wing VTOL 175mm gun-pod turret!
export function buildMagellaAttackParts() {
  const scale = 0.56;

  // MAGELLA BASE (Catamaran Twin-Pontoon Tracked Chassis + Deep Central 3-Barrel Autocannon Well!)
  const hull = new VoxelGrid();
  // Central bridge & raised trapezoidal turret pedestal
  hull.box(-7, -15, 2, 7, 5, 7, MAGELLA.tanDark, MAT.ARMOR_MATTE, 0.04);
  hull.box(-6, -12, 7, 6, 2, 9, MAGELLA.tan, MAT.ARMOR_MATTE);
  // Twin flanking armored track pontoons (leaving deep recessed central front well!)
  for (const sx of [-11, 11]) {
    hull.box(sx - 4, -16, 1, sx + 4, 18, 6, MAGELLA.tan, MAT.ARMOR_MATTE, 0.05);
    hull.angledBox(sx, 18.5, 3.8, 3.6, 3.5, 2.2, 0, -0.25, 0, MAGELLA.tanLight, MAT.ARMOR_MATTE); // sloped pontoon glacis nose
    // Recessed dark tracks running full length
    hull.box(sx - 3, -17, 0, sx + 3, 19, 3, MAGELLA.gun, MAT.METAL_SPEC);
    // Side louvered deck vents & raised rear engine deck boxes with terracotta exhaust pipes!
    hull.box(sx - 2, -6, 6, sx + 2, 8, 7, MAGELLA.gun, MAT.METAL_SPEC);
    hull.box(sx - 3, -17, 6, sx + 3, -9, 9, MAGELLA.tanDark, MAT.ARMOR_MATTE);
    hull.box(sx - 1, -19, 6, sx + 1, -16, 8, MAGELLA.rust, MAT.RUST); // rear exhaust pipe tip
  }
  // Iconic Dark-Grey 3-Barrel Nose Autocannon nestled inside the central front catamaran well!
  hull.box(-5, 3, 2, 5, 11, 7, MAGELLA.gun, MAT.METAL_SPEC);
  for (const bx of [-3, 0, 3]) {
    hull.cylinderY(bx, 11, 19, 4.5, 1.0, MAGELLA.gunBright, MAT.METAL_SPEC);
  }

  // MAGELLA TOP (Swept-Wing VTOL Gun-Pod Turret + 175mm Recoilless Cannon + Tall Dorsal Fin!)
  const turret = new VoxelGrid();
  // Streamlined sloped central fuselage spine
  turret.box(-5, -13, 0, 5, 10, 6, MAGELLA.tan, MAT.ARMOR_MATTE, 0.04);
  turret.angledBox(0, -1, 6.2, 3.8, 7.5, 2.2, 0, -0.10, 0, MAGELLA.tanLight, MAT.ARMOR_MATTE);
  // Stepped rectangular cockpit glass slit on upper cupola
  turret.box(-2.5, 5.5, 5.0, 2.5, 7.5, 7.2, MAGELLA.glass, MAT.GLASS);
  // Tall swept central dorsal tail fin!
  turret.angledBox(0, -10.5, 9.5, 1.0, 5.5, 4.8, 0, 0.35, 0, MAGELLA.tanLight, MAT.ARMOR_MATTE);
  // Broad swept-back trapezoidal VTOL wings ending in upward-canted vertical wingtip stabilizers!
  for (const side of [-1, 1]) {
    turret.angledBox(side * 10.5, -4.5, 3.0, 6.8, 4.2, 1.2, side * -0.35, 0, side * 0.08, MAGELLA.tan, MAT.ARMOR_MATTE);
    turret.angledBox(side * 17.5, -7.2, 5.8, 1.1, 4.0, 4.2, side * -0.15, 0.25, side * -0.22, MAGELLA.tanLight, MAT.ARMOR_MATTE);
    // Twin dark circular VTOL nozzles beneath tail
    turret.cylinderZ(side * 3.5, -11.5, -1.5, 1.0, 2.2, MAGELLA.gun, MAT.METAL_SPEC);
  }
  // Long Straight Tubular 175mm Recoilless Cannon + Terracotta Recoil Collar Band + Flared Muzzle!
  turret.cylinderY(0, 8, 16, 3.5, 2.8, MAGELLA.rust, MAT.RUST);         // iconic rust-brown recoil collar!
  turret.cylinderY(0, 16, 36, 3.5, 2.0, MAGELLA.tanLight, MAT.ARMOR_MATTE);
  turret.capsule(0, 34, 3.5, 0, 39, 3.5, 2.1, 2.9, MAGELLA.gunBright, MAT.METAL_SPEC, 0.05);
  turret.carveBox(-1.4, 37, 2.1, 1.4, 41, 4.9);

  return { scale, hull: hull.bake(scale), turret: turret.bake(scale) };
}

// ======================== 4. EFSF TANK: M61A5 TYPE-61 5+ ========================
export function buildType61TankParts(withSideSkirts = false) {
  const scale = 0.56;

  const hull = new VoxelGrid();
  hull.box(-8, -16, 2, 8, 13, 7, T61.khaki, MAT.ARMOR_MATTE, 0.05);
  hull.box(-7, -14, 7, 7, 10, 8, T61.khakiLight, MAT.ARMOR_MATTE, 0.04);
  hull.box(-7, 13, 2, 7, 17, 5, T61.khakiDark, MAT.ARMOR_MATTE);
  hull.box(-5, -13, 8, 5, -6, 8, T61.track, MAT.METAL_SPEC);
  for (const sx of [-7, 7]) {
    hull.box(sx - 2, -19, 3, sx + 2, -16, 8, T61.khakiDark, MAT.ARMOR_MATTE);
    hull.box(sx - 1, -19, 4, sx + 1, -19, 7, T61.track, MAT.METAL_SPEC);
  }
  for (const sx of [-11, 11]) {
    hull.box(sx - 2, -17, 0, sx + 2, 18, 5, T61.track, MAT.METAL_SPEC);
    hull.box(sx - 2, -17, 5, sx + 2, 20, 6, T61.khakiDark, MAT.ARMOR_MATTE);
    if (withSideSkirts) {
      const outX = sx < 0 ? sx - 3 : sx + 2;
      hull.box(outX, -15, 2, outX + 1, 17, 6, '#8f8468', MAT.ARMOR_MATTE, 0.06);
    } else {
      for (let i = 0; i < 7; i++) {
        const wy = -14 + i * 4.7;
        hull.box(sx - 2, Math.round(wy) - 1, 1, sx + 2, Math.round(wy) + 1, 3, T61.wheel, MAT.METAL_SPEC);
      }
    }
    hull.box(sx - 1, 18, 6, sx + 1, 20, 7, T61.track, MAT.METAL_SPEC);
    hull.set(sx, 20, 6, T61.headlight, MAT.EMISSIVE_AMBER);
  }

  const turret = new VoxelGrid();
  turret.box(-8, -9, 0, 8, 6, 5, T61.khaki, MAT.ARMOR_MATTE, 0.04);
  turret.box(-6, -8, 5, 6, 4, 6, T61.khakiLight, MAT.ARMOR_MATTE);
  turret.box(-9, -4, 2, -8, 1, 4, '#d8d4c8', MAT.ARMOR_MATTE);
  turret.box(8, -4, 2, 9, 1, 4, '#d8d4c8', MAT.ARMOR_MATTE);
  turret.box(-2, 6, 3, 2, 7, 5, T61.track, MAT.METAL_SPEC);
  turret.box(-6, -14, 1, 6, -9, 5, T61.khakiDark, MAT.ARMOR_MATTE);
  turret.box(-7, -15, 2, 7, -14, 4, T61.track, MAT.METAL_SPEC);
  turret.box(2, -4, 6, 5, 0, 8, T61.khakiDark, MAT.ARMOR_MATTE);
  turret.box(3, 0, 7, 3, 6, 8, T61.track, MAT.METAL_SPEC);
  turret.box(5, -12, 6, 6, -8, 11, T61.track, MAT.METAL_SPEC);
  for (let az = 6; az <= 19; az++) {
    turret.set(-5, -11, az, T61.track, MAT.METAL_SPEC);
    turret.set(5, -11, az, T61.track, MAT.METAL_SPEC);
  }
  for (const bx of [-3, 3]) {
    turret.box(bx - 1, 6, 1, bx + 1, 12, 5, T61.khakiDark, MAT.METAL_SPEC);
    turret.cylinderY(bx, 12, 20, 3, 1.45, T61.khaki, MAT.METAL_SPEC);
    turret.cylinderY(bx, 20, 31, 3, 1.15, T61.gun, MAT.METAL_SPEC);
    turret.box(bx - 1, 30, 2, bx + 1, 34, 4, T61.track, MAT.METAL_SPEC);
  }

  return { scale, hull: hull.bake(scale), turret: turret.bake(scale) };
}

// ======================== 5. DESTRUCTIBLE PROPS & SUPPLY CRATE ========================
export function buildSupplyCrateMesh() {
  const scale = 0.72;
  const g = new VoxelGrid();
  g.box(-5, -5, 0, 5, 5, 7, '#3f5944', MAT.ARMOR_MATTE, 0.04);
  g.box(-5, -5, 7, 5, 5, 8, '#658a6a', MAT.ARMOR_MATTE);
  g.box(-3, -1, 8, 3, 1, 8, '#5bff9c', MAT.EMISSIVE_CYAN);
  g.box(-1, -3, 8, 1, 3, 8, '#5bff9c', MAT.EMISSIVE_CYAN);
  g.box(-2, 5, 3, 2, 5, 5, '#5bff9c', MAT.EMISSIVE_CYAN);
  return g.bake(scale);
}

export function buildWreckedCarMesh(bodyHex = '#6c5a4b') {
  const scale = 0.72;
  const g = new VoxelGrid();
  g.box(-7, -14, 2, 7, 14, 7, bodyHex, MAT.RUST, 0.07);
  g.box(-6, -6, 7, 6, 5, 12, bodyHex, MAT.RUST, 0.06);
  g.box(-5, -5, 8, 5, 4, 11, '#314552', MAT.GLASS);
  g.box(-6, -6, 11, 6, 5, 12, bodyHex, MAT.RUST, 0.05);
  for (const sx of [-7, 7]) {
    for (const sy of [-9, 9]) {
      g.box(sx - 1, sy - 3, 0, sx + 1, sy + 3, 4, '#1e2126', MAT.CONCRETE);
    }
  }
  g.box(-7, 13, 2, 7, 15, 4, '#2c3138', MAT.METAL_SPEC);
  g.box(-7, -15, 2, 7, -13, 4, '#2c3138', MAT.METAL_SPEC);
  return g.bake(scale);
}

export function buildMilitaryTruckMesh() {
  const scale = 0.78;
  const g = new VoxelGrid();
  g.box(-8, 6, 3, 8, 17, 13, '#57614c', MAT.ARMOR_MATTE, 0.06);
  g.box(-7, 15, 7, 7, 17, 11, '#324857', MAT.GLASS);
  g.box(-9, -16, 4, 9, 5, 15, '#6d6654', MAT.CONCRETE, 0.08);
  g.carveBox(-7, -16, 6, 7, 3, 14);
  for (const sx of [-8, 8]) {
    for (const sy of [-12, -4, 11]) {
      g.box(sx - 1, sy - 3, 0, sx + 1, sy + 3, 4, '#1f2226', MAT.CONCRETE);
    }
  }
  return g.bake(scale);
}

export function buildFuelClusterMesh() {
  const scale = 0.82;
  const g = new VoxelGrid();
  const offsets = [[-4, -2], [4, -3], [0, 4]];
  for (const [ox, oy] of offsets) {
    g.cylinderZ(ox, oy, 0, 11, 3.2, '#b83227', MAT.METAL_SPEC);
    g.cylinderZ(ox, oy, 4, 6, 3.3, '#e0cfa3', MAT.ARMOR_MATTE);
    g.cylinderZ(ox, oy, 11, 11, 2.8, '#542622', MAT.RUST);
  }
  return g.bake(scale);
}

export function buildBarrierMesh() {
  const scale = 0.88;
  const g = new VoxelGrid();
  g.box(-11, -4, 0, 11, 4, 3, '#727579', MAT.CONCRETE, 0.07);
  g.box(-11, -3, 3, 11, 3, 6, '#7e8185', MAT.CONCRETE, 0.07);
  g.box(-11, -2, 6, 11, 2, 9, '#8b8d8f', MAT.CONCRETE, 0.06);
  g.box(-7, -2, 7, -3, 2, 9, '#c2993d', MAT.CONCRETE);
  g.box(3, -2, 7, 7, 2, 9, '#c2993d', MAT.CONCRETE);
  return g.bake(scale);
}

export function buildSandbagBunkerMesh() {
  const scale = 0.9;
  const g = new VoxelGrid();
  g.box(-12, -6, 0, 12, -2, 7, '#8f846b', MAT.CONCRETE, 0.09);
  g.box(-12, -6, 0, -8, 6, 6, '#867b63', MAT.CONCRETE, 0.09);
  g.box(8, -6, 0, 12, 6, 6, '#867b63', MAT.CONCRETE, 0.09);
  g.box(-4, 0, 0, 3, 5, 5, '#4b5941', MAT.ARMOR_MATTE, 0.05);
  return g.bake(scale);
}

// 6. Wrecked Abandoned City Transit Bus (long tactical vehicle cover!)
export function buildRuinedBusMesh() {
  const scale = 0.78;
  const g = new VoxelGrid();
  g.box(-8, -22, 3, 8, 22, 9, '#948b78', MAT.RUST, 0.07);         // weathered cream lower body
  g.box(-8, -22, 7, 8, 22, 9, '#4c6d75', MAT.ARMOR_MATTE, 0.05);  // faded municipal teal stripe
  g.box(-8, -22, 9, 8, 22, 16, '#888070', MAT.RUST, 0.06);        // upper window belt
  // Shattered rows of side & front windows
  for (let wy = -18; wy <= 14; wy += 7) {
    g.carveBox(-9, wy, 10, 9, wy + 4, 14);
    g.box(-8, wy, 10, 8, wy + 2, 11, '#2b404d', MAT.GLASS);
  }
  g.box(-6, 21, 10, 6, 22, 14, '#2b404d', MAT.GLASS);             // cracked windshield
  g.box(-7, -21, 16, 7, 21, 17, '#6b655c', MAT.RUST, 0.09);       // rusted roof
  g.box(-4, -10, 17, 4, 4, 19, '#575d63', MAT.METAL_SPEC);        // roof AC unit
  for (const sx of [-8, 8]) {
    for (const sy of [-15, 13]) {
      g.box(sx - 1, sy - 3, 0, sx + 1, sy + 3, 4, '#1d2024', MAT.CONCRETE);
    }
  }
  return g.bake(scale);
}

// 7. Anti-Tank Steel Czech Hedgehog Barricade Cluster
export function buildHedgehogMesh() {
  const scale = 0.85;
  const g = new VoxelGrid();
  const centers = [[-7, -2], [7, -2], [0, 6]];
  for (const [cx, cy] of centers) {
    g.capsule(cx - 4.5, cy - 4.5, 0.5, cx + 4.5, cy + 4.5, 10.5, 1.0, 1.0, '#5a4338', MAT.RUST, 0.5);
    g.capsule(cx + 4.5, cy - 4.5, 0.5, cx - 4.5, cy + 4.5, 10.5, 1.0, 1.0, '#4f4642', MAT.METAL_SPEC, 0.5);
    g.capsule(cx - 4.5, cy + 4.5, 0.5, cx + 4.5, cy - 4.5, 10.5, 1.0, 1.0, '#634638', MAT.RUST, 0.5);
    g.box(cx - 1, cy - 1, 5, cx + 1, cy + 1, 7, '#c2993d', MAT.CONCRETE); // hazard weld plate
  }
  return g.bake(scale);
}

// 8. Military Supply Pallet & Stacked Ammo Crates
export function buildAmmoPalletMesh() {
  const scale = 0.84;
  const g = new VoxelGrid();
  g.box(-10, -8, 0, 10, 8, 2, '#6e5840', MAT.CONCRETE, 0.08);       // wooden pallet base
  g.box(-9, -7, 2, -1, 6, 8, '#525f45', MAT.ARMOR_MATTE, 0.06);     // olive ammo crate A
  g.box(1, -7, 2, 9, 5, 7, '#7d7358', MAT.ARMOR_MATTE, 0.06);       // desert tan crate B
  g.box(-6, -5, 8, 5, 3, 13, '#4b5741', MAT.ARMOR_MATTE, 0.05);     // top stacked crate
  g.box(-6, -1, 8, 5, 0, 13, '#b89444', MAT.CONCRETE);              // cargo strapping band
  return g.bake(scale);
}

// 9. Field Power Generator / Transformer Box (explosive electrical prop!)
export function buildGeneratorMesh() {
  const scale = 0.84;
  const g = new VoxelGrid();
  g.box(-9, -6, 0, 9, 6, 2, '#3c4045', MAT.METAL_SPEC);             // steel skid frame
  g.box(-8, -5, 2, 8, 5, 11, '#586259', MAT.METAL_SPEC, 0.05);      // olive-slate generator housing
  g.box(-6, 5, 3, 4, 6, 9, '#2b3036', MAT.METAL_SPEC);              // radiator grille
  g.box(-8, -5, 2, 8, 5, 3, '#c79a34', MAT.CONCRETE);               // yellow/black hazard base stripe
  g.cylinderZ(-5, 0, 11, 15, 1.3, '#44484d', MAT.RUST);             // exhaust stack
  g.box(5, 4, 8, 7, 6, 10, '#ff9d32', MAT.EMISSIVE_AMBER);          // amber status lamp
  return g.bake(scale);
}

// 10. Burnt-Out Derelict Armored Car / APC Wreck (frontline atmosphere!)
export function buildWreckedApcMesh() {
  const scale = 0.78;
  const g = new VoxelGrid();
  g.angledBox(0, 0, 4.5, 8.5, 15.0, 3.8, 0.04, 0.06, -0.08, '#45484c', MAT.RUST); // scorched sloped hull
  g.angledBox(0, 2, 9.2, 6.5, 9.5, 2.2, 0.04, 0.06, -0.08, '#34373b', MAT.METAL_SPEC);
  g.cylinderZ(0, -1, 10, 12, 4.8, '#232629', MAT.METAL_SPEC);                     // blown-off empty turret ring
  g.carveBox(-3, -4, 9, 3, 2, 13);
  for (const sx of [-9, 9]) {
    for (const sy of [-11, -3, 5, 12]) {
      g.box(sx - 1, sy - 2, 0, sx + 1, sy + 2, 4, '#1b1d20', MAT.CONCRETE);
    }
  }
  return g.bake(scale);
}

// 11. Space Drifting Asteroid Rock (destructible cover in A Baoa Qu Zero-G battlefield!)
export function buildSpaceAsteroidMesh(variant = 0) {
  const scale = variant === 1 ? 1.05 : (variant === 2 ? 0.78 : 0.92);
  const g = new VoxelGrid();
  const baseCol = variant === 1 ? '#5e626c' : (variant === 2 ? '#6b655c' : '#565b66');
  const darkCol = variant === 1 ? '#3d414a' : '#3a3e46';
  const r = 10;
  for (let z = -r; z <= r; z++) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const ax = x * (variant === 1 ? 0.88 : 1.02);
        const ay = y * (variant === 2 ? 0.90 : 1.08);
        const az = z * 1.15;
        const n = Math.sin(x * 0.55 + variant * 2.1) * Math.cos(y * 0.48 - variant) + Math.sin(z * 0.62 + x * 0.35) * 0.5;
        const d = Math.sqrt(ax * ax + ay * ay + az * az) + n * 1.65;
        if (d <= 8.6) {
          // Carve small impact craters for authentic space rock texture
          const c1 = Math.hypot(x - 4, y - 3, z - 4);
          const c2 = Math.hypot(x + 5, y + 2, z - 1);
          if (c1 < 3.1 || c2 < 2.7) continue;
          const col = (c1 < 3.8 || c2 < 3.4 || n < -0.55) ? darkCol : baseCol;
          g.set(x, y, z + 10, col, MAT.CONCRETE);
        }
      }
    }
  }
  return g.bake(scale);
}

// 12. Space Warship Hull Girder Wreckage (destructible metallic debris in A Baoa Qu!)
export function buildSpaceDebrisMesh() {
  const scale = 0.86;
  const g = new VoxelGrid();
  g.angledBox(0, 0, 10, 12, 5, 2, 0.18, -0.22, 0.14, '#546175', MAT.METAL_SPEC);
  g.angledBox(-4, 2, 12, 4, 11, 2, -0.15, 0.25, 0.35, '#3b424d', MAT.RUST);
  g.box(-10, -2, 8, 10, 2, 10, '#727a88', MAT.METAL_SPEC, 0.08);
  g.box(-3, -6, 9, 3, 6, 11, '#282d35', MAT.METAL_SPEC);
  g.box(6, -1, 10, 8, 1, 12, '#ff8e38', MAT.EMISSIVE_AMBER); // glowing broken conduit spark!
  return g.bake(scale);
}
