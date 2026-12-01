const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { createContext, runInContext } = require('node:vm');

function fixture({ storage = new Map(), tabStorage = new Map(), random = [] } = {}) {
  let randomCalls = 0;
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
    crypto: { getRandomValues: values => { values[0] = random[randomCalls++] ?? 0; return values; } }
  });
  const files = [
    join(__dirname, '..', '..', 'apps', 'web', 'shared', 'js', 'data.js'),
    join(__dirname, '..', '..', 'apps', 'web', 'modules', 'pantalla-gigante', 'js', 'draw.js')
  ];
  for (const filename of files) {
    runInContext(readFileSync(filename, 'utf8'), context);
  }
  const careers = context.window.CIYA_DATA.carreras;
  const ticket = (number, person, nombre) => ({ number: 'CIYA-2026-' + String(number).padStart(6, '0'), person, nombre });
  const personA = '11111111-1111-4111-8111-111111111111';
  const personB = '22222222-2222-4222-8222-222222222222';
  return {
    draw: context.window.CIYA_DRAW,
    storage,
    tabStorage,
    randomCalls: () => randomCalls,
    snapshot: {
      version: 2, event: 'ciya-navidad-2026', sealedAt: '2026-12-04T17:45:00-05:00',
      ranking: careers.map(career => ({ id: career.id, puntos: 0, juguetes: 0, caramelos: 0, total: 0, donantes: 0, puesto: 1 })),
      tickets: [ticket(1, personA, 'Ana'), ticket(2, personA, 'Ana'), ticket(3, personB, 'Beto')]
    },
    personA,
    personB
  };
}

test('la ruleta distingue boletos antiguos con más de seis dígitos', () => {
  const { draw, snapshot } = fixture();
  snapshot.tickets[0].number = 'CIYA-0000000000000000001';
  snapshot.tickets[1].number = 'CIYA-0000000000001000001';
  assert.doesNotThrow(() => draw.install(snapshot));
  snapshot.tickets[2].number = 'CIYA-2026-1000001';
  assert.throws(() => draw.install(snapshot), /boleto inválido o duplicado/);
});

test('la lista manual permite agregar y quitar nombres y se conserva en la pestaña', () => {
  const { draw, snapshot, storage, tabStorage } = fixture();
  draw.install(snapshot);
  let manual = draw.addParticipant(draw.loadManual(), '  Ana   Solís  ');
  assert.equal(manual.tickets[0].nombre, 'Ana Solís');
  assert.throws(() => draw.addParticipant(manual, 'ANA SOLÍS'), /ya está en la lista/);
  assert.throws(() => draw.addParticipant(manual, '   '), /1 a 120/);

  manual = draw.addParticipant(manual, 'Juan Paredes');
  manual = draw.removeParticipant(manual, manual.tickets[1].number);
  const opened = fixture({ storage, tabStorage }).draw;
  assert.equal(opened.loadManual().tickets.length, 1);
  assert.equal(opened.load().snapshot.tickets.length, 3);
  assert.equal(fixture({ storage }).draw.loadManual().tickets.length, 0);
});

test('el premio manual se conserva al volver a girar y el ganador queda fuera de esa lista', () => {
  const { draw, storage, tabStorage } = fixture({ random: [0, 0] });
  let manual = draw.addParticipant(draw.loadManual(), 'Ana');
  manual = draw.addParticipant(manual, 'Beto');
  const drawTime = 10000;
  const pending = draw.start(manual, drawTime, 'Audífonos');
  assert.equal(pending.current.premio, 'Audífonos');
  assert.throws(() => draw.addParticipant(pending, 'Caro'), /Termina el giro/);
  const shown = draw.reveal(pending, drawTime + draw.spinDurationMs);
  const absence = draw.finish(shown, 'ausente', drawTime + 5000);
  const next = draw.start(absence, drawTime + 5000);
  assert.equal(next.current.nombre, 'Beto');
  assert.equal(next.current.premio, 'Audífonos');
  const finished = draw.finish(draw.reveal(next, drawTime + 9500), 'entregado', drawTime + 10000);
  assert.equal(finished.lastWinner.nombre, 'Beto');
  const opened = fixture({ storage, tabStorage }).draw;
  assert.equal(opened.load(), null);
  assert.deepEqual(Array.from(opened.eligible(opened.loadManual()), ticket => ticket.nombre), ['Ana']);
  assert.throws(() => draw.removeParticipant(finished, finished.lastWinner.number), /ya recibió/);
});

