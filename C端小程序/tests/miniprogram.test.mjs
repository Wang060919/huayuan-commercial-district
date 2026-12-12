import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as fsForQr from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { restoreModel } from '../../正弘B1暖食店/web/pack.mjs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { ANCHORS, ARRIVAL_END_SEC, DEFAULT_EVENTS, LOCK_HOLD_SEC, SIM_START_SEC, STORES, STORE_MAP } from '../../漫游源码/src/ops/scenarios.js';
import { EDGE_MAP, NETWORK_EDGES, NETWORK_NODES, isEdgeOpen } from '../../漫游源码/src/ops/network.js';
import { findBestRoute } from '../../漫游源码/src/ops/routing.js';
import { generateCandidatesForParty, buildShowcaseSwapSnapshot, runCounterfactualCase } from '../../漫游源码/src/ops/matching.js';
import { runThreeStrategySuite, LiveTransactionManager } from '../../漫游源码/src/ops/simulation.js';
import { breakdown, businessLedger, checkpoint, defaults, duration, ENTRIES, environment, PERKS, rankedList, routesFrom,
  SCENES, shortTour, SIM_CONFIG, waitWindow, DISCLAIMER, HYPOTHESIS } from '../src/domain.mjs';
import { GRACE_SEC, Journey, segments } from '../src/journey.mjs';
import { qrMatrix, qrSvg } from '../src/qr.mjs';
import { matrix, proofPanel } from '../src/panels.mjs';
import { sheetContent } from '../src/phone.mjs';
import { inQueue, POLICY_NOTICE, PolicyInbox, PRESETS, scenePreset, slotsLeft } from '../src/policies.mjs';
import { bell, blockedPolicy, conversion, notification, policyHistory } from '../src/policy-ui.mjs';

const suite = runThreeStrategySuite({ seed:20261206, totalParties:240 });
const create = opts => new Journey({ ...defaults(), ...opts });
const locked = opts => {
  const j = create(opts);
  assert.ok(j.commitLock(j.quotes.top[0]).ok);
  return j;
};
const lockedCount = j => Object.values(j.tx.getStockSummary()).reduce((n,x) => n+x.locked,0);
const jh = { entry:'jh', rainLimit:75, cuisine:'夜宵' };
const output = process.env.TWINFLOW_OUT || fileURLToPath(new URL('..',import.meta.url));
const file = join(output,'TwinFlow智巡-C端随行小程序.html');

test('真实单一数据源 · 门店、空间锚点、三层有向路网与事件', () => {
  assert.deepEqual(SIM_CONFIG,{ seed:20261206, totalParties:240 });
  assert.equal(STORES.length,12);
  assert.equal(ANCHORS.length,14);
  assert.equal(Object.keys(NETWORK_NODES).length,19);
  assert.equal(NETWORK_EDGES.length,46);
  assert.deepEqual(new Set(NETWORK_EDGES.map(e=>e.layer)),new Set(['L0','B1','TRANSFER']));
  assert.equal(Object.keys(DEFAULT_EVENTS).length,4);
  assert.equal(SCENES[1].sec,DEFAULT_EVENTS.drizzle.timeSec);
  assert.equal(SCENES[2].sec,DEFAULT_EVENTS.jhClosure.timeSec);
  assert.equal(SCENES[3].sec,DEFAULT_EVENTS.mallClosing.timeSec);
  assert.equal(EDGE_MAP.E_A11_CROSS_L0_F.layer,'L0');
});

test('同源三策略 · 240 + 18 组，25 分钟入座率、仿真台账摘要、弃排与空桌一致', () => {
  assert.equal(suite.demandCount,258);
  for (const [name,count,pct,hash] of [
    ['baseline',163,'63.2','c98974bd-10588f2e'],
    ['greedy',207,'80.2','c598885e-d96c8dcd'],
    ['mcmf',209,'81.0','6447b64e-f5d2562e'],
  ]) {
    const x = suite[name];
    assert.equal(x.kpis.totalParties,258);
    assert.equal(x.ledger.filter(g=>g.eventTags.includes('metroPulse')).length,18);
    assert.equal(x.kpis.onTimeCount,count);
    assert.equal((100*x.kpis.onTimeRate).toFixed(1),pct);
    assert.equal(x.meta.digest,hash);
    assert.equal(x.kpis.seatedTotal+x.kpis.abandonedTotal,258);
  }
  assert.equal(suite.deltas.mcmfExtraSeated,2);
  assert.equal(suite.baseline.kpis.abandonedTotal-suite.mcmf.kpis.abandonedTotal,40);
  assert.equal(suite.baseline.kpis.totalEmptyMin-suite.mcmf.kpis.totalEmptyMin,1315);
  const html = proofPanel({suite,swap:buildShowcaseSwapSnapshot()});
  for (const v of ['63.2%','80.2%','81.0%','45.5%','1,315']) assert.ok(html.includes(v));
});

test('商业账本逐店核对入座台账，基线为零时不伪造增幅', () => {
  const rows = businessLedger(suite);
  assert.deepEqual(rows.map(r=>[r.id,r.before,r.after]),[
    ['S03',0,18],['S04',5,16],['S05',11,21],['S08',8,11],['S10',12,20],['S12',9,18],
  ]);
  for (const r of rows) {
    for (const [key,n] of [['baseline',r.before],['mcmf',r.after]])
      assert.equal(suite[key].ledger.filter(g=>g.status==='seated' && g.targetStoreId===r.id).length,n);
    assert.equal(r.gain,r.after-r.before);
  }
  assert.equal(rows[0].growth,'新增');
});

