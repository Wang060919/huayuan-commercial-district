import * as THREE from 'three';
const vec = (values) => new THREE.Vector3(...values);
const viewports = {
  north: {
    title: '正弘城',
    desc: '花园路与东风路 · 正弘城及交通银行钟楼',
    eye: [351, 83, -971],
    aim: [210, 73, -673],
    fov: 43,
  },
  facade: {
    title: '正弘城 · 转角幕墙',
    desc: '花园路与东风路 · 玻璃连廊与入口广场',
    eye: [263, 16, -809],
    aim: [200, 21, -722],
    fov: 35,
  },
  streetCorner: {
    title: '正弘城 · 街面仰视',
    desc: '花园路望向入口广场 · 转角连廊与红色雕塑',
    eye: [238.6, 2.35, -741],
    aim: [213, 17.65, -728.4],
    fov: 80,
  },
  dongfeng: {
    title: '东风路站 F 口',
    desc: '郑州地铁 2 号线、8 号线换乘站',
    eye: [136.65, 2.6, -808],
    aim: [132.1, 2.64, -819],
    fov: 37,
  },
  guanhutun: {
    title: '关虎屯站 · H 口',
    desc: '农科路口西侧 · 站名灯箱与入口台阶',
    eye: [225.9, 2.12, -241.4],
    aim: [222, 2.42, -232.4],
    fov: 39,
  },
  shixiStreet: {
    title: '东风路 · 沿街橱窗',
    desc: '东风路南侧 · 玻璃橱窗与入口雨棚',
    eye: [24, 2.25, -803],
    aim: [-11, 5, -777],
    fov: 51,
  },
  skyline: {
    title: '花园路天际线',
    desc: '东风路沿花园路南望 · 正弘城与凯旋双塔',
    eye: [375, 59, -870],
    aim: [192, 74, -653],
    fov: 53.5,
  },
  shixi: {
    title: '东风路西段',
    desc: '正弘城西侧 · 世玺中心沿街组团',
    eye: [165, 61, -877],
    aim: [-15, 57, -751],
    fov: 49,
  },
  kaixuan: {
    title: '凯旋广场',
    desc: '弧面双塔与万达坊商业裙楼',
    eye: [386, 82, -613],
    aim: [178, 68, -395],
    fov: 44,
  },
  wanda: {
    title: '万达坊街面',
    desc: '沿花园路望向转角媒体墙与退台',
    eye: [257, 3.6, -362],
    aim: [213, 11, -372],
    fov: 47,
  },
  dennis: {
    title: '丹尼斯花园店',
    desc: '农业路高架与丹尼斯街角立面',
    eye: [195, 4, 428],
    aim: [299, 44, 350],
    fov: 52,
  },
  guomaoAerial: {
    title: '国贸 360 俯瞰',
    desc: '北区、招银大厦与花园路沿街广场',
    eye: [311.7373, 98.5326, 372.5178],
    aim: [189.9525, 11.2159, 510],
    fov: 33.1154,
  },
  guomaoArc: {
    title: '国贸 360 弧屏',
    desc: '内街入口与沿街橱窗',
    eye: [221.7, 3.25, 540],
    aim: [207.8, 10.6, 560.8],
    fov: 57,
  },
  guomaoEast: {
    title: '国贸 360 · 花园路侧',
    desc: '北区玻璃幕墙与街角竖屏',
    eye: [285, 37, 448],
    aim: [199, 34, 535],
    fov: 52,
  },
  entry: {
    title: '正弘城入口广场',
    desc: '公共艺术《Between Heaven and Earth》',
    eye: [219.4, 2.6, -756],
    aim: [213.8, 3.62, -731.2],
    fov: 46,
  },
  bank: {
    title: '交通银行河南省分行钟楼',
    desc: '东风路口 · 自街角广场东侧望向钟塔',
    eye: [261.3, 4.7, -743.5],
    aim: [302, 24.8, -708],
    fov: 58,
  },
  bankReflection: {
    title: '交行钟楼 · 雨后倒影',
    desc: '花园路与东风路 · 柱廊与四面钟的路面反射',
    eye: [258.5, 5.2, -746],
    aim: [307.5, .75, -705.54],
    fov: 94,
  },
  corner: {
    title: '国贸 360 街角',
    desc: '弧形媒体墙与首层门厅',
    eye: [231, 5.0, 625.2],
    aim: [193.7, 11.8, 596.6],
    fov: 52,
  },
  south: {
    title: '新田 360 广场',
    desc: '国贸店 · 沿街入口与国贸中心',
    eye: [358, 116, 743],
    aim: [154, 53, 545],
    fov: 38,
  },
  all: {
    title: '花园路商圈',
    desc: '国贸 360 至正弘城 · 南北约 1.9 公里',
    eye: [955, 747, 1540],
    aim: [75, 1, -68],
    fov: 46,
  },
};
// Each shot has a short, unobstructed camera move. Distant places are joined by a cut.
const shots = [
  {
    id: 'entry',
    len: 4.2,
    from: [231.1, 3.7, -761.2],
    to: [226.2, 2.65, -757.1],
    look: [213.1, 5.05, -730.3],
    endLook: [213.5, 4.95, -730.4],
    fov: 40,
  },
  {
    id: 'bank',
    len: 4.3,
    from: [261.3, 4.7, -743.5],
    to: [261.9, 4.9, -744.2],
    look: [302, 24.8, -708],
    endLook: [302.6, 25, -708.4],
    fov: 58,
  },
  {
    id: 'north',
    len: 5.4,
    from: [412, 89, -915],
    to: [441, 109, -843],
    look: [136, 81, -635],
    endLook: [136, 80, -635],
    fov: 43,
  },
  {
    id: 'drive',
    len: 4.2,
    from: [237, 3.3, -756],
    to: [237, 3.2, -727],
    look: [226, 3, -743],
    endLook: [226, 3.2, -714],
    fov: 56,
  },
  {
    id: 'bankReflection',
    len: 4,
    from: [258.5, 5.2, -746],
    to: [257.7, 5.5, -748],
    look: [307.5, .75, -705.54],
    endLook: [307.5, .75, -705.54],
    fov: 94,
  },
  {
    id: 'skyline', len: 4.6,
    from: [375, 59, -870], to: [352, 59, -868],
    look: [192, 74, -653], endLook: [181, 74, -643], fov: 55,
  },
  {
    id: 'shixi', len: 3.9,
    from: [165, 61, -877], to: [156, 56, -879],
    look: [-15, 57, -751], endLook: [-15, 58, -752], fov: 49,
  },
  {
    id: 'kaixuan', len: 4.6,
    from: [386, 82, -613], to: [401, 77, -586],
    look: [178, 68, -395], endLook: [178, 69, -391], fov: 44,
  },
  {
    id: 'wanda', len: 3.7,
    from: [257, 3.6, -362], to: [257, 4.1, -370],
    look: [213, 11, -372], endLook: [213, 11, -378], fov: 47,
  },
  {
    id: 'dennis', len: 3.9,
    from: [195, 4, 428], to: [202, 4.3, 426],
    look: [299, 44, 350], endLook: [298, 44, 349], fov: 55,
  },
  {
    id: 'all',
    len: 3.5,
    from: [1610, 1250, 970],
    to: [1440, 1190, 915],
    look: [5, 14, -14],
    endLook: [5, 16, -16],
    fov: 40,
  },
  {
    id: 'guomaoAerial', len: 4.6,
    from: [313, 99, 372], to: [325, 92, 391],
    look: [190, 11, 510], endLook: [190, 13, 511], fov: 34,
  },
  {
    id: 'guomaoArc', len: 3.9,
    from: [221.7, 3.25, 540], to: [221.1, 3.7, 543],
    look: [207.8, 10.6, 560.8], endLook: [209.4, 11.3, 561], fov: 59,
  },
  {
    id: 'corner',
    len: 5.7,
    from: [231.2, 5.0, 625.5],
    to: [225.8, 4.45, 625.2],
    look: [194, 11.9, 597],
    endLook: [194, 11.4, 597],
    fov: 52,
  },
  {
    id: 'south',
    len: 4.7,
    from: [362, 143, 759],
    to: [331, 115, 733],
    look: [139, 49, 550],
    endLook: [144, 52, 548],
    fov: 38,
  },
];
const filmDuration = shots.reduce((sum, shot) => sum + shot.len, 0);

