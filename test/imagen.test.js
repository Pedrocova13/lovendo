import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medidaReducida } from '../src/imagen.js';

test('reduce la foto horizontal a 1024 de ancho', () => {
  assert.deepEqual(medidaReducida(4000, 3000), { ancho: 1024, alto: 768 });
});

test('reduce la foto vertical a 1024 de alto', () => {
  assert.deepEqual(medidaReducida(3000, 4000), { ancho: 768, alto: 1024 });
});

test('no agranda una foto chica', () => {
  assert.deepEqual(medidaReducida(800, 600), { ancho: 800, alto: 600 });
});

test('foto cuadrada grande', () => {
  assert.deepEqual(medidaReducida(5000, 5000), { ancho: 1024, alto: 1024 });
});

test('redondea y nunca deja un lado en 0', () => {
  assert.deepEqual(medidaReducida(4032, 3024), { ancho: 1024, alto: 768 });
  assert.deepEqual(medidaReducida(10000, 5), { ancho: 1024, alto: 1 });
});
