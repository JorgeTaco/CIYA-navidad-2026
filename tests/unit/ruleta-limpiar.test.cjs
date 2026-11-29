const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { createContext, runInContext } = require('node:vm');

const root = join(__dirname, '../../apps/web/modules/pantalla-gigante');
const stage = readFileSync(join(root, 'js/escenario.js'), 'utf8');
const drawSourceCode = readFileSync(join(root, 'js/draw.js'), 'utf8');
const ruletaCss = readFileSync(join(root, 'css/ruleta.css'), 'utf8');

const funcion = stage.match(/  async function cleanRuleta\(\) \{[\s\S]*?\n  \}\n\n  function renderRuleta\(\)/);

test('la consola no muestra el aviso de pestaña visible', () => {
  assert.doesNotMatch(stage, /Vista optimizada para proyector/);
  assert.doesNotMatch(stage, /Mantén esta pestaña visible/);
});

async function ejecutar({ confirmar = true, conectado = false, remoto = true,
  oficialEnCurso = false, sinSorteo = false } = {}) {
  assert.ok(funcion, 'falta cleanRuleta() en escenario.js');
  const toasts = [];
  const confirms = [];
  const requests = [];
  const removed = [];
  const rendered = { lista: 0, pantalla: 0 };
  const prize = { value: 'Audífonos' };
  const cleans = [];
  const draws = { manual: sinSorteo ? null : { history: ['entregado'] }, recepcion: { history: ['entregado'] } };
  const context = createContext({
    connectedOfficial: () => conectado,
    officialRequest: oficialEnCurso,
    Store: { isRemote: () => remoto },
    requestOfficialDraw: async command => { requests.push(command); },
    UI: {
      toast: (message, level) => toasts.push({ message, level }),
      confirm: async config => { confirms.push(config); return confirmar; }
    },
    drawSafely: action => { action(); return true; },
    draws,
    drawSource: conectado ? 'recepcion' : 'manual',
    Draw: { clean: draw => { cleans.push(draw); return { history: ['entregado'] }; } },
    prizeDrafts: { manual: 'Audífonos', recepcion: 'Chocolate' },
    prizeDraftKey: 'ciya2026:ruleta:premio:',
    sessionStorage: { removeItem: key => removed.push(key) },
    lastDrawFrame: 'ganador:1',
    document: { getElementById: id => id === 'ruleta-premio' ? prize : null },
    activeTab: 'ruleta',
    renderRuleta: () => rendered.lista++,
    renderStage: () => rendered.pantalla++
  });
  const codigo = funcion[0].replace(/\n\n  function renderRuleta\(\)$/, '');
  await runInContext(codigo + '\ncleanRuleta();', context);
  return { toasts, confirms, requests, removed, rendered, prize, cleans, draws,
    frame: context.lastDrawFrame, drafts: context.prizeDrafts };
}

test('el botón de limpieza existe y solo se bloquea mientras hay una operación en curso', () => {
  assert.match(stage, /<button class="btn danger wide" id="ruleta-limpiar"/);
  assert.match(stage, />Limpiar datos<\/button>/);
  assert.doesNotMatch(stage, /Limpiar datos \(prueba\)/);
  assert.match(stage, /getElementById\('ruleta-limpiar'\)\.addEventListener\('click', cleanRuleta\)/);
  assert.match(stage, /getElementById\('ruleta-limpiar'\)\.disabled = officialRequest/);
  assert.doesNotMatch(stage, /ruleta-reiniciar|connectedOfficial\(\) \|\| officialRequest/);
  assert.match(drawSourceCode, /function clean\(draw\) \{[\s\S]*?tickets: draw\.tickets[\s\S]*?snapshot: draw\.snapshot/);
  assert.doesNotMatch(drawSourceCode, /cleaned: true/);
});

test('la tabla de participantes se muestra ancha al final de la consola', () => {
  const ancho = stage.match(/<section class="card tab-panel stage-wide-panel"[\s\S]*?<\/section>/);
  assert.ok(ancho, 'falta la sección ancha de la ruleta');
  assert.match(ancho[0], /id="panel-ruleta-tabla"/);
  assert.match(ancho[0], /data-panel="ruleta"/);
  assert.match(ancho[0], /id="ruleta-historial"/);
  assert.match(ancho[0], /Participantes y premios/);
  assert.ok(stage.indexOf('id="panel-ruleta-tabla"') > stage.indexOf('id="panel-ruleta"'),
    'la tabla debe ir después del panel estrecho de controles');
  assert.match(stage, /querySelectorAll\('\[data-panel\]'\)\.forEach/);
  assert.match(ruletaCss, /\.stage-wide-panel \{ margin-top: 1rem; \}/);
  assert.match(ruletaCss, /#ruleta-historial \.table-wrap \{ max-height: 34rem/);
});

test('la ruleta queda centrada en la proyección', () => {
  const projection = ruletaCss.match(/\.stage-wheel-projection \{[\s\S]*?\n\}/);
  const figure = ruletaCss.match(/\.stage-wheel-figure \{[\s\S]*?\n\}/);
  assert.ok(projection, 'falta .stage-wheel-projection');
  assert.ok(figure, 'falta .stage-wheel-figure');
  assert.match(projection[0], /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(projection[0], /justify-items: center/);
  assert.match(figure[0], /justify-self: center/);
  assert.match(ruletaCss, /\.stage-screen:fullscreen \.stage-wheel-projection \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/);
});

test('la limpieza manual borra el premio en juego, el borrador y el cuadro anterior', async () => {
  const result = await ejecutar();
  assert.equal(result.confirms.length, 1);
  assert.equal(result.confirms[0].message, 'Se limpiarán los datos de la ruleta.');
  assert.equal(result.cleans.length, 1);
  assert.equal(result.requests.length, 0);
  assert.equal(result.draws.manual.history.length, 1);
  assert.equal(result.prize.value, '');
  assert.equal(result.drafts.manual, '');
  assert.deepEqual(result.removed, ['ciya2026:ruleta:premio:manual']);
  assert.equal(result.frame, '');
  assert.deepEqual(result.rendered, { lista: 1, pantalla: 1 });
  assert.equal(result.toasts.at(-1).message, 'Datos limpiados. Los premios entregados se conservan.');
});

test('la limpieza conectada usa el sorteo remoto, no una copia local', async () => {
  const result = await ejecutar({ conectado: true });
  assert.equal(result.requests.length, 1);
  assert.equal(result.requests[0], 'clean');
  assert.equal(result.cleans.length, 0);
  assert.equal(result.removed[0], 'ciya2026:ruleta:premio:recepcion');
  assert.equal(result.prize.value, '');
  assert.equal(result.toasts.at(-1).message, 'Datos limpiados. Los premios entregados se conservan.');
});

test('cancelar, una operación en curso o no tener sorteo no modifican nada', async () => {
  const cancelado = await ejecutar({ confirmar: false });
  assert.equal(cancelado.cleans.length, 0);
  assert.equal(cancelado.prize.value, 'Audífonos');

  const ocupado = await ejecutar({ oficialEnCurso: true });
  assert.equal(ocupado.confirms.length, 0);
  assert.equal(ocupado.cleans.length, 0);
  assert.match(ocupado.toasts[0].message, /Espera a que termine/);

  const vacio = await ejecutar({ sinSorteo: true });
  assert.equal(vacio.confirms.length, 0);
  assert.equal(vacio.cleans.length, 0);
  assert.match(vacio.toasts[0].message, /No hay una ruleta cargada/);
});
