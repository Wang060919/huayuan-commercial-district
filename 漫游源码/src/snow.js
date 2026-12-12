import * as T from 'three';

// Two overlapping volumes, in metres. Seeds stay fixed in world space while
// the volume follows the camera. Only the clock and intensity change per frame.
export function createSnowfall(scene, { coverMap, coverRect, coverDepth }, clock, night) {
  const amount = { value: 0 };
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  const count = 16400;
  const seeds = new Float32Array(count * 4);
  let seed = 33202;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; ++i) {
    seeds.set([random(), random(), random(), random() + (i < 4800 ? 0 : 1)], 4 * i);
  }
  geometry.setAttribute('flake', new T.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const material = new T.ShaderMaterial({
    uniforms: { amount, clock, night, coverMap, coverRect, coverDepth },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 flake;
      uniform float clock, night, amount;
      uniform sampler2D coverMap;
      uniform vec4 coverRect;
      uniform vec3 coverDepth;
      varying vec2 local;
      varying vec4 light;
      varying float softness;
      void main() {
        float farLayer = floor(flake.w);
        float r = fract(flake.w);
        float phase = flake.x * 47. + flake.z * 19.;
        vec3 box = mix(vec3(28., 24., 28.), vec3(92., 68., 92.), farLayer);
        float speed = .60 + r * .85;
        vec3 path = flake.xyz * box + clock * vec3(.53 + .16*r, -speed, .19 - .11*r);
        // A common gust carries the field. Smaller eddies and tumbling vary
        // the speed, lateral displacement and apparent area of each flake.
        path.x += 1.14*sin(.58*clock) + .36*sin(clock*1.32+phase);
        path.z += .63*cos(.74*clock) + .23*cos(clock*1.72+phase);
        path.y += .115*sin(clock*1.37+phase);
        vec3 offset = mod(path - cameraPosition + box*.5, box) - box*.5;
        vec3 world = cameraPosition + offset;
        vec4 eye = viewMatrix * vec4(world, 1.);
        float depth = max(.01, -eye.z);
        vec3 edge = abs(offset) / (box*.5);
        float fade = 1.-smoothstep(.76,1.,max(edge.x,max(edge.y,edge.z)));
        fade *= smoothstep(.4,1.85,depth) * smoothstep(.53,.93,world.y);
        fade *= mix(1.,smoothstep(6.,15.,depth),farLayer);
        if (coverDepth.z>.5 && fade>0.) {
          vec2 p = vec2(world.x-coverRect.x,coverRect.y-world.z)*coverRect.zw;
          if(all(greaterThan(p,vec2(0.))) && all(lessThan(p,vec2(1.)))) {
            float roof = coverDepth.x - texture2D(coverMap,p).r*coverDepth.y;
            fade *= smoothstep(roof-.08,roof+.16,world.y);
          }
        }
        float flutter = sin(phase+clock*(2.+2.*r));
        float focus = 1.-smoothstep(1.,5.,depth);
        float diameter = (.021+.060*r*r+.0018*depth) * (.88+.12*flutter) + focus*.029;
        float angle = phase + clock*(.48+r);
        vec2 axis = vec2(cos(angle),sin(angle));
        vec2 sprite = position.xy * vec2(1.,.75+.20*flutter);
        eye.xy += mat2(axis,vec2(-axis.y,axis.x)) * sprite * diameter;
        gl_Position = projectionMatrix*eye;
        local = uv*2.-1.;
        softness = .30+.56*focus+.18*farLayer;
        float shop = exp(-length((world.xz-vec2(211.,-735.))*vec2(.039,.064))-.064*abs(world.y-8.));
        float plaza = exp(-length((world.xz-vec2(201.,598.))*vec2(.034,.065))-.071*abs(world.y-7.));
        float lamp = max(shop,plaza);
        vec3 snow = mix(vec3(.72,.86,1.16),vec3(1.85,1.45,1.12),lamp);
        light.rgb = mix(vec3(1.65,1.82,2.),snow,min(night,1.));
        light.a = amount * fade * (.47+.4*r) * (1.-.41*farLayer) * (1.-.55*focus);
      }`,
    fragmentShader: `
      varying vec2 local;
      varying vec4 light;
      varying float softness;
      void main() {
        vec2 p = local;
        p.x += .066*sin(11.*local.y+local.x);
        p.y += .059*sin(9.*local.x-local.y);
        float d = mix(length(p),length(local),softness);
        float edge = 1.-smoothstep(.73-softness,1.,d);
        gl_FragColor = vec4(light.rgb, light.a*edge);
      }`,
  });
  const flakes = new T.Mesh(geometry, material);
  flakes.frustumCulled = false;
  flakes.name = '降雪 · 近景与远景飘雪';
  flakes.renderOrder = 5003;
  flakes.visible = false;
  scene.add(flakes);
  return {
    update(value) {
      amount.value = value;
      flakes.visible = value > .001;
    },
    get count() { return flakes.visible ? count : 0; },
  };
}

// Roofs, tree crowns and ledges receive a dusting on sky-facing surfaces.
// The depth atlas is shared with precipitation, so indoor floors stay clear.
export function bindSnowCaps(shader, cover) {
  shader.uniforms.capHeightMap = cover.coverMap;
  shader.uniforms.capRect = cover.coverRect;
  shader.uniforms.capDepth = cover.coverDepth;
  shader.fragmentShader = `
    uniform sampler2D capHeightMap;
    uniform vec4 capRect;
    uniform vec3 capDepth;
  ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
    #if defined(USE_FOG)
    if(uCitySnow>.001) {
      vec3 snowPoint = cameraPosition + twinAirRay;
      float slope = inverseTransformDirection(normal,viewMatrix).y;
      float coat = smoothstep(.40,.88,slope);
      if (coat>.001 && capDepth.z>.5) {
        vec2 capUV=vec2(snowPoint.x-capRect.x,capRect.y-snowPoint.z)*capRect.zw;
        if(all(greaterThan(capUV,vec2(0.))) && all(lessThan(capUV,vec2(1.)))) {
          float capY=capDepth.x-texture2D(capHeightMap,capUV).r*capDepth.y;
          coat*=1.-smoothstep(.25,1.,capY-snowPoint.y);
        }
      }
      float driftShade=.83+(1.-smoothstep(90.,430.,length(twinAirRay)))*
        (.11*sin(dot(snowPoint.xz,vec2(.31,.69)))+.06*cos(snowPoint.x*2.2));
      float bounce=min(.26,dot(outgoingLight,vec3(.19,.56,.25))*.47);
      vec3 powder=uSnowLight*(.82+bounce)+min(outgoingLight,vec3(1.))*.18;
      outgoingLight=mix(outgoingLight,powder,coat*driftShade*uCitySnow*.89);
    }
    #endif
    #include <opaque_fragment>`);
}
