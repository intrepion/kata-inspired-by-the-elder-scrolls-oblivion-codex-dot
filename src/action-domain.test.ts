import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshAction, tickAction } from './action-domain';
test('continuous movement follows the camera and diagonal input is normalized', () => {
    const straight = freshAction(), diagonal = freshAction();
    tickAction(straight, { forward: 1, strafe: 0 }, 0.2);
    tickAction(diagonal, { forward: 1, strafe: 1 }, 0.2);
    assert.ok(straight.z < 14 && straight.z > 13);
    assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z - 14) - Math.hypot(straight.x, straight.z - 14)) < 0.001);
});
import { attack, cast, canStand, choose, dialogueFor, focusPlace, restoreAction, angleTo, recover, worldSolids, jump } from './action-domain';
function face(s: ReturnType<typeof freshAction>, x: number, z: number) { s.yaw = angleTo(s, x, z); s.pitch = 0; }
const idle = { forward: 0, strafe: 0 };
function seconds(s: ReturnType<typeof freshAction>, n: number, block = false) { for (let i = 0; i < n * 50; i++)
    tickAction(s, { ...idle, block }, 0.02); }
test('walls and a sealed gate stop continuous travel; attunement opens a traversable gate', () => {
    const s = freshAction();
    s.z = -8;
    s.quest = 3;
    face(s, 0, -10.6);
    assert.equal(focusPlace(s)?.id, 'gate');
    seconds(s, 0.2);
    for (let i = 0; i < 20; i++)
        tickAction(s, { forward: 1, strafe: 0 }, 0.2);
    assert.ok(s.z > -10.1);
    assert.equal(choose(s, 'gate', 'open'), true);
    for (let i = 0; i < 5; i++)
        tickAction(s, { forward: 1, strafe: 0 }, 0.2);
    assert.ok(s.z < -10.6);
    assert.ok(canStand(s, s.x, s.z));
});
test('melee misses behind the player, low fatigue weakens blows, and only landed hits train Blade', () => {
    const s = freshAction(), e = s.enemies[0];
    s.x = e.x;
    s.z = e.z + 2;
    s.yaw = Math.PI;
    attack(s);
    assert.equal(e.hp, 54);
    assert.equal(s.practice.Blade, 0);
    s.cooldown = 0;
    s.fatigue = 100;
    face(s, e.x, e.z);
    attack(s);
    assert.equal(e.hp, 36);
    assert.equal(s.practice.Blade, 1);
    s.cooldown = 0;
    s.fatigue = 0;
    attack(s);
    assert.equal(e.hp, 28);
});
test('an enemy attacks in real time and a facing held shield reduces damage and trains Block', () => {
    const open = freshAction(), blocked = freshAction();
    for (const s of [open, blocked]) {
        s.x = -3;
        s.z = -3.3;
        face(s, -3, -5);
    }
    seconds(open, 1.2);
    seconds(blocked, 1.2, true);
    assert.ok(open.hp < 100);
    assert.ok(blocked.hp > open.hp);
    assert.ok(blocked.practice.Block > 0);
});
test('cast creates a travelling aim-dependent projectile and successful spell use trains Destruction', () => {
    const s = freshAction(), e = s.enemies[0];
    s.x = e.x;
    s.z = e.z + 4;
    face(s, e.x, e.z);
    cast(s);
    assert.equal(e.hp, 54);
    assert.equal(s.mana, 66);
    seconds(s, 0.5);
    assert.equal(e.hp, 29);
    assert.equal(s.practice.Destruction, 1);
});
test('spatial quest loop and discoveries reward once; unattuned gate and remote choices fail', () => {
    const s = freshAction();
    s.z = 12;
    face(s, 0, 10);
    assert.ok(dialogueFor(s, 'nera'));
    assert.equal(choose(s, 'nera', 'accept'), true);
    assert.equal(choose(s, 'nera', 'accept'), false);
    s.x = 0;
    s.z = 0;
    face(s, 0, -2);
    assert.equal(choose(s, 'shrine', 'ember'), true);
    assert.equal(choose(s, 'nera', 'attune'), false);
    s.z = 12;
    face(s, 0, 10);
    assert.equal(choose(s, 'nera', 'attune'), true);
    assert.equal(s.potions, 4);
    s.z = -8;
    face(s, 0, -10.6);
    assert.equal(choose(s, 'gate', 'open'), true);
    s.z = -17;
    face(s, 0, -19);
    assert.equal(choose(s, 'heart', 'heart'), false);
    s.enemies.find(e => e.boss)!.hp = 0;
    assert.equal(choose(s, 'heart', 'heart'), true);
    s.z = 12;
    face(s, 0, 10);
    assert.equal(choose(s, 'nera', 'finish'), true);
    assert.equal(s.quest, 5);
    assert.equal(s.coins, 48);
    assert.equal(choose(s, 'nera', 'finish'), false);
});
test('use-based skill gains prepare advancement; sleeping advances only after ten gains', () => {
    const s = freshAction();
    s.x = -7;
    s.z = 9;
    face(s, -7, 11);
    choose(s, 'bed', 'rest');
    assert.equal(s.level, 1);
    s.gains = 12;
    s.hp = 20;
    assert.equal(choose(s, 'bed', 'rest'), true);
    assert.equal(s.level, 2);
    assert.equal(s.hp, 110);
    assert.equal(s.gains, 2);
});
test('save round-trip preserves victories and original-mode data is rejected; malformed position is contained', () => {
    const s = freshAction();
    s.enemies[0].hp = 0;
    s.quest = 3;
    const saved = restoreAction(JSON.stringify(s));
    assert.equal(saved?.enemies[0].hp, 0);
    assert.equal(saved?.quest, 3);
    assert.equal(restoreAction('{"version":1}'), undefined);
    s.x = Infinity;
    assert.equal(restoreAction(JSON.stringify(s)), undefined);
    s.x = -8;
    s.z = 16;
    const recovered = restoreAction(JSON.stringify(s));
    assert.equal(recovered?.x, 0);
    assert.equal(recovered?.z, 14);
});
test('recovery preserves quest and defeated enemies while resetting live threats', () => {
    const s = freshAction();
    s.quest = 3;
    s.enemies[0].hp = 0;
    s.enemies[1].hp = 10;
    s.dead = true;
    s.hp = 0;
    recover(s);
    assert.equal(s.quest, 3);
    assert.equal(s.enemies[0].hp, 0);
    assert.equal(s.enemies[1].hp, 64);
    assert.equal(s.hp, 100);
    assert.equal(s.z, 14);
});

