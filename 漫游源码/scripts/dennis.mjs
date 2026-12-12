// Huayuan Road department store and the facing Nongye Road viaduct.
// Footprint from the source model (OSM 744511329). Exterior details referenced
// to Windmemories, Wikimedia Commons, 20260204 Dennis Department Store, Huayuan Road.
// The published 92.8 m height is a design reference, not a site measurement.
import { CylinderGeometry, ExtrudeGeometry, Matrix4, PlaneGeometry, Shape, ShapeGeometry, ShapePath } from 'three';
import { builder, frame, lightMap } from './facade-kit.mjs';
import { inscriptions } from './dennis-type.mjs';

const world = new Matrix4();
const cylinder = new CylinderGeometry(0.5, 0.5, 1, 24);
const slab = new PlaneGeometry().rotateX(-Math.PI / 2);
const quarter = Math.PI / 2;

function signs() {
  const result = {};
  // Blue shield with the asymmetrical brush-stroke monogram above the vertical sign.
  const mark = new Shape();
  mark.moveTo(-0.43, 0.46);
  mark.bezierCurveTo(-0.05, 0.64, 0.68, 0.32, 0.44, -0.02);
  mark.bezierCurveTo(0.3, -0.24, -0.08, -0.49, -0.39, -0.52);
  mark.lineTo(-0.31, -0.4);
  mark.bezierCurveTo(0.46, -0.05, 0.46, 0.28, -0.08, 0.35);
  mark.lineTo(-0.32, -0.29);
  mark.lineTo(-0.42, -0.35);
  mark.lineTo(-0.31, 0.36);
  mark.lineTo(-0.43, 0.46);
  result.mark = new ExtrudeGeometry(mark, { depth: 1, bevelEnabled: false });
  for (const [character, data] of Object.entries(inscriptions)) {
    const path = new ShapePath();
    for (const token of data.split(' ')) {
      const args = token.slice(1).split(',').map(Number);
      if (token[0] === 'M') path.moveTo(...args);
      if (token[0] === 'L') path.lineTo(...args);
      if (token[0] === 'C') path.bezierCurveTo(...args);
      if (token[0] === 'Z') path.currentPath.closePath();
    }
    const mesh = new ExtrudeGeometry(path.toShapes(), { depth: 1, curveSegments: 4, bevelEnabled: false });
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox;
    mesh.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, 0);
    mesh.scale(1 / (max.x - min.x), 1 / (max.y - min.y), 1);
    result[character] = mesh;
  }
  return result;
}

