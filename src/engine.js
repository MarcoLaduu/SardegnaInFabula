// Motore di gioco puro: nessun DOM, nessuna rete. Lo stato `g` è JSON semplice,
// così chi ospita può ricaricare la pagina senza perdere la partita.
import { ROLES, POWERS, suggestDeck } from './roles.js';

export const MIN = 5;
export const MAX = 24;
export const DEFAULTS = {
  place: 'remoto', // 'remoto' | 'stanza'
  narrator: null, // id del narratore umano, null = automatico
  tNight: 60, tDay: 240, tVote: 45, // secondi, 0 = senza limite
  quietFirst: true, // prima notte senza morti
  openVote: true, // voti visibili mentre si vota
  reveal: false, // mostra il ruolo di chi muore
  deadSee: true, // i morti vedono i ruoli
};
const QUIET_OK = ['scruta', 'identifica', 'pedina', 'lega', 'zittisce', 'spia', 'imita', 'ruba', 'incanta'];
const BOT_NAMES = ['Efisio', 'Gavino', 'Bachisio', 'Antioco', 'Raimondo', 'Lussorio', 'Priamo', 'Sisinnio', 'Costantino', 'Salvatore', 'Peppino', 'Giommaria', 'Bonaria', 'Grazia', 'Greca', 'Assunta', 'Gavina', 'Efisia', 'Peppina', 'Caderina', 'Michela', 'Barbara', 'Nannedda', 'Antonica'];

export function newGame(room, hostId) {
  return {
    room, hostId, phase: 'lobby', day: 0, players: [], deck: {}, autoDeck: true,
    settings: { ...DEFAULTS }, deadline: null, settle: null, chat: [], log: [], secret: [], chatN: 0,
    night: null, vote: null, lastLynch: null, revenge: [], after: null, winner: null, gameN: 0,
  };
}

