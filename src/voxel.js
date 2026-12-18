// Voxel sculptor & surface baker
// Converts procedural 3D voxel volumes into compact GPU instance data
// with exposed-only culling, 3x3x3 beveled normals, and baked Ambient Occlusion.

// Material IDs for material-separated pixel shading in fragment shader
export const MAT = {
  ARMOR_MATTE: 0,    // Weathered military armor plates
  METAL_SPEC: 1,     // Gunmetal joints, rifle barrel, steel girders (high specular)
  CONCRETE: 2,       // Ruined concrete / asphalt rubble (matte rough)
  RUST: 3,           // Oxidized iron / wrecked vehicles
  GLASS: 4,          // Canopy / broken windows (sharp cool reflection)
  EMISSIVE_AMBER: 5, // AC mono-eye visor / warning lights / glowing hot metal
  EMISSIVE_CYAN: 6,  // Thruster core / plasma blade / turret optic
  FOLIAGE: 7,        // Moss / overgrown vines on ruined concrete
};

export function hexToRgb(hex) {
  const n = typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class VoxelGrid {
  constructor() {
    this.map = new Map();
    this.minX = Infinity; this.maxX = -Infinity;
    this.minY = Infinity; this.maxY = -Infinity;
    this.minZ = Infinity; this.maxZ = -Infinity;
  }

  _key(x, y, z) {
    // Shift by +512 to safely pack signed integer coords into a single 30-bit integer
    return ((x + 512) & 1023) | (((y + 512) & 1023) << 10) | (((z + 512) & 1023) << 20);
  }

  set(x, y, z, color, mat = MAT.ARMOR_MATTE) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    const rgb = Array.isArray(color) ? color : hexToRgb(color);
    this.map.set(this._key(ix, iy, iz), { x: ix, y: iy, z: iz, r: rgb[0], g: rgb[1], b: rgb[2], mat });
    if (ix < this.minX) this.minX = ix;
    if (ix > this.maxX) this.maxX = ix;
    if (iy < this.minY) this.minY = iy;
    if (iy > this.maxY) this.maxY = iy;
    if (iz < this.minZ) this.minZ = iz;
    if (iz > this.maxZ) this.maxZ = iz;
  }

  del(x, y, z) {
    this.map.delete(this._key(Math.round(x), Math.round(y), Math.round(z)));
  }

  has(x, y, z) {
    return this.map.has(this._key(x, y, z));
  }

  box(x0, y0, z0, x1, y1, z1, color, mat = MAT.ARMOR_MATTE, jitter = 0) {
    const rgb = Array.isArray(color) ? color : hexToRgb(color);
    const ax = Math.round(Math.min(x0, x1)), bx = Math.round(Math.max(x0, x1));
    const ay = Math.round(Math.min(y0, y1)), by = Math.round(Math.max(y0, y1));
    const az = Math.round(Math.min(z0, z1)), bz = Math.round(Math.max(z0, z1));
    for (let z = az; z <= bz; z++) {
      for (let y = ay; y <= by; y++) {
        for (let x = ax; x <= bx; x++) {
          if (jitter > 0) {
            const h = (((x * 374761393 + y * 668265263 + z * 2147483647) ^ 0x5bf03635) >>> 0) / 4294967296;
            const d = (h - 0.5) * jitter;
            this.set(x, y, z, [
              Math.max(0, Math.min(1, rgb[0] + d)),
              Math.max(0, Math.min(1, rgb[1] + d)),
              Math.max(0, Math.min(1, rgb[2] + d)),
            ], mat);
          } else {
            this.set(x, y, z, rgb, mat);
          }
        }
      }
    }
  }

  carveBox(x0, y0, z0, x1, y1, z1) {
    const ax = Math.round(Math.min(x0, x1)), bx = Math.round(Math.max(x0, x1));
    const ay = Math.round(Math.min(y0, y1)), by = Math.round(Math.max(y0, y1));
    const az = Math.round(Math.min(z0, z1)), bz = Math.round(Math.max(z0, z1));
    for (let z = az; z <= bz; z++) {
      for (let y = ay; y <= by; y++) {
        for (let x = ax; x <= bx; x++) {
          this.del(x, y, z);
        }
      }
    }
  }

  ellipsoid(cx, cy, cz, rx, ry, rz, color, mat = MAT.ARMOR_MATTE) {
    const rgb = Array.isArray(color) ? color : hexToRgb(color);
    const x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    const z0 = Math.floor(cz - rz), z1 = Math.ceil(cz + rz);
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
          if (dx * dx + dy * dy + dz * dz <= 1.0) {
            this.set(x, y, z, rgb, mat);
          }
        }
      }
    }
  }

  cylinderZ(cx, cy, z0, z1, radius, color, mat = MAT.METAL_SPEC) {
    const rgb = Array.isArray(color) ? color : hexToRgb(color);
    const r2 = radius * radius;
    const x0 = Math.floor(cx - radius), x1 = Math.ceil(cx + radius);
    const y0 = Math.floor(cy - radius), y1 = Math.ceil(cy + radius);
    for (let z = Math.round(z0); z <= Math.round(z1); z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx, dy = y - cy;
          if (dx * dx + dy * dy <= r2) {
            this.set(x, y, z, rgb, mat);
          }
        }
      }
    }
  }

  cylinderY(cx, y0, y1, cz, radius, color, mat = MAT.METAL_SPEC) {
    const rgb = Array.isArray(color) ? color : hexToRgb(color);
    const r2 = radius * radius;
    const x0 = Math.floor(cx - radius), x1 = Math.ceil(cx + radius);
    const z0 = Math.floor(cz - radius), z1 = Math.ceil(cz + radius);
    for (let y = Math.round(Math.min(y0, y1)); y <= Math.round(Math.max(y0, y1)); y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx, dz = z - cz;
          if (dx * dx + dz * dz <= r2) {
            this.set(x, y, z, rgb, mat);
          }
        }
      }
    }
  }

  // Smoothly tapering 3D limb / armor tube from A(x0,y0,z0,r0) to B(x1,y1,z1,r1)
  capsule(x0, y0, z0, x1, y1, z1, r0, r1, color, mat = MAT.ARMOR_MATTE, sqFactor = 0.0) {
    const rgb = Array.isArray(color) ? color : hexToRgb(color);
    const maxR = Math.max(r0, r1) + 1;
    const ax = Math.floor(Math.min(x0, x1) - maxR), bx = Math.ceil(Math.max(x0, x1) + maxR);
    const ay = Math.floor(Math.min(y0, y1) - maxR), by = Math.ceil(Math.max(y0, y1) + maxR);
    const az = Math.floor(Math.min(z0, z1) - maxR), bz = Math.ceil(Math.max(z0, z1) + maxR);
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len2 = dx * dx + dy * dy + dz * dz || 1;
    for (let z = az; z <= bz; z++) {
      for (let y = ay; y <= by; y++) {
        for (let x = ax; x <= bx; x++) {
          let t = ((x - x0) * dx + (y - y0) * dy + (z - z0) * dz) / len2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const px = x0 + dx * t, py = y0 + dy * t, pz = z0 + dz * t;
          const rx = Math.abs(x - px), ry = Math.abs(y - py), rz = Math.abs(z - pz);
          const rad = r0 + (r1 - r0) * t;
          const euclid = Math.hypot(rx, ry, rz);
          const cheb = Math.max(rx, ry, rz);
          const dist = euclid * (1 - sqFactor) + cheb * sqFactor;
          if (dist <= rad) {
            this.set(x, y, z, rgb, mat);
          }
        }
      }
    }
  }

  // Oriented / angled rectangular armor plate (great for canted shields, sloped chests, angled feet)
  angledBox(cx, cy, cz, hx, hy, hz, yawRad, pitchRad, rollRad, color, mat = MAT.ARMOR_MATTE) {
    const rgb = Array.isArray(color) ? color : hexToRgb(color);
    const maxR = Math.ceil(Math.hypot(hx, hy, hz)) + 1;
    const cyw = Math.cos(-yawRad), syw = Math.sin(-yawRad);
    const cp = Math.cos(-pitchRad), sp = Math.sin(-pitchRad);
    const cr = Math.cos(-rollRad), sr = Math.sin(-rollRad);
    for (let z = Math.floor(cz - maxR); z <= Math.ceil(cz + maxR); z++) {
      for (let y = Math.floor(cy - maxR); y <= Math.ceil(cy + maxR); y++) {
        for (let x = Math.floor(cx - maxR); x <= Math.ceil(cx + maxR); x++) {
          const rx = x - cx, ry = y - cy, rz = z - cz;
          // Inverse yaw -> pitch -> roll
          const x1 = rx * cyw - ry * syw;
          const y1 = rx * syw + ry * cyw;
          const z1 = rz;
          const y2 = y1 * cp - z1 * sp;
          const z2 = y1 * sp + z1 * cp;
          const x2 = x1;
          const x3 = x2 * cr + z2 * sr;
          const z3 = -x2 * sr + z2 * cr;
          const y3 = y2;
          if (Math.abs(x3) <= hx && Math.abs(y3) <= hy && Math.abs(z3) <= hz) {
            this.set(x, y, z, rgb, mat);
          }
        }
      }
    }
  }

  // Mirror voxels across X = 0 (useful for symmetric armor plates)
  mirrorX() {
    const snapshot = Array.from(this.map.values());
    for (const v of snapshot) {
      if (v.x !== 0) {
        this.set(-v.x, v.y, v.z, [v.r, v.g, v.b], v.mat);
      }
    }
  }

  // Bake exposed surface voxels into a Float32Array (12 floats per voxel):
  // [x, y, z, localSliceZ, nx, ny, nz, r, g, b, matId, ao]
  bake(scale = 1.0) {
    const out = [];
    const totalVoxels = this.map.size;
    for (const v of this.map.values()) {
      const { x, y, z } = v;
      // 6-neighbor interior cull: skip completely hidden voxels
      if (
        this.has(x + 1, y, z) && this.has(x - 1, y, z) &&
        this.has(x, y + 1, z) && this.has(x, y - 1, z) &&
        this.has(x, y, z + 1) && this.has(x, y, z - 1)
      ) {
        continue;
      }

      // Compute smooth beveled normal + ambient occlusion from 3x3x3 neighborhood
      let nx = 0, ny = 0, nz = 0;
      let occ = 0;
      let upOcc = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0 && dz === 0) continue;
            if (this.has(x + dx, y + dy, z + dz)) {
              const dist2 = dx * dx + dy * dy + dz * dz;
              const w = 1.0 / dist2;
              nx -= dx * w;
              ny -= dy * w;
              nz -= dz * w;
              occ += w;
              if (dz >= 0) upOcc += w;
            }
          }
        }
      }

      const nlen = Math.hypot(nx, ny, nz);
      if (nlen > 0.001) {
        nx /= nlen; ny /= nlen; nz /= nlen;
      } else {
        nx = 0; ny = 0; nz = 1;
      }

      // AO in [0.35, 1.0] emphasizing cavities & undersides
      const ao = Math.max(0.32, Math.min(1.0, 1.08 - occ * 0.045 - upOcc * 0.02));

      out.push(
        x * scale, y * scale, z * scale, z * scale,
        nx, ny, nz, v.mat,
        v.r, v.g, v.b, ao
      );
    }

    return {
      data: new Float32Array(out),
      count: out.length / 12,
      totalVoxels,
      scale,
      bounds: {
        minX: this.minX * scale, maxX: this.maxX * scale,
        minY: this.minY * scale, maxY: this.maxY * scale,
        minZ: this.minZ * scale, maxZ: this.maxZ * scale,
      },
    };
  }
}
