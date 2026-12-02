const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { createContext, runInContext } = require('node:vm');

const root = join(__dirname, '..', '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');
const portal = read('apps/web/modules/portal-linterna/js/portal.js');
const store = read('apps/web/shared/js/store.js');
const migration = read('supabase/migrations/0041_muro_buscar_acreditados.sql');

test('el Muro busca asistentes acreditados sin elegir un registro por adelantado', () => {
  assert.match(portal, /personLookupTemplate\('portal-wall-person'/);
  assert.match(portal, /searchPeople: Store\.searchWallPeople/);
  assert.match(portal, /Cédula o nombre del asistente acreditado/);
  assert.doesNotMatch(portal, /prefill:|\.selectByDocument\(/);
  assert.match(portal, /await Store\.action\('wall_submit',[^\n]+\n\s+lookup\.clearSelection\(\);/);
  assert.doesNotMatch(portal, /portal-wall-document/);
  assert.doesNotMatch(portal, /Usar mi cédula acreditada/);
  assert.match(store, /searchWallPeople: function \(term\)[\s\S]*?ciya_wall_people/);
});

test('la migración publica la búsqueda solo para asistentes acreditados', () => {
  assert.match(migration, /function public\.ciya_wall_people\(term text\) returns jsonb/);
  assert.match(migration, /a\.checked_in_at is not null/);
  assert.match(migration, /starts_with\(a\.cedula, query\)/);
  assert.match(migration, /limit 8/);
  assert.match(migration, /grant execute on function public\.ciya_wall_people\(text\) to anon, authenticated/);
});

function fakeDocument() {
  const elements = {};
  const make = () => ({
    value: '', hidden: true, textContent: '', innerHTML: '', disabled: false,
    listeners: {}, children: [],
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    replaceChildren() { this.children = []; },
    append(...items) { this.children.push(...items); },
    querySelector() { return this.children[0]?.button || null; },
    focus() {},
    form: { addEventListener() {}, reset() {} }
  });
  for (const id of ['search', 'search-results', 'search-status', 'missing', 'lookup', 'selected', 'identity', 'change']) {
    elements['muro-' + id] = make();
  }
  return {
    elements,
    getElementById(id) { return elements[id] || null; },
    createElement() {
      const element = make();
      element.append = function (button) { this.button = button; };
      return element;
    }
  };
}

test('selectByDocument selecciona al asistente encontrado por cédula exacta', async () => {
  const document = fakeDocument();
  const context = createContext({ window: {}, document, setTimeout, clearTimeout });
  context.window = context;
  context.CIYA_STORE = {};
  runInContext(read('apps/web/shared/js/ui.js'), context);

  const person = { cedula: '0920260901', nombre: 'Ágata Acreditada' };
  let found = [person];
  let selected = null;
  const terms = [];
  const lookup = context.CIYA_UI.bindPersonLookup('muro', {
    searchPeople: async (term) => { terms.push(term); return found; },
    renderIdentity: (item) => '<strong>' + item.nombre + '</strong><small>' + item.cedula + '</small>',
    onSelect: (item) => { selected = item; }
  });

  assert.equal(await lookup.selectByDocument('0920260901'), true);
  assert.deepEqual(terms, ['0920260901']);
  assert.equal(selected, person);
  assert.equal(lookup.input.value, '0920260901');
  assert.equal(document.elements['muro-selected'].hidden, false);
  assert.match(document.elements['muro-identity'].innerHTML, /Ágata Acreditada/);
  assert.match(document.elements['muro-identity'].innerHTML, /0920260901/);

  lookup.clearSelection();
  found = [];
  assert.equal(await lookup.selectByDocument('0920260902'), false);
  assert.equal(selected, person);
  assert.equal(document.elements['muro-selected'].hidden, true);
});
