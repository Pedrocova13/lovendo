import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarEntrada, MAX_BYTES_FOTO } from '../lib/entrada.js';

const foto = (bytes = 1000) => 'data:image/jpeg;base64,' + 'A'.repeat(Math.ceil(bytes / 3) * 4);
const cuerpo = (extra = {}) => ({ fotos: [foto()], turnstile: 'tok', ...extra });

test('acepta de 1 a 4 fotos JPEG', () => {
  assert.equal(validarEntrada(cuerpo()).ok, true);
  assert.equal(validarEntrada(cuerpo({ fotos: [foto(), foto(), foto(), foto()] })).ok, true);
});

test('rechaza 0 o 5 fotos', () => {
  assert.equal(validarEntrada(cuerpo({ fotos: [] })).ok, false);
  assert.equal(validarEntrada(cuerpo({ fotos: [foto(), foto(), foto(), foto(), foto()] })).ok, false);
  assert.equal(validarEntrada({ turnstile: 'tok' }).ok, false);
});

test('rechaza fotos que no son JPEG en data URL', () => {
  assert.equal(validarEntrada(cuerpo({ fotos: ['data:image/png;base64,AAAA'] })).ok, false);
  assert.equal(validarEntrada(cuerpo({ fotos: ['https://ejemplo.cl/a.jpg'] })).ok, false);
  assert.equal(validarEntrada(cuerpo({ fotos: [123] })).ok, false);
});

test('rechaza una foto de más de 700 KB', () => {
  assert.equal(MAX_BYTES_FOTO, 700 * 1024);
  assert.equal(validarEntrada(cuerpo({ fotos: [foto(MAX_BYTES_FOTO - 3)] })).ok, true);
  assert.equal(validarEntrada(cuerpo({ fotos: [foto(MAX_BYTES_FOTO + 3000)] })).ok, false);
});

test('la corrección vacía queda en null y la larga se rechaza con mensaje', () => {
  assert.equal(validarEntrada(cuerpo({ correccion: '   ' })).correccion, null);
  assert.equal(validarEntrada(cuerpo({ correccion: ' es de 1 TB ' })).correccion, 'es de 1 TB');
  const r = validarEntrada(cuerpo({ correccion: 'x'.repeat(501) }));
  assert.equal(r.ok, false);
  assert.match(r.mensaje, /500/);
});

test('exige el token de Turnstile', () => {
  assert.equal(validarEntrada({ fotos: [foto()] }).ok, false);
});

test('el aviso anterior solo pasa si es un objeto chico', () => {
  assert.deepEqual(validarEntrada(cuerpo({ anterior: { titulo: 'PS4' } })).anterior, { titulo: 'PS4' });
  assert.equal(validarEntrada(cuerpo({ anterior: { d: 'x'.repeat(5000) } })).anterior, null);
  assert.equal(validarEntrada(cuerpo({ anterior: 'hola' })).anterior, null);
});
