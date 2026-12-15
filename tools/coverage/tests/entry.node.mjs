import {test} from 'node:test';
import assert from 'node:assert/strict';
test('action mode recovers a bad save and accepts Nera’s quest through keyboard movement', async()=>{
 const saveKey='quiet-meridian-first-person-v1', elements=new Map(), listeners={}, documentEvents={};
 let failWrites=false;
 const memory=new Map([[saveKey,'{broken']]);
 const frames=[], draw=[];
 const context={canvas:{width:1100,height:680}};
 for(const name of ['arc','beginPath','closePath','fill','fillRect','fillText','lineTo','moveTo','restore','rotate','save','stroke','strokeRect','translate'])context[name]=(...args)=>{
  assert.ok(args.filter(v=>typeof v==='number').every(Number.isFinite), name+' uses finite coordinates');
  draw.push([name,...args]);
 };
 context.createLinearGradient=(...args)=>{
  assert.ok(args.every(Number.isFinite));
  return {addColorStop(at,color){assert.ok(at>=0&&at<=1);assert.equal(typeof color,'string');}};
 };
 const el=id=>{
  if(!elements.has(id))elements.set(id,{innerHTML:'',open:false,
   handlers:{},addEventListener(type,handler){this.handlers[type]=handler;}, showModal(){this.open=true;},close(){this.open=false;},
   focus(){this.focusCount=(this.focusCount??0)+1;},remove(){this.removed=true;},
   setPointerCapture(id){this.captured=id;},
   getContext(kind){assert.equal(kind,'2d');return context;},requestPointerLock(){return Promise.reject(Error('unavailable in fixture'));},
  });
  return elements.get(id);
 };
 let booted;
 const ready=new Promise(resolve=>{booted=resolve;});
 const fake={
  location:{search:''},
  performance:{now:()=>1100},
  localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>{if(failWrites)throw Error('fixture storage full');memory.set(k,v);}},
  document:{querySelector:s=>s==='#app'?el('app'):null,getElementById:el,addEventListener:(k,f)=>{documentEvents[k]=f;},exitPointerLock(){this.pointerLockElement=null;documentEvents.pointerlockchange();}},
  window:{addEventListener:(k,f)=>{listeners[k]=f;}},
  requestAnimationFrame(fn){frames.push(fn);booted();return frames.length;},
 };
 const old=Object.fromEntries(Object.keys(fake).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(fake))Object.defineProperty(globalThis,k,{configurable:true,value:v});
 try{
  await import('../../../src/main.ts');
  await ready;
  assert.match(el('app').innerHTML,/Enter the valley/);
  assert.match(el('save-state').textContent,/Unreadable action save ignored/);
  el('journal').onclick();el('pause').onclick();el('activate').onclick();
  el('strike').onclick();el('cast').onclick();el('draught').onclick();
  el('block').handlers.pointerdown({});el('action-view').handlers.pointerdown({});
  documentEvents.mousemove({});
  listeners.keydown({key:'w'});listeners.blur();
  assert.equal(el('action-dialog').open,false);
  assert.equal(memory.get(saveKey),'{broken');
  el('begin').onclick();await Promise.resolve();
  assert.equal(el('launch').removed,true);
  assert.match(el('notice').textContent,/Mouse capture unavailable/);
  assert.match(el('save-state').textContent,/Action journey saved/);
  assert.equal(frames.length,1);
  frames.shift()(125);
  assert.equal(frames.length,1,'render schedules the next frame');
  assert.ok(draw.some(([name,x,y,w,h])=>name==='fillRect'&&x===0&&y===0&&w===1100&&h===680),'background fills the canvas');
  assert.ok(draw.filter(([name])=>name==='lineTo').length>10,'scene projects real polygons');
  assert.ok(draw.some(([name,label])=>name==='fillText'&&label==='◆'),'objective compass marker is drawn');
  assert.match(el('objective').textContent,/Nera/);
  assert.match(el('location').textContent,/BELLWETHER VALLEY/);
  const begun=JSON.parse(memory.get(saveKey));
  assert.ok(begun.hp>0);
  el('journal').onclick();assert.equal(el('action-dialog').open,true);
  assert.match(el('action-dialog-content').innerHTML,/Journal &amp; skills/);
  assert.match(el('action-dialog-content').innerHTML,/Athletics/);
  const focused=el('action-view').focusCount;
  el('dismiss').onclick();assert.equal(el('action-dialog').open,false);
  assert.equal(el('action-view').focusCount,focused+1);
  const resumed=JSON.parse(memory.get(saveKey));
  for(const field of ['quest','hp','x','z'])assert.equal(resumed[field],begun[field]);
  const key=(name,down=true)=>{
   let handled=false;listeners[down?'keydown':'keyup']({key:name,preventDefault(){handled=true;}});
   if(down)assert.ok(handled);
  };
  key(' ');
  assert.equal(el('action-dialog').open,false,'Nera is out of reach initially');
  key(' ',false);
  key('w');
  for(let time=175;time<=925&&!el('objective').textContent.includes('Space: Nera');time+=50)frames.shift()(time);
  key('w',false);
  assert.match(el('objective').textContent,/Space: Nera/);
  key(' ');
  assert.equal(el('action-dialog').open,true);
  assert.match(el('action-dialog-content').innerHTML,/I will recover the ember/);
  function choose(choice){el('action-dialog').handlers.click({target:{closest:()=>({dataset:{choice}})}});}
  choose('accept');
  assert.equal(JSON.parse(memory.get(saveKey)).quest,1);
  assert.match(el('action-dialog-content').innerHTML,/Mere Shrine lies north/);
  choose('close');
  assert.equal(el('action-dialog').open,false);
  assert.ok(JSON.parse(memory.get(saveKey)).z<resumed.z);
  key('2');key('2',false);
  frames.shift()(1050);
  assert.match(el('objective').textContent,/Mere Shrine/);
  assert.match(el('equipped').textContent,/Mending/);
  listeners.blur(); assert.match(el('action-dialog-content').innerHTML,/The valley waits/);
  assert.equal(el('action-dialog').open,true);
  assert.match(el('action-dialog-content').innerHTML,/paused/);
  let canceled=false;
  el('action-dialog').handlers.cancel({preventDefault(){canceled=true;}});
  assert.equal(canceled,true);
  assert.equal(el('action-dialog').open,false);
  key('Escape');assert.match(el('action-dialog-content').innerHTML,/The valley waits/);
  el('action-dialog').handlers.click({target:{closest:()=>null}});
  assert.equal(el('action-dialog').open,true);
  listeners.keydown({key:'w'});listeners.blur();
  el('dismiss').onclick();
  key('Tab');assert.match(el('action-dialog-content').innerHTML,/Journal &amp; skills/);
  choose('new');
  assert.match(el('action-dialog-content').innerHTML,/replaces only this mode/);
  choose('close');assert.equal(JSON.parse(memory.get(saveKey)).quest,1);
  key('Tab');choose('new');choose('reset');
  assert.equal(JSON.parse(memory.get(saveKey)).quest,0);
  assert.equal(el('action-dialog').open,false);

  const canvas=el('action-view');
  canvas.requestPointerLock=()=>{throw Error('fixture denies synchronous capture');};
  canvas.handlers.pointerdown({pointerId:8,button:0});
  assert.equal(canvas.captured,8);
  assert.match(el('notice').textContent,/Drag the view or use arrows/);
  documentEvents.mousemove({movementX:200,movementY:-200});
  listeners.pointerup({pointerId:8,button:0});
  el('pause').onclick();el('dismiss').onclick();
  let after=JSON.parse(memory.get(saveKey));
  assert.ok(Math.abs(after.yaw-.3)<.001);
  assert.equal(after.pitch,.25);
  fake.document.pointerLockElement=canvas;
  documentEvents.pointerlockchange();
  canvas.handlers.pointerdown({pointerId:1,button:0});
  listeners.pointerup({pointerId:1,button:0});
  fake.document.exitPointerLock();
  assert.match(el('action-dialog-content').innerHTML,/The valley waits/);
  el('dismiss').onclick();
  after=JSON.parse(memory.get(saveKey));
  assert.ok(after.fatigue<100,'locked primary click swings the blade');
  el('cast').onclick();frames.shift()(1120);
  el('draught').onclick();
  key('f');key('f',false);
  key('Control');key('Control',false);
  key('e');key('e',false);
  key('h');key('h',false);
  listeners.keydown({key:'f',repeat:true,preventDefault(){}});
  listeners.keyup({key:'f'});
  listeners.keydown({key:'?',preventDefault(){assert.fail('unmapped key should retain browser behavior');}});
  listeners.keyup({key:'?'});
  frames.shift()(1250);
  assert.match(el('equipped').textContent,/HIDDEN.*sheathed/i);
  el('pause').onclick();el('dismiss').onclick();
  after=JSON.parse(memory.get(saveKey));
  assert.ok(after.bolts.length>0,'the rendered scene includes the live bolt');
  assert.equal(after.potions,3,'full health does not consume a draught');
  fake.document.hidden=true;documentEvents.visibilitychange();
  assert.match(el('action-dialog-content').innerHTML,/The valley waits/);
  failWrites=true;el('dismiss').onclick();
  assert.match(el('save-state').textContent,/Save failed/);
  assert.deepEqual(JSON.parse(memory.get(saveKey)),after);
  fake.document.hidden=false;documentEvents.visibilitychange();
  assert.equal(el('action-dialog').open,false);
 }finally{for(const [k,d] of Object.entries(old))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
});
