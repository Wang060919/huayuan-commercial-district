import * as THREE from 'three'

// Use the same 256px half-float faces and roughness levels as the Three.js
// PMREM generated from the furnished room. No image resampling or 8-bit LDR.
export function reflection(renderer, scene, baked) {
  if (!baked) {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const probe = pmrem.fromScene(scene, 0, 0.05, 65, {
      size: 256,
      position: new THREE.Vector3(0.1, 1.44, -3.2),
    })
    if (__S03_CAPTURE__) window.captureProbe = { renderer, probe, half: THREE.DataUtils.toHalfFloat }
    pmrem.dispose()
    return { map: probe.texture }
  }
  let offset = 0
  const images = []
  for (let face = 0; face < 6; face++) {
    const mipmaps = []
    for (let size = 256; size >= 8; size >>= 1) {
      mipmaps.push({ width: size, height: size, offset })
      offset += size * size * 8
    }
    images.push({ width: 256, height: 256, mipmaps })
  }
  // CompressedCubeTexture also accepts uncompressed RGBA with supplied mips.
  const map = new THREE.CompressedCubeTexture(images, THREE.RGBAFormat, THREE.HalfFloatType)
  map.colorSpace = THREE.LinearSRGBColorSpace
  map.isPMREMTexture = true
  function bind(pixels) {
    if (offset !== pixels.byteLength) throw new Error('店铺反射数据长度不匹配')
    for (const face of images)
      for (const mip of face.mipmaps) {
        mip.data = new Uint16Array(pixels, mip.offset, mip.width * mip.height * 4)
      }
    map.needsUpdate = true
  }
  return { map, bind }
}
