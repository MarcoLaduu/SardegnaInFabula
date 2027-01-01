// Sala d'attesa: inviti, giocatori, mazzo dei ruoli e regole.
import { useState } from 'preact/hooks';
import { renderSVG } from 'uqr';
import { ROLES, GROUPS } from './roles.js';
import { House, Icon, Dialog, RoleInfo, plural } from './ui.jsx';

const inviteUrl = (code) => location.href.split('#')[0] + '#' + code;

export function Invite({ code }) {
  const [done, setDone] = useState(false), url = inviteUrl(code);
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname);
  const share = async () => {
    try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: 'Sardegna in Fabula', text: `Entra nel villaggio ${code}`, url }); } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2500); } catch { getSelection().selectAllChildren(document.getElementById('link')); }
  };
  return (
    <section class="invito carta">
      <div class="qr" role="img" aria-label="Codice QR per entrare" dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 1 }) }} />
      <div><h2>Invita gli amici</h2><p class="codice">{code}</p><p id="link" class="tenue link">{url}</p>
        <button class="primo" onClick={share}>{done ? 'Link copiato' : 'Condividi il link'}</button>
        {local && <p class="tenue">Stai provando il gioco sul tuo computer: gli amici potranno entrare quando il sito sarà online.</p>}</div>
    </section>
  );
}

const Row = ({ label, hint, children }) => <label class="riga"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
const secs = [[0, 'Senza limite'], [30, '30 secondi'], [45, '45 secondi'], [60, '1 minuto'], [90, '1 minuto e mezzo'], [120, '2 minuti'], [180, '3 minuti'], [240, '4 minuti'], [300, '5 minuti'], [480, '8 minuti'], [600, '10 minuti']];

const Time = ({ x, k, label }) => <Row label={label}><select disabled={x.dis} value={x.s[k]} onChange={(e) => x.set(k, +e.target.value)}>{secs.map(([n, t]) => <option value={n}>{t}</option>)}</select></Row>;
const Check = ({ x, k, label, hint }) => <Row label={label} hint={hint}><input type="checkbox" role="switch" disabled={x.dis} checked={x.s[k]} onChange={(e) => x.set(k, e.target.checked)} /></Row>;

export function Rules({ v, cmd }) {
  const s = v.settings, set = (k, val) => cmd({ c: 'set', k, v: val }), dis = !v.isHost, x = { s, set, dis };
  const nar = v.players.find((p) => p.id === s.narrator);
  if (v.giro) return (
    <section class="carta"><h2>Come giocate</h2>
      <Time x={x} k="tDay" label="Durata della discussione" />
      <Check x={x} k="quietFirst" label="Prima notte tranquilla" hint="Nessuno muore prima di aver parlato" />
      <Check x={x} k="openVote" label="Voto ad alta voce" hint={s.openVote ? 'Ognuno dice il suo voto e uno di voi lo segna' : 'Si vota in segreto passandosi il telefono'} />
      <Check x={x} k="reveal" label="Svela il ruolo di chi muore" />
    </section>
  );
  return (
    <section class="carta"><h2>Come giocate</h2>
      <Row label="Dove siete" hint={s.place === 'stanza' ? 'Si discute a voce: la chat è spenta' : 'La chat è accesa'}><select disabled={dis} value={s.place} onChange={(e) => set('place', e.target.value)}><option value="remoto">A distanza</option><option value="stanza">Nella stessa stanza</option></select></Row>
      <Row label="Narratore" hint={nar ? `${nar.name} conduce e non gioca` : 'Il sito gestisce tutto, giocate tutti'}><select disabled={dis} value={s.narrator || ''} onChange={(e) => set('narrator', e.target.value || null)}><option value="">Automatico</option>{v.players.filter((p) => !p.bot).map((p) => <option value={p.id}>{p.name}</option>)}</select></Row>
      {!nar && <><Time x={x} k="tNight" label="Durata della notte" /><Time x={x} k="tDay" label="Durata della discussione" /><Time x={x} k="tVote" label="Durata del voto" /></>}
      <Check x={x} k="quietFirst" label="Prima notte tranquilla" hint="Nessuno muore prima di aver parlato" />
      <Check x={x} k="openVote" label="Voti in diretta" hint="Si vede subito chi vota chi" />
      <Check x={x} k="reveal" label="Svela il ruolo di chi muore" />
      <Check x={x} k="deadSee" label="I morti vedono tutti i ruoli" />
    </section>
  );
}

