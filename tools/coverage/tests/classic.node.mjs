import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,restore,sites,path,enemies} from '../../../src/domain.ts';

test('classic atlas resumes a saved journey and releases dawn after the observatory battle',async()=>{
 const keeper=sites.find(x=>x.id==='keeper');
 assert.ok(keeper);
 const initial={...fresh(),x:keeper.x,y:keeper.y};
 const key='quiet-meridian-v1', memory=new Map([[key,JSON.stringify(initial)]]);
 assert.ok(restore(memory.get(key)));
 const elements=new Map(), handlers={};
 const el=id=>{
  if(!elements.has(id))elements.set(id,{innerHTML:'',open:false,handlers:{},
    addEventListener(n,fn){this.handlers[n]=fn;},
    showModal(){this.open=true;},close(){this.open=false;},focus(){this.focused=true;},
    remove(){this.removed=true;},getContext(type){assert.equal(type,'2d');return context(id);},
  });
  return elements.get(id);
 };
 const frames=[], layers={map:[],canvas:[]};
 const context=(id)=>{
  const result={};
  for(const name of ['arc','beginPath','bezierCurveTo','closePath','drawImage','ellipse','fill','fillRect','fillText','lineTo','moveTo','stroke','strokeRect','strokeText'])result[name]=(...args)=>{
   assert.ok(args.filter(v=>typeof v==='number').every(Number.isFinite),name+' takes finite coordinates');
   layers[id].push([name,...args]);
  };
  result.createRadialGradient=(...args)=>{
   assert.ok(args.every(Number.isFinite));return {addColorStop(at,color){assert.ok(at>=0&&at<=1);assert.equal(typeof color,'string');}};
  };
  return result;
 };
 let markReady; const ready=new Promise(resolve=>{markReady=resolve;});
 const globals={
  location:{search:'?mode=classic'},
  localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},
  document:{querySelector:s=>s==='#app'?el('app'):null,getElementById:el,createElement:s=>el(s),addEventListener(){}},
  window:{addEventListener:(key,handler)=>{handlers[key]=handler;}},
  requestAnimationFrame(fn){frames.push(fn);markReady();return frames.length;},
 };
 const tones=[], schedules=new Map(), audio=[];
 let timerId=0;
 class AudioFixture {
  state='suspended';currentTime=10;destination={};
  constructor(){audio.push(this);}
  async resume(){this.state='running';}
  async suspend(){this.state='suspended';}
  createOscillator(){
   const tone={frequency:{value:0},connect(node){this.node=node;},start(){tones.push(this);},stop(at){this.stopAt=at;}};
   return tone;
  }
  createGain(){
   return {connect(node){this.target=node;},gain:{
    setValueAtTime(value,at){assert.equal(value,0);assert.equal(at,10);},
    linearRampToValueAtTime(value,at){assert.ok(value>0&&value<1);assert.equal(at,10.08);},
    exponentialRampToValueAtTime(value,at){assert.equal(value,.001);assert.ok(at>10);},
   }};
  }
 }
 Object.assign(globals,{
  AudioContext:AudioFixture,
  setInterval(fn,ms){assert.equal(ms,1800);const id=++timerId;schedules.set(id,fn);return id;},
  clearInterval(id){schedules.delete(id);},
 });
 const before=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,value:v});
 const action=(action,disabled=false)=>el('app').handlers.click({target:{closest:()=>({disabled,dataset:{action}})}});
 try{
  await import('../../../src/main.ts');
  await ready;
  const frame=t=>{assert.equal(frames.length,1);frames.shift()(t);assert.equal(frames.length,1);};
  frame(100);
  assert.ok(layers.canvas.some(([m,label])=>m==='fillText'&&label==='T H E  M E R E'));
  assert.ok(layers.map.some(([m,label])=>m==='fillText'&&label==='Briar revenant'));
  assert.ok(layers.map.some(([m,src,x,y])=>m==='drawImage'&&src===el('canvas')&&x===0&&y===0));
  const sceneCalls=layers.canvas.length;
  frame(200);
  assert.equal(layers.canvas.length,sceneCalls,'unchanged landscape is not redrawn');
  assert.match(el('app').innerHTML,/Continue journey/);
  assert.match(el('journal').innerHTML,/Speak with Nera/);
  el('begin').onclick();
  assert.equal(el('intro').removed,true);
  assert.equal(el('map').focused,true);
  el('pack').onclick();
  assert.match(el('dialog-content').innerHTML,/What you carry/);
  el('close').onclick();
  el('interact').onclick();
  assert.match(el('dialog-content').innerHTML,/Nera, the bellkeeper/);
  assert.equal(el('dialog').open,true);
  action('accept',true);
  assert.equal(restore(memory.get(key)).quest,0);
  action('accept');
  const accepted=restore(memory.get(key));
  assert.equal(accepted.quest,1);
  assert.match(el('journal').innerHTML,/Recover the ember at Mere Shrine/);
  assert.match(el('save-status').textContent,/Journey saved/);
  el('close').onclick();
  function walkTo(site) {
   const route=path(restore(memory.get(key)),site.x,site.y);
   assert.ok(route.length>0,'destination is reachable');
   for(const [x,y] of route){
    const current=restore(memory.get(key));
    const dx=x-current.x,dy=y-current.y;
    assert.equal(Math.abs(dx)+Math.abs(dy),1);
    const arrow=dx===1?'ArrowRight':dx===-1?'ArrowLeft':dy===1?'ArrowDown':'ArrowUp';
    let handled=false;
    handlers.keydown({key:arrow,preventDefault(){handled=true;}});
    assert.ok(handled);
    const moved=JSON.parse(memory.get(key));
    assert.deepEqual([moved.x,moved.y],[x,y]);
    if(moved.fight&&(x!==site.x||y!==site.y))winBattle();
   }
  }
  const shrine=sites.find(x=>x.id==='shrine');
  walkTo(shrine);
  el('interact').onclick();
  assert.match(el('dialog-content').innerHTML,/Mere Shrine/);
  action('ember');
  assert.equal(restore(memory.get(key)).quest,2);
  assert.match(el('journal').innerHTML,/Return to Nera for attunement/);
  el('close').onclick();
  walkTo(keeper);
  el('interact').onclick();
  assert.match(el('dialog-content').innerHTML,/Attune the ember/);
  const beforeGift=restore(memory.get(key)).potions;
  action('attune');
  const attuned=restore(memory.get(key));
  assert.equal(attuned.quest,3);
  assert.equal(attuned.potions,beforeGift+1);
  assert.match(el('journal').innerHTML,/Defeat the Hollow Astronomer/);
  el('close').onclick();
  function winBattle() {
   for(let turn=0;turn<16;turn++){
    const b=JSON.parse(memory.get(key));
    if(!b.fight)return;
    assert.equal(b.dead,false);
    assert.match(el('dialog-content').innerHTML,/Enemy vitality/);
    if(b.hp<=33&&b.potions>0)action('potion');
    else if(b.fight.turn%3===2&&b.fight.hp>12)action('guard');
    else if(b.mana>=6)action('cast');
    else action('strike');
   }
   assert.fail('encounter did not resolve in 16 turns');
  }
  const entrance=sites.find(x=>x.id==='entrance'), heart=sites.find(x=>x.id==='heart');
  const exit=sites.find(x=>x.id==='exit'), warden=enemies.find(x=>x.id==='warden');
  walkTo(entrance);
  el('interact').onclick();
  assert.match(el('dialog-content').innerHTML,/Descend into the observatory/);
  action('enter');
  assert.equal(restore(memory.get(key)).area,'vault');
  layers.canvas.length=0; layers.map.length=0;
  frame(300);
  assert.ok(layers.canvas.some(([m,label])=>m==='fillText'&&label==='THE HOLLOW OBSERVATORY'));
  assert.ok(layers.map.some(([m,label])=>m==='fillText'&&label==='Hollow Astronomer'));
  walkTo(warden);
  assert.equal(JSON.parse(memory.get(key)).fight.id,'warden');
  assert.match(el('dialog-content').innerHTML,/Hollow Astronomer/);
  winBattle();
  const victorious=restore(memory.get(key));
  assert.ok(victorious.defeated.includes('warden'));
  assert.equal(victorious.dead,false);
  assert.equal(victorious.fight,null);
  layers.map.length=0;
  frame(400);
  assert.ok(!layers.map.some(([m,label])=>m==='fillText'&&label==='Hollow Astronomer'),'defeated foe is hidden');
  walkTo(heart);
  el('interact').onclick();
  assert.match(el('dialog-content').innerHTML,/Recover the meridian heart/);
  action('heart');
  assert.equal(restore(memory.get(key)).quest,4);
  el('close').onclick();
  walkTo(exit);
  el('interact').onclick();
  action('leave');
  assert.equal(restore(memory.get(key)).area,'valley');
  walkTo(shrine);
  el('interact').onclick();
  assert.match(el('dialog-content').innerHTML,/A dawn of your choosing/);
  action('release');
  assert.equal(restore(memory.get(key)).ending,'released');
  layers.canvas.length=0;
  frame(500);
  assert.ok(layers.canvas.some(([m,label])=>m==='fillText'&&label==='T H E  M E R E'));
  assert.ok(layers.canvas.some(([m,x,y,w,h])=>m==='fillRect'&&x===0&&y===0&&w===960&&h===640));
  assert.match(el('dialog-content').innerHTML,/Dawn takes the open road/);
  action('continue');
  assert.equal(el('dialog').open,false);
  assert.match(el('journal').innerHTML,/Dawn released to the wider world/);
  assert.equal(audio.length,0,'nothing played before turning on sound');
  await el('sound').onclick();
  assert.equal(el('sound').textContent,'Sound on');
  assert.equal(audio[0].state,'running');
  assert.equal(schedules.size,1);
  assert.deepEqual(tones.map(x=>x.frequency.value),[146.83,293.66]);
  assert.equal(tones[0].node.target,audio[0].destination);
  assert.equal(tones[0].type,'sine');
  assert.ok(tones[0].stopAt>12);
  [...schedules.values()][0]();
  assert.deepEqual(tones.slice(2).map(x=>x.frequency.value),[174.61,349.22]);
  el('pause').onclick();
  assert.match(el('dialog-content').innerHTML,/The valley waits/);
  assert.equal(audio[0].state,'suspended');
  assert.equal(schedules.size,0);
  action('resume');
  assert.equal(el('dialog').open,false);
  assert.equal(audio[0].state,'running');
  assert.equal(schedules.size,1,'resume starts one score timer');
  el('pack').onclick();
  action('potion');
  assert.deepEqual(tones.slice(-2).map(x=>x.frequency.value),[440,659.25]);
  await el('sound').onclick();
  assert.equal(el('sound').textContent,'Sound off');
  assert.equal(schedules.size,0);
  assert.equal(audio[0].state,'suspended');
  el('close').onclick();
  // The landmark route can be paused without taking an extra step, then restarted.
  const trader=sites.find(x=>x.id==='trader');
  const clickData=dataset=>el('app').handlers.click({target:{closest:()=>({dataset})}});
  const beforeRoute=restore(memory.get(key));
  clickData({walk:'trader'});
  assert.match(el('coordinate').textContent,/Walking/);
  frame(600);
  const firstStep=restore(memory.get(key));
  assert.equal(Math.abs(firstStep.x-beforeRoute.x)+Math.abs(firstStep.y-beforeRoute.y),1);
  el('pause').onclick();
  frame(800);
  assert.deepEqual(restore(memory.get(key)),firstStep);
  clickData({walk:'trader'});
  assert.doesNotMatch(el('coordinate').textContent,/Walking/);
  action('resume');
  clickData({walk:'trader'});
  for(let t=1000;t<=10000 && !el('dialog').open;t+=100)frame(t);
  assert.ok(el('dialog').open,'finish the route at a nearby landmark or encounter');
  if(restore(memory.get(key)).fight){winBattle();walkTo(trader);el('interact').onclick();}
  assert.match(el('dialog-content').innerHTML,/Orin, the provisioner/);
  const purse=restore(memory.get(key));
  action('weapon');
  const equipped=restore(memory.get(key));
  assert.equal(equipped.coins,purse.coins-24);
  assert.equal(equipped.weapon,true);
  assert.match(el('dialog-content').innerHTML,/Dawnglass equipped/);
  action('weapon',true);
  assert.equal(restore(memory.get(key)).coins,equipped.coins);
  el('close').onclick();
  el('pack').onclick();
  assert.match(el('dialog-content').innerHTML,/Dawnglass \(\+6 damage\)/);
  el('close').onclick();
  const saved=memory.get(key);
  el('new').onclick();
  assert.match(el('dialog-content').innerHTML,/replaces the saved journey/);
  el('close').onclick();
  assert.equal(memory.get(key),saved);
  el('new').onclick();
  action('reset');
  assert.deepEqual(restore(memory.get(key)),fresh());
  assert.equal(el('dialog').open,false);
 }finally{for(const [k,d] of Object.entries(before))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
});
