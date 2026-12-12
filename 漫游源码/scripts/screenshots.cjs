// NODE_PATH may point to an existing Playwright installation.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { existsSync } = require('node:fs');
const fs = require('node:fs/promises');

const folder = path.resolve(process.argv[2] || path.join(__dirname, '../../新版-Colab升级优化版'));
const output = path.resolve(process.argv[3] || path.join(folder, '效果预览'));
const width = Number(process.argv[4] || 3840);
const shots = [
  ['north', '正弘城建筑近景', 7.33],
  ['facade', '正弘城转角幕墙', 2.5],
  ['entry', '正弘城入口广场', 2.5],
  ['dongfeng', '东风路站F口', 2.5],
  ['bank', '交通银行钟楼近景', 2.5],
  ['bankReflection', '交通银行雨后倒影', 2.5],
  ['south', '国贸360建筑全景', 24.25],
  ['guomaoEast', '国贸360花园路侧', 2.5],
  ['corner', '国贸360街角近景', 20.25],
  ['all', '商圈蓝调鸟瞰', 16.3],
];

const details = [
  ['正弘城入口雕塑', [223,4.4,-754], [218.4,4.55,-737.6], 43],
  ['正弘城双塔幕墙', [198,133,-757], [137,127,-714], 29],
  ['交通银行科林斯柱廊', [256,14,-758], [300,22,-709], 28],
  ['雕塑支座与铺装收口', [220.8,1.38,-742.3], [218.5,.68,-738.5], 32],
  ['国贸折板转角', [225.5,18,606], [219.6,17.8,599.4], 34],
  ['交通银行四面钟与铜穹顶', [278,39,-734], [307.5,53,-705.54], 28],
];

async function contactSheet(browser,page){
  const hideCredit = await page.addStyleTag({content:'.credit{display:none!important}'});
  const panels=[];
  for(const [title,eye,aim,fov] of details){
    await page.evaluate(args=>window.renderDetail(...args),[eye,aim,fov]);
    const jpeg=await page.screenshot({type:'jpeg',quality:98});
    panels.push([title,'data:image/jpeg;base64,'+jpeg.toString('base64')]);
  }
  const board=await browser.newPage();
  try{
    const data=await board.evaluate(async({width,panels})=>{
      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=Math.round(width*9/16);
      const ctx=canvas.getContext('2d');
      ctx.scale(width/3840,canvas.height/2160);
      ctx.fillStyle='#101b25';ctx.fillRect(0,0,3840,2160);
      ctx.fillStyle='#f0ede6';ctx.font='600 68px "Microsoft YaHei", sans-serif';
      ctx.fillText('花园路商圈 · 建筑构造细节',72,124);
      const panelW=1216,panelH=824;
      for(const [i,[title,src]] of panels.entries()){
        const image=new Image();
        image.src=src;
        await image.decode();
        const x=72+i%3*(panelW+24),y=190+Math.floor(i/3)*966;
        const cropWidth=image.height*panelW/panelH;
        ctx.drawImage(image,(image.width-cropWidth)/2,0,cropWidth,image.height,x,y,panelW,panelH);
        ctx.fillStyle='#e8e5df';ctx.font='500 40px "Microsoft YaHei", sans-serif';
        ctx.fillText(title,x,y+panelH+61);
      }
      ctx.fillStyle='#b4bbc0';ctx.font='27px "Microsoft YaHei", sans-serif';
      ctx.fillText('模型与纹理来源详见《商圈漫游》模型说明',72,2114);
      return canvas.toDataURL('image/jpeg',.96).split(',')[1];
    },{width,panels});
    const dir=path.join(output,'细节对照');
    await fs.mkdir(dir,{recursive:true});
    await fs.writeFile(path.join(dir,'建筑构造细节.jpg'),Buffer.from(data,'base64'));
  }finally{await board.close(); await hideCredit.evaluate(el => el.remove());}
}

async function capture() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--disable-dev-shm-usage', '--enable-gpu', '--use-gl=angle', process.platform==='win32'?'--use-angle=d3d11':'--use-angle=gl'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width, height: Math.round(width * 9 / 16) },
      deviceScaleFactor: 1, reducedMotion: 'reduce',
    });
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
    page.on('console', msg => {
      if (msg.type() === 'error') { errors.push(msg.text()); console.error(msg.text()); }
    });
    await page.route(/^https?:/, request => {
      errors.push(request.request().url());
      return request.abort();
    });
    const htmlFile = existsSync(path.join(folder, '商圈漫游-Colab升级版.html'))
      ? '商圈漫游-Colab升级版.html'
      : '商圈漫游.html';
    await page.goto(pathToFileURL(path.join(folder, htmlFile)).href + '?film=1');
    await page.waitForFunction(() => window.modelReady, null, { timeout: 150000 });
    await page.addStyleTag({content:'header,.lower,.hint,.pins,.veil,.line{display:none!important}'});
    async function shoot(key, name, time) {
      await page.evaluate(([id, t]) => window.renderStill(id, t), [key,time]);
      await page.screenshot({path:path.join(output, name+'.jpg'), type:'jpeg', quality:96});
      console.log(key, name);
    }
    for (const shot of shots) await shoot(...shot);
    await contactSheet(browser,page);
    async function setWeather(time, key) {
      await page.evaluate(([time, key]) => {
        document.querySelector('[data-time="' + time + '"]').click();
        document.querySelector('[data-weather="' + key + '"]').click();
      }, [time, key]);
      // Both the lighting and precipitation transitions run for 1200 ms.
      await page.waitForTimeout(1500);
    }
    await setWeather(0, 'clear');
    await shoot('guomaoAerial', '国贸360北区俯瞰', 2.5);
    await shoot('guomaoArc', '国贸360内街弧屏', 2.5);
    await shoot('dennis', '丹尼斯与农业路高架', 2.5);
    await shoot('kaixuan', '凯旋广场双塔日景', 2.5);
    await shoot('guanhutun', '关虎屯站H口', 2.5);
    await setWeather(2, 'clear');
    await shoot('skyline', '花园路天际线', 2.5);
    await shoot('kaixuan', '凯旋广场双塔蓝调', 2.5);
    await shoot('shixi', '东风路西段', 2.5);
    await shoot('shixiStreet', '东风路沿街橱窗', 2.5);
    await shoot('wanda', '万达坊沿街入口', 2.5);
    await setWeather(3, 'drizzle');
    await shoot('streetCorner', '正弘城街面仰视·雨夜', 2.5);
    await setWeather(2, 'snow');
    await shoot('facade', '正弘城转角幕墙·雪天', 2.5);
    await shoot('entry', '正弘城入口广场·雪天', 2.5);
    await shoot('bank', '交通银行钟楼·雪天', 2.5);
    if (errors.length) throw new Error(errors.join('\n'));
  } finally {
    await browser.close();
  }
}
capture().catch(error => { console.error(error); process.exitCode=1; });