// Partita con un telefono solo, che passa di mano in mano (`g.giro`). Chi ospita è
// il "tavolo": non gioca, e la sua vista contiene solo quello che possono sapere tutti.
export const TABLE = 'tavolo';
export function newLocalGame() {
  const g = newGame('', TABLE);
  g.giro = true;
  refreshDeck(g);
  return g;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const list = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;

export const roleOf = (g, p) => (g.cast || ROLES).find((r) => r.id === p.role) || ROLES.find((r) => r.id === p.role);
export const P = (g, id) => g.players.find((p) => p.id === id);
export const inGame = (g) => g.players.filter((p) => !p.out);
export const living = (g) => g.players.filter((p) => !p.out && p.alive);
export const seats = (g) => g.players.filter((p) => p.id !== g.settings.narrator);
export const deckSize = (g) => Object.values(g.deck).reduce((a, b) => a + b, 0);
const human = (g) => !!g.settings.narrator;
const say = (g, text, tone = '') => g.log.push({ day: g.day, text, tone });
const whisper = (g, text) => g.secret.push({ day: g.day, text });
const note = (g, p, text, tone = '') => p.notes.push({ day: g.day, text, tone });

export function refreshDeck(g) {
  if (g.autoDeck) g.deck = suggestDeck(Math.max(MIN, seats(g).length));
}

export function addPlayer(g, id, name, bot = false) {
  let p = P(g, id);
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (!name) return 'Scrivi un nome.';
  if (g.players.some((q) => q.id !== id && q.name.toLowerCase() === name.toLowerCase())) return 'Questo nome è già preso.';
  if (p) { if (g.phase === 'lobby') p.name = name; return null; }
  if (g.players.length >= MAX + (human(g) ? 1 : 0)) return 'Il paese è pieno.';
  g.players.push({ id, name, bot, alive: true, out: g.phase !== 'lobby', role: null, notes: [], seen: 0 });
  if (g.phase === 'lobby') refreshDeck(g);
  return null;
}

export function addBot(g) {
  const free = BOT_NAMES.filter((n) => !g.players.some((p) => p.name === n));
  if (free.length) addPlayer(g, 'bot-' + Math.random().toString(36).slice(2, 8), pick(free), true);
}

export function startProblem(g) {
  const n = seats(g).length;
  if (n < MIN) return `Servono almeno ${MIN} giocatori: ne ${MIN - n === 1 ? 'manca 1' : `mancano ${MIN - n}`}.`;
  if (n > MAX) return `I giocatori sono al massimo ${MAX}.`;
  const d = deckSize(g);
  if (d !== n) return d < n ? `Mancano ${n - d} ruoli per ${n} giocatori.` : `Ci sono ${d - n} ruoli di troppo per ${n} giocatori.`;
  for (const r of ROLES) if (g.deck[r.id] && g.deck[r.id] < (r.min || 0)) return `${r.name}: servono almeno ${r.min} giocatori con questo ruolo.`;
  const packs = ROLES.filter((r) => r.pack).reduce((a, r) => a + (g.deck[r.id] || 0), 0);
  if (!packs) return 'Serve almeno una coga.';
  if (packs * 2 >= n) return 'Ci sono troppe cogas: vincerebbero subito.';
  return null;
}

export function start(g, now) {
  if (g.phase !== 'lobby' || startProblem(g)) return;
  g.cast = ROLES.filter((r) => g.deck[r.id]);
  const bag = [];
  for (const r of g.cast) for (let i = 0; i < g.deck[r.id]; i++) bag.push(r.id);
  shuffle(bag);
  // ruoli in cui qualcuno può trasformarsi durante la partita
  for (const id of ['lupo', 'contadino', 'veggente']) if (!g.deck[id]) g.cast.push(ROLES.find((r) => r.id === id));
  for (const p of g.players) {
    const nar = p.id === g.settings.narrator;
    Object.assign(p, { out: nar, alive: !nar, role: nar ? null : bag.pop(), notes: [], ready: false, lover: null, lastGuard: null, used: 0, heal: true, poison: true, tough: false, muted: false, sus: [0, 0], shown: false, charmed: false, dug: false });
  }
  Object.assign(g, { told: 0, rage: false, day: 0, log: [], secret: [], chat: [], vote: null, night: null, lastLynch: null, revenge: [], after: null, winner: null, gameN: g.gameN + 1 });
  go(g, 'ruoli', now);
}

export function backToLobby(g) {
  g.phase = 'lobby'; g.deadline = g.settle = null; g.night = g.vote = g.winner = null; g.log = []; g.secret = []; g.cast = null;
  for (const p of g.players) Object.assign(p, { out: false, alive: true, role: null, notes: [], muted: false, lover: null });
  refreshDeck(g);
}

function go(g, phase, now) {
  g.phase = phase; g.settle = null;
  const s = g.settings;
  const secs = human(g) || g.giro ? 0 : { ruoli: 0, notte: s.tNight, giorno: s.tDay, voto: s.tVote, verdetto: 9, vendetta: 40 }[phase] || 0;
  g.deadline = secs ? now + secs * 1000 : null;
  g.phaseAt = now;
}

/* ---------- Notte ---------- */

const isQuiet = (g) => g.settings.quietFirst && g.day === 1;

export function canPower(g, p) {
  const r = roleOf(g, p);
  if (!r || r.power === 'nessuno' || r.power === 'medium') return false;
  if (isQuiet(g) && !QUIET_OK.includes(r.power)) return false;
  if (r.power === 'pozioni') return p.heal || p.poison;
  if (['esuma', 'incanta'].includes(r.power) && !targets(g, p, 'power').length) return false;
  return !r.uses || p.used < r.uses;
}

// Le azioni che un giocatore deve completare stanotte. Chi non ha poteri
// segna un sospetto: così tutti toccano il telefono e nessuno si tradisce.
export function slots(g, p) {
  const out = [];
  if (roleOf(g, p).pack && !isQuiet(g)) out.push('pack');
  if (canPower(g, p)) out.push('power');
  return out.length ? out : ['suspect'];
}

export function targets(g, p, slot) {
  const r = roleOf(g, p);
  const others = living(g).filter((q) => q.id !== p.id);
  if (slot === 'pack') return living(g).filter((q) => !roleOf(g, q).pack && !g.night?.victims.includes(q.id)).map((q) => q.id);
  if (slot === 'suspect') return others.map((q) => q.id);
  if (POWERS[r.power].aimless) return [];
  if (r.power === 'lega') return living(g).map((q) => q.id);
  if (r.power === 'esuma') return inGame(g).filter((q) => !q.alive && !q.dug).map((q) => q.id);
  if (r.power === 'incanta') return others.filter((q) => !q.charmed).map((q) => q.id);
  if (r.power === 'protegge') return others.filter((q) => q.id !== p.lastGuard).map((q) => q.id);
  return others.map((q) => q.id);
}

// Quante persone deve indicare questo potere.
const need = (g, p) => (POWERS[roleOf(g, p).power].two ? Math.min(2, targets(g, p, 'power').length) : 1);

const packAlive = (g) => living(g).filter((p) => roleOf(g, p).pack);
const witchInDeck = (g) => g.cast.some((r) => r.power === 'pozioni');
const witchWaiting = (g) => living(g).some((p) => roleOf(g, p).power === 'pozioni' && canPower(g, p) && !g.night.acts[p.id]?.power);

export function slotDone(g, p, slot) {
  const a = g.night.acts[p.id] || {};
  if (slot === 'pack' && !g.giro) return g.night.locked;
  return a[slot] !== undefined;
}

function beginNight(g, now) {
  g.day++;
  g.vote = null;
  g.night = { acts: {}, locked: isQuiet(g) || !packAlive(g).length, victims: [], quota: g.rage ? 2 : 1 };
  if (!isQuiet(g)) g.rage = false;
  for (const p of g.players) p.muted = false;
  say(g, isQuiet(g) ? 'Cala la prima notte. Le cogas si riconoscono, ma stanotte non attaccano.' : `Cala la notte ${g.day}.`, 'notte');
  go(g, 'notte', now);
}

// Chiude la scelta delle cogas. Con Su Vitellu morto le vittime sono due, una alla volta.
function lockPack(g, now, timeout = false) {
  const n = g.night;
  if (n.locked) return;
  if (g.giro) { // ognuna ha già indicato tutte le vittime: passano le più scelte, a parità decide la sorte
    const c = {};
    for (const p of packAlive(g)) for (const t of n.acts[p.id]?.pack || []) c[t] = (c[t] || 0) + 1;
    n.victims = shuffle(Object.keys(c)).sort((a, b) => c[b] - c[a]).slice(0, n.quota);
    n.locked = true;
    return;
  }
  const count = {};
  for (const p of packAlive(g)) { const t = n.acts[p.id]?.pack; if (t && P(g, t)?.alive) count[t] = (count[t] || 0) + 1; }
  const top = Math.max(0, ...Object.values(count));
  if (top) n.victims.push(pick(Object.keys(count).filter((k) => count[k] === top)));
  if (!timeout && n.victims.length < n.quota && targets(g, packAlive(g)[0], 'pack').length) {
    for (const p of packAlive(g)) delete n.acts[p.id].pack;
    if (g.deadline) g.deadline = Math.max(g.deadline, now + 20000);
    return;
  }
  n.locked = true;
  if (g.deadline && witchInDeck(g)) g.deadline = Math.max(g.deadline, now + 20000);
}

function die(g, p, cause, dead) {
  if (!p.alive) return;
  p.alive = false; p.diedDay = g.day; p.cause = cause;
  dead.push(p);
  if (roleOf(g, p).passive.includes('vendetta')) g.revenge.push(p.id);
  if (roleOf(g, p).passive.includes('cucciolo')) g.rage = true;
  if (p.lover) { const l = P(g, p.lover); if (l?.alive) die(g, l, 'amore', dead); }
}

const tag = (g, p) => (g.settings.reveal ? `${p.name} (${roleOf(g, p).name})` : p.name);

const packNote = (g, text, except) => { for (const p of packAlive(g)) if (p !== except) note(g, p, text, 'male'); };
// Cambia ruolo a un giocatore a partita in corso.
function become(g, p, role, from = {}) {
  Object.assign(p, { role, used: from.used ?? 0, heal: from.heal ?? true, poison: from.poison ?? true, tough: from.tough ?? false, lastGuard: from.lastGuard ?? null, shown: false });
}
function joinPack(g, p) {
  const mates = packAlive(g).filter((q) => q !== p).map((q) => q.name);
  if (mates.length) note(g, p, `Le altre cogas: ${list(mates)}.`, 'male');
  packNote(g, `${p.name} ora è una di voi.`, p);
}

function dawn(g, now) {
  const n = g.night, quiet = isQuiet(g), alive = living(g), dead = [];
  if (!n.locked) lockPack(g, now, true);
  const before = Object.fromEntries(alive.map((p) => [p.id, roleOf(g, p)]));
  const act = (p, k) => n.acts[p.id]?.[k];
  const blocked = new Set();
  const doers = (power) => alive.filter((p) => roleOf(g, p).power === power && canPower(g, p) && act(p, 'power') && !blocked.has(p.id));
  const name = (id) => P(g, id).name;
  for (const p of alive) {
    const s = act(p, 'suspect');
    if (s) { p.sus[1]++; if (roleOf(g, P(g, s)).pack) p.sus[0]++; }
  }
  const active = new Set(alive.filter((p) => act(p, 'pack') || (Array.isArray(act(p, 'power')) ? act(p, 'power').length : act(p, 'power') && act(p, 'power') !== 'passo' && (typeof act(p, 'power') !== 'object' || act(p, 'power').heal || act(p, 'power').poison))).map((p) => p.id));

  const blockers = doers('blocca').filter((p) => act(p, 'power') !== 'passo');
  for (const p of blockers) { blocked.add(act(p, 'power')); p.used++; whisper(g, `${p.name} blocca il potere di ${name(act(p, 'power'))}.`); }
  for (const id of blocked) { const b = P(g, id); if (roleOf(g, b).power !== 'nessuno') note(g, b, 'Stanotte qualcosa ti ha impedito di usare il tuo potere.', 'male'); }
  const run = (power, fn) => { for (const p of doers(power)) { const t = act(p, 'power'); if (t === 'passo') continue; fn(p, t); p.used++; } };

  run('lega', (p, [a, b]) => {
    P(g, a).lover = b; P(g, b).lover = a;
    whisper(g, `${p.name} combina il matrimonio tra ${name(a)} e ${name(b)}.`);
    note(g, P(g, a), `Paralimpu ha combinato il tuo matrimonio con ${name(b)}. Se uno dei due muore, muore anche l’altro.`, 'amore');
    note(g, P(g, b), `Paralimpu ha combinato il tuo matrimonio con ${name(a)}. Se uno dei due muore, muore anche l’altro.`, 'amore');
    note(g, p, `Hai combinato il matrimonio tra ${name(a)} e ${name(b)}.`, 'amore');
  });

  const safe = new Set();
  for (const p of alive) if (roleOf(g, p).power === 'protegge') { const t = act(p, 'power'); p.lastGuard = t && t !== 'passo' ? t : null; }
  run('protegge', (p, t) => { safe.add(t); whisper(g, `${p.name} protegge ${name(t)}.`); });
  run('zittisce', (p, t) => { P(g, t).muted = true; whisper(g, `${p.name} toglie il voto a ${name(t)}.`); });

  const angels = {};
  run('immola', (p, t) => { (angels[t] ||= []).push(p); whisper(g, `${p.name} veglia su ${name(t)}.`); });
  const sacrifice = (v) => {
    const a = angels[v.id]?.find((q) => q.alive);
    if (!a) return false;
    whisper(g, `${a.name} muore al posto di ${v.name}.`);
    note(g, v, 'Stanotte qualcuno è morto per salvarti.', 'amore');
    die(g, a, 'sacrificio', dead);
    return true;
  };
  const turned = [];
  if (!quiet) {
    const vs = n.victims.map((id) => P(g, id));
    let heal = false, infect = vs.length ? doers('contagia').find((p) => act(p, 'power') !== 'passo') : null;
    run('pozioni', (p, t) => {
      p.used--;
      if (t.heal && p.heal && vs.length) { heal = true; p.heal = false; if (g.giro) note(g, p, `Le cogas hanno attaccato ${list(vs.map((v) => v.name))}: hai usato il filu ’e ferru.`, 'bene'); whisper(g, `${p.name} salva con il filu ’e ferru ${list(vs.map((v) => v.name))}.`); }
      if (t.poison && p.poison) { p.poison = false; whisper(g, `${p.name} dà l’erba sardonica a ${name(t.poison)}.`); n.poisoned = [...(n.poisoned || []), t.poison]; }
    });
    for (const v of vs) {
      if (!v.alive) continue;
      const r = roleOf(g, v);
      whisper(g, `Le cogas attaccano ${v.name}.`);
      if (safe.has(v.id)) whisper(g, `${v.name} era sotto protezione e si salva.`);
      else if (heal) whisper(g, `${v.name} si salva grazie al filu ’e ferru.`);
      else if (r.passive.includes('immune')) whisper(g, `${v.name} è immune alle cogas.`);
      else if (r.passive.includes('coriaceo') && !v.tough) { v.tough = true; note(g, v, 'Stanotte le cogas ti hanno attaccato, ma sei sopravvissuto. Non succederà due volte.', 'male'); whisper(g, `${v.name} resiste al primo attacco.`); }
      else if (infect) { turned.push(v); infect.used++; whisper(g, `${infect.name} contagia ${v.name}.`); infect = null; }
      else if (!sacrifice(v)) die(g, v, 'lupi', dead);
    }
    run('uccide', (p, t) => { whisper(g, `${p.name} colpisce ${name(t)}.`); const v = P(g, t); if (v.alive && !safe.has(t) && !sacrifice(v)) die(g, v, 'colpo', dead); });
    for (const t of n.poisoned || []) die(g, P(g, t), 'veleno', dead);
  }

  const scried = (p, t) => { const q = P(g, t); if (roleOf(g, q).passive.includes('fragile') && !quiet) die(g, q, 'scrutato', dead); };
  run('scruta', (p, t) => {
    const w = roleOf(g, P(g, t)).aura;
    note(g, p, w ? `${name(t)} è una coga.` : `${name(t)} non è una coga.`, w ? 'male' : 'bene');
    whisper(g, `${p.name} recita is brebus su ${name(t)}: ${w ? 'è una coga' : 'non è una coga'}.`); scried(p, t);
  });
  run('identifica', (p, t) => { note(g, p, `${name(t)}: ${roleOf(g, P(g, t)).name}.`); whisper(g, `${p.name} scopre il ruolo di ${name(t)}.`); scried(p, t); });
  run('pedina', (p, t) => { const a = active.has(t); note(g, p, a ? `${name(t)} stanotte ha usato un potere.` : `${name(t)} stanotte non ha usato poteri.`, a ? 'male' : 'bene'); whisper(g, `${p.name} pedina ${name(t)}.`); });
  run('esuma', (p, t) => { P(g, t).dug = true; note(g, p, `Nel corteo de sa Reula hai riconosciuto ${name(t)}: ${roleOf(g, P(g, t)).name}.`); whisper(g, `${p.name} riconosce ${name(t)} tra le anime de sa Reula.`); });
  run('spia', (p) => {
    const wolves = alive.filter((q) => before[q.id].pack), rest = alive.filter((q) => !before[q.id].pack && q !== p);
    if (!wolves.length || !rest.length) return;
    const two = shuffle([pick(wolves), pick(rest)]);
    note(g, p, `Hai visto due ombre: ${list(two.map((q) => q.name))}. Una delle due è una coga.`, 'male');
    whisper(g, `${p.name} spia le cogas.`);
    if (Math.random() < 1 / 3) { packNote(g, `Stanotte avete visto ${p.name} che vi spiava.`); note(g, p, 'Le cogas si sono accorte di te.', 'male'); whisper(g, `Le cogas si accorgono di ${p.name}.`); }
  });
  run('incanta', (p, t) => {
    const ts = t.map((id) => P(g, id));
    for (const q of ts) q.charmed = true;
    whisper(g, `${p.name} incanta ${list(ts.map((q) => q.name))}.`);
    for (const q of ts) if (q.alive) note(g, q, 'Hai sentito le launeddas nel sonno: il suonatore ti ha incantato.', 'amore');
  });

  // Trasformazioni: valgono da adesso, per chi è arrivato vivo all’alba.
  for (const v of turned) if (v.alive) { become(g, v, 'lupo'); note(g, v, 'La Musca Macedda ti ha punto: ora sei una coga.', 'male'); joinPack(g, v); }
  run('imita', (p, t) => {
    if (!p.alive || turned.includes(p)) return;
    const r = before[t], id = r.pack ? 'lupo' : r.power === 'scruta' ? 'veggente' : 'contadino';
    become(g, p, id);
    p.used = -1; // run() lo riporta a zero
    note(g, p, `Hai imitato ${name(t)}: ora sei ${{ lupo: 'una coga', veggente: 'una guaritrice', contadino: 'un pastore' }[id]}.`, id === 'lupo' ? 'male' : 'bene');
    whisper(g, `${p.name} imita ${name(t)} e diventa ${roleOf(g, p).name}.`);
    if (id === 'lupo') joinPack(g, p);
  });
  run('ruba', (p, t) => {
    const v = P(g, t);
    if (!p.alive || turned.includes(p)) return;
    if (!v.alive) { p.used--; note(g, p, `Volevi derubare ${v.name}, ma è morto. Potrai riprovare.`); return; }
    const r = roleOf(g, v), from = { used: v.used, heal: v.heal, poison: v.poison, tough: v.tough, lastGuard: v.lastGuard };
    become(g, p, r.id, from); p.used--;
    become(g, v, 'contadino');
    note(g, p, `Hai rubato il ruolo a ${v.name}: ora sei ${r.name}.`, r.pack ? 'male' : 'bene');
    note(g, v, 'Un mazzamureddu ti ha rubato il ruolo: ora sei un pastore.', 'male');
    whisper(g, `${p.name} ruba il ruolo a ${v.name} e diventa ${r.name}.`);
    if (r.pack) joinPack(g, p);
  });

  for (const p of alive) if (before[p.id].power === 'medium' && g.day > 1 && !blocked.has(p.id)) {
    const l = g.lastLynch;
    if (l?.day === g.day - 1) { const q = P(g, l.id) || l; note(g, p, `${q.name}, finito al rogo, ${l.wolf ? 'era una coga' : 'non era una coga'}.`, l.wolf ? 'male' : 'bene'); } else note(g, p, 'Ieri nessuno è finito al rogo: non c’è nessuno da piangere.');
  }

  shuffle(dead);
  if (dead.length) say(g, `All’alba il paese trova ${dead.length > 1 ? 'senza vita' : 'il corpo di'} ${list(dead.map((p) => tag(g, p)))}.`, 'morte');
  else say(g, quiet ? 'La prima notte passa tranquilla. Presentatevi, e occhi aperti.' : 'All’alba siete tutti vivi: stanotte non è morto nessuno.', 'alba');
  const muted = living(g).filter((p) => p.muted);
  if (muted.length) say(g, `Oggi non ${muted.length > 1 ? 'possono' : 'può'} votare: ${list(muted.map((p) => p.name))}.`);
  g.night = null;
  afterDeaths(g, 'giorno', now);
}

/* ---------- Morti, vendetta, vittoria ---------- */

function afterDeaths(g, next, now) {
  if (g.revenge.length) { g.after = next; return go(g, 'vendetta', now); }
  if (checkWin(g)) return finish(g, now);
  if (next === 'notte') return beginNight(g, now);
  for (const p of g.players) p.ready = false;
  go(g, next, now);
}

export function checkWin(g) {
  const al = living(g), R = (p) => roleOf(g, p);
  const survivors = al.filter((p) => R(p).win === 'sopravvive');
  const solo = (ps) => ({ team: 'solo', ids: ps.map((p) => p.id) });
  const team = (t) => survivors.length ? solo(survivors) : { team: t, ids: inGame(g).filter((p) => R(p).team === t).map((p) => p.id) };
  if (g.winner) return true;
  const charmer = (p) => R(p).win === 'incanto' && al.every((q) => q === p || q.charmed);
  const W = al.filter((p) => R(p).pack).length;
  const last = al.filter((p) => R(p).win === 'ultimo');
  if (!al.length) g.winner = { team: 'nessuno', ids: [] };
  else if (al.length === 2 && al[0].lover === al[1].id && (R(al[0]).team !== R(al[1]).team || R(al[0]).team === 'solo')) g.winner = { team: 'amanti', ids: al.map((p) => p.id) };
  else if (al.some(charmer)) g.winner = solo(al.filter(charmer));
  else if (last.length && al.length <= 2) g.winner = solo(last);
  else if (W && !last.length && W >= al.length - W - survivors.length) g.winner = team('lupi');
  else if (!W && !last.length) g.winner = team('villaggio');
  return !!g.winner;
}

function finish(g, now) {
  const w = g.winner, names = list(w.ids.map((i) => P(g, i)?.name).filter(Boolean));
  say(g, { villaggio: 'Il paese ha scacciato tutte le cogas: vince il paese.', lupi: 'Le cogas hanno preso il paese: vincono le cogas.', amanti: `${names} restano soli al mondo: vincono gli sposi.`, solo: `Vince ${names}.`, nessuno: 'Non resta vivo nessuno: nessun vincitore.' }[w.team], 'fine');
  g.night = g.vote = null; g.revenge = [];
  go(g, 'fine', now); g.deadline = null;
}

/* ---------- Voto ---------- */

export const voters = (g) => living(g).filter((p) => !p.muted);
function beginVote(g, now, cands = null) {
  g.vote = { cands, votes: {}, round: cands ? 2 : 1, result: null, logAt: g.log.length };
  go(g, 'voto', now);
}

function verdict(g, now) {
  const v = g.vote, tally = {};
  for (const p of voters(g)) { const t = v.votes[p.id]; if (t) tally[t] = (tally[t] || 0) + (roleOf(g, p).passive.includes('doppio') ? 2 : 1); }
  v.tally = tally;
  const top = Math.max(0, ...Object.values(tally));
  const best = Object.keys(tally).filter((k) => tally[k] === top);
  if (best.length > 1 && v.round === 1) {
    const people = best.filter((k) => k !== 'nessuno');
    say(g, `Parità tra ${list(best.map((k) => (k === 'nessuno' ? '“nessun rogo”' : P(g, k).name)))}: si rivota.`, 'voto');
    return beginVote(g, now, people);
  }
  const id = best.length === 1 && best[0] !== 'nessuno' ? best[0] : null;
  v.result = id || 'nessuno';
  if (!id) { say(g, best.length > 1 ? 'Ancora parità: oggi nessuno finisce al rogo.' : 'Il paese decide: oggi nessun rogo.', 'voto'); return go(g, 'verdetto', now); }
  const p = P(g, id), r = roleOf(g, p), dead = [];
  if (r.passive.includes('principe') && !p.shown) {
    p.shown = true; v.result = 'nessuno';
    whisper(g, `${p.name} si salva: è la Giudicessa.`);
    say(g, `${p.name} è la Giudicessa: si salva, e ora tutti sanno chi è.`, 'voto');
    return go(g, 'verdetto', now);
  }
  g.lastLynch = { id, name: p.name, day: g.day, wolf: r.aura };
  die(g, p, 'rogo', dead);
  say(g, `Il paese manda al rogo ${tag(g, p)}.`, 'morte');
  whisper(g, `${p.name} finisce al rogo.`);
  for (const q of dead.slice(1)) say(g, `${tag(g, q)} muore di crepacuore.`, 'morte');
  if (r.win === 'rogo') g.winner = { team: 'solo', ids: [id] };
  go(g, 'verdetto', now);
}

/* ---------- Avanzamento ---------- */

// Passa alla fase successiva (scadenza del tempo, tutti pronti, o comando di chi conduce).
export function advance(g, now) {
  switch (g.phase) {
    case 'ruoli': return beginNight(g, now);
    case 'notte':
      if (!g.night.locked && !g.giro) { lockPack(g, now, true); if (g.night.victims.length && witchWaiting(g)) { g.settle = null; return; } }
      return dawn(g, now);
    case 'giorno': return beginVote(g, now);
    case 'voto': return verdict(g, now);
    case 'verdetto': return g.winner ? finish(g, now) : afterDeaths(g, 'notte', now);
    case 'vendetta': return shoot(g, g.revenge[0], null, now);
  }
}

function shoot(g, from, target, now) {
  const p = P(g, from), t = target && P(g, target), dead = [];
  g.revenge.shift();
  if (t?.alive) {
    die(g, t, 'vendetta', dead);
    say(g, `Prima di morire, ${p.name} colpisce ${tag(g, t)}.`, 'morte');
    whisper(g, `${p.name} porta con sé ${t.name}.`);
    for (const q of dead.slice(1)) say(g, `${tag(g, q)} muore di crepacuore.`, 'morte');
  } else if (p) say(g, `${p.name} muore senza colpire nessuno.`);
  afterDeaths(g, g.after, now);
}

function allDone(g) {
  if (g.phase === 'ruoli') return inGame(g).every((p) => p.ready);
  if (g.phase === 'notte') return living(g).every((p) => slots(g, p).every((s) => slotDone(g, p, s)));
  if (g.phase === 'giorno') return living(g).filter((p) => p.ready).length > living(g).length / 2;
  if (g.phase === 'voto') return voters(g).every((p) => g.vote.votes[p.id]);
  return false;
}
export const everyoneDone = allDone;

/* ---------- Un telefono solo ---------- */

// Ruoli che non scoprono né ricevono mai niente all’alba.
const SILENT = ['nessuno', 'protegge', 'uccide', 'zittisce'];
// Dipende solo dal mazzo, che è pubblico: saltare il giro non svela niente sulla notte.
const morningRound = (g) => g.cast.some((r) => g.deck[r.id] && (!SILENT.includes(r.power) || r.passive.includes('coriaceo')));

// A chi tocca il telefono adesso. null = resta in mezzo al tavolo.
export function holder(g) {
  const p = {
    ruoli: () => inGame(g).find((q) => !q.ready),
    notte: () => living(g).find((q) => slots(g, q).some((s) => !slotDone(g, q, s))),
    giorno: () => g.told === g.day && morningRound(g) && living(g).find((q) => !q.ready),
    voto: () => voters(g).find((q) => !g.vote.votes[q.id]),
  }[g.phase]?.();
  return p ? p.id : null;
}
// La discussione parte quando tutti hanno letto il taccuino.
function startTalk(g, now) {
  if (g.giro && g.phase === 'giorno' && g.told === g.day && !g.deadline && g.settings.tDay && !holder(g)) g.deadline = now + g.settings.tDay * 1000;
}

// Chiamata circa una volta al secondo da chi ospita. Restituisce true se qualcosa è cambiato.
export function tick(g, now) {
  if (g.phase === 'lobby' || g.phase === 'fine') return false;
  let changed = bots(g, now);
  if (!human(g)) {
    if (allDone(g)) { if (!g.settle) g.settle = now + 1500; } else g.settle = null;
    if ((g.settle && now >= g.settle) || (g.deadline && now >= g.deadline)) { advance(g, now); changed = true; }
  }
  return changed;
}

function bots(g, now) {
  let did = false;
  const wait = now - g.phaseAt;
  g.players.filter((p) => p.bot && !p.out).forEach((p, i) => {
    if (wait < 2000 + ((i * 977) % 5000)) return;
    const before = JSON.stringify([p.ready, g.night?.acts[p.id], g.vote?.votes[p.id], g.phase]);
    if (g.phase === 'ruoli') p.ready = true;
    else if (g.phase === 'vendetta') { if (g.revenge[0] === p.id && wait > 4000) act(g, p.id, { t: 'shoot', to: pick(living(g)).id }, now); } else if (!p.alive) return;
    else if (g.phase === 'giorno') { if (wait > 12000 + i * 500) p.ready = true; } else if (g.phase === 'voto') { if (!g.vote.votes[p.id] && !p.muted) act(g, p.id, { t: 'vote', to: pick(g.vote.cands || living(g).filter((q) => q !== p).map((q) => q.id)) }, now); } else if (g.phase === 'notte') {
      for (const s of slots(g, p)) {
        if (slotDone(g, p, s)) continue;
        const tg = targets(g, p, s), r = roleOf(g, p);
        if (s === 'pack') { // i bot seguono la scelta delle altre cogas
          const mate = packAlive(g).map((q) => q !== p && g.night.acts[q.id]?.pack).find(Boolean);
          if (mate ? g.night.acts[p.id]?.pack !== mate : !g.night.acts[p.id]?.pack) act(g, p.id, { t: 'pack', to: mate || pick(tg) }, now);
        } else if (s === 'suspect') act(g, p.id, { t: 'suspect', to: pick(tg) }, now);
        else if (r.power === 'pozioni') { if (g.night.locked) act(g, p.id, { t: 'power', to: { heal: p.heal && Math.random() < 0.5, poison: Math.random() < 0.25 ? pick(tg) : null } }, now); } else if (POWERS[r.power].aimless) act(g, p.id, { t: 'power', to: Math.random() < 0.5 ? r.power : 'passo' }, now);
        else if (POWERS[r.power].two) act(g, p.id, { t: 'power', to: shuffle([...tg]).slice(0, need(g, p)) }, now);
        else act(g, p.id, { t: 'power', to: tg.length ? pick(tg) : 'passo' }, now);
      }
    }
    if (before !== JSON.stringify([p.ready, g.night?.acts[p.id], g.vote?.votes[p.id], g.phase])) did = true;
  });
  return did;
}

/* ---------- Azioni dei giocatori ---------- */

export function channels(g, p) {
  // dove può scrivere questo giocatore adesso
  if (p.id === g.settings.narrator && g.phase !== 'lobby') return ['villaggio'];
  if (g.phase === 'lobby' || g.phase === 'fine') return ['villaggio'];
  if (p.out) return [];
  if (!p.alive) return ['morti'];
  if (g.phase === 'notte') return roleOf(g, p).pack ? ['lupi'] : [];
  return ['villaggio'];
}

export function act(g, pid, a, now) {
  const p = P(g, pid);
  if (!p || !a) return;
  if (a.t === 'chat') {
    const text = String(a.text || '').trim().slice(0, 300), ch = channels(g, p)[0];
    if (!text || !ch) return;
    g.chat.push({ n: ++g.chatN, by: p.id, name: p.name, ch, text });
    if (g.chat.length > 150) g.chat.shift();
    return;
  }
  if (p.out) return;
  if (a.t === 'ready') { if (g.phase === 'ruoli' || (g.phase === 'giorno' && p.alive)) { p.ready = !!a.on; startTalk(g, now); } return; }
  if (a.t === 'shoot') { if (g.phase === 'vendetta' && g.revenge[0] === pid && (a.to === null || P(g, a.to)?.alive)) shoot(g, pid, a.to, now); return; }
  if (!p.alive) return;
  if (a.t === 'vote') {
    if (g.phase !== 'voto' || p.muted) return;
    if (a.to !== 'nessuno' && !(P(g, a.to)?.alive && (!g.vote.cands || g.vote.cands.includes(a.to)))) return;
    g.vote.votes[pid] = a.to; return;
  }
  if (g.phase !== 'notte' || !slots(g, p).includes(a.t)) return;
  const mine = (g.night.acts[pid] ||= {}), ok = targets(g, p, a.t), r = roleOf(g, p);
  if (a.t === 'pack' && g.giro) {
    const to = [].concat(a.to);
    if (to.length === Math.min(g.night.quota, ok.length) && new Set(to).size === to.length && to.every((t) => ok.includes(t))) mine.pack = to;
  } else if (a.t === 'pack') {
    if (g.night.locked || !ok.includes(a.to)) return;
    mine.pack = a.to;
    if (packAlive(g).every((q) => g.night.acts[q.id]?.pack === a.to)) lockPack(g, now);
  } else if (a.t === 'suspect') { if (ok.includes(a.to)) mine.suspect = a.to; } else if (r.power === 'pozioni') {
    if (!g.night.locked && !g.giro) return; // prima deve sapere chi è la vittima
    mine.power = { heal: !!a.to?.heal && p.heal && (!!g.giro || !!g.night.victims.length), poison: p.poison && ok.includes(a.to?.poison) ? a.to.poison : null };
  } else if (a.to === 'passo') { if (!POWERS[r.power].must) mine.power = 'passo'; } else if (POWERS[r.power].aimless) { if (a.to === r.power) mine.power = a.to; }
  else if (POWERS[r.power].two) { if (Array.isArray(a.to) && a.to.length === need(g, p) && new Set(a.to).size === a.to.length && a.to.every((t) => ok.includes(t))) mine.power = a.to; } else if (ok.includes(a.to)) mine.power = a.to;
}

/* ---------- Comandi di chi ospita e del narratore ---------- */

export function command(g, pid, c, now) {
  const host = pid === g.hostId, nar = pid === g.settings.narrator;
  if (!host && !nar) return;
  const lobby = g.phase === 'lobby';
  if (c.c === 'advance' && !lobby && g.phase !== 'fine') return advance(g, now);
  if (c.c === 'more' && g.deadline) { g.deadline += 60000; return; }
  if (nar && !lobby && g.phase !== 'fine') {
    const p = P(g, c.id);
    if (c.c === 'say') { const t = String(c.text || '').trim().slice(0, 300); if (t) say(g, t, 'narratore'); return; }
    if (c.c === 'kill' && p?.alive) { const d = []; die(g, p, 'narratore', d); say(g, `Il narratore elimina ${list(d.map((q) => tag(g, q)))}.`, 'morte'); if (g.phase !== 'vendetta' && g.phase !== 'notte' && g.phase !== 'verdetto') { if (g.revenge.length) { g.after = 'giorno'; go(g, 'vendetta', now); } else if (checkWin(g)) finish(g, now); } return; }
    if (c.c === 'revive' && p && !p.out && !p.alive) { p.alive = true; g.revenge = g.revenge.filter((x) => x !== p.id); say(g, `Il narratore riporta in vita ${p.name}.`, 'alba'); return; }
  }
  if (!host) return;
  switch (c.c) {
    case 'told': if (g.giro && g.phase === 'giorno') { g.told = g.day; startTalk(g, now); } return;
    case 'unvote': if (g.giro && g.phase === 'voto') delete g.vote.votes[Object.keys(g.vote.votes).at(-1)]; return;
    case 'up': { // l’ordine dei nomi è quello in cui gira il telefono
      const i = g.players.findIndex((q) => q.id === c.id);
      if (lobby && i > 0) [g.players[i - 1], g.players[i]] = [g.players[i], g.players[i - 1]];
      return;
    }
    case 'start': return start(g, now);
    case 'lobby': return backToLobby(g);
    case 'bot': if (lobby) addBot(g); return;
    case 'set': if (lobby && c.k in DEFAULTS) { if (c.k === 'narrator' && c.v && !P(g, c.v)) return; g.settings[c.k] = c.v; refreshDeck(g); } return;
    case 'deck': if (lobby && ROLES.some((r) => r.id === c.id)) { g.autoDeck = false; const min = ROLES.find((r) => r.id === c.id).min || 0; let n = Math.max(0, Math.min(MAX, c.n | 0)); if (n && n < min) n = n > (g.deck[c.id] || 0) ? min : 0; if (n) g.deck[c.id] = n; else delete g.deck[c.id]; } return;
    case 'auto': if (lobby) { g.autoDeck = true; refreshDeck(g); } return;
    case 'kick': {
      const p = P(g, c.id);
      if (!p || p.id === g.hostId) return;
      if (g.settings.narrator === p.id) g.settings.narrator = null;
      if (lobby || p.out || g.phase === 'fine') { g.players = g.players.filter((q) => q !== p); if (lobby) refreshDeck(g); return; }
      p.gone = true;
      if (!p.alive) { if (g.phase === 'vendetta' && g.revenge[0] === p.id) advance(g, now); else g.revenge = g.revenge.filter((x) => x !== p.id); return; }
      const d = []; die(g, p, 'fuga', d); g.revenge = g.revenge.filter((x) => x !== p.id);
      say(g, `${tag(g, p)} lascia il paese.`, 'morte');
      for (const q of d.slice(1)) say(g, `${tag(g, q)} muore di crepacuore.`, 'morte');
      if (g.phase !== 'notte' && g.phase !== 'vendetta' && g.phase !== 'verdetto' && checkWin(g)) finish(g, now);
    }
  }
}

/* ---------- Cosa può vedere ogni giocatore ---------- */

export function viewFor(g, pid, online = {}) {
  const me = P(g, pid) || (g.giro && pid === TABLE ? { id: TABLE, name: '', out: true, alive: false, role: null, notes: [] } : null), s = g.settings, playing = g.phase !== 'lobby';
  if (!me) return null;
  const nar = playing && pid === s.narrator, over = g.phase === 'fine';
  const ghost = playing && !me.out && !me.alive && s.deadSee && !g.revenge.includes(pid);
  const all = nar || over || ghost;
  const myRole = playing && me.role ? roleOf(g, me) : null;
  const night = g.phase === 'notte' ? g.night : null;
  const knowsPack = !!myRole?.pack, mason = !!myRole?.passive.includes('massone'), piper = all || myRole?.power === 'incanta';
  const v = g.vote, showVotes = v && (s.openVote || g.phase !== 'voto' || nar);
  const mySlots = night && me.alive && !me.out ? slots(g, me).map((k) => ({
    k, done: slotDone(g, me, k), targets: targets(g, me, k), mine: night.acts[pid]?.[k] ?? null,
  })) : [];
  return {
    room: g.room, giro: !!g.giro, phase: g.phase, day: g.day, gameN: g.gameN, deadline: g.deadline, isHost: pid === g.hostId, isNarrator: nar, all,
    settings: s, deck: g.deck, autoDeck: g.autoDeck, cast: playing ? g.cast : undefined,
    problem: playing ? null : startProblem(g), quiet: !!night && isQuiet(g),
    players: g.players.map((p) => {
      const r = playing && p.role ? roleOf(g, p) : null;
      const seeRole = r && (all || p.id === pid || (knowsPack && r.pack) || p.shown || (mason && r.passive.includes('massone')) || (s.reveal && !p.alive));
      return {
        id: p.id, name: p.name, bot: p.bot, alive: p.alive, out: p.out && playing, on: !!g.giro || p.bot || p.id === g.hostId || !!online[p.id],
        role: seeRole ? r.id : null, lover: !!(playing && p.lover && (all || p.lover === pid || p.id === pid)), muted: playing && p.muted && g.phase !== 'notte',
        charmed: !!(playing && p.charmed && (piper || p.id === pid)),
        ready: !!p.ready && (g.phase === 'ruoli' || g.phase === 'giorno'), cause: !p.alive && (all || p.cause === 'rogo') ? p.cause : null,
        voted: !!v?.votes[p.id], vote: showVotes ? v.votes[p.id] || null : null,
        pack: night && (knowsPack || nar || ghost) ? night.acts[p.id]?.pack || null : null,
        act: night && nar && p.alive && !p.out ? { done: slots(g, p).every((k) => slotDone(g, p, k)), power: night.acts[p.id]?.power ?? null } : null,
      };
    }),
    me: {
      id: pid, name: me.name, alive: me.alive, out: playing && me.out, role: me.role, ready: !!me.ready, muted: !!me.muted,
      notes: me.notes, slots: mySlots, lover: me.lover || null, heal: me.heal, poison: me.poison,
      victims: night && ((night.locked && myRole?.power === 'pozioni' && me.alive && me.heal) || nar || knowsPack) ? night.victims : [],
      quota: night && knowsPack ? night.quota : 1,
      write: channels(g, me)[0] || null,
    },
    locked: night ? night.locked && (knowsPack || nar || (myRole?.power === 'pozioni' && me.alive)) : false,
    vote: v ? { cands: v.cands, round: v.round, result: v.result, tally: g.phase === 'voto' ? null : v.tally, n: Object.keys(v.votes).length, of: voters(g).length } : null,
    shooter: g.phase === 'vendetta' ? g.revenge[0] : null,
    done: nar ? allDone(g) : false,
    log: g.log.slice(-60),
    secret: all ? g.secret : [],
    chat: g.chat.filter((m) => m.ch === 'villaggio' || nar || over || (m.ch === 'lupi' && (knowsPack || ghost)) || (m.ch === 'morti' && playing && !me.alive && !me.out)).slice(-60),
    winner: g.winner && over ? g.winner : null,
    sus: over ? inGame(g).filter((p) => p.sus?.[1]).map((p) => ({ id: p.id, s: p.sus })) : null,
  };
}
