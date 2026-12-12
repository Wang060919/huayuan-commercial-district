import * as THREE from 'three'

// A continuation of the district's wayfinding layer, only while following
// a live reservation. The ribbon is measured in metres and depth-tested.
export function makeDirections(scene) {
  const root = new THREE.Group()
  scene.add(root)
  const clock = { value: 0 }
  const trail = new THREE.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 path;
      void main(){
        path=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float clock;
      varying vec2 path;
      void main(){
        float x=abs(path.x),s=path.y;
        float cycle=abs(fract(s/.642+.36*x-clock*.56)-.5);
        float line=1.-smoothstep(.048,.075+fwidth(cycle),cycle);
        float head=line*(1.-smoothstep(.62,.68,x));
        float pulse=.74+.26*cos(s*2.2-clock*3.24);
        float a=.46*pow(max(0.,1.-x*x),1.7)+.82*head;
        vec3 color=mix(vec3(.012,.58,.51),vec3(.75,2.68,2.24),head);
        gl_FragColor=vec4(color,min(1.,a*pulse)*smoothstep(0.,.16,s));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.121, 0.129, 52),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.35, 2.42, 1.7),
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.visible = false
  root.add(ring)
  let path = null
  function clear() {
    if (path) {
      root.remove(path)
      path.geometry.dispose()
      path = null
    }
    ring.visible = false
    root.visible = false
  }
  function follow(points) {
    clear()
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], 0.023, -p[1])))
    const length = curve.getLength(),
      count = Math.ceil(length / 0.069)
    const positions = [],
      uv = [],
      index = []
    for (let j = 0; j <= count; j++) {
      const v = j / count,
        p = curve.getPointAt(v),
        d = curve.getTangentAt(v)
      for (const sign of [-1, 1]) {
        const k = 0.258 * sign
        positions.push(p.x + k * d.z, p.y, p.z - k * d.x)
        uv.push(sign, length * v)
      }
      if (j > 0) {
        const n = 2 * j
        index.push(n - 2, n - 1, n, n, n - 1, n + 1)
      }
    }
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geom.setIndex(index)
    path = new THREE.Mesh(geom, trail)
    root.add(path)
    root.visible = true
  }
  function entrance() {
    follow([
      [-6.94, -7.23],
      [-3.58, -5.28],
      [-0.47, -3.15],
      [-0.04, -1.79],
      [0, 0.239],
      [0.85, 1.096],
      [1.31, 1.064],
    ])
  }
  function seat(t) {
    const sign = Math.sign(t.x)
    follow([
      [0.609, 1.148],
      [0.16, 1.768],
      [0.188 * sign, t.y - 0.432],
      [1.023 * sign, t.y],
      [2.011 * sign, t.y],
    ])
    ring.position.set(t.x, 0.788, -t.y + t.depth * 0.5 - 0.129)
    ring.visible = true
  }
  function update(t) {
    if (!root.visible) return
    clock.value = t
    ring.scale.setScalar(1 + 0.093 * Math.sin(t * 4.94))
  }
  clear()
  return { clear, entrance, seat, update }
}
