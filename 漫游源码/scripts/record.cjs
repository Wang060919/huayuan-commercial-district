// Step the webpage's own film clock so GPU throughput cannot drop or duplicate frames.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const { existsSync } = require('node:fs');
const fs=require('node:fs/promises');

async function record(){
  const folder=path.resolve(process.argv[2] || path.join(__dirname,'../../新版-Colab升级优化版'));
  const output=path.join(folder,'花园路商圈·建筑巡游.mp4');
  const ambient=process.argv[3];
  const temporary=path.join(folder,'.巡游-'+process.pid+'.mp4');
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,
    args:process.platform==='win32'?['--use-angle=d3d11']:[]});
  let encoder, finished;
  try{
    const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    await page.route(/^https?:/,route=>{errors.push('Unexpected dependency: '+route.request().url());return route.abort();});
    const htmlFile = existsSync(path.join(folder, '商圈漫游-Colab升级版.html'))
      ? '商圈漫游-Colab升级版.html'
      : '商圈漫游.html';
    await page.goto(pathToFileURL(path.join(folder, htmlFile)).href+'?film=1');
    await page.waitForFunction(()=>window.modelReady,null,{timeout:180000});
    const duration=await page.evaluate(()=>window.filmDuration);
    const frames=Math.round(duration*60);
    const cdp=await page.context().newCDPSession(page);
    const audioArgs=ambient ? ['-stream_loop','-1','-i',path.resolve(ambient),'-map','0:v','-map','1:a:0',
      '-af','afade=t=in:d=0.25,afade=t=out:st='+Math.max(0,duration-.85)+':d=0.85',
      '-c:a','aac','-b:a','192k','-metadata:s:a:0','title=花园路环境声'] : ['-an'];
    encoder=spawn(process.env.FFMPEG_BIN||'ffmpeg',['-hide_banner','-loglevel','error','-f','image2pipe','-framerate','60',
      '-c:v','mjpeg','-i','pipe:0',...audioArgs,'-t',String(duration),'-c:v','libx264','-preset','fast','-crf','16',
      '-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      '-metadata','title=花园路商圈 · 建筑巡游','-movflags','+faststart',temporary],
      {stdio:['pipe','ignore','inherit'],windowsHide:true});
    finished=new Promise((resolve,reject)=>{
      encoder.once('error',reject);
      encoder.once('close',code=>code===0?resolve():reject(new Error('FFmpeg exited '+code)));
    });
    finished.catch(()=>{});
    encoder.stdin.on('error',()=>{});
    for(let i=0;i<frames;i++){
      await page.evaluate(t=>window.renderFilm(t),i/60);
      if(errors.length) throw new Error(errors.join('\n'));
      const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:97,fromSurface:true});
      await new Promise((resolve,reject)=>encoder.stdin.write(Buffer.from(data,'base64'),e=>e?reject(e):resolve()));
      if(i%180===0) console.log(i+'/'+frames);
    }
    encoder.stdin.end();
    await finished;
    await fs.rename(temporary,output);
    console.log(frames+' frames, '+duration.toFixed(2)+' s, '+output);
  }finally{
    if(encoder && encoder.exitCode===null) encoder.kill();
    await finished?.catch(()=>{});
    await browser.close();
    await fs.rm(temporary,{force:true});
  }
}
record().catch(e=>{console.error(e);process.exitCode=1;});
