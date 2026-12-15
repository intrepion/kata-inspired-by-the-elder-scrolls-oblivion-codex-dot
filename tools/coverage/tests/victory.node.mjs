import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshAction,restoreAction} from '../../../src/action-domain.ts';
test('action encounter survives interruptions and wins through a charged strike and Starfire', async()=>{
 const saveKey='quiet-meridian-first-person-v1', elements=new Map(), listeners={};
 const saved={...freshAction(),x:-3,z:-3.5,hp:70,quest:1,cache:true};
 const encoded=JSON.stringify(saved);
 assert.equal(restoreAction(encoded)?.z,saved.z);
 const memory=new Map([[saveKey,encoded]]);
 const frames=[], draw=[];
 const context={canvas:{width:1100,height:680}};
 for(const name of ['arc','beginPath','closePath','fill','fillRect','fillText','lineTo','moveTo','restore','rotate','save','stroke','strokeRect','translate'])context[name]=(...args)=>{
  assert.ok(args.filter(v=>typeof v==='number').every(Number.isFinite), name+' uses finite coordinates');
  if(draw.length<2000)draw.push([name,...args]);
 };
 context.createLinearGradient=(...args)=>{
  assert.ok(args.every(Number.isFinite));
  return {addColorStop(at,color){assert.ok(at>=0&&at<=1);assert.equal(typeof color,'string');}};
 };
 const el=id=>{
  if(!elements.has(id))elements.set(id,{innerHTML:'',open:false,
   handlers:{},addEventListener(type,handler){this.handlers[type]=handler;}, showModal(){this.open=true;},close(){this.open=false;},
   focus(){this.focusCount=(this.focusCount??0)+1;},remove(){this.removed=true;},
   setPointerCapture(id){this.capture=id;},getContext(kind){assert.equal(kind,'2d');return context;},requestPointerLock(){return Promise.reject(Error('unavailable in fixture'));},
  });
  return elements.get(id);
 };
 let booted,now=0;
 const ready=new Promise(resolve=>{booted=resolve;});
 const fake={
  location:{search:''},
  localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},
  document:{querySelector:s=>s==='#app'?el('app'):null,getElementById:el,addEventListener(k,f){listeners[k]=f;}},
  performance:{now:()=>now+100},
  window:{addEventListener:(k,f)=>{listeners[k]=f;}},
  requestAnimationFrame(fn){frames.push(fn);booted();return frames.length;},
 };
 const old=Object.fromEntries(Object.keys(fake).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(fake))Object.defineProperty(globalThis,k,{configurable:true,value:v});
 try{
  await import('../../../src/main.ts');
  await ready;
  assert.match(el('app').innerHTML,/Continue action journey/);
  el('begin').onclick();
  await Promise.resolve();
  const frame=()=>{now+=50;frames.shift()(now);};
  const advanceUntil=(condition,message)=>{
   for(let i=0;i<110&&!condition();i++)frame();
   assert.ok(condition(),message);
  };
  const key=(name,down=true,options={})=>listeners[down?'keydown':'keyup']({key:name,preventDefault(){},...options});
  const notice=()=>el('notice').textContent??'';
  const block=el('block'),canvas=el('action-view');
  function pointer(button,id,currentTarget=canvas){return {button,pointerId:id,currentTarget};}
  block.handlers.pointerdown(pointer(2,1,block));
  assert.equal(block.capture,1);
  advanceUntil(()=>notice().includes('Shield block'),'first strike was blocked with pointer control');
  block.handlers.pointercancel(pointer(2,1,block));
  canvas.handlers.pointerdown(pointer(2,2));
  await Promise.resolve();
  assert.equal(canvas.capture,2);
  listeners.mousemove({movementX:8,movementY:0});
  listeners.mousemove({movementX:-8,movementY:0});
  listeners.pointerup(pointer(2,2));
  el('pause').onclick();
  assert.match(el('action-dialog-content').innerHTML,/The valley waits/);
  el('dismiss').onclick();
  key('j');
  for(let i=0;i<10;i++)frame();
  key('j',false);
  advanceUntil(()=>notice().includes('Power attack'),'key hold delivered a power attack');
  key('1');
  key('1',false);
  key('c');
  key('c',false);
  frame();
  advanceUntil(()=>notice().includes('Starfire hits'),'projectile hits the target');
  const focus=el('action-view').focusCount;
  el('journal').onclick();
  assert.match(el('action-dialog-content').innerHTML,/Briar marauder/);
  el('dismiss').onclick();
  const won=JSON.parse(memory.get(saveKey));
  assert.equal(won.enemies.find(e=>e.id==='briar').hp,0);
  assert.ok(won.coins>saved.coins);
  assert.equal(won.dead,false);
  assert.ok(el('action-view').focusCount>focus);
  key('2');key('2',false);
  const hp=won.hp;
  for(let i=0;i<20;i++)frame();
  key('c');key('c',false);
  advanceUntil(()=>notice().includes('Mending light'),'healing reaches the real controller');
  assert.ok(el('health').value>hp);
 }finally{for(const [k,d] of Object.entries(old))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
});
