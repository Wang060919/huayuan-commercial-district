// Enrich ordinary city buildings. Native landmark interiors, exterior balconies, OSM ground footprints
// and the recessed display windows keep their original meshes. This pass has no remote assets.
export function addBlocks(T, asset, scene) {
  const families = [
    '米灰饰面砖住宅',
    '砖砌带窗住宅',
    '浅砂色分户立面',
    '深窗办公层',
    '金属工业开窗',
  ];
  const originals = new Set(),
    roofMeshes = [];
  const group = asset.scene || asset;
  function style(m) {
    return m?.name?.includes('街区V3')
      ? families.findIndex((k) => m.name.includes(k))
      : -1;
  }
  function canvasMap(original, size, draw, isColor = true) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    draw(ctx, size);
    const map = new T.CanvasTexture(canvas);
    map.flipY = original?.flipY ?? false;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = isColor ? T.SRGBColorSpace : T.NoColorSpace;
    if (original) {
      map.offset.copy(original.offset);
      map.repeat.copy(original.repeat);
      map.rotation = original.rotation;
      map.center.copy(original.center);
      map.channel = original.channel;
      map.anisotropy = original.anisotropy;
    }
    return map;
  }
  const sets = [
    [0, 1, 1, 0, 0, 2],
    [0, 0, 0, 1, 1, 0],
    [2, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 0, 0],
    [0, 0, 2, 0, 0, 0],
    [0, 0, 0, 1, 1, 0],
  ];
  function textures(m, family) {
    const src = m.map;
    const count = 6;
    const s = 512;
    const rooms = [];
    for (let j = 0; j < count; j++)
      for (let i = 0; i < count; i++) {
        const n = sets[(j + family) % 6][(i + family * 2) % 6];
        const office = family === 3,
          works = family === 4;
        const x0 = i * 128 + (office ? 3 : works ? 11 : i % 3 === 2 ? 30 : 15),
          x1 = i * 128 + (office ? 124 : works ? 115 : i % 3 === 2 ? 98 : 110);
        const y0 = j * 128 + (office ? 6 : works ? 26 : 21),
          y1 = j * 128 + (office ? 103 : works ? 91 : 93),
          wide = x1 - x0 > 75;
        rooms.push({ i, j, n, x0, x1, y0, y1, p: wide ? 3 : 2 });
      }
    function apply(ctx, emit) {
      ctx.save();
      ctx.scale(s / 768, s / 768);
      if (!emit && src?.image) ctx.drawImage(src.image, 0, 0, 768, 768);
      else {
        ctx.fillStyle = emit ? '#000' : '#aaa99f';
        ctx.fillRect(0, 0, 768, 768);
      }
      for (const { i, j, n, x0, x1, y0, y1, p } of rooms) {
        const width = (x1 - x0) / p,
          height = y1 - y0;
        for (let k = 0; k < p; k++) {
          const x = x0 + k * width + 2,
            w = width - 4,
            y = y0 + 2,
            h = height - 4;
          const open = n > 0,
            blind = (i + j + k + family) % 7 === 1,
            curtain = (i + 2 * j + k) % 5 === 1;
          const g = ctx.createLinearGradient(0, y, 0, y + h);
          if (emit) {
            g.addColorStop(
              0,
              n === 1 ? '#ac8454' : n === 2 ? '#617f86' : '#090d10',
            );
            g.addColorStop(
              0.56,
              n === 1 ? '#ad804f' : n === 2 ? '#546e75' : '#05090c',
            );
            g.addColorStop(
              1,
              n === 1 ? '#765d42' : n === 2 ? '#354f59' : '#030609',
            );
          } else {
            g.addColorStop(
              0,
              n === 1 ? '#c9b28c' : n === 2 ? '#93a9ac' : '#737f83',
            );
            g.addColorStop(
              0.48,
              n === 1 ? '#b7a486' : n === 2 ? '#8ca2a7' : '#687b80',
            );
            g.addColorStop(
              1,
              n === 1 ? '#988971' : n === 2 ? '#637e88' : '#51646c',
            );
          }
          ctx.fillStyle = g;
          ctx.fillRect(x, y, w, h);
          // Side return and the far interior wall cast different shadows across neighboring panes.
          ctx.fillStyle = emit ? 'rgba(0,0,0,.23)' : 'rgba(25,31,33,.23)';
          ctx.fillRect(x + w * 0.62, y + h * 0.18, w * 0.38, h * 0.82);
          if (blind) {
            const bh = h * (0.35 + 0.14 * ((i + k) % 3));
            ctx.fillStyle = emit ? 'rgba(24,25,25,.52)' : '#a5aca4';
            ctx.fillRect(x, y, w, bh);
            ctx.fillStyle = emit ? 'rgba(13,16,17,.18)' : 'rgba(38,52,52,.36)';
            for (let v = 3; v < bh; v += 4) ctx.fillRect(x, y + v, w, 1);
          }
          if (curtain) {
            for (let v = 0; v < w * 0.35; v += 2) {
              const a = 0.4 + 0.19 * Math.cos(v * 0.76);
              ctx.fillStyle = emit
                ? 'rgba(41,36,31,' + a + ')'
                : 'rgba(178,173,152,' + a + ')';
              ctx.fillRect(x + v, y, 2, h);
            }
          }
          if (open && (j + k) % 3 === 0) {
            ctx.fillStyle = emit ? 'rgba(12,15,17,.78)' : 'rgba(62,66,64,.76)';
            ctx.fillRect(x + 2, y + h * 0.74, w * 0.75, 2);
            ctx.fillRect(x + w * 0.13, y + h * 0.62, 3, h * 0.12);
          }
          ctx.fillStyle = emit
            ? '#111716'
            : family === 1
              ? '#64706d'
              : '#919d9c';
          ctx.fillRect(x, y + h * 0.3, w, 2);
        }
      }
      ctx.restore();
    }
    m.map = canvasMap(src, s, (ctx) => apply(ctx, false));
    m.emissiveMap = canvasMap(src, s, (ctx) => apply(ctx, true));
    m.emissive.setHex(0xffffff);
    m.emissiveIntensity = 0.94;
    m.roughness = family === 3 ? 0.43 : 0.66;
    // Facade coordinates are carried by each mesh before static batching. Ground and parapet bands
    // therefore stay at their own building's true heights instead of repeating in the texture.
    const prior = m.onBeforeCompile;
    m.onBeforeCompile = function (shader, renderer) {
      prior?.call(this, shader, renderer);
      shader.vertexShader =
        'attribute vec2 blockLevel; attribute vec2 blockSeed; varying vec2 vBlockLevel; varying vec2 vBlockUV; varying float vBuilding; varying float vStreetExposure;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n vBlockLevel=blockLevel; vBlockUV=uv; vBuilding=blockSeed.x; vStreetExposure=blockSeed.y;',
        );
      shader.fragmentShader =
        'varying vec2 vBlockLevel; varying vec2 vBlockUV; varying float vBuilding; varying float vStreetExposure;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
    float neighborhood=floor(vBuilding*.1);
    float flatId=floor(vBlockUV.x*6. + mod(vBuilding,5.));
    float floorId=floor((vBlockLevel.x+.13)/3.17);
    float household=fract(sin(dot(vec2(floor(flatId*.48),floor(floorId*.54)),vec2(17.131,39.531))+vBuilding*.87)*4375.31);
    float floorOpen=fract(sin(dot(vec2(floor(floorId*.34),neighborhood),vec2(7.31,29.717)))*7395.63);
    float occupation=smoothstep(.19,.76,household*.62+floorOpen*.38);
    vec3 surfaceTint=mix(vec3(.75,.85,.94),vec3(1.,.90,.77),fract(vBuilding*.173));
    diffuseColor.rgb*=surfaceTint*(.77+.22*fract(vBuilding*.671));
    float upper=(1.-smoothstep(.33,.54,vBlockLevel.y));
    float coping=1.-smoothstep(.09,.23,vBlockLevel.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.216,.213),upper*.73);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.391,.378),coping*.72);
    float plinth=(1.-smoothstep(3.28,3.43,vBlockLevel.x))*smoothstep(.20,.33,vBlockLevel.x);
    float bay=fract(vBlockUV.x*6.);
    float facePane=smoothstep(.055,.091,bay)*(1.-smoothstep(.92,.954,bay));
    float transom=1.-smoothstep(.035,.087,abs(vBlockLevel.x-2.55));
    vec3 rear=mix(vec3(.107,.121,.119),vec3(.30,.236,.157),.35+.50*sin(floor(vBlockUV.x*6.)*.81));
    vec3 lower=mix(vec3(.105,.112,.110),rear,facePane);
    lower=mix(lower,vec3(.207,.218,.204),transom*.74);
    diffuseColor.rgb=mix(diffuseColor.rgb,lower,plinth*.69);
   `,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
     float warmFloor=(1.-smoothstep(2.93,3.35,vBlockLevel.x))*smoothstep(.61,.94,vBlockLevel.x);
     totalEmissiveRadiance=mix(totalEmissiveRadiance,totalEmissiveRadiance*.25+vec3(.15,.091,.045)*facePane,warmFloor*.76);
     totalEmissiveRadiance*=mix(.14,2.93,occupation*occupation)*vStreetExposure*(1.-upper*.85);
     totalEmissiveRadiance+=warmFloor*facePane*vec3(.095,.046,.017)*(.15+1.45*occupation);`,
          );
    };
    m.customProgramCacheKey = () => 'blocks-occupied-rooms-4';
    m.needsUpdate = true;
  }
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material?.name?.includes('街区V3 · 屋顶混凝土')) roofMeshes.push(o);
    const f = style(o.material);
    if (f < 0) return;
    if (!originals.has(o.material)) {
      originals.add(o.material);
      textures(o.material, f);
    }
    const geo = o.geometry.clone(),
      pos = geo.getAttribute('position'),
      buf = new Float32Array(pos.count * 2);
    const point = new T.Vector3();
    let low = Infinity,
      hi = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      low = Math.min(low, point.y);
      hi = Math.max(hi, point.y);
      buf[2 * i] = point.y;
    }
    for (let i = 0; i < pos.count; i++) {
      const y = buf[2 * i];
      buf[2 * i] = y - low;
      buf[2 * i + 1] = hi - y;
    }
    const center = new T.Box3().setFromObject(o).getCenter(point);
    const stable = Math.abs(
      Math.round(Math.sin(center.x * 0.061 + center.z * 0.139) * 10243),
    );
    const x = center.x,
      z = center.z;
    const arteryX = 241 + Math.max(0, z - 375) * 0.071;
    const toStreet = Math.min(
      Math.abs(x - arteryX),
      Math.abs(z + 759 - 0.17 * (x - 241)),
      Math.abs(z - 392 - 0.039 * (x - 241)),
      1.21 * Math.abs(z + 262 + 0.03 * (x - 241)),
      1.35 * Math.abs(z - 699),
    );
    const sector =
      0.5 +
      0.5 * Math.sin(Math.floor(x / 86) * 4.35 + Math.floor(z / 83) * 7.1);
    const exposure = 0.35 + 0.48 * Math.exp(-toStreet / 56) + 0.27 * sector;
    const ids = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      ids[2 * i] = stable % 251;
      ids[2 * i + 1] = exposure;
    }
    geo.setAttribute('blockSeed', new T.BufferAttribute(ids, 2));
    geo.setAttribute('blockLevel', new T.BufferAttribute(buf, 2));
    o.geometry = geo;
  });
  const vent = [],
    tank = [],
    ring = [];
  const up = new T.Vector3(),
    v = new T.Vector3(),
    w = new T.Vector3(),
    ta = new T.Vector3(),
    tb = new T.Vector3(),
    tc = new T.Vector3(),
    tmpCenter = new T.Vector3();
  // The largest upward-facing triangle is guaranteed to lie on its roof, including concave lots.
  // An inscribed circle guarantees that added plant never floats off a roof edge.
  for (const o of roofMeshes) {
    const info = Object.assign({}, o.parent?.userData, o.userData);
    if (info.context_has_roof_plant || info.context_detail_tier > 0) continue;
    const g = o.geometry,
      idx = g.index?.array,
      attr = g.getAttribute('position');
    let best = null;
    for (let k = 0; k < (idx?.length || attr.count) - 2; k += 3) {
      ta.fromBufferAttribute(attr, idx ? idx[k] : k).applyMatrix4(o.matrixWorld);
      tb.fromBufferAttribute(attr, idx ? idx[k + 1] : k + 1).applyMatrix4(o.matrixWorld);
      tc.fromBufferAttribute(attr, idx ? idx[k + 2] : k + 2).applyMatrix4(o.matrixWorld);
      const cross = up.crossVectors(v.subVectors(tb, ta), w.subVectors(tc, ta));
      if (
        cross.y <= 0 ||
        Math.max(ta.y, tb.y, tc.y) - Math.min(ta.y, tb.y, tc.y) > 0.02 ||
        ta.y < 6
      )
        continue;
      const s0 = tb.distanceTo(tc),
        s1 = tc.distanceTo(ta),
        s2 = ta.distanceTo(tb),
        per = s0 + s1 + s2,
        rad = cross.length() / per;
      if (rad < 2.1 || (best && best.r >= rad)) continue;
      tmpCenter
        .set(0, 0, 0)
        .addScaledVector(ta, s0 / per)
        .addScaledVector(tb, s1 / per)
        .addScaledVector(tc, s2 / per);
      best = { r: rad, p: tmpCenter.clone() };
    }
    if (!best) continue;
    const p = best.p,
      h = Math.abs(Math.round(p.x * 3.87 + p.z * 0.57));
    if (h % 4 !== 0) continue;
    if (h % 3) {
      vent.push([p.x, p.y + 0.55, p.z, 2.52, 1.1, 1.65]);
      for (let j = -2; j <= 2; j++)
        ring.push([p.x + j * 0.39, p.y + 1.13, p.z, 0.12, 0.1, 1.42]);
    } else tank.push([p.x, p.y + 0.92, p.z, 1.28, 1.84, 1.28]);
  }
  function draw(list, geometry, material, name) {
    if (!list.length) return;
    const ob = new T.InstancedMesh(geometry, material, list.length);
    ob.name = name;
    const d = new T.Object3D();
    list.forEach(([x, y, z, w, h, l], i) => {
      d.position.set(x, y, z);
      d.scale.set(w, h, l);
      d.updateMatrix();
      ob.setMatrixAt(i, d.matrix);
    });
    ob.computeBoundingSphere();
    ob.userData.detailTier = 'micro';
    ob.castShadow = false;
    ob.receiveShadow = true;
    scene.add(ob);
  }
  draw(
    vent,
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({
      color: 0x8a928f,
      roughness: 0.68,
      metalness: 0.22,
    }),
    '分型街区 · 远景机房',
  );
  draw(
    ring,
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({
      color: 0x565e5e,
      roughness: 0.53,
      metalness: 0.42,
    }),
    '分型街区 · 远景通风百叶',
  );
  draw(
    tank,
    new T.CylinderGeometry(0.5, 0.5, 1, 14),
    new T.MeshStandardMaterial({
      color: 0xa2a6a0,
      roughness: 0.48,
      metalness: 0.42,
    }),
    '分型街区 · 远景水箱',
  );
}
