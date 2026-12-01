const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const root = join(__dirname, '../../apps/web');
const uiSource = readFileSync(join(root, 'shared/js/ui.js'), 'utf8');
const recepcion = readFileSync(join(root, 'modules/formularios-datos/js/recepcion.js'), 'utf8');
const escenario = readFileSync(join(root, 'modules/pantalla-gigante/js/escenario.js'), 'utf8');

const funcion = uiSource.match(/  function confirmDialog\(options\) \{[\s\S]*?\n  \}\n\n  let syncPaintTimer/);

function boton() {
  const handlers = [];
  return {
    handlers,
    focused: false,
    addEventListener(type, callback) { if (type === 'click') handlers.push(callback); },
    click() { handlers.forEach(callback => callback({ target: this })); },
    focus() { this.focused = true; }
  };
}

function abrir(config) {
  assert.ok(funcion, 'falta confirmDialog() en ui.js');
  const docListeners = [];
  const overlays = [];
  const accept = boton();
  const cancel = boton();
  const document = {
    body: { appendChild(node) { overlays.push(node); } },
    createElement() {
      const listeners = [];
      return {
        className: '', innerHTML: '', parent: null, removed: false,
        buttons: { '[data-accept]': accept, '[data-cancel]': cancel },
        addEventListener(type, callback) { if (type === 'click') listeners.push(callback); },
        removeEventListener(type, callback) {
          const index = listeners.indexOf(callback);
          if (index >= 0) listeners.splice(index, 1);
        },
        querySelector(selector) { return this.buttons[selector] || null; },
        remove() { this.removed = true; },
        click(target) { listeners.slice().forEach(callback => callback({ target })); },
        listeners
      };
    },
    addEventListener(type, callback) { if (type === 'keydown') docListeners.push(callback); },
    removeEventListener(type, callback) {
      const index = docListeners.indexOf(callback);
      if (index >= 0) docListeners.splice(index, 1);
    }
  };
  const codigo = funcion[0].replace(/\n\n  let syncPaintTimer$/, '');
  const promesa = runInNewContext(codigo + '\nconfirmDialog(' + JSON.stringify(config) + ');',
    { document, escapeHtml: value => String(value == null ? '' : value).replace(/[<>&"']/g, '&') });
  return { promesa, overlay: overlays[0], accept, cancel, docListeners };
}

test('el diálogo confirmado dentro de la app se cierra y resuelve true', async () => {
  const f = abrir({ title: 'Sellar', message: '¿Continuar?' });
  assert.equal(f.overlay.className, 'pin-overlay');
  assert.match(f.overlay.innerHTML, /role="dialog" aria-modal="true"/);
  assert.match(f.overlay.innerHTML, /class="btn primary"/);
  assert.equal(f.accept.focused, true);
  f.accept.click();
  assert.equal(await f.promesa, true);
  assert.equal(f.overlay.removed, true);
  assert.deepEqual(f.docListeners, []);
});

test('cancelar, Escape y pulsar fuera resuelven false sin tocar el contenido', async () => {
  const cancelado = abrir({ title: 'Sellar' });
  cancelado.cancel.click();
  assert.equal(await cancelado.promesa, false);

  const escape = abrir({ title: 'Sellar' });
  const onKeydown = escape.docListeners[0];
  onKeydown({ key: 'Escape', preventDefault() {} });
  assert.equal(await escape.promesa, false);
  assert.equal(escape.overlay.removed, true);

  const fuera = abrir({ title: 'Sellar' });
  fuera.overlay.click(fuera.overlay);
  assert.equal(await fuera.promesa, false);

  const dentro = abrir({ title: 'Sellar' });
  dentro.overlay.click({});
  let resuelto = false;
  dentro.promesa.then(() => { resuelto = true; });
  await Promise.resolve();
  assert.equal(resuelto, false, 'pulsar dentro del cuadro no debe cerrarlo');
  dentro.accept.click();
  assert.equal(await dentro.promesa, true);
});

test('el diálogo peligroso resalta Cancelar y Escenario confirma el cierre y la reapertura', async () => {
  const f = abrir({ title: 'Sellar', message: 'Cierre', danger: true, cancel: 'Volver', accept: 'Sellar' });
  assert.match(f.overlay.innerHTML, /class="btn danger"/);
  assert.match(f.overlay.innerHTML, />Volver<\/button>/);
  assert.equal(f.cancel.focused, true);
  f.cancel.click();
  assert.equal(await f.promesa, false);

  assert.doesNotMatch(recepcion, /!\s*confirm\(/);
  assert.doesNotMatch(recepcion, /id="btn-(cerrar|abrir)"/);
  assert.match(escenario, /await UI\.confirm\(\{\s*title: 'Sellar la recepción'/);
  assert.match(escenario, /await UI\.confirm\(\{\s*title: 'Abrir Recepción'/);
  assert.match(uiSource, /confirm: confirmDialog/);
});
