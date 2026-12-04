// Esquema que se le pide al modelo y validación de lo que devuelve.
import { redondearPrecio } from '../src/formato.js';

// 'ninguna' primero: el modelo tiene que nombrar una categoría concreta para bloquear.
const CATEGORIAS = ['ninguna', 'arma', 'municion', 'droga', 'medicamento', 'animal', 'documento'];

const texto = { type: 'string' };
const textoONulo = { type: ['string', 'null'] };
const lista = { type: 'array', items: texto };

export const ESQUEMA = {
  type: 'object',
  properties: {
    tipo: texto,
    categoria_prohibida: { type: 'string', enum: CATEGORIAS },
    motivo_prohibido: textoONulo,
    marca: textoONulo,
    modelo: textoONulo,
    estado_visible: texto,
    accesorios_visibles: lista,
    datos_faltantes: lista,
    titulo: texto,
    descripcion: texto,
    precio_min_clp: { type: 'integer' },
    precio_max_clp: { type: 'integer' },
  },
  required: ['tipo', 'categoria_prohibida', 'marca', 'modelo', 'estado_visible', 'accesorios_visibles',
    'datos_faltantes', 'titulo', 'descripcion', 'precio_min_clp', 'precio_max_clp'],
};

const MAX_TITULO = 60;

const limpio = (v) => (typeof v === 'string' ? v.trim() : '');
const oNulo = (v) => limpio(v) || null;
const listaLimpia = (v) => (Array.isArray(v) ? v.map(limpio).filter(Boolean).slice(0, 12) : []);

function precio(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : NaN;
  if (typeof v === 'string') return Number(v.replace(/[^\d]/g, '')) || NaN;
  return NaN;
}

function recortarTitulo(t) {
  if (t.length <= MAX_TITULO) return t;
  const corte = t.slice(0, MAX_TITULO + 1).lastIndexOf(' ');
  return t.slice(0, corte > 0 ? corte : MAX_TITULO).trim();
}

const falla = (error) => ({ ok: false, error });

export function validarAviso(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return falla('no es un objeto');

  if (CATEGORIAS.includes(o.categoria_prohibida) && o.categoria_prohibida !== 'ninguna') {
    return {
      ok: true,
      aviso: { prohibido: true, motivo: oNulo(o.motivo_prohibido), tipo: limpio(o.tipo) },
    };
  }

  const titulo = recortarTitulo(limpio(o.titulo));
  const descripcion = limpio(o.descripcion);
  const tipo = limpio(o.tipo);
  if (!titulo || !descripcion || !tipo) return falla('faltan título, descripción o tipo');

  let a = precio(o.precio_min_clp);
  let b = precio(o.precio_max_clp);
  if (!(a > 0) || !(b > 0)) return falla('precio inválido');
  if (a > b) [a, b] = [b, a];

  return {
    ok: true,
    aviso: {
      prohibido: false,
      motivo: null,
      tipo,
      marca: oNulo(o.marca),
      modelo: oNulo(o.modelo),
      estado: limpio(o.estado_visible),
      accesorios: listaLimpia(o.accesorios_visibles),
      faltantes: listaLimpia(o.datos_faltantes).filter((d) => !/^precio\b/i.test(d)),
      titulo,
      descripcion,
      precioMin: redondearPrecio(a),
      precioMax: redondearPrecio(b),
    },
  };
}

// Respaldo por si el modelo no marca algo prohibido. Se aplica al tipo y al título, no a la descripción,
// y solo a la palabra con que empiezan: "cama para perrito" o "pistola de silicona" no se bloquean.
const PROHIBIDOS = new RegExp('^(' + [
  'armas?', 'pistolas?(?! de (silicona|calor|pintura|agua|aire|soldar|clavos|juguete))', 'revolver(es)?',
  'escopetas?', 'rifles?', 'fusil(es)?', 'municion(es)?', 'balas?',
  'drogas?', 'marihuana', 'cocaina', 'pasta base', 'clonazepam', 'ravotril', 'alprazolam', 'tramadol',
  'zolpidem', 'morfina', 'medicamentos?',
  'cachorr[oa]s?', 'perrit[oa]s?', 'gatit[oa]s?', 'animal(es)? vivos?', 'loros?',
  'carnet', 'cedula de identidad', 'pasaportes?', 'licencia de conducir',
].join('|') + ')\\b');

export const pareceProhibido = (t) =>
  PROHIBIDOS.test(String(t).trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