import { practice } from './action-domain';
test('reaching a skill cap clears practice and repeated use keeps the full save restorable', () => {
    const s = freshAction();
    s.skills.Athletics = 99;
    s.practice.Athletics = 17.9;
    s.quest = 3;
    s.cache = true;
    s.enemies[0].hp = 0;
    practice(s, 'Athletics', 0.2);
    assert.equal(s.skills.Athletics, 100);
    assert.equal(s.practice.Athletics, 0);
    assert.equal(s.gains, 1);
    for (let i = 0; i < 2000; i++) practice(s, 'Athletics', 0.1);
    assert.equal(s.gains, 1);
    const restored = restoreAction(JSON.stringify(s));
    assert.ok(restored);
    assert.equal(restored.skills.Athletics, 100);
    assert.equal(restored.practice.Athletics, 0);
    assert.equal(restored.quest, 3);
    assert.equal(restored.cache, true);
    assert.equal(restored.enemies[0].hp, 0);
});

import { commandAction } from './action-domain';
import { BlockInput } from './action-input';
test('releasing one block source preserves other mouse, keyboard and on-screen holds', () => {
    const sources = ['mouse:1', 'keyboard:AltLeft', 'keyboard:AltRight', 'button:4', 'button:5'];
    for (const first of sources) for (const second of sources.filter(v => v !== first)) {
        const input = new BlockInput(), s = freshAction();
        input.press(first);
        input.press(second);
        input.release(first);
        tickAction(s, { ...idle, block: input.held }, 0.02);
        assert.equal(s.blocking, true, `${second} remains held after ${first} releases`);
        input.release(second);
        tickAction(s, { ...idle, block: input.held }, 0.02);
        assert.equal(s.blocking, false);
    }
    const input = new BlockInput();
    for (const source of sources) input.press(source);
    input.clear();
    assert.equal(input.held, false);
});
test('typed aim commands bound pitch and drive camera-relative movement', () => {
    const s = freshAction();
    commandAction(s, { type: 'aim', yawDelta: Math.PI / 2, pitchDelta: 100 });
    assert.equal(s.pitch, 0.9);
    tickAction(s, { forward: 1, strafe: 0 }, 0.1);
    assert.ok(s.x > 0.3);
    assert.equal(s.z, 14);
    commandAction(s, { type: 'aim', yawDelta: 0, pitchDelta: -100 });
    assert.equal(s.pitch, -0.9);
});
test('typed ready, sneak and spell commands enforce action behavior in the domain', () => {
    const s = freshAction();
    tickAction(s, { ...idle, block: true }, 0.02);
    assert.equal(s.blocking, true);
    commandAction(s, { type: 'toggle-ready' });
    assert.equal(s.ready, false);
    assert.equal(s.blocking, false);
    attack(s);
    assert.equal(s.cooldown, 0);
    commandAction(s, { type: 'toggle-sneak' });
    assert.equal(s.sneak, true);
    tickAction(s, { forward: 1, strafe: 0, run: true }, 0.1);
    assert.ok(s.z > 13.85 && s.z < 14);
    s.hp = 50;
    commandAction(s, { type: 'select-spell', spell: 'heal' });
    cast(s);
    assert.equal(s.hp, 78);
    assert.equal(s.bolts.length, 0);
    commandAction(s, { type: 'select-spell', spell: 'fire' });
    assert.equal(s.spell, 'fire');
});

