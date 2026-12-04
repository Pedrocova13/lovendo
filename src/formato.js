// Formato de precios en pesos chilenos y enlaces a sitios de venta.

// Punto de miles a mano: no depende de que el navegador traiga datos de es-CL.
export const formatearCLP = (n) => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const rangoCLP = (min, max) =>
  min === max ? formatearCLP(min) : `${formatearCLP(min)} – ${formatearCLP(max)}`;

export function redondearPrecio(n) {
  const paso = n >= 10000 ? 1000 : 500;
  return Math.max(paso, Math.round(n / paso) * paso);
}

const slug = (s) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const enlaces = (busqueda) => ({
  mercadolibre: `https://listado.mercadolibre.cl/${slug(busqueda)}`,
  facebook: `https://www.facebook.com/marketplace/santiago/search/?query=${encodeURIComponent(busqueda)}`,
  yapo: 'https://www.yapo.cl/publish',
});

// La IA deja "Dato: [completar]" donde no pudo ver algo; avisamos antes de copiar.
export const faltaCompletar = (texto) => /\[\s*completar\s*\]/i.test(texto);