test('recupera el resultado y gira de nuevo al vencer los 45 segundos', () => {
  const { draw, snapshot, personA, personB } = fixture();
  const start = 10000;
  draw.start(draw.install(snapshot), start, 'Chocolate');
  let state = draw.load();
  assert.equal(state.current.person, personA);
  assert.equal(state.current.expiresAt, null);
  assert.equal(draw.finish(state, 'entregado', start + 3000), state);
  const revealed = start + 7500;
  state = draw.reveal(state, revealed);
  assert.equal(state.current.expiresAt - revealed, 45000);
  state = draw.finish(state, 'entregado', state.current.expiresAt);
  assert.equal(state.history[0].estado, 'sin comparecencia');
  assert.equal(state.retry, true);
  const next = draw.start(draw.load(), start + 50000);
  assert.equal(next.current.person, personB);
  assert.equal(next.current.premio, 'Chocolate');
});

test('un estudiante premiado queda fuera con todos sus boletos', () => {
  const { draw, snapshot, personB } = fixture();
  const start = 5000;
  const state = draw.start(draw.install(snapshot), start);
  draw.finish(draw.reveal(state, start + 4100), 'entregado', start + 10000);
  assert.equal(draw.eligible(draw.load()).length, 1);
  assert.equal(draw.eligible(draw.load())[0].person, personB);
  assert.equal(draw.install(snapshot, draw.load()).history.length, 1);
});

test('la rueda recupera los boletos del giro ganador después de entregar el premio', () => {
  const { draw, snapshot, storage } = fixture({ random: [1] });
  const pending = draw.start(draw.install(snapshot), 1000, 'Chocolate');
  assert.equal(pending.current.number, snapshot.tickets[1].number);
  const withoutWheel = { ...pending, wheel: undefined };
  assert.equal(draw.wheel(withoutWheel).index, 1);
  assert.deepEqual(Array.from(draw.wheel(withoutWheel).names), ['Ana', 'Ana', 'Beto']);

  const shown = draw.reveal(pending, 1000 + draw.spinDurationMs);
  draw.finish(shown, 'entregado', 2000 + draw.spinDurationMs);
  const reloaded = fixture({ storage }).draw;
  const saved = reloaded.load();
  assert.equal(reloaded.eligible(saved).length, 1);
  assert.equal(reloaded.wheel(saved).total, 3);
  assert.equal(reloaded.wheel(saved).index, 1);
  assert.deepEqual(Array.from(reloaded.wheel(saved).names), ['Ana', 'Ana', 'Beto']);
});

test('la rueda con muchos boletos muestra páginas de titulares e incluye al ganador', () => {
  const { draw, snapshot } = fixture({ random: [24] });
  snapshot.tickets = Array.from({ length: 27 }, (_, index) => ({
    ...snapshot.tickets[index % snapshot.tickets.length],
    number: 'CIYA-2026-' + String(index + 1).padStart(6, '0'),
    nombre: 'Estudiante ' + (index + 1)
  }));
  const installed = draw.install(snapshot);
  assert.equal(draw.wheel(installed, 0).names[0], 'Estudiante 1');
  assert.equal(draw.wheel(installed, 1).names[0], 'Estudiante 13');
  assert.equal(draw.wheel(installed, 2).names.length, 3);
  const projected = draw.fullWheel(installed);
  assert.equal(projected.index, -1);
  assert.deepEqual(Array.from(projected.names), snapshot.tickets.map((ticket) => ticket.nombre));

  const pending = draw.start(installed, 1000);
  const layout = draw.wheel(pending);
  assert.equal(layout.total, 27);
  assert.equal(layout.index, 24);
  assert.equal(layout.names.length, 12);
  assert.equal(layout.names[layout.index - layout.offset], 'Estudiante 25');
  assert.equal(pending.current.number, snapshot.tickets[24].number);

  const legacy = { ...pending, wheel: { total: 27, index: 24, names: [] } };
  assert.deepEqual(draw.wheel(legacy), layout);
  assert.equal(draw.fullWheel(legacy).index, 24);
  assert.deepEqual(draw.fullWheel(legacy).names, projected.names);
  const revealed = draw.reveal(legacy, 1000 + draw.spinDurationMs);
  const delivered = draw.finish(revealed, 'entregado', 2000 + draw.spinDurationMs);
  const restored = draw.wheel(delivered);
  assert.equal(restored.names[restored.index - restored.offset], 'Estudiante 25');
  const fullResult = draw.fullWheel(delivered);
  assert.equal(fullResult.names[fullResult.index], 'Estudiante 25');
  assert.deepEqual(fullResult.names, projected.names);
});