test('sustained basic strikes cannot suppress the guardian attack windup', () => {
    const s = freshAction();
    for (const e of s.enemies) if (!e.boss) e.hp = 0;
    const guardian = s.enemies.find(e => e.boss)!;
    s.x = guardian.x;
    s.z = guardian.z + 1.7;
    face(s, guardian.x, guardian.z);
    for (let i = 0; i < 200 && guardian.hp > 0; i++) {
        if (s.cooldown === 0) attack(s);
        tickAction(s, idle, 0.02);
    }
    assert.ok(s.hp < 100, 'guardian must be able to retaliate against basic-attack spam');
    assert.equal(guardian.hp, 0);
});
test('a power attack interrupts a windup while a basic strike leaves its timing intact', () => {
    const basic = freshAction(), power = freshAction();
    for (const s of [basic, power]) {
        const e = s.enemies[0];
        s.x = e.x;
        s.z = e.z + 1.7;
        face(s, e.x, e.z);
        e.phase = 'windup';
        e.timer = 0.4;
    }
    attack(basic);
    assert.equal(basic.enemies[0].phase, 'windup');
    assert.equal(basic.enemies[0].timer, 0.4);
    attack(power, true);
    assert.equal(power.enemies[0].phase, 'recover');
    assert.equal(power.enemies[0].timer, 0.7);
});

