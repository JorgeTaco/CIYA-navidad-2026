const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { createContext, runInContext } = require('node:vm');

const root = join(__dirname, '..', '..');
const stage = readFileSync(join(root, 'apps/web/modules/pantalla-gigante/js/escenario.js'), 'utf8');
const downloadCode = stage.slice(
  stage.indexOf('  function canDownloadOfficialSnapshot'),
  stage.indexOf('  function renderOfficialInstructions')
);
const connectedCode = stage.slice(
  stage.indexOf('  function connectedOfficial'),
  stage.indexOf('  function syncOfficialDraw')
);
const syncCode = stage.slice(
  stage.indexOf('  function syncOfficialDraw'),
  stage.indexOf('  async function requestOfficialDraw')
);

function drawFixture() {
  const storage = new Map();
  const tabStorage = new Map();
  const context = createContext({
    window: {},
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    },
    sessionStorage: {
      getItem: key => tabStorage.get(key) ?? null,
      setItem: (key, value) => tabStorage.set(key, value),
      removeItem: key => tabStorage.delete(key)
    },
    crypto: { getRandomValues: values => { values[0] = 0; return values; } }
  });
  for (const file of ['shared/js/data.js', 'modules/pantalla-gigante/js/draw.js']) {
    runInContext(readFileSync(join(root, 'apps/web', file), 'utf8'), context);
  }
  return context;
}

test('el archivo y el botón de respaldo están habilitados', () => {
  assert.doesNotMatch(stage, /getElementById\('backup-load'\)\.disabled = !localMode/);
  assert.doesNotMatch(stage, /getElementById\('backup-file'\)\.disabled = !localMode/);
  assert.match(stage, /draws\.recepcion = Draw\.install\(snapshot\)/);
  assert.match(stage, /backupLoaded = true/);
  assert.match(stage, /El giro usa este archivo en esta pestaña/);
  assert.match(stage, /input\.value = ''/);
});

test('el JSON descargado vuelve a cargarse en la ruleta', () => {
  const context = drawFixture();
  const person = '11111111-1111-4111-8111-111111111111';
  const snapshot = {
    version: 2, event: 'ciya-navidad-2026', sealedAt: '2026-12-04T17:45:00-05:00',
    ranking: context.window.CIYA_DATA.carreras.map(career => ({
      id: career.id, puntos: 0, juguetes: 0, caramelos: 0, total: 0, donantes: 0, puesto: 1
    })),
    tickets: [{ number: 'CIYA-2026-000001', person, nombre: 'Ana' }]
  };
  const downloaded = {};
  const toasts = [];
  const topDonationCourses = [
    { carrera: 'sistemas', ciclo: 'ciclo2', paralelo: 'A', juguetes: 2, caramelos: 3, viveres: 8, total: 13 }
  ];
  Object.assign(context, {
    localMode: false,
    backupLoaded: false,
    officialRequest: false,
    officialSnapshot: () => snapshot,
    Store: { get: () => ({ snapshot, topDonationCourses }) },
    draws: { recepcion: { history: [{ estado: 'entregado', person }] } },
    UI: {
      toast: (...args) => toasts.push(args),
      download: (filename, content) => Object.assign(downloaded, { filename, content })
    }
  });
  runInContext(downloadCode, context);

  assert.equal(context.canDownloadOfficialSnapshot(), true);
  context.downloadOfficialSnapshot();
  assert.equal(downloaded.filename, 'ciya2026-escenario-v2.json');
  const backup = JSON.parse(downloaded.content);
  assert.deepEqual(backup.awarded, [person]);
  assert.deepEqual(backup.topDonationCourses, topDonationCourses);
  assert.deepEqual(toasts, []);

  const draw = context.window.CIYA_DRAW;
  const previous = draw.install({ ...snapshot, awarded: [person] });
  const installed = draw.install(backup, previous);
  assert.equal(installed.snapshot.tickets[0].number, 'CIYA-2026-000001');
  assert.deepEqual(installed.snapshot.topDonationCourses, topDonationCourses);
  assert.equal(draw.eligible(installed).length, 0);
  assert.deepEqual(draw.install(snapshot, installed).snapshot.topDonationCourses, topDonationCourses);
});

test('un respaldo cargado desactiva el mando conectado sin perder el giro local', () => {
  const context = createContext({ localMode: false, backupLoaded: false, drawSource: 'recepcion' });
  runInContext(connectedCode, context);
  assert.equal(context.connectedOfficial(), true);
  context.backupLoaded = true;
  assert.equal(context.connectedOfficial(), false);

  const stateContext = createContext({
    localMode: false,
    backupLoaded: true,
    draws: { recepcion: { revision: 1, snapshot: { origen: 'local' } } }
  });
  runInContext(syncCode, stateContext);
  const remote = { officialDraw: { revision: 99, current: null }, snapshot: { origen: 'remoto' } };
  stateContext.syncOfficialDraw(remote);
  assert.equal(stateContext.draws.recepcion.revision, 1);
  stateContext.backupLoaded = false;
  stateContext.syncOfficialDraw(remote);
  assert.equal(stateContext.draws.recepcion.revision, 99);
});
