// Evenly distributed 1536×1536 ruined urban district static layout & collision helpers
import { buildRot3, clamp, screenToWorld } from './math.js';

function makeBoxStatic(mesh, x, y, yaw, halfX, halfY, zMax, shadowR) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const rx = halfX * c + halfY * s;
  const ry = halfX * s + halfY * c;
  return {
    mesh, x, y, z: 0, rot: buildRot3(yaw),
    colliders: [{ x0: x - rx, x1: x + rx, y0: y - ry, y1: y + ry, z0: 0, z1: zMax }],
    shadow: { x, y, z: Math.max(10, zMax - 2), radius: shadowR },
  };
}

function makeOverpassStatic(cityMeshes, x, y) {
  return {
    mesh: cityMeshes.overpass, x, y, z: 0, rot: buildRot3(0),
    colliders: [
      { x0: x - 44, x1: x - 32, y0: y - 10, y1: y + 10, z0: 0, z1: 22 },
      { x0: x + 32, x1: x + 44, y0: y - 10, y1: y + 10, z0: 0, z1: 22 },
      { x0: x - 58, x1: x + 52, y0: y - 17, y1: y + 17, z0: 21, z1: 28 },
    ],
    shadow: { x, y, z: 26, radius: 54 },
  };
}

function makeLRuinStatic(cityMeshes, x, y, rotSteps) {
  const yaw = rotSteps * Math.PI * 0.5;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const rotBox = (lx0, lx1, ly0, ly1) => {
    const pts = [[lx0, ly0], [lx1, ly0], [lx0, ly1], [lx1, ly1]].map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
    return {
      x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
      y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])),
      z0: 0, z1: 18,
    };
  };
  return {
    mesh: cityMeshes.lRuin, x, y, z: 0, rot: buildRot3(yaw),
    colliders: [rotBox(-18, 16, -14, -9), rotBox(-18, -13, -14, 14)],
    shadow: { x, y, z: 16, radius: 22 },
  };
}

function makeLampStatic(cityMeshes, x, y, yaw = 0) {
  return {
    mesh: cityMeshes.streetlamp, x, y, z: 0, rot: buildRot3(yaw), colliders: [],
    lampLight: { x: x - Math.sin(yaw) * 10, y: y + Math.cos(yaw) * 10, z: 27 },
  };
}

