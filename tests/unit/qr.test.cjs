const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { createContext, runInContext } = require('node:vm');

const QRCode = require('../../apps/web/modules/portal-linterna/js/qr-code.js');

const routeMigration = readFileSync(join(__dirname, '../../supabase/migrations/0048_ruta_qr_administracion.sql'), 'utf8');
const activities = JSON.parse(routeMigration.match(/\$qr\$\n([\s\S]*?)\n\$qr\$/)[1]);
function fixtures(kind) {
  return activities.filter(activity => activity.kind === kind).map(({ id, details }) => ({ id, ...details }));
}
const catalog = { mensajesQR: fixtures('mensaje'), trivias: fixtures('trivia'), memes: fixtures('meme') };
const flush = () => new Promise(resolve => setImmediate(resolve));


function checkFinder(matrix, row, col) {
  for (let dr = 0; dr < 7; dr++) {
    for (let dc = 0; dc < 7; dc++) {
      const expected = dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) ? 1 : 0;
      assert.equal(matrix[row + dr][col + dc], expected, `Finder en (${row + dr}, ${col + dc})`);
    }
  }
}

test('CIYA_QR_CODE genera matriz válida con patrones buscadores para URLs de mensajes', () => {
  const url = 'https://jorgetaco.github.io/CIYA-navidad-2026/qr.html?id=mensaje-solidario';
  const matrix = QRCode.encode(url);
  const size = matrix.length;
  assert.ok(size >= 29 && (size - 21) % 4 === 0);
  checkFinder(matrix, 0, 0);
  checkFinder(matrix, 0, size - 7);
  checkFinder(matrix, size - 7, 0);

  const svg = QRCode.toSvg(url, { label: 'Código QR para Mensaje solidario' });
  assert.match(svg, /^<svg class="qr-svg"/);
  assert.match(svg, /aria-label="Código QR para Mensaje solidario"/);
  assert.match(svg, /fill="#ffffff"/);
  assert.match(svg, /<path d="M/);
});

test('Administración imprime la ruta y cada código conserva un detalle público individual', async () => {
  const elements = new Map();
  const printRoute = {};
  const bodyClasses = new Set();
  const windowEvents = new Map();
  const printModes = [];
  const goldLinks = Array.from({ length: 3 }, (_, i) => ({
    slot: i + 1, secret: '12345678-1234-4234-8234-1234567890a' + i
  }));
  const slots = [{slot: 1, status: 'claimed', revision: '25', ticket_count: 3}];
  const resets = [];
  function makeEl(id) {
    const el = {
      id,
      innerHTML: '',
      hidden: false,
      textContent: '',
      isConnected: true,
      disabled: false,
      open: false,
      value: '',
      showModal() { this.open = true; },
      close() { this.open = false; },
      focus() {},
      getClientRects() { return [{}]; },
      querySelector(sel) {
        if (sel === '[data-print-route]') return printRoute;
        if (sel === 'h1') return { textContent: 'Mensaje solidario' };
        return null;
      },
      querySelectorAll(selector) { return selector === '.qr-svg' ? this.innerHTML.match(/<svg class="qr-svg"/g) || [] : []; },
      addEventListener(type, callback) { this[type + "Handler"] = callback; }
    };
    elements.set(id, el);
    return el;
  }

  ['qr-root', 'ruta-index', 'ruta-detalle', 'lista-mensajes', 'lista-trivias', 'lista-memes',
    'gold-links', 'print-gold', 'gold-print-status', 'reset-gold-tests', 'gold-test-reset-status',
    'gold-reset-dialog', 'gold-reset-slot', 'gold-reset-impact', 'gold-reset-error', 'gold-reset-confirm', 'gold-reset-cancel']
    .forEach(makeEl);

  const context = createContext({
    window: {},
    location: { href: 'https://jorgetaco.github.io/CIYA-navidad-2026/qr.html', search: '', hash: '' },
    URL: URL,
    URLSearchParams: URLSearchParams,
    document: {
      title: '',
      body: { classList: { add: name => bodyClasses.add(name), remove: name => bodyClasses.delete(name) } },
      getElementById: id => elements.get(id) || null,
      querySelectorAll: () => []
    },
    addEventListener(type, callback) { windowEvents.set(type, callback); },
    print() {
      printModes.push(bodyClasses.has('print-gold'));
      windowEvents.get('afterprint')?.();
      windowEvents.delete('afterprint');
    },
    CIYA_CONFIG: { goldTestResetUi: true },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    CIYA_UI: {
      escapeHtml: v => String(v == null ? '' : v).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c])),
      icon: name => `<span>${name}</span>`,
      initNav() {},
      toast() {},
      async requireAccount(scope) {
        assert.equal(scope, 'rutaqr');
        return true;
      }
    },
    CIYA_STORE: {
      async qrRoute() { return catalog; },
      async qrGoldPrintData() { return { goldLinks, sealed: false }; },
      async goldTestResetSlot(slot, revision) {
        if (slot === undefined) return { enabled: true, slots };
        resets.push([slot, revision]);
        return { enabled: true, slots: [], reset_slot: slot, tickets_removed: 3 };
      },
      async qrActivity(id) {
        const activity = activities.find(item => item.id === id);
        return activity && { kind: activity.kind, ...activity.details };
      }
    },
    CIYA_SOUND: { enable() {}, success() {}, beep() {} },
    CIYA_QR_CODE: QRCode
  });
  context.window = context;

  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'shared', 'js', 'data.js'), 'utf8'), context);
  runInContext(readFileSync(join(__dirname, '../../apps/web/modules/portal-linterna/js/qr-gold-admin.js'), 'utf8'), context);
  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'modules', 'portal-linterna', 'js', 'qr.js'), 'utf8'), context);

  await flush();

  const index = elements.get('ruta-index').innerHTML;
  assert.match(index, /Impresión privada de los QR Dorados/);
  assert.doesNotMatch(index, /admin\.html#admin-gold/);
  assert.match(index, /Reiniciar un QR Dorado/);
  const goldMarkup = elements.get('gold-links').innerHTML;
  assert.equal(elements.get('print-gold').disabled, false);
  for (const { slot, secret } of goldLinks) {
    const svg = QRCode.toSvg(new URL('qr.html#dorado=' + secret, context.location.href).href, {
      label: 'Código oficial del QR Dorado ' + slot, margin: 4
    });
    assert.ok(goldMarkup.includes(svg));
  }
  elements.get('print-gold').clickHandler();
  printRoute.onclick();
  assert.deepEqual(printModes, [true, false]);

  await elements.get('reset-gold-tests').clickHandler();
  assert.equal(elements.get('gold-reset-dialog').open, true);
  elements.get('gold-reset-slot').value = '1';
  elements.get('gold-reset-slot').changeHandler();
  await elements.get('gold-reset-confirm').clickHandler();
  assert.deepEqual(resets, [[1, '25']]);
  assert.equal(elements.get('gold-reset-dialog').open, false);
  assert.doesNotMatch(index, /qr-linterna|Código QR del Mar de Linternas/);
  assert.match(elements.get('qr-root').innerHTML, /href="portal\.html\?modo=linterna#linterna">Abrir Modo Linterna/);
  assert.match(index, /aria-label="Código QR del Buzón 2027"/);
  assert.doesNotMatch(index, /CIYA-ORO-0[1-3]|lista-dorados|reset-dorados/);

  const mensajesHtml = elements.get('lista-mensajes').innerHTML;
  for (const item of catalog.mensajesQR) {
    assert.ok(!mensajesHtml.includes(`href="qr.html?id=${item.id}"`), `No debe ser clickable ${item.id}`);
    assert.ok(mensajesHtml.includes(`Código QR para ${item.titulo}`), `Falta QR de ${item.id}`);
    assert.ok(!mensajesHtml.includes(item.texto.slice(0, 40)), `No debe mostrar el texto previo de ${item.id}`);
  }
  assert.match(mensajesHtml, /<svg class="qr-svg"/);

  const triviasHtml = elements.get('lista-trivias').innerHTML;
  for (const trivia of catalog.trivias) {
    assert.ok(!triviasHtml.includes(`href="qr.html?id=${trivia.id}"`), `No debe ser clickable ${trivia.id}`);
    assert.ok(triviasHtml.includes(`Código QR para trivia en ${trivia.ubicacion}`), `Falta QR de ${trivia.id}`);
    assert.ok(!triviasHtml.includes(trivia.pregunta.slice(0, 30)), `No debe mostrar la pregunta previa de ${trivia.id}`);
  }
  assert.match(triviasHtml, /<svg class="qr-svg"/);

  const memesHtml = elements.get('lista-memes').innerHTML;
  for (const meme of catalog.memes) {
    assert.ok(!memesHtml.includes(`href="qr.html?id=${meme.id}"`), `No debe ser clickable ${meme.id}`);
    assert.ok(memesHtml.includes(`Código QR para meme ${meme.plantilla}`), `Falta QR de ${meme.id}`);
    assert.ok(!memesHtml.includes(meme.texto.slice(0, 30)), `No debe mostrar el texto previo de ${meme.id}`);
  }
  assert.match(memesHtml, /<svg class="qr-svg"/);

  // Ahora simulamos escanear un QR (?id=mensaje-solidario)
  const detailElements = new Map();
  ['qr-root', 'ruta-index', 'ruta-detalle'].forEach(id => {
    detailElements.set(id, {
      id,
      innerHTML: '',
      hidden: false,
      querySelector() { return { textContent: 'Mensaje solidario' }; }
    });
  });
  const detailCtx = createContext({
    window: {},
    location: { href: 'https://jorgetaco.github.io/CIYA-navidad-2026/qr.html?id=mensaje-solidario', search: '?id=mensaje-solidario', hash: '' },
    URL: URL,
    URLSearchParams: URLSearchParams,
    document: {
      title: '',
      getElementById: id => detailElements.get(id) || null,
      querySelectorAll: () => []
    },
    addEventListener() {},
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    CIYA_UI: context.CIYA_UI,
    CIYA_STORE: context.CIYA_STORE,
    CIYA_SOUND: context.CIYA_SOUND,
    CIYA_QR_CODE: QRCode
  });
  detailCtx.window = detailCtx;
  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'shared', 'js', 'data.js'), 'utf8'), detailCtx);
  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'modules', 'portal-linterna', 'js', 'qr.js'), 'utf8'), detailCtx);

  await flush();
  const detailHtml = detailElements.get('ruta-detalle').innerHTML;
  assert.doesNotMatch(detailHtml, /href="qr.html|Imprimir códigos QR/);
  assert.match(detailHtml, /Mensaje solidario/);
  assert.match(detailHtml, /diseñando una sonrisa real/);

  // Simulamos abrir un meme (?id=meme-cheems)
  const memeElements = new Map();
  ['qr-root', 'ruta-index', 'ruta-detalle'].forEach(id => {
    memeElements.set(id, {
      id,
      innerHTML: '',
      hidden: false,
      querySelector() { return null; }
    });
  });
  const memeCtx = createContext({
    window: {},
    location: { href: 'https://jorgetaco.github.io/CIYA-navidad-2026/qr.html?id=meme-cheems', search: '?id=meme-cheems', hash: '' },
    URL: URL,
    URLSearchParams: URLSearchParams,
    document: {
      title: '',
      getElementById: id => memeElements.get(id) || null,
      querySelectorAll: () => []
    },
    addEventListener() {},
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    CIYA_UI: context.CIYA_UI,
    CIYA_STORE: context.CIYA_STORE,
    CIYA_SOUND: context.CIYA_SOUND,
    CIYA_QR_CODE: QRCode
  });
  memeCtx.window = memeCtx;
  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'shared', 'js', 'data.js'), 'utf8'), memeCtx);
  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'modules', 'portal-linterna', 'js', 'qr.js'), 'utf8'), memeCtx);

  await flush();
  const memeDetailHtml = memeElements.get('ruta-detalle').innerHTML;
  assert.match(memeDetailHtml, /modules\/portal-linterna\/media\/memes\/perro_cheems\.png/);
  assert.doesNotMatch(memeDetailHtml, /<h1>/);
  assert.doesNotMatch(memeDetailHtml, /Ingeniero diseñando el mecanismo/);
});

