import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import '@fontsource/almendra/latin-700.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './style.css';
import { createRoom, enter, store } from './net.js';
import { ROLES, GROUPS } from './roles.js';
import { Sky, House, RoleInfo, useNow } from './ui.jsx';
import { Lobby } from './lobby.jsx';
import { Play, MyRole, Chat, PHASES } from './play.jsx';
import { setVoice, voiceOn, speak, moo } from './voice.js';

const codeOf = () => decodeURIComponent(location.hash.slice(1)).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
const savedName = () => store.get('lif:nome') || '';
const setTime = (t) => { document.documentElement.dataset.time = t; };

function Home() {
  const [name, setName] = useState(savedName), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => setTime('notte'), []);
  const create = async (e) => {
    e.preventDefault(); if (!name.trim() || busy) return;
    if (!globalThis.crypto?.subtle) return setErr('Per giocare apri il sito con https:// oppure da localhost.');
    setBusy(true); store.set('lif:nome', name.trim()); location.hash = await createRoom(name);
  };
  return (
    <>
      <Sky time="notte" progress={0.72}><div class="titolone"><h1>Sardegna in Fabula</h1><p>Di notte le cogas escono a caccia. Di giorno il paese cerca di smascherarle.</p></div></Sky>
      <main class="casa-base">
        <form class="carta" onSubmit={create}><h2>Crea un villaggio</h2><p class="tenue">Tu ospiti la partita, gli amici entrano con un link.</p>
          <label>Il tuo nome<input id="nome" required maxLength="16" autocomplete="nickname" value={name} onInput={(e) => setName(e.target.value)} /></label>{err && <p class="avviso">{err}</p>}
          <button class="primo grande" disabled={busy}>Crea il villaggio</button></form>
        <form class="carta" onSubmit={(e) => { e.preventDefault(); if (name.trim()) store.set('lif:nome', name.trim()); if (code.length === 6) location.hash = code; }}><h2>Entra con un codice</h2><p class="tenue">Sono le sei lettere che vede chi ha creato il villaggio.</p>
          <label>Codice<input id="codice" class="cod" required minLength="6" maxLength="6" autocapitalize="characters" autocomplete="off" spellcheck={false} value={code} onInput={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} /></label><button class="grande">Entra</button></form>
        <section class="regole"><h2>Come si gioca</h2>
          <div class="passi-gioco"><div><h3>Ognuno riceve un ruolo segreto</h3><p>Lo vedi solo tu, sul tuo telefono. Quasi tutti sono dalla parte del paese, qualcuno è una coga: una strega vampiro della tradizione sarda.</p></div><div><h3>Di notte si agisce in silenzio</h3><p>Le cogas si accordano su chi attaccare, gli altri usano i loro poteri. Anche chi non ne ha tocca lo schermo, così nessuno si tradisce.</p></div><div><h3>Di giorno si discute e si vota</h3><p>Chi prende più voti finisce al rogo. Il paese vince quando non ci sono più cogas, le cogas vincono quando sono tante quanti gli altri.</p></div></div>
          <h2>I ruoli e le loro leggende</h2>{Object.entries(GROUPS).map(([k, t]) => <div key={k}><h3 class="gruppo">{t}</h3><div class="griglia">{ROLES.filter((r) => r.group === k).map((r) => <RoleInfo key={r.id} r={r} />)}</div></div>)}
          <p class="tenue">Icone di game-icons.net, licenza CC BY 3.0.</p></section>
      </main>
    </>
  );
}

function Join({ st, net, code }) {
  const [name, setName] = useState(savedName), [sent, setSent] = useState(false);
  useEffect(() => { if (st.err) setSent(false); }, [st]);
  return (
    <main class="casa-base una"><form class="carta" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; store.set('lif:nome', name.trim()); setSent(true); net.join(name); }}>
      <h2>Entra nel villaggio {code}</h2><label>Il tuo nome<input id="nome-entra" required maxLength="16" autocomplete="nickname" value={name} onInput={(e) => setName(e.target.value)} /></label>
      {st.err && <p class="avviso">{st.err}</p>}<button class="primo grande" disabled={sent}>{sent ? 'Sto entrando' : 'Entra'}</button></form></main>
  );
}

