// Annular context. Overture Maps 2026-11-18 / Shi et al. East Asian Buildings (CC BY 4.0);
// © OpenStreetMap contributors (ODbL); Wu et al. CNBH-10m, 2020 (CC BY 4.0).
// Footprints and road positions are mapped. Heights use source tags, a local raster estimate,
// then an area-based fallback. Distant small footprints are retained in the ground atlas.
import { getContextDataSync } from './context-loader.js';

function triangulateRing(T, ring) {
  if (ring.length === 3) return [[0, 1, 2]];
  if (ring.length === 4) {
    const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const [a, b, c, d] = ring;
    const sign = Math.sign(turn(a, b, c));
    if (sign && Math.sign(turn(b, c, d)) === sign &&
        Math.sign(turn(c, d, a)) === sign && Math.sign(turn(d, a, b)) === sign) {
      return [[0, 1, 2], [0, 2, 3]];
    }
  }
  return T.ShapeUtils.triangulateShape(ring, []);
}

export function createFarCityStepper(T, scene, data = getContextDataSync()) {
  if (!data || !data.rings) {
    throw new Error('Context data missing rings for far city');
  }
  const rings = data.rings instanceof Uint8Array ? data.rings : new Uint8Array(data.rings);
  const view = new DataView(rings.buffer, rings.byteOffset, rings.byteLength);
  // Each building belongs to one geographic sector; its vertices retain world-space coordinates.
  const sectors = new Map();
  const sectorCount = 6;
  const added = [];
  let cursor = 0;
  let done = false;

  function step(maxBuildings = Infinity) {
    if (done) return true;
    let processed = 0;
    while (cursor < rings.byteLength && processed < maxBuildings) {
      const count = rings[cursor++];
      const h = rings[cursor++];
      const ring = [];
      for (let i = 0; i < count; i++) {
        ring.push(new T.Vector2(view.getInt16(cursor, true), view.getInt16(cursor + 2, true)));
        cursor += 4;
      }
      const angle = Math.atan2(ring[0].y, ring[0].x);
      const sector = Math.floor((angle + Math.PI) * sectorCount / (2 * Math.PI)) % sectorCount;
      if (!sectors.has(sector)) sectors.set(sector, { face: [], vertex: [], shade: [], uvs: [] });
      const { face, vertex, shade, uvs } = sectors.get(sector);
      const softness = T.MathUtils.smoothstep(ring[0].length(), 4000, 5100);
      const zone = 0.5 + 0.5 * Math.sin(ring[0].x * 0.025 + ring[0].y * 0.014);
      const weight = 0.75 + 0.23 * zone - 0.13 * softness;
      const warm = 0.26 + 0.09 * zone;
      function point(x, y, z, l, u, v, w) {
        vertex.push(x, y, z);
        shade.push(l * w * (0.89 + warm * 0.28), l * w * 0.98, l * w * (1.17 - warm * 0.32));
        uvs.push(u, v);
        return vertex.length / 3 - 1;
      }
      const low = 0.05, top = low + h;
      const roofs = ring.map(q => point(q.x, top, q.y, 0.145, 0, 0, weight));
      for (const [a, b, c] of triangulateRing(T, ring)) {
        if ((ring[b].x - ring[a].x) * (ring[c].y - ring[a].y) - (ring[b].y - ring[a].y) * (ring[c].x - ring[a].x) > 0) {
          face.push(roofs[a], roofs[c], roofs[b]);
        } else {
          face.push(roofs[a], roofs[b], roofs[c]);
        }
      }
      for (let i = 0; i < count; i++) {
        const a = ring[i], b = ring[(i + 1) % count], len = a.distanceTo(b);
        if (len < 0.1) continue;
        const edge = 0.19 + 0.036 * ((b.y - a.y) / len);
        const start = point(a.x, low, a.y, edge * 0.68, 0, 0.04, weight);
        point(b.x, low, b.y, edge * 0.68, len, 0.04, weight);
        point(b.x, top, b.y, edge, len, h, weight);
        point(a.x, top, a.y, edge, 0, h, weight);
        face.push(start, start + 2, start + 1, start, start + 3, start + 2);
      }
      processed++;
    }
    if (cursor < rings.byteLength) return false;

    const facades = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.04 });
    facades.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 farFacade;varying vec2 farWorld;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfarFacade=uv;farWorld=position.xz;');
      shader.fragmentShader = 'varying vec2 farFacade;varying vec2 farWorld;\n' +
        shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
       vec2 room=farFacade/vec2(3.45,3.18);
       float pixel=clamp(1.-max(fwidth(room.x),fwidth(room.y))*.37,0.,1.);
       vec2 cell=fract(room);float w=smoothstep(.12,.23,cell.x)*(1.-smoothstep(.71,.82,cell.x))*smoothstep(.28,.37,cell.y)*(1.-smoothstep(.77,.88,cell.y));
       float group=.5+.5*sin(floor(farWorld.x/71.)*.92+floor(farWorld.y/79.)*.73+floor(room.y/2.)*.52);
       float mask=step(.01,farFacade.y)*step(.01,farFacade.x);
       totalEmissiveRadiance+=vec3(.25,.183,.117)*mix(.071,w,pixel)*smoothstep(.24,.88,group)*mask;`);
    };
    facades.customProgramCacheKey = () => 'mapped-outer-city-v1';
    const city = new T.Group();
    city.name = '远城区 · 真实建筑成片轮廓';
    city.matrixAutoUpdate = false;
    for (const [sector, { face, vertex, shade, uvs }] of sectors) {
      const geometry = new T.BufferGeometry();
      geometry.setIndex(face);
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertex, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const mesh = new T.Mesh(geometry, facades);
      mesh.name = city.name + ' ' + sector;
      mesh.matrixAutoUpdate = false;
      city.add(mesh);
    }
    sectors.clear();
    scene.add(city);

    function annulus(inner, outer, height, material, name) {
      const positions = [], texcoords = [], indices = [];
      const cnt = 384;
      for (let i = 0; i <= cnt; i++) {
        const rad = 2 * Math.PI * i / cnt;
        const dx = Math.cos(rad), dz = Math.sin(rad);
        for (const r of [inner, outer]) {
          const x = dx * r, z = dz * r;
          positions.push(x, height, z);
          texcoords.push(0.5 + x / 10200, 0.5 - z / 10200);
        }
        if (i) {
          const a = (i - 1) * 2;
          indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(texcoords, 2));
      geo.computeVertexNormals();
      const mesh = new T.Mesh(geo, material);
      mesh.name = name;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      return mesh;
    }

    const loader = new T.TextureLoader();
    function tex(url) {
      let revoked = false;
      const revoke = () => {
        if (revoked) return;
        revoked = true;
        if (typeof url === 'string' && url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      };
      const t = loader.load(url, revoke, undefined, revoke);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    }
    const urbanGround = new T.MeshStandardMaterial({
      color: 0xabafb5,
      map: tex(data.groundRgbUrl),
      emissive: 0xe0d3b8,
      emissiveIntensity: 0.65,
      emissiveMap: tex(data.groundEmitUrl),
      roughness: 0.94,
      metalness: 0,
    });
    const terrain = annulus(2100, 5010, 0.05, urbanGround, '远城区 · 真实街廓道路与地面');
    const distant = annulus(5009.8, 57000, 0.011, new T.MeshStandardMaterial({ color: 0x414951, roughness: 0.97 }), '远城区 · 地平线');
    added.push(city, terrain, distant);
    done = true;
    return true;
  }

  function finish() {
    while (!step(Infinity)) {}
    return added;
  }

  return { step, finish, added };
}

export function addFarCity(T, scene, data) {
  return createFarCityStepper(T, scene, data).finish();
}
