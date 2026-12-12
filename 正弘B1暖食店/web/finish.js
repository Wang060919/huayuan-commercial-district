import * as THREE from 'three'

// Short-range, view-space contact shadows complement the diffuse and probe caches.
// Resolve the antialiased HDR target once and use its mip chain for the paper lamps.
export function finish(renderer, scene, camera) {
  const strong =
    renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('OES_texture_float_linear')
  if (!strong) {
    if (scene.environment) renderer.compile(scene, camera)
    return () => renderer.render(scene, camera)
  }
  const target = new THREE.WebGLRenderTarget(8, 8, {
    samples: Math.min(4, renderer.capabilities.maxSamples),
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType),
  })
  const size = new THREE.Vector2()
  const scale = new THREE.Vector2()
  const uniforms = {
    source: { value: target.texture },
    zMap: { value: target.depthTexture },
    res: { value: size },
    tangent: { value: scale },
    planes: { value: new THREE.Vector2(camera.near, camera.far) },
  }
  const surface = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 tc;
      void main(){tc=uv; gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: `
      uniform sampler2D source,zMap;
      uniform vec2 res,tangent,planes;
      varying vec2 tc;
      vec3 surfaceAt(vec2 uv) {
        float d=texture2D(zMap,uv).r;
        float z=planes.x*planes.y/(planes.y+d*(planes.x-planes.y));
        return vec3((uv*2.0-1.)*tangent,-1.)*z;
      }
      float occlusion() {
        vec3 p=surfaceAt(tc);
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        float radius=clamp(.077*res.y/(-2.*p.z*tangent.y),5.,69.);
        float rnd=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
        float a=rnd*6.283185;
        vec2 dir=vec2(cos(a),sin(a));
        float occ=0.;
        for(int i=0;i<16;i++){
          float t=(float(i)+.56)*.0625;
          vec2 uv=tc+round(dir*(1.+radius*t*t))/res;
          vec3 diff=surfaceAt(uv)-p;
          float dist=max(length(diff),.0001);
          float horizon=max(0.,dot(n,diff)/dist-.082);
          occ+=horizon*(1.-smoothstep(.018,.126,dist));
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        return clamp(1.-occ*.164,.52,1.);
      }
      vec3 glow(float lod) {
        vec3 m=textureLod(source,tc,lod).rgb;
        return max(m-vec3(1.05),0.);
      }
      void main(){
        vec3 c=texture2D(source,tc).rgb;
        float ao=occlusion();
        c*=mix(ao,1.,.52*smoothstep(1.7,4.,max(c.r,max(c.g,c.b))));
        c+=.047*glow(2.5)+.046*glow(4.25)+.062*glow(5.75);
        float rad=dot(tc-.5,tc-.5);
        c*=1.03-.306*rad;
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
        #include <tonemapping_fragment>
        c=gl_FragColor.rgb;
        c=pow(max(c,vec3(0.)),vec3(1.143))*1.068;
        c=mix(vec3(dot(c,vec3(.23,.67,.1))),c,1.087);
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), surface)
  quad.frustumCulled = false
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  renderer.info.autoReset = false
  // Kick off the material and post-process programs while the worker
  // prepares the actual vertex buffers. Compile against the HDR target.
  if (scene.environment) {
    renderer.setRenderTarget(target)
    renderer.compile(scene, camera)
    renderer.setRenderTarget(null)
    renderer.compile(quad, flat)
  }
  return () => {
    renderer.info.reset()
    renderer.getDrawingBufferSize(size)
    if (size.x !== target.width || size.y !== target.height) target.setSize(size.x, size.y)
    scale.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(quad, flat)
  }
}