test('sin rol de Administración la ruta no solicita el catálogo ni muestra códigos imprimibles', async () => {
  const root = { innerHTML: '' };
  let requested;
  const context = createContext({
    location: { search: '', hash: '' },
    URLSearchParams,
    document: { getElementById: () => root },
    addEventListener() {},
    CIYA_UI: {
      escapeHtml: String,
      initNav() {},
      async requireAccount(scope) { requested = scope; return false; }
    },
    CIYA_STORE: { qrRoute: () => assert.fail('No se debe solicitar el catálogo') }
  });
  context.window = context;
  runInContext(readFileSync(join(__dirname, '../../apps/web/modules/portal-linterna/js/qr.js'), 'utf8'), context);
  await flush();
  assert.equal(requested, 'rutaqr');
  assert.match(root.innerHTML, /id="ruta-index" hidden/);
  assert.doesNotMatch(root.innerHTML, /Imprimir códigos QR|qr-sheet/);
});

test('QR Dorados: muestran el mensaje y el código oficial por separado mientras están disponibles', async () => {
  const secret = '12345678-1234-4234-8234-1234567890ab';
  const hash = '#dorado=' + secret;
  const dataFile = join(__dirname, '../../apps/web/shared/js/data.js');
  const qrFile = join(__dirname, '../../apps/web/modules/portal-linterna/js/qr.js');

  async function runQr(result, search = '', fragment = hash) {
    const ids = ['qr-root', 'ruta-index', 'ruta-detalle', 'gold-title', 'gold-status',
      'gold-reward', 'gold-code', 'gold-refresh'];
    const elements = new Map(ids.map(id => [id, {
      innerHTML: '',
      textContent: '',
      hidden: id === 'gold-reward',
      querySelector() { return null; },
      addEventListener(type, listener) { this[type] = listener; }
    }]));
    const requests = [];
    const context = createContext({
      location: {
        href: 'https://example.test/qr.html' + search + fragment,
        search,
        hash: fragment
      },
      URL, URLSearchParams,
      document: { getElementById: id => elements.get(id) },
      addEventListener() {},
      CIYA_UI: { escapeHtml: String, initNav() {} },
      CIYA_STORE: {
        configured: () => true,
        async gold(value) {
          requests.push(value);
          return typeof result === 'function' ? result() : result;
        }
      }
    });
    context.window = context;
    runInContext(readFileSync(dataFile, 'utf8'), context);
    runInContext(readFileSync(qrFile, 'utf8'), context);
    await new Promise(resolve => setImmediate(resolve));
    return { elements, requests };
  }

  for (const slot of [1, 2, 3]) {
    const code = 'CIYA-ORO-0' + slot + '-A1234F7890';
    const { elements, requests } = await runQr({ status: 'available', code });
    assert.deepEqual(requests, [secret]);
    assert.equal(elements.get('gold-title').textContent, '¡BINGO! ENCONTRASTE UN QR DORADO CIYA 2026');
    assert.equal(elements.get('gold-code').textContent, 'A1234F7890');
    assert.equal(elements.get('gold-status').hidden, true);
    assert.equal(elements.get('gold-reward').hidden, false);
    const html = elements.get('ruta-detalle').innerHTML;
    assert.match(html, /<code class="gold-code" id="gold-code"><\/code>/);
    assert.match(html, /premio instantáneo y \+3 boletos extra/);
    assert.match(html, /Toma una captura de pantalla ahora mismo y preséntate en la Mesa de Recepción Solidaria mientras el registro siga abierto/);
    assert.match(html, /válido únicamente para el primer estudiante que lo complete/);
    assert.doesNotMatch(html, /17:45|de hoy/);
  }

  const shortCode = await runQr({ status: 'available', code: 'CIYA-ORO-01' });
  assert.equal(shortCode.elements.get('gold-reward').hidden, true);

  const freshCode = 'CIYA-ORO-01-F1A2345678';
  let currentResult = { status: 'claimed' };
  const { elements, requests } = await runQr(() => currentResult);
  const refresh = elements.get('gold-refresh');
  assert.equal(refresh.hidden, false);
  currentResult = { status: 'available', code: freshCode };
  await refresh.click();
  assert.equal(elements.get('gold-code').textContent, 'F1A2345678');
  assert.equal(elements.get('gold-reward').hidden, false);
  currentResult = { status: 'scanned' };
  await refresh.click();
  assert.equal(elements.get('gold-code').textContent, '');
  assert.equal(elements.get('gold-reward').hidden, true);
  assert.equal(elements.get('gold-status').hidden, false);
  assert.deepEqual(requests, [secret, secret, secret]);

  for (const [status, message] of [
    ['invalid', 'Código no válido.'],
    ['claimed', 'Este QR Dorado ya fue canjeado.'],
    ['scanned', 'Este QR Dorado solo se puede escanear una vez. Ya no está disponible para canje.'],
    ['closed', 'Recepción ya selló los registros de canje.']
  ]) {
    const { elements } = await runQr({ status });
    assert.equal(elements.get('gold-code').textContent, '');
    assert.equal(elements.get('gold-reward').hidden, true);
    assert.equal(elements.get('gold-status').textContent, message);
  }

  const legacy = await runQr(null, '?id=dorado-1', '');
  assert.deepEqual(legacy.requests, []);
  assert.match(legacy.elements.get('ruta-detalle').innerHTML, /Escanea el QR Dorado impreso/);
  assert.doesNotMatch(legacy.elements.get('ruta-detalle').innerHTML, /CIYA-ORO-01|gold-code|de prueba/i);
});

