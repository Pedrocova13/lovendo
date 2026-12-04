// API de Lovendo (Cloudflare Pages Functions). Única ruta: POST /api/analizar.
import { manejarAnalizar } from '../../lib/api.js';

export async function onRequest({ request, env }) {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/analizar') {
    if (request.method !== 'POST') return new Response('Método no permitido', { status: 405, headers: { Allow: 'POST' } });
    return manejarAnalizar(request, env);
  }
  return new Response('No encontrado', { status: 404 });
}
