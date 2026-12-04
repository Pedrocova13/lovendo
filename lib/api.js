// POST /api/analizar: valida, verifica Turnstile, aplica límites, llama a la IA y cuenta el gasto.
// No guarda fotos ni textos: solo contadores diarios con la IP hasheada.
import { validarEntrada } from './entrada.js';
import { generarAviso, ErrorIA } from './ia.js';
import { diaUTC, claveIP, revisarLimites, registrarUso, TOPE_NEURONAS } from './limite.js';

// 4 fotos de 700 KB en base64 son ~3,8 MB; sobre 4,5 MB no vale la pena leer el cuerpo.
const MAX_CUERPO = 4.5 * 1024 * 1024;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

async function turnstileValido(token, ip, env, fetchFn) {
  const r = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
  });
  return (await r.json().catch(() => ({}))).success === true;
}

export async function manejarAnalizar(request, env, { fetch: fetchFn = fetch } = {}) {
  if (Number(request.headers.get('content-length')) > MAX_CUERPO) {
    return json({ error: 'entrada', mensaje: 'Las fotos pesan demasiado. Prueba con menos fotos.' }, 413);
  }
  const body = await request.json().catch(() => null);
  const entrada = validarEntrada(body);
  if (!entrada.ok) return json({ error: 'entrada', mensaje: entrada.mensaje }, 400);

  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  if (!(await turnstileValido(entrada.turnstile, ip, env, fetchFn))) return json({ error: 'turnstile' }, 403);

  const dia = diaUTC();
  const clave = await claveIP(ip, dia, env.SALT || '');
  const limite = await revisarLimites(env.DB, clave, dia);
  if (!limite.ok) return json({ error: limite.motivo }, 429);

  try {
    const { aviso, neuronas } = await generarAviso(env, entrada);
    await registrarUso(env.DB, clave, dia, neuronas);
    return json({ aviso });
  } catch (e) {
    if (!(e instanceof ErrorIA)) throw e;
    if (e.codigo === 'cuota') {
      // Cloudflare ya cortó: marcamos el día como lleno para responder rápido a los demás.
      await registrarUso(env.DB, clave, dia, TOPE_NEURONAS);
      return json({ error: 'cuota' }, 429);
    }
    await registrarUso(env.DB, clave, dia, e.neuronas);
    console.error(JSON.stringify({ evento: 'error_ia', codigo: e.codigo, detalle: String(e.causa?.message ?? '') }));
    return json({ error: 'ia' }, 502);
  }
}
