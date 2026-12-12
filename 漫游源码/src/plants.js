import { treeRoots } from './trees-layout.js';
function leafSpray(T) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  let seed = 751116;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const leaves = [];
  for (let branch = 0; branch < 12; branch++) {
    const a = branch * 2.39996 + 0.3 * random(),
      rad = 68 + 32 * random(),
      x = 128 + Math.cos(a) * rad,
      y = 127 + Math.sin(a) * rad;
    g.strokeStyle = '#6d6245';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(125, 145);
    g.quadraticCurveTo(127 + (x - 127) * 0.45, 130 + (y - 129) * 0.7, x, y);
    g.stroke();
    for (let i = 0; i < 15; i++) {
      const t = 0.33 + 0.68 * random();
      leaves.push([
        126 + (x - 126) * t + (random() - 0.5) * 32,
        146 + (y - 146) * t + (random() - 0.5) * 31,
        a + random() * 1.5,
        5 + 6 * random(),
        random(),
      ]);
    }
  }
  for (const [x, y, a, r, k] of leaves) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(r, r);
    g.fillStyle =
      'hsl(' +
      (67 + 18 * k) +
      ' ' +
      (24 + 14 * k) +
      '% ' +
      (23 + 29 * k) +
      '%)';
    g.beginPath();
    for (const [i, p] of [
      [0, [0, 1]],
      [1, [-0.65, 0.44]],
      [2, [-0.38, 0.05]],
      [3, [-0.82, -0.45]],
      [4, [-0.34, -0.36]],
      [5, [-0.12, -1.1]],
      [6, [0.16, -0.57]],
      [7, [0.66, -0.8]],
      [8, [0.49, -0.2]],
      [9, [0.87, 0]],
      [10, [0.42, 0.5]],
    ])
      i ? g.lineTo(...p) : g.moveTo(...p);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(222,210,135,.38)';
    g.lineWidth = 0.062;
    g.beginPath();
    g.moveTo(0, 0.9);
    g.lineTo(-0.08, -0.76);
    g.stroke();
    g.restore();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
// A leaf card intercepts light on both sides. Both should sample the same
// crown normal even as the camera crosses the card's plane.
function keepCrownNormal(T, material) {
  const signature = material.customProgramCacheKey();
  const previous = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
    );
  };
  material.customProgramCacheKey = () => signature + '|two-sided-crown-normal';
  material.needsUpdate = true;
}
// The tree grate surround is a stretcher pair and two shorter end stones.
// Its section and bevel are measured here, before the 91 unscaled instances.
function treePitKerbs(T) {
  const positions = [], normals = [], texcoords = [], indices = [];
  function stone(cx, cz, width, length) {
    const b = .009, half = [width/2, .052, length/2];
    const corners = [], faces = [], weighted = [];
    for(const x of [-1,1]) for(const y of [-1,1]) for(const z of [-1,1]) {
      for(let axis=0;axis<3;axis++) {
        const p = [x,y,z].map((sign,i)=>sign*(half[i] - (i===axis ? 0 : b)));
        corners.push(new T.Vector3(...p));
        weighted.push(new T.Vector3());
      }
    }
    // Six main planes, twelve 45-degree strips, and eight corner triangles.
    for(const x of [-1,0,1]) for(const y of [-1,0,1]) for(const z of [-1,0,1]) {
      if(!x && !y && !z) continue;
      const n = new T.Vector3(x,y,z).normalize();
      const distances = corners.map(p => p.dot(n));
      const limit = Math.max(...distances);
      const ids = distances.flatMap((d,i)=> limit-d < 1e-7 ? [i] : []);
      const u = new T.Vector3(0,1,0);
      if(Math.abs(n.y)>.9) u.set(1,0,0);
      u.cross(n).normalize();
      const v = n.clone().cross(u);
      const center = new T.Vector3();
      for(const i of ids) center.add(corners[i]);
      center.divideScalar(ids.length);
      const angle = i => {
        const d=corners[i].clone().sub(center);
        return Math.atan2(d.dot(v),d.dot(u));
      };
      ids.sort((a,b)=>angle(a)-angle(b));
      let twiceArea=0;
      for(let i=1;i<ids.length-1;i++) {
        const edge = corners[ids[i]].clone().sub(corners[ids[0]]);
        const next = corners[ids[i+1]].clone().sub(corners[ids[0]]);
        twiceArea += edge.cross(next).length();
      }
      for(const i of ids) weighted[i].addScaledVector(n,twiceArea);
      faces.push({ids,n,u,v,principal: Math.abs(x)+Math.abs(y)+Math.abs(z)===1});
    }
    weighted.forEach(n=>n.normalize());
    for(const {ids,n,u,v,principal} of faces) {
      const offset=positions.length/3;
      for(const i of ids) {
        const p=corners[i];
        positions.push(p.x+cx,p.y,p.z+cz);
        const normal=principal ? n : weighted[i];
        normals.push(normal.x,normal.y,normal.z);
        texcoords.push(p.dot(u),p.dot(v));
      }
      for(let i=1;i<ids.length-1;i++) indices.push(offset,offset+i,offset+i+1);
    }
  }
  for (const sign of [-1,1]) {
    stone(.66*sign, 0, .13, 1.45);
    stone(0, .66*sign, 1.184, .13); // 3 mm bed joint at each end.
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(texcoords,2));
  geo.computeTangents();
  return geo;
}