test('18:40 置换由真实求解器完成，强制 S03 给 A 使 B 失去唯一可行桌', () => {
  const snapshot = buildShowcaseSwapSnapshot('drizzle',false);
  const cf = runCounterfactualCase(snapshot,'G_SHOW_A','S03');
  assert.equal(snapshot.nowSec,18*3600+40*60);
  assert.equal(snapshot.greedy.onTimeCount,1);
  assert.equal(snapshot.mcmf.assignments.G_SHOW_A.storeId,'S05');
  assert.equal(snapshot.mcmf.assignments.G_SHOW_B.storeId,'S03');
  assert.equal(snapshot.mcmf.assignments.G_SHOW_B.outdoorSec,0);
  assert.deepEqual([cf.beforeOnTime,cf.afterOnTime,cf.deltaOnTime],[2,1,-1]);
  assert.equal(cf.lostParties[0].partyId,'G_SHOW_B');
  assert.equal(cf.result.assignments.G_SHOW_B,null);
});

test('时钟与门店 · 逐帧读取排队与 10 分钟余桌，叠加营业时间', () => {
  for (const point of suite.mcmf.timelineSeries.filter(x=>x.sec<=ARRIVAL_END_SEC)) {
    const c = checkpoint(suite,point.sec);
    assert.equal(c.arrived,point.arrivedCount);
    for (const x of STORES) {
      const item = c.stores[x.id];
      assert.equal(item.queue,point.activeQueues[x.id]);
      assert.equal(item.tables,item.open ? point.availTables[x.id] : 0);
      assert.ok(item.free <= item.tables && item.free >= 0);
    }
  }
  assert.equal(checkpoint(suite,defaults().nowSec).stores.S01.wait,34);
  assert.equal(checkpoint(suite,SCENES[2].sec).stores.S01.queue,3);
  assert.equal(checkpoint(suite,SIM_START_SEC).stores.S08.open,false);
  assert.ok(Object.values(checkpoint(suite,ARRIVAL_END_SEC).stores).every(s=>!s.open));
  assert.equal(environment({ nowSec:SCENES[2].sec-1 }).netState.jhClosed,false);
  assert.equal(environment({ nowSec:SCENES[2].sec }).netState.jhClosed,true);
});

test('扫码定位 · 东风路 F 口不被原店覆写，南北入口与推荐路线一致', () => {
  for (const [id,entry] of Object.entries(ENTRIES)) {
    const j = create({ entry:id });
    assert.ok(j.tx instanceof LiveTransactionManager);
    assert.equal(j.party.currentNodeId,entry.node);
    for (const o of j.quotes.offers) {
      if (o.route.edges.length) assert.equal(EDGE_MAP[o.route.edges[0]].from,entry.node);
      else assert.equal(o.nodeId,entry.node);
    }
  }
  const f = create({ entry:'metro' });
  assert.equal(f.position.pose.id,'A01');
  assert.equal(f.quotes.byStore.S03.lengthM,112);
  assert.equal(create({ entry:'south' }).quotes.top[0].storeId,'S12');
});

test('排序、同类菜系优先与 12 店礼遇映射；不以商务优惠改写引擎成本', () => {
  const j = create({ cuisine:'正餐' });
  assert.equal(j.quotes.top[0].storeId,'S05');
  assert.deepEqual(create().quotes.top.map(o=>o.storeId),['S03','S02','S04']);
  assert.equal(create({ sort:1 }).quotes.top[0].lengthM,0);
  assert.ok(create({ sort:2 }).quotes.top[0].openAirSec===0);
  assert.equal(Object.keys(PERKS).length,12);
  for (const s of STORES) {
    assert.ok(PERKS[s.id]);
    assert.ok(s.preorderCombos.every(c=>c.mockOnly));
  }
  assert.match(PERKS.S03,/菌菇汤/);
  assert.match(PERKS.S04,/先下锅/);
  assert.match(PERKS.S05,/¥12/);
  const frame=checkpoint(suite,j.opts.nowSec);
  const list=rankedList(j.opts,frame,routesFrom(j.opts));
  assert.ok(list.length && list.every(s=>s.cuisine==='正餐'));
  for (const o of j.quotes.offers) {
    const p=breakdown(o);
    assert.ok(Math.abs(p.wait+p.walk+p.rain+p.pref-o.secCost)<1e-10);
    assert.equal(p.scarce,o.scarceOpportunityPenalty);
  }
});