export function buildRuinsStaticBuildings(cityMeshes) {
  return [
    // 2 Jumpable Collapsed Highway Overpasses (North & South Grand Boulevard!)
    makeOverpassStatic(cityMeshes, 768, 560),
    makeOverpassStatic(cityMeshes, 768, 996),

    // 8 Multi-Story Brutalist Corner Buildings evenly framing inner blocks & outer quadrants
    makeBoxStatic(cityMeshes.ruinA, 540, 520, 0, 25, 21, 34, 36),
    makeBoxStatic(cityMeshes.ruinB, 996, 518, Math.PI, 25, 21, 28, 34),
    makeBoxStatic(cityMeshes.ruinB, 536, 1016, Math.PI * 0.5, 25, 21, 28, 34),
    makeBoxStatic(cityMeshes.ruinA, 1002, 1018, -Math.PI * 0.5, 25, 21, 34, 36),
    makeBoxStatic(cityMeshes.ruinB, 258, 252, 0, 25, 21, 28, 34),
    makeBoxStatic(cityMeshes.ruinA, 1278, 256, Math.PI, 25, 21, 34, 36),
    makeBoxStatic(cityMeshes.ruinA, 260, 1278, Math.PI * 0.5, 25, 21, 34, 36),
    makeBoxStatic(cityMeshes.ruinB, 1276, 1280, -Math.PI * 0.5, 25, 21, 28, 34),

    // 8 L-Shaped Bombed-Out Corner Ruin Walls evenly distributed across all 4 quadrants & flanks
    makeLRuinStatic(cityMeshes, 610, 646, 0),
    makeLRuinStatic(cityMeshes, 936, 892, 2),
    makeLRuinStatic(cityMeshes, 988, 672, 1),
    makeLRuinStatic(cityMeshes, 566, 904, 3),
    makeLRuinStatic(cityMeshes, 430, 442, 0),
    makeLRuinStatic(cityMeshes, 1106, 444, 1),
    makeLRuinStatic(cityMeshes, 434, 1094, 3),
    makeLRuinStatic(cityMeshes, 1102, 1096, 2),

    // 4 Reinforced Concrete Military Pillbox Bunkers guarding the N/S/E/W tactical lanes
    makeBoxStatic(cityMeshes.pillboxBunker, 628, 338, 0, 17, 13, 16, 22),
    makeBoxStatic(cityMeshes.pillboxBunker, 908, 1198, Math.PI, 17, 13, 16, 22),
    makeBoxStatic(cityMeshes.pillboxBunker, 342, 622, -Math.PI * 0.5, 17, 13, 16, 22),
    makeBoxStatic(cityMeshes.pillboxBunker, 1194, 914, Math.PI * 0.5, 17, 13, 16, 22),

    // 4 Twin Industrial Storage Silos anchoring the outer industrial districts
    makeBoxStatic(cityMeshes.industrialSilo, 246, 510, 0.12, 18, 10, 24, 24),
    makeBoxStatic(cityMeshes.industrialSilo, 1290, 520, -0.10, 18, 10, 24, 24),
    makeBoxStatic(cityMeshes.industrialSilo, 248, 1028, -0.08, 18, 10, 24, 24),
    makeBoxStatic(cityMeshes.industrialSilo, 1288, 1030, 0.14, 18, 10, 24, 24),

    // 4 Bombed-Out Steel Radar / Guard Towers on the cardinal mid-outer sectors
    makeBoxStatic(cityMeshes.watchTower, 914, 336, 0, 12, 12, 23, 18),
    makeBoxStatic(cityMeshes.watchTower, 624, 1196, Math.PI, 12, 12, 23, 18),
    makeBoxStatic(cityMeshes.watchTower, 340, 912, 0.2, 12, 12, 23, 18),
    makeBoxStatic(cityMeshes.watchTower, 1196, 624, -0.2, 12, 12, 23, 18),

    // 9 Industrial Shipping Containers (Red / Teal / Military Olive) evenly distributed across avenues
    makeBoxStatic(cityMeshes.containerRed,   858, 678,  0.08, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerTeal,  652, 868, -0.12, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerOlive, 480, 742,  1.46, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerRed,  1058, 792, -1.50, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerTeal,  496, 260,  0.06, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerOlive,1036, 268, -0.14, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerOlive, 500, 1272, 0.10, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerRed,  1040, 1268,-0.08, 18, 8, 15, 21),
    makeBoxStatic(cityMeshes.containerTeal, 1256, 768,  1.54, 18, 8, 15, 21),

    // 4 Collapsed Highway Concrete Slabs & 6 Crumbling Rubble Walls breaking up long sightlines
    makeBoxStatic(cityMeshes.collapsedBridge, 690, 446,  0.22, 19, 9, 13, 21),
    makeBoxStatic(cityMeshes.collapsedBridge, 852, 1106, -2.90, 19, 9, 13, 21),
    makeBoxStatic(cityMeshes.collapsedBridge, 438, 826,  1.42, 19, 9, 13, 21),
    makeBoxStatic(cityMeshes.collapsedBridge,1104, 712, -1.68, 19, 9, 13, 21),

    makeBoxStatic(cityMeshes.rubbleWall, 540, 796,  1.52, 18, 4, 13, 18),
    makeBoxStatic(cityMeshes.rubbleWall, 868, 924, -0.06, 18, 4, 13, 18),
    makeBoxStatic(cityMeshes.rubbleWall, 768, 412,  0.04, 18, 4, 13, 18),
    makeBoxStatic(cityMeshes.rubbleWall, 768, 1138,-0.05, 18, 4, 13, 18),
    makeBoxStatic(cityMeshes.rubbleWall, 286, 768,  1.55, 18, 4, 13, 18),
    makeBoxStatic(cityMeshes.rubbleWall, 1020, 610, 0.10, 18, 4, 13, 18),

    // 12 Warm Streetlamps lining the central plaza & outer ring avenues
    makeLampStatic(cityMeshes, 658, 650, 0),
    makeLampStatic(cityMeshes, 878, 650, 0),
    makeLampStatic(cityMeshes, 658, 886, Math.PI),
    makeLampStatic(cityMeshes, 878, 886, Math.PI),
    makeLampStatic(cityMeshes, 404, 650, 0),
    makeLampStatic(cityMeshes, 1132, 650, 0),
    makeLampStatic(cityMeshes, 404, 886, Math.PI),
    makeLampStatic(cityMeshes, 1132, 886, Math.PI),
    makeLampStatic(cityMeshes, 658, 398, 0),
    makeLampStatic(cityMeshes, 878, 398, 0),
    makeLampStatic(cityMeshes, 658, 1138, Math.PI),
    makeLampStatic(cityMeshes, 878, 1138, Math.PI),
  ];
}

