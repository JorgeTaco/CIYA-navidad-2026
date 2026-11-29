const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const root = join(__dirname, '..', '..');
const draw = readFileSync(join(root, 'apps/web/modules/pantalla-gigante/js/draw.js'), 'utf8');
const migration = readFileSync(join(root, 'supabase/migrations/0024_codigo_boleto_representativo.sql'), 'utf8');

test('la ruleta admite el código del evento y el formato anterior', () => {
  assert.match(draw, /CIYA-2026-\\d\{6,\}/);
  assert.match(draw, /ticketKey\(ticket\.number\)/);
  assert.match(draw, /legacy\[1\]\.slice\(-6\)/);
});

test('la migración genera y convierte los boletos al formato nuevo', () => {
  assert.match(migration, /'CIYA-2026-' \|\| lpad\(ticket_id::text, 6, '0'\)/);
  assert.match(migration, /lpad\(right\(value, 6\), 6, '0'\)/);
  assert.match(migration, /create or replace function ciya\.ticket_list/);
  assert.match(migration, /create or replace function ciya\.snapshot/);
  assert.match(migration, /update ciya\.receipts/);
  assert.match(migration, /update ciya\.requests/);
  assert.match(migration, /update ciya\.event/);
  assert.doesNotMatch(migration, /FM0000000000000000000/);
});

test('el consecutivo ilustrativo es corto y legible', () => {
  assert.equal('CIYA-2026-' + String(12).padStart(6, '0'), 'CIYA-2026-000012');
});