import { enemyNotices, hidden } from './action-domain';
function stealthScenario() {
 const s=freshAction();s.x=-3;s.z=-3;s.sneak=true;s.yaw=0;
 const e=s.enemies[0];e.x=-3;e.z=-5;e.homeX=-3;e.homeZ=-5;e.facing=0;
 return {s,e};
}
test('sneaking respects facing, close proximity and occluding walls',()=>{
 const {s,e}=stealthScenario();assert.equal(hidden(s),true);assert.equal(enemyNotices(s,e),false);
 s.z=-7;assert.equal(enemyNotices(s,e),true);s.z=-4;assert.equal(enemyNotices(s,e),true);
 s.x=0;s.z=-8;e.x=0;e.z=-14;e.facing=Math.PI;assert.equal(enemyNotices(s,e),false);
});
test('an unaware blade strike gains a bonus once and never stacks power attack damage',()=>{
 const normal=stealthScenario(),power=stealthScenario();normal.e.hp=power.e.hp=500;
 attack(normal.s);attack(power.s,true);assert.equal(normal.e.hp,428);assert.equal(power.e.hp,428);
 assert.equal(normal.e.phase,'chase');assert.equal(normal.s.practice.Sneak,1);
 normal.s.cooldown=0;normal.s.fatigue=100;attack(normal.s);assert.equal(normal.e.hp,410);assert.equal(normal.s.practice.Sneak,1);
});
test('other observers prevent surprise bonuses and alerted foes still detect crouched players',()=>{
 const {s,e}=stealthScenario();e.hp=500;const other=s.enemies[1];other.x=-1;other.z=-3;other.phase='chase';
 assert.equal(hidden(s),false);attack(s);assert.equal(e.hp,482);assert.equal(s.practice.Sneak,0);
});
test('Sneak improves through hidden movement near living enemies, not idle crouching or empty fields',()=>{
 const {s}=stealthScenario();seconds(s,1);assert.equal(s.practice.Sneak,0);
 tickAction(s,{forward:0,strafe:1},.2);assert.ok(s.practice.Sneak>0);
 const before=s.practice.Sneak;s.enemies.forEach(e=>e.hp=0);tickAction(s,{forward:0,strafe:1},.2);assert.equal(s.practice.Sneak,before);
 s.skills.Sneak=99;practice(s,'Sneak',10);assert.equal(s.skills.Sneak,100);assert.equal(s.practice.Sneak,0);
});
test('older action saves gain default Sneak values and new saves retain trained skill',()=>{
 const s=freshAction();const old=JSON.parse(JSON.stringify(s));delete old.skills.Sneak;delete old.practice.Sneak;
 const loaded=restoreAction(JSON.stringify(old))!;assert.equal(loaded.skills.Sneak,25);assert.equal(loaded.practice.Sneak,0);
 s.skills.Sneak=40;s.practice.Sneak=1.5;const current=restoreAction(JSON.stringify(s))!;assert.equal(current.skills.Sneak,40);assert.equal(current.practice.Sneak,1.5);
 for(const n of [-1,101,25.5]){s.skills.Sneak=n;assert.equal(restoreAction(JSON.stringify(s)),undefined);}
});

test('action save rejects invalid types, out-of-range fields and malformed enemy records', () => {
    const valid = freshAction();
    assert.ok(restoreAction(JSON.stringify(valid)));
    const malformed: [string, unknown][] = [
        ['version', 2], ['x', '0'], ['quest', 1.5], ['quest', -1], ['quest', 6],
        ['level', 0], ['level', 51], ['level', 1.5], ['coins', -1], ['coins', 100001],
        ['potions', -1], ['potions', 1001], ['gains', -1], ['gains', 1001],
        ['ready', 1], ['hp', -1], ['hp', 101], ['mana', -1], ['mana', 81],
        ['fatigue', -1], ['fatigue', 101], ['pitch', 0.91], ['x', 17], ['z', 23],
        ['skills', null], ['skills', 1], ['skills', []], ['practice', []],
        ...([null, '25', -1, 24, 25.5, 101].map(value => ['skills', {...valid.skills, Blade: value}]) as [string, unknown][]),
        ['enemies', null], ['enemies', []],
        ...([null, 1, {...valid.enemies[0], id: 'unknown'},
            ...['54', -1, 1000].map(hp => ({...valid.enemies[0], hp}))].map(enemy =>
            ['enemies', [enemy, ...valid.enemies.slice(1)]]) as [string, unknown][]),
    ];
    for (const [field, value] of malformed) {
        assert.equal(restoreAction(JSON.stringify({...valid, [field]: value})), undefined, field + ': ' + JSON.stringify(value));
    }
    for (const raw of ['null', '[]', '1', '{']) assert.equal(restoreAction(raw), undefined, raw);
    assert.equal(restoreAction(JSON.stringify({...valid, hp: 0, dead: false}))?.dead, true);
});

