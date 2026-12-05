import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshAction, angleTo, focusPlace, dialogueFor, choose, drink, jump, objectivePlace, places} from '../../../src/action-domain.ts';

test('first-person merchant and cache choices cannot charge an unaffordable purchase or reward twice', () => {
 const s=freshAction();
 const visit=id=>{
   const p=places.find(p=>p.id===id);
   s.x=p.x;s.z=p.z+1;s.yaw=angleTo(s,p.x,p.z);s.pitch=0;
   assert.equal(focusPlace(s)?.id,id);
 };
 visit('orin');
 s.coins=5;
 assert.deepEqual(dialogueFor(s,'orin')?.options,[]);
 choose(s,'orin','buy');assert.equal(s.coins,5);
 s.coins=30;
 assert.deepEqual(dialogueFor(s,'orin')?.options.map(o=>o.id),['buy','weapon']);
 choose(s,'orin','weapon');
 assert.equal(s.coins,6);
 assert.equal(s.weapon,true);
 assert.deepEqual(dialogueFor(s,'orin')?.options.map(o=>o.id),['buy']);
 const potions=s.potions;
 choose(s,'orin','buy');
 assert.equal(s.coins,0);assert.equal(s.potions,potions+1);
 visit('cache');
 assert.match(dialogueFor(s,'cache').body,/two draughts/);
 choose(s,'cache','cache');
 assert.equal(s.coins,12);assert.equal(s.potions,potions+3);
 assert.match(dialogueFor(s,'cache').body,/empty/);
 choose(s,'cache','cache');
 assert.equal(s.coins,12);assert.equal(s.potions,potions+3);
});
test('consumables and jumping respect health, inventory and grounded state', () => {
 const s=freshAction();
 const full=s.hp,potions=s.potions;
 drink(s);assert.equal(s.potions,potions);
 s.hp=full-20;
 drink(s);assert.equal(s.hp,full);assert.equal(s.potions,potions-1);
 s.potions=0;s.hp=full-20;
 drink(s);assert.equal(s.hp,full-20);
 const rested=s.fatigue;
 jump(s);assert.ok(s.vy>0);assert.equal(s.fatigue,rested-7);
 s.y=.25;s.vy=1;
 jump(s);assert.equal(s.vy,1);assert.equal(s.fatigue,rested-7);
 s.dead=true;s.y=0;s.vy=0;s.potions=1;
 jump(s);drink(s);assert.equal(s.vy,0);assert.equal(s.potions,1);
});
test('compass sends an attuned traveler to the gate before pointing at the lens', () => {
 const s=freshAction();
 assert.equal(objectivePlace(s).id,'nera');
 s.quest=1;assert.equal(objectivePlace(s).id,'shrine');
 s.quest=3;assert.equal(objectivePlace(s).id,'gate');
 s.gateOpen=true;assert.equal(objectivePlace(s).id,'heart');
});
