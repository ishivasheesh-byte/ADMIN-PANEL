const SOUND_ENABLED_KEY = 'torkk_notification_sound'
const playedSoundEvents = new Map()
const SOUND_EVENT_TTL_MS = 24 * 60 * 60 * 1000

let audioContext = null
let unlockListenersAttached = false
const pendingSounds = []

export function isSoundEnabled() {
  return localStorage.getItem(SOUND_ENABLED_KEY) !== 'false'
}

export function setSoundEnabled(enabled) {
  localStorage.setItem(SOUND_ENABLED_KEY, String(enabled))
}

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return null
  if (!audioContext || audioContext.state === 'closed') {
    audioContext = new AudioContextClass()
  }
  return audioContext
}

function removeUnlockListeners() {
  if (typeof window === 'undefined' || !unlockListenersAttached) return
  window.removeEventListener('pointerdown', unlockAudio)
  window.removeEventListener('keydown', unlockAudio)
  window.removeEventListener('touchstart', unlockAudio)
  unlockListenersAttached = false
}

function unlockAudio() {
  const ctx = getAudioContext()
  if (!ctx || ctx.state !== 'suspended') return
  ctx.resume().then(() => {
    if (ctx.state !== 'running') return
    removeUnlockListeners()
    const queued = pendingSounds.splice(0)
    queued.forEach((play) => play())
  }).catch(() => {})
}

function waitForUserGesture() {
  if (typeof window === 'undefined' || unlockListenersAttached) return
  unlockListenersAttached = true
  window.addEventListener('pointerdown', unlockAudio, { passive: true })
  window.addEventListener('keydown', unlockAudio)
  window.addEventListener('touchstart', unlockAudio, { passive: true })
}

function playTones(tones, volume) {
  const ctx = getAudioContext()
  if (!ctx) return
  const play = () => {
    const startAt = ctx.currentTime + 0.02
    tones.forEach(({ frequency, offset, duration }) => {
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.frequency.setValueAtTime(frequency, startAt + offset)
      gain.gain.setValueAtTime(volume, startAt + offset)
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + offset + duration)
      oscillator.connect(gain)
      gain.connect(ctx.destination)
      oscillator.start(startAt + offset)
      oscillator.stop(startAt + offset + duration)
    })
  }

  if (ctx.state === 'running') {
    play()
    return
  }

  if (pendingSounds.length >= 3) pendingSounds.shift()
  pendingSounds.push(play)
  waitForUserGesture()
}

export function playNotificationSound() {
  if (!isSoundEnabled()) return
  playTones([{ frequency: 800, offset: 0, duration: 0.3 }], 0.15)
}

export function playCriticalSound() {
  if (!isSoundEnabled()) return
  playTones([
    { frequency: 600, offset: 0, duration: 0.15 },
    { frequency: 900, offset: 0.2, duration: 0.15 },
    { frequency: 1200, offset: 0.4, duration: 0.3 },
  ], 0.2)
}

export function playNotificationSoundOnce(eventKey, critical = false) {
  if (!eventKey) return
  const now = Date.now()
  for (const [key, playedAt] of playedSoundEvents) {
    if (now - playedAt > SOUND_EVENT_TTL_MS) playedSoundEvents.delete(key)
  }
  if (playedSoundEvents.has(eventKey)) return
  if (playedSoundEvents.size >= 1000) {
    const oldestKey = playedSoundEvents.keys().next().value
    if (oldestKey) playedSoundEvents.delete(oldestKey)
  }
  playedSoundEvents.set(eventKey, now)
  if (critical) playCriticalSound()
  else playNotificationSound()
}
