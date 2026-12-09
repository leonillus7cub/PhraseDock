// Tiny click sounds made with WebAudio (no audio files to ship).
let ctx
function tone(freq, start, dur, gain, type = 'sine') {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, ctx.currentTime + start)
  o.frequency.exponentialRampToValueAtTime(freq * 0.6, ctx.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, ctx.currentTime + start)
  g.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur)
  o.connect(g).connect(ctx.destination)
  o.start(ctx.currentTime + start)
  o.stop(ctx.currentTime + start + dur + 0.02)
}
export function playSound(kind = 'send', enabled = true) {
  if (!enabled) return
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
    if (kind === 'send') {
      tone(880, 0, 0.09, 0.18)
      tone(1320, 0.05, 0.12, 0.12)
    } else tone(640, 0, 0.05, 0.08) // light tick for tabs
  } catch {}
}
