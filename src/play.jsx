// La partita: villaggio, mosse, cronaca, chat, pannello di chi conduce.
import { useEffect, useRef, useState } from 'preact/hooks';
import { POWERS, TEAMS } from './roles.js';
import { House, Icon, Flame, Dialog, RoleInfo, plural } from './ui.jsx';

export const PHASES = {
  ruoli: 'Scoprite chi siete', notte: 'Notte', giorno: 'Giorno', voto: 'Si vota', verdetto: 'Il verdetto', vendetta: 'Ultimo colpo', fine: 'Fine della partita',
};
const NEXT = { ruoli: 'Fai calare la notte', notte: 'Fai sorgere il sole', giorno: 'Apri il voto', voto: 'Chiudi il voto', verdetto: 'Vai avanti', vendetta: 'Salta il colpo' };
const nameOf = (v, id) => (id === 'nessuno' ? 'Nessun rogo' : v.players.find((p) => p.id === id)?.name || '?');
const roleOf = (v, id) => v.cast.find((r) => r.id === id);

/* ---------- Il mio ruolo ---------- */
export function RoleSheet({ v, notes = true }) {
  const r = roleOf(v, v.me.role);
  const kin = (x) => (r.pack ? x?.pack : r.passive.includes('massone') && x?.passive.includes('massone'));
  const mates = v.all ? [] : v.players.filter((p) => p.id !== v.me.id && kin(roleOf(v, p.role)));
  return (
    <><RoleInfo r={r} />
      {mates.length > 0 && <p>{r.pack ? 'Le altre cogas' : 'Gli altri mamuthones'}: <b>{mates.map((p) => p.name).join(', ')}</b>.</p>}
      {notes && <><h3>Taccuino</h3>
        {v.me.notes.length ? <ul class="note">{[...v.me.notes].reverse().map((n, i) => <li key={i} class={n.tone}><small>Notte {n.day}</small>{n.text}</li>)}</ul> : <p class="tenue">Qui trovi quello che scopri di notte.</p>}</>}</>
  );
}
export function MyRole({ v, onClose }) {
  const [show, set] = useState(false);
  return (
    <Dialog title="Il mio ruolo" onClose={onClose}>
      {!show ? <button class="retro" onClick={() => set(true)}><Icon n="occhio" /><span>Tocca per scoprire</span><small>Controlla che nessuno guardi il tuo schermo</small></button> : <>
        <RoleSheet v={v} />
        <button onClick={() => set(false)}>Copri</button></>}
    </Dialog>
  );
}

/* ---------- Villaggio ---------- */
export function Village({ v, cands, sel, onPick }) {
  const votes = {};
  for (const p of v.players) if (p.vote) (votes[p.vote] ||= []).push(p.name);
  return (
    <ul class={'villaggio' + (cands ? ' scelta' : '')}>{v.players.filter((p) => !p.out).map((p) => {
      const r = p.role && p.id !== v.me.id ? roleOf(v, p.role) : null, can = cands?.includes(p.id), on = sel.includes(p.id);
      const packs = v.players.filter((q) => q.pack && [].concat(q.pack).includes(p.id)).length, n = votes[p.id]?.length || 0;
      const inner = <><House id={p.id} dead={!p.alive} off={!p.on} />
        {(n > 0 || packs > 0) && <b class="voti" title={votes[p.id]?.join(', ')}>{n ? <Flame /> : <Icon n="coga" />}{n || packs}</b>}
        <span class="nome">{p.name}</span>
        <small>{r ? <span class={'r t-' + r.team}><Icon n={r.icon} />{r.name}</span> : p.id === v.me.id ? 'tu' : ''}{p.lover && <span class="r amore"><Icon n="cuore" /></span>}{p.muted && ' non vota'}{p.charmed && ' incantato'}{!p.on && ' scollegato'}{v.phase === 'voto' && p.voted && !v.settings.openVote && ' ha votato'}{p.act?.done && ' fatto'}</small></>;
      const cls = 'lotto' + (p.alive ? '' : ' morto') + (on ? ' preso' : '') + (cands && !can ? ' fuori' : '');
      return <li key={p.id} class={cls}>{can ? <button aria-pressed={on} onClick={() => onPick(p.id)}>{inner}</button> : inner}</li>;
    })}</ul>
  );
}