export function addPlants(T, scene, asset) {
  const leafNames = new Set(['法国梧桐 · 叶面','法国梧桐 · 秋梢','街树树冠亮面']);
  const sourceLeaves = new Set();
  asset.scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) if (leafNames.has(m.name)) sourceLeaves.add(m);
  });
  for (const m of sourceLeaves) keepCrownNormal(T,m);
  let seed = 39227;
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const geo = new T.PlaneGeometry(1, 1, 2, 2),
    pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i);
    pos.setZ(i, 0.23 * (1 - 4 * x * x) + 0.12 * y * y);
  }
  geo.computeVertexNormals();
  const leafMat = new T.MeshPhysicalMaterial({
    map: leafSpray(T),
    alphaTest: 0.43,
    alphaToCoverage: true,
    side: T.DoubleSide,
    roughness: 0.85,
    metalness: 0,
    sheen: 0.18,
    sheenColor: 0x929b64,
  });
  const tmp = new T.Object3D(),
    matrices = [],
    crownCenters = [],
    colors = [],
    edging = [],
    upLights = [],
    underglow = [];
  const color = new T.Color();
  function matrixAt(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    tmp.position.set(x, y, z);
    tmp.scale.set(sx, sy, sz);
    tmp.rotation.set(rx, ry, rz, 'YXZ');
    tmp.updateMatrix();
    return tmp.matrix.clone();
  }
  // Fill the long gaps in the source survey, respecting existing trunks,
  // forecourts and the principal sightlines across the avenue.
  const avenue = [], branches = [], shade = [], beds = [];
  function row(x0, z0, x1, z1, ground, height, gap) {
    const n = Math.ceil(Math.hypot(x1-x0, z1-z0) / gap);
    for (let i=0; i<=n; i++) {
      const x = x0 + (x1-x0)*i/n, z = z0 + (z1-z0)*i/n;
      if (z === -786 && x >= -26 && x <= -8) continue;
      if (x < 226 && (Math.abs(z-444)<5 || Math.abs(z-548)<5)) continue;
      if (treeRoots.some(([a,,b]) => Math.hypot(a-x,b-z)<4.6)) continue;
      const baseY = typeof ground === 'function' ? ground(x,z) : ground;
      avenue.push([x, baseY, z, baseY + height * (.82 + rnd()*.26), true]);
    }
  }
  row(224.6,424,224.6,476,.36,13.6,8);
  row(224.6,490,224.6,537,.36,13.6,8);
  row(224.6,557,224.6,575,.36,10.9,9);
  const eastSlope = (x,z) => {
    const curb = z<509.2 ? 256.97+(z-422)*7.83/87.2 : 264.8+(z-509.2)*6.7/80.8;
    return .368+.527*(277-x)/(277-curb);
  };
  const westSlope = (x,z) => .35+.545*(x-225)/(3.4+(z+496)/226);
  row(266,426,275.4,575,eastSlope,11.7,9);
  row(279,438,278.8,563,.37,9.2,11);
  row(226.36,-490,226.36,-438,westSlope,10.1,11);
  row(226.36,-408,226.36,-381,westSlope,8.9,10);
  row(226.36,-338,226.36,-284,westSlope,10.4,11);
  row(264,-668,264,-528,.39,10.1,13);
  row(264,-487,264,-387,.39,9.8,12);
  row(264,-333,264,-285,.39,9.6,12);
  row(224.1,-688,224.1,-608,.39,9.1,10);
  row(224.1,-580,224.1,-553,.39,8.6,10);
  row(267,242,267,352,.353,10.8,11);
  row(-54,-786,35,-786,.36,10.5,10);
  row(-75,-810,-12,-797,.36,10.8,11);
  row(54,-783,124,-767,.36,10.0,9);
  row(270,-707,270,-684,.4,8.5,10);
  row(300,-734,336,-732,.37,8.2,10);
  row(24,-741,24,-717,.38,8.4,10);
  const yAxis = new T.Vector3(0,1,0);
  function limb(a,b,diameter){
    const d = b.clone().sub(a);
    tmp.position.lerpVectors(a,b,.5);
    tmp.scale.set(diameter,d.length(),diameter);
    tmp.quaternion.setFromUnitVectors(yAxis,d.normalize());
    tmp.updateMatrix();
    branches.push(tmp.matrix.clone());
  }
  for (const [x, ground, z, top, mature] of [...treeRoots, ...avenue]) {
    const h = top - ground,
      rad = Math.min(mature ? 4.52 : 2.6, Math.max(1.23, h * 0.36)),
      near = mature || (z < -490 || z > 420) && x > 170 && x < 295;
    if (mature) {
      const foot = new T.Vector3(x,ground-.21,z);
      const fork = new T.Vector3(x+rnd()*.25-.125,ground+h*.38,z+rnd()*.25-.125);
      limb(foot,fork,h*.045);
      for (let k=0;k<5;k++) {
        const a=k*2.39996+rnd()*.48, dx=Math.cos(a)*rad, dz=Math.sin(a)*rad;
        const elbow=new T.Vector3(x+dx*.36,ground+h*(.48+rnd()*.08),z+dz*.36);
        limb(fork,elbow,h*.023);
        limb(elbow,new T.Vector3(x+dx*.69,ground+h*.76,z+dz*.69),h*.015);
        limb(elbow,new T.Vector3(x+dx*.28-dz*.21,ground+h*.84,z+dz*.28+dx*.21),h*.012);
      }
      beds.push(matrixAt(x,ground+.014,z,1.22,.06,1.22));
      shade.push(matrixAt(x,ground+.034,z,rad*2.56,rad*2.21,1,-Math.PI/2));
    }
    const count = mature ? 60 : near ? 37 : 23;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + rnd() * 0.52,
        height = (i + 0.5) / count,
        r =
          Math.sqrt(Math.max(0.07, 1 - (height * 2 - 1) ** 2)) *
          rad *
          (0.54 + 0.39 * rnd());
      const scale = rad * (0.82 + 0.4 * rnd());
      matrices.push(
        matrixAt(
          x + Math.cos(a) * r,
          ground + h * 0.56 + height * h * 0.5,
          z + Math.sin(a) * r,
          scale,
          scale * (0.72 + 0.36 * rnd()),
          1,
          (rnd() - 0.64) * 1.06,
          -a + Math.PI * 0.5,
          (rnd() - 0.5) * 0.83,
        ),
      );
      crownCenters.push(x, ground + h * .81, z);
      color
        .setHSL(
          0.20 + 0.048 * rnd(),
          0.16 + 0.18 * rnd(),
          0.38 + 0.16 * height + 0.08 * rnd(),
        )
        .multiplyScalar(mature ? 1.38 : 1.65);
      if (near && z < 0) {
        const bounce = (1 - height) ** 2 * (0.55 + 0.45 * Math.cos(a - 0.52));
        color.r += 0.4 * bounce;
        color.g += 0.17 * bounce;
        color.b += 0.025 * bounce;
      }
      colors.push(color.clone());
    }
    edging.push(matrixAt(x, ground + .057, z, 1, 1, 1));
    if (near && z < 0) {
      upLights.push(
        matrixAt(x + 0.46, ground + 0.125, z + 0.22, 0.14, 0.025, 0.14),
      );
      underglow.push(matrixAt(x, ground + 0.09, z, 3.4, 3.4, 1, -Math.PI / 2));
    }
  }
  function inst(g, m, list, name, cs) {
    if (!list.length) return;
    const im = new T.InstancedMesh(g, m, list.length);
    im.name = name;
    im.userData.detailTier = 'micro';
    list.forEach((a, i) => {
      im.setMatrixAt(i, a);
      if (cs) im.setColorAt(i, cs[i]);
    });
    im.computeBoundingSphere();
    scene.add(im);
    return im;
  }
  geo.setAttribute('crownCenter', new T.InstancedBufferAttribute(new Float32Array(crownCenters), 3));
  leafMat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec3 crownCenter;\n' + shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `#include <defaultnormal_vertex>
      vec3 canopyRay = (instanceMatrix * vec4(position, 1.)).xyz - crownCenter;
      vec3 radialNormal = normalize(normalMatrix * normalize(canopyRay));
      vec3 detailNormal = normalize(transformedNormal);
      if(dot(detailNormal, radialNormal) < 0.) detailNormal = -detailNormal;
      transformedNormal = normalize(radialNormal * .90 + detailNormal * .10);`,
    );
  };
  keepCrownNormal(T, leafMat);
  const canopy = inst(
    geo,
    leafMat,
    matrices,
    '行道树 · 三维分层枝叶簇',
    colors,
  );
  canopy.userData.detailTier = 'macro';
  const bark = inst(
    new T.CylinderGeometry(.29,.5,1,8),
    new T.MeshStandardMaterial({color:0x66533e,roughness:.9}),
    branches, '行道树 · 主干与分叉枝',
  );
  bark.userData.detailTier = 'macro';
  bark.castShadow = bark.receiveShadow = true;
  inst(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0x4f4d34,roughness:.97}),
    beds,'行道树 · 覆土');
  canopy.receiveShadow = true;
  canopy.castShadow = true;
  const kerbs = inst(
    treePitKerbs(T),
    new T.MeshStandardMaterial({ color: 0x747b78, roughness: 0.78 }),
    edging,
    '行道树 · 石材树池',
  );
  kerbs.receiveShadow = true;
  kerbs.castShadow = false;
  inst(
    new T.CylinderGeometry(0.5, 0.5, 1, 10),
    new T.MeshStandardMaterial({
      color: 0xfada9e,
      emissive: 0xffc36d,
      emissiveIntensity: 2.2,
    }),
    upLights,
    '广场树池 · 暖色埋地灯',
  );
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,185,93,.82)');
  grad.addColorStop(0.4, 'rgba(245,169,63,.32)');
  grad.addColorStop(1, 'rgba(204,135,65,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const falloff = new T.CanvasTexture(c);
  inst(new T.PlaneGeometry(), new T.MeshBasicMaterial({
    map:falloff,color:0x16131a,transparent:true,depthWrite:false,opacity:.62,
    polygonOffset:true,polygonOffsetFactor:-1,
  }),shade,'行道树 · 树下环境阴影');
  for (const [x,y,start,end,spacing] of [
    [205,.39,483,529,7],[213,.4,-483,-443,8],[218,.4,-408,-314,9],
    [281,.42,266,350,8],[17,.41,-768,-739,6],
  ]) {
    for(let z=start; z<=end; z+=spacing) {
      underglow.push(matrixAt(x,y,z,15,spacing*2.3,1,-Math.PI/2));
    }
  }
  const pool=inst(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: falloff,
      color: 0xffd69a,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      fog: false,
      blending: T.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    underglow,
    '广场树池 · 暖光照地',
  );
  return night => { pool.material.opacity=.5*night; pool.visible=night>0; };
}
