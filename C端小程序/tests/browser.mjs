#!/usr/bin/env node
// 可选浏览器验收。只读查找本机 Playwright，不安装包，不启动服务器。
import assert from 'node:assert/strict';
import { chrome, engines } from './chromium.mjs';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { checkpoint, DISCLAIMER, SCENES, HYPOTHESIS, SCANS, runSuite } from '../src/domain.mjs';
import { POLICY_NOTICE, PRESETS } from '../src/policies.mjs';
import { qrSvg } from '../src/qr.mjs';

const suite = runSuite();
const zxing = !spawnSync('ZXingReader',['-help']).error;
const folder = mkdtempSync(join(tmpdir(),'twinflow-offline-'));
const name = 'TwinFlow智巡-C端随行小程序.html';
const url = pathToFileURL(join(folder,name)).href;
copyFileSync(process.env.TWINFLOW_OUT ? resolve(process.env.TWINFLOW_OUT,name) : new URL('../'+name,import.meta.url),join(folder,name));

async function exercise(browser,out,width,height,quick=false) {
  const mobile = width<1080;
  const ctx = await browser.newContext({ viewport:{width,height}, isMobile:mobile, hasTouch:mobile,
    offline:true, locale:'zh-CN', reducedMotion:'reduce' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(4000);
  const errors=[], requests=[];
  let checks=0, decoded=0;
  p.on('console',m => { if (m.type()==='error') errors.push(m.text()); });
  p.on('pageerror',e=>errors.push(e.stack||e.message));
  p.on('request',r=>requests.push(r.url()));
  await p.clock.install();
  await p.goto(url);
  const loc = selector => p.locator(selector);
  const act = (key,value,root='#phone') => loc(`${root} [data-act="${key}"]${value===undefined?'':'[data-val="'+value+'"]'}`);
  const click = async (key,value,root) => {
    const target=act(key,value,root);
    if (mobile) await target.first().tap();
    else await target.first().click();
  };
  const has = async (selector,txt) => {
    const actual=await loc(selector).first().innerText();
    assert.ok(actual.includes(txt),`${width} ${selector} 缺少 ${txt} · ${actual}`);
  };
  const frame = () => p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const verify = async (tag,shot=false) => {
    await frame();
    const problems=await p.evaluate(()=>{
      const visible = e => e.getBoundingClientRect().width && getComputedStyle(e).visibility!=='hidden';
      const report=[];
      const rect = e => e.getBoundingClientRect();
      const label = e => e.getAttribute('aria-label')||e.textContent.trim().slice(0,30);
      const phone = rect(document.querySelector('#phone'));
      if (phone.left<0||phone.right>innerWidth+1||phone.bottom>innerHeight+1) report.push('手机超出视口');
      if (document.documentElement.scrollWidth>innerWidth) report.push('页面横向溢出');
      const push = document.querySelector('#push .policyCard');
      if (push) {
        const a=rect(push), nav=rect(document.querySelector('#nav')), sheet=rect(document.querySelector('#sheet'));
        if (a.top<nav.bottom || a.left<phone.left || a.right>phone.right || a.bottom>sheet.top+1)
          report.push(['横幅越界或遮挡胶囊栏/抽屉',a.top,nav.bottom,a.bottom,sheet.top]);
        if (push.scrollHeight>push.clientHeight+2) report.push('推送内容未完整展示');
        for (const b of push.querySelectorAll('button')) {
          const box=rect(b);
          if (!b.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))
            report.push(['横幅操作被遮挡',label(b)]);
        }
        const dialog = document.querySelector('#modal:not([hidden]) .dialog');
        if (dialog && rect(dialog).top<a.bottom) report.push('横幅遮挡行程确认');
      }
      const navButtons=[...document.querySelectorAll('.navInner button')];
      for (const button of navButtons) {
        if (rect(button).left<phone.left || rect(button).right>phone.right+1)
          report.push(['胶囊栏操作超出手机',label(button)]);
      }
      for (const e of document.querySelectorAll('body *:not(svg *):not(svg):not(.bezel):not(#you)')) {
        if (visible(e) && e.clientWidth && e.scrollWidth>e.clientWidth+2)
          report.push([e.id||e.className,label(e),'过宽',e.scrollWidth-e.clientWidth]);
        if (visible(e) && e.matches('button, .badge, .judgeTitle, .perk, .notice') && e.scrollHeight>e.clientHeight+3)
          report.push([label(e),'文字超高',e.scrollHeight-e.clientHeight]);
      }
      const mapItems=[...document.querySelectorAll('#mapTools button,.mapKey,.scale,.mapPin,.tourLabel,#map text')].filter(visible);
      for (let i=0;i<mapItems.length;i++) for (const other of mapItems.slice(i+1)) {
        const a=rect(mapItems[i]),b=rect(other);
        if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>2 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)
          report.push(['地图遮挡',label(mapItems[i]),label(other)]);
      }
      return report;
    });
    if (out && (shot || problems.length)) await p.screenshot({path:join(out,`${width}-${tag}.png`)});
    assert.deepEqual(problems,[],`${width}×${height} ${tag} 布局异常 ${JSON.stringify(problems)}`);
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[url]);
    checks++;
  };
  const menu = () => click('menu',undefined,'#nav');
  const reset = async () => {
    if (mobile) await menu();
    await click('reset',undefined,mobile?'#modal':'#top');
    await frame();
  };
  const scene = async i => {
    if (mobile) await menu();
    await click('scene',SCENES[i].sec,mobile?'#modal':'#events');
    await frame();
  };
  const drag = async dy => {
    const b=await loc('#grip').boundingBox();
    await p.mouse.move(b.x+b.width/2,b.y+10);
    await p.mouse.down();
    await p.mouse.move(b.x+b.width/2,b.y+10+dy,{steps:5});
    await p.mouse.up();
    await frame();
  };

  async function checkQr(store) {
    const token = await loc('.pass code').innerText();
    assert.match(token,new RegExp('^LIVE_'+store+'_'));
    assert.equal(await loc('.pass .qr path').getAttribute('d'),qrSvg(token).match(/ d="([^"]+)"/)[1]);
    if (zxing) {
      const png=join(folder,'ticket.png');
      await loc('.pass .qr').screenshot({path:png});
      const r=spawnSync('ZXingReader',[png],{encoding:'utf8'});
      assert.equal(r.status,0,r.stderr);
      assert.ok(r.stdout.includes(token),r.stdout);
      decoded++;
    }
    return token;
  }
  const countUnread = async n => {
    assert.equal(await loc('#nav .unread').count(),n ? 1 : 0);
    if (n) assert.equal(await loc('#nav .unread').innerText(),String(n));
  };
  const audience = async i => {
    const expected = checkpoint(suite,SCENES[i].sec).waiting;
    assert.equal(await loc('#audience').textContent(),`当前排队 ${expected} 组 · 示范手机另计`);
  };
  const demoPush = async (store='S03') => {
    if (mobile) {
      await menu();
      await has('#modal','模拟推送一条优惠政策');
      await click('demoPush',undefined,'#modal');
    } else await click('presetPush',store,'#dispatch');
  };

  async function exercisePolicies() {
    await click('inbox');
    await has('#modal','暂时没有排队优惠');
    await click('close');
    await audience(1);
    await p.emulateMedia({reducedMotion:'no-preference'});
    const benefit = mobile ? PRESETS.S03.benefit : '双人餐立减 ¥12 + 赠热饮';
    const store = mobile ? 'S03' : 'S04';
    if (mobile) await demoPush();
    else {
      await has('#dispatch',POLICY_NOTICE);
      assert.equal(await loc('#policyStore option').count(),11);
      await loc('#policyStore').selectOption(store);
      await loc('#policyBenefit').fill(benefit);
      await loc('#policyDuration').selectOption('20');
      await loc('#policyQuota').selectOption('2');
      await click('sendPolicy',undefined,'#dispatch');
    }
    assert.equal(await loc('#push .policyCard').evaluate(async card=>{
      const name = getComputedStyle(card).animationName;
      await Promise.all(card.getAnimations().map(a=>a.finished));
      return name;
    }),'push-in');
    await p.emulateMedia({reducedMotion:'reduce'});
    await verify('policy-banner',true);
    await has('#push','已进入正弘城排队');
    await has('#push',POLICY_NOTICE);
    await has('#push',benefit);
    await has('#push','预计较热店省');
    await has('#push',mobile?'剩 3 桌名额':'剩 2 桌名额');
    const time = await loc('#push time').innerText();
    assert.match(time,mobile?/^(15:00|14:5\d)$/:/^(20:00|19:5\d)$/);
    await countUnread(1);
    assert.equal(await loc('#conversion .ok').count(),1);
    await click('claimPolicy',undefined,'#push');
    await verify('policy-walk',true);
    await has('#sheetBody','原店排号已冻结保留');
    await has('#sheetBody .couponCard',benefit);
    await has('#sheetBody .couponCard',POLICY_NOTICE);
    await has('#sheetBody .couponCard','已领券锁桌');
    assert.equal(await loc('#pins .dest').getAttribute('data-val'),store);
    assert.equal(await loc('#conversion .ok').count(),2);
    await has('#conversion',mobile?'剩 2/3':'剩 1/2');
    await countUnread(0);
    await click('inbox');
    await has('#modal .policyCard','已领券锁桌');
    assert.equal(await act('claimPolicy',undefined,'#modal').count(),0);
    await click('policyRoute',undefined,'#modal');
    await click('checkIn');
    await has('.pass .couponCard',benefit);
    await has('.pass .couponCard','已核销');
    await has('.pass .couponCard',POLICY_NOTICE);
    const token = await checkQr(store);
    const before = await loc('.passMetrics').innerText();
    await verify('policy-wallet',true);
    assert.equal(await loc('#conversion .ok').count(),3);
    await scene(0);
    await audience(0);
    await has('.pass',token);
    assert.equal(await loc('.passMetrics').innerText(),before);
    await countUnread(1);
    assert.equal(await loc('#push article').count(),0);
    await click('inbox');
    await has('#modal','已核销');
    await verify('policy-redeemed');
    await click('close');
    await click('reset',undefined,'#sheetBody');

    await click('stroll');
    await has('#push',PRESETS.S03.title);
    await click('dismissPush');
    await countUnread(1);
    await scene(1); // 同场景、同店不二次提醒
    assert.equal(await loc('#push article').count(),0);
    await countUnread(1);
    for (const [i,title] of [[0,PRESETS.S05.title],[2,PRESETS.S04.title],[3,'就近错峰礼']]) {
      await scene(i);
      await audience(i);
      await has('#push',title);
      await verify('policy-scene-'+i);
    }
    await countUnread(4);
    await click('inbox');
    await countUnread(0);
    assert.equal(await loc('.policyHistory article').count(),4);
    await has('.policyHistory','可领取');
    await verify('policy-inbox',true);
    await click('policyRoute','3','#modal');
    assert.equal(await loc('#pins .dest').getAttribute('data-val'),'S04');
    assert.ok(await loc('#map .flow').count());
    await has('.chosen .routePolicy',PRESETS.S04.benefit);
    await verify('policy-route',true);
    await click('claimPolicy','3','#sheetBody');
    await has('.couponCard',PRESETS.S04.benefit);
    await click('cancel');
    await has('#sheetBody','留守原店');
    await has('#conversion','已退回原号');
    await click('inbox');
    await has('.policyHistory [data-policy="3"]','可领取');
    await click('close');
    await reset();

    // 热店排号仍在，移动到真实的 H 口后重算。夜间 S08 从此处可达，需走地面 134 秒。
    await scene(3);
    await click('stroll');
    await has('#push','就近错峰礼');
    await click('switchAI');
    await click('entry','jh');
    await has('#push',PRESETS.S08.title);
    await verify('policy-night',true);
    await click('policyRoute',undefined,'#push');
    await has('.chosen','淋雨 134 秒');
    await click('claimPolicy',undefined,'#sheetBody');
    await has('.couponCard',PRESETS.S08.benefit);
    await has('#sheetBody','原店排号已冻结保留');
    await click('cancel');
    await has('#sheetBody','北核热门正餐');
    await verify('policy-origin');
    await reset();

    // 强推不合规门店。手机单屏也用同一历史政策复核偏好变化后的拦截。
    if (mobile) {
      await scene(2);
      await click('stroll');
      await has('#push',PRESETS.S04.title);
      await click('dismissPush');
      await click('switchAI');
      await click('rain','0');
      await click('inbox');
      await has('.policyHistory [data-policy="1"]','当前条件不符');
      await click('claimPolicy','1','#modal');
    } else {
      await click('needs');
      await click('rain','0');
      await demoPush('S08');
      await has('#push',PRESETS.S08.benefit);
      await verify('policy-forced',true);
      await click('claimPolicy',undefined,'#push');
    }
    await has('#modal','引擎安全拦截');
    await has('#modal','RAIN_LIMIT_EXCEEDED');
    await has('#modal','雨中露天超限');
    await has('#modal',POLICY_NOTICE);
    await has('#conversion','引擎安全拦截');
    await verify('policy-blocked',true);
    await click('alternative');
    await has('.chosen','正弘 B1 暖食');
    assert.equal(await loc('.routePolicy,.couponCard').count(),0);
    await verify('policy-recovery');
    await reset();

    if (!mobile) {
      const longText = '热饮与餐点组合优惠'.repeat(4);
      await loc('#policyBenefit').fill(longText);
      await click('sendPolicy',undefined,'#dispatch');
      await has('#push',longText.slice(0,32));
      await verify('policy-long',true);
      await click('claimPolicy',undefined,'#push');
      await verify('policy-long-walk');
      await click('cancel');
      await reset();
    }

    if (!mobile) await loc('#policyDuration').selectOption('10');
    await demoPush();
    await demoPush();
    await countUnread(2);
    await verify('policy-repeat');
    await p.clock.fastForward((mobile ? 15 : 10)*60000 + 500);
    await frame();
    await has('#push','已过期');
    assert.ok(await act('claimPolicy',undefined,'#push').isDisabled());
    await click('inbox');
    assert.equal(await loc('.policyHistory [data-act=claimPolicy]:disabled').count(),2);
    await verify('policy-expired',true);
    await click('policyRoute','1','#modal');
    await has('.routePolicy','已过期');
    assert.equal(await act('claimPolicy',undefined,'#sheetBody').count(),0);
    await reset();

    await demoPush();
    await click('claimPolicy',undefined,'#push');
    await scene(0);
    await countUnread(1);
    await has('.couponCard',PRESETS.S03.benefit);
    assert.equal(await loc('#push article,#modal .dialog').count(),0);
    await verify('policy-silent');
    if (!mobile) {
      await click('stopDemo');
      await demoPush('S05');
      await has('#push','保留原行程');
      await has('#modal','继续前往');
      await verify('policy-idle',true);
      await click('dismissPush');
      await click('resume');
    }
    await click('cancel');
    await click('inbox');
    await has('.policyHistory [data-policy="1"]','可领取');
    await click('claimPolicy','1','#modal');
    await has('.couponCard',PRESETS.S03.benefit);
    await verify('policy-reclaim');
    await click('cancel');
    await reset();
    await countUnread(0);
    await verify('policy-reset');

    // 23:00 两家热店均已停号，示范手机仍然能收到手动通知，但不能生成原号或锁桌。
    if (mobile) await menu();
    const timeSlider = loc((mobile?'#modal':'#events')+' input[type=range]');
    await timeSlider.focus();
    await p.keyboard.press('End');
    await has('#nav','23:00');
    await demoPush();
    await has('#push','热店已停号');
    await verify('policy-closed');
    await click('claimPolicy',undefined,'#push');
    await has('#modal','STORE_CLOSED');
    assert.equal(await act('alternative',undefined,'#modal').count(),0);
    await verify('policy-closed-reason');
    await click('close');
    await reset();
  }

  try {
    await verify('home',true);
    await has('#compliance',DISCLAIMER);
    assert.equal(await loc('#top').isVisible(),!mobile);
    assert.equal(await loc('#console').isVisible(),!mobile);
    assert.equal(await loc('#insights .judge').count(),12);
    assert.equal(await loc('.shop').count(),12);
    await click('overview');
    await verify('corridor',true);
    assert.equal(await loc('#pins button').count(),12);
    await click('layer','B1');
    await verify('underground',true);
    assert.equal(await loc('#pins button').count(),2);
    await click('layer','L0');
    await click('locate');
    await click('store','S03','#pins');
    await verify('store',true);
    await has('#popup','轻量商户端模拟');
    await click('destination');
    await verify('destination');
    await click('home');
    await exercisePolicies();
    if (quick) {
      await click('needs'); await verify('needs');
      await click('recommend');await verify('offers');
      await click('lock','S03');await verify('lock');
      await click('checkIn');await verify('wallet');
      return;
    }
    const mm = await loc('#map').boundingBox();
    const pos = () => loc('#you').evaluate(el=>el.style.transform);
    const start=await pos();
    await p.mouse.move(mm.x+18,mm.y+55);
    await p.mouse.down();await p.mouse.move(mm.x+47,mm.y+110,{steps:4});await p.mouse.up();
    assert.notEqual(await pos(), start);
    await click('locate');await frame();
    const beforeZoom=await pos();
    await p.mouse.move(mm.x+20,mm.y+75);await p.mouse.wheel(0,-250);await p.waitForTimeout(90);
    assert.notEqual(await pos(),beforeZoom);
    await click('zoom','-1'); await click('zoom','1'); await click('locate');
    await drag(95);assert.equal(await loc('#sheet').getAttribute('data-snap'),'0');
    await verify('collapsed');
    await drag(-105);await drag(-120);
    assert.equal(await loc('#sheet').getAttribute('data-snap'),'2');
    await verify('expanded');
    await drag(112);assert.equal(await loc('#sheet').getAttribute('data-snap'),'1');
    if (!mobile) {
      await click('view','focus','#top');assert.ok(!await loc('#console').isVisible());
      await click('view','split','#top');assert.ok(await loc('#console').isVisible());
    }
    for (const id of SCANS) {
      if (mobile) { await menu();await has('#modal',HYPOTHESIS);await verify('menu',true); }
      await click('scan',id,mobile?'#modal':'#scanBar');
      await verify('scan-'+id,true);
      if (id==='metro') await has('#insights','112 m');
      if (id==='south') await has('#insights','国贸 B1');
    }
    await click('home');
    for (const i of [0,1,2,3]) {
      await scene(i);
      await verify('scene-'+i,true);
      assert.equal(await loc('#map .closure').count(),i>=2?1:0);
    }
    if (mobile) await menu();
    const slider=loc((mobile?'#modal':'#events')+' input[type=range]');
    await slider.focus();await p.keyboard.press('End');
    await has('#nav','23:00');
    await verify('end');
    await scene(1);
    await click('cuisine','轻食');assert.equal(await loc('.shop').count(),2);
    await click('cuisine','');await click('sort','1');await has('.shop','首层轻食');
    await click('sort','2');await click('sort','0');
    await click('needs');await verify('needs',true);
    await click('size','6');await click('rain','0');await click('access');await click('recommend');
    await has('#sheetBody','没有符合条件');
    await verify('empty');
    await click('needs');await click('size','2');await click('rain','240');await click('access');
    await click('cuisine','正餐');await click('recommend');
    await has('.chosen','万达坊餐吧');
    await has('.chosen','同类正餐替补');
    await verify('same-cuisine');
    await click('back');await click('cuisine','');await click('recommend');
    await verify('recommendations',true);
    assert.equal(await loc('.offer').count(),3);
    await click('analysis');await has('#modal','个体代价');await verify('why',true);await click('close');
    await loc('.why summary').click();await has('.why','RAIN_LIMIT_EXCEEDED');
    await click('choose','S04');await verify('route-S04',true);
    await has('#insights .costHead','科源路手打面');
    await click('home');
    await click('stroll');await verify('stroll',true);
    await has('.tourBox','B1 暖饮');
    await click('remind');await click('remind');
    await click('fastWait');await has('#modal','该回店啦');await click('close');
    await click('switchAI');await click('recommend');
    await has('.chosen','较热店省 3 分钟');
    await click('lock','S03');
    await has('#sheetBody','原店排号已冻结保留');
    await click('pause');await verify('walking',true);
    await click('speed','4');await click('pause');
    const from=await pos();
    await p.waitForTimeout(340);
    assert.notEqual(await pos(),from);
    await click('speed','1');await click('stopDemo');
    await verify('heartbeat',true);await has('#modal','静止超 5 分钟');await click('resume');
    await click('stopDemo');await click('release');
    await has('#sheetBody','留守原店');
    assert.ok(/^0[56]:/.test(await loc('#waitLeft').innerText()));
    await click('switchAI');await click('recommend');await click('lock','S03');
    await click('reroute');await has('#modal','原方向');await click('cancel',undefined,'#modal');
    await has('#sheetBody','留守原店');
    await menu();await click('jhDemo');await verify('jh',true);
    await click('lock','S08');
    if (!mobile) await scene(2); else await click('reroute');
    await has('#modal','134 秒');
    await verify('reroute',true);
    await click('confirmRoute');await verify('detour',true);
    await has('#insights .highlight','134 秒淋雨');
    await click('combo','S08-C1');await has('.combo','已预约');
    await verify('preorder',true);await click('checkIn');
    await has('.pass','已核销');await has('.pass','LIVE_S08_');
    await has('.pass','已模拟备料');await verify('wallet',true);
    assert.equal(await loc('.qr path').count(),1);
    await click('reset');
    const proof=mobile?'#modal':'#proof';
    if (mobile) { await menu(); await click('showProof'); }
    await has(proof,'81.0%');
    await click('counter',undefined,proof);await has(proof,'2 组 → 1 组');await verify('counter',true);
    await click('counter',undefined,proof);
    await click('proofTab','business',proof);await has(proof,'CPS');
    assert.equal(await loc(proof+' tbody tr').count(),6);
    await verify('business',true);
    if (mobile) await click('close');
    else {
      await click('judge','S07','#insights');await has('#modal','RAIN_LIMIT_EXCEEDED');await click('close');
      await click('judge','S05','#insights');await has('.chosen','万达坊');
    }
    await click('home');
    await click('needs');await click('recommend');await click('lock','S03');
    await click('stopDemo');await has('#modal','继续前往');
    await p.clock.fastForward(61000);
    await frame();
    await has('#modal','桌位已释放');
    await click('close');await verify('released');
    await click('lock','S03');
    await click('speed','4');
    await p.clock.fastForward(22000);
    await frame();
    await has('.pass','已核销');
    await verify('automatic-checkin');
  } finally {
    await ctx.close();
    console.log(`${width}×${height} · ${checks} 次布局复核 · ZXing 实图解码 ${decoded} · 外部请求 ${requests.filter(x=>x!==url).length} · 控制台/页面错误 ${errors.length}`);
  }
}

try {
  for (const [name,executablePath] of engines) {
    const browser = await chrome.launch({headless:true,executablePath});
    try {
      console.log(name,browser.version(),'· file:// · 单独复制 HTML · 离线模式');
      const out = process.env.TWINFLOW_SCREENSHOTS && resolve(process.env.TWINFLOW_SCREENSHOTS,name);
      if (out) mkdirSync(out,{recursive:true});
      await exercise(browser,out,1440,900);
      await exercise(browser,out,390,844);
      await exercise(browser,out,1280,720,true);
      await exercise(browser,out,320,640,true);
    } finally { await browser.close(); }
  }
} finally {
  rmSync(folder,{recursive:true,force:true});
}