/* ---------- Mosse ---------- */
export const B = ({ on = true, go, children, cls = 'primo' }) => <button class={cls} disabled={!on} onClick={go}>{children}</button>;
// Restituisce cosa mostrare nel pannello e quali case si possono toccare.
export function useMove(v, act) {
  const [sel, setSel] = useState([]), [heal, setHeal] = useState(false), [again, setAgain] = useState(false);
  const me = v.me, r = me.role && roleOf(v, me.role);
  const slot = v.phase === 'notte' ? me.slots.find((s) => !s.done && s.mine == null) || me.slots.find((s) => !s.done) : null;
  const key = [v.gameN, v.phase, v.day, slot?.k, me.victims.length, v.vote?.round].join();
  useEffect(() => { setSel([]); setHeal(false); setAgain(false); }, [key]);
  const one = sel[0], n1 = one && nameOf(v, one);
  const toggle = (max) => (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(-max)));

  if (v.phase === 'notte' && me.alive && !me.out) {
    if (!slot) return { title: 'Fatto', text: 'Hai finito. Tieni il telefono in mano come gli altri e aspetta l’alba.' };
    const base = { cands: slot.targets, sel, pick: toggle(1) };
    if (slot.k === 'pack' && v.giro) { // niente pannello rosso: si vedrebbe da lontano
      const q = Math.min(me.quota, slot.targets.length);
      return { ...base, pick: toggle(q), title: q > 1 ? 'Vendicate Su Vitellu: attaccate due persone' : 'Chi attaccate stanotte?', text: 'Il simbolo della strega segna le scelte delle cogas già passate. Se non siete d’accordo vince la maggioranza, a parità decide la sorte.', buttons: <B on={sel.length === q} go={() => act({ t: 'pack', to: sel })}>{sel.length ? `Attacca ${sel.map((i) => nameOf(v, i)).join(' e ')}` : q > 1 ? 'Tocca due case' : 'Tocca una casa'}</B> };
    }
    if (slot.k === 'pack') return { ...base, tone: 'lupi', title: me.quota > 1 ? (me.victims.length ? `Dopo ${nameOf(v, me.victims[0])}, chi altro attaccate?` : 'Vendicate Su Vitellu: attaccate due persone') : 'Chi attaccate stanotte?', text: slot.mine ? `Hai scelto ${nameOf(v, slot.mine)}. Dovete scegliere tutte la stessa persona.` : 'Le case con la strega in volo sono le scelte delle altre cogas.', buttons: <B on={one && one !== slot.mine} go={() => act({ t: 'pack', to: one })}>{n1 ? `Attacca ${n1}` : 'Tocca una casa'}</B> };
    if (slot.k === 'suspect') return { ...base, title: 'Chi ti sembra una coga?', text: v.quiet && r.pack ? 'Stanotte non si attacca: riconosci le altre cogas e segna un nome per non dare nell’occhio.' : 'Stanotte non hai poteri da usare. Segna un sospetto: a fine partita vedrete chi ha più fiuto.', buttons: <B on={!!one} go={() => act({ t: 'suspect', to: one })}>{n1 ? `Sospetta di ${n1}` : 'Tocca una casa'}</B> };
    const P = POWERS[r.power];
    if (r.power === 'pozioni' && v.giro) return { cands: me.poison ? slot.targets : [], sel, pick: toggle(1), title: 'Vuoi usare i tuoi rimedi?',
      text: `${me.heal ? 'Il filu ’e ferru salva chiunque venga attaccato stanotte, ma saprai chi era solo all’alba. Se nessuno viene attaccato, ti resta.' : 'Il filu ’e ferru l’hai già usato.'} ${me.poison ? 'Tocca una casa se vuoi usare l’erba sardonica.' : 'L’erba sardonica l’hai già usata.'}`,
      buttons: <>{me.heal && <label class="spunta"><input type="checkbox" checked={heal} onChange={(e) => setHeal(e.target.checked)} />Salva chi viene attaccato</label>}<B go={() => act({ t: 'power', to: { heal, poison: one || null } })}>{n1 ? `Avvelena ${n1}${heal ? ' e salva chi viene attaccato' : ''}` : heal ? 'Usa il filu ’e ferru' : 'Non usare rimedi'}</B></> };
    if (r.power === 'pozioni') {
      if (!v.locked) return { title: 'I rimedi sono pronti', text: 'Le cogas stanno ancora scegliendo. Tra poco saprai chi hanno attaccato.' };
      const vic = me.victims.map((i) => (i === me.id ? 'te' : nameOf(v, i))).join(' e ');
      return { cands: me.poison ? slot.targets : [], sel, pick: toggle(1), title: vic ? `Le cogas hanno attaccato ${vic}` : me.heal ? 'Stanotte le cogas non hanno attaccato nessuno' : 'Hai già usato il filu ’e ferru',
        text: me.poison ? 'Tocca una casa se vuoi usare anche l’erba sardonica.' : 'L’erba sardonica l’hai già usata.',
        buttons: <>{vic && me.heal && <label class="spunta"><input type="checkbox" checked={heal} onChange={(e) => setHeal(e.target.checked)} />Salva {vic}</label>}<B go={() => act({ t: 'power', to: { heal, poison: one || null } })}>{n1 ? `Avvelena ${n1}${heal ? ` e salva ${vic}` : ''}` : heal ? `Salva ${vic}` : 'Non usare rimedi'}</B></> };
    }
    if (P.aimless) return { title: P.ask, text: P.hint, buttons: <><B go={() => act({ t: 'power', to: r.power })}>{P.aimless}</B><B cls="" go={() => act({ t: 'power', to: 'passo' })}>{P.no}</B></> };
    const want = P.two ? Math.min(2, slot.targets.length) : 1, two = !!P.two;
    return { ...base, pick: toggle(want), title: P.ask, text: r.uses ? `Puoi usare questo potere ${r.uses === 1 ? 'una volta sola' : r.uses + ' volte in tutta la partita'}.` : ['scruta', 'identifica', 'pedina', 'esuma'].includes(r.power) ? 'Il risultato arriva all’alba, nel tuo taccuino.' : 'Puoi usare questo potere ogni notte.',
      buttons: <><B on={sel.length === want} go={() => act({ t: 'power', to: two ? sel : one })}>{sel.length ? `${P.verb}: ${sel.map((i) => nameOf(v, i)).join(' e ')}` : want > 1 ? 'Tocca due case' : 'Tocca una casa'}</B>{!P.must && <B cls="lieve" go={() => act({ t: 'power', to: 'passo' })}>Stanotte passo</B>}</> };
  }
  if (v.phase === 'voto' && me.alive && !me.out) {
    if (me.muted) return { title: 'Oggi non puoi votare', text: 'Qualcuno, stanotte, ti ha tolto la voce.' };
    const mine = v.players.find((p) => p.id === me.id), my = mine.vote, cands = (v.vote.cands || v.players.filter((p) => p.alive && !p.out).map((p) => p.id)).filter((i) => i !== me.id || v.vote.cands?.length === 1);
    if (mine.voted && !again) return { title: my ? `Hai votato: ${nameOf(v, my)}` : 'Hai votato', text: `Voti arrivati: ${v.vote.n} su ${v.vote.of}.`, buttons: <B cls="" go={() => setAgain(true)}>Cambia voto</B> };
    const vote = (to) => { act({ t: 'vote', to }); setAgain(false); setSel([]); };
    return { cands, sel, pick: toggle(1), title: v.vote.round > 1 ? 'Ballottaggio: chi va al rogo?' : 'Chi va al rogo?', text: `Voti arrivati: ${v.vote.n} su ${v.vote.of}.`, buttons: <><B on={!!one} go={() => vote(one)}>{n1 ? `Vota ${n1}` : 'Tocca una casa'}</B><B cls="" go={() => vote('nessuno')}>Nessun rogo</B></> };
  }
  if (v.phase === 'vendetta') {
    if (v.shooter !== me.id) return { title: `${nameOf(v, v.shooter)} ha un ultimo colpo`, text: 'Sta scegliendo chi portare con sé.' };
    return { cands: v.players.filter((p) => p.alive && !p.out).map((p) => p.id), sel, pick: toggle(1), title: 'Sei morto. Chi porti con te?', text: 'Hai un solo colpo.', buttons: <><B on={!!one} go={() => act({ t: 'shoot', to: one })}>{n1 ? `Colpisci ${n1}` : 'Tocca una casa'}</B><B cls="" go={() => act({ t: 'shoot', to: null })}>Non sparare</B></> };
  }
  if (v.phase === 'giorno' && me.alive && !me.out) {
    const al = v.players.filter((p) => p.alive && !p.out);
    return { title: 'Discutete: chi è la coga?', text: v.settings.narrator ? 'Il narratore aprirà il voto.' : `Pronti a votare: ${al.filter((p) => p.ready).length} su ${al.length}. Si vota quando lo è più della metà.`, buttons: !v.settings.narrator && <B cls={me.ready ? '' : 'primo'} go={() => act({ t: 'ready', on: !me.ready })}>{me.ready ? 'Aspetta, voglio parlare ancora' : 'Eja, votiamo'}</B> };
  }
  return null;
}

