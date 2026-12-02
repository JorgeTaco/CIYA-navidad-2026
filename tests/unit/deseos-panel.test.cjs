const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const root = join(__dirname, '..', '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');
const admin = read('apps/web/modules/formularios-datos/js/admin.js');
const deseos = read('apps/web/modules/formularios-datos/js/deseos.js');
const ui = read('apps/web/shared/js/ui.js');
const page = read('apps/web/deseos.html');
const migration = read('supabase/migrations/0040_rol_deseos_buzon.sql');

test('Administración usa la consulta compartida del Buzón', () => {
  assert.match(admin, /Wishes\.sectionTemplate\(\)/);
  assert.match(admin, /Wishes\.setup\(\)/);
  assert.doesNotMatch(admin, /setupWishReview\(\)/);
  assert.doesNotMatch(admin, /exportDeseos/);
  assert.doesNotMatch(admin, /lista-deseos/);
  assert.doesNotMatch(admin, /data-wish-filter/);
  assert.doesNotMatch(admin, /discard-wish-dialog/);
  assert.match(deseos, /if \(!canModerate\) return;[\s\S]*?setupDiscardDialog\(\)/);
});

test('El panel de Deseos tiene su propio módulo y se abre con su rol', () => {
  assert.match(deseos, /function setupWishReview\(\)/);
  assert.match(deseos, /function exportDeseos\(onlyApproved\)/);
  assert.match(deseos, /Store\.action\('moderate'/);
  assert.match(deseos, /UI\.requireAccount\('deseos', 'Deseos 2027'\)/);
  assert.match(deseos, /Store\.init\('deseos'\)/);
  assert.match(deseos, /window\.CIYA_DESIOS/);
});

test('Deseos 2027 aparece como tarjeta de sesión con rol propio', () => {
  assert.match(ui, /deseos: \{[\s\S]*?href: 'deseos\.html'[\s\S]*?requiredRole: 'deseos'/);
  assert.match(ui, /const staffPanels = \[[^\]]*'deseos'\]/);
});

test('La página del panel carga el módulo de deseos', () => {
  assert.match(page, /id="deseos-root"/);
  assert.match(page, /modules\/formularios-datos\/js\/deseos\.js/);
  assert.match(page, /modules\/formularios-datos\/css\/deseos\.css/);
});

test('La migración 0040 separa el permiso de moderación', () => {
  assert.match(migration, /check \(panel in \('recepcion','escenario','admin','deseos'\)\)/);
  assert.match(migration, /when 'moderate' then perform ciya\.require_role\('deseos'\)/);
  assert.match(migration, /when 'door' then perform ciya\.require_role\('admin'\)/);
  assert.match(migration, /if panel = 'deseos' then[\s\S]*?perform ciya\.require_role\('deseos'\)/);
  assert.match(migration, /begin;/);
  assert.match(migration, /commit;/);
});