export function Deck({ v, cmd }) {
  const [info, setInfo] = useState(null);
  const n = v.players.filter((p) => p.id !== v.settings.narrator).length;
  const size = Object.values(v.deck).reduce((a, b) => a + b, 0);
  return (
    <section class="carta mazzo"><div class="testa"><h2>Ruoli in gioco</h2><p class={size === Math.max(5, n) ? 'tenue' : 'avviso'}>{plural(size, 'ruolo', 'ruoli')} per {plural(n, 'giocatore', 'giocatori')}</p></div>
      {v.isHost && (v.autoDeck ? <p class="tenue">Il mazzo si adatta da solo a quanti siete. Cambia un numero per sceglierlo tu.</p> : <button class="lieve" onClick={() => cmd({ c: 'auto' })}>Torna al mazzo consigliato</button>)}
      {Object.entries(GROUPS).map(([gr, title]) => {
        const list = ROLES.filter((r) => r.group === gr && (v.isHost || v.deck[r.id]));
        if (!list.length) return null;
        return <div key={gr}><h3 class="gruppo">{title}</h3><ul class="ruoli">{list.map((r) => {
          const c = v.deck[r.id] || 0;
          return <li key={r.id} class={(c ? 'dentro ' : '') + 't-' + r.team}><button class="nome" onClick={() => setInfo(r)}><Icon n={r.icon} /><span>{r.name}</span></button>
            {v.isHost ? <span class="passi"><button aria-label={`Togli ${r.name}`} disabled={!c} onClick={() => cmd({ c: 'deck', id: r.id, n: c - 1 })}>−</button><b>{c}</b><button aria-label={`Aggiungi ${r.name}`} onClick={() => cmd({ c: 'deck', id: r.id, n: c + 1 })}>+</button></span> : <b class="quanti">{c}</b>}</li>;
        })}</ul></div>;
      })}
      {info && <Dialog title="Ruolo" onClose={() => setInfo(null)}><RoleInfo r={info} /></Dialog>}
    </section>
  );
}

export function Lobby({ v, cmd }) {
  return (
    <main class="attesa">
      <div class="colonna">
        <Invite code={v.room} />
        <section class="carta"><div class="testa"><h2>In paese</h2><p class="tenue">{plural(v.players.length, 'persona', 'persone')}</p></div>
          <ul class="villaggio piccolo">{v.players.map((p) => <li key={p.id} class={'lotto' + (p.on ? '' : ' via')}><House id={p.id} off={!p.on} /><span class="nome">{p.name}</span>
            <small>{p.id === v.settings.narrator ? 'narratore' : p.bot ? 'bot' : p.id === v.me.id ? 'tu' : p.on ? '' : 'scollegato'}</small>
            {v.isHost && p.id !== v.me.id && <button class="lieve" onClick={() => cmd({ c: 'kick', id: p.id })} aria-label={`Togli ${p.name}`}>Togli</button>}</li>)}</ul>
          {v.isHost && <button onClick={() => cmd({ c: 'bot' })}>Aggiungi un giocatore finto</button>}
        </section>
      </div>
      <div class="colonna"><Deck v={v} cmd={cmd} /></div>
      <div class="colonna"><Rules v={v} cmd={cmd} /></div>
      <div class="piede">{v.isHost ? <>{v.problem && <p>{v.problem}</p>}<button class="primo grande" disabled={!!v.problem} onClick={() => cmd({ c: 'start' })}>Ajò, si comincia</button></> : <p>Aspettate che chi ha creato il villaggio faccia iniziare la partita.</p>}</div>
    </main>
  );
}
