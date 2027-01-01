// Pezzi grafici condivisi: icone, case, cielo, finestre.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ICONS, FLAME } from './icons.js';
import { TEAMS } from './roles.js';

const raw = (body, cls, vb = 512) => <svg class={cls} viewBox={`0 0 ${vb} ${vb}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: body }} />;
export const Icon = ({ n, c = 'ico' }) => raw(ICONS[n] || ICONS.pastore, c);
export const Flame = () => raw(FLAME, 'ico');

// Facciate colorate come a Bosa, tetti di coppi, e ogni tanto un pinnettu da pastore.
const WALLS = ['#e8a13c', '#d9694f', '#5fa8a0', '#e9d3a0', '#c97b9a', '#7fa65a', '#6f8fc4', '#ead9c8'];
const TILES = ['#b4512f', '#9c4227', '#c4673b'];
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

// Ogni giocatore è una casa: finestre accese se è vivo, assi inchiodate se è morto.
export function House({ id, dead, off }) {
  const h = hash(id), kind = (h >>> 4) % 4, side = (h >>> 7) % 2;
  const wall = dead ? 'var(--muro-spento)' : WALLS[(h >>> 9) % 8], roof = dead ? '#5a4a48' : TILES[(h >>> 13) % 3];
  const lit = dead ? '#1f1a22' : off ? '#8d8790' : 'var(--lume)';
  const W = ({ x, y, w = 14, hh = 17 }) => (
    <g><rect x={x} y={y} width={w} height={hh} fill={lit} stroke="#3a2420" stroke-width="2.4" />
      {dead ? <path d={`M${x - 3} ${y + 3}l${w + 6} ${hh - 6}M${x - 3} ${y + hh - 3}l${w + 6} ${6 - hh}`} stroke="#7a604c" stroke-width="4" /> : <path d={`M${x + w / 2} ${y}v${hh}`} stroke="#3a2420" stroke-width="1.8" />}</g>);
  const coppi = (x, y, w) => <g fill="#0002">{Array.from({ length: Math.floor(w / 8) }, (_, i) => <path key={i} d={`M${x + i * 8} ${y}h4v7h-4z`} />)}</g>;
  return (
    <svg class="casa" viewBox="0 0 100 92" aria-hidden="true">
      <ellipse cx="50" cy="88" rx="45" ry="4" fill="#0003" />
      <g transform={side ? 'translate(100 0) scale(-1 1)' : undefined}>
        {kind === 0 && <><path d="M20 30h60v58H20z" fill={wall} /><path d="M14 32 22 20h56l8 12z" fill={roof} />{coppi(20, 24, 60)}<path d="M42 88V70a8 8 0 0 1 16 0v18z" fill="#5a3327" />{W({ x: 26, y: 40 })}{W({ x: 60, y: 40 })}{W({ x: 43, y: 40 })}{W({ x: 25, y: 66 })}{W({ x: 61, y: 66 })}</>}
        {kind === 1 && <><path d="M12 50h76v38H12z" fill={wall} /><path d="M6 52 16 36h68l10 16z" fill={roof} />{coppi(12, 41, 76)}<path d="M68 26h10v14H68z" fill="#8a6a55" /><path d="M22 88V69a10 10 0 0 1 20 0v19z" fill="#5a3327" />{W({ x: 50, y: 60 })}{W({ x: 69, y: 60 })}</>}
        {kind === 2 && <><path d="M48 46h38v42H48z" fill={wall} /><path d="M48 46h38v42H48z" fill="#0001" /><path d="M44 48 50 38h34l7 10z" fill={roof} />{coppi(52, 41, 32)}<path d="M14 24h36v64H14z" fill={wall} /><path d="M8 26 16 14h32l8 12z" fill={roof} />{coppi(17, 18, 32)}<path d="M23 88V71a8 8 0 0 1 17 0v17z" fill="#5a3327" />{W({ x: 25, y: 34 })}{W({ x: 60, y: 58 })}</>}
        {kind === 3 && <><path d="M18 60h64l-4 28H22z" fill={dead ? '#6d6668' : '#b9a88e'} /><path d="M20 68h60M21 77h58M34 60v8M54 60v8M70 68v9M44 68v9M30 77v11M66 77v11" stroke="#0003" stroke-width="2" /><path d="M50 6 10 63h80z" fill={dead ? '#5f5648' : '#a98544'} /><path d="M50 6 34 63M50 6v57M50 6l16 57M50 6 22 63M50 6l28 57" stroke="#0003" stroke-width="2" /><path d="M41 88V68h18v20z" fill={lit} stroke="#3a2420" stroke-width="2.4" />{dead && <path d="M38 71l24 14M38 85l24-14" stroke="#7a604c" stroke-width="4" />}</>}
      </g>
      {dead && <g fill="#d8d2cc" stroke="#3a2420" stroke-width="1.5"><path d="M4 91V75a8 8 0 0 1 16 0v16z" /><path d="M12 72v11M8 76h8" fill="none" stroke-width="2" /></g>}
    </svg>
  );
}

// Un nuraghe con le sue file di pietre.
const Nuraghe = ({ x, y, k = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}><path class="n1" d="M-34 0-24-62h48L34 0z" /><path class="n1" d="M-28-62h56v-7h-56z" /><path class="n1" d="M30 0 36-34h30L74 0z" />
    <path class="n2" d="M-32-12h64M-30-24h60M-28-36h56M-26-49h52M-14-12v12M14-12v12M-20-24v12M2-24v12M20-24v12M-12-36v12M12-36v12M-18-49v13M4-49v13M34-20h34M32-10h40" /><path class="n3" d="M-7 0v-15l7-6 7 6V0z" /></g>
);
const Sheep = ({ x, y }) => <g class="pecora" transform={`translate(${x} ${y})`}><path d="M-6 0v6M6 0v6M-3 1v6M9 0v5" /><ellipse cx="1" cy="-3" rx="11" ry="7" /><circle cx="13" cy="-7" r="4" /></g>;

// Cielo, mare e nuraghi. Sole e luna attraversano il cielo man mano che il tempo passa.
export function Sky({ time, progress = 0.3, children }) {
  const x = 48 + 44 * Math.min(1, Math.max(0, progress)), y = 58 - 40 * Math.sin((Math.PI * (x - 40)) / 60);
  return (
    <header class="cielo">
      <div class="astro" style={{ left: x + '%', top: y + '%' }} />
      {time === 'notte' && <svg class="stelle" aria-hidden="true" width="100%" height="100%">{Array.from({ length: 34 }, (_, i) => <circle key={i} cx={((i * 61.8) % 100) + '%'} cy={((i * 37.3) % 55) + '%'} r={i % 5 ? 1 : 1.8} />)}</svg>}
      <svg class="colline" viewBox="0 0 1200 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path class="mare" d="M-600 84h2400v80H-600z" /><path class="onde" d="M-100 96h70M60 104h90M240 94h60M420 100h80M600 93h50M760 101h90M960 95h60M1130 103h80" />
        <path class="c1" d="M-600 90C-300 60-60 92 120 74c90-9 160 6 230 24 120 30 260 6 380 8s210-44 330-38 260 40 740 10v90H-600z" />
        <Nuraghe x={742} y={114} k={1.05} /><Nuraghe x={1130} y={78} k={0.5} />
        <path class="c2" d="M-600 126c300-22 560 4 800-8s360-10 560 0 420 2 1040-14v60H-600z" />
        <Sheep x={560} y={120} /><Sheep x={596} y={124} /><Sheep x={866} y={122} /><Sheep x={505} y={126} />
      </svg>
      <div class="cielo-in">{children}</div>
      <svg class="tappeto" aria-hidden="true" width="100%" height="22"><defs><pattern id="pibiones" width="44" height="22" patternUnits="userSpaceOnUse"><path class="t0" d="M0 0h44v22H0z" /><path class="t1" d="M22 2l9 9-9 9-9-9zM0 2l9 9-9 9zM44 2l-9 9 9 9z" /><path class="t0" d="M22 7l4 4-4 4-4-4z" /><path class="t2" d="M9 1h4v3H9zM31 1h4v3h-4zM9 18h4v3H9zM31 18h4v3h-4z" /></pattern></defs><rect width="100%" height="22" fill="url(#pibiones)" /></svg>
    </header>
  );
}

export function useNow(ms = 500) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
  return Date.now();
}

// Non fa spegnere lo schermo durante la partita.
export function useAwake() {
  useEffect(() => {
    let lock; const wake = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* non supportato */ } };
    wake(); document.addEventListener('visibilitychange', wake);
    return () => { lock?.release?.(); document.removeEventListener('visibilitychange', wake); };
  }, []);
}
export const timeOf = (v) => (!v || v.phase === 'lobby' || v.phase === 'notte' || v.phase === 'ruoli' ? 'notte' : v.phase === 'giorno' || (v.phase === 'fine' && v.winner?.team !== 'lupi') ? 'giorno' : 'tramonto');

export function Dialog({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
      <div class="dlg"><div class="dlg-t"><h2>{title}</h2><button class="lieve" onClick={onClose}>Chiudi</button></div>{children}</div>
    </dialog>
  );
}

export function RoleInfo({ r }) {
  return (
    <div class={'info t-' + r.team}><Icon n={r.icon} /><div><h3>{r.name}</h3><p class="squadra">{TEAMS[r.team]}</p>
      <p>{r.desc}</p>{r.lore && <p class="leggenda">{r.lore}</p>}</div></div>
  );
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
