import * as THREE from 'three'

// Mirrors blender/export.py's PBR subset. Only the restaurant uses this path.
// The district and the editable GLB retain their usual loaders.
export function makeMaterials(data, renderer, shader) {
  const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
  const textures = data.textures.map(() => {
    const map = new THREE.Texture()
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.flipY = false
    map.anisotropy = maxAnisotropy
    return map
  })
  const materials = data.materials.map((def) => {
    const pbr = def.pbrMetallicRoughness
    const mat = new THREE.MeshStandardMaterial()
    mat.name = def.name
    mat.userData = def.extras || {}
    mat.color.fromArray(pbr.baseColorFactor).multiplyScalar(mat.userData.gain || 1)
    mat.roughness = pbr.roughnessFactor
    mat.metalness = pbr.metallicFactor
    mat.vertexColors = true
    if (def.doubleSided) mat.side = THREE.DoubleSide
    if (pbr.baseColorTexture) {
      mat.map = textures[pbr.baseColorTexture.index]
      if (mat.userData.bump > 0) {
        mat.bumpMap = mat.map
        mat.bumpScale = Math.min(0.001, mat.userData.bump * 0.37)
      }
    }
    if (def.emissiveFactor) mat.emissive.fromArray(def.emissiveFactor)
    if (def.emissiveTexture) mat.emissiveMap = textures[def.emissiveTexture.index]
    mat.emissiveIntensity = def.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1
    if (def.alphaMode === 'BLEND') {
      mat.transparent = true
      mat.depthWrite = false
      mat.forceSinglePass = true
      mat.opacity = 0.114
    }
    mat.onBeforeCompile = shader
    return mat
  })
  async function bindImages(images) {
    await Promise.all(
      textures.map(async (map, i) => {
        const image = images[data.textures[i].source]
        if (typeof image.arrayBuffer === 'function') {
          const url = URL.createObjectURL(image)
          try {
            map.image = await new THREE.ImageLoader().loadAsync(url)
          } finally {
            URL.revokeObjectURL(url)
          }
        } else map.image = image
        map.needsUpdate = true
      }),
    )
  }
  return { materials, bindImages }
}
