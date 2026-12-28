// Collegamento tra i telefoni.
// Il browser di chi crea il villaggio tiene la partita; gli altri gli parlano
// attraverso due server MQTT pubblici e gratuiti (se uno cade resta l'altro).
// Ogni messaggio è cifrato tra il singolo giocatore e chi ospita (ECDH + AES-GCM):
// né il server né gli altri giocatori possono leggere i ruoli.
import mqtt from 'mqtt';
import { newGame, addPlayer, act, command, tick, viewFor } from './engine.js';
import { ROLES } from './roles.js';

const BROKERS = (import.meta.env.VITE_BROKERS || 'wss://broker.emqx.io:8084/mqtt,wss://broker.hivemq.com:8884/mqtt').split(',');
const te = new TextEncoder(), td = new TextDecoder();
const b64 = (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
const rid = () => Math.random().toString(36).slice(2, 12);

/* ---------- Chiavi ---------- */
const EC = { name: 'ECDH', namedCurve: 'P-256' };
async function makeKeys() {
  const k = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
  return { jwk: await crypto.subtle.exportKey('jwk', k.privateKey), pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)) };
}
const idOf = async (pub) => (await hex(pub)).slice(0, 12);
async function sharedKey(jwk, pub) {
  const priv = await crypto.subtle.importKey('jwk', jwk, EC, false, ['deriveKey']);
  const other = await crypto.subtle.importKey('raw', unb64(pub), EC, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: other }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj)))) };
}
const open = async (key, m) => JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv) }, key, unb64(m.ct))));

/* ---------- Server ---------- */
function bus(topics, onMsg, onState) {
  const seen = new Set();
  const cs = BROKERS.map((url) => {
    const c = mqtt.connect(url, { clientId: 'lif_' + rid(), keepalive: 30, reconnectPeriod: 2500, connectTimeout: 9000, clean: true, queueQoSZero: false });
    c.on('connect', () => c.subscribe(topics, () => onState()));
    c.on('close', () => onState());
    c.on('error', () => {});
    c.on('message', (topic, buf) => {
      let m; try { m = JSON.parse(buf.toString()); } catch { return; }
      if (!m.id || seen.has(m.id)) return;
      seen.add(m.id); if (seen.size > 600) seen.delete(seen.values().next().value);
      onMsg(topic, m);
    });
    return c;
  });
  const wake = () => { if (document.visibilityState === 'visible') cs.forEach((c) => { if (!c.connected) c.reconnect(); }); };
  document.addEventListener('visibilitychange', wake);
  return {
    get up() { return cs.some((c) => c.connected); },
    send(topic, m) { const s = JSON.stringify({ ...m, id: rid() }); cs.forEach((c) => c.connected && c.publish(topic, s)); },
    stop() { document.removeEventListener('visibilitychange', wake); cs.forEach((c) => c.end(true)); },
  };
}

// Un orologio che continua a battere anche con la scheda in secondo piano.
function clock(fn) {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)'], { type: 'text/javascript' })));
  w.onmessage = fn;
  return () => w.terminate();
}

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memoria piena o bloccata */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* niente */ } },
};
export { store };

// Tiene una "serratura" per scheda: due schede dello stesso browser sono due giocatori.
function claim(name) {
  if (!navigator.locks) return Promise.resolve(() => {});
  return new Promise((res) => {
    navigator.locks.request(name, { ifAvailable: true }, (l) => (l ? new Promise((rel) => res(rel)) : res(null))).catch(() => res(() => {}));
  });
}

export function newCode() {
  const c = 'BCDFGLMNPRSTVZ', v = 'AEIOU', r = crypto.getRandomValues(new Uint32Array(6));
  return [...r].map((x, i) => (i % 2 ? v[x % 5] : c[x % 14])).join('');
}

