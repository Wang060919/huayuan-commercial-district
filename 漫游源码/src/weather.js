import * as T from 'three';
import { createSnowfall } from './snow.js';

// Only the seeds are uploaded. Wind, fall and camera-relative wrapping run on the GPU.
const COVER_LAYER = 29;
export function createWeather(scene, washers, cover) {
  const rain = {value:0}, night = {value:1}, clock = {value:0};
  // Top-down roof height map: drops below a roof/arcade/canopy are hidden (filled by setCoverage).
  const {coverMap, coverRect, coverDepth} = cover ?? {coverMap:{value:null}, coverRect:{value:new T.Vector4()}, coverDepth:{value:new T.Vector3()}};
  const snowfall = createSnowfall(scene, {coverMap, coverRect, coverDepth}, clock, night);
  const streak = new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true, toneMapped:false,
    uniforms:{rain,night,clock,coverMap,coverRect,coverDepth},
    vertexShader:`
      uniform float night,clock;
      uniform sampler2D coverMap; uniform vec4 coverRect; uniform vec3 coverDepth;
      varying float alpha; varying vec3 tint; varying vec2 streakUV;
      void main(){
        vec3 seed=instanceMatrix[3].xyz;
        vec3 box=vec3(52.,32.,52.);
        vec3 velocity=vec3(1.35,-18.,.67)*(.85+.32*fract(seed.x*.731));
        vec3 offset=mod(seed+clock*velocity-cameraPosition+box*.5,box)-box*.5;
        vec3 world=cameraPosition+offset;
        vec4 eye=viewMatrix*vec4(world,1.);
        vec3 fall=mat3(viewMatrix)*normalize(velocity);
        vec2 width=normalize(vec2(-fall.y,fall.x)+vec2(.00001));
        eye.xyz+=fall*position.y*(.26+.36*fract(seed.z))*min(1.,max(-eye.z,0.)*.14);
        eye.xy+=width*position.x*(.014+.00048*max(-eye.z,0.));
        gl_Position=projectionMatrix*eye;
        vec3 edge=abs(offset)/(box*.5);
        alpha=(1.-smoothstep(.80,1.,max(edge.x,max(edge.y,edge.z))))*smoothstep(.2,2.,-eye.z)*smoothstep(.55,1.65,world.y);
        if(coverDepth.z>.5){
          vec2 cuv=vec2((world.x-coverRect.x)*coverRect.z,(coverRect.y-world.z)*coverRect.w);
          if(cuv.x>0.&&cuv.y>0.&&cuv.x<1.&&cuv.y<1.){
            float roof=coverDepth.x-texture2D(coverMap,cuv).r*coverDepth.y;
            alpha*=smoothstep(roof-.55,roof-.15,world.y);
          }
        }
        float centre=250.8+max(0.,world.z-274.)*.014+max(0.,world.z-453.)*.071-max(0.,world.z-831.)*.058;
        float street=exp(-abs(abs(world.x-centre)-7.)*.067)*exp(-abs(world.y-10.)*.075);
        vec2 north=(world.xz-vec2(219.,-674.))/vec2(23.,66.);
        vec2 south=(world.xz-vec2(188.,598.))/vec2(49.,22.);
        float shop=exp(-min(dot(north,north),dot(south,south)))*exp(-abs(world.y-12.)*.057);
        vec3 city=mix(vec3(.24,.34,.55),vec3(1.5,.90,.47),clamp(street+.85*shop,0.,1.));
        tint=mix(vec3(1.43,1.54,1.65),city,min(night,1.)); streakUV=uv;
      }`,
    fragmentShader:`uniform float rain;varying float alpha;varying vec3 tint;varying vec2 streakUV;
      void main(){
        vec2 d=abs(2.*streakUV-1.);
        float feather=(1.-d.x*d.x)*(1.-d.y*d.y);
        gl_FragColor=vec4(tint,.40*rain*alpha*feather);
      }`,
  });
  const drops=new T.InstancedMesh(new T.PlaneGeometry(1,1),streak,2000);
  drops.name='细雨 · 相机周围雨丝'; drops.frustumCulled=false;
  let seed=48281;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const matrix=new T.Matrix4();
  for(let i=0;i<drops.count;i++) drops.setMatrixAt(i,matrix.makeTranslation(random()*52,random()*32,random()*52));
  drops.renderOrder=5002;
  scene.add(drops);
  let mist;
  if(washers){
    const material=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      uniforms:{rain,night}, vertexShader:`varying vec2 p;
        void main(){p=uv*2.-1.;vec4 eye=viewMatrix*modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          eye.xy+=position.xy*vec2(.93,1.35);gl_Position=projectionMatrix*eye;}`,
      fragmentShader:`uniform float rain,night;varying vec2 p;
        void main(){float d=dot(p,p);float halo=exp(-4.2*d)*(1.-smoothstep(.65,1.,d));
          gl_FragColor=vec4(vec3(1.,.49,.17),.24*rain*night*halo);}`});
    mist=new T.InstancedMesh(drops.geometry,material,washers.count);
    mist.name='细雨 · 交行柱脚湿雾';
    for(let i=0;i<washers.count;i++){
      washers.getMatrixAt(i,matrix);
      const e=matrix.elements;
      mist.setMatrixAt(i,matrix.makeTranslation(e[12],e[13]+.26,e[14]));
    }
    mist.computeBoundingSphere();scene.add(mist);
  }
  return {
    // Render static occluders once from above into a depth texture (orthographic => linear depth).
    setCoverage(renderer, occluders, texel = 1.0) {
      if(!occluders.length) return;
      const box=new T.Box3();
      for(const o of occluders) box.expandByObject(o);
      if(box.isEmpty()) return;
      const size=box.getSize(new T.Vector3()), centre=box.getCenter(new T.Vector3());
      const limit=Math.min(4096,renderer.capabilities.maxTextureSize);
      const w=Math.max(16,Math.min(limit,Math.ceil(size.x/texel))), h=Math.max(16,Math.min(limit,Math.ceil(size.z/texel)));
      const depthTexture=new T.DepthTexture(w,h,T.FloatType);
      const target=new T.WebGLRenderTarget(w,h,{depthBuffer:true,depthTexture,generateMipmaps:false});
      const near=1, far=size.y+12;
      const camera=new T.OrthographicCamera(-size.x/2,size.x/2,size.z/2,-size.z/2,near,far);
      camera.position.set(centre.x,box.max.y+near+5,centre.z);
      camera.up.set(0,0,-1); camera.lookAt(centre.x,box.min.y,centre.z);
      camera.updateMatrixWorld(); camera.layers.set(COVER_LAYER);
      for(const o of occluders) o.layers.enable(COVER_LAYER);
      const depthMaterial=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
      const prevTarget=renderer.getRenderTarget(), prevOverride=scene.overrideMaterial, prevBackground=scene.background;
      scene.overrideMaterial=depthMaterial; scene.background=null;
      renderer.setRenderTarget(target); renderer.clear(true,true,false);
      renderer.render(scene,camera);
      renderer.setRenderTarget(prevTarget);
      scene.overrideMaterial=prevOverride; scene.background=prevBackground;
      for(const o of occluders) o.layers.disable(COVER_LAYER);
      depthMaterial.dispose();
      coverMap.value=depthTexture;
      coverRect.value.set(box.min.x,box.max.z,1/size.x,1/size.z);
      coverDepth.value.set(camera.position.y-near,far-near,1);
    },
    update(seconds,amount,nightFactor,priming=false,snow=0) {
      snowfall.update(snow);
      clock.value=seconds; rain.value=amount; night.value=nightFactor;
      drops.visible=priming || amount>0;
      if(mist) mist.visible=priming || (amount>0 && nightFactor>0);
    },
    get snowCount(){return snowfall.count;},
    get count(){return drops.visible ? drops.count : 0;},
    get coverage(){return coverMap.value ? {width:coverMap.value.image.width,height:coverMap.value.image.height,enabled:coverDepth.value.z>.5,rect:coverRect.value.toArray(),depth:coverDepth.value.toArray()} : null;},
    set coverageEnabled(flag){if(coverMap.value) coverDepth.value.z=flag?1:0;},
  };
}
