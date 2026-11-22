let ctx: AudioContext | null = null
let timer: number | null = null

function beep() {
  try {
    ctx ??= new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 660
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.05)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.65)
  } catch {
    /* audio not allowed yet */
  }
  try {
    navigator.vibrate?.([300, 200, 300])
  } catch {
    /* ignore */
  }
}

export function startRingtone() {
  if (timer !== null) return
  beep()
  timer = window.setInterval(beep, 2000)
}

export function stopRingtone() {
  if (timer !== null) clearInterval(timer)
  timer = null
}