test('failed spells cost nothing; a downward projectile ends on the ground without gaining skill', () => {
    const s = freshAction();
    s.mana = 13;
    cast(s);
    assert.equal(s.mana, 13);
    assert.equal(s.castCooldown, 0);
    assert.equal(s.bolts.length, 0);
    assert.match(s.log[0], /Not enough magicka/);
    s.mana = 80;
    s.spell = 'heal';
    cast(s);
    assert.equal(s.mana, 80);
    assert.equal(s.castCooldown, 0);
    assert.match(s.log[0], /already full/);
    s.spell = 'fire';
    s.pitch = -0.8;
    cast(s);
    assert.equal(s.bolts.length, 1);
    seconds(s, 0.25);
    assert.equal(s.bolts.length, 0);
    assert.equal(s.practice.Destruction, 0);
});

test('jump rises and lands, a resting clock stays still and a fallen traveler cannot move', () => {
    const s = freshAction();
    jump(s);
    seconds(s, 0.2);
    assert.ok(s.y > 0 && s.vy > 0);
    seconds(s, 1);
    assert.equal(s.y, 0);
    assert.equal(s.vy, 0);
    const before = structuredClone(s);
    tickAction(s, {...idle, run: true}, -1);
    assert.deepEqual(s, before);
    s.dead = true;
    const fallen = structuredClone(s);
    tickAction(s, {forward: 1, strafe: 1, run: true}, 1);
    assert.deepEqual(s, fallen);
});


test('running trains Athletics and opens a rest prompt on the tenth gain', () => {
    const walking = freshAction();
    const running = freshAction();
    walking.gains = running.gains = 9;
    running.practice.Athletics = 17.9;
    tickAction(walking, {forward: 1, strafe: 0}, 0.2);
    tickAction(running, {forward: 1, strafe: 0, run: true}, 0.2);
    assert.ok(running.z < walking.z);
    assert.equal(walking.gains, 9);
    assert.equal(running.gains, 10);
    assert.match(running.log[0], /Rest in the Copper Eave/);
    practice(running, 'Athletics', 18);
    assert.equal(running.gains, 11);
});

test('failed aim and recovery are harmless, while trained stealth increases an equipped surprise strike', () => {
    const s = freshAction();
    const initial = structuredClone(s);
    recover(s);
    commandAction(s, {type: 'aim', yawDelta: Infinity, pitchDelta: 0});
    commandAction(s, {type: 'aim', yawDelta: 1, pitchDelta: Number.NaN});
    assert.deepEqual(s, initial);
    s.dead = true;
    commandAction(s, {type: 'toggle-ready'});
    cast(s);
    assert.equal(s.ready, true);
    assert.equal(s.bolts.length, 0);
    const trained = freshAction(), novice = freshAction();
    for (const t of [trained, novice]) {
        t.x = 0; t.z = -16; t.gateOpen = true;
        t.sneak = true;
        t.enemies.filter(e => !e.boss).forEach(e => {e.hp = 0;});
        face(t, 0, -17.5);
    }
    trained.skills.Sneak = 50;
    trained.weapon = true;
    attack(novice);
    attack(trained);
    assert.match(novice.log[0], /Sneak attack ×4: 72 damage/);
    assert.match(trained.log[0], /Sneak attack ×6: 130 damage/);
    assert.equal(trained.enemies.find(e => e.boss)?.hp, 0);
});

test('shrine and sealed gate distinguish visiting early, attunement and returning after opening', () => {
    const s = freshAction();
    s.z = 0; face(s, 0, -2);
    assert.match(dialogueFor(s, 'shrine')?.body ?? '', /empty shrine/);
    assert.deepEqual(dialogueFor(s, 'shrine')?.options, []);
    s.z = -8; face(s, 0, -10.6);
    assert.match(dialogueFor(s, 'gate')?.body ?? '', /gate is sealed/);
    assert.equal(choose(s, 'gate', 'open'), false);
    s.quest = 3;
    assert.equal(choose(s, 'gate', 'open'), true);
    assert.match(dialogueFor(s, 'gate')?.body ?? '', /stands open/);
    assert.deepEqual(dialogueFor(s, 'gate')?.options, []);
});