function Panel({ v, move, act, openRole }) {
  const me = v.me, last = v.log.at(-1);
  if (v.phase === 'fine') return <Ending v={v} />;
  if (v.phase === 'ruoli' && !me.out) {
    const ps = v.players.filter((p) => !p.out);
    return <section class="mossa"><h2>Hai ricevuto un ruolo segreto</h2><p>Guardalo senza farti vedere. Pronti: {ps.filter((p) => p.ready).length} su {ps.length}.</p>
      <div class="bottoni"><button class={me.ready ? '' : 'primo'} onClick={openRole}>Guarda il mio ruolo</button><button class={me.ready ? '' : 'primo'} disabled={me.ready} onClick={() => act({ t: 'ready', on: true })}>{me.ready ? 'Aspettiamo gli altri' : 'Sono pronto'}</button></div></section>;
  }
  if (v.phase === 'verdetto') {
    const vs = v.players.filter((p) => p.vote);
    return <section class="mossa"><h2>{last?.text}</h2><ul class="chivota">{vs.map((p) => <li key={p.id}><b>{p.name}</b> {p.vote === 'nessuno' ? 'non voleva roghi' : `ha votato ${nameOf(v, p.vote)}`}</li>)}</ul></section>;
  }
  if (v.isNarrator) return <section class="mossa"><h2>{v.done ? 'Hanno fatto tutti' : { ruoli: 'Stanno guardando il ruolo', notte: 'Il paese dorme', giorno: 'Il paese discute', voto: `Voti arrivati: ${v.vote?.n} su ${v.vote?.of}`, vendetta: `${nameOf(v, v.shooter)} sceglie chi colpire` }[v.phase]}</h2><p>{last?.text}</p></section>;
  if (me.out) return <section class="mossa"><h2>Stai guardando la partita</h2><p>È già iniziata: giocherai dalla prossima.</p></section>;
  if (!me.alive && v.shooter !== me.id) return <section class="mossa"><h2>Sei morto</h2><p>{v.settings.deadSee ? 'Ora vedi tutti i ruoli. Non dire niente ai vivi.' : 'Guarda come va a finire, in silenzio.'} {last?.text}</p></section>;
  if (!move) return null;
  return <section class={'mossa ' + (move.tone || '')}><h2>{move.title}</h2><p>{move.text}</p>{move.buttons && <div class="bottoni">{move.buttons}</div>}</section>;
}

