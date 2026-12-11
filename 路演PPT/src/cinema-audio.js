/**
 * Zero-Asset Procedural Cinema Audio Engine (100% Offline Web Audio API)
 * - Opt-in via `S` key or subtle audio toggle (starts silent by default to respect live stage etiquette)
 * - Synthesizes:
 *   1. Warm architectural twilight pad that smoothly re-voices across the 4-Act emotional arc
 *   2. Filtered pink-noise rain foley modulated dynamically by P2/P5/P6 weather states
 *   3. Anamorphic optical shutter whoosh + subtle sub-bass pulse on camera push-in / pull-out transitions
 *   4. Delicate harmonic accents for LiDAR laser sweeps and narrative turning points
 */

const ACT_CHORDS = [
  [73.42, 110.0, 146.83, 220.0],  // P1: D2-A2-D3-A3 warm twilight opening
  [73.42, 110.0, 174.61, 220.0],  // P2: D minor storm tension
  [73.42, 110.0, 164.81, 220.0],  // P3: Dsus2 architectural lift
  [65.41, 98.0, 146.83, 196.0],   // P4: Csus2 crystalline LiDAR precision
  [65.41, 98.0, 155.56, 196.0],   // P5: C minor wet granite night
  [65.41, 98.0, 155.56, 233.08],  // P6: Cm7 intimate rain dilemma
  [73.42, 110.0, 164.81, 246.94], // P7: D6/9 forward corridor motion
  [98.0, 146.83, 220.0, 293.66],  // P8: Gsus2 warm citywide echo
  [82.41, 123.47, 164.81, 246.94],// P9: E5 clean engineering clarity
  [73.42, 110.0, 185.0, 277.18],  // P10: Dmaj7 resolved golden finale
];

export function createCinemaAudio() {
  let ctx = null;
  let masterGain = null;
  let padFilter = null;
  let padGain = null;
  let padOscs = [];
  let rainGain = null;
  let noiseBuffer = null;
  let enabled = false;
  let currentMood = 0;
  let targetRain = 0;

  function ensureContext() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(ctx.destination);

      // 3-second soft pink-noise loop buffer for rain foley & camera whooshes
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 3;
      noiseBuffer = ctx.createBuffer(1, len, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }

      // Warm architectural twilight pad
      padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 420;
      padFilter.Q.value = 0.7;

      padGain = ctx.createGain();
      padGain.gain.value = 0.24;
      padFilter.connect(padGain);
      padGain.connect(masterGain);

      const initChord = ACT_CHORDS[0];
      padOscs = initChord.map((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx < 2 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = (idx - 1.5) * 3.5;

        const g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.34 : idx === 1 ? 0.24 : 0.11;
        osc.connect(g);
        g.connect(padFilter);
        osc.start();
        return { osc, gain: g };
      });

      // Continuous rain foley bed (modulated smoothly by scene weather)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;

      const rainBp = ctx.createBiquadFilter();
      rainBp.type = 'bandpass';
      rainBp.frequency.value = 1350;
      rainBp.Q.value = 0.55;

      const rainHs = ctx.createBiquadFilter();
      rainHs.type = 'lowpass';
      rainHs.frequency.value = 3400;

      rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;

      rainSrc.connect(rainBp);
      rainBp.connect(rainHs);
      rainHs.connect(rainGain);
      rainGain.connect(masterGain);
      rainSrc.start();

      return true;
    } catch {
      return false;
    }
  }

  function setEnabled(next) {
    if (next) {
      if (!ensureContext()) return false;
      enabled = true;
      try {
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0.32, now, 0.35);
        setSceneMood(currentMood, targetRain);
      } catch {
        // Ignore audio resume errors
      }
    } else {
      enabled = false;
      if (ctx && masterGain) {
        try {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
        } catch {
          // Ignore
        }
      }
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function setSceneMood(slideIdx, rain01 = 0) {
    currentMood = Math.max(0, Math.min(ACT_CHORDS.length - 1, slideIdx));
    targetRain = Math.max(0, Math.min(1, rain01));
    if (!enabled || !ctx) return;
    try {
      const now = ctx.currentTime;
      const chord = ACT_CHORDS[currentMood];
      padOscs.forEach((node, i) => {
        node.osc.frequency.setTargetAtTime(chord[i] || chord[0], now, 0.65);
      });
      // Brighter pad filter on uplifting scenes (P3, P8, P10), darker on storm/tension
      const bright = currentMood === 2 || currentMood === 7 || currentMood === 9 ? 620 : 380;
      padFilter.frequency.setTargetAtTime(bright, now, 0.6);
      rainGain.gain.setTargetAtTime(Math.max(0.0001, targetRain * 0.28), now, 0.45);
    } catch {
      // Ignore
    }
  }

  function setRainLevel(rain01) {
    targetRain = Math.max(0, Math.min(1, rain01));
    if (!enabled || !ctx || !rainGain) return;
    try {
      rainGain.gain.setTargetAtTime(Math.max(0.0001, targetRain * 0.28), ctx.currentTime, 0.25);
    } catch {
      // Ignore
    }
  }

  function triggerTransition(dir = 1) {
    if (!enabled || !ctx || !noiseBuffer) return;
    try {
      const now = ctx.currentTime;
      // Optical lens whoosh
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      if (dir > 0) {
        filter.frequency.setValueAtTime(140, now);
        filter.frequency.exponentialRampToValueAtTime(640, now + 0.36);
        filter.frequency.exponentialRampToValueAtTime(120, now + 0.78);
      } else {
        filter.frequency.setValueAtTime(560, now);
        filter.frequency.exponentialRampToValueAtTime(130, now + 0.72);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);

      src.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      src.start(now, Math.random() * 1.2, 0.85);

      // Subtle cinematic sub-bass pulse
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(dir > 0 ? 58 : 66, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.55);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.16, now + 0.09);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      sub.connect(sg);
      sg.connect(masterGain);
      sub.start(now);
      sub.stop(now + 0.65);
    } catch {
      // Ignore
    }
  }

  function triggerAccent(kind = 'resolve') {
    if (!enabled || !ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const freq = kind === 'alert' ? 196.0 : kind === 'lidar' ? 587.33 : 440.0;
      osc.frequency.setValueAtTime(freq, now);
      if (kind === 'lidar') {
        osc.frequency.exponentialRampToValueAtTime(880.0, now + 0.42);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.6);
    } catch {
      // Ignore
    }
  }

  return {
    toggle,
    setEnabled,
    isEnabled: () => enabled,
    setSceneMood,
    setRainLevel,
    triggerTransition,
    triggerAccent,
  };
}
