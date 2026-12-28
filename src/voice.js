// Voce narrante (sintesi vocale del dispositivo) e i tre muggiti de su Erchitu.
let on = false, ctx = null;
export const voiceOn = () => on;
export function setVoice(v) {
  on = v;
  if (!v) return globalThis.speechSynthesis?.cancel();
  try { ctx ||= new AudioContext(); ctx.resume(); } catch { /* niente audio */ }
  speak('Voce narrante attiva.');
}
export function speak(text) {
  if (!on || !globalThis.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'it-IT'; u.rate = 0.95; u.pitch = 0.85;
  const it = speechSynthesis.getVoices().find((x) => x.lang?.startsWith('it'));
  if (it) u.voice = it;
  speechSynthesis.speak(u);
}
export function moo() {
  if (!on || !ctx) return;
  for (let i = 0; i < 3; i++) {
    const t = ctx.currentTime + i * 1.9, out = ctx.createGain(), f = ctx.createBiquadFilter(), o = ctx.createOscillator();
    f.type = 'lowpass'; f.frequency.setValueAtTime(280, t); f.frequency.linearRampToValueAtTime(620, t + 0.6); f.frequency.linearRampToValueAtTime(240, t + 1.5);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.22, t + 0.25); out.gain.setValueAtTime(0.22, t + 1); out.gain.linearRampToValueAtTime(0, t + 1.6);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(92, t); o.frequency.linearRampToValueAtTime(128, t + 0.5); o.frequency.linearRampToValueAtTime(84, t + 1.6);
    o.connect(f).connect(out).connect(ctx.destination); o.start(t); o.stop(t + 1.7);
  }
}
