import * as THREE from 'three'

// Each local plume is anchored to a bowl. It rises and diffuses in world space,
// then faces the camera about its vertical axis (no screen-space overlay).
export function steam(scene, camera, tables, service) {
  const uniforms = { time: { value: 0 } }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      varying vec2 tc;
      void main(){
        tc=uv;
        vec4 origin=modelViewMatrix*vec4(0.,0.,0.,1.);
        vec3 up=(modelViewMatrix*vec4(0.,1.,0.,0.)).xyz;
        origin.xyz+=vec3(position.x,0.,0.)+up*position.y;
        gl_Position=projectionMatrix*origin;
      }
    `,
    fragmentShader: `
      varying vec2 tc;
      uniform float time;
      void main(){
        float y=clamp(tc.y,0.,1.), opacity=0.;
        for(int k=0;k<3;k++){
          float a=float(k)*2.17,t=time*.83+a;
          float x=.51+.094*sin(a)+.087*sin(6.*y-t)+.058*y*sin(12.*y-2.*t);
          float d=(tc.x-x)/(.036+.123*y);
          float w=.45+.54*sin(t*2.-4.*y);
          opacity+=exp(-d*d)*w*w;
        }
        opacity*=smoothstep(0.,.23,y)*pow(1.-y,1.61);
        gl_FragColor=vec4(vec3(2.1,1.87,1.63),opacity*.132);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const small = new THREE.PlaneGeometry(0.207, 0.238).translate(0, 0.119, 0)
  const full = new THREE.PlaneGeometry(0.241, 0.282).translate(0, 0.141, 0)
  const plumes = []
  function add(x, y, height, large = false, no = null) {
    const mesh = new THREE.Mesh(large ? full : small, mat)
    mesh.position.set(x, height, -y)
    mesh.renderOrder = 3
    mesh.userData.no = no
    plumes.push(mesh)
    scene.add(mesh)
  }
  for (const n of tables.keys()) {
    const t = tables.get(n)
    for (const s of [-1, 1])
      add(t.x + s * (t.width / 2 - 0.195), t.y + (t.seats === 4 ? -0.367 : 0) - s * 0.02, 0.87, false, n)
  }
  for (const x of [-0.62, 0.18, 0.49]) add(x, 7.01, 1.243, true)
  for (const x of [-2.44, -1.68]) add(x, 7.09, x < -2 ? 1.484 : 1.391, true)
  return (time, pose, allowed) => {
    uniforms.time.value = time
    let animate = false
    for (const mesh of plumes) {
      const d = mesh.position.distanceTo(camera.position)
      const no = mesh.userData.no
      mesh.visible = allowed && d < 5.2 && (!no || no === '03' || service.table === no)
      if (mesh.visible && d < 4.4) animate = true
    }
    return allowed && animate && pose[1] > -0.13
  }
}
