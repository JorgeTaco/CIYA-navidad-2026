(function () {
  let context = null;
  let starting = null;

  function getContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      if (!context || context.state === 'closed') context = new AudioContextClass();
    } catch { return null; }
    return context;
  }

  async function enable() {
    const ctx = getContext();
    if (!ctx) return false;
    if (ctx.state === 'running') return true;
    try {
      if (!starting) starting = ctx.resume().finally(function () { starting = null; });
      await starting;
      return ctx.state === 'running';
    } catch { return false; }
  }

  async function tone(frequency, duration, options) {
    const ctx = getContext();
    if (!ctx) return;
    if (ctx.state !== 'running' && !await enable()) return;
    const opts = options || {};
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = opts.type || 'sine';
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (opts.slideTo) oscillator.frequency.exponentialRampToValueAtTime(opts.slideTo, ctx.currentTime + duration);
    const volume = opts.volume == null ? 0.12 : opts.volume;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration + 0.02);
  }

  function sequence(notes, gap) {
    notes.forEach(function (note, index) {
      setTimeout(function () {
        tone(note.frequency, note.duration || 0.18, note);
      }, index * (gap || 220));
    });
  }

  // Cue completo del encendido. Se agenda de una sola vez en el reloj del
  // AudioContext para que no haya huecos en la cuenta de diez segundos. No
  // necesita archivos de audio: funciona con la consola sin red.
  function bell(ctx, cue, frequency, at, duration, volume) {
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    envelope.connect(ctx.destination);
    [[1, 1], [2.01, 0.26]].forEach(function (partial) {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency * partial[0], at);
      const level = ctx.createGain();
      level.gain.value = partial[1];
      oscillator.connect(level);
      level.connect(envelope);
      oscillator.start(at);
      oscillator.stop(at + duration + 0.02);
      cue.sources.push(oscillator);
    });
  }

  function shake(ctx, cue, at, duration, volume) {
    if (typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function') return;
    const rate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.ceil(rate * duration));
    const buffer = ctx.createBuffer(1, length, rate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    let tail = source;
    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 3200;
      source.connect(filter);
      tail = filter;
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    tail.connect(gain);
    gain.connect(ctx.destination);
    source.start(at);
    source.stop(at + duration);
    cue.sources.push(source);
  }

  // Colchón continuo para que no haya silencios entre campanadas.
  function pad(ctx, cue, frequencies, from, to, volume) {
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, from);
    envelope.gain.exponentialRampToValueAtTime(volume, from + 0.4);
    envelope.gain.setValueAtTime(volume, to - 0.4);
    envelope.gain.exponentialRampToValueAtTime(0.0001, to);
    envelope.connect(ctx.destination);
    frequencies.forEach(function (frequency) {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, from);
      oscillator.connect(envelope);
      oscillator.start(from);
      oscillator.stop(to + 0.02);
      cue.sources.push(oscillator);
    });
  }

  function scheduleShow(ctx, cue, t0) {
    // 0-10 s: diez pips ascendentes sobre cascabeles que crecen.
    const pips = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
    pips.forEach(function (frequency, index) {
      bell(ctx, cue, frequency, t0 + index, 0.24, 0.1 + index * 0.006);
    });
    for (let i = 0; i < 50; i++) {
      shake(ctx, cue, t0 + i * 0.2, 0.09, 0.04 + i * 0.2 * 0.006);
    }
    pad(ctx, cue, [130.81, 196], t0, t0 + 10.15, 0.02);

    // El audio termina con la cuenta: las carreras se pintan desde el segundo
    // 5, pero no añaden ningún pip ni sonido final.
  }

  function cueShow() {
    const ctx = getContext();
    const cue = { sources: [], stopped: false, stop() {
      cue.stopped = true;
      cue.sources.forEach(function (source) {
        try { source.stop(); } catch {}
      });
    } };
    if (!ctx) return cue;
    function start() {
      if (cue.stopped || ctx.state !== 'running') return;
      scheduleShow(ctx, cue, ctx.currentTime + 0.03);
    }
    if (ctx.state === 'running') start();
    else enable().then(start);
    return cue;
  }

  const Sound = {
    enable,
    encendido: cueShow,
    beep() { tone(880, 0.12, { type: 'square', volume: 0.07 }); },
    countdown() { tone(520, 0.18, { type: 'square', volume: 0.11 }); },
    go() { tone(1200, 0.45, { type: 'sawtooth', volume: 0.14, slideTo: 1800 }); },
    tick() { tone(240, 0.05, { type: 'triangle', volume: 0.06 }); },
    success() {
      sequence([
        { frequency: 523, duration: 0.16 },
        { frequency: 659, duration: 0.16 },
        { frequency: 784, duration: 0.28 }
      ], 150);
    },
    ignite() {
      tone(110, 1.4, { type: 'sawtooth', volume: 0.1, slideTo: 220 });
      sequence([
        { frequency: 392, duration: 0.5, type: 'triangle', volume: 0.1 },
        { frequency: 494, duration: 0.5, type: 'triangle', volume: 0.1 },
        { frequency: 587, duration: 0.5, type: 'triangle', volume: 0.1 },
        { frequency: 784, duration: 1.2, type: 'triangle', volume: 0.14 }
      ], 230);
    }
  };

  window.CIYA_SOUND = Sound;
})();