function departmentStore(doc) {
  const name = '丹尼斯百货 · 花园路店';
  const { material, add, box, face, finish } = builder(doc, name, '丹尼斯');
  doc.getRoot().listNodes().find(n => n.getName() === name).setExtras({
    osm_way: '744511329',
    height_reference: 'https://www.wendangwang.com/doc/d1bcd89505cfeeff3849bde0',
    height_confidence: '公开项目资料参考，塔身、招牌、屋面与北翼按照片及底图估算',
    reference: 'https://commons.wikimedia.org/wiki/File:20260204_Dennis_Department_Store,_Huayuan_Road.jpg',
  });
  const stone = material('浅金石灰岩', 0xc5aa84, .16, .46, 0xffb368, .045);
  const gold = material('阳极香槟色铝框', 0xd2b485, .42, .34, 0xffc16d, .095);
  const recess = material('檐口暗槽', 0x372d27, .34, .54);
  const grille = material('氧化铝格栅', 0x837969, .49, .36);
  const roof = material('屋面与机房', 0x797a78, .13, .67);
  const steel = material('深褐框料', 0x423932, .58, .29);
  const red = material('红色立体招牌', 0xba0920, .22, .34, 0xff1026, 1.23);
  const wine = material('挑牌底漆', 0x800e23, .26, .39, 0xe31232, .33);
  const blue = material('标志蓝色衬面', 0x07568b, .17, .29, 0x0963ba, .73);
  const white = material('标志暖白釉面', 0xfff7df, .11, .25, 0xfff6e8, 1.52);
  const amber = material('缝隙暖灯', 0xffe5be, .17, .32, 0xffb75f, 2.08);
  const spandrel = material('深色隔热玻璃', 0x374c55, .55, .19, 0x8caac7, .07);
  const glass = material('银绿玻璃', 0x91a497, .38, .247, 0xffd5a5, .42);
  const atlas = lightMap(doc, '丹尼斯 · 楼层玻璃与背灯', 6, (u, v, i) => {
    const tint = [.50, .70, .80, .62, .59, .89][i];
    const falloff = Math.pow(Math.sin(Math.PI*u), .19) * (.66 + .34*Math.sin(Math.PI*v));
    const level = Math.floor(v*12.99);
    const occupied = (level*17 + i*3) % 11 < 3;
    const row = v*13 - Math.floor(v*13);
    const light = occupied ? .38*Math.exp(-4*row) + .15 : .019;
    const d = tint*falloff;
    return [d*.55 + light*.43, d*.78 + light*.34, d*.81 + light*.23];
  });
  glass.setBaseColorTexture(atlas);
  glass.setEmissiveTexture(lightMap(doc, '丹尼斯 · 商业楼层余光', 6, (u,v,i) => {
    const p = v*13, storey = Math.floor(p), y = p-storey;
    const light = ((storey*17 + i*3) % 11 < 3 ? .12+.34*Math.exp(-4*y) : .022)
      * (.70+.30*Math.sin(Math.PI*u));
    return [light, light*.91, light*.86];
  }));
  const storefront = material('落地橱窗外玻璃', 0x8ca5af, .45, .17, 0, 0, .32);
  const booth = doc.getRoot().listMaterials().find(m => m.getName().includes('街区V3 · 橱窗内部陈列图集'))
    .clone().setName('丹尼斯 · 首层商店陈列').setEmissiveFactor([.92,.77,.58]);
  const led = doc.getRoot().listMaterials().find(m => m.getName().includes('国贸细部 · 花园路日落 · 原创媒体画面'));
  const type = signs();
  const letter = (f, c, m, x, y, d, w, h, t) => add(f, m, type[c], x, y, d, w, h, t);
  const brand = (f, x, y, d, s) => {
    box(f, steel, x-s*.52, x+s*.52, y-s*.62, y+s*.62, d-.2, d);
    box(f, blue, x-s*.50, x+s*.50, y-s*.33, y+s*.6, d, d+.045);
    box(f, wine, x-s*.5, x+s*.5, y-s*.6, y-s*.33, d, d+.05);
    letter(f,'mark',white,x,y+s*.14,d+.05,s*.68,s*.84,.07);
    [...'丹尼斯'].forEach((c,i)=>letter(f,c,white,x+(i-1)*s*.31,y-s*.464,d+.06,s*.225,s*.185,.052));
  };

  const arc = (a, r=10) => frame(295-r*Math.cos(a),348+r*Math.sin(a),Math.sin(a),Math.cos(a));
  const west = frame(285,286,0,1), south = frame(295,358,1,0);
  const east = frame(354,358,0,-1), north = frame(354,286,-1,0);
  const front = arc(quarter*.5);
  const spans = [[west,62,8],[south,59,8],[east,72,9],[north,69,9]];
  // The filleted SW corner continues through all levels. Its tangent panes
  // share their exact chord endpoints with the two straight street walls.
  const slices = 16;
  const curved = Array.from({length:slices},(_,i)=>[
    arc(quarter*(i+.5)/slices,10*Math.cos(quarter/(2*slices))),20*Math.sin(quarter/(2*slices)),1,
  ]);
  const plan = new Shape();
  plan.moveTo(285,-286);
  for (let i=0;i<=slices;i++) plan.lineTo(295-10*Math.cos(quarter*i/slices),-348-10*Math.sin(quarter*i/slices));
  plan.lineTo(354,-358); plan.lineTo(354,-286); plan.closePath();
  const lid = new ShapeGeometry(plan).rotateX(-quarter);
  add(world, roof, lid, 0,85.2,0,1,1,1);
  add(world, recess, lid, 0,18.63,0,1,1,1);
  let run=0;
  for (const [f,len,bays] of [...spans,...curved]) {
    const bend = bays===1, start = bend ? -len/2 : 0;
    const w = len/bays, pitch = w/(bend?1:6);
    const band=(m,b,t,back,d)=>{
      const over = bend ? Math.max(.015,d*.052) : 0;
      box(f,m,start-over,start+len+over,b,t,back,d);
    };
    band(recess,18.51,85.2,-1.15,-.29);
    for(let i=0;i<bays;i++) {
      const x=start+i*w;
      for(let j=0;j<(bend?1:6);j++){
        const p=x+j*pitch;
        const k=(run*7+Math.floor(run/5)*3)%6;
        face(f,glass,p,p+pitch,19.82,79.2,-.07,k,6);
        face(f,glass,p,p+pitch,79.2,85.16,-.07,(k+3)%6,6);
        box(f,gold,p-.042,p+.042,19.75,85.18,-.12,.08);
        if(!bend && j%3===0) box(f,stone,p-.1,p+.1,19.75,85.18,-.08,.145);
        ++run;
      }
      if(!bend || run%4===0) {
        const half=bend?.095:.365;
        box(f,stone,x-half,x+half,19.48,85.18,-.25,.315);
        for(const k of [-1,1])box(f,gold,x+k*half-.025,x+k*half+.025,19.48,85.2,.306,.36);
        box(f,amber,x-.069,x+.069,20.12,20.32,.32,.39);
      }
    }
    for(let i=1;i<13;i++){
      const y=19.82+i*(79.2-19.82)/13;
      band(grille,y-.087,y+.018,-.089,-.025);
      band(gold,y+.104,y+.143,-.089,-.022);
    }
    for (const y of [19.74,79.13,85.18]){
      band(recess,y-.64,y+.06,-.7,.43);
      band(stone,y-.52,y-.19,.4,.51);
      band(gold,y-.16,y+.105,.4,.62);
      band(amber,y-.71,y-.655,-.01,.38);
      for(let j=1;j<=2;j++)band(grille,y-.68-j*.17,y-.635-j*.17,-.1,.065);
    }
  }
  // Roll the tower name around its own projecting drum.
  const crownRadius = 9.92;
  for (let i=0;i<slices;i++) {
    const f=arc(quarter*(i+.5)/slices,crownRadius);
    box(f, grille,-.506,.506,85.2,92.55,-.44,-.03);
    face(f, glass,-.50,.50,85.25,92.47,.02,i%6,6);
    box(f,gold,-.53,-.455,85.26,92.69,-.23,.14);
    box(f,stone,-.508,.508,92.51,92.73,-.52,.16);
  }
  for(const [i,c] of [...'丹尼斯'].entries()){
    const f=arc(quarter*(i+.5)/3,crownRadius);
    letter(f,c,steel,0,88.98,.18,4.47,5.66,.23);
    letter(f,c,red,0,89.06,.41,4.45,5.64,.13);
  }
  brand(front,0,69.52,.71,5.12);
  [...'丹尼斯百貨'].forEach((c,i)=>{
    const y=62.43-i*6.16;
    box(front,steel,-.125,.125,y-2.56,y+2.51,.26,.42);
    letter(front,c,steel,0,y-.085,.37,5.21,4.6,.24);
    letter(front,c,red,0,y,.61,5.18,4.58,.105);
  });
  // Dark glazed lift bay with protruding cap on the south elevation.
  box(south,steel,23.25,29.28,19.15,79.8,.24,2.24);
  for(let i=0;i<4;i++)face(south,glass,23.31+i*1.48,24.748+i*1.48,19.39,78.8,2.25,2,6);
  for(let i=0;i<13;i++)box(south,grille,23.25,29.28,19.15+i*4.56,19.21+i*4.56,2.24,2.28);
  box(south,stone,22.78,29.76,78.82,80.24,.02,2.83);
  box(south,gold,22.72,29.82,79.95,80.33,.02,2.93);
  box(south,spandrel,23.22,29.32,80.32,84.44,.07,2.43);
  // The blade signs are perpendicular to the shopfront for approaching traffic.
  for(const [f,offset] of [[frame(285,286,1,0),-1.42],[frame(354,358,0,1),1.42]]){
    box(f,wine,offset-1.52,offset+1.52,20.1,55.17,-.33,.33);
    for(const k of [-1,1])box(f,gold,offset+k*1.46-.039,offset+k*1.46+.039,20.1,55.17,-.35,.35);
    const back=f.clone().multiply(new Matrix4().makeRotationY(Math.PI));
    for(const [s,u] of [[f,offset],[back,-offset]]){
      [...'丹尼斯百貨'].forEach((c,i)=>letter(s,c,white,u,49.84-i*2.31,.35,1.78,1.54,.08));
      brand(s,u,37.35,.55,1.85);
      [...'DENNIS'].forEach((c,i)=>{
        const rot=s.clone().multiply(new Matrix4().makeRotationZ(-quarter));
        letter(rot,c,white,-(33.78-i*1.98),u,.35,c==='I'?.37:1.34,1.67,.077);
      });
    }
  }

  // Glazed podium with second-storey display windows, recessed doorways and
  // separate window reveals, frame rails, plinths and canopy lights.
  function podium(f,w,n,top,base=0) {
    const pitch=w/n;
    box(f,stone,base,base+w,.3,top,-2.1,-1.83);
    box(f,stone,base,base+w,top-.84,top,-1.9,.36);
    box(f,gold,base,base+w,top-.79,top-.71,.36,.43);
    box(f,recess,base,base+w,5.72,6.59,-1.83,.43);
    box(f,amber,base,base+w,5.59,5.67,-.045,.29);
    for (let i=0;i<n;i++) {
      const l=base+pitch*i,r=l+pitch,c=(l+r)*.5;
      if(f===west && (i===1||i===2)) {
        // S10 is a separate runtime storefront. Leave the ground-floor reveal free.
        face(f,booth,l,r,.38,5.69,-1.68,(i+1)%4,4);
        face(f,storefront,l,r,.38,5.69,-.66);
      } else {
        face(f,booth,l,r,.39,5.72,-1.78,(i*3+2)%4,4);
        face(f,storefront,l,r,.54,5.71,-.22);
        box(f,steel,l,r,.35,.58,-.61,-.015);
        box(f,steel,l,r,4.15,4.265,-.36,-.12);
        for (const a of [l,c,r-.054]) box(f,steel,a,a+.062,.52,5.74,-.39,-.12);
        for (const a of [c-.106,c+.154]) box(f,gold,a-.021,a+.021,1.1,2.24,-.24,-.076);
      }
      box(f,stone,l,r,6.57,top-.84,-1.83,-.75);
      box(f,stone,l-.37,l+.37,(f===west&&i===2)?5.65:.31,top-.34,-1.85,.19);
      if(f!==west||i!==2) box(f,grille,l-.39,l+.39,.33,.88,-.41,.231);
      box(f,stone,l-.52,l+.52,5.27,5.65,-.45,.27);
      for (let b=7.17;b<top-2;b+=5.85) {
        const t=Math.min(b+4.98,top-1.25);
        face(f,glass,l+.5,r-.5,b,t,-.4,i%6,6);
        box(f,steel,l+.31,r-.31,b-.15,b+.15,-.8,-.11);
        box(f,grille,l+.31,r-.31,t-.09,t+.09,-.78,-.18);
        box(f,gold,l+.31,r-.31,b+3.2,b+3.27,-.65,-.3);
        for (let k=1;k<4;k++) {
          const u=l+.5+k*(pitch-1)/4;
          box(f,grille,u-.038,u+.038,b,t,-.61,-.31);
        }
      }
      for (let j=0;j<5;j++) box(f,white,c-1.32+j*.58,c-1.27+j*.58,6.09,6.32,.432,.456);
    }
  }
  for(const [f,w,bays] of spans)podium(f,w,bays,19.48);
  // Side extension follows the narrow bent OSM footprint to the north.
  box(world,roof,286.82,293.58,.36,12.55,237.39,285.93);
  box(world,roof,284.95,295.42,12.71,12.82,235.5,285.99);
  podium(frame(284.99,235.54,0,1),50.46,8,12.73);
  podium(frame(295.41,286,0,-1),50.46,8,12.73);
  podium(frame(295.38,235.51,-1,0),10.42,2,12.73);
  box(world,stone,295.39,352.31,.38,14.17,273.63,286.14);
  box(world,roof,295.39,354.22,14.26,14.37,271.73,286.04);
  podium(frame(354.22,271.78,-1,0),58.83,8,14.27);
  podium(frame(354.22,286,0,-1),14.22,2,14.27);
  box(world,grille,295.3,354.31,14.27,14.6,271.67,272);
  for(let i=0;i<7;i++)box(world,roof,287.3,292.42,12.55,13.74,239+i*6.28,242+i*6.28);

  // Curved two-storey advertising lintel above the splayed entrance.
  for(const [f,l] of curved) {
    box(f,recess,-l*.51,l*.51,5.1,18.82,-2.58,.045);
    box(f,stone,-l*.534,l*.534,18.1,19.13,-.1,.39);
    box(f,grille,-l*.53,l*.53,12.25,12.72,-.52,.248);
    face(f,spandrel,-l*.49,l*.49,12.73,18.1,.086);
    box(f,steel,-l*.54,l*.54,5.34,5.86,-2.17,.67);
    box(f,amber,-l*.534,l*.534,5.21,5.31,.17,.49);
  }
  // Paired entrance granite reveals and the illuminated name below the screen.
  box(front,steel,-6.79,6.79,6,11.87,-2.83,.17);
  face(front,led,-6.62,6.62,6.16,11.72,.19);
  box(front,recess,-7.08,7.08,5.19,5.96,-3.81,1.36);
  [...'丹尼斯百貨'].forEach((c,i)=>letter(front,c,white,(i-2)*.94,5.59,1.37,.64,.51,.044));
  for(let j=-3;j<=3;j++)box(front,amber,j*1.79-.803,j*1.79+.803,5.15,5.22,-.4,1.19);
  for(let j=0;j<7;j++){
    const a=-6.99+j*2;
    if(j===0||j===6) {
      box(front,wine,a,a+2,.36,5.13,-3.28,-3.04);
      brand(front,a+1,3.61,-2.82,1.24);
    } else {
      face(front,booth,a,a+2,.36,5.13,-4.12,j%4,4);
      box(front,amber,a+.05,a+1.95,4.73,4.88,-3.45,-3.24);
    }
    face(front,storefront,a,a+2,.36,5.13,-2.78);
    box(front,steel,a-.081,a+.081,.36,5.2,-2.93,-2.72);
    box(front,gold,a+.02,a+1.98,4.1,4.23,-2.94,-2.71);
  }
  for(const k of [-1,1]){
    box(front,stone,k*6.94-.56,k*6.94+.56,.34,19.6,-4.1,-2.21);
    box(front,grille,k*6.94-.61,k*6.94+.61,.33,.83,-3.56,-2.16);
  }
  // Rooftop plant, louvered cooling banks and access tracks.
  box(world,roof,305.3,341.4,85.18,89.82,303.32,327.7);
  box(world,grille,305.09,341.65,89.82,90.17,303.11,327.91);
  for(let i=0;i<3;i++){
    box(world,steel,309.4,339.55,86.2+i*.68,86.58+i*.68,327.59,327.94);
    box(world,grille,309.4,339.55,86.47+i*.68,86.6+i*.68,327.93,328.16);
  }
  for(let i=0;i<8;i++){
    const x=299+i*6.45;
    box(world,steel,x-2.52,x+2.52,85.2,85.75,334,342);
    box(world,roof,x-2.35,x+2.35,85.75,87.61,334.2,341.8);
    for(let z of [336.2,339.8]){
      add(world,grille,cylinder,x,87.72,z,3.21,.34,3.21);
      add(world,recess,cylinder,x,87.90,z,2.91,.06,2.91);
      for(let j=0;j<5;j++)box(world,grille,x-1.09,x+1.09,87.93,87.99,z-1+j*.5,z-.88+j*.5);
    }
  }
  for(let i=0;i<2;i++)box(world,stone,288.1,350.4,85.19,85.23,299+i*31.8,300.3+i*31.8);
  add(world,steel,cylinder,288.49,93.58,354.51,.083,2.24,.083);
  const tile=[0x817972,0x88817a,0x635f5c].map((c,i)=>material('前场花岗岩 '+i,c,.03,.52));
  box(world,grille,275.6,354.15,.105,.344,234.88,364);
  for(let i=0;i<32;i++)for(let j=0;j<52;j++) {
    const x=276.9+i*2.45,z=236.21+j*2.45;
    if(x>288 && z>277 && z<348)continue;
    add(world,tile[(i===1 || j%7===0)?2:(i+j)%2],slab,x,.351,z,2.433,1,2.433);
  }
  // Double crossarm luminaires and narrow seasonal hanging banners at
  // the edge of the pedestrian plaza. S10 remains clear of these poles.
  for (const [x,z] of [[278,254],[278,283],[278,320],[278,343],[304,362.7],[332,362.7]]) {
    const f = frame(x,z,.72,.69);
    add(f,steel,cylinder,0,7.08,0,.14,13.5,.14);
    add(f,grille,cylinder,0,.77,0,.33,.86,.33);
    for(const [height,w] of [[13.84,1.68],[11.56,2.18]]) {
      box(f,steel,-w,w,height-.072,height+.072,-.076,.076);
      for (const side of [-1,1]) {
        const u=side*(w-.32);
        add(f,steel,cylinder,u,height-.227,0,.466,.392,.466);
        add(f,white,cylinder,u,height-.427,0,.373,.045,.373);
      }
    }
    box(f,grille,-.09,1.06,5.18,5.26,-.063,.063);
    box(f,wine,.15,.93,2.16,5.18,-.022,.022);
    [...'丹尼斯'].forEach((c,i)=>letter(f,c,white,.54,4.59-i*.57,.03,.39,.34,.014));
  }
  for(const [f,w] of [[west,62],[south,59]])for(let a=4;a<w;a+=9.21) {
    if(f===west && a>9&&a<19)continue;
    box(f,grille,a-.41,a+.41,.35,.54,1.69,2.45);
    box(f,wine,a-.34,a+.34,.54,3.35,1.78,2.34);
    brand(f,a,2.69,2.39,.53);
  }
  finish();
}