test('4 种情境 × 6 个起点 × 3 种人数 × 3 种淋雨限制，逐项复核约束、原因码、无障碍', () => {
  let cases = 0;
  for (const scene of SCENES) for (const entry in ENTRIES) for (const size of [2,4,6]) for (const rainLimit of [0,75,240]) {
    const j = create({ nowSec:scene.sec, entry,size,rainLimit,accessible:cases%2===0 });
    const tokensByStore=Object.fromEntries(STORES.map(x=>[x.id,j.tx.storeStock[x.id].tokens]));
    const original = generateCandidatesForParty({ party:j.party,tokensByStore,...environment(j.opts),events:DEFAULT_EVENTS });
    assert.deepEqual(Object.values(j.quotes.exclusions),original.excludedStores);
    assert.equal(Object.keys(j.quotes.byStore).length+original.excludedStores.length,12);
    assert.equal(new Set(j.quotes.top.map(o=>o.storeId)).size,Math.min(3,j.quotes.offers.length));
    for (const o of j.quotes.offers) {
      assert.ok(o.walkSec<=j.party.maxWalkSec && o.outdoorSec<=rainLimit);
      assert.ok(o.route.edges.every(id=>isEdgeOpen(EDGE_MAP[id],environment(j.opts).netState)));
      if (j.opts.accessible) assert.ok(o.route.edges.every(id=>!EDGE_MAP[id].hasStairs && EDGE_MAP[id].accessible));
    }
    assert.equal((matrix({journey:j,opts:j.opts}).match(/data-act="judge"/g)||[]).length,12);
    cases++;
  }
  assert.equal(cases,216);
  assert.equal(create({rainLimit:0}).quotes.exclusions.S07.reasonCode,'RAIN_LIMIT_EXCEEDED');
  assert.equal(create({rainLimit:0,size:6}).quotes.top.length,0);
  assert.equal(create({nowSec:ARRIVAL_END_SEC}).quotes.top.length,0);
});

test('留守与提醒 · 回店缓冲六分钟，雨天南北室内往返，晴天加入街角', () => {
  assert.deepEqual(waitWindow(34),{ remaining:2040,stroll:1680,remind:false });
  assert.deepEqual(waitWindow(34,1680),{remaining:360,stroll:0,remind:true});
  assert.equal(waitWindow(4).stroll,0);
  assert.equal(waitWindow(10,900).remaining,0);
  for (const store of [STORE_MAP.S01,STORE_MAP.S11]) {
    const rain=shortTour(defaults(),store,store.baseWaitMin);
    assert.equal(rain.points.length,2);
    assert.ok(rain.route.edges.every(id=>EDGE_MAP[id].openRatio===0));
    const sun=shortTour({...defaults(),nowSec:SCENES[0].sec},store,store.baseWaitMin);
    assert.equal(sun.points.length,3);
    for (const route of [rain.route,sun.route]) {
      assert.ok(route.totalSec<=waitWindow(store.baseWaitMin).stroll);
      assert.equal(EDGE_MAP[route.edges[0]].from,store.nodeId);
      assert.equal(EDGE_MAP[route.edges.at(-1)].to,store.nodeId);
    }
  }
});

test('原子交易 · 版本冲突保原号、冻结凭据、取消后释放库存并恢复同一排号', () => {
  const j=create({entry:'north'});
  const offer=j.quotes.top[0], original=j.ticket;
  j.tx.bumpNetworkVersion();
  assert.equal(j.commitLock(offer).conflictCode,'NETWORK_CHANGED');
  assert.equal(lockedCount(j),0);
  assert.equal(j.ticket.status,'waiting');
  assert.ok(j.commitLock(j.quotes.top[0]).ok);
  assert.equal(j.ticket.status,'frozen');
  assert.equal(j.party.originHoldActive,false);
  assert.equal(lockedCount(j),1);
  assert.equal(duration(j.remaining),'22:00');
  assert.equal(j.preorder('S05-C1'),null);
  j.preorder('S03-C1');
  assert.equal(j.party.preorder.noPayment,true);
  assert.ok(j.release());
  assert.equal(lockedCount(j),0);
  assert.equal(j.party.preorder,null);
  assert.equal(j.party.originHoldActive,true);
  assert.equal(j.ticket,original);
  assert.equal(j.ticket.status,'waiting');
  assert.equal(j.commitLock(offer).conflictCode,'TABLE_CONFLICT');
  assert.ok(j.commitLock(j.quotes.top[0]).ok);
  assert.equal(lockedCount(j),1);
});

test('22 分钟锁定与防爽约 · 继续前往、手动放回、超时自动放回及防二次释放', () => {
  const j=locked({entry:'north'});
  j.advance(3);
  j.simulateStop();
  assert.equal(j.warning,true);
  assert.equal(j.remaining,LOCK_HOLD_SEC-303);
  const dist=j.distance;
  j.advance(10);
  assert.equal(j.distance,dist);
  j.resume();
  j.advance(2);
  assert.ok(j.distance<dist);
  j.simulateStop();
  j.advance(GRACE_SEC-1);
  assert.equal(lockedCount(j),1);
  assert.equal(j.checkIn().ok,false);
  j.advance(1);
  assert.equal(j.reason,'no-show');
  assert.equal(j.ticket.status,'waiting');
  assert.equal(lockedCount(j),0);
  assert.equal(j.release(),false);
  assert.equal(j.checkIn().ok,false);
  const paused=locked();
  paused.paused=true;
  paused.advance(300);
  assert.equal(paused.warning,true);
  assert.ok(paused.release('manual'));
  assert.equal(lockedCount(paused),0);
  const deadline=locked();
  deadline.triggerReroute();
  deadline.advance(LOCK_HOLD_SEC);
  assert.equal(deadline.reason,'expired');
  assert.equal(lockedCount(deadline),0);
});