test('la limpieza devuelve los boletos salvo el entregado, sin reabrir Recepción', () => {
  const { draw, snapshot, storage, tabStorage } = fixture({ random: [0, 0] });
  draw.install(snapshot);
  let manual = draw.addParticipant(draw.loadManual(), 'Ana');
  manual = draw.addParticipant(manual, 'Beto');
  const pending = draw.start(manual, 1000, 'Audífonos');
  const delivered = draw.finish(draw.reveal(pending, 1000 + draw.spinDurationMs), 'entregado', 2000);
  const cleaned = draw.clean(delivered);
  assert.equal(cleaned.tickets.length, 2);
  assert.equal(cleaned.nextNumber, 3);
  assert.equal(cleaned.history.length, 1);
  assert.equal(cleaned.history[0].estado, 'entregado');
  assert.equal(cleaned.current, null);
  assert.equal(cleaned.retry, false);
  assert.equal(draw.eligible(cleaned).length, 1);
  assert.equal(draw.eligible(cleaned)[0].nombre, 'Beto');
  assert.equal(fixture({ tabStorage }).draw.loadManual().tickets.length, 2);

  let official = draw.start(draw.load(), 1000, 'Chocolate');
  official = draw.finish(draw.reveal(official, 1000 + draw.spinDurationMs), 'entregado', 2000);
  const officialCleaned = draw.clean(official);
  assert.equal(officialCleaned.history.length, 1);
  assert.equal(officialCleaned.cleaned, undefined);
  assert.equal(officialCleaned.current, null);
  assert.equal(draw.eligible(officialCleaned).length, 1);
  const reloaded = fixture({ storage }).draw.load();
  assert.equal(reloaded.cleaned, undefined);
  assert.equal(draw.eligible(reloaded).length, 1);
  const again = draw.start(reloaded, 3000, 'Otro premio');
  assert.equal(again.current.nombre, 'Beto');
});

test('rechaza un respaldo con un boleto duplicado', () => {
  const { draw, snapshot } = fixture();
  snapshot.tickets.push({ ...snapshot.tickets[0] });
  assert.throws(() => draw.install(snapshot), /duplicado/);
});

test('el ranking, los deseos y todos los boletos se recuperan desde otro contexto sin red', () => {
  const { draw, snapshot, storage } = fixture();
  Object.assign(snapshot.ranking[0], { juguetes: 2, caramelos: 1, total: 3, puntos: 12, donantes: 2 });
  snapshot.wishes = [{ nombre: 'Participante', rol: 'estudiante', carrera: 'Sistemas', frase: 'Deseo de ensayo' }];
  draw.install(snapshot);
  const recovered = fixture({ storage }).draw.load();
  assert.deepEqual(JSON.parse(JSON.stringify(recovered.snapshot)), JSON.parse(JSON.stringify(snapshot)));
});

