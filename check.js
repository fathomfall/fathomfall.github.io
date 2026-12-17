// Self-check for the rules: node check.js
const fs = require('fs'), assert = require('assert'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
for (const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new Function(m[1]); // every script parses
const E = new Function(src + ';return{newRun,startDepth,act,tick,buy,sell,reroll,sweep,leave,stock,upgrade,goalFor,sellFor,think,points,place,interval,ghostY,settle,spawn,make,fits,blank,RELICS,EV,H,W}')();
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
  for (const tank of [1, 0]) { const S = newRun(); S.relics.tank = tank; for (let y = 0; y < H; y++) S.grid[y] = row([0]); E.spawn(S); assert.equal(S.phase, tank ? 'play' : 'over'); }
}
{ // pressing down never cashes in slow-speed time: one 16ms frame moves at most one row
  const S = newRun(); tick(S, 980); const y = S.cur.y; tick(S, 16, true); assert(S.cur.y - y <= 1);
}
{ // every piece starts fully in view on an open board
  const S = newRun(); for (const k of 'IOTSZJLPDB') { E.spawn(S, { k, g: 0 }); assert(S.cur.c.every(([, y]) => y + S.cur.y >= 2), k); }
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
  for (const r of RELICS) { S.money = 50; S.offer = [r.id]; S.relics = {}; S.owned = []; assert(buy(S, 0)); assert.equal(S.money, 50 - r.c); assert(sell(S, 0)); assert(S.money < 50 && S.money > 50 - r.c, r.id); assert.equal([...S.bag].sort().join(''), bag); }
  S.money = 1; S.offer = ['long']; assert.equal(buy(S, 0), false); S.money = 99; S.offer = ['harpoon', 'shoal']; assert(buy(S, 0)); assert.equal(buy(S, 1), false);
  S.owned = Array(6).fill({ id: 'long', paid: 5 }); S.offer = ['spy']; assert.equal(buy(S, 0), false);
  S.money = 3; assert(reroll(S)); assert.equal(reroll(S), false);
}
{ // bosses vary between runs and never repeat back to back
  const first = new Set(); for (let i = 0; i < 60; i++) { const S = newRun(); S.depth = 39; E.startDepth(S); first.add(S.bosses[0]); assert.equal(S.bosses.length, 10); S.bosses.forEach((b, j) => assert.notEqual(b, S.bosses[j - 1])); } assert.equal(first.size, 3);
}
{ // a run saved by the first version still loads
  const S = newRun(); for (const k of ['owned', 'money', 'bosses', 'pay']) delete S[k]; S.relics = { fast: 2 }; S.phase = 'draft'; S.depth = 5; S.acc = 900; E.upgrade(S); assert.equal(S.owned.length, 2); assert.equal(S.phase, 'shop'); leave(S); assert.equal(S.depth, 6);
}
{ // each boss: walls go up and come down, rubble rises
  const S = newRun(); S.depth = 11; S.bosses = ['kraken', 'angler', 'levi']; E.startDepth(S); assert.equal(S.boss, 'levi'); assert(S.grid.every(r => r[0] === '#' && r[9] === '#'));
  S.got = S.goal; E.settle(S); assert.equal(S.phase, 'won'); assert(S.grid.every(r => r.every(c => !c)));
}
// many full runs by the demo player with random finds, checking invariants on every piece
const depths = [], seen = new Set(), pieces = {}, cash = [];
for (let g = 0; g < 60; g++) {
  const S = newRun(); let n = 0;
  while (S.phase !== 'over' && n < 900 && S.depth < 17) {
    if (S.phase === 'won') { S.phase = 'shop'; }
    if (S.phase === 'shop') {
      (pieces[S.depth] ||= []).push(S.lines - (S._l || 0)); cash.push(S.pay.reduce((a, p) => a + p[1], 0)); S._l = S.lines;
      if (E.H - S.grid.findIndex(r => r.some(c => c)) > 8 && S.grid.some(r => r.some(c => c))) sweep(S);
      if (S.owned.length === 6 && n % 3 === 0) sell(S, 0);
      S.offer.forEach((id, i) => { if (buy(S, i)) seen.add(id); }); if (S.money > 12) reroll(S);
      assert(S.money >= 0 && S.owned.length <= 6); leave(S); continue;
    }
    if (S.clear) { tick(S, 50); continue; }
    if (S.pings && n % 17 === 0) act(S, 'ping');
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
console.log('finds used:', seen.size, 'of', RELICS.length, ' avg payout: $' + (cash.reduce((a, b) => a + b) / cash.length).toFixed(1));
