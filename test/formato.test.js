import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatearCLP, rangoCLP, redondearPrecio, enlaces } from '../src/formato.js';

test('formatearCLP usa punto de miles y signo peso', () => {
  assert.equal(formatearCLP(45000), '$45.000');
  assert.equal(formatearCLP(1250000), '$1.250.000');
  assert.equal(formatearCLP(0), '$0');
  assert.equal(formatearCLP(990), '$990');
});

test('rangoCLP junta mínimo y máximo con guion largo', () => {
  assert.equal(rangoCLP(40000, 60000), '$40.000 – $60.000'); // el guion no queda solo al cortar la línea
});

test('rangoCLP muestra un solo precio si son iguales', () => {
  assert.equal(rangoCLP(20000, 20000), '$20.000');
});

test('redondearPrecio: a miles desde 10.000, a 500 bajo eso', () => {
  assert.equal(redondearPrecio(45321), 45000);
  assert.equal(redondearPrecio(45600), 46000);
  assert.equal(redondearPrecio(7380), 7500);
  assert.equal(redondearPrecio(120), 500);
});

test('enlaces arma búsquedas de MercadoLibre y Facebook y publicar en Yapo', () => {
  const e = enlaces('PlayStation 4 Sony');
  assert.equal(e.mercadolibre, 'https://listado.mercadolibre.cl/playstation-4-sony');
  assert.equal(e.facebook, 'https://www.facebook.com/marketplace/santiago/search/?query=PlayStation%204%20Sony');
  assert.equal(e.yapo, 'https://www.yapo.cl/publish');
});

test('el slug de MercadoLibre quita tildes, ñ y signos', () => {
  assert.equal(enlaces('Silla ergonómica, cañón!').mercadolibre, 'https://listado.mercadolibre.cl/silla-ergonomica-canon');
});

test('faltaCompletar detecta las marcas [completar] que dejó la IA', async () => {
  const { faltaCompletar } = await import('../src/formato.js');
  assert.equal(faltaCompletar('Capacidad: [completar]'), true);
  assert.equal(faltaCompletar('Capacidad: [ Completar ]'), true);
  assert.equal(faltaCompletar('Capacidad: 1 TB'), false);
});