function Room({ code }) {
  const [st, set] = useState({ status: 'connessione', view: null }), net = useRef(null), [role, setRole] = useState(false), [voice, setV] = useState(voiceOn()), [leave, setLeave] = useState(false);
  const now = useNow(500), v = st.view, spoken = useRef(null), notes = useRef(0);
  useEffect(() => {
    let dead = false;
    enter(code, (s) => !dead && set(s)).then((n) => { if (dead) n.stop(); else net.current = n; });
    let lock; const wake = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* non supportato */ } };
    wake(); document.addEventListener('visibilitychange', wake);
    return () => { dead = true; net.current?.stop(); net.current = null; lock?.release?.(); document.removeEventListener('visibilitychange', wake); };
  }, [code]);

  const time = !v || v.phase === 'lobby' || v.phase === 'notte' || v.phase === 'ruoli' ? 'notte' : v.phase === 'giorno' || (v.phase === 'fine' && v.winner?.team !== 'lupi') ? 'giorno' : 'tramonto';
  useEffect(() => setTime(time), [time]);
  useEffect(() => { // voce narrante: legge le novità
    if (!v || v.phase === 'lobby') { spoken.current = null; return; }
    const mark = v.gameN + ':' + v.log.length + ':' + v.phase + ':' + (v.vote?.round || 0), old = spoken.current;
    if (old?.mark === mark) return;
    spoken.current = { mark, n: v.log.length, phase: v.phase, g: v.gameN };
    if (!old || old.g !== v.gameN) { if (v.phase === 'ruoli') speak('Guardate il vostro ruolo, senza farvi vedere.'); return; }
    if (v.phase === 'notte' && old.phase !== 'notte') moo();
    for (const l of v.log.slice(Math.min(old.n, v.log.length))) speak(l.text);
    if (v.phase !== old.phase) speak({ notte: 'Prendete tutti il telefono e fate la vostra mossa.', giorno: 'Discutete.', voto: 'È ora di votare. Chi va al rogo?', vendetta: 'Resta un ultimo colpo.' }[v.phase] || '');
  });

  const left = v?.deadline ? Math.max(0, Math.ceil((v.deadline - now - (st.offset || 0)) / 1000)) : null;
  const total = v && { notte: v.settings.tNight, giorno: v.settings.tDay, voto: v.settings.tVote }[v.phase];
  const nNotes = v?.me.notes?.length || 0, fresh = nNotes > notes.current;
  if (v?.phase === 'lobby') notes.current = 0;
  const openRole = () => { notes.current = nNotes; setRole(true); };
  const act = (a) => net.current?.act(a), cmd = (c) => net.current?.cmd(c);
  const title = !v || v.phase === 'lobby' ? `Villaggio ${code}` : v.phase === 'notte' || v.phase === 'giorno' ? `${PHASES[v.phase]} ${v.day}` : PHASES[v.phase];
  const msg = { connessione: v ? 'Connessione persa, riprovo.' : null, ospite: 'Chi ospita la partita si è scollegato. Appena riapre il sito si riprende da qui.' }[st.status];
  return (
    <>
      <Sky time={time} progress={left !== null && total ? 1 - left / total : 0.62}>
        <nav><button class="lieve" onClick={() => setLeave(true)}>Esci</button>{v && v.phase !== 'lobby' && <span class="cod-mini">{code}</span>}<button class="lieve" aria-pressed={voice} onClick={() => { setVoice(!voice); setV(!voice); }}>{voice ? 'Voce accesa' : 'Voce spenta'}</button></nav>
        <div class="fase"><h1>{title}</h1>{left !== null && <span class={'tempo' + (left <= 10 && total ? ' poco' : '')} role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}</div>
      </Sky>
      {msg && <p class="striscia" role="status">{msg}</p>}
      {leave && <div class="striscia"><span>{net.current?.host ? 'Se esci la partita si ferma finché non riapri questo link.' : 'Puoi rientrare con lo stesso link da questo browser.'}</span><button onClick={() => { location.hash = ''; }}>Esci davvero</button><button class="lieve" onClick={() => setLeave(false)}>Resta</button></div>}
      {v?.phase === 'lobby' && <><Lobby v={v} cmd={cmd} />{v.settings.place === 'remoto' && <section class="carta chat-attesa"><h2>Chat</h2><Chat v={v} act={act} /></section>}</>}
      {v && v.phase !== 'lobby' && <Play v={v} act={act} cmd={cmd} openRole={openRole} />}
      {v?.me.role && v.phase !== 'fine' && v.phase !== 'ruoli' && <button class="mio-ruolo" onClick={openRole}>{fresh ? 'Il mio ruolo: hai scoperto qualcosa' : 'Il mio ruolo'}</button>}
      {role && v?.me.role && <MyRole v={v} onClose={() => setRole(false)} />}
      {!v && (st.joined === false ? <Join st={st} net={net.current} code={code} /> : <main class="casa-base una"><section class="carta attendi">{st.status === 'insicuro' ? <><h2>Serve una pagina sicura</h2><p>Apri il sito con https:// oppure da localhost.</p></> : st.status === 'nessuno' ? <><House id="vuota" dead /><h2>Qui non risponde nessuno</h2><p>Controlla il codice, oppure chiedi a chi ha creato il villaggio di tenere aperta la pagina. Continuo a cercare.</p><button onClick={() => { location.hash = ''; }}>Torna all’inizio</button></> : <><House id="vuota" /><h2>Cerco il villaggio {code}</h2><p>Ci vuole qualche secondo.</p></>}</section></main>)}
    </>
  );
}

function App() {
  const [code, set] = useState(codeOf);
  useEffect(() => { const f = () => { set(codeOf()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return code.length === 6 ? <Room key={code} code={code} /> : <Home />;
}
render(<App />, document.getElementById('app'));