export function Ending({ v }) {
  const w = v.winner, won = w.ids.includes(v.me.id);
  const best = [...(v.sus || [])].filter((x) => x.s[0]).sort((a, b) => b.s[0] / b.s[1] - a.s[0] / a.s[1] || b.s[0] - a.s[0])[0];
  return (
    <section class="mossa finale"><h2>{{ villaggio: 'Vince il paese', lupi: 'Vincono le cogas', amanti: 'Vincono gli sposi', solo: `Vince ${w.ids.map((i) => nameOf(v, i)).join(', ')}`, nessuno: 'Nessun vincitore' }[w.team]}</h2>
      <p>{v.me.out ? '' : won ? 'Hai vinto.' : 'Hai perso.'} {best && `Il miglior fiuto è di ${nameOf(v, best.id)}: ${plural(best.s[0], 'sospetto giusto', 'sospetti giusti')} su ${best.s[1]}.`}</p>
      <ul class="svelati">{v.players.filter((p) => p.role).map((p) => { const r = roleOf(v, p.role); return <li key={p.id} class={'t-' + r.team + (w.ids.includes(p.id) ? ' vince' : '')}><Icon n={r.icon} /><b>{p.name}</b><span>{r.name}</span></li>; })}</ul>
    </section>
  );
}

/* ---------- Colonna laterale ---------- */
export function Chronicle({ v }) {
  const items = v.phase === 'fine' && v.secret.length ? null : v.log;
  if (items) return <ol class="cronaca">{[...items].reverse().map((l, i) => <li key={items.length - i} class={l.tone}>{l.text}</li>)}</ol>;
  const days = [...new Set([...v.log, ...v.secret].map((l) => l.day))];
  return <div class="cronaca">{days.map((d) => <div key={d}><h3>Giorno {d}</h3><ol>{v.secret.filter((s) => s.day === d && !/finisce al rogo/.test(s.text)).map((l, i) => <li key={'s' + i} class="segreto">{l.text}</li>)}{v.log.filter((l) => l.day === d).map((l, i) => <li key={i} class={l.tone}>{l.text}</li>)}</ol></div>)}</div>;
}

