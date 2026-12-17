// Self-check for the rules: node check.js
const fs = require('fs'), assert = require('assert'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
for (const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new Function(m[1]); // every script parses
const E = new Function(src + ';return{newRun,startDepth,act,tick,buy,sell,reroll,sweep,leave,stock,upgrade,goalFor,sellFor,retry,use,bossMove,check,targetFor,price,rollCost,tall,SUPPLIES,BOSS,SH,think,points,place,interval,ghostY,settle,spawn,make,fits,blank,RELICS,EV,H,W}')();
const { newRun, act, tick, buy, sell, reroll, sweep, leave, think, RELICS, EV, H, W } = E;
const row = (gap, v = 'J') => Array.from({ length: W }, (_, x) => gap.includes(x) ? 0 : v);
const flush = S => { for (let i = 0; i < 60 && S.clear; i++) tick(S, 50); };

{ // four-line clear scores 800, completes a depth and pays out
  const S = newRun(); S.goal = 600; S.money = 11; S.grid[H - 5][0] = 'J'; for (let y = H - 4; y < H; y++) S.grid[y] = row([9]);
  S.cur = E.make(S, 'I', 0); act(S, 'cw'); while (act(S, 'right')); act(S, 'drop');
  assert.equal(S.score, 800); flush(S); assert.equal(S.phase, 'shop'); // 4 base + 3 for 33% over + 1 four-line + 2 low + 2 fast + 2 interest
  assert.equal(S.money, 11 + 14);
}
{ // emptying the board pays 1000 points and $5, once; leftovers pay nothing extra
  for (const left of [0, 1]) { const S = newRun(); S.goal = 1e9; if (left) S.grid[H - 5][0] = 'J'; for (let y = H - 4; y < H; y++) S.grid[y] = row([9]);
    S.cur = E.make(S, 'I', 0); act(S, 'cw'); while (act(S, 'right')); act(S, 'drop'); flush(S); assert.equal(S.score, left ? 800 : 1800); assert.equal(S.money, left ? 0 : 5); }
}
{ // relic maths
  const S = newRun(); S.combo = 0; S.grid[H - 1] = row([]);
  const p = (r, n = 1, src = { k: 'J' }) => { S.relics = r; for (let i = 1; i <= 4; i++) S.grid[H - i] = row([]); return E.points(S, [1, 2, 3, 4].slice(0, n).map(i => H - i), src).pts; };
  assert.equal(p({}), 100); assert.equal(p({ harpoon: 1 }), 0); assert.equal(p({ harpoon: 1 }, 4), 2000);
  assert.equal(p({ shoal: 1 }), 200); assert.equal(p({ trident: 1 }, 1, { k: 'T' }), 300); assert.equal(p({ fast: 1 }), 150);
}
{ // hold swaps once per piece, and the second hook holds two
  const S = newRun(), a = S.cur.k; act(S, 'hold'); assert.equal(S.hold[0].k, a); assert.equal(act(S, 'hold'), false);
  act(S, 'drop'); flush(S); act(S, 'hold'); assert.equal(S.cur.k, a); assert.equal(act(S, 'hold'), false, 'no endless holding');
  const D = newRun(); D.relics.hook = 1; for (let i = 0; i < 3; i++) { act(D, 'hold'); act(D, 'drop'); flush(D); } assert.equal(D.hold.length, 2);
}
{ // spare air saves one run-ending spawn; without it the run ends
  for (const tank of [1, 0]) { const S = newRun(); S.lives = 1; S.relics.tank = tank; for (let y = 0; y < H; y++) S.grid[y] = row([0]); E.spawn(S); assert.equal(S.phase, tank ? 'play' : 'over'); }
}
{ // pressing down never cashes in slow-speed time: one 16ms frame moves at most one row
  const S = newRun(); tick(S, 980); const y = S.cur.y; tick(S, 16, true); assert(S.cur.y - y <= 1);
}
{ // every piece starts fully in view on an open board
  const S = newRun(); for (const k in E.SH) { E.spawn(S, { k, g: 0 }); assert(S.cur.c.every(([, y]) => y + S.cur.y >= 2), k); }
}
{ // four-line clears in a row build up, misses keep the run alive, a smaller clear ends it
  const S = newRun(); S.goal = 1e9;
  const clear = n => { S.combo = -1; S.grid = S.grid.map(() => E.blank(S)); S.grid[H - n - 1][0] = 'J'; for (let y = H - n; y < H; y++) S.grid[y] = row([9]); S.cur = E.make(S, 'I', 0); act(S, 'cw'); while (act(S, 'right')); const b = S.score, m = S.money; act(S, 'drop'); const got = [S.score - b, S.money - m]; flush(S); return got; };
  assert.deepEqual([4, 4, 4, 4, 4, 4].map(clear), [[800, 0], [1200, 1], [1600, 2], [2000, 3], [2400, 3], [2400, 3]]);
  S.grid = S.grid.map(() => E.blank(S)); act(S, 'drop'); assert.equal(S.quad, 6);
  clear(1); assert.equal(S.quad, 0); assert.deepEqual(clear(4), [800, 0]);
}
{ // shop: buy, sell at a loss, slots, clashes, and the bag always returns to where it started
  const S = newRun(); S.phase = 'shop'; const bag = [...S.bag].sort().join('');
  for (const r of RELICS) { S.money = 50; S.offer = [r.id]; S.relics = {}; S.owned = []; assert(r.t && r.d && r.max && r.w, r.id); assert(buy(S, 0)); assert.equal(S.money, 50 - r.c); assert(sell(S, 0)); assert(S.money < 50 && S.money > 50 - r.c, r.id); assert.equal([...S.bag].sort().join(''), bag); }
  S.money = 1; S.offer = ['long']; assert.equal(buy(S, 0), false); S.money = 99; S.offer = ['harpoon', 'shoal']; assert(buy(S, 0)); assert.equal(buy(S, 1), false);
  S.owned = Array(6).fill({ id: 'long', paid: 5 }); S.offer = ['spy']; assert.equal(buy(S, 0), false);
  S.money = 3; assert(reroll(S)); assert.equal(reroll(S), false);
}
{ // bosses vary between runs and never repeat back to back
  const first = new Set(); for (let i = 0; i < 200; i++) { const S = newRun(); S.depth = 39; E.startDepth(S); first.add(S.bosses[0]); assert.equal(S.bosses.length, 10); S.bosses.forEach((b, j) => assert.notEqual(b, S.bosses[j - 1])); } assert.equal(first.size, Object.keys(E.BOSS).length);
}
{ // a run saved by the first version still loads
  const S = newRun(); for (const k of ['owned', 'money', 'bosses', 'pay']) delete S[k]; S.relics = { fast: 2 }; S.phase = 'draft'; S.depth = 5; S.acc = 900; E.upgrade(S); assert.equal(S.owned.length, 2); assert.equal(S.phase, 'shop'); leave(S); assert.equal(S.depth, 6);
}
{ // each boss: walls go up and come down, rubble rises
  const S = newRun(); S.depth = 11; S.bosses = ['kraken', 'angler', 'levi']; E.startDepth(S); assert.equal(S.boss, 'levi'); assert(S.grid.every(r => r[0] === '#' && r[9] === '#'));
  S.got = S.goal; E.settle(S); assert.equal(S.phase, 'won'); assert(S.grid.every(r => r.every(c => !c)));
}
{ // special pieces
  const at = (k, x, f) => { const S = newRun(); S.goal = 1e9; f(S); S.cur = E.make(S, k, 0); S.cur.x = x; act(S, 'drop'); return S; };
  let S = at('G', 3, S => { S.grid[H - 4][3] = 'J'; S.grid[H - 2][3] = 'J'; }); assert.equal(S.grid[H - 1][3], 'G', 'ghost crab reaches the deepest gap');
  S = at('N', 3, S => { for (let y = H - 8; y < H; y++) S.grid[y][3] = 'J'; }); assert.equal(S.grid.filter(r => r[3]).length, 2, 'drill bores 6');
  S = at('Q', 3, S => { S.grid[H - 1] = row([0, 3, 7]); }); assert.equal(S.lines, 1, 'starfish completes its row');
  S = newRun(); S.goal = 1e9; for (let y = H - 5; y < H; y++) S.grid[y] = row([9]); S.cur = E.make(S, 'Y', 0); act(S, 'cw'); while (act(S, 'right')); act(S, 'drop'); assert.equal(S.score, 1050); assert.equal(S.quad, 1);
}
{ // bosses
  const on = b => { const S = newRun(); S.boss = b; S.goal = 1e9; return S; };
  let S = on('crab'); assert.equal(act(S, 'hold'), false);
  S = on('siren'); let x = S.cur.x; act(S, 'left'); assert.equal(S.cur.x, x - 1); S.dp = 6; act(S, 'left'); assert.equal(S.cur.x, x, 'swapped');
  S = on('whirl'); S.grid[H - 1] = row([0]); E.bossMove(S); assert.equal(S.grid[H - 1].filter(c => c).length, 9); assert(S.grid[H - 1][1] === 0 || S.grid[H - 1][9] === 0);
  S = on('shark'); S.grid[H - 1] = row([0]); E.bossMove(S); assert(S.grid[H - 1].filter(c => c).length < 9);
  S = on('ice'); S.grid[H - 1] = row([]); S.grid[H - 1][2] = 'Jf'; S.src = { k: 'J', chain: 0 }; assert.equal(E.check(S), false); assert.equal(S.grid[H - 1][2], 'J'); assert.equal(E.check(S), true, 'clears after thawing');
}
{ // the leviathan's walls must not hand out free lines to a stack with an open side column
  const S = newRun(); for (let y = H - 10; y < H; y++) S.grid[y] = row([9]); S.depth = 3; S.bosses = ['levi']; E.startDepth(S); S.goal = 1e9; act(S, 'drop'); assert.equal(S.lines, 0); assert.equal(S.score, 0);
}
{ // still water announces its end, and the chest reports its prize
  const S = newRun(); S.frz = 100; EV.length = 0; tick(S, 200); assert(EV.some(e => e.t === 'flow'));
  S.phase = 'shop'; S.money = 5; S.extra = ['chest']; E.use(S, 0); assert.equal(S.prize, S.money);
}
{ // spinning cannot keep a piece up forever, and copying cannot beat a find's limit
  const S = newRun(); S.cur = E.make(S, 'I', 0); let ms = 0; while (S.dp === 0 && ms < 90000) { act(S, 'cw'); tick(S, 16); ms += 16; } assert(ms < 60000, 'stalled');
  S.phase = 'shop'; S.money = 50; S.relics = { ping: 2 }; S.owned = [{ id: 'ping', paid: 5 }, { id: 'ping', paid: 5 }]; S.offer = ['ping']; assert.equal(buy(S, 0), false);
}
{ // a frozen piece in hold thaws when the frost whale is beaten
  const S = newRun(); S.boss = 'ice'; S.hold = [{ k: 'T', g: 0, f: true }]; S.got = S.goal; S.cur = null; E.settle(S); assert.equal(S.hold[0].f, false);
}
{ // losing a life at a boss depth brings back the same boss, even if nothing looked it up beforehand
  for (let i = 0; i < 40; i++) { const S = newRun(); S.phase = 'shop'; S.depth = 7; S.bosses = []; leave(S); const b = S.boss; S.lives = 2; S.phase = 'fell'; E.retry(S); assert.equal(S.boss, b); }
}
{ // three lives: each loss replays the depth from how it began, the third ends the dive
  const S = newRun(); S.phase = 'shop'; S.depth = 6; S.money = 9; S.score = 500; S.owned = [{ id: 'tank', paid: 8 }]; S.relics = { tank: 1 }; S.map = true; leave(S); const goal = S.goal, boss = S.bosses.join();
  for (const left of [2, 1]) {
    S.score += 999; S.money += 50; let n = 0; while (S.phase === 'play' && n++ < 500) { if (S.clear) tick(S, 600); else act(S, 'drop'); }
    assert.equal(S.phase, 'fell'); assert.equal(S.lives, left); assert.equal(act(S, 'drop'), false); E.retry(S);
    assert.deepEqual([S.phase, S.depth, S.score, S.money, S.relics.tank, S.goal, S.bosses.join(), S.lives], ['play', 7, 500, 9, 1, goal, boss, left]); assert(S.grid.every(r => r.every(c => !c)));
  }
  let n = 0; while (S.phase === 'play' && n++ < 500) { if (S.clear) tick(S, 600); else act(S, 'drop'); } assert.equal(S.phase, 'over'); E.retry(S); assert.equal(S.phase, 'over');
}
{ // tricks and money
  const S = newRun(); S.relics = { freeze: 1, wish: 1, quick: 1 }; S.uses = { freeze: 1, wish: 1 }; assert(act(S, 'freeze')); const y = S.cur.y; tick(S, 5000); assert.equal(S.cur.y, y); assert.equal(act(S, 'freeze'), false);
  assert(act(S, 'wish')); assert.equal(S.cur.k, 'I'); S.swaps = 0; S.held = false; for (let i = 0; i < 3; i++) assert(act(S, 'hold')); assert.equal(act(S, 'hold'), false);
  S.relics = { ward: 1 }; S.depth = 3; S.map = true; assert.equal(E.targetFor(S, 4), Math.round(E.goalFor(4) * .6 / 50) * 50);
  S.relics = { haggle: 2, friend: 1 }; S.rolls = 0; assert.equal(E.price(S, 'long'), 3); assert.equal(E.rollCost(S), 0);
}
{ // every supply does its job once and charges for it
  for (const u of E.SUPPLIES) { const S = newRun(); S.phase = 'shop'; S.grid[H - 1] = row([0]); S.owned = [{ id: 'lead', paid: 4 }]; S.relics = { lead: 1 }; S.money = 20; S.extra = [u.id]; const was = JSON.stringify(S); assert(E.use(S, 0), u.id); assert.notEqual(JSON.stringify(S), was); if (u.id !== 'chest') assert.equal(S.money, 20 - u.c); assert.equal(E.use(S, 0), false); leave(S); assert.equal(S.phase, 'play'); }
}
// many full runs by the demo player with random finds, checking invariants on every piece
const depths = [], seen = new Set(), used = new Set(), met = new Set(), pieces = {}, cash = [];
for (let g = 0; g < 120; g++) {
  const S = newRun(); let n = 0;
  while (S.phase !== 'over' && n < 900 && S.depth < 17) {
    if (S.phase === 'fell') { E.retry(S); continue; }
    if (S.phase === 'won') { S.phase = 'shop'; }
    if (S.phase === 'shop') {
      (pieces[S.depth] ||= []).push(S.lines - (S._l || 0)); cash.push(S.pay.reduce((a, p) => a + p[1], 0)); S._l = S.lines;
      if (E.H - S.grid.findIndex(r => r.some(c => c)) > 8 && S.grid.some(r => r.some(c => c))) sweep(S);
      if (S.owned.length >= 6 && n % 3 === 0) sell(S, 0);
      S.offer.forEach((id, i) => { if (buy(S, i)) seen.add(id); }); S.extra.forEach((id, i) => { if (E.use(S, i)) used.add(id); }); if (S.money > 12) reroll(S);
      assert(S.money >= 0 && S.owned.length <= 8 && S.bag.length >= 4); leave(S); continue;
    }
    if (S.clear) { tick(S, 50); continue; }
    if (S.boss) met.add(S.boss); for (const a of ['ping', 'freeze', 'wish']) if (n % 17 === 0) act(S, a); if (!S.cur) continue;
    const b = think(S);
    if (b) { for (let i = 0; i < b.r; i++) S.cur.c = S.cur.c.map(([x, y]) => [S.cur.n - 1 - y, x]); S.cur.x = b.x; }
    if (n % 5) act(S, 'drop'); else for (let i = 0; S.cur && i < 2000 && S.phase === 'play' && !S.clear && S.dp === (S._d ?? S.dp); i++) { S._d = S.dp; tick(S, 50, true); } delete S._d;
    n++; EV.length = 0;
    assert.equal(S.grid.length, H); assert(S.grid.every(r => r.length === W && r.every(c => c !== undefined)));
    if (S.cur && S.phase === 'play') assert(E.fits(S, S.cur));
  }
  depths.push(S.depth);
}
console.log('ok. depths reached:', depths.sort((a, b) => a - b).join(' '));
console.log('avg lines per depth:', Object.entries(pieces).map(([d, a]) => d + ':' + Math.round(a.reduce((x, y) => x + y) / a.length)).join(' '));
console.log('finds used:', seen.size, 'of', RELICS.length, ' supplies:', used.size, 'of', E.SUPPLIES.length, ' bosses met:', met.size, ' avg payout: $' + (cash.reduce((a, b) => a + b) / cash.length).toFixed(1));