test('la recarga conserva el plazo iniciado y un intento de revelación no lo renueva', () => {
  const { draw, snapshot, storage } = fixture();
  const pending = draw.start(draw.install(snapshot), 10000);
  assert.equal(draw.reveal(pending, 14099), pending);
  const shown = draw.reveal(pending, 14100);
  const fresh = fixture({ storage }).draw;
  const restored = fresh.load();
  assert.equal(restored.current.expiresAt, shown.current.expiresAt);
  assert.equal(fresh.reveal(restored, 30000), restored);
  assert.equal(fresh.finish(restored, 'entregado', restored.current.expiresAt - 1).history[0].estado, 'entregado');
});

test('cada boleto adicional ocupa una posición independiente en el sorteo', () => {
  for (const position of [0, 1, 2]) {
    const { draw, snapshot } = fixture({ random: [position] });
    const winner = draw.start(draw.install(snapshot), 0).current;
    assert.equal(winner.number, snapshot.tickets[position].number);
  }
});

test('descarta una muestra aleatoria fuera del rango para evitar sesgo', () => {
  const { draw, snapshot, randomCalls, personB } = fixture({ random: [0xffffffff, 2] });
  assert.equal(draw.start(draw.install(snapshot), 0).current.person, personB);
  assert.equal(randomCalls(), 2);
});

test('un giro pendiente no se reemplaza con un segundo clic', () => {
  const { draw, snapshot, randomCalls } = fixture();
  const pending = draw.start(draw.install(snapshot), 0, 'Chocolate');
  assert.equal(draw.start(pending, 1000, 'Otro premio'), pending);
  assert.equal(randomCalls(), 1);
});

test('la ausencia excluye todos los boletos del mismo estudiante para ese premio', () => {
  const { draw, snapshot, personA, personB } = fixture();
  const pending = draw.reveal(draw.start(draw.install(snapshot), 0, 'Chocolate'), 4100);
  const absent = draw.finish(pending, 'ausente', 5000);
  assert.equal(draw.eligible(absent).length, 1);
  const retry = draw.start(absent, 5000);
  assert.equal(retry.current.person, personB);
  assert.equal(retry.current.premio, 'Chocolate');
  const paid = draw.finish(draw.reveal(retry, 9100), 'entregado', 10000);
  assert.equal(draw.eligible(paid).length, 2);
  assert.ok(draw.eligible(paid).every(ticket => ticket.person === personA));
});

test('detiene el reintento cuando todos los candidatos están ausentes', () => {
  const { draw, snapshot } = fixture();
  snapshot.tickets.pop();
  const pending = draw.reveal(draw.start(draw.install(snapshot), 0), 4100);
  const absent = draw.finish(pending, 'ausente', 5000);
  const exhausted = draw.start(absent, 5100);
  assert.equal(exhausted.current, null);
  assert.equal(exhausted.retry, false);
  assert.equal(exhausted.history.length, 1);
});

test('un respaldo vacío permite ver el marcador y no inicia un giro', () => {
  const { draw, snapshot, randomCalls } = fixture();
  snapshot.tickets = [];
  const installed = draw.install(snapshot);
  assert.equal(draw.start(installed, 0), installed);
  assert.equal(randomCalls(), 0);
});

test('el respaldo de contingencia excluye a los ganadores del sorteo conectado', () => {
  const { draw, snapshot, personA } = fixture();
  const installed = draw.install(snapshot);
  const refreshed = draw.install({ ...snapshot, awarded: [personA] }, installed);
  assert.deepEqual(Array.from(draw.eligible(refreshed), ticket => ticket.nombre), ['Beto']);
  assert.equal(draw.install(snapshot, refreshed), refreshed);
});

test('reimportar el mismo respaldo conserva el giro y otro respaldo no lo sobrescribe', () => {
  const { draw, snapshot } = fixture();
  const pending = draw.start(draw.install(snapshot), 0);
  assert.equal(draw.install(snapshot, pending), pending);
  assert.throws(() => draw.install({ ...snapshot, sealedAt: '2026-12-04T17:46:00-05:00' }, pending), /otro respaldo/);
  assert.equal(draw.load().current.number, pending.current.number);
});

