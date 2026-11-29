const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const root = join(__dirname, '../../apps/web/modules/pantalla-gigante');
const stage = readFileSync(join(root, 'js/escenario.js'), 'utf8');
const css = readFileSync(join(root, 'css/ranking.css'), 'utf8');

const reglas = stage.match(
  /const cerrado = !estado\.running && estado\.step >= 0;\s*const lema = estado\.running \? estado\.count : cerrado \? '¡ENCENDAMOS EL ÁRBOL!' : 'LISTO';/);

function mensaje(estado) {
  assert.ok(reglas, 'falta la frase final del encendido en escenario.js');
  return JSON.parse(runInNewContext(reglas[0] + '\nJSON.stringify({ cerrado, lema });', { estado }));
}

test('durante la cuenta se muestra el número y al terminar la frase de encendido', () => {
  assert.deepEqual(mensaje({ running: true, count: 7, step: 2 }), { cerrado: false, lema: 7 });
  assert.deepEqual(mensaje({ running: true, count: 1, step: 4 }), { cerrado: false, lema: 1 });
  assert.deepEqual(mensaje({ running: false, step: -1 }), { cerrado: false, lema: 'LISTO' });
  assert.deepEqual(mensaje({ running: false, step: 5 }),
    { cerrado: true, lema: '¡ENCENDAMOS EL ÁRBOL!' });
});

test('la proyección ya no muestra un cero al cerrar y ajusta el tamaño de la frase', () => {
  assert.doesNotMatch(stage, /estado\.step >= 0 \? '0'/);
  assert.match(stage, /stage-ignition-count big-number' \+ \(cerrado \? ' is-message' : ''\) \+ '">'/);
  assert.match(css, /\.stage-content \.stage-ignition-count\.is-message\s*\{[^}]*font-size:\s*clamp\(/);
});
