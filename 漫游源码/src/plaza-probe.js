// Capture what a glossy surface sees at the entrance and Guomao street corner. Reflected shop lights
// and LED panels are prefiltered once; the moving camera samples the resulting reflection without a second draw.
const FAR_OR_FRINGE_RE = /^(?:远城区|研究区外|范围外)/;

function bakePointProbe(T, renderer, scene, subjects, position, extraHidden, pmremGenerator) {
  if (renderer.getContext?.()?.isContextLost?.()) return null;
  const raw = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: false });
  const camera = new T.CubeCamera(0.22, 450, raw);
  camera.position.set(position[0], position[1], position[2]);
  const hiddenList = [];
  for (const o of subjects) {
    if (o.visible) hiddenList.push(o);
  }
  for (const o of extraHidden) {
    if (o.visible && !subjects.includes(o)) hiddenList.push(o);
  }
  const prevShadows = renderer.shadowMap.enabled;
  const ownBaker = !pmremGenerator;
  let filtered = null, baker;
  try {
    renderer.shadowMap.enabled = false;
    for (const o of hiddenList) o.visible = false;
    camera.update(renderer, scene);
    if (!renderer.getContext?.()?.isContextLost?.()) {
      baker = pmremGenerator ?? new T.PMREMGenerator(renderer);
      filtered = baker.fromCubemap(raw.texture);
    }
  } finally {
    for (const o of hiddenList) o.visible = true;
    renderer.shadowMap.enabled = prevShadows;
    const lost = renderer.getContext?.()?.isContextLost?.();
    if (!lost && ownBaker) baker?.dispose();
    if (!lost) raw.dispose();
  }
  return filtered;
}

export function prepareEntranceProbes(scene) {
  const subjects = [], materials = new Set();
  const guomaoSubjects = [], guomaoMaterials = new Set();
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const slots = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const finish of slots) {
      if (!finish?.isMeshPhysicalMaterial) continue;
      const name = finish.name || '';
      if (/入口艺术.*(绯红烤漆|暗红内折)/.test(name)) {
        subjects.push(mesh);
        materials.add(finish);
      } else if (/正弘深化.*(防反橱窗玻璃|展车墨蓝玻璃)/.test(name)) {
        materials.add(finish);
      } else if (/Colab · 国贸街角雕塑/.test(name)) {
        guomaoSubjects.push(mesh);
        guomaoMaterials.add(finish);
      }
    }
  });
  for (const finish of guomaoMaterials) {
    finish.userData.guomaoProbe = true;
    finish.envMapIntensity = 0.92;
  }
  for (const finish of materials) {
    finish.userData.entranceProbe = true;
    finish.envMapIntensity = /(绯红|暗红)/.test(finish.name) ? 0.82 : 0.69;
  }
  return { subjects, materials, guomaoSubjects, guomaoMaterials };
}

export function createEntranceProbeStepper(T, renderer, scene, { pmremGenerator = null } = {}) {
  const { subjects, materials, guomaoSubjects, guomaoMaterials } = prepareEntranceProbes(scene);
  const extraHidden = [];
  scene.traverse((o) => {
    if (o.userData?.detailTier === 'micro' || FAR_OR_FRINGE_RE.test(o.name || '')) {
      extraHidden.push(o);
    }
  });

  let guomaoFiltered = null;
  let guomaoDone = false;
  function bakeGuomao() {
    if (guomaoDone) return guomaoFiltered;
    guomaoDone = true;
    if (renderer.getContext?.()?.isContextLost?.() || !guomaoSubjects.length) return null;
    guomaoFiltered = bakePointProbe(T, renderer, scene, guomaoSubjects, [212.0, 2.5, 612.0], extraHidden, pmremGenerator);
    if (guomaoFiltered) {
      for (const finish of guomaoMaterials) {
        finish.userData.guomaoProbe = true;
        finish.envMapIntensity = 0.92;
      }
    }
    return guomaoFiltered;
  }

  let filtered = null;
  let entranceDone = false;
  function bakeEntrance() {
    if (entranceDone) return filtered;
    entranceDone = true;
    if (renderer.getContext?.()?.isContextLost?.() || !subjects.length) return null;
    filtered = bakePointProbe(T, renderer, scene, subjects, [218.6, 4.8, -737.6], extraHidden, pmremGenerator);
    if (filtered) {
      for (const finish of materials) {
        finish.userData.entranceProbe = true;
        finish.envMapIntensity = /(绯红|暗红)/.test(finish.name) ? 0.82 : 0.69;
      }
    }
    return filtered;
  }

  function finish() {
    return { entrance: bakeEntrance(), guomao: bakeGuomao() };
  }

  return { bakeGuomao, bakeEntrance, finish };
}

export function captureEntrance(T, renderer, scene, { pmremGenerator = null } = {}) {
  if (renderer.getContext?.()?.isContextLost?.()) return { entrance: null, guomao: null };
  return createEntranceProbeStepper(T, renderer, scene, { pmremGenerator }).finish();
}