test('途中 J/H 封控 · 从 0 露天通道改走地面，顾客确认前不放宽淋雨限制，拒绝后退回', () => {
  const j=locked(jh);
  assert.ok(j.route.edges.includes('E_JH_CORRIDOR_B1_F'));
  const token=j.party.lockedTokenId;
  j.advance(5);
  const c=j.triggerReroute();
  assert.ok(c.affected && c.needsConsent && c.after.feasible);
  assert.equal(c.before.outdoorSec,59);
  assert.equal(c.after.outdoorSec,134);
  assert.equal(j.party.maxOutdoorSec,75);
  assert.equal(j.party.status,'reroute_needed');
  assert.equal(lockedCount(j),1);
  assert.ok(c.after.edges.includes('E_A07_CROSS_L0_F'));
  assert.ok(c.after.edges.every(id=>isEdgeOpen(EDGE_MAP[id],{jhClosed:true})));
  assert.ok(j.acceptReroute());
  assert.equal(j.party.maxOutdoorSec,240);
  assert.equal(j.repriced,true);
  assert.equal(j.quotes.byStore.S08.outdoorSec,c.after.outdoorSec);
  assert.equal(j.quotes.byStore.S08.tokenId,token);
  assert.equal(j.party.status,'walking');
  assert.equal(j.party.lockedTokenId,token);
  assert.equal(lockedCount(j),1);
  assert.ok(j.checkIn().ok);
  assert.equal(lockedCount(j),0);
  const back=locked({entry:'north'});
  assert.equal(back.triggerReroute().affected,false);
  assert.ok(back.release());
  assert.equal(back.ticket.status,'waiting');
  assert.equal(lockedCount(back),0);
  const blocked=locked(jh);
  blocked.advance(60);
  assert.equal(blocked.triggerReroute().after.reasonCode,'CORRIDOR_CLOSED');
  assert.equal(blocked.acceptReroute(),false);
  assert.ok(blocked.release());
});

test('多段重算 · 米制前缀连续，确认不跳回起点、不重置锁桌时间', () => {
  const j=locked({cuisine:'正餐'});
  j.advance(110);
  const pose=j.position.pose, hold=j.remaining;
  const x=j.triggerReroute();
  assert.equal(x.affected,false);
  assert.ok(x.after.transitPrefix);
  assert.ok(j.acceptReroute());
  assert.equal(hold,j.remaining);
  assert.ok(Math.hypot(j.position.pose.x-pose.x,j.position.pose.z-pose.z)<.1);
  const sum=segments(j.route).reduce((acc,{start,end})=>acc+end-start,0);
  assert.ok(Math.abs(sum-j.route.lengthM)<.01);
});

test('4× 步行与核销 · 同节点、真实到店、快进、预点单和幂等库存校验', () => {
  const j=locked({entry:'north'});
  j.preorder('S03-C2');
  assert.equal(j.party.preorder.name,STORE_MAP.S03.preorderCombos[1].name);
  assert.ok(j.party.preorder.mockOnly);
  j.rate=4;
  j.advance(10);
  assert.equal(j.eta,41);
  j.advance(11);
  assert.equal(j.party.status,'seated');
  assert.equal(j.ticket.status,'redeemed');
  assert.equal(j.party.elapsedSec,180);
  assert.ok(j.checkIn().idempotent);
  assert.equal(j.tx.getStockSummary().S03.divertedInConfirmed,1);
  assert.equal(lockedCount(j),0);
  const html=sheetContent({snap:2,mode:'wallet',journey:j,frame:checkpoint(suite,j.opts.nowSec)});
  assert.match(html,/LIVE_S03_2p_1/);
  assert.match(html,/模拟券已核销/);
  const fixed=locked({cuisine:'轻食'});
  assert.equal(fixed.route.lengthM,0);
  fixed.advance(1);
  assert.equal(fixed.party.status,'walking');
  assert.ok(fixed.checkIn().ok);
  assert.equal(fixed.party.elapsedSec,180);
  assert.equal(lockedCount(fixed),0);
});

test('二维码 · 独立确定性 QR 1-L 矩阵，仅含本地令牌', () => {
  const token='LIVE_S03_2p_1', grid=qrMatrix(token);
  assert.ok(grid.length===21 && grid.every(row=>row.length===21 && row.every(v=>typeof v==='boolean')));
  assert.notDeepEqual(grid,qrMatrix('LIVE_S04_2p_1'));
  assert.equal(qrSvg(token),qrSvg(token));
  assert.doesNotMatch(qrSvg(token),/https?:|<image/i);
  assert.throws(()=>qrMatrix('A'.repeat(18)),/容量/);
  // 如果本地提供 ZXing，独立解码标准 PBM 位图。测试本身不引入任何包依赖。
  const present=spawnSync('ZXingReader',['-help']);
  if (!present.error) {
    const { mkdtempSync, writeFileSync, rmSync }=fsForQr;
    const tmp=mkdtempSync(join(tmpdir(),'twinflow-qr-'));
    try {
      const pbm=join(tmp,'code.pgm'), row=Buffer.alloc(290*290,255);
      for(let y=0;y<290;y++) for(let x=0;x<290;x++) if(grid[(y/10|0)-4]?.[(x/10|0)-4]) row[y*290+x]=0;
      writeFileSync(pbm,Buffer.concat([Buffer.from('P5\n290 290\n255\n'),row]));
      const res=spawnSync('ZXingReader',[pbm],{encoding:'utf8'});
      assert.equal(res.status,0,res.stderr);
      assert.ok(res.stdout.includes(token));
    } finally { rmSync(tmp,{recursive:true,force:true}); }
  }
});

