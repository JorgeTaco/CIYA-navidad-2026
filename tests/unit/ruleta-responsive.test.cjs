const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const read = function (relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8');
};
const css = read('apps/web/modules/pantalla-gigante/css/ruleta.css');
const wheel = read('apps/web/modules/pantalla-gigante/js/ruleta.js');
const stage = read('apps/web/modules/pantalla-gigante/js/escenario.js');

// El bloque móvil termina donde empieza la siguiente media query.
function mobileBlock() {
  const start = css.indexOf('@media (max-width: 620px)');
  assert.notEqual(start, -1, 'falta la media query móvil de la ruleta');
  const end = css.indexOf('@media', start + 1);
  return css.slice(start, end === -1 ? css.length : end).replace(/\/\*[\s\S]*?\*\//g, '');
}

test('la ruleta móvil usa rem en vez de unidades de contenedor de altura', () => {
  const block = mobileBlock();
  assert.doesNotMatch(block, /cqh/, 'en móvil el contenedor es inline-size: cqh no es fiable');
  assert.match(block, /\.stage-content\s*\{[^}]*font-size:\s*1rem/);
  assert.match(block, /\.stage-wheel-winner\s*\{[^}]*font-size:\s*clamp\(/);
  assert.match(block, /\.stage-wheel-status\s*\{[^}]*font-size:\s*1\.05rem/);
  assert.match(block, /\.stage-wheel-ticket[\s\S]*?font-size:\s*\.95rem/);
});

test('en móvil la proyección muestra los botones de la ruleta a ancho completo', () => {
  const block = mobileBlock();
  assert.match(block, /\.stage-wheel-actions\s*\{[^}]*display:\s*grid/);
  assert.match(block, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(block, /min-height:\s*44px/, 'los botones deben conservar el área táctil mínima');
  assert.match(wheel, /matchMedia\('\(max-width: 620px\)'\)/);
  assert.match(wheel, /state\.actions\.hidden\s*=\s*!fullscreen\s*&&\s*!compact/);
});

test('el historial de premios se apila en pantallas pequeñas', () => {
  assert.match(stage, /UI\.table\(\[[^\n]*history\.map\(function \(record\) \{[\s\S]*?\}\), true\)/);
});
