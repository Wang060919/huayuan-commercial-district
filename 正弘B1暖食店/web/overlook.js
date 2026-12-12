import * as THREE from 'three'

// The seat selector uses the same meshes and anchors as the eye-level view.
// Only the ceiling, entry and corridor are hidden. No second furniture layout.
export function overlook(room) {
  const { scene, camera, outside, tables } = room
  const center = new THREE.Vector3(0, 1.43, -4.55)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 220),
    new THREE.ShaderMaterial({
      vertexShader: `
      varying vec2 p;
      void main() {p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
      fragmentShader: `
      varying vec2 p;
      void main(){
        float d=length(max(abs(p-vec2(-.16,.13))-vec2(4.76,4.65),vec2(0.)));
        float shadow=1.-.53*exp(-1.68*d)-.26*exp(-5.1*d);
        vec3 base=mix(vec3(.58,.46,.32),vec3(.29,.214,.151),smoothstep(2.,19.,length(p-vec2(-3.,.0))));
        gl_FragColor=vec4(base*shadow,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    }),
  )
  ground.position.set(0, -0.354, -4.696)
  ground.rotation.x = -Math.PI / 2
  const sun = new THREE.DirectionalLight(0xfff2df, 1.15)
  sun.position.set(5.5, 14, 3.15)
  const group = new THREE.Group()
  group.add(sun, ground)
  group.visible = false
  scene.add(group)
  let yaw = 0.205,
    angle = 0.832
  function set(active) {
    group.visible = active
    outside.visible = !active
    document.body.classList.toggle('overhead', active)
  }
  function rotate(dx, dy) {
    yaw = THREE.MathUtils.clamp(yaw - dx * 0.0045, -0.83, 0.83)
    angle = THREE.MathUtils.clamp(angle + dy * 0.003, 0.622, 1.418)
  }
  function draw(angles) {
    if (angles) {
      yaw = angles[0]
      angle = angles[1]
    }
    const co = Math.cos(angle),
      si = Math.sin(angle)
    const distance = 29
    camera.position
      .set(Math.sin(yaw) * co, si, Math.cos(yaw) * co)
      .multiplyScalar(distance)
      .add(center)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const r = new THREE.Vector3()
    let tan = 0
    const vx = 1 - Math.min(0.22, 42 / innerWidth)
    const vy = 1 - Math.min(0.383, (innerWidth < 681 ? 243 : 170) / innerHeight)
    for (const x of [-4.966, 4.966])
      for (const y of [-0.355, 3.598])
        for (const z of [-9.754, 0.235]) {
          r.set(x, y, z).applyMatrix4(camera.matrixWorldInverse)
          tan = Math.max(tan, Math.abs(r.y / r.z) / vy, Math.abs(r.x / r.z) / camera.aspect / vx)
        }
    camera.fov = (2 * Math.atan(tan) * 180) / Math.PI
    camera.updateProjectionMatrix()
    for (const t of tables.values()) {
      const b = document.querySelector('#plan [data-no="' + t.no + '"]')
      if (!b) continue
      r.set(t.x, 1.034, -t.y).project(camera)
      b.style.left = (r.x + 1) * 50 + '%'
      b.style.top = (1 - r.y) * 50 + '%'
    }
    room.draw()
  }
  return {
    set,
    rotate,
    draw,
    get active() {
      return group.visible
    },
  }
}