export async function createRoom(name) {
  const now = Date.now();
  try { for (const k of Object.keys(localStorage)) if (/^lif:(host|ids):/.test(k) && now - (store.get(k)?.at || 0) > 3 * 864e5) store.del(k); } catch { /* niente */ }
  const code = newCode(), keys = await makeKeys(), id = await idOf(keys.pub);
  const g = newGame(code, id), prefs = store.get('lif:prefs');
  if (prefs?.settings) Object.assign(g.settings, prefs.settings, { narrator: null });
  addPlayer(g, id, name);
  store.set('lif:host:' + code, { g, keys, acks: {}, at: now });
  return code;
}

// Entra in una stanza: diventa chi ospita se è il browser che l'ha creata, altrimenti un giocatore.
// `emit({ view, status, err, offset })` aggiorna lo schermo.
export async function enter(code, emit) {
  if (!globalThis.crypto?.subtle) { emit({ status: 'insicuro' }); return { act() {}, cmd() {}, join() {}, stop() {} }; }
  const base = 'sardegna-fabula/1/' + (await hex('lupus:' + code)).slice(0, 24);
  const saved = store.get('lif:host:' + code);
  if (saved?.g) {
    const release = (await claim('lif:host:' + code)) || (await new Promise((r) => setTimeout(r, 600)).then(() => claim('lif:host:' + code)));
    if (release) return host(code, base, saved, emit, release);
  }
  return guest(code, base, emit);
}

function host(code, base, saved, emit, release) {
  const { g, keys } = saved, acks = saved.acks || {}, peers = {}, me = g.hostId;
  if (g.phase === 'lobby') for (const id in g.deck) if (!ROLES.some((r) => r.id === id)) delete g.deck[id];
  let timer = null, lastSave = 0, beat = 0;
  const seenAt = {}, online = {};
  const net = bus([base + '/h'], onMsg, () => { push(); });

  async function peer(pub) {
    const id = await idOf(pub);
    return (peers[id] ||= { id, pub, key: await sharedKey(keys.jwk, pub), v: 0, last: '' });
  }
  async function deliver(p, force) {
    const view = viewFor(g, p.id, online), body = JSON.stringify([view, acks[p.id] || 0, p.err || null]);
    if (body === p.last && !force) return;
    if (body !== p.last) { p.last = body; p.v++; }
    const v = p.v;
    net.send(`${base}/p/${p.id}`, { hpub: keys.pub, ...(await seal(p.key, { v, now: Date.now(), view, ack: acks[p.id] || 0, err: p.err || null })) });
  }
  function flush() {
    timer = null;
    emit({ view: viewFor(g, me, online), status: net.up ? 'ok' : 'connessione', offset: 0, solo: !net.up });
    for (const p of Object.values(peers)) deliver(p);
    store.set('lif:host:' + code, { g, keys, acks, at: (lastSave = Date.now()) });
  }
  const push = () => { timer ||= setTimeout(flush, 90); };

  async function onMsg(topic, m) {
    if (!m.pub) return;
    let p; try { p = await peer(m.pub); } catch { return; }
    if (!online[p.id]) { online[p.id] = true; push(); }
    seenAt[p.id] = Date.now();
    if (m.hello) return deliver(p, true);
    let a; try { a = await open(p.key, m); } catch { return deliver(p, true); }
    if (a.t === 'ping') { if (a.v !== p.v) deliver(p, true); return; }
    if (a.t === 'bye') { online[p.id] = false; seenAt[p.id] = 0; return push(); }
    if (!(a.n > (acks[p.id] || 0))) return deliver(p, true); // già ricevuta
    acks[p.id] = a.n; p.err = null;
    if (a.t === 'join') p.err = addPlayer(g, p.id, a.name);
    else if (a.t === 'cmd') command(g, p.id, a.c, Date.now());
    else act(g, p.id, a, Date.now());
    push();
  }
  const stopClock = clock(() => {
    const now = Date.now();
    for (const id in online) if (online[id] && now - seenAt[id] > 16000) { online[id] = false; push(); }
    if (tick(g, now)) push();
    if (++beat % 4 === 0) net.send(base + '/b', { hb: 1, hpub: keys.pub });
    if (now - lastSave > 20000) push();
  });
  flush();
  return {
    host: true,
    act(a) { act(g, me, a, Date.now()); push(); },
    cmd(c) {
      command(g, me, c, Date.now());
      if (c.c === 'set') store.set('lif:prefs', { settings: g.settings });
      push();
    },
    join() {},
    stop() { stopClock(); clearTimeout(timer); net.stop(); release(); },
  };
}

