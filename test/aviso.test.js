import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarAviso, pareceProhibido } from '../lib/aviso.js';

const base = () => ({
  tipo: 'consola de videojuegos',
  categoria_prohibida: 'ninguna',
  motivo_prohibido: null,
  marca: 'Sony',
  modelo: 'PlayStation 4',
  estado_visible: 'Se ve en buen estado, sin rayones a la vista.',
  accesorios_visibles: ['consola'],
  datos_faltantes: ['capacidad de almacenamiento', 'si funciona'],
  titulo: 'Consola PlayStation 4 negra',
  descripcion: 'Vendo PlayStation 4 negra. Se ve bien en las fotos.',
  precio_min_clp: 120000,
  precio_max_clp: 160000,
});

test('acepta un aviso válido y lo devuelve normalizado', () => {
  const r = validarAviso(base());
  assert.equal(r.ok, true);
  assert.deepEqual(r.aviso, {
    prohibido: false,
    motivo: null,
    tipo: 'consola de videojuegos',
    marca: 'Sony',
    modelo: 'PlayStation 4',
    estado: 'Se ve en buen estado, sin rayones a la vista.',
    accesorios: ['consola'],
    faltantes: ['capacidad de almacenamiento', 'si funciona'],
    titulo: 'Consola PlayStation 4 negra',
    descripcion: 'Vendo PlayStation 4 negra. Se ve bien en las fotos.',
    precioMin: 120000,
    precioMax: 160000,
  });
});

test('rechaza si falta la descripción', () => {
  const o = base();
  delete o.descripcion;
  assert.equal(validarAviso(o).ok, false);
});

test('rechaza algo que no es objeto', () => {
  assert.equal(validarAviso(null).ok, false);
  assert.equal(validarAviso('hola').ok, false);
  assert.equal(validarAviso([]).ok, false);
});

test('convierte precios escritos como texto chileno', () => {
  const r = validarAviso({ ...base(), precio_min_clp: '45.000', precio_max_clp: '$60.000' });
  assert.equal(r.aviso.precioMin, 45000);
  assert.equal(r.aviso.precioMax, 60000);
});

test('ordena el rango si viene al revés y redondea', () => {
  const r = validarAviso({ ...base(), precio_min_clp: 61234, precio_max_clp: 40100 });
  assert.equal(r.aviso.precioMin, 40000);
  assert.equal(r.aviso.precioMax, 61000);
});

test('recorta el título a 60 caracteres sin cortar una palabra', () => {
  const titulo = 'Bicicleta de montaña Bulls doble suspensión aro 26 con portabidón y pedales';
  const r = validarAviso({ ...base(), titulo });
  assert.ok(r.aviso.titulo.length <= 60);
  assert.ok(titulo.startsWith(r.aviso.titulo));
  assert.ok(!r.aviso.titulo.endsWith(' '));
  assert.equal(titulo[r.aviso.titulo.length], ' ');
});

test('rechaza precio cero o negativo cuando no es prohibido', () => {
  assert.equal(validarAviso({ ...base(), precio_min_clp: 0, precio_max_clp: 0 }).ok, false);
  assert.equal(validarAviso({ ...base(), precio_min_clp: -5, precio_max_clp: 1000 }).ok, false);
});

test('un objeto prohibido es válido sin título ni precio', () => {
  const r = validarAviso({ categoria_prohibida: 'arma', motivo_prohibido: 'Es un arma de fuego.', tipo: 'pistola' });
  assert.equal(r.ok, true);
  assert.equal(r.aviso.prohibido, true);
  assert.equal(r.aviso.motivo, 'Es un arma de fuego.');
});

test('recorta espacios y descarta listas con basura', () => {
  const r = validarAviso({ ...base(), titulo: '  PS4  ', accesorios_visibles: [' control ', '', 3, null] });
  assert.equal(r.aviso.titulo, 'PS4');
  assert.deepEqual(r.aviso.accesorios, ['control']);
});

test('marca y modelo vacíos quedan como null', () => {
  const r = validarAviso({ ...base(), marca: '  ', modelo: undefined });
  assert.equal(r.aviso.marca, null);
  assert.equal(r.aviso.modelo, null);
});

test('pareceProhibido detecta palabras de objetos prohibidos', () => {
  assert.equal(pareceProhibido('Pistola 9mm con cargador'), true);
  assert.equal(pareceProhibido('Revólver antiguo'), true);
  assert.equal(pareceProhibido('Cachorro labrador'), true);
  assert.equal(pareceProhibido('Clonazepam 2 mg'), true);
  assert.equal(pareceProhibido('Carnet de identidad'), true);
  assert.equal(pareceProhibido('Bicicleta de montaña'), false);
  assert.equal(pareceProhibido('Consola PlayStation 4'), false);
});

test('pareceProhibido no bloquea herramientas ni cosas para mascotas', () => {
  assert.equal(pareceProhibido('Pistola de silicona'), false);
  assert.equal(pareceProhibido('Pistola de calor Bosch'), false);
  assert.equal(pareceProhibido('Cama para perrito'), false);
  assert.equal(pareceProhibido('Comedero para mascotas'), false);
  assert.equal(pareceProhibido('Armario de madera'), false);
});

test('categoría prohibida desconocida o ausente cuenta como ninguna', () => {
  assert.equal(validarAviso({ ...base(), categoria_prohibida: 'otra cosa' }).aviso.prohibido, false);
  const o = base(); delete o.categoria_prohibida;
  assert.equal(validarAviso(o).aviso.prohibido, false);
});

test('cada categoría prohibida bloquea el aviso', () => {
  for (const c of ['arma', 'municion', 'droga', 'medicamento', 'animal', 'documento']) {
    assert.equal(validarAviso({ ...base(), categoria_prohibida: c }).aviso.prohibido, true, c);
  }
});

test('el precio no aparece como dato faltante: ya lo damos nosotros', () => {
  const r = validarAviso({ ...base(), datos_faltantes: ['talla', 'Precio', 'precio de venta'] });
  assert.deepEqual(r.aviso.faltantes, ['talla']);
});
