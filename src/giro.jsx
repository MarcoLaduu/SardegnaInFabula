// Un telefono solo: la partita vive qui, senza rete, e il telefono passa di mano in mano.
// Schermate "di tutti" (il telefono è in mezzo) e schermate segrete, sempre precedute da una copertina.
import { useEffect, useRef, useState } from 'preact/hooks';
import { TABLE, MAX, newLocalGame, addPlayer, act, command, holder, viewFor } from './engine.js';
import { store } from './net.js';
import { Deck, Rules } from './lobby.jsx';
import { PHASES, Village, B, useMove, RoleSheet, Ending, Chronicle, Manage, CastList } from './play.jsx';
import { Sky, House, Icon, Dialog, plural, useNow, useAwake, timeOf } from './ui.jsx';
import { setVoice, voiceOn, useNarration } from './voice.js';

const KEY = 'lif:giro', PREFS = 'lif:giro-regole';
export const savedGiro = () => !!store.get(KEY)?.players?.length;
const load = () => {
  const old = store.get(KEY);
  if (old?.giro) return old;
  const g = newLocalGame();
  Object.assign(g.settings, store.get(PREFS), { place: 'stanza', narrator: null });
  return g;
};
const CUES = { ruoli: 'Fate girare il telefono: ognuno guarda il suo ruolo.', notte: 'Fate girare il telefono, in silenzio.', voto: 'È ora di votare. Chi va al rogo?', vendetta: 'Resta un ultimo colpo.' };
const nameOf = (g, id) => (id === 'nessuno' ? 'Nessun rogo' : g.players.find((p) => p.id === id)?.name);

/* ---------- Preparazione ---------- */
function Names({ g, add, cmd }) {
  const [name, set] = useState(''), [err, setErr] = useState(null);
  const send = (e) => { e.preventDefault(); const bad = add(name); setErr(bad); if (!bad) set(''); };
  return (
    <section class="carta"><div class="testa"><h2>Chi gioca</h2><p class="tenue">{plural(g.players.length, 'persona', 'persone')}</p></div>
      <p class="tenue">Scrivete i nomi nell’ordine in cui siete seduti: il telefono gira così.</p>
      <form class="aggiungi" onSubmit={send}><input id="nome-giro" aria-label="Nome" placeholder="Nome" maxLength="16" autocomplete="off" value={name} onInput={(e) => { set(e.target.value); setErr(null); }} /><button class="primo" disabled={g.players.length >= MAX}>Aggiungi</button></form>
      {err && <p class="avviso" role="alert">{err}</p>}
      <ol class="giocatori">{g.players.map((p, i) => <li key={p.id}><House id={p.id} /><b>{p.name}</b>
        <button class="lieve" disabled={!i} aria-label={`Sposta su ${p.name}`} onClick={() => cmd({ c: 'up', id: p.id })}>↑</button>
        <button class="lieve" aria-label={`Togli ${p.name}`} onClick={() => cmd({ c: 'kick', id: p.id })}>Togli</button></li>)}</ol>
    </section>
  );
}

/* ---------- Schermate segrete ---------- */
function Cover({ name, text, go }) {
  // Il pulsante si accende dopo un attimo: un doppio tocco di chi ha appena finito non deve aprire il turno altrui.
  const [on, set] = useState(false);
  useEffect(() => { const t = setTimeout(() => set(true), 800); return () => clearTimeout(t); }, []);
  return <section class="carta passa"><Icon n="occhio" /><p>{text}</p><h2>Passa il telefono a {name}</h2><button class="primo grande" disabled={!on} onClick={go}>Sono {name}</button><small class="tenue">Gli altri non guardino lo schermo.</small></section>;
}

function NightTurn({ v, doAct }) {
  const move = useMove(v, doAct), [role, setRole] = useState(false), r = v.cast.find((x) => x.id === v.me.role);
  return (
    <div class="scena">
      <section class="mossa"><h2>{move.title}</h2><p>{move.text}</p>{move.buttons && <div class="bottoni">{move.buttons}</div>}</section>
      <Village v={v} cands={move.cands} sel={move.sel || []} onPick={move.pick} />
      <div class="comandi"><button onClick={() => setRole(true)}>Rileggi il mio ruolo ({r.name})</button></div>
      {role && <Dialog title="Il mio ruolo" onClose={() => setRole(false)}><RoleSheet v={v} /></Dialog>}
    </div>
  );
}

function Notebook({ v, done }) {
  const fresh = v.me.notes.filter((n) => n.day === v.day);
  return (
    <section class="carta foglio"><h2>Cosa hai scoperto stanotte</h2>
      {fresh.length ? <ul class="note">{fresh.map((n, i) => <li key={i} class={n.tone}>{n.text}</li>)}</ul> : <p>Niente di nuovo. Aspetta qualche secondo prima di passare il telefono, così nessuno lo capisce.</p>}
      <details><summary>Il mio ruolo e tutto il taccuino</summary><RoleSheet v={v} /></details>
      <button class="primo grande" onClick={done}>Ho letto, copri</button></section>
  );
}