async function guest(code, base, emit) {
  // identità salvate per questa stanza: ne prende una libera, o ne crea una nuova
  const slot = 'lif:ids:' + code, ids = store.get(slot)?.list || [];
  let mine, release;
  for (let round = 0; round < (ids.length ? 2 : 0) && !mine; round++) {
    if (round) await new Promise((r) => setTimeout(r, 500));
    for (const k of ids) if ((release = await claim('lif:id:' + k.pub.slice(0, 40)))) { mine = k; break; }
  }
  if (!mine) { mine = await makeKeys(); release = await claim('lif:id:' + mine.pub.slice(0, 40)); store.set(slot, { list: [...ids, mine], at: Date.now() }); }
  const id = await idOf(mine.pub);
  let hpub = null, key = null, v = -1, vAt = 0, hostAt = 0, queue = [], lastN = 0, sentAt = 0, beat = 0, first = Date.now(), stopped = false;
  const st = { view: null, status: 'connessione', err: null, offset: 0, joined: null };
  const net = bus([`${base}/p/${id}`, base + '/b'], onMsg, () => { hello(); refresh(); });
  const hello = () => net.send(base + '/h', { pub: mine.pub, hello: 1 });
  const sendEnc = async (o) => { if (key) net.send(base + '/h', { pub: mine.pub, ...(await seal(key, o)) }); };

  function refresh() {
    const now = Date.now(), s = !net.up ? 'connessione' : !hostAt ? (now - first > 9000 ? 'nessuno' : 'connessione') : now - hostAt > 14000 ? 'ospite' : 'ok';
    if (s !== st.status) { st.status = s; emit({ ...st }); }
  }
  async function onMsg(topic, m) {
    if (stopped) return;
    if (m.hpub && m.hpub !== hpub) { hpub = m.hpub; key = await sharedKey(mine.jwk, hpub); v = -1; vAt = 0; if (!m.ct) hello(); }
    hostAt = Date.now();
    if (!m.ct) return refresh();
    let d; try { d = await open(key, m); } catch { return; }
    if (d.now < vAt) return; // arrivato in ritardo
    v = d.v; vAt = d.now;
    queue = queue.filter((a) => a.n > d.ack);
    Object.assign(st, { view: d.view, err: d.err, joined: !!d.view, offset: d.now - Date.now(), status: 'ok' });
    emit({ ...st });
    pump();
  }
  function pump(force) {
    if (!queue.length || (!force && Date.now() - sentAt < 1600)) return;
    sentAt = Date.now(); sendEnc(queue[0]);
  }
  const put = (a) => { lastN = Math.max(Date.now(), lastN + 1); queue.push({ ...a, n: lastN }); pump(queue.length === 1); };
  const stopClock = clock(() => {
    beat++;
    if (v < 0) { if (beat % 2 === 0) hello(); } else if (beat % 5 === 0) sendEnc({ t: 'ping', v });
    pump(); refresh();
  });
  const bye = () => sendEnc({ t: 'bye' });
  addEventListener('pagehide', bye);
  emit({ ...st });
  return {
    host: false,
    act: put,
    cmd: (c) => put({ t: 'cmd', c }),
    join: (name) => put({ t: 'join', name }),
    stop() { stopped = true; removeEventListener('pagehide', bye); stopClock(); net.stop(); release?.(); },
  };
}
