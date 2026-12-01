import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshAction,restoreAction} from '../../../src/action-domain.ts';
test('action encounter blocks, counters, casts, and recovers to town through controller input', async()=>{
 const saveKey='quiet-meridian-first-person-v1', elements=new Map(), listeners={};
 const saved={...freshAction(),x:-3,z:-3.5,hp:15,quest:1};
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
   getContext(kind){assert.equal(kind,'2d');return context;},requestPointerLock(){return Promise.reject(Error('unavailable in fixture'));},
  });
  return elements.get(id);
 };
 let booted;
 const ready=new Promise(resolve=>{booted=resolve;});
 const fake={
  location:{search:''},
  localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},
  document:{querySelector:s=>s==='#app'?el('app'):null,getElementById:el,addEventListener(){}},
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
  let now=0;
  const frame=()=>{now+=50;frames.shift()(now);};
  const advanceUntil=(condition,message)=>{
   for(let i=0;i<110&&!condition();i++)frame();
   assert.ok(condition(),message);
  };
  const key=(name,down=true)=>listeners[down?'keydown':'keyup']({key:name,preventDefault(){}});
  const notice=()=>el('notice').textContent??'';
  key('Alt');
  advanceUntil(()=>notice().includes('Shield block'),'shield block was reported');
  assert.match(el('health-value').textContent,/12 \/ 100/);
  key('Alt',false);
  frame();
  el('strike').onclick();
  advanceUntil(()=>notice().includes('Blade strike'),'counterstrike was reported');
  el('cast').onclick();
  advanceUntil(()=>Number(el('mana').value)<75,'Starfire consumed magicka');
  advanceUntil(()=>el('action-dialog').open,'unblocked lethal hit opened recovery dialog');
  assert.match(el('action-dialog-content').innerHTML,/Wake in Bellwether/);
  assert.equal(el('dismiss').hidden,true);
  el('action-dialog').handlers.click({target:{closest:()=>({dataset:{choice:'recover'}})}});
  const recovered=JSON.parse(memory.get(saveKey));
  assert.equal(recovered.dead,false);
  assert.equal(recovered.hp,100);
  assert.equal(recovered.z,14);
  assert.equal(recovered.coins,saved.coins-8);
  assert.equal(recovered.quest,saved.quest);
  assert.equal(el('action-dialog').open,false);
 }finally{for(const [k,d] of Object.entries(old))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
});