/* ---------- Scelte sotto gli occhi di tutti, e voto segreto ---------- */
function Choose({ v, title, text, cands, verb, go, none, children }) {
  const [sel, set] = useState(null);
  return (
    <div class="scena"><section class="mossa"><h2>{title}</h2><p>{text}</p>
      <div class="bottoni"><B on={!!sel} go={() => go(sel)}>{sel ? `${verb} ${v.players.find((p) => p.id === sel).name}` : 'Tocca una casa'}</B><B cls="" go={none[1]}>{none[0]}</B>{children}</div></section>
      <Village v={v} cands={cands} sel={sel ? [sel] : []} onPick={(id) => set(id === sel ? null : id)} /></div>
  );
}

const News = ({ items }) => <ul class="notizie">{items.map((l, i) => <li key={i} class={l.tone}>{l.text}</li>)}</ul>;
const Middle = ({ title, text, children }) => <section class="carta passa"><h2>{title}</h2>{text && <p>{text}</p>}{children}</section>;

function Talk({ v, cmd }) {
  const [tab, setTab] = useState('cronaca');
  return (
    <main class="partita"><div class="scena">
      <section class="mossa"><h2>Discutete: chi è la coga?</h2><p>Mettete il telefono in mezzo. Quando siete pronti, si vota.</p>
        <div class="bottoni"><button class="primo" onClick={() => cmd({ c: 'advance' })}>Andiamo al voto</button>{v.deadline && <button onClick={() => cmd({ c: 'more' })}>Un minuto in più</button>}</div></section>
      <Village v={v} sel={[]} /></div>
      <aside class="carta"><div class="schede" role="tablist">{[['cronaca', 'Cronaca'], ['ruoli', 'Ruoli'], ['gestione', 'Chi va via']].map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}</div>
        {tab === 'cronaca' && <Chronicle v={v} />}{tab === 'ruoli' && <CastList v={v} />}{tab === 'gestione' && <Manage v={v} cmd={cmd} />}</aside>
    </main>
  );
}

