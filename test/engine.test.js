import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { ROLES, POWERS, role, suggestDeck } from '../src/roles.js';

function setup(roles, settings = {}) {
  const g = E.newGame('TEST', 'p0');
  roles.forEach((_, i) => E.addPlayer(g, 'p' + i, 'G' + i));
  Object.assign(g.settings, { quietFirst: false }, settings);
  g.autoDeck = false; g.deck = {};
  for (const r of roles) g.deck[r] = (g.deck[r] || 0) + 1;
  assert.equal(E.startProblem(g), null);
  E.start(g, 0);
  roles.forEach((r, i) => { g.players[i].role = r; });
  E.advance(g, 0); // prima notte
  return g;
}
const A = (g, i, t, to) => E.act(g, 'p' + i, { t, to }, 0);
const alive = (g) => E.living(g).map((p) => +p.id.slice(1));
const lynch = (g, t) => { if (g.phase === 'giorno') E.advance(g, 0); for (const i of alive(g)) A(g, i, 'vote', t === null ? 'nessuno' : 'p' + t); E.advance(g, 0); };
const C = 'contadino';

test('i lupi sbranano, il veggente scruta', () => {
  const g = setup(['lupo', 'veggente', C, C, C, C]);
  A(g, 0, 'pack', 'p2'); A(g, 1, 'power', 'p0'); E.advance(g, 0);
  assert.deepEqual(alive(g), [0, 1, 3, 4, 5]);
  assert.match(g.players[1].notes[0].text, /G0 è una coga/);
  lynch(g, 0); E.advance(g, 0);
  assert.equal(g.phase, 'fine'); assert.equal(g.winner.team, 'villaggio');
});
test('la guardia salva e non ripete lo stesso protetto', () => {
  const g = setup(['lupo', 'guardia', C, C, C, C]);
  A(g, 0, 'pack', 'p2'); A(g, 1, 'power', 'p2'); E.advance(g, 0);
  assert.equal(alive(g).length, 6);
  lynch(g, null); E.advance(g, 0);
  assert.equal(g.phase, 'notte');
  assert.ok(!E.targets(g, g.players[1], 'power').includes('p2'));
  assert.ok(!E.targets(g, g.players[1], 'power').includes('p1'));
});
test('la strega vede la vittima, salva e avvelena', () => {
  const g = setup(['lupo', 'strega', C, C, C, C, C]);
  A(g, 1, 'power', { heal: true }); assert.equal(g.night.acts.p1?.power, undefined);
  A(g, 0, 'pack', 'p2');
  assert.equal(E.viewFor(g, 'p1').me.victims[0], 'p2');
  assert.equal(E.viewFor(g, 'p3').me.victims.length, 0);
  A(g, 1, 'power', { heal: true, poison: 'p3' }); E.advance(g, 0);
  assert.deepEqual(alive(g), [0, 1, 2, 4, 5, 6]);
  assert.equal(E.canPower(g, g.players[1]), false);
});
test('cacciatore, innamorati e crepacuore', () => {
  const g = setup(['lupo', 'cupido', 'cacciatore', C, C, C, C, C]);
  A(g, 1, 'power', ['p2', 'p3']); A(g, 0, 'pack', 'p3'); E.advance(g, 0);
  assert.equal(g.phase, 'vendetta');
  assert.deepEqual(alive(g), [0, 1, 4, 5, 6, 7]);
  A(g, 2, 'shoot', 'p0');
  assert.equal(g.phase, 'fine'); assert.equal(g.winner.team, 'villaggio');
});
test('innamorati di squadre diverse vincono da soli', () => {
  const g = setup(['lupo', 'cupido', C, C, C]);
  A(g, 1, 'power', ['p0', 'p2']); A(g, 0, 'pack', 'p3'); E.advance(g, 0);
  lynch(g, 1); E.advance(g, 0); A(g, 0, 'pack', 'p4'); E.advance(g, 0);
  assert.equal(g.winner.team, 'amanti'); assert.deepEqual(g.winner.ids.sort(), ['p0', 'p2']);
});
test('criceto: immune ai lupi, fragile alla vista, vince da solo', () => {
  let g = setup(['lupo', 'criceto', 'veggente', C, C, C]);
  A(g, 0, 'pack', 'p1'); E.advance(g, 0); assert.ok(g.players[1].alive);
  lynch(g, 0); E.advance(g, 0); assert.deepEqual(g.winner, { team: 'solo', ids: ['p1'] });
  g = setup(['lupo', 'criceto', 'veggente', C, C, C]);
  A(g, 2, 'power', 'p1'); E.advance(g, 0); assert.ok(!g.players[1].alive);
});
test('matto al rogo vince', () => {
  const g = setup(['lupo', 'matto', C, C, C, C]);
  E.advance(g, 0); lynch(g, 1); E.advance(g, 0);
  assert.deepEqual(g.winner, { team: 'solo', ids: ['p1'] });
});
test('indemoniato: innocente per il veggente, vince coi lupi', () => {
  const g = setup(['lupo', 'indemoniato', 'veggente', C, C]);
  A(g, 0, 'pack', 'p3'); A(g, 2, 'power', 'p1'); E.advance(g, 0);
  assert.match(g.players[2].notes[0].text, /non è una coga/);
  lynch(g, 2); E.advance(g, 0); A(g, 0, 'pack', 'p4'); E.advance(g, 0);
  assert.equal(g.winner.team, 'lupi'); assert.deepEqual(g.winner.ids, ['p0', 'p1']);
});
test('parità: ballottaggio, poi nessun rogo; medium', () => {
  const g = setup(['lupo', 'medium', C, C, C, C]);
  E.advance(g, 0); E.advance(g, 0);
  const tie = () => [0, 1, 2].forEach((i) => A(g, i, 'vote', 'p3')) || [3, 4, 5].forEach((i) => A(g, i, 'vote', 'p2'));
  tie(); E.advance(g, 0); assert.deepEqual(g.vote.cands.sort(), ['p2', 'p3']);
  A(g, 0, 'vote', 'p5'); assert.equal(g.vote.votes.p0, undefined);
  tie(); E.advance(g, 0); assert.equal(g.phase, 'verdetto'); assert.equal(alive(g).length, 6);
  E.advance(g, 0); E.advance(g, 0); lynch(g, 4); E.advance(g, 0); E.advance(g, 0);
  assert.match(g.players[1].notes.at(-1).text, /G4.*non era una coga/);
});
test('poteri generici: blocco, voto doppio, zittisce, coriaceo, serial killer', () => {
  const cu = [
    { id: 'zit', name: 'Z', team: 'villaggio', power: 'zittisce', uses: 1 }, { id: 'cor', name: 'Co', team: 'villaggio', passive: ['coriaceo'] },
    { id: 'kil', name: 'K', team: 'solo', power: 'uccide', win: 'ultimo' }];
  const real = ROLES.length;
  ROLES.push(...cu.map((x) => role(x.id, x.name, 'pastore', '', '', x)));
  const g = setup(['lupo', 'veggente', 'oste', 'sindaco', 'zit', 'cor', 'kil', C, C, C]);
  ROLES.length = real;
  A(g, 0, 'pack', 'p5'); A(g, 1, 'power', 'p0'); A(g, 2, 'power', 'p1'); A(g, 4, 'power', 'p7'); A(g, 6, 'power', 'p8'); E.advance(g, 0);
  assert.ok(g.players[5].alive); assert.ok(!g.players[8].alive);
  assert.match(g.players[1].notes[0].text, /impedito/);
  E.advance(g, 0); A(g, 7, 'vote', 'p1'); assert.equal(g.vote.votes.p7, undefined);
  A(g, 3, 'vote', 'p9'); A(g, 0, 'vote', 'p3'); E.advance(g, 0); assert.equal(g.vote.result, 'p9');
  E.advance(g, 0); A(g, 0, 'pack', 'p5'); E.advance(g, 0); assert.ok(!g.players[5].alive);
});
test('massoni si riconoscono e servono almeno in due', () => {
  const g = setup(['lupo', 'massone', 'massone', C, C, C]);
  assert.equal(E.viewFor(g, 'p1').players[2].role, 'massone'); assert.equal(E.viewFor(g, 'p3').players[2].role, null);
  E.backToLobby(g); E.command(g, 'p0', { c: 'deck', id: 'massone', n: 1 }, 0); assert.equal(g.deck.massone, undefined);
  E.command(g, 'p0', { c: 'deck', id: 'massone', n: 1 }, 0); assert.equal(g.deck.massone, 2);
});
test('principe si salva una volta e viene svelato', () => {
  const g = setup(['lupo', 'principe', C, C, C, C]);
  E.advance(g, 0); lynch(g, 1); assert.ok(g.players[1].alive); assert.equal(E.viewFor(g, 'p4').players[1].role, 'principe');
  E.advance(g, 0); E.advance(g, 0); lynch(g, 1); assert.ok(!g.players[1].alive);
});
test('cucciolo morto: due vittime la notte dopo, la strega salva entrambe', () => {
  for (const save of [false, true]) {
    const g = setup(['lupo', 'cucciolo', 'strega', C, C, C, C, C, C]);
    E.advance(g, 0); lynch(g, 1); E.advance(g, 0);
    assert.equal(g.night.quota, 2);
    A(g, 0, 'pack', 'p3'); assert.ok(!g.night.locked); A(g, 0, 'pack', 'p3'); assert.ok(!g.night.locked);
    assert.deepEqual(E.viewFor(g, 'p2').me.victims, []);
    A(g, 0, 'pack', 'p4'); assert.ok(g.night.locked);
    A(g, 2, 'power', { heal: save }); E.advance(g, 0);
    assert.equal(alive(g).length, save ? 8 : 6);
    lynch(g, null); E.advance(g, 0); assert.equal(g.night.quota, 1);
  }
});
test('lupo contagioso trasforma una volta sola', () => {
  const g = setup(['contagioso', C, C, C, C, C, C]);
  A(g, 0, 'pack', 'p1'); A(g, 0, 'power', 'contagia'); E.advance(g, 0);
  assert.equal(g.players[1].role, 'lupo'); assert.equal(alive(g).length, 7);
  assert.equal(E.viewFor(g, 'p1').players[0].role, 'contagioso'); assert.ok(E.viewFor(g, 'p1').cast.some((r) => r.id === 'lupo'));
  lynch(g, null); E.advance(g, 0); assert.ok(!E.canPower(g, g.players[0]));
});
test('angelo muore al posto del protetto', () => {
  const g = setup(['lupo', 'angelo', C, C, C, C]);
  A(g, 0, 'pack', 'p2'); A(g, 1, 'power', 'p2'); E.advance(g, 0); assert.deepEqual(alive(g), [0, 2, 3, 4, 5]);
});
test('mitomane imita, ladro ruba', () => {
  let g = setup(['lupo', 'mitomane', 'veggente', C, C, C, C]);
  A(g, 1, 'power', 'passo'); assert.equal(g.night.acts.p1?.power, undefined);
  A(g, 1, 'power', 'p2'); E.advance(g, 0); assert.equal(g.players[1].role, 'veggente');
  lynch(g, null); E.advance(g, 0); assert.ok(E.canPower(g, g.players[1]));
  g = setup(['lupo', 'mitomane', C, C, C, C]); A(g, 1, 'power', 'p0'); E.advance(g, 0); assert.equal(g.players[1].role, 'lupo'); assert.match(g.players[0].notes[0].text, /G1 ora è una di voi/);
  g = setup(['lupo', 'ladro', 'detective', C, C, C]); A(g, 1, 'power', 'p2'); A(g, 2, 'power', 'p0'); E.advance(g, 0);
  assert.equal(g.players[1].role, 'detective'); assert.equal(g.players[2].role, C); assert.equal(g.players[1].used, 1);
  g = setup(['lupo', 'ladro', C, C, C, C]); A(g, 1, 'power', 'p0'); E.advance(g, 0); assert.equal(g.players[0].role, C); assert.equal(g.players[1].role, 'lupo'); assert.equal(g.phase, 'giorno');
  g = setup(['lupo', 'ladro', C, C, C, C]); A(g, 0, 'pack', 'p2'); A(g, 1, 'power', 'p2'); E.advance(g, 0); assert.equal(g.players[1].role, 'ladro'); assert.equal(g.players[1].used, 0);
});
test('pifferaio vince quando tutti sono incantati', () => {
  const g = setup(['lupo', 'pifferaio', C, C, C, C]);
  A(g, 1, 'power', ['p0']); assert.equal(g.night.acts.p1?.power, undefined);
  A(g, 1, 'power', ['p0', 'p2']); E.advance(g, 0);
  assert.equal(E.viewFor(g, 'p3').players[0].charmed, false); assert.equal(E.viewFor(g, 'p1').players[0].charmed, true);
  lynch(g, 3); E.advance(g, 0); A(g, 1, 'power', ['p4', 'p5']); E.advance(g, 0);
  assert.deepEqual(g.winner, { team: 'solo', ids: ['p1'] });
});
test('becchino, bambina, detective, peloso', () => {
  const g = setup(['lupo', 'becchino', 'bambina', 'detective', 'peloso', 'veggente', C, C, C]);
  assert.ok(!E.canPower(g, g.players[1]));
  A(g, 0, 'pack', 'p6'); A(g, 2, 'power', 'spia'); A(g, 3, 'power', 'p0'); A(g, 5, 'power', 'p4'); E.advance(g, 0);
  assert.match(g.players[2].notes[0].text, /G0/); assert.match(g.players[3].notes[0].text, /Coga/); assert.match(g.players[5].notes[0].text, /G4 è una coga/);
  lynch(g, null); E.advance(g, 0); A(g, 1, 'power', 'p6'); E.advance(g, 0); assert.match(g.players[1].notes[0].text, /Pastore/);
});
test('nessuna fuga di segreti nella vista', () => {
  const g = setup(['lupo', 'lupo', 'veggente', 'strega', 'cupido', C, C, C]);
  A(g, 0, 'pack', 'p5');
  const v = E.viewFor(g, 'p7');
  assert.ok(v.players.every((p) => p.id === 'p7' || (!p.role && !p.pack && !p.act && !p.lover)));
  assert.equal(v.secret.length, 0); assert.equal(v.locked, false);
  assert.equal(E.viewFor(g, 'p1').players[0].role, 'lupo');
  E.act(g, 'p0', { t: 'chat', text: 'mangiamo' }, 0); assert.equal(E.viewFor(g, 'p7').chat.length, 0); assert.equal(E.viewFor(g, 'p1').chat.length, 1);
});
/* un telefono solo */
function giro(roles, settings = {}) {
  const g = E.newLocalGame();
  roles.forEach((_, i) => E.addPlayer(g, 'p' + i, 'G' + i));
  Object.assign(g.settings, { quietFirst: false }, settings);
  g.autoDeck = false; g.deck = {}; for (const r of roles) g.deck[r] = (g.deck[r] || 0) + 1;
  E.command(g, E.TABLE, { c: 'start' }, 0); roles.forEach((r, i) => { g.players[i].role = r; });
  for (let id; (id = E.holder(g));) E.act(g, id, { t: 'ready', on: true }, 0);
  E.advance(g, 0);
  return g;
}
test('telefono solo: la fattucchiera salva alla cieca e chi passa non svela niente', () => {
  for (const order of [['strega', 'lupo'], ['lupo', 'strega']]) {
    const g = giro([...order, C, C, C, C]), w = order.indexOf('strega'), l = 1 - w;
    for (let i = 0; i < 6; i++) {
      assert.equal(E.holder(g), 'p' + i);
      assert.deepEqual(E.viewFor(g, 'p' + i).me.victims, []);
      if (i === w) A(g, i, 'power', { heal: true, poison: null }); else if (i === l) A(g, i, 'pack', ['p3']); else A(g, i, 'suspect', 'p0');
    }
    assert.equal(E.holder(g), null); E.advance(g, 0);
    assert.equal(alive(g).length, 6); assert.equal(g.players[w].heal, false); assert.match(g.players[w].notes[0].text, /G3/);
  }
});
test('telefono solo: cogas in disaccordo a maggioranza, e due vittime dopo il vitello', () => {
  let g = giro(['lupo', 'lupo', 'lupo', C, C, C, C, C]);
  A(g, 0, 'pack', ['p3']); assert.deepEqual(E.viewFor(g, 'p1').players[0].pack, ['p3']); assert.equal(E.viewFor(g, 'p4').players[0].pack, null);
  A(g, 1, 'pack', ['p4']); A(g, 2, 'pack', ['p4']); E.advance(g, 0); assert.ok(!alive(g).includes(4)); assert.ok(alive(g).includes(3));
  g = giro(['lupo', 'cucciolo', C, C, C, C, C, C, C]); E.advance(g, 0); lynch(g, 1); E.advance(g, 0);
  A(g, 0, 'pack', ['p3']); assert.equal(g.night.acts.p0?.pack, undefined);
  A(g, 0, 'pack', ['p3', 'p4']); E.advance(g, 0); assert.ok(!alive(g).includes(3) && !alive(g).includes(4));
});
test('telefono solo: taccuini, tempo della discussione e vista del tavolo', () => {
  const g = giro(['lupo', 'veggente', C, C, C, C]);
  A(g, 0, 'pack', ['p2']); A(g, 1, 'power', 'p0'); E.advance(g, 5000);
  assert.equal(E.holder(g), null); assert.equal(g.deadline, null);
  E.command(g, E.TABLE, { c: 'told' }, 5000);
  for (const i of [0, 1, 3, 4, 5]) { assert.equal(E.holder(g), 'p' + i); assert.equal(g.deadline, null); E.act(g, 'p' + i, { t: 'ready', on: true }, 9000); }
  assert.equal(E.holder(g), null); assert.equal(g.deadline, 9000 + 240000);
  const v = E.viewFor(g, E.TABLE); assert.ok(v.players.every((p) => !p.role && !p.lover && !p.charmed)); assert.equal(v.secret.length, 0); assert.equal(v.me.notes.length, 0);
  E.advance(g, 9000); A(g, 0, 'vote', 'p3'); E.command(g, E.TABLE, { c: 'unvote' }, 9000); assert.equal(E.holder(g), 'p0');
});
test('telefono solo: 2000 partite finiscono sempre', () => {
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  for (let k = 0; k < 2000; k++) {
    const n = 5 + (k % 20), g = E.newLocalGame();
    for (let i = 0; i < n; i++) E.addPlayer(g, 'p' + i, 'G' + i);
    if (k % 3) {
      const pool = ROLES.filter((r) => !r.pack && r.id !== 'massone').map((r) => r.id), packs = ROLES.filter((r) => r.pack).map((r) => r.id);
      g.autoDeck = false; g.deck = {}; for (let i = 0; i < n; i++) { const r = any(i < (n > 9 ? 2 : 1) ? packs : pool); g.deck[r] = (g.deck[r] || 0) + 1; }
    }
    g.settings.quietFirst = k % 2 === 0; E.command(g, E.TABLE, { c: 'start' }, 0);
    let steps = 0;
    while (g.phase !== 'fine' && ++steps < 20000) {
      const id = E.holder(g), al = E.living(g).map((p) => p.id);
      if (g.phase === 'vendetta') E.act(g, g.revenge[0], { t: 'shoot', to: any([null, ...al]) }, 0);
      else if (!id) { if (g.phase === 'giorno' && g.told !== g.day) E.command(g, E.TABLE, { c: 'told' }, 0); else E.command(g, E.TABLE, { c: 'advance' }, 0); } else if (g.phase === 'voto') E.act(g, id, { t: 'vote', to: any([...(g.vote.cands || al), 'nessuno']) }, 0);
      else if (g.phase !== 'notte') E.act(g, id, { t: 'ready', on: true }, 0);
      else { // usa solo quello che mostra lo schermo di chi ha il telefono
        const v = E.viewFor(g, id), s = v.me.slots.find((x) => !x.done), r = v.cast.find((x) => x.id === v.me.role), P = POWERS[r.power], mix = [...s.targets].sort(() => Math.random() - 0.5);
        const to = s.k === 'pack' ? mix.slice(0, v.me.quota) : s.k === 'suspect' ? mix[0] : r.power === 'pozioni' ? { heal: Math.random() < 0.5, poison: Math.random() < 0.3 ? mix[0] : null } : P.aimless ? r.power : P.two ? mix.slice(0, 2) : mix[0] || 'passo';
        E.act(g, id, { t: s.k, to }, 0);
      }
      if (steps % 50 === 0) JSON.parse(JSON.stringify(g));
    }
    assert.equal(g.phase, 'fine', `bloccata: ${g.phase} giorno ${g.day}`);
  }
});
test('mazzo consigliato valido da 5 a 24', () => {
  for (let n = 5; n <= 24; n++) assert.equal(Object.values(suggestDeck(n)).reduce((a, b) => a + b), n, `n=${n}`);
});
test('4000 partite di soli bot finiscono sempre', () => {
  const wins = {};
  for (let k = 0; k < 4000; k++) {
    const n = 5 + (k % 20), g = E.newGame('X', 'none');
    while (g.players.length < n) E.addBot(g);
    if (k % 3) { // mazzo caotico
      g.autoDeck = false; const ids = ROLES.filter((r) => !r.pack).map((r) => r.id), wolves = ROLES.filter((r) => r.pack).map((r) => r.id);
      g.deck = {}; const w = n > 9 ? 2 : 1; for (let i = 0; i < n; i++) { const from = i < w ? wolves : ids, r = from[Math.floor(Math.random() * from.length)]; g.deck[r] = (g.deck[r] || 0) + 1; }
      if (g.deck.massone === 1) { delete g.deck.massone; g.deck.contadino = (g.deck.contadino || 0) + 1; }
    }
    g.settings.quietFirst = k % 2 === 0; g.settings.reveal = k % 5 === 0;
    let t = 1e6; E.start(g, t); assert.equal(g.phase, 'ruoli');
    for (let i = 0; i < 9000 && g.phase !== 'fine'; i++) { t += 1000; E.tick(g, t); if (i % 40 === 0) { g.players.forEach((p) => E.viewFor(g, p.id)); } }
    assert.equal(g.phase, 'fine', `bloccata: ${g.phase} giorno ${g.day}`);
    wins[g.winner.team] = (wins[g.winner.team] || 0) + 1;
  }
  console.log('vittorie', wins);
});
