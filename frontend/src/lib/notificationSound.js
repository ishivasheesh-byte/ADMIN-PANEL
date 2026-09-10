const SOUND_ENABLED_KEY = 'torkk_notification_sound'

export function isSoundEnabled() {
  return localStorage.getItem(SOUND_ENABLED_KEY) !== 'false'
}

export function setSoundEnabled(enabled) {
  localStorage.setItem(SOUND_ENABLED_KEY, String(enabled))
}

export function playNotificationSound() {
  if (!isSoundEnabled()) return
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 800
    gain.gain.value = 0.15
    osc.start()
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)
    osc.stop(ctx.currentTime + 0.3)
  } catch {
  }
}

export function playCriticalSound() {
  if (!isSoundEnabled()) return
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const playTone = (freq, start, duration) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = freq
      gain.gain.value = 0.2
      osc.start(start)
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration)
      osc.stop(start + duration)
    }
    playTone(600, ctx.currentTime, 0.15)
    playTone(900, ctx.currentTime + 0.2, 0.15)
    playTone(1200, ctx.currentTime + 0.4, 0.3)
  } catch {
  }
}