/* ---------- La partita ---------- */
export function Giro() {
  const ref = useRef(); ref.current ||= load();
  const g = ref.current, [, redraw] = useState(0), [open, setOpen] = useState(null), [leave, setLeave] = useState(false), [voice, setV] = useState(voiceOn());
  const now = useNow(500), v = viewFor(g, TABLE), s = g.settings;
  const save = () => { store.set(KEY, g); redraw((n) => n + 1); };
  const cmd = (c) => { command(g, TABLE, c, Date.now()); if (c.c === 'set') store.set(PREFS, s); save(); };
  const doAct = (id) => (a) => { act(g, id, a, Date.now()); save(); };
  useAwake();
  useNarration(v, CUES);

  // `open` vale per una persona in un momento preciso: appena cambia il turno torna la copertina.
  const who = holder(g), turn = [g.gameN, g.phase, g.day, g.vote?.round, who].join(':'), isOpen = open === turn;
  const stage = turn + (isOpen ? '+' : '') + g.told + (g.revenge[0] || '');
  useEffect(() => scrollTo(0, 0), [stage]);
  useEffect(() => { const f = () => { if (document.visibilityState === 'hidden') setOpen(null); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  const time = timeOf(v);
  useEffect(() => { document.documentElement.dataset.time = time; }, [time]);

  const left = g.deadline ? Math.max(0, Math.ceil((g.deadline - now) / 1000)) : null;
  const title = g.phase === 'lobby' ? 'Un telefono solo' : g.phase === 'notte' || g.phase === 'giorno' ? `${PHASES[g.phase]} ${g.day}` : PHASES[g.phase];
  const next = (label) => <button class="primo grande" onClick={() => cmd({ c: 'advance' })}>{label}</button>;
  const cover = (text) => <Cover key={turn} name={nameOf(g, who)} text={text} go={() => setOpen(turn)} />;
  const mine = who && viewFor(g, who);

  const body = () => {
    if (g.phase === 'lobby') return (
      <main class="attesa">
        <div class="colonna"><Names g={g} cmd={cmd} add={(n) => { const e = addPlayer(g, 'g' + Math.random().toString(36).slice(2, 10), n); save(); return e; }} /></div>
        <div class="colonna"><Deck v={v} cmd={cmd} /></div>
        <div class="colonna"><Rules v={v} cmd={cmd} /></div>
        <div class="piede">{v.problem && <p>{v.problem}</p>}<button class="primo grande" disabled={!!v.problem} onClick={() => cmd({ c: 'start' })}>Ajò, si comincia</button></div>
      </main>);
    if (g.phase === 'giorno' && who === null && g.told === g.day) return <Talk v={v} cmd={cmd} />;
    return <main class="giro">{scene()}</main>;
  };
  const scene = () => {
    switch (g.phase) {
      case 'ruoli':
        if (!who) return <Middle title="Ora tutti sanno chi sono" text="Di notte il telefono gira tra tutti i vivi: ognuno fa la sua mossa in silenzio.">{next('Fai calare la notte')}</Middle>;
        if (!isOpen) return cover('Ognuno scopre il suo ruolo, da solo.');
        return <section key={turn} class="carta foglio"><RoleSheet v={mine} notes={false} /><button class="primo grande" onClick={() => doAct(who)({ t: 'ready', on: true })}>Ho visto, copri</button></section>;
      case 'notte':
        if (!who) return <Middle title="Hanno fatto tutti" text="Mettete il telefono in mezzo, così l’alba la vedete insieme.">{next('Fai sorgere il sole')}</Middle>;
        if (!isOpen) return cover(Object.keys(g.night.acts).length ? 'La notte continua, in silenzio.' : g.log.at(-1).text);
        return <NightTurn key={turn} v={mine} doAct={doAct(who)} />;
      case 'giorno':
        if (g.told !== g.day) return <Middle title="È l’alba"><News items={g.log.filter((l) => l.day === g.day && l.tone !== 'notte')} /><button class="primo grande" onClick={() => cmd({ c: 'told' })}>Avanti</button></Middle>;
        if (!isOpen) return cover('Ognuno legge il suo taccuino. Intanto potete già parlare.');
        return <Notebook key={turn} v={mine} done={() => doAct(who)({ t: 'ready', on: true })} />;
      case 'voto': {
        const undo = s.openVote && v.vote.n > 0 && <B cls="lieve" go={() => cmd({ c: 'unvote' })}>Annulla l’ultimo voto</B>;
        if (!who) return <Middle title="Avete votato tutti">{next('Scoprite il verdetto')}{undo}</Middle>;
        if (!s.openVote && !isOpen) return cover('Si vota in segreto.');
        const cs = g.vote.cands, name = nameOf(g, who);
        return <Choose key={turn} v={v} title={s.openVote ? `${name}, chi mandi al rogo?` : 'Chi mandi al rogo?'} text={`${cs ? 'Ballottaggio. ' : ''}Voti segnati: ${v.vote.n} su ${v.vote.of}.`} verb="Vota"
          cands={(cs || v.players.filter((p) => p.alive).map((p) => p.id)).filter((id) => id !== who || cs?.length === 1)}
          go={(to) => doAct(who)({ t: 'vote', to })} none={['Nessun rogo', () => doAct(who)({ t: 'vote', to: 'nessuno' })]}>{undo}</Choose>;
      }
      case 'verdetto': return (
        <Middle title="Il paese ha deciso"><News items={g.log.slice(g.vote.logAt)} />
          <ul class="chivota">{v.players.filter((p) => p.vote).map((p) => <li key={p.id}><b>{p.name}</b> {p.vote === 'nessuno' ? 'non voleva roghi' : `ha votato ${nameOf(g, p.vote)}`}</li>)}</ul>{next('Avanti')}</Middle>);
      case 'vendetta': { // chi è morto si svela comunque sparando: niente copertina
        const from = g.revenge[0], name = nameOf(g, from);
        return <Choose key={from} v={v} title={`${name}, hai un ultimo colpo`} text={`${g.log.at(-1).text} Chi porti con te?`} verb="Colpisci" cands={v.players.filter((p) => p.alive).map((p) => p.id)}
          go={(to) => doAct(from)({ t: 'shoot', to })} none={['Non sparare', () => doAct(from)({ t: 'shoot', to: null })]} />;
      }
      case 'fine': return <><Ending v={v} /><div class="comandi"><button class="primo grande" onClick={() => cmd({ c: 'lobby' })}>Nuova partita con lo stesso gruppo</button></div><section class="carta racconto"><h2>Il racconto</h2><Chronicle v={v} /></section></>;
    }
  };
  return (
    <>
      <Sky time={time} progress={left !== null && s.tDay ? 1 - left / s.tDay : 0.62}>
        <nav><button class="lieve" onClick={() => setLeave(true)}>Esci</button><button class="lieve" aria-pressed={voice} onClick={() => { setVoice(!voice); setV(!voice); }}>{voice ? 'Voce accesa' : 'Voce spenta'}</button></nav>
        <div class="fase"><h1>{title}</h1>{left !== null && <span class={'tempo' + (left <= 10 ? ' poco' : '')} role="timer">{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Tempo scaduto'}</span>}</div>
      </Sky>
      {leave && <div class="striscia"><span>La partita resta salvata su questo telefono.</span><button onClick={() => { location.hash = ''; }}>Esci</button>
        {g.phase !== 'lobby' && g.phase !== 'fine' && <button onClick={() => { cmd({ c: 'lobby' }); setLeave(false); }}>Annulla la partita</button>}<button class="lieve" onClick={() => setLeave(false)}>Resta</button></div>}
      {body()}
    </>
  );
}
