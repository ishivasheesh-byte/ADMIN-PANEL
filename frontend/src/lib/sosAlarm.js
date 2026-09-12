/**
 * Singleton SOS Emergency Audio / Alarm Controller
 *
 * Requirements:
 * - Single reusable audio/alarm controller.
 * - Prevents duplicate audio instances.
 * - Prevents duplicate timers / intervals.
 * - Graceful browser autoplay handling via AudioContext.state check and user gesture listeners.
 * - Clean teardown and mute controls.
 */

let audioCtx = null;
let alarmIntervalId = null;
let isAlarmRunning = false;
let isAutoplayBlocked = false;
let isMuted = false;
const subscribers = new Set();

function notifySubscribers() {
  const state = getAlarmState();
  subscribers.forEach((cb) => {
    try {
      cb(state);
    } catch (e) {
      console.error('[sosAlarm] Listener error:', e);
    }
  });
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  return audioCtx;
}

function onUserGesture() {
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx
      .resume()
      .then(() => {
        isAutoplayBlocked = false;
        notifySubscribers();
        if (isAlarmRunning && !alarmIntervalId) {
          startBeepLoop();
        }
      })
      .catch(() => {});
  } else {
    isAutoplayBlocked = false;
    notifySubscribers();
  }
  removeGestureListeners();
}

function addGestureListeners() {
  if (typeof window === 'undefined') return;
  window.addEventListener('click', onUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onUserGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', onUserGesture, { capture: true, passive: true });
}

function removeGestureListeners() {
  if (typeof window === 'undefined') return;
  window.removeEventListener('click', onUserGesture, { capture: true });
  window.removeEventListener('keydown', onUserGesture, { capture: true });
  window.removeEventListener('touchstart', onUserGesture, { capture: true });
}

function playTwoTonePattern(ctx) {
  try {
    const now = ctx.currentTime;

    // High-urgency emergency alarm pattern: dual alternating tone (920Hz / 720Hz / 920Hz)
    const playTone = (freq, start, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(920, now, 0.18);
    playTone(720, now + 0.22, 0.18);
    playTone(920, now + 0.44, 0.25);
  } catch (err) {
    console.warn('[sosAlarm] Playback error:', err.message);
  }
}

function playBeepCycle() {
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    isAutoplayBlocked = true;
    notifySubscribers();
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          isAutoplayBlocked = false;
          notifySubscribers();
          playTwoTonePattern(ctx);
        }
      })
      .catch(() => {
        isAutoplayBlocked = true;
        notifySubscribers();
      });
    return;
  }

  isAutoplayBlocked = false;
  playTwoTonePattern(ctx);
}

function startBeepLoop() {
  if (alarmIntervalId) {
    clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  playBeepCycle();
  alarmIntervalId = setInterval(() => {
    playBeepCycle();
  }, 1600);
}

/**
 * Start the global repeating SOS alarm.
 * Idempotent: safe to call repeatedly; will never create duplicate loops.
 */
export function startAlarm() {
  isAlarmRunning = true;
  const ctx = getAudioContext();

  if (ctx && ctx.state === 'suspended') {
    isAutoplayBlocked = true;
    addGestureListeners();
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          isAutoplayBlocked = false;
          if (isAlarmRunning && !alarmIntervalId) {
            startBeepLoop();
          }
        }
        notifySubscribers();
      })
      .catch(() => {
        isAutoplayBlocked = true;
        notifySubscribers();
      });
  } else {
    isAutoplayBlocked = false;
    if (!alarmIntervalId) {
      startBeepLoop();
    }
  }
  notifySubscribers();
}

/**
 * Stop the global repeating SOS alarm and clear all intervals.
 */
export function stopAlarm() {
  isAlarmRunning = false;
  if (alarmIntervalId) {
    clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  removeGestureListeners();
  notifySubscribers();
}

/**
 * Explicit user interaction trigger to unlock audio in browsers with strict autoplay policies.
 */
export function unlockAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        isAutoplayBlocked = false;
        notifySubscribers();
        if (isAlarmRunning && !alarmIntervalId) {
          startBeepLoop();
        }
      })
      .catch(() => {});
  } else {
    isAutoplayBlocked = false;
    if (isAlarmRunning && !alarmIntervalId) {
      startBeepLoop();
    }
    notifySubscribers();
  }
}

/**
 * Set alarm muted state while preserving global emergency visual indicator.
 */
export function setAlarmMuted(muted) {
  isMuted = Boolean(muted);
  notifySubscribers();
}

/**
 * Retrieve current alarm state.
 */
export function getAlarmState() {
  return {
    isAlarmRunning,
    isAutoplayBlocked,
    isMuted,
  };
}

/**
 * Subscribe to alarm state changes.
 */
export function subscribeToAlarm(callback) {
  subscribers.add(callback);
  callback(getAlarmState());
  return () => {
    subscribers.delete(callback);
  };
}
