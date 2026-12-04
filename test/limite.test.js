import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1Falsa } from './d1-falsa.js';
import { diaUTC, claveIP, revisarLimites, registrarUso, LIMITE_PERSONA, TOPE_NEURONAS } from '../lib/limite.js';

test('constantes del spec', () => {
  assert.equal(LIMITE_PERSONA, 8);
  assert.equal(TOPE_NEURONAS, 9000);
});

test('diaUTC usa la fecha UTC, no la local', () => {
  assert.equal(diaUTC(new Date('2026-12-04T23:30:00-03:00')), '2026-12-05');
  assert.equal(diaUTC(new Date('2026-12-04T10:00:00Z')), '2026-12-04');
});

test('claveIP es determinista, hexadecimal y cambia con el día', async () => {
  const a = await claveIP('190.1.2.3', '2026-12-04', 'sal');
  assert.equal(a, await claveIP('190.1.2.3', '2026-12-04', 'sal'));
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, await claveIP('190.1.2.3', '2026-12-05', 'sal'));
  assert.ok(!a.includes('190'));
});

test('la persona puede hacer 8 análisis y el 9.º se bloquea', async () => {
  const db = d1Falsa();
  for (let i = 0; i < 8; i++) {
    assert.deepEqual(await revisarLimites(db, 'k1', '2026-12-04'), { ok: true });
    await registrarUso(db, 'k1', '2026-12-04', 12);
  }
  assert.deepEqual(await revisarLimites(db, 'k1', '2026-12-04'), { ok: false, motivo: 'persona' });
});

test('el límite de una persona no afecta a otra ni al día siguiente', async () => {
  const db = d1Falsa();
  for (let i = 0; i < 8; i++) await registrarUso(db, 'k1', '2026-12-04', 12);
  assert.deepEqual(await revisarLimites(db, 'k2', '2026-12-04'), { ok: true });
  assert.deepEqual(await revisarLimites(db, 'k1', '2026-12-05'), { ok: true });
});

test('al llegar a 9.000 neuronas en el día se corta para todos', async () => {
  const db = d1Falsa();
  await registrarUso(db, 'a', '2026-12-04', 8990.5);
  assert.deepEqual(await revisarLimites(db, 'b', '2026-12-04'), { ok: true });
  await registrarUso(db, 'a', '2026-12-04', 10);
  assert.deepEqual(await revisarLimites(db, 'b', '2026-12-04'), { ok: false, motivo: 'cuota' });
});