function frameDistrict(eye, target, aspect, fov, cinematic) {
  const dir = eye.clone().sub(target).normalize();
  if (aspect < 1) {
    const portrait = vec([0.14, 1.18, 1.06]).normalize();
    dir
      .lerp(portrait, THREE.MathUtils.smoothstep(1 - aspect, 0, 0.51))
      .normalize();
  }
  const right = new THREE.Vector3()
    .crossVectors(new THREE.Vector3(0, 1, 0), dir)
    .normalize();
  const up = new THREE.Vector3().crossVectors(dir, right);
  const tanY = Math.tan(THREE.MathUtils.degToRad(fov) * 0.5);
  const xLimit = cinematic ? 0.9 : 0.92;
  const yMin = cinematic
      ? -0.66
      : aspect < 1
        ? -0.52
        : innerHeight < 450
          ? -0.62
          : -0.67,
    yMax = cinematic ? 0.83 : 0.79;
  const anchors = [];
  for (const x of [-375, 375])
    for (const z of [-955, 955])
      for (const y of [-17, 35]) anchors.push(vec([x, y, z]));
  anchors.push(
    vec([135, 185, -696]),
    vec([138, 185, -580]),
    vec([102, 115, 559]),
  );
  const pts = anchors.map((p) => {
    p.sub(target);
    return [p.dot(right), p.dot(up), p.dot(dir)];
  });
  // Solve all four margins simultaneously, including perspective foreshortening at the near edge.
  function bounds(dist) {
    let l = -Infinity,
      r = Infinity,
      b = -Infinity,
      t = Infinity;
    for (const [x, y, z] of pts) {
      const size = (dist - z) * tanY;
      l = Math.max(l, x - xLimit * size * aspect);
      r = Math.min(r, x + xLimit * size * aspect);
      b = Math.max(b, y - yMax * size);
      t = Math.min(t, y - yMin * size);
    }
    return { l, r, b, t };
  }
  let lo = Math.max(...pts.map((p) => p[2])) + 1,
    hi = 10000;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2,
      v = bounds(mid);
    if (v.l <= v.r && v.b <= v.t) hi = mid;
    else lo = mid;
  }
  const dist = hi * 1.025,
    v = bounds(dist);
  target
    .addScaledVector(right, (v.l + v.r) / 2)
    .addScaledVector(up, (v.b + v.t) / 2);
  return target.clone().addScaledVector(dir, dist);
}
function portraitSubject(id, eye, aim, fov, aspect) {
  let xmin, xmax, ymin, ymax, zmin, zmax, base;
  if (id === 'entry') {
    [xmin, xmax, ymin, ymax, zmin, zmax] = [
      200, 222.3, 0.52, 15.8, -741.6, -721,
    ];
    base = vec([212, 7.6, -731]);
  } else if (id === 'bankReflection') {
    [xmin,xmax,ymin,ymax,zmin,zmax]=[298,317,-58.76,59.82,-714,-698];
    base=vec([307.5,1.4,-705.54]);
  } else if (id === 'bank') {
    [xmin, xmax, ymin, ymax, zmin, zmax] = [283.75,344.08,.52,59.82,-724.90,-667.70];
    base=vec([307.5,27,-705.54]);
  } else if (id === 'corner' || (id === 'south' && eye.y < 20)) {
    [xmin, xmax, ymin, ymax, zmin, zmax] = [
      159.2, 218.6, 6.3, 26.1, 600.2, 601.2,
    ];
    const motion =
      id === 'corner' ? 0 : THREE.MathUtils.clamp(eye.x - 225, -4, 4) * 0.42;
    eye = vec([230 + motion, 5.6, 625.7]);
    base = vec([194, 14.5, 600.8]);
  } else if (id === 'south') {
    [xmin, xmax, ymin, ymax, zmin, zmax] = [147, 219.5, 1, 116, 431.2, 601.5];
    base = vec([182, 56, 515]);
    eye = base.clone().add(eye.clone().sub(aim).multiplyScalar(1.16));
  } else if (id === 'north') {
    [xmin, xmax, ymin, ymax, zmin, zmax] = [82, 344.1, .52, 185, -725, -548];
    base = vec([211, 77, -642]);
    eye = base.clone().add(eye.clone().sub(aim).multiplyScalar(1.16));
  } else return null;
  const subject = [];
  for (const x of [xmin, xmax])
    for (const y of [ymin, ymax])
      for (const z of [zmin, zmax]) subject.push(vec([x, y, z]));
  // Bisect the extreme horizontal sightlines while keeping the camera in the available street.
  const forward = base.clone().sub(eye);
  const phi = Math.atan2(forward.x, forward.z);
  const angles = subject.map((p) => {
    const a = Math.atan2(p.x - eye.x, p.z - eye.z) - phi;
    return Math.atan2(Math.sin(a), Math.cos(a));
  });
  const yaw = phi + (Math.min(...angles) + Math.max(...angles)) / 2,
    flat = Math.hypot(forward.x, forward.z);
  aim = vec([
    eye.x + Math.sin(yaw) * flat,
    base.y,
    eye.z + Math.cos(yaw) * flat,
  ]);
  const dir = aim.clone().sub(eye).normalize(),
    right = dir
      .clone()
      .cross(vec([0, 1, 0]))
      .normalize(),
    up = right.clone().cross(dir);
  let tangent = 0;
  for (const pt of subject) {
    const q = pt.clone().sub(eye),
      d = q.dot(dir);
    tangent = Math.max(
      tangent,
      Math.abs(q.dot(right)) / (d * 0.89 * aspect),
      q.dot(up) / (d * 0.78),
      -q.dot(up) / (d * 0.57),
    );
  }
  return {
    eye,
    aim,
    fov: THREE.MathUtils.clamp(
      THREE.MathUtils.radToDeg(2 * Math.atan(tangent * 1.025)),
      34,
      136,
    ),
  };
}
function pose(id, eye, aim, fov, cinematic) {
  // Pulling a curbside camera back along its ray hits the facing block
  // or the ground. Widen the lens and keep the eye in the open street.
  const aspect = innerWidth / innerHeight;
  if (['kaixuan', 'shixi', 'shixiStreet', 'skyline', 'wanda', 'guomaoAerial', 'guomaoArc', 'dennis'].includes(id)) {
    const k = 1 - THREE.MathUtils.smoothstep(aspect, .49, 1.38);
    const pad = id === 'guomaoAerial' || id === 'skyline' ? 36 : id === 'dennis' ? 9 : 22;
    return { eye, aim, fov: fov + pad * k };
  }
  if (id === 'streetCorner' || id === 'dongfeng' || id === 'guanhutun' || id === 'guomaoEast') {
    const k = 1 - THREE.MathUtils.smoothstep(aspect, 0.54, 1.25);
    if (id === 'streetCorner') return { eye, aim: aim.lerp(vec([213, 17, -730.1]), k), fov: fov + 6 * k };
    if (id === 'guomaoEast') return { eye, aim: aim.lerp(vec([199, 33, 515]), k), fov: fov + 29 * k };
    const fit = THREE.MathUtils.radToDeg(2 * Math.atan(0.45 / aspect));
    return { eye, aim, fov: THREE.MathUtils.clamp(fit, fov, 98) };
  }
  if (aspect < 0.86 && id !== 'all') {
    const portrait = portraitSubject(
      id,
      eye,
      aim,
      fov,
      innerWidth / innerHeight,
    );
    if (portrait) return portrait;
  }
  // The landscape hero view spans the two landmarks with the avenue receding towards the horizon.
  if(id==='all' && !cinematic && innerWidth/innerHeight>=1.5){
    const pad=Math.max(1,(16/9)/(innerWidth/innerHeight));
    return {eye:aim.clone().addScaledVector(eye.clone().sub(aim),pad),aim,fov};
  }
  if (id === 'all')
    return {
      eye: frameDistrict(eye, aim, innerWidth / innerHeight, fov, cinematic),
      aim,
      fov,
    };
  const narrow = THREE.MathUtils.smoothstep(
    1.25 - innerWidth / innerHeight,
    0,
    0.85,
  );
  if (id === 'bank' || id === 'bankReflection' || id === 'corner' || (id === 'south' && eye.y < 19))
    return { eye, aim, fov: Math.min(99, fov + narrow * 14) };
  const factor = 1 + narrow * (id === 'entry' ? 0.4 : 0.67);
  return {
    eye: aim.clone().add(eye.clone().sub(aim).multiplyScalar(factor)),
    aim,
    fov,
  };
}
function filmPose(time) {
  let local = THREE.MathUtils.clamp(time, 0, filmDuration);
  let shot = shots[shots.length - 1];
  for (const candidate of shots) {
    shot = candidate;
    if (local < candidate.len || candidate === shots.at(-1)) break;
    local -= candidate.len;
  }
  const u = Math.min(local / shot.len, 1);
  const t = u * 0.56 + THREE.MathUtils.smoothstep(u, 0, 1) * 0.44;
  return {
    id: shot.id,
    ...pose(
      shot.id,
      vec(shot.from).lerp(vec(shot.to), t),
      vec(shot.look).lerp(vec(shot.endLook), t),
      shot.fov,
      true,
    ),
  };
}

export { viewports, pose, filmPose, filmDuration };