test('un respaldo de un nuevo cierre conserva los premios previos y admite nuevos boletos entre giros', () => {
  const { draw, snapshot, personA } = fixture();
  const pending = draw.start(draw.install(snapshot), 0, 'Chocolate');
  const finished = draw.finish(draw.reveal(pending, 4100), 'entregado', 5000);
  const updated = { ...snapshot, sealedAt: '2026-12-04T17:47:00-05:00', tickets: [
    ...snapshot.tickets,
    { number: 'CIYA-2026-000004', person: personA, nombre: 'Ana' },
    { number: 'CIYA-2026-000005', person: '33333333-3333-4333-8333-333333333333', nombre: 'Caro' }
  ] };
  const installed = draw.install(updated, finished);
  assert.equal(installed.history.length, 1);
  assert.equal(installed.lastWinner.premio, 'Chocolate');
  assert.deepEqual(Array.from(draw.eligible(installed), ticket => ticket.nombre), ['Beto', 'Caro']);
  assert.throws(() => draw.install(snapshot, installed), /cierre más reciente/);
});

for (const [label, mutate, message] of [
  ['versión antigua', snapshot => { snapshot.version = 1; }, /versión 2/],
  ['otro evento', snapshot => { snapshot.event = 'otro-evento'; }, /versión 2/],
  ['fecha de sellado inválida', snapshot => { snapshot.sealedAt = 'fecha'; }, /versión 2/],
  ['carrera faltante', snapshot => { snapshot.ranking.pop(); }, /versión 2/],
  ['carrera duplicada', snapshot => { snapshot.ranking[1].id = snapshot.ranking[0].id; }, /marcador/],
  ['puntaje que no coincide con las donaciones', snapshot => { snapshot.ranking[0].puntos = 3; }, /marcador/],
  ['total de aportes incorrecto', snapshot => { snapshot.ranking[0].total = 2; }, /marcador/],
  ['cantidad negativa', snapshot => { snapshot.ranking[0].donantes = -1; }, /marcador/],
  ['deseo aprobado incompleto', snapshot => { snapshot.wishes = [{ frase: 'Ensayo' }]; }, /versión 2/],
  ['número de boleto incorrecto', snapshot => { snapshot.tickets[0].number = 'CIYA-1'; }, /boleto inválido/],
  ['identificador de participante inválido', snapshot => { snapshot.tickets[0].person = '-'.repeat(36); }, /boleto inválido/],
  ['nombre de participante vacío', snapshot => { snapshot.tickets[0].nombre = ' '; }, /boleto inválido/]
]) {
  test('rechaza un respaldo offline con ' + label, () => {
    const { draw, snapshot } = fixture();
    mutate(snapshot);
    assert.throws(() => draw.install(snapshot), message);
    assert.equal(draw.load(), null);
  });
}

test('acepta el código de boleto representativo del evento', () => {
  const { draw, snapshot } = fixture();
  const installed = draw.install(snapshot);
  assert.deepEqual(installed.snapshot.tickets.map(ticket => ticket.number),
    ['CIYA-2026-000001', 'CIYA-2026-000002', 'CIYA-2026-000003']);
  assert.equal(draw.start(installed, 0).current.number, 'CIYA-2026-000001');
});

test('un boleto antiguo y su equivalente nuevo cuentan como duplicado', () => {
  const { draw, snapshot } = fixture();
  snapshot.tickets[1].number = 'CIYA-' + String(1).padStart(19, '0');
  assert.throws(() => draw.install(snapshot), /boleto inválido o duplicado/);
});

test('rechaza un estado guardado que apunta a un boleto ausente', () => {
  const { draw, snapshot, storage } = fixture();
  const pending = draw.start(draw.install(snapshot), 0);
  pending.current.number = 'CIYA-2026-999999';
  storage.set('ciya2026:draw:v2', JSON.stringify(pending));
  assert.throws(() => fixture({ storage }).draw.load(), /avance guardado/);
});

test('una escritura local fallida no deja un giro a medio guardar', () => {
  const storage = new Map();
  const { draw, snapshot } = fixture({ storage });
  const installed = draw.install(snapshot);
  storage.set = () => { throw new Error('Almacenamiento lleno'); };
  assert.throws(() => draw.start(installed, 0), /Almacenamiento lleno/);
  assert.equal(draw.load().current, null);
});
