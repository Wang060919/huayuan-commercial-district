/**
 * Runtime activation for Colab-upgraded assets (V2 high-density GI lightmaps,
 * non-crushing AO, blended media walls, and Guomao hero sculpture warm uplighting).
 * If the loaded GLB is the original un-upgraded scene (no Colab_GI_Carrier node), this is a clean no-op.
 */
export function applyColabUpgrade(THREE, asset, scene) {
  const root = asset.scene || asset;
  let carrier = null;
  root.traverse((o) => {
    if (o.isMesh && o.name === 'Colab_GI_Carrier') carrier = o;
  });
  if (!carrier) {
    const noop = () => {};
    noop.track = () => {};
    return noop;
  }

  const baseGiMaps = new Map();
  for (const mat of [carrier.material].flat()) {
    const match = mat?.name?.match(/ColabGI_(bank|zhenghong|guomao)/);
    if (match && mat.map) {
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.flipY = false;
      mat.map.needsUpdate = true;
      baseGiMaps.set(match[1], mat.map);
    }
  }
  carrier.visible = false;
  if (carrier.parent) carrier.parent.remove(carrier);

  const channelClones = new Map();
  function getGiForChannel(grp, channel) {
    const base = baseGiMaps.get(grp);
    if (!base) return null;
    if ((base.channel ?? 0) === channel) return base;
    const key = `${grp}:${channel}`;
    if (!channelClones.has(key)) {
      const tex = base.clone();
      tex.channel = channel;
      tex.needsUpdate = true;
      channelClones.set(key, tex);
    }
    return channelClones.get(key);
  }

  const tracked = [];
  const seenMaterials = new Set();
  let hasGuomaoHero = false;

  root.traverse((o) => {
    if (!o.isMesh) return;
    const grp = o.userData?.colab_atlas;
    for (const material of [o.material].flat()) {
      if (!material?.isMeshStandardMaterial) continue;
      if (material.name?.includes('Colab · 国贸街角雕塑')) {
        hasGuomaoHero = true;
        material.color.setHex(0xc88d3e);
        if (material.isMeshPhysicalMaterial) {
          material.clearcoat = 0.14;
          material.clearcoatRoughness = 0.22;
        }
        material.metalness = 0.86;
        material.roughness = 0.26;
        material.envMapIntensity = 0.92;
        material.needsUpdate = true;
      }
      if (!grp || !material.aoMap || seenMaterials.has(material)) continue;
      const giTex = getGiForChannel(grp, material.aoMap.channel ?? 0);
      if (!giTex) continue;
      seenMaterials.add(material);
      material.lightMap = giTex;
      material.aoMapIntensity = grp === 'bank' ? 0.62 : 0.56;
      material.lightMapIntensity = grp === 'bank' ? 0.92 : 1.12;
      material.needsUpdate = true;
      tracked.push({ material, grp });
    }
  });

  const guomaoLights = [];
  if (scene && hasGuomaoHero) {
    for (const [lx, ly, lz] of [
      [214.2, 1.45, 614.2],
      [209.8, 1.45, 609.8],
    ]) {
      const light = new THREE.PointLight(0xffcf8c, 1.8, 10.5, 1.8);
      light.position.set(lx, ly, lz);
      scene.add(light);
      guomaoLights.push(light);
    }
  }

  let lastNight = -1;
  function updateColabGI(night) {
    if (night === lastNight) return;
    lastNight = night;
    for (let i = 0; i < tracked.length; i++) {
      const { material, grp } = tracked[i];
      material.lightMapIntensity = (grp === 'bank' ? 0.92 : 1.12) * night;
    }
    for (let i = 0; i < guomaoLights.length; i++) {
      guomaoLights[i].intensity = 0.45 + 1.65 * night;
    }
  }
  updateColabGI.track = (material, grp) => {
    if (material && grp) tracked.push({ material, grp });
  };
  return updateColabGI;
}
