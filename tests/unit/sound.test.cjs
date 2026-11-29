const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(join(__dirname, '../../apps/web/shared/js/sound.js'), 'utf8');

function fixture(AudioContext) {
  const pending = [];
  const window = { AudioContext };
  runInNewContext(source, { window, setTimeout: (callback, time) => pending.push({ callback, time }) });
  return { sound: window.CIYA_SOUND, pending };
}

test('el audio de escenario falla de forma silenciosa cuando el navegador no tiene dispositivo', async () => {
  const { sound, pending } = fixture(undefined);
  assert.equal(await sound.enable(), false);
  sound.ignite();
  sound.success();
  pending.forEach(note => note.callback());
  assert.equal(pending.length, 7);
});

test('el audio comparte una sola activación local entre varias llamadas', async () => {
  let start;
  let calls = 0;
  const { sound } = fixture(class {
    state = 'suspended';
    resume() {
      calls++;
      return new Promise(resolve => {
        start = () => { this.state = 'running'; resolve(); };
      });
    }
  });
  const first = sound.enable();
  const second = sound.enable();
  assert.equal(calls, 1);
  start();
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.equal(await sound.enable(), true);
  assert.equal(calls, 1);
});

test('un rechazo del dispositivo no impide volver a activar el audio local', async () => {
  let attempts = 0;
  const { sound } = fixture(class {
    state = 'suspended';
    async resume() {
      if (++attempts === 1) throw new Error('Dispositivo bloqueado');
      this.state = 'running';
    }
  });
  assert.equal(await sound.enable(), false);
  assert.equal(await sound.enable(), true);
});

test('las señales del encendido y la ruleta se sintetizan con osciladores locales', () => {
  const frequencies = [];
  let notes = 0;
  const { sound, pending } = fixture(class {
    state = 'running';
    currentTime = 0;
    createOscillator() {
      return {
        frequency: { setValueAtTime: value => frequencies.push(value), exponentialRampToValueAtTime() {} },
        connect() {}, start() { notes++; }, stop() {}
      };
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }
  });
  sound.countdown();
  sound.go();
  sound.tick();
  sound.ignite();
  sound.success();
  for (const { callback } of pending) callback();
  assert.deepEqual(frequencies, [520, 1200, 240, 110, 392, 494, 587, 784, 523, 659, 784]);
  assert.equal(notes, frequencies.length);
});

function param(value) {
  return {
    value,
    setValueAtTime(next) { this.value = next; },
    exponentialRampToValueAtTime(next) { this.value = next; }
  };
}

function cueFixture({ running = true, noise = true } = {}) {
  const events = [];
  const context = {
    state: running ? 'running' : 'suspended',
    currentTime: 100,
    sampleRate: 44100,
    destination: {},
    async resume() { this.state = 'running'; },
    createOscillator() {
      return {
        type: '', frequency: param(), connect() {},
        start(at) { events.push({ kind: 'osc', at, frequency: this.frequency.value }); },
        stop(at) { events.push({ kind: 'stop', at }); }
      };
    },
    createGain() { return { gain: param(1), connect() {} }; },
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; },
    createBufferSource() {
      return {
        buffer: null, connect() {},
        start(at) { events.push({ kind: 'bell', at }); },
        stop(at) { events.push({ kind: 'stop', at }); }
      };
    },
    createBiquadFilter() { return { type: '', frequency: param(), connect() {} }; }
  };
  if (!noise) {
    delete context.createBuffer;
    delete context.createBufferSource;
  }
  const window = { AudioContext: function () { return context; } };
  runInNewContext(source, { window, setTimeout: callback => callback() });
  return { sound: window.CIYA_SOUND, events };
}

test('el cue es solo la cuenta de diez: sin pips de carrera ni sonido final', () => {
  const { sound, events } = cueFixture();
  const cue = sound.encendido();
  const base = 100.03;
  const notes = events.filter(event => event.kind === 'osc');
  const noises = events.filter(event => event.kind === 'bell');
  assert.equal(typeof cue.stop, 'function');
  // Los diez pips ascendentes siguen en su segundo exacto.
  [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760]
    .forEach((frequency, second) => {
      assert.ok(notes.some(note => Math.abs(note.frequency - frequency) < 0.1 &&
        Math.abs(note.at - (base + second)) < 0.001), `falta el pip ${second + 1}`);
    });
  // 10 campanas × 2 parciales + 2 osciladores del colchón; nada después del 9.
  assert.equal(notes.length, 22);
  assert.equal(noises.length, 50);
  assert.equal(notes.some(note => note.at >= base + 10), false);
  assert.equal(events.some(event => (event.kind === 'osc' || event.kind === 'bell') &&
    event.at > base + 9.8), false);
  const stops = events.filter(event => event.kind === 'stop').length;
  cue.stop();
  assert.equal(events.filter(event => event.kind === 'stop').length, stops + notes.length + noises.length);
});

test('el cue espera a que el navegador habilite el audio antes de sonar', async () => {
  const { sound, events } = cueFixture({ running: false });
  sound.encendido();
  assert.equal(events.length, 0);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(events.some(event => event.kind === 'osc'));
});

test('la cuenta suena aunque el navegador no soporte ruido en buffer', () => {
  const { sound, events } = cueFixture({ noise: false });
  sound.encendido();
  assert.ok(events.some(event => event.kind === 'osc'));
  assert.equal(events.some(event => event.kind === 'bell'), false);
});

test('sin AudioContext el cue del encendido no rompe la consola', () => {
  const window = {};
  runInNewContext(source, { window, setTimeout() {} });
  const cue = window.CIYA_SOUND.encendido();
  assert.equal(typeof cue.stop, 'function');
  cue.stop();
});
