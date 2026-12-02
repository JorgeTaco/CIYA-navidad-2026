const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const root = join(__dirname, '..', '..');
const admin = readFileSync(join(root, 'apps/web/modules/formularios-datos/js/admin.js'), 'utf8');
const store = readFileSync(join(root, 'apps/web/shared/js/store.js'), 'utf8');
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const retiro = readFileSync(join(root, 'supabase/migrations/0025_retirar_importador_v1.sql'), 'utf8');

test('Administración ya no muestra el importador de la primera versión', () => {
  assert.doesNotMatch(admin, /Importar respaldo de la primera versión/);
  assert.doesNotMatch(admin, /id="admin-import"/);
  assert.doesNotMatch(admin, /legacy-file|legacy-preview|legacy-apply|legacy-report/);
  assert.doesNotMatch(admin, /function setupImport/);
  assert.doesNotMatch(admin, /setupImport\(\)/);
  assert.doesNotMatch(admin, /setupWishReview\(\)/);
  assert.doesNotMatch(admin, /gold-print-grid/);
});

test('Store ya no expone la llamada al importador v1', () => {
  assert.doesNotMatch(store, /importLegacy/);
  assert.doesNotMatch(store, /ciya_import_v1/);
});

test('README solo conserva la referencia histórica de la migración', () => {
  assert.doesNotMatch(readme, /Administración → Importar respaldo de la primera versión/);
  assert.match(readme, /0004_legacy_import\.sql.*histórico.*RPC retirado por `0025`/);
  assert.match(readme, /El respaldo sellado de la ruleta se carga en \*\*Escenario → Respaldo local\*\*/);
});

test('la migración 0025 retira el RPC en la base', () => {
  assert.match(retiro, /revoke all on function public\.ciya_import_v1\(jsonb,text\[\],uuid\)/);
  assert.match(retiro, /drop function if exists public\.ciya_import_v1\(jsonb,text\[\],uuid\)/);
});
