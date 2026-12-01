// All sound is synthesised live with WebAudio: short oscillator and noise
// blips for actions, and a slow generative pad for the vale's music. No audio
// file is loaded, and nothing here runs until the player first interacts.

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let padOsc = [];

  /** Open the audio context on the first user gesture; safe to call any time. */
  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.11;
      musicGain.connect(master);
      startMusic();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo, when = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, lowpass, when = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  // A slow pad: two detuned triangle waves drifting through a chord, retuned
  // every few bars by the music timer. Quiet, so it sits under the game.
  const CHORDS = [
    [220.0, 261.63, 329.63],
    [174.61, 220.0, 261.63],
    [196.0, 246.94, 293.66],
    [146.83, 220.0, 293.66],
  ];
  let chordIndex = 0;

  function startMusic() {
    if (musicTimer !== null) return;
    const retune = () => {
      if (!ctx || muted) return;
      const chord = CHORDS[chordIndex % CHORDS.length];
      chordIndex += 1;
      for (const osc of padOsc) {
        try { osc.stop(); } catch { /* already stopped */ }
        osc.disconnect();
      }
      padOsc = [];
      for (const freq of chord) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = (Math.random() - 0.5) * 8;
        const gain = ctx.createGain();
        gain.gain.value = 0.33;
        osc.connect(gain);
        gain.connect(musicGain);
        osc.start();
        padOsc.push(osc);
      }
    };
    retune();
    musicTimer = window.setInterval(retune, 9000);
  }

  function birdCall() {
    if (!ctx || muted) return;
    const base = 2400 + Math.random() * 1200;
    tone(base, 0.14, 'sine', 0.05, base * 1.4);
    tone(base * 1.1, 0.12, 'sine', 0.04, base * 0.9, 0.16);
  }

  function cricket() {
    if (!ctx || muted) return;
    for (let i = 0; i < 3; i += 1) tone(4200 + Math.random() * 300, 0.05, 'sine', 0.025, 4200, i * 0.07);
  }

  return {
    ensure,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    chop() { noise(0.09, 0.25, 900); tone(140, 0.08, 'square', 0.1, 70); },
    rockHit() { noise(0.07, 0.2, 1400); tone(220, 0.06, 'square', 0.07, 160); },
    pick() { tone(660, 0.09, 'sine', 0.14, 990); tone(990, 0.12, 'sine', 0.1, 1320, 0.07); },
    build() { noise(0.12, 0.22, 700); tone(180, 0.12, 'triangle', 0.14, 120); tone(240, 0.1, 'triangle', 0.1, 180, 0.1); },
    eat() { tone(300, 0.1, 'sine', 0.14, 420); tone(420, 0.12, 'sine', 0.1, 560, 0.12); },
    craft() { tone(520, 0.1, 'triangle', 0.12, 780); tone(780, 0.14, 'triangle', 0.1, 1040, 0.09); },
    hurt() { tone(200, 0.25, 'sawtooth', 0.16, 70); noise(0.15, 0.15, 500); },
    wolfDie() { tone(320, 0.4, 'sawtooth', 0.12, 60); },
    wolfHowl() { tone(480, 0.7, 'sine', 0.05, 760); tone(760, 0.5, 'sine', 0.035, 520, 0.6); },
    dawn() { tone(392, 0.3, 'sine', 0.09, 523); tone(523, 0.4, 'sine', 0.08, 659, 0.25); },
    nightfall() { tone(330, 0.4, 'sine', 0.08, 220); tone(220, 0.5, 'sine', 0.07, 165, 0.3); },
    click() { tone(800, 0.05, 'sine', 0.08, 900); },
    error() { tone(160, 0.15, 'square', 0.08, 110); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.12, f, i * 0.16)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, f * 0.9, i * 0.18)); },
    birdCall,
    cricket,
  };
}