function viaduct(doc) {
  const {material, add, box, finish} = builder(doc, '农业路高架 · 隔声罩与梁体','农业路桥体');
  const alloy = material('银灰钢架',0x63645d,.43,.41);
  const lower = material('吸音板',0x88816f,.21,.42);
  const grillePanel = material('吸音板接缝',0x685f51,.28,.5);
  const clear = material('隔声屏透明聚碳酸酯',0x8d8a7e,.23,.28,0,0,.38).setDoubleSided(true);
  const blue = material('隔声罩节间',0x757b74,.29,.28,0,0,.47).setDoubleSided(true);
  const beams = material('混凝土支承',0x777775,.08,.76);
  const edge = material('混凝土分缝',0x998e7c,.06,.67);
  const dark = material('梁底阴影',0x3b4245,.19,.57);
  const bolts = material('检修线管',0x454a4a,.58,.31);
  const marker = material('顶灯漫反射',0xffefdb,.15,.28,0xffd6a0,1.63);
  const paint = material('标线白漆',0xe0ddcf,.08,.76);
  // The two original 13 m carriageway decks overlap by ~16 cm. These are
  // their joint centreline stations, derived from the archived (unquantized)
  // geometry, not a new alignment drawn through the ground-level crossing.
  const centre = [[-374.82,369.66],[-178.36,377.79],[104.36,389.64],[195.09,392.69],
    [255.18,393.92],[316.61,394.41],[374.82,394.61]];
  const clearSpan = 12.82;
  const flat = new PlaneGeometry();
  for(let k=1;k<centre.length;k++){
    const [x,z]=centre[k-1],dx=centre[k][0]-x,dz=centre[k][1]-z;
    const f=frame(x,z,dx,dz),len=Math.hypot(dx,dz);
    const covered=k>=3 && k<=5;
    const n=Math.round(len/(covered?3.3:5.25)),bay=len/n;
    // Paired longitudinal box girders with a slight haunch, service pipes
    // and sawcut panel joints. Nothing descends into the road clearance.
    for(const sign of [-1,1]){
      const d=clearSpan*sign;
      box(f,edge,0,len,5.94,7.24,d-.14,d+.14);
      for(const h of [6.02,7.03,7.94,8.22]) box(f,bolts,0,len,h,h+.047,d-.168,d+.168);
      for (let j=0;j<5;j++) {
        const y=7.28+j*.14;
        box(f,grillePanel,0,len,y,y+.034,d-.073,d+.073);
      }
      box(f,dark,0,len,5.665,5.94,d-.17,d+.17);
      box(f,bolts,0,len,5.55,5.77,d*.96-.082,d*.96+.082);
      box(f,dark,0,len,5.61,5.71,d*.49-3.6,d*.49+3.6);
      for(const offset of [-1,0,1]){
        const mid=d*.493+offset*3.05;
        box(f,beams,0,len,5.34,5.65,mid-.51,mid+.51);
        box(f,edge,0,len,5.31,5.42,mid-.61,mid+.61);
      }
      for(let i=0;i<n;i++){
        const a=i*bay;
        box(f,beams,a,a+.085,5.76,7.23,d-.148,d+.148);
        box(f,alloy,a,a+.13,6.71,7.81,d-.24,d+.24);
        box(f,bolts,a-.065,a+.193,6.83,7.15,d-.275,d+.275);
      }
    }
    box(f,beams,0,len,7.15,7.84,-.31,.31);
    for(let a=1;a<len-3.1;a+=8)for(const d of [-8.23,-4.37,4.37,8.23])
      add(f,paint,slab,a+1.5,7.174,d,3,1,.116);
    // Full acoustic hood across the intersection. Cross-sections have
    // vertical plinths, quarter-circle shoulders and a gently crowned roof.
    const half=[[clearSpan,7.22],[clearSpan,8.22]];
    if(covered){
      const r=3.55;
      for(let j=0;j<=7;j++){
        const a=quarter*j/7;
        half.push([clearSpan-r+r*Math.cos(a),9.27+r*Math.sin(a)]);
      }
      half.push([6.1,13.08],[3.1,13.23],[0,13.28]);
    } else half.push([clearSpan-.23,9.87],[clearSpan-.56,10.47]);
    for(const side of [-1,1]){
      for(let j=1;j<half.length;j++){
        const [d0,y0]=half[j-1],[d1,y1]=half[j],dy=y1-y0,dd=side*(d1-d0);
        const depth=side*(d0+d1)/2,h=(y0+y1)/2, span=Math.hypot(dy,dd);
        const section=f.clone().multiply(new Matrix4().makeTranslation(0,h,depth))
          .multiply(new Matrix4().makeRotationX(Math.atan2(dd,dy)));
        if(j===1)box(section,lower,0,len,-span*.5,span*.5,-.055,.055);
        else add(section,(j===2||j===4)?blue:clear,flat,len/2,0,0,len,span,1);
        // Longitudinal lock rails follow actual panel breaks, independent
        // of the mesh tessellation along each arch.
        if(j===1 || j===2 || j===6 || j>=9 || j===half.length-1)
          box(section,alloy,0,len,span*.5-.055,span*.5+.055,-.066,.066);
        for(let i=0;i<=n;i++){
          const a=i*bay;
          if(i===n && k<centre.length-1 && !(covered&&k===5))continue;
          const w=i%4===0?.099:.063;
          box(section,i%4===0?bolts:alloy,a-w,a+w,-span*.5-.023,span*.5+.023,-.088,.088);
        }
      }
      if(covered)for(let a=bay*.5;a<len;a+=bay*3) {
        const z=side*8.43;
        box(f,bolts,a-1.03,a+1.03,12.59,12.84,z-.16,z+.16);
        box(f,marker,a-.93,a+.93,12.56,12.59,z-.127,z+.127);
      }
    }
  }
  // Cap mouldings directly over the retained piers (two staggered rows).
  const pierMesh=doc.getRoot().listNodes().find(n=>n.getName().startsWith('路网 · 高架桥墩 / '))?.getMesh();
  if(pierMesh){
    const a=pierMesh.listPrimitives()[0].getAttribute('POSITION').getArray();
    // Top corners occur in groups per unit cube but may be indexed in a
    // different order after export. Cluster them instead of using vertex IDs.
    const caps=[];
    for(let i=0;i<a.length;i+=3) {
      if(a[i+1]<5.5)continue;
      let group=caps.find(p=>Math.hypot(a[i]-p[0][0],a[i+2]-p[0][1])<4.2);
      if(!group){group=[];caps.push(group)}
      group.push([a[i],a[i+2]]);
    }
    for(const g of caps) {
      const xs=g.map(p=>p[0]),zs=g.map(p=>p[1]);
      const x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2;
      const f=frame(x,z,1,x<110?.041:.016);
      for(let j=0;j<4;j++) box(f,beams,-1.76-j*.081,1.76+j*.081,4.69+j*.18,4.87+j*.18,-1.2-j*.62,1.2+j*.62);
      for(const sign of [-1,1]) {
        box(f,beams,-1.72,1.72,.1,4.7,sign*.93-.064,sign*.93+.064);
        box(f,dark,-1.4,1.4,4.27,4.32,sign*.99-.029,sign*.99+.029);
      }
      box(f,dark,-1.96,1.96,5.41,5.55,-3.03,3.03);
      box(f,bolts,1.72,1.83,.6,4.72,-.085,.085);
    }
  }
  finish();
}

export async function buildDennis(doc) {
  const names = new Set(doc.getRoot().listNodes().map(n=>n.getName()));
  if (!names.has('Colab_GI_Carrier') || names.has('丹尼斯百货 · 花园路店')) return;
  departmentStore(doc);
  viaduct(doc);
}