const CH = { villaggio: 'A tutto il paese', lupi: 'Solo alle cogas', morti: 'Solo ai morti' };
export function Chat({ v, act }) {
  const [t, set] = useState(''), end = useRef(), w = v.me.write;
  useEffect(() => { const b = end.current; b.scrollTop = b.scrollHeight; }, [v.chat.at(-1)?.n]);
  const send = (e) => { e.preventDefault(); if (t.trim()) { act({ t: 'chat', text: t }); set(''); } };
  return (
    <div class="chat"><ul ref={end}>{v.chat.length ? v.chat.map((m) => <li key={m.n} class={'ch-' + m.ch + (m.by === v.me.id ? ' mio' : '')}><b>{m.name}</b>{m.ch !== 'villaggio' && <small> {m.ch === 'lupi' ? 'cogas' : m.ch}</small>}<span>{m.text}</span></li>) : <li class="vuoto">Ancora nessun messaggio.</li>}</ul>
      {w ? <form onSubmit={send}><input aria-label={CH[w]} placeholder={CH[w] + '…'} maxLength="300" value={t} onInput={(e) => set(e.target.value)} /><button class="primo">Invia</button></form> : <p class="tenue">Di notte il paese tace.</p>}</div>
  );
}

export function Manage({ v, cmd }) {
  const [say, set] = useState(''), [ask, setAsk] = useState(null), nar = v.isNarrator;
  const what = (p) => {
    const a = p.act; if (!a) return null;
    const pw = a.power, out = [];
    if (p.pack) out.push(`attacca ${nameOf(v, p.pack)}`);
    if (Array.isArray(pw)) out.push(pw.map((i) => nameOf(v, i)).join(' + ')); else if (pw && typeof pw === 'object') out.push([pw.heal && 'salva', pw.poison && `avvelena ${nameOf(v, pw.poison)}`].filter(Boolean).join(', ') || 'nessun rimedio'); else if (pw) out.push(pw === 'passo' ? 'passa' : pw === 'spia' ? 'spia le cogas' : pw === 'contagia' ? 'contagia la vittima' : nameOf(v, pw));
    return out.join('; ') || (a.done ? 'ha finito' : 'deve ancora agire');
  };
  return (
    <div class="gestione">
      {nar && v.phase !== 'fine' && <form onSubmit={(e) => { e.preventDefault(); if (say.trim()) { cmd({ c: 'say', text: say }); set(''); } }}><input aria-label="Annuncio" placeholder="Annuncia qualcosa a tutti" value={say} maxLength="300" onInput={(e) => set(e.target.value)} /><button>Annuncia</button></form>}
      {nar && v.me.victims.length > 0 && <p class="avviso">Le cogas hanno scelto {v.me.victims.map((i) => nameOf(v, i)).join(' e ')}.</p>}
      <ul>{v.players.filter((p) => !p.out || v.isHost).map((p) => { const r = nar && p.role && roleOf(v, p.role); return (
        <li key={p.id} class={p.alive ? '' : 'morto'}><div><b>{p.name}</b>{r && <span class={'r t-' + r.team}><Icon n={r.icon} />{r.name}</span>}<small>{p.out ? 'non gioca' : !p.alive ? 'morto' : what(p) || (p.on ? '' : 'scollegato')}</small></div>
          {ask === p.id ? <span class="bottoni"><button class="rischio" onClick={() => { cmd({ c: 'kick', id: p.id }); setAsk(null); }}>Togli davvero</button><button class="lieve" onClick={() => setAsk(null)}>Annulla</button></span> : <span class="bottoni">
            {nar && !p.out && v.phase !== 'fine' && <button class="lieve" onClick={() => cmd({ c: p.alive ? 'kill' : 'revive', id: p.id })}>{p.alive ? 'Elimina' : 'Riporta in vita'}</button>}
            {v.isHost && p.id !== v.me.id && <button class="lieve" onClick={() => setAsk(p.id)}>Togli</button>}</span>}</li>); })}</ul>
    </div>
  );
}

