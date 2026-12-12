// Connect the inset plazas to the actual edges of both road carriageways.
// Each strip has a granite apron, a sloped transition and a separate kerb.
import { Matrix4, PlaneGeometry, CylinderGeometry, TorusGeometry, IcosahedronGeometry } from 'three';
import {builder} from './facade-kit.mjs';

export function buildPromenades(doc) {
  const {material, box, add, finish} = builder(doc, '花园路 · 商业步道', '花园路铺装');
  const matrix = new Matrix4();
  const slabs = [0x9d9992,0x999791,0x979694,0x9c9a98,0x94918a,0x868582].map((v,i)=>
    material('细凿面花岗石 '+i,v,.06,.64));
  const seam = material('深色板缝',0x5c6060,.18,.73);
  const edge = material('倒角侧石',0xb9b7ad,.08,.59);
  const rail = material('拉丝不锈钢',0x676e74,.73,.33);
  const bronze=material('盲道铜条',0xc69953,.41,.48);
  const marker=material('防撞柱示廓灯',0xfff2c7,.14,.28,0xffdd91,1.4);
  const wood=material('木条靠椅',0x8a5d3a,.11,.52);
  const dark=material('铸铁基座',0x34363b,.56,.54);
  const quad = new PlaneGeometry().rotateX(-Math.PI/2);
  let seed=3454;
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function pavement(l,r,n,s,h,step){
    box(matrix,seam,l,r,h-.12,h-.018,n,s);
    const X=Math.round((r-l)/step), Z=Math.round((s-n)/step), dx=(r-l)/X, dz=(s-n)/Z;
    for(let i=0;i<X;i++)for(let j=0;j<Z;j++){
      const mat=i%7===2 || j%10===1 ? slabs[5]:slabs[Math.floor(next()*5)];
      add(matrix,mat,quad,l+(i+.5)*dx,h,n+(j+.5)*dz,dx-.019,1,dz-.018);
    }
  }
  pavement(54,225,-496,-270,.35,2.1);
  pavement(205,225,-258,-188,.356,1.56);
  pavement(256,282,-658,-532,.343,2.08);
  pavement(258.9,282,-491,-275,.344,2.05);
  pavement(226,238,578,597,.358,1.5);
  pavement(260,275,-258,-217,.351,1.55);
  pavement(261,275,235,363,.353,1.64);
  pavement(260,270.46,160,188,.342,1.41);
  strip(260,256.94,256.69,160,188,.342,-1);
  // The east sidewalk broadens toward the bend beyond Nongye Road.
  pavement(277,292,422,590,.368,2.05);
  strip(277,256.97,264.8,422,509.2,.368,-1);
  strip(277,264.8,271.5,509.2,590,.368,-1);
  strip(225,229.48,229.1,-258,-188,.356,1);
  strip(260,258.43,258.35,-258,-217,.351,-1);
  function strip(x,curbA,curbB,z0,z1,ground,side) {
    const p=new PlaneGeometry(1,1,4,Math.ceil((z1-z0)/2)).rotateX(-Math.PI/2);
    const a=p.attributes.position;
    for(let i=0;i<a.count;i++){
      const u=a.getX(i)+.5,t=a.getZ(i)+.5, curb=curbA+t*(curbB-curbA);
      a.setXYZ(i,x+u*(curb-x),ground+u*(.895-ground),z0+t*(z1-z0));
    }
    if(side<0){ const ix=p.index.array;for(let i=0;i<ix.length;i+=3)[ix[i],ix[i+1]]=[ix[i+1],ix[i]]; }
    p.computeVertexNormals();
    add(matrix,slabs[4],p,0,0,0,1,1,1);
    const f=new Matrix4().makeRotationY(Math.atan2(curbB-curbA,z1-z0)).setPosition(curbA,0,z0);
    const len=Math.hypot(curbB-curbA,z1-z0), num=Math.ceil(len/1.45);
    for(let k=0;k<num;k++)box(f,edge,-.095,.095,.25,.908,k*len/num,(k+1)*len/num-.012);
    for(let z=z0;z<z1-.4;z+=2.1){
      const c=curbA+(z-z0)/(z1-z0)*(curbB-curbA);
      const incline=new Matrix4().makeRotationZ(Math.atan((.895-ground)/(c-x))).setPosition(x,ground,z);
      box(incline,seam,Math.min(0,c-x),Math.max(0,c-x),-.006,.006,0,.023);
    }
  }
  strip(225,228.4,229.4,-496,-270,.35,1);
  strip(261,256.48,255.1,235,363,.353,-1);
  strip(226,227.3,232.1,421,474,.36,1);
  strip(226,232.1,235.7,474,512.6,.36,1);
  strip(226,235.7,240.95,512.6,575,.36,1);
  for(const [x,y,a,b] of [[222.6,.35,-488,-281],[272,.353,238,359],[219,.36,430,571]]){
    for(let k=0;k<4;k++)box(matrix,bronze,x+k*.092,x+k*.092+.038,y,y+.012,a,b);
    for(let z=a+3;z<b;z+=10){
      const u=x+.8;
      box(matrix,rail,u-.058,u+.058,y,y+.85,z-.058,z+.058);
      box(matrix,marker,u-.06,u+.06,y+.715,y+.787,z-.06,z+.06);
    }
  }
  for (const [x,y,positions] of [[215.2,.36,[475,489,518,538,551]], [270.3,.353,[258,280,315,345]], [218,.35,[-477,-313,-303,-292]]]) {
    for(const z of positions) {
      for(const dz of [-.86,.86])box(matrix,dark,x-.245,x+.245,y,y+.4,z+dz-.06,z+dz+.06);
      for(let i=0;i<6;i++)box(matrix,wood,x-.30+i*.105,x-.208+i*.105,y+.4,y+.475,z-1.21,z+1.21);
    }
  }
  // Oblique south curb of Dongfeng Road. The last 2.4 m take up the
  // difference in elevation so the doors and tree pits remain on level paving.
  function dongfengApron(start,end,back) {
    const curb = x=>-800.14+.2095*x;
    const count=Math.ceil((end-start)/2.1);
    const row=(a,b,l0,r0,l1,r1,low,high,m)=>{
      const g=quad.clone(), att=g.attributes.position;
      for(let i=0;i<4;i++) {
        const left=att.getX(i)<0, rear=att.getZ(i)>0;
        att.setXYZ(i,left?a:b,rear?high:low,rear?(left?l1:r1):(left?l0:r0));
      }
      g.computeVertexNormals();
      add(matrix,m,g,0,0,0,1,1,1);
    };
    for(let i=0;i<count;i++){
      const x=start+i*(end-start)/count, y=x+(end-start)/count;
      const l=curb(x), r=curb(y), m=slabs[i%6];
      row(x,y,l,r,l+2.4,r+2.4,.895,.36,slabs[4]);
      row(x,y,l+2.4,r+2.4,back,back,.36,.36,m);
      const f=new Matrix4().makeRotationY(-Math.atan(.2095)).setPosition(x,0,l);
      const len=Math.hypot(y-x,r-l);
      box(f,edge,0,len-.012,.19,.915,-.095,.094);
      box(f,dark,0,len-.004,.896,.912,.095,.134);
      box(f,seam,0,len,.351,.365,2.388,2.424);
      box(matrix,seam,x,x+.018,.355,.365,l+2.4,back);
      if(i%3===1) {
        box(f,rail,.4,.522,.31,1.295,2.94,3.062);
        box(f,marker,.392,.53,1.18,1.237,2.932,3.07);
      }
    }
  }
  dongfengApron(-80,41,-789);
  dongfengApron(51,129,-760);
  // Street equipment is placed in the furniture strip, away from the guide paths.
  const tent=material('碧绿遮阳篷',0x4ac4b4,.04,.62);
  const frosted=material('候车亭玻璃',0x8ab3b8,.35,.22,0,0,.32);
  const wheel=material('橡胶胎',0x191b1c,.04,.82);
  const yellow=material('单车车架',0xe7ae29,.38,.32);
  const aqua=material('单车车架青',0x318c9a,.4,.26);
  const rim=new TorusGeometry(.292,.025,5,20);
  const wire=new CylinderGeometry(.013,.013,.57,5);
  function bicycle(x,z,i) {
    const f=new Matrix4().makeRotationY(-.36+(next()-.5)*.19).setPosition(x,.36,z);
    for(const u of [-.49,.49]) {
      add(f,wheel,rim,u,.32,0,1,1,1);
      for(let k=0;k<4;k++) add(f,rail,wire.clone().rotateZ(k*Math.PI/4),u,.32,0,1,1,1);
    }
    const m=i%4===3?aqua:yellow;
    const rod=(a,b,c,d,mat)=>{
      const line=new Matrix4().makeRotationZ(Math.atan2(b-d,a-c)).setPosition((a+c)/2,(b+d)/2,0);
      const half=Math.hypot(a-c,b-d)/2;
      box(f.clone().multiply(line),mat,-half,half,-.02,.02,-.021,.021);
    };
    rod(-.49,.32,0,.27,m); rod(-.49,.32,-.17,.69,m); rod(0,.27,.39,.75,m);
    rod(-.17,.69,.395,.75,m); rod(0,.27,-.21,.86,m); rod(.49,.32,.34,1.02,rail);
    box(f,wheel,-.34,-.08,.83,.89,-.074,.074);
    box(f,dark,.326,.374,1,1.04,-.24,.24);
    box(f,m,.4,.71,.65,.83,-.137,.137);
  }
  for(const [x,z,n] of [[29,-782,8],[-45,-798,8],[217.8,492,15],[217.8,460+5,12],[217.8,525,13],[220.4,-305,10]]) {
    for(let i=0;i<n;i++) bicycle(x+.22*next(),z+i*.75,i);
  }
  // The green kiosk, tables and slim awnings appear in the plaza aerial.
  for (const z of [501.7,505.9]) {
    for (const x of [216.4,219.1]) for(const dz of [-1.93,1.93])
      box(matrix,rail,x-.035,x+.035,.35,2.87,z+dz-.035,z+dz+.035);
    for(const side of [-1,1]){
      const slope=new Matrix4().makeRotationZ(-side*.36).setPosition(217.75,3.48,z);
      box(slope,tent,Math.min(0,side*1.82),Math.max(0,side*1.82),0,.058,-2.08,2.08);
      box(matrix,tent,217.69+side*1.67,217.81+side*1.67,2.63,2.89,z-2.08,z+2.08);
    }
    box(matrix,edge,218.1,218.89,.36,1.22,z-1.65,z+1.65);
    box(matrix,wood,218,219.02,1.22,1.31,z-1.71,z+1.71);
  }
  for (const z of [444,548]) {
    const x=224.4;
    for(const dz of [-3.7,0,3.7]) box(matrix,dark,x-.11,x+.11,.3,3.42,z+dz-.058,z+dz+.058);
    box(matrix,frosted,x-.08,x-.04,.74,3.16,z-3.7,z+3.7);
    box(matrix,rail,x-.45,x+1.53,3.25,3.47,z-4.21,z+4.21);
    box(matrix,marker,x+1.33,x+1.41,3.21,3.25,z-4,z+4);
    box(matrix,wood,x+.17,x+.72,.79,.91,z-3.67,z+3.67);
    for(const dz of [-3.14,-1.24,1.24,3.14]) box(matrix,dark,x+.34,x+.51,.32,.79,z+dz-.06,z+dz+.06);
  }
  const crown=new IcosahedronGeometry(1,0);
  const hedges=[0x4f662e,0x344a28,0x536a37,0x647a42].map((v,i)=>material('沿街绿篱 '+i,v,0,.82));
  for(const [x,y,start,end,drift] of [[277.7,.37,427,574,0],[281.1,.35,-486,-306,0],[226.8,.66,-249,-206,0],[271,.36,-254,-219,0]]) {
    const station=start>-260 && start<0;
    if(station) for(const [a,b] of [[start,-239],[-231,end]]){
      box(matrix,edge,x-.71,x+.79,y-.25,y+.187,a,b);
      box(matrix,dark,x-.62,x+.704,y+.187,y+.21,a+.09,b-.09);
    }
    for(let z=start; z<end; z+=.42) {
      if(Math.abs(z+235)<4) continue;
      if(station) {
        for(let j=0;j<6;j++) {
          const g=new Matrix4().makeRotationY(next()*Math.PI).setPosition(x+(j%3-1)*.438+.093*next(),y+.414+.13*next(),z+.24*(j>2));
          add(g,hedges[Math.floor(next()*4)],crown,0,0,0,.345,.274+next()*.15,.34);
        }
        continue;
      }
      const h=.33+.15*next();
      add(matrix,hedges[Math.floor(next()*4)],crown,x+drift*(z-start)+.24*next(),y+.24,z,.82,h,.66);
    }
  }
  finish();
}
