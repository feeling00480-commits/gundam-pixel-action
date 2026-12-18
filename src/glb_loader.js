// Zero-dependency Binary glTF 2.0 (.glb) Parser for Sculta CAD Mecha Models
// - Parses Sculta multi-part scene GLBs (nodes named "<group>__<part>")
// - Converts glTF Y-up [x, y, z] back to native Z-up [x, -z, y]
// - Converts linear glTF PBR baseColorFactor / emissiveFactor back to sRGB for our pixel-art cel shader
// - Outputs interleaved non-indexed triangle buffers [px, py, pz, nx, ny, nz, r, g, b, mat] per articulated limb

function linToSrgb(c) {
  if (c <= 0.0031308) return Math.max(0, Math.min(1, 12.92 * c));
  return Math.max(0, Math.min(1, 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
}

function readAccessor(gltf, binView, accessorIdx) {
  const acc = gltf.accessors[accessorIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const compCount = acc.type === 'VEC3' ? 3 : (acc.type === 'VEC2' ? 2 : (acc.type === 'VEC4' ? 4 : 1));
  const total = acc.count * compCount;
  const buf = binView.buffer;
  const absOff = binView.byteOffset + byteOffset;

  if (acc.componentType === 5126) {
    return new Float32Array(buf, absOff, total);
  }
  if (acc.componentType === 5123) {
    return new Uint16Array(buf, absOff, total);
  }
  if (acc.componentType === 5125) {
    return new Uint32Array(buf, absOff, total);
  }
  if (acc.componentType === 5121) {
    return new Uint8Array(buf, absOff, total);
  }
  throw new Error(`Unsupported glTF componentType: ${acc.componentType}`);
}

export function parseScultaGlb(arrayBuffer, scale = 1.0) {
  const dv = new DataView(arrayBuffer);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB magic header');

  let offset = 12;
  let gltf = null;
  let binView = null;
  while (offset < arrayBuffer.byteLength) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    offset += 8;
    if (chunkType === 0x4e4f534a) {
      const jsonStr = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer, offset, chunkLen));
      gltf = JSON.parse(jsonStr);
    } else if (chunkType === 0x004e4942) {
      binView = new Uint8Array(arrayBuffer, offset, chunkLen);
    }
    offset += chunkLen;
  }
  if (!gltf || !binView) throw new Error('Incomplete GLB chunks');

  const groups = new Map(); // groupName -> Array<number> (11 floats/vert: pos3, norm3, col3, mat, partId)
  const nodes = gltf.nodes || [];
  const meshes = gltf.meshes || [];
  const materials = gltf.materials || [];
  let nextPartId = 1;

  for (const node of nodes) {
    if (node.mesh === undefined) continue;
    const nodeName = node.name || 'root';
    const sep = nodeName.indexOf('__');
    const groupName = sep >= 0 ? nodeName.slice(0, sep) : nodeName;
    if (!groups.has(groupName)) groups.set(groupName, []);
    const out = groups.get(groupName);
    // Assign every individual Sculta sub-part (<limb>__<subpart>) a unique integer PartID (1..240)
    // so the MRT G-Buffer post-process draws razor-sharp 1px black pixel-art ink lines between every part!
    const partId = nextPartId;
    nextPartId = (nextPartId % 240) + 1;

    const tx = node.translation ? node.translation[0] : 0;
    const ty = node.translation ? node.translation[1] : 0;
    const tz = node.translation ? node.translation[2] : 0;

    const mesh = meshes[node.mesh];
    for (const prim of mesh.primitives || []) {
      const pos = readAccessor(gltf, binView, prim.attributes.POSITION);
      const nrm = prim.attributes.NORMAL !== undefined ? readAccessor(gltf, binView, prim.attributes.NORMAL) : null;
      const idx = prim.indices !== undefined ? readAccessor(gltf, binView, prim.indices) : null;

      let r = 0.72, g = 0.74, b = 0.76, matCode = 0;
      if (prim.material !== undefined && materials[prim.material]) {
        const m = materials[prim.material];
        const em = m.emissiveFactor;
        const isEmissive = em && (em[0] > 0.01 || em[1] > 0.01 || em[2] > 0.01);
        const bc = m.pbrMetallicRoughness?.baseColorFactor;
        const met = m.pbrMetallicRoughness?.metallicFactor ?? 0;
        const rough = m.pbrMetallicRoughness?.roughnessFactor ?? 0.5;
        if (isEmissive) {
          r = linToSrgb(em[0]);
          g = linToSrgb(em[1]);
          b = linToSrgb(em[2]);
          matCode = 2; // Emissive glow (mono-eye, visor, saber, cockpit vent)
        } else {
          if (bc) {
            r = linToSrgb(bc[0]);
            g = linToSrgb(bc[1]);
            b = linToSrgb(bc[2]);
          }
          if (rough < 0.22 && met < 0.2) matCode = 4; // Glass / lens
          else if (met >= 0.45) matCode = 1;          // Gunmetal / machined steel
          else matCode = 0;                           // Matte military armor
        }
      }

      const emitVert = (vi, fnx, fny, fnz) => {
        const gx = pos[vi * 3 + 0] + tx;
        const gy = pos[vi * 3 + 1] + ty;
        const gz = pos[vi * 3 + 2] + tz;
        // glTF Y-up [gx, gy, gz] -> native Z-up [gx, -gz, gy]
        const wx = gx * scale;
        const wy = -gz * scale;
        const wz = gy * scale;
        let nx = fnx, ny = fny, nz = fnz;
        if (nrm) {
          nx = nrm[vi * 3 + 0];
          ny = -nrm[vi * 3 + 2];
          nz = nrm[vi * 3 + 1];
        }
        out.push(wx, wy, wz, nx, ny, nz, r, g, b, matCode, partId);
      };

      const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx[t * 3 + 0] : t * 3 + 0;
        const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        let fnx = 0, fny = 0, fnz = 1;
        if (!nrm) {
          const ax = pos[i1 * 3] - pos[i0 * 3];
          const ay = -(pos[i1 * 3 + 2] - pos[i0 * 3 + 2]);
          const az = pos[i1 * 3 + 1] - pos[i0 * 3 + 1];
          const bx = pos[i2 * 3] - pos[i0 * 3];
          const by = -(pos[i2 * 3 + 2] - pos[i0 * 3 + 2]);
          const bz = pos[i2 * 3 + 1] - pos[i0 * 3 + 1];
          fnx = ay * bz - az * by;
          fny = az * bx - ax * bz;
          fnz = ax * by - ay * bx;
          const len = Math.hypot(fnx, fny, fnz) || 1;
          fnx /= len; fny /= len; fnz /= len;
        }
        emitVert(i0, fnx, fny, fnz);
        emitVert(i1, fnx, fny, fnz);
        emitVert(i2, fnx, fny, fnz);
      }
    }
  }

  const result = {};
  let totalTris = 0;
  for (const [name, arr] of groups.entries()) {
    const data = new Float32Array(arr);
    const vertexCount = arr.length / 11;
    totalTris += vertexCount / 3;
    result[name] = { data, vertexCount, triCount: Math.round(vertexCount / 3) };
  }
  result._totalTris = Math.round(totalTris);
  return result;
}

export async function loadScultaGlb(url, scale = 1.0) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load GLB ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  return parseScultaGlb(buf, scale);
}

// Parse & load offline-baked Sculta CAD Solid Micro-Voxel Bundle (.voxb):
// Preserves 100% of Sculta CAD geometry precision (shields, 6-barrel Gatling, welded arms, V-fin)
// while rendering through our native micro-voxel 6-face bevel + 26-neighbor Baked AO pixel shader!
export async function loadBakedVoxelBundle(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load VOXB ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'VOXB') throw new Error(`Invalid VOXB header in ${url}`);
  const headerLen = dv.getUint32(4, true);
  const headerJson = new TextDecoder().decode(new Uint8Array(buf, 8, headerLen));
  const header = JSON.parse(headerJson);
  const dataByteBase = 8 + headerLen;

  const result = {};
  let totalVoxels = 0;
  for (const e of header.entries) {
    const floatCount = e.count * 12;
    const data = new Float32Array(buf, dataByteBase + e.floatOffset * 4, floatCount);
    result[e.name] = { data, count: e.count, totalVoxels: e.count, scale: e.scale };
    totalVoxels += e.count;
  }
  result._totalVoxels = totalVoxels;
  return result;
}
