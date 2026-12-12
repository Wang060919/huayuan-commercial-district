// Shared metre-scale Y-up tailoring block. Face corners remain indexed through
// the cuff, wrist, chin and hairline, so the outline reads continuously.
export const palettes = [
  [0x766657,0x685849,0x45464a,0x302e2e,0xc79e83,0x3b302b,0x65584d],
  [0x495563,0x3d4653,0x373b40,0x282b2e,0xb38a70,0x312825,0x505663],
  [0x788074,0x626b61,0x464741,0x38352e,0xc69779,0x49372e,0x687062],
  [0xa38d71,0x87755f,0x44454b,0x352e2a,0xab826d,0x352b26,0x917e65],
];

export function adultMesh(style = 0, phase = 0, effort = 0, umbrella = false) {
  const points = [], faces = [], finishes = [];
  const tau = 2 * Math.PI;
  const { sin, cos } = Math;
  const wave = sin(phase) * effort;
  const long = style % 2 === 0;
  const breadth = style === 1 ? 1.055 : style === 2 ? .94 : 1;
  function tri(a,b,c,finish) { faces.push([a,b,c]); finishes.push(finish); }
  function loft(rows, sides, pose, contour = (p) => p) {
    const start = points.length;
    for (const [row, [h,rx,rz,x,z,finish]] of rows.entries()) {
      for (let j=0; j<sides; j++) {
        const angle = tau*j/sides;
        const p = contour([x + rx*sin(angle), h, z + rz*cos(angle)], row, angle);
        points.push(pose(p));
        if (row === 0) continue;
        const a = start+(row-1)*sides+j, b = start+(row-1)*sides+(j+1)%sides;
        tri(a,b,b+sides,finish);
        tri(a,b+sides,a+sides,finish);
      }
    }
    const end = start+(rows.length-1)*sides;
    for (let j=1;j<sides-1;j++) {
      tri(start,start+j+1,start+j,rows[0][5]);
      tri(end,end+j,end+j+1,rows.at(-1)[5]);
    }
  }
  const identity = p => p;
  // Tailored coat, collar, throat, jaw and cranium. The head above the
  // chin measures 226 mm within a 1.749 m standing figure (7.74 heads).
  loft([
    [long ? .665 : .752,.225,.144,0,-.004,0],
    [.858,.211,.14,0,-.005,0], [1.025,.19,.129,0,-.005,0],
    [1.069,.177,.124,0,.003,0], [1.173,.171,.126,0,.006,0],
    [1.302,.202,.143,0,.007,0], [1.399,.218,.122,0,.001,0],
    [1.44,.171,.086,0,.007,0], [1.477,.082,.074,0,.008,1],
    [1.498,.068,.067,0,.012,1], [1.505,.047,.050,0,.013,4],
    [1.535,.048,.049,0,.012,4], [1.536,.040,.048,0,.038,4],
    [1.559,.064,.079,0,.020,4], [1.610,.075,.093,0,.009,4],
    [1.662,.080,.092,0,.006,4], [1.686,.082,.097,0,.001,4],
    [1.723,.077,.086,0,-.003,5], [1.750,.053,.063,0,-.006,5],
    [1.762,.019,.032,0,-.008,5]
  ],12,identity,([x,h,z],row,a) => {
    if(row<8) {
      const fold = row<3 ? .007*cos(a*5+.7) : 0;
      x=x*breadth+sin(a)*fold;
      z+=cos(a)*fold + wave*sin(a)*Math.max(0,1.13-h)*.27;
      if(row===0) h+=.051*Math.max(0,-cos(a))**8;
    }
    if(row===14) z+=.025*Math.max(0,cos(a))**30;
    const back = ((1-cos(a))/2)**.82;
    if(row===14) h-=.022*back;
    if(row===15) h-=.061*back;
    if(row===16) h-=.078*back;
    return [x,h,z];
  });
  // Tailor the lapels against the actual faceted chest. Sampling its height
  // prevents long diagonal triangles disappearing behind the coat front.
  const chest = faces.filter(face=>face.every(i=>points[i][1]>1.02 && points[i][1]<1.5 && points[i][2]>=0));
  function chestDepth(x,h) {
    let front = -.15;
    for (const [ia,ib,ic] of chest) {
      const [a,b,c] = [points[ia],points[ib],points[ic]];
      const bx=b[0]-a[0], bh=b[1]-a[1], cx=c[0]-a[0], ch=c[1]-a[1];
      const det=bx*ch-cx*bh;
      if(Math.abs(det)<1e-7) continue;
      const u=((x-a[0])*ch-(h-a[1])*cx)/det, v=((h-a[1])*bx-(x-a[0])*bh)/det;
      if(u<-.00001 || v<-.00001 || u+v>1.00001) continue;
      front=Math.max(front,a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]));
    }
    return front;
  }
  const lapel = [[1.193,.020,.022],[1.269,.035,.078],[1.350,.048,.135],
    [1.376,.049,.145],[1.387,.051,.110],[1.395,.053,.141],
    [1.415,.055,.143],[1.436,.058,.111],[1.462,.060,.067]];
  for (const side of [-1,1]) {
    const first=points.length, across=5;
    const rows=[];
    for(let i=0;i<lapel.length-1;i++) {
      const a=lapel[i], b=lapel[i+1], steps=Math.ceil((b[0]-a[0])/.015);
      for(let k=0;k<steps;k++) rows.push(a.map((v,j)=>v+(b[j]-v)*k/steps));
    }
    rows.push(lapel.at(-1));
    for(const [row,[h,left,right]] of rows.entries()) {
      for(let j=0;j<across;j++) {
        const x=side*breadth*(left+(right-left)*j/(across-1));
        const z=chestDepth(x,h)+.0035+.0025*Math.sin(j*Math.PI/(across-1));
        points.push([x,h,z]);
        if(!j || !row) continue;
        const d=first+row*across+j,c=d-1,a=c-across,b=a+1;
        if(side>0) {tri(a,b,d,6);tri(a,d,c,6);}
        else {tri(a,d,b,6);tri(a,c,d,6);}
      }
    }
  }
  const ankles=[];
  for (const side of [-1,1]) {
    // Leg swung from hip with lower-leg flexion around the moving knee.
    const thigh=.44*wave*side;
    const shank=thigh-.72*Math.max(0,cos(phase)*side)*effort;
    function leg([x,h,z]) {
      const hip=.895, knee=.472;
      const angle=h>=knee?thigh:shank;
      const pivot=h>=knee?hip:knee;
      const ky=h>=knee?hip:hip+(knee-hip)*cos(thigh);
      const kz=h>=knee?0:(hip-knee)*sin(thigh);
      return [x,ky+(h-pivot)*cos(angle)+z*sin(angle),kz-(h-pivot)*sin(angle)+z*cos(angle)];
    }
    // Trouser break and shoe upper share one ankle seam.
    const legStart=points.length;
    loft([
      [.013,.054,.129,.099*side,.047,3], [.037,.061,.139,.099*side,.046,3],
      [.067,.059,.121,.099*side,.038,3], [.095,.050,.069,.099*side,-.004,3],
      [.111,.055,.071,.099*side,-.004,2], [.185,.052,.055,.100*side,-.012,2],
      [.355,.063,.067,.100*side,-.019,2], [.472,.063,.064,.096*side,.005,2],
      [.559,.071,.072,.092*side,-.003,2], [.719,.083,.091,.089*side,-.005,2],
      [.881,.092,.096,.086*side,-.013,2]
    ],8,leg);
    ankles.push(...points.slice(legStart,legStart+16).map(p=>p[1]));
    const armAngle=umbrella && side>0 ? 0 : -.38*wave*side;
    function arm([x,h,z]) {
      if (umbrella && side>0 && h<1.14) {
        // Flex the forearm towards the grip while the other arm swings.
        const bend=1.91, dh=h-1.14;
        return [x*breadth,1.14+dh*cos(bend)+(z+.022)*sin(bend),
          -.022-dh*sin(bend)+(z+.022)*cos(bend)];
      }
      const dh=h-1.386;
      return [x*breadth,1.386+dh*cos(armAngle)+z*sin(armAngle),-dh*sin(armAngle)+z*cos(armAngle)];
    }
    loft([
      [.837,.019,.027,side*.238,.045,4], [.865,.029,.039,side*.238,.043,4],
      [.911,.028,.038,side*.237,.045,4], [.943,.025,.029,side*.235,.038,4],
      [.945,.046,.050,side*.235,.035,1], [.973,.047,.050,side*.235,.030,1],
      [1.086,.054,.056,side*.238,.004,0], [1.139,.057,.064,side*.23,-.022,0],
      [1.272,.065,.072,side*.217,-.010,0], [1.364,.068,.079,side*.198,.003,0],
      [1.407,.047,.062,side*.185,0,0], [1.424,.022,.029,side*.174,.002,0]
    ],8,arm);
  }
  if (umbrella) {
    // Keep the grip, ferrule and scalloped fabric on the same animated rig.
    const cx=.238*breadth, cz=.196;
    const tilt=([x,y,z])=>[x-.073*(y-1.28),y,z-.129*(y-1.28)];
    loft([[1.19,.019,.019,cx,cz,3],[1.365,.019,.019,cx,cz,3],
      [1.368,.008,.008,cx,cz,5],[2.15,.008,.008,cx,cz,5]],8,tilt);
    loft([[1.843,.573,.573,cx,cz,3],[1.858,.574,.574,cx,cz,3],
      [1.987,.463,.463,cx,cz,7],[2.064,.28,.28,cx,cz,7],
      [2.109,.044,.044,cx,cz,7],[2.12,.014,.014,cx,cz,5]],32,tilt,
      ([x,y,z],row,a)=>[x,y+(row<3?.012:0)*(1-cos(a*8)),z]);
  }
  const clearance=Math.min(...ankles);
  for (const p of points) p[1]-=clearance;
  return {points,faces,finishes};
}
