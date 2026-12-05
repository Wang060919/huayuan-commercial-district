import * as T from 'three';

// Only the seeds are uploaded. Wind, fall and camera-relative wrapping run on the GPU.
export function createWeather(scene, washers) {
  const rain = {value:0}, night = {value:1}, clock = {value:0};
  const streak = new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true, toneMapped:false,
    uniforms:{rain,night,clock},
    vertexShader:`
      uniform float night,clock;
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
    update(seconds,amount,nightFactor,priming=false) {
      clock.value=seconds; rain.value=amount; night.value=nightFactor;
      drops.visible=priming || amount>0;
      if(mist) mist.visible=priming || (amount>0 && nightFactor>0);
    },
    get count(){return drops.visible ? drops.count : 0;},
  };
}
