/** Two independent LED programmes, rendered in the pane's own UV space. */
export function programmeShader(shader, time, south, useMap = false) {
  shader.uniforms.uProgrammeTime = time;
  const palette = south
    ? 'vec3(.032,.32,1.),vec3(.84,.032,.71),vec3(.065,.92,.99),vec3(.41,.095,1.)'
    : 'vec3(1.,.33,.036),vec3(1.,.103,.034),vec3(.13,.55,1.),vec3(1.,.64,.19)';
  shader.fragmentShader = `
    uniform float uProgrammeTime;
    float mallHash(vec2 p){vec3 j=fract(vec3(p.xyx)*.1031);j+=dot(j,j.yzx+33.33);return fract((j.x+j.y)*j.z);}
    vec3 mallRibbon(vec3 under,vec2 p,float t,float layer,vec3 pigment) {
      float x=p.x,phase=layer*1.23;
      float center=.48+.206*sin(x*5.9+phase+t*.32)+.097*sin(x*11.5-phase*.39-t*.19)
                     +.10*(layer-1.5)+.043*sin(x*16.+t*.17+phase*.76);
      float twist=sin(x*7.2+phase*.82+t*.27);
      float width=(.025+.091*abs(twist))*(.80+.20*cos(x*9.-phase));
      float h=(p.y-center)/width;
      float aa=max(.016,min(.30,fwidth(h)*1.16));
      float coverage=1.-smoothstep(1.-aa,1.+aa,abs(h));
      float core=sqrt(max(.0,1.-h*h));
      float side=clamp(.5+.5*h*sign(twist),0.,1.);
      float spec=pow(max(0.,1.-abs(h-(.33+.32*sin(phase+x*7.)))*1.72),8.);
      float edge=exp(-abs(1.-abs(h))*17.);
      float etching=.5+.5*cos(55.*h+2.8*sin(x*11.+phase+t*.22)+3.*twist);
      float printLine=smoothstep(.64,.97,etching)*(1.-smoothstep(.18,.76,fwidth(h)*10.));
      float shading=.08+.29*core+.40*side+.25*printLine*core;
      vec3 lit=pigment*(shading+1.20*spec+.80*edge)+mix(pigment,vec3(1.),.56)*(.41*spec+.46*edge);
      float halo=exp(-max(0.,abs(p.y-center)-width)*32.)*.030;
      return mix(under+pigment*halo,lit,coverage);
    }
    float mallDust(vec2 p,float t,float density,float seed){
      vec2 tile=p*vec2(density,density*.31)+vec2(t*.052+seed,t*.048);
      vec2 id=floor(tile),center=vec2(.08)+.84*vec2(mallHash(id+seed),mallHash(id+seed+31.6));
      vec2 off=fract(tile)-center;
      float bright=mallHash(id+seed+82.2);
      float r=.024+.057*pow(bright,4.);
      float d=length(off);
      float antialias=max(.014,min(.22,length(fwidth(tile))*.52));
      float core=1.-smoothstep(max(0.,r-antialias),r+antialias,d);
      return core*pow(bright,6.)*(.65+.35*pow(sin(7.*bright+t*.63),2.));
    }
    vec3 mallProgramme(vec2 uv,float t){
      vec2 p=vec2(uv.x,1.-uv.y);
      ${south?'p.x=1.-p.x;p.y+=.032*sin(p.x*8.+t*.46);':''}
      vec3 pigment[4]=vec3[4](${palette});
      vec3 c=${south?'vec3(.0009,.0016,.010)':'vec3(.00025,.00032,.0005)'};
      for(int i=0;i<4;i++)c=mallRibbon(c,p,t,float(i),pigment[i]);
      float dust=mallDust(p,t,52.,8.1)+.44*mallDust(p,t*.67,103.,3.3);
      c+=dust*mix(pigment[0],pigment[2],.45+.43*sin(p.x*7.+t*.14))*2.36;
      return c;
    }
  ` + shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.rgb=vec3(.007,.008,.011);
      #endif`).replace('#include <emissivemap_fragment>',`
      #ifdef USE_EMISSIVEMAP
        ${
          useMap
            ? `vec2 mUv = fract(vEmissiveMapUv + vec2(sin(uProgrammeTime * 0.05) * 0.015, 0.0));
        vec3 art = texture2D(emissiveMap, mUv).rgb;
        totalEmissiveRadiance = mix(art * 1.15, mallProgramme(vEmissiveMapUv, uProgrammeTime) * 1.36, 0.42);`
            : `totalEmissiveRadiance=mallProgramme(vEmissiveMapUv,uProgrammeTime)*1.36;`
        }
      #endif`);
}
/** Reflected light from the two media façades on adjacent opaque surfaces. */
export function facadeSpill(shader, time, south) {
  shader.uniforms.uSpillTime = time;
  shader.vertexShader='varying vec3 vSpillAt;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
    '#include <worldpos_vertex>\n vSpillAt=(modelMatrix*vec4(transformed,1.)).xyz;');
  const zone = south
    ? `vec3 p=vSpillAt-vec3(188.,16.6,598.);
       float edge=max(0.,abs(p.x)-28.);float fy=max(0.,abs(p.y)-5.3);
       float fall=exp(-.16*edge-.17*fy-.13*abs(p.z));float position=p.x/28.;`
    : `vec3 p=vSpillAt-vec3(218.8,19.,-668.);
       float edge=max(0.,abs(p.z)-19.5);float fy=max(0.,abs(p.y)-8.7);
       float fall=exp(-.16*edge-.18*fy-.17*abs(p.x));float position=-p.z/20.;`;
  const colors = south
    ? 'mix(vec3(.028,.22,1.),vec3(.78,.034,.45),phase)'
    : 'mix(vec3(.13,.51,.94),vec3(1.,.28,.047),phase)';
  shader.fragmentShader='uniform float uSpillTime; varying vec3 vSpillAt;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',
    `#include <lights_fragment_end>
     {${zone}
      float phase=.5+.5*sin(position*3.3+uSpillTime*.28);
      vec3 tint=${colors};
      reflectedLight.indirectDiffuse+=max(diffuseColor.rgb,vec3(.085))*tint*fall*1.45*uCityNight;
     }`);
}
