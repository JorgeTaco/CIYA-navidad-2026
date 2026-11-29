const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { createContext, runInContext } = require('node:vm');

const root = join(__dirname, '../../apps/web');
const source = readFileSync(join(root, 'modules/pantalla-gigante/js/encendido.js'), 'utf8');
const data = readFileSync(join(root, 'shared/js/data.js'), 'utf8');

function clock() {
  let now = 0;
  let nextId = 0;
  const timers = new Map();
  return {
    now: () => now,
    setInterval(callback, delay) {
      timers.set(++nextId, { callback, delay, time: now + delay });
      return nextId;
    },
    clearInterval(id) { timers.delete(id); },
    advance(ms) {
      const end = now + ms;
      while (true) {
        const pending = [...timers.values()].filter(timer => timer.time <= end);
        if (!pending.length) break;
        const timer = pending.sort((left, right) => left.time - right.time)[0];
        now = timer.time;
        timer.time += timer.delay;
        timer.callback();
      }
      now = end;
    }
  };
}

function fixture() {
  const timer = clock();
  const audio = [];
  const frames = [];
  const events = new Map();
  const panel = { hidden: false };
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      disabled: false, innerHTML: '',
      addEventListener(type, callback) { events.set(id + ':' + type, callback); }
    });
    return elements.get(id);
  };
  const window = {
    CIYA_UI: { escapeHtml: value => value },
    CIYA_SOUND: Object.fromEntries(['enable', 'encendido'].map(method => [
      method, () => {
        audio.push({ method, time: timer.now() });
        return { stop() {} };
      }
    ])),
    CIYA_STORE: { carrera: id => window.CIYA_DATA.carreras.find(career => career.id === id) },
    CIYA_STAGE_RENDER: () => frames.push({ ...window.CIYA_IGNITE.status() })
  };
  const document = {
    activeElement: null,
    getElementById: element,
    querySelector: selector => selector === '[data-panel="encendido"]' ? panel : null,
    addEventListener: (type, callback) => events.set(type, callback)
  };
  const context = createContext({
    window, document,
    performance: { now: timer.now },
    setInterval: timer.setInterval,
    clearInterval: timer.clearInterval
  });
  runInContext(data, context);
  runInContext(source, context);
  const ignite = window.CIYA_IGNITE;
  ignite.mount();
  ignite.setup();
  ignite.renderSequence();

  return {
    ignite, timer, element, audio, frames,
    key({ code = 'Space', repeat = false, tag = 'DIV', hidden = false } = {}) {
      panel.hidden = hidden;
      document.activeElement = { tagName: tag };
      let prevented = false;
      events.get('keydown')({ code, repeat, preventDefault() { prevented = true; } });
      return prevented;
    },
    manual() { events.get('ignicion-manual:click')(); }
  };
}

test('la barra espaciadora inicia la cuenta de diez segundos y agenda un solo cue de audio', () => {
  const f = fixture();
  assert.equal(f.key(), true);
  assert.deepEqual(f.frames.at(-1), { count: 10, running: true, step: -1 });
  f.timer.advance(9999);
  assert.deepEqual(f.frames.at(-1), { count: 1, running: true, step: 4 });
  assert.deepEqual(f.audio, [{ method: 'encendido', time: 0 }]);
  f.timer.advance(1);
  assert.deepEqual(f.frames.at(-1), { count: 0, running: false, step: 5 });
  assert.deepEqual(f.audio, [{ method: 'encendido', time: 0 }]);
});

test('el atajo respeta la pestaña visible, las repeticiones y los controles', () => {
  const f = fixture();
  const blocked = [{ hidden: true }, { code: 'Enter' }, { repeat: true },
    ...['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].map(tag => ({ tag }))];
  for (const scenario of blocked) {
    assert.equal(f.key(scenario), false);
    assert.equal(f.ignite.status().running, false);
  }
  assert.equal(f.key(), true);
  assert.equal(f.ignite.status().running, true);
});

test('las carreras se pintan desde el 5 del cronómetro, sin pips ni sonido final', () => {
  const f = fixture();
  assert.match(f.element('encendido-root').innerHTML, /Iniciar cuenta regresiva/);
  assert.equal(f.element('ignicion-manual').disabled, false);
  f.manual();
  assert.equal(f.element('ignicion-manual').disabled, true);
  f.timer.advance(4999);
  assert.deepEqual(f.frames.at(-1), { count: 6, running: true, step: -1 });
  assert.equal(f.element('secuencia-encendido').innerHTML.includes('timeline-step active'), false);

  f.timer.advance(1);
  assert.deepEqual(f.frames.at(-1), { count: 5, running: true, step: 0 });
  assert.match(f.element('secuencia-encendido').innerHTML,
    /Industrial[\s\S]*Hidráulica[\s\S]*Electromecánica[\s\S]*Sistemas y Software[\s\S]*Electricidad/);
  assert.equal(f.element('secuencia-encendido').innerHTML.includes('timeline-step active'), true);
  for (let step = 1; step <= 4; step++) {
    f.timer.advance(1000);
    assert.deepEqual(f.frames.at(-1), { count: 5 - step, running: true, step });
    // Un intento de reinicio a mitad no debe cortar la secuencia.
    f.manual();
    assert.equal(f.ignite.status().step, step);
    assert.equal(f.element('ignicion-manual').disabled, true);
  }

  f.timer.advance(1000);
  assert.deepEqual(f.frames.at(-1), { count: 0, running: false, step: 5 });
  assert.equal(f.element('secuencia-encendido').innerHTML.match(/timeline-step done/g).length, 5);
  assert.deepEqual(f.audio.map(note => note.method), ['encendido']);
  assert.equal(f.element('ignicion-manual').disabled, false);
  f.manual();
  assert.deepEqual(f.frames.at(-1), { count: 10, running: true, step: -1 });
});
