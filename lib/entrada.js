// Valida lo que manda el navegador antes de gastar cuota.
export const MAX_FOTOS = 4;
export const MAX_BYTES_FOTO = 700 * 1024;
export const MAX_CORRECCION = 500;
const MAX_ANTERIOR = 4000;
const PREFIJO = 'data:image/jpeg;base64,';

const error = (mensaje) => ({ ok: false, error: 'entrada', mensaje });

const bytesBase64 = (s) => Math.floor(((s.length - PREFIJO.length) * 3) / 4);

export function validarEntrada(body) {
  const fotos = body?.fotos;
  if (!Array.isArray(fotos) || fotos.length < 1 || fotos.length > MAX_FOTOS) {
    return error(`Sube entre 1 y ${MAX_FOTOS} fotos.`);
  }
  for (const f of fotos) {
    if (typeof f !== 'string' || !f.startsWith(PREFIJO) || !/^[A-Za-z0-9+/=]+$/.test(f.slice(PREFIJO.length))) {
      return error('Una de las fotos no se pudo leer. Prueba sacándola de nuevo.');
    }
    if (bytesBase64(f) > MAX_BYTES_FOTO) return error('Una de las fotos es muy pesada. Prueba con otra.');
  }

  if (typeof body.turnstile !== 'string' || !body.turnstile) {
    return error('Falta comprobar que eres una persona. Recarga la página.');
  }

  const correccion = typeof body.correccion === 'string' ? body.correccion.trim() : '';
  if (correccion.length > MAX_CORRECCION) {
    return error(`La corrección es muy larga. Usa ${MAX_CORRECCION} letras como máximo.`);
  }

  const a = body.anterior;
  const anterior = a && typeof a === 'object' && !Array.isArray(a) && JSON.stringify(a).length <= MAX_ANTERIOR ? a : null;

  return { ok: true, fotos, correccion: correccion || null, anterior, turnstile: body.turnstile };
}
