const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const stage = readFileSync(
  join(__dirname, '../../apps/web/modules/pantalla-gigante/js/escenario.js'), 'utf8');

const body = stage.match(/  function activateAudio\(\) \{[\s\S]*?\n  \}\n\n  function setup\(\)/);

function harness(enabled) {
  assert.ok(body, 'falta activateAudio() en escenario.js');
  const listeners = [];
  const calls = [];
  const document = {
    addEventListener(type, callback, capture) { listeners.push({ type, callback, capture }); },
    removeEventListener(type, callback, capture) {
      const index = listeners.findIndex(listener =>
        listener.type === type && listener.callback === callback && listener.capture === capture);
      if (index >= 0) listeners.splice(index, 1);
    }
  };
  const Sound = { enable() { calls.push(1); return Promise.resolve(enabled()); } };
  runInNewContext(body[0].replace(/\n\n  function setup\(\)$/, '') + '\nactivateAudio();',
    { document, Sound });
  return {
    calls, listeners,
    fire(type) { listeners.filter(listener => listener.type === type).forEach(listener => listener.callback()); }
  };
}

test('la consola no muestra el botón de activar audio', () => {
  assert.doesNotMatch(stage, /audio-toggle|Activar audio/);
  assert.match(stage, /activateAudio\(\);/);
});

test('la primera pulsación o tecla habilita el audio sin botón dedicado', async () => {
  const f = harness(() => true);
  assert.deepEqual(f.listeners.map(listener => listener.type), ['pointerdown', 'keydown']);
  assert.ok(f.listeners.every(listener => listener.capture === true));
  assert.equal(f.calls.length, 0, 'no se llama a enable() antes del gesto del usuario');
  f.fire('pointerdown');
  assert.equal(f.calls.length, 1);
  await Promise.resolve();
  assert.deepEqual(f.listeners, [], 'los listeners se retiran cuando el audio ya está activo');
});

test('si el navegador rechaza el audio, otra interacción puede reintentarlo', async () => {
  let allowed = false;
  const f = harness(() => allowed);
  f.fire('keydown');
  assert.equal(f.calls.length, 1);
  await Promise.resolve();
  assert.equal(f.listeners.length, 2);
  allowed = true;
  f.fire('keydown');
  assert.equal(f.calls.length, 2);
  await Promise.resolve();
  assert.deepEqual(f.listeners, []);
});