export const CastList = ({ v }) => <div class="elenco">{v.cast.filter((r) => v.deck[r.id]).map((r) => <div key={r.id}><RoleInfo r={{ ...r, name: v.deck[r.id] > 1 ? `${r.name} × ${v.deck[r.id]}` : r.name }} /></div>)}</div>;

export function Play({ v, act, cmd, openRole }) {
  const move = useMove(v, act), [tab, setTab] = useState('cronaca');
  const chat = v.settings.place === 'remoto', seen = useRef(v.chat.at(-1)?.n || 0), lastN = v.chat.at(-1)?.n || 0;
  if (tab === 'chat') seen.current = lastN;
  const boss = v.isHost || v.isNarrator, tabs = [['cronaca', 'Cronaca'], chat && ['chat', 'Chat'], boss && ['gestione', 'Conduci'], ['ruoli', 'Ruoli']].filter(Boolean);
  return (
    <main class="partita">
      <div class="scena">
        <Panel v={v} move={move} act={act} openRole={openRole} />
        {v.phase !== 'fine' && <Village v={v} cands={move?.cands} sel={move?.sel || []} onPick={move?.pick} />}
        {boss && v.phase !== 'fine' && <div class="comandi"><button class={v.isNarrator ? 'primo' : ''} onClick={() => cmd({ c: 'advance' })}>{NEXT[v.phase]}</button>{v.deadline && <button onClick={() => cmd({ c: 'more' })}>Un minuto in più</button>}{!v.isNarrator && <small>Di solito va avanti da solo: usalo se qualcuno si è bloccato.</small>}</div>}
        {v.phase === 'fine' && (v.isHost ? <div class="comandi"><button class="primo grande" onClick={() => cmd({ c: 'lobby' })}>Nuova partita con lo stesso gruppo</button></div> : <p class="comandi">Chi ha creato il villaggio può far partire un’altra partita.</p>)}
      </div>
      <aside class="carta">
        <div class="schede" role="tablist">{tabs.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}{k === 'chat' && lastN > seen.current && <i aria-label="nuovi messaggi" />}</button>)}</div>
        {tab === 'cronaca' && <Chronicle v={v} />}{tab === 'chat' && <Chat v={v} act={act} />}{tab === 'gestione' && <Manage v={v} cmd={cmd} />}
        {tab === 'ruoli' && <CastList v={v} />}
      </aside>
    </main>
  );
}