export function extractBuildingFootprints(staticBuildings) {
  const buildingFootprints = [];
  for (const sb of staticBuildings) {
    for (const c of sb.colliders) {
      if (c.z0 < 3) buildingFootprints.push(c);
    }
  }
  return buildingFootprints;
}

export function getFloorHeightAt(staticBuildings, hasBuildings, x, y, currentZ) {
  if (!hasBuildings) return 0;
  let floorZ = 0;
  for (const sb of staticBuildings) {
    for (const c of sb.colliders) {
      if (x >= c.x0 - 8 && x <= c.x1 + 8 && y >= c.y0 - 8 && y <= c.y1 + 8) {
        if (currentZ >= c.z1 - 5) floorZ = Math.max(floorZ, c.z1);
      }
    }
  }
  return floorZ;
}

export function getCursorSurface(staticBuildings, hasBuildings, isSpace, sx, sy, camX, camY, zoom) {
  if (hasBuildings) {
    for (const zTest of [34, 28, 24, 16, 15]) {
      const p = screenToWorld(sx, sy, camX, camY, zoom, zTest);
      for (const sb of staticBuildings) {
        for (const c of sb.colliders) {
          if (Math.abs(c.z1 - zTest) <= 2 && p.x >= c.x0 && p.x <= c.x1 && p.y >= c.y0 && p.y <= c.y1) {
            return { x: p.x, y: p.y, z: c.z1 };
          }
        }
      }
    }
  }
  const baseZ = isSpace ? 12 : 0;
  const g = screenToWorld(sx, sy, camX, camY, zoom, baseZ);
  return { x: g.x, y: g.y, z: baseZ };
}

export function resolveBuildingCollisions(staticBuildings, hasBuildings, ent, radius) {
  if (!hasBuildings) return;
  for (const sb of staticBuildings) {
    for (const c of sb.colliders) {
      if (ent.z >= c.z1 - 4 || ent.z + 32 <= c.z0) continue;
      const cx = clamp(ent.x, c.x0, c.x1);
      const cy = clamp(ent.y, c.y0, c.y1);
      const dx = ent.x - cx, dy = ent.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2) || 0.001;
        const push = radius - d;
        ent.x += (dx / d) * push;
        ent.y += (dy / d) * push;
      }
    }
  }
}

export function hitBuilding(staticBuildings, hasBuildings, x, y, z) {
  if (!hasBuildings) return false;
  for (const sb of staticBuildings) {
    for (const c of sb.colliders) {
      if (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1 && z >= c.z0 && z <= c.z1) return true;
    }
  }
  return false;
}