test('随行首屏 · 普通逛吃不初始化 3D 框架，不请求店铺或外部资源', () => {
  const offline = readFileSync(file,'utf8');
  const online = readFileSync(join(output,'H5发布版/index.html'),'utf8');
  const shell = page=>page.slice(0,page.indexOf('<template id="warmMedia"'));
  const html=shell(offline);
  assert.ok(html===shell(online));
  assert.ok(online.length<400000 && !online.includes('id="warmDocument"'));
  assert.ok(!online.includes('roomGLB') && !online.includes('WebGLRenderer'));
  assert.ok(html.startsWith('<!doctype html>'));
  assert.equal((html.match(/<script\b/g)||[]).length,1);
  assert.equal((html.match(/<style\b/g)||[]).length,1);
  assert.doesNotMatch(html,/__\w+__\*\/|https?:\/\/|<script[^>]+src=|<link\b|<iframe\b|@import\s|\bfetch\s*\(|XMLHttpRequest|new (WebSocket|Worker)|\bimport\s*\(|\bTHREE\b|WebGLRenderer|\bNaN\b/);
  assert.match(html,/connect-src 'none'/);
  assert.ok(html.includes(DISCLAIMER) && html.includes(HYPOTHESIS));
  assert.match(html,/100dvh/);
  assert.ok(['63.2%','80.2%','81.0%'].every(value=>!html.includes(value)));
});

test('暖食 · 单文件与静态发布版使用同一份三维场景和图集，模型逐字节还原', () => {
  const offline = readFileSync(file,'utf8');
  const site = join(output,'H5发布版');
  const online = readFileSync(join(site,'index.html'),'utf8');
  const section=(page,id)=>{
    const start=page.indexOf('<template id="'+id+'"');
    assert.ok(start>=0);
    return page.slice(page.indexOf('>',start)+1,page.indexOf('</template>',start))
      .replaceAll('&lt;','<').replaceAll('&amp;','&');
  };
  const doc=section(offline,'warmDocument');
  const asset = src => readFileSync(join(site,src.split('?')[0]));
  assert.ok(doc===asset(online.match(/data-room="([^"]+)"/)[1]).toString());
  assert.ok(doc.includes('s03:ready') && !doc.includes('<script src='));
  const local=JSON.parse(section(offline,'warmMedia'));
  const hosted=JSON.parse(section(online,'warmMedia'));
  assert.equal(hosted.length,7);
  assert.equal(local.length,hosted.length);
  for (const [i,item] of hosted.entries()) {
    assert.equal(local[i].name,item.name);
    assert.ok(local[i].src==='data:image/webp;base64,'+asset(item.src).toString('base64'));
  }
  const payload=doc.match(/id="roomGLB">([^<]+)<\/script>/)[1];
  const images=Array.from(doc.matchAll(/data-s03-image="image\/jpeg">([^<]+)<\/script>/g),m=>Buffer.from(m[1],'base64'));
  assert.equal(images.length,13);
  const glb=readFileSync(new URL('../../正弘B1暖食店/模型/正弘B1暖食店.glb',import.meta.url));
  assert.ok(restoreModel(gunzipSync(Buffer.from(payload,'base64')),images).equals(glb));
});

function queueState(opts = {}, inbox = new PolicyInbox()) {
  const journey = create({entry:'north', ...opts});
  return { journey, inbox, opts:{...journey.opts}, frame:checkpoint(suite,journey.opts.nowSec),
    mode:'home', snap:1, queueElapsed:0 };
}

test('排队触发 · 立牌、边逛边等和待分流共用有效原号，普通浏览与停号不自动收券', () => {
  for (const entry of ['metro','south','plaza','jh']) {
    const s = queueState({entry});
    assert.equal(s.journey.party.status,'waiting_origin');
    assert.equal(inQueue(s),false);
    assert.equal(s.inbox.automatic(s),null);
  }
  for (const entry of ['north','guomao']) for (const mode of ['home','stroll','needs','recommendations']) {
    const s = queueState({entry,nowSec:SCENES[1].sec+120});
    s.mode = mode;
    assert.ok(inQueue(s));
    assert.equal(s.inbox.automatic(s).storeId,entry === 'north' ? 'S03' : 'S12');
    assert.equal(s.inbox.automatic(s),null);
    assert.equal(lockedCount(s.journey),0);
  }
  const short = queueState({nowSec:SCENES[1].sec+120});
  short.queueElapsed = short.frame.stores.S01.wait * 60 - 1500;
  assert.equal(short.inbox.automatic(short),null);
  const closed = queueState({nowSec:ARRIVAL_END_SEC});
  assert.ok(!closed.journey.ticket);
  assert.equal(closed.inbox.automatic(closed),null);
});

test('四类定向政策 · 排队组数逐帧取自 checkpoint，零组仍单独演示，夜间超限诚实回退', () => {
  for (const [i, scene] of SCENES.entries()) {
    const s = queueState({nowSec:scene.sec});
    assert.equal(scenePreset(s.opts).storeId,['S05','S03','S04','S08'][i]);
    const m = s.inbox.automatic(s);
    assert.equal(m.audience,suite.mcmf.timelineSeries.find(x=>x.sec===scene.sec).waitingCount);
    assert.equal(m.audience,[0,2,11,0][i]);
    assert.equal(m.storeId,['S05','S03','S04','S03'][i]);
    if (i === 3) {
      assert.equal(s.journey.quotes.exclusions.S08.reasonCode,'RAIN_LIMIT_EXCEEDED');
      assert.equal(m.benefit,PERKS.S03);
    } else assert.equal(m.benefit,PRESETS[m.storeId].benefit);
    assert.equal(m.silent,false);
    assert.ok(notification({...s,banner:m}).includes(POLICY_NOTICE));
  }
  // 已取号顾客来到 H 口后，合法的夜间接力路线能通过同一报价器。
  const s = queueState({nowSec:SCENES[3].sec});
  s.opts.entry = 'jh';
  s.journey = new Journey(s.opts,s.journey.ticket);
  const night = s.inbox.automatic(s);
  assert.equal(night.storeId,'S08');
  assert.equal(night.title,'夜间经济接力券');
  assert.ok(s.inbox.claim(night.id,s.journey).ok);
});

test('自动推送 · 144 组天气/路网/排队点/人数/雨限/无障碍组合逐条实锁，零候选不推送', () => {
  let n = 0, empty = 0;
  for (const scene of SCENES) for (const entry of ['north','guomao']) for (const size of [2,4,6])
    for (const rainLimit of [0,75,240]) for (const accessible of [false,true]) {
      const s = queueState({entry,nowSec:scene.sec,size,rainLimit,accessible});
      const j = s.journey, {weather,netState} = environment(s.opts);
      const tokensByStore = Object.fromEntries(STORES.map(x=>[x.id,j.tx.storeStock[x.id].tokens]));
      const quotes = generateCandidatesForParty({party:j.party,tokensByStore,...environment(s.opts),events:DEFAULT_EVENTS});
      const m = s.inbox.automatic(s);
      n++;
      assert.equal(lockedCount(j),0);
      if (!m) {
        assert.equal(quotes.feasibleOffers.filter(o=>o.isDiverted).length,0);
        empty++;
        continue;
      }
      const offer = quotes.feasibleOffers.find(o=>o.isDiverted && o.storeId === m.storeId);
      assert.ok(offer && offer.route.feasible && offer.outdoorSec<=rainLimit);
      const route = findBestRoute({fromNodeId:ENTRIES[entry].node, toNodeId:STORE_MAP[m.storeId].nodeId,
        weather,netState,walkSpeedMps:j.party.walkSpeedMps,maxWalkSec:j.party.maxWalkSec,
        maxOutdoorSec:rainLimit,needsAccessible:accessible});
      assert.ok(route.feasible && route.edges.every(id=>isEdgeOpen(EDGE_MAP[id],netState)));
      assert.deepEqual(offer.route.edges,route.edges);
      if (m.title.includes('0 露天')) assert.equal(route.openAirSec,0);
      if (m.title.includes('免过街')) assert.equal(route.hasCrosswalk,false);
      assert.ok(s.inbox.claim(m.id,j).ok);
      assert.equal(lockedCount(j),1);
      assert.equal(j.party.targetStoreId,m.storeId);
      assert.equal(j.party.lockedTokenId,offer.tokenId);
      assert.ok(j.checkIn().ok);
      assert.equal(s.inbox.status(m,j),'已核销');
    }
  assert.equal(n,144);
  assert.ok(empty>0 && empty<n);
});

test('手动推送 · 原子领券、锁桌、步行、预点单与核销共用一个令牌，自定义内容按文本显示', () => {
  const s = queueState(), {inbox,journey:j} = s;
  const m = inbox.send(s,{storeId:'S04',benefit:'双人餐 <赠饮> & 先出菜',minutes:20,quota:1});
  const ticket = j.ticket;
  assert.equal(inbox.status(m,j),'可领取');
  assert.equal(slotsLeft(m),1);
  assert.equal(inbox.remaining(m),1200);
  assert.equal(j.party.lockedTokenId,null);
  const banner = notification({...s,banner:m});
  assert.match(banner,/20:00/);
  assert.match(banner,/预计较热店省 30 分钟/);
  assert.match(banner,/&lt;赠饮&gt; &amp;/);
  assert.ok(banner.includes(POLICY_NOTICE));
  assert.match(conversion(s),/已触达排队手机/);
  const route = inbox.inspect(m.id,j);
  assert.equal(route.offer.storeId,'S04');
  assert.equal(lockedCount(j),0);
  assert.ok(inbox.claim(m.id,j).ok);
  assert.equal(j.ticket,ticket);
  assert.equal(ticket.status,'frozen');
  assert.equal(lockedCount(j),1);
  assert.equal(slotsLeft(m),0);
  assert.equal(m.tokenId,j.party.lockedTokenId);
  assert.equal(j.party.status,'walking');
  assert.equal(j.coupon,m);
  assert.equal(inbox.status(m,j),'已领券锁桌');
  assert.equal(inbox.claim(m.id,j).reasonCode,'ALREADY_CLAIMED');
  assert.equal(slotsLeft(m),0);
  assert.equal(j.party.history.filter(e=>e.action==='TABLE_LOCKED_AND_ORIGIN_RELEASED').length,1);
  assert.match(conversion(s),/顾客已领券锁桌/);
  j.advance(5);
  j.preorder('S04-C1');
  const walk = sheetContent({...s,mode:'walking'});
  assert.ok(walk.includes('已领券锁桌') && walk.includes(POLICY_NOTICE));
  assert.match(walk,/双人餐 &lt;赠饮&gt; &amp; 先出菜/);
  assert.equal(j.party.preorder.tokenId,m.tokenId);
  assert.ok(j.checkIn().ok && j.checkIn().idempotent);
  const pass = sheetContent({...s,mode:'wallet',snap:2});
  assert.ok(pass.includes(qrSvg(m.tokenId)) && pass.includes(POLICY_NOTICE));
  assert.match(pass,/已核销 · 排队专享错峰券/);
  assert.match(pass,/双人餐 &lt;赠饮&gt; &amp; 先出菜/);
  assert.equal(inbox.status(m,j),'已核销');
  assert.equal(lockedCount(j),0);
  assert.equal(j.tx.getStockSummary().S04.divertedInConfirmed,1);
  assert.equal(slotsLeft(m),0);
  assert.match(policyHistory(s),/已核销/);
  assert.equal((conversion(s).match(/class="ok"/g)||[]).length,3);
});

test('强推照常送达 · 雨中露天、停号、未开、桌型、无余桌逐项诚实拦截并给出合规备选', () => {
  for (const [opts,storeId,code] of [
    [{rainLimit:0},'S07','RAIN_LIMIT_EXCEEDED'],
    [{rainLimit:0},'S08','RAIN_LIMIT_EXCEEDED'],
    [{entry:'guomao',nowSec:21*3600+40*60},'S03','STORE_CLOSED'],
    [{nowSec:SIM_START_SEC},'S08','NO_AVAILABLE_TABLE'],
    [{size:6},'S03','TABLE_TYPE_MISMATCH'],
    [{},'S04','NO_AVAILABLE_TABLE'],
    [{size:6,rainLimit:0},'S03','TABLE_TYPE_MISMATCH'],
  ]) {
    const s = queueState(opts), {journey:j,inbox} = s;
    const m = inbox.send(s,{storeId,benefit:'立减 ¥10'});
    assert.equal(inbox.unread,1);
    assert.ok(notification({...s,banner:m}).includes(STORE_MAP[storeId].shortName));
    if (storeId === 'S04') j.tx.setStorePaused(storeId,true);
    const r = inbox.claim(m.id,j);
    assert.equal(r.ok,false);
    assert.equal(r.reasonCode,code);
    assert.equal(r.reasonDetail,j.quotes.exclusions[storeId].reasonDetail);
    assert.equal(r.alternative,j.quotes.top[0]?.storeId);
    assert.equal(inbox.status(m,j),'当前条件不符');
    assert.match(conversion(s),/引擎安全拦截/);
    const [,html] = blockedPolicy({...s,issue:{...r,id:m.id}});
    assert.ok(html.includes(POLICY_NOTICE) && html.includes(code));
    assert.ok(html.includes(r.alternative ? '切换至最优推荐' : '调整需求'));
    assert.equal(j.coupon,null);
    assert.equal(j.ticket.status,'waiting');
    assert.equal(slotsLeft(m),m.quota);
    assert.equal(lockedCount(j),0);
  }
});

test('发券后改偏好或库存 · 点击重报，版本冲突不吞券、不扣名额、不释放原号', () => {
  const s = queueState(), {inbox,journey:j} = s;
  const m = inbox.send(s,PRESETS.S05);
  assert.equal(inbox.status(m,j),'可领取');
  const other = new Journey({...s.opts,rainLimit:0},j.ticket);
  assert.equal(inbox.claim(m.id,other).reasonCode,'RAIN_LIMIT_EXCEEDED');
  const original = j.commitLock.bind(j);
  j.commitLock = (o,version) => { j.tx.bumpNetworkVersion(); return original(o,version); };
  assert.equal(inbox.claim(m.id,j).reasonCode,'NETWORK_CHANGED');
  assert.equal(slotsLeft(m),3);
  assert.equal(j.ticket.status,'waiting');
  assert.equal(lockedCount(j),0);
  j.commitLock = original;
  assert.ok(inbox.claim(m.id,j).ok);
  assert.equal(m.blocked,null);
  assert.equal(lockedCount(j),1);
});

test('原号仍在但起点变化 · F 口路线有 12 秒露天，旧政策券面不再宣称 0 露天', () => {
  const s = queueState();
  const m = s.inbox.automatic(s);
  assert.match(policyHistory(s),/0 露天暖食/);
  s.opts.entry = 'metro';
  s.journey = new Journey(s.opts,s.journey.ticket);
  assert.equal(s.journey.quotes.byStore.S03.openAirSec,12);
  assert.match(policyHistory(s),/露天 12 秒/);
  assert.doesNotMatch(policyHistory(s),/0 露天暖食/);
  assert.ok(s.inbox.claim(m.id,s.journey).ok);
  assert.match(sheetContent({...s,mode:'walking'}),/露天 12 秒/);
  assert.ok(s.journey.checkIn().ok);
  assert.match(sheetContent({...s,mode:'wallet'}),/露天 12 秒/);
});

test('倒计时与领取窗口 · 到期前后按页内单调时钟判断，已锁券不因领取期限届满失效', () => {
  let now = 100;
  const s = queueState({},new PolicyInbox(()=>now)), {inbox,journey:j} = s;
  const m = inbox.send(s,{...PRESETS.S03,minutes:10});
  now += 599.75;
  assert.equal(inbox.remaining(m),1);
  assert.equal(inbox.status(m,j),'可领取');
  now += .25;
  assert.equal(inbox.remaining(m),0);
  assert.equal(inbox.status(m,j),'已过期');
  assert.equal(inbox.claim(m.id,j).reasonCode,'EXPIRED');
  assert.match(policyHistory(s),/data-act="claimPolicy"[^>]*disabled/);
  assert.ok(inbox.inspect(m.id,j).ok);
  assert.equal(lockedCount(j),0);
  const lockedCoupon = inbox.send(s,PRESETS.S03);
  assert.ok(inbox.claim(lockedCoupon.id,j).ok);
  now += 901;
  assert.equal(inbox.status(lockedCoupon,j),'已领券锁桌');
  j.advance(90);
  assert.equal(inbox.status(lockedCoupon,j),'已核销');
});

test('消息箱 · 自动同情境同店去重，手动每次触达，未读数与回看操作独立', () => {
  const s = queueState(), box = s.inbox;
  const m = box.automatic(s);
  assert.equal(box.unread,1);
  assert.equal(box.automatic(s),null);
  const next = queueState({nowSec:s.opts.nowSec+60},box);
  assert.equal(box.automatic(next),null);
  assert.equal(box.automatic(queueState({entry:'guomao'},box)).storeId,'S12');
  assert.equal(box.automatic(queueState({nowSec:SCENES[2].sec},box)).storeId,'S04');
  const m2 = box.send(s,PRESETS.S03);
  assert.notEqual(m.id,m2.id);
  assert.equal(box.messages.length,4);
  assert.equal(box.unread,4);
  assert.match(bell(box),/4 条未读/);
  box.inspect(m.id,s.journey);
  box.inspect(m.id,s.journey);
  assert.equal(box.unread,3);
  box.readAll();
  assert.equal(box.unread,0);
  assert.doesNotMatch(bell(box),/class="unread"/);
  assert.equal((policyHistory(s).match(/class="policyCard/g)||[]).length,4);
});

test('退回原号 · 取消、未确认和锁超时同时释放桌位和券名额，到期后不能再领', () => {
  for (const reason of ['cancel','no-show','expired']) {
    let now = 0;
    const s = queueState({},new PolicyInbox(()=>now)), {inbox,journey:j} = s;
    const m = inbox.automatic(s), originalTicket = j.ticket;
    assert.ok(inbox.claim(m.id,j).ok);
    if (reason === 'cancel') j.release();
    if (reason === 'no-show') { j.simulateStop(); j.advance(GRACE_SEC); }
    if (reason === 'expired') { now += LOCK_HOLD_SEC; j.triggerReroute(); j.advance(LOCK_HOLD_SEC); }
    assert.equal(j.reason,reason);
    assert.equal(j.ticket,originalTicket);
    assert.equal(j.ticket.status,'waiting');
    assert.equal(j.coupon,null);
    assert.equal(m.tokenId,null);
    assert.equal(slotsLeft(m),3);
    assert.equal(lockedCount(j),0);
    assert.equal(inbox.status(m,j),reason === 'expired' ? '已过期' : '可领取');
    assert.equal(inbox.automatic(s),null);
    assert.equal(inbox.claim(m.id,j).ok,reason !== 'expired');
    assert.equal(lockedCount(j),reason === 'expired' ? 0 : 1);
  }
});

test('静默推送 · 步行、途中封控、核销时保留原券与库存，不中断行程、不锁第二桌', () => {
  const s = queueState(), {inbox,journey:j} = s;
  const m = inbox.automatic(s);
  assert.ok(inbox.claim(m.id,j).ok);
  j.advance(3);
  for (const i of [0,2,3]) {
    s.opts.nowSec = SCENES[i].sec;
    s.frame = checkpoint(suite,s.opts.nowSec);
    if (i === 2) j.triggerReroute(s.opts.nowSec);
    if (i === 3) { assert.ok(j.acceptReroute()); assert.ok(j.checkIn().ok); }
    const before = JSON.stringify([j.party,j.tx.storeStock,j.remaining]);
    const next = inbox.automatic(s);
    assert.ok(next?.silent);
    assert.equal(inbox.unread,1);
    assert.equal(inbox.claim(next.id,j).reasonCode,'TRIP_IN_PROGRESS');
    assert.equal(JSON.stringify([j.party,j.tx.storeStock,j.remaining]),before);
    assert.equal(j.coupon,m);
    assert.equal(lockedCount(j),i===3 ? 0 : 1);
    assert.equal(inbox.status(m,j),i===3 ? '已核销' : '已领券锁桌');
    inbox.readAll();
  }
});