test('RF-12: la Zona Instagrameable muestra un QR imprimible del buzón con sus tres campos obligatorios', async () => {
  const elements = ['qr-root', 'ruta-index', 'ruta-detalle', 'lista-mensajes', 'lista-trivias', 'lista-memes']
    .map(id => ({
      id,
      innerHTML: '',
      hidden: false,
      querySelector() { return { onclick: null }; },
      querySelectorAll() { return []; },
      addEventListener() {}
    }));
  const byId = id => elements.find(element => element.id === id);
  const href = 'https://jorgetaco.github.io/CIYA-navidad-2026/qr.html';
  const context = createContext({
    window: {},
    location: { href, search: '', hash: '' },
    URL,
    URLSearchParams,
    document: {
      title: '',
      getElementById: byId,
      querySelectorAll: () => []
    },
    addEventListener() {},
    CIYA_UI: { escapeHtml: String, icon: () => '', initNav() {}, async requireAccount() { return true; } },
    CIYA_STORE: { async qrRoute() { return catalog; } },
    CIYA_QR_GOLD_ADMIN: { template: () => '', setup() {} },
    CIYA_SOUND: { enable() {}, success() {}, beep() {} },
    CIYA_QR_CODE: QRCode
  });
  context.window = context;
  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'shared', 'js', 'data.js'), 'utf8'), context);
  runInContext(readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'modules', 'portal-linterna', 'js', 'qr.js'), 'utf8'), context);

  await flush();
  const zona = byId('ruta-index').innerHTML.match(/<section[^>]+id="zona-instagrameable">[\s\S]*?<\/section>/)[0];
  assert.match(zona, /Imprime este código QR y colócalo junto al Rincón Instagrameable/);
  assert.match(zona, /Código QR del Buzón 2027/);
  assert.match(zona, /Escanea con tu teléfono para abrir el buzón/);
  assert.match(zona, /href="portal\.html\?modo=buzon"/);
  const esperado = QRCode.toSvg(new URL('portal.html?modo=buzon', href).href, {
    label: 'Código QR del Buzón 2027', margin: 4
  });
  assert.ok(zona.includes(esperado), 'El QR debe codificar la URL del formulario del buzón');

  const buzon = readFileSync(join(__dirname, '..', '..', 'apps', 'web', 'modules', 'formularios-datos', 'js', 'buzon.js'), 'utf8');
  assert.match(buzon, /UI\.personLookupTemplate\('des-autor'/);
  assert.match(buzon, /autor: author\.id/);
  const roleOptions = buzon.match(/<select id="des-rol"[^>]*required[^>]*>(.*?)<\/select>/s)[1];
  assert.deepEqual(Array.from(roleOptions.matchAll(/<option value="([^"]+)"/g), (option) => option[1]), ['estudiante', 'docente']);
  assert.match(buzon, /id="des-carrera"[^>]*required/);
  assert.match(buzon, /id="des-frase"[^>]*required/);
});
