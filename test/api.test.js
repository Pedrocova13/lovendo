import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1Falsa } from './d1-falsa.js';
import { manejarAnalizar } from '../lib/api.js';
import { MODELO } from '../lib/ia.js';

const FOTO = 'data:image/jpeg;base64,' + 'A'.repeat(400);

const avisoBueno = {
  tipo: 'consola', categoria_prohibida: 'ninguna', motivo_prohibido: null, marca: 'Sony', modelo: 'PlayStation 4',
  estado_visible: 'Se ve bien.', accesorios_visibles: [], datos_faltantes: ['capacidad'],
  titulo: 'PlayStation 4 negra', descripcion: 'Vendo PlayStation 4.', precio_min_clp: 120000, precio_max_clp: 160000,
};

// Imita la respuesta de Gemma 4 en Workers AI (formato chat.completion con usage.neurons).
const respuesta = (contenido, neuronas = 12) => ({
  choices: [{ message: { content: typeof contenido === 'string' ? contenido : JSON.stringify(contenido) } }],
  usage: { neurons: neuronas },
});

function entorno(respuestas, { turnstileOk = true } = {}) {
  const llamadas = [];
  const env = {
    DB: d1Falsa(),
    TURNSTILE_SECRET: 'secreto',
    SALT: 'sal',
    AI: {
      run: async (modelo, cuerpo) => {
        llamadas.push({ modelo, cuerpo });
        const r = respuestas.shift();
        if (r instanceof Error) throw r;
        return r;
      },
    },
  };
  const fetch = async (url, init) => {
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const datos = new URLSearchParams(init.body);
    assert.equal(datos.get('secret'), 'secreto');
    assert.equal(datos.get('response'), 'tok');
    return Response.json({ success: turnstileOk });
  };
  return { env, llamadas, deps: { fetch } };
}

const pedir = (body, ip = '190.1.2.3') => new Request('https://lovendo.pages.dev/api/analizar', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'CF-Connecting-IP': ip },
  body: JSON.stringify(body),
});

const cuerpo = (extra = {}) => ({ fotos: [FOTO], turnstile: 'tok', ...extra });

async function cuotaDelDia(db) {
  const hoy = new Date().toISOString().slice(0, 10);
  return (await db.prepare('SELECT neuronas FROM cuota WHERE dia = ?').bind(hoy).first())?.neuronas ?? 0;
}

test('flujo feliz: 200 con el aviso y registra las neuronas', async () => {
  const { env, llamadas, deps } = entorno([respuesta(avisoBueno, 12.5)]);
  const r = await manejarAnalizar(pedir(cuerpo()), env, deps);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  const json = await r.json();
  assert.equal(json.aviso.titulo, 'PlayStation 4 negra');
  assert.equal(json.aviso.precioMin, 120000);
  assert.equal(await cuotaDelDia(env.DB), 12.5);
  assert.equal(llamadas[0].modelo, MODELO);
});

test('manda la foto como image_url y apaga el razonamiento de Gemma', async () => {
  const { env, llamadas, deps } = entorno([respuesta(avisoBueno)]);
  await manejarAnalizar(pedir(cuerpo()), env, deps);
  const c = llamadas[0].cuerpo;
  assert.deepEqual(c.chat_template_kwargs, { enable_thinking: false });
  assert.equal(c.response_format.type, 'json_schema');
  const partes = c.messages.at(-1).content;
  assert.deepEqual(partes.find((p) => p.type === 'image_url'), { type: 'image_url', image_url: { url: FOTO } });
});

test('la corrección del vendedor y el aviso anterior llegan al modelo', async () => {
  const { env, llamadas, deps } = entorno([respuesta(avisoBueno)]);
  await manejarAnalizar(pedir(cuerpo({ correccion: 'Es de 1 TB', anterior: { titulo: 'PS4' } })), env, deps);
  const textoUsuario = llamadas[0].cuerpo.messages.at(-1).content.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
  assert.match(textoUsuario, /Es de 1 TB/);
  assert.match(textoUsuario, /PS4/);
});

test('si el JSON viene mal reintenta una vez y responde bien', async () => {
  const { env, llamadas, deps } = entorno([respuesta('esto no es json', 10), respuesta(avisoBueno, 12)]);
  const r = await manejarAnalizar(pedir(cuerpo()), env, deps);
  assert.equal(r.status, 200);
  assert.equal(llamadas.length, 2);
  assert.equal(await cuotaDelDia(env.DB), 22);
});

test('si viene mal dos veces responde 502 amable y cuenta lo gastado', async () => {
  const { env, llamadas, deps } = entorno([respuesta('nada', 10), respuesta({ titulo: '' }, 11)]);
  const r = await manejarAnalizar(pedir(cuerpo()), env, deps);
  assert.equal(r.status, 502);
  assert.equal((await r.json()).error, 'ia');
  assert.equal(llamadas.length, 2);
  assert.equal(await cuotaDelDia(env.DB), 21);
});

test('cuota de Workers AI agotada: 429 cuota, no 500, y corta para los demás', async () => {
  const err = new Error('AiError: 4006: you have used up your daily free allocation of 10,000 neurons');
  const { env, deps } = entorno([err]);
  const r = await manejarAnalizar(pedir(cuerpo()), env, deps);
  assert.equal(r.status, 429);
  assert.equal((await r.json()).error, 'cuota');
  const r2 = await manejarAnalizar(pedir(cuerpo(), '200.0.0.9'), env, deps);
  assert.equal((await r2.json()).error, 'cuota');
});

test('un error cualquiera de la IA es 502 amable', async () => {
  const { env, deps } = entorno([new Error('5000: something broke')]);
  const r = await manejarAnalizar(pedir(cuerpo()), env, deps);
  assert.equal(r.status, 502);
});

test('objeto prohibido: 200 con prohibido y sin anuncio', async () => {
  const { env, deps } = entorno([respuesta({ categoria_prohibida: 'arma', motivo_prohibido: 'Es un arma.', tipo: 'pistola' })]);
  const json = await (await manejarAnalizar(pedir(cuerpo()), env, deps)).json();
  assert.equal(json.aviso.prohibido, true);
  assert.equal(json.aviso.titulo, undefined);
});

test('si el modelo no lo marca pero el tipo es prohibido, igual se bloquea', async () => {
  const { env, deps } = entorno([respuesta({ ...avisoBueno, tipo: 'revólver', titulo: 'Revólver antiguo' })]);
  const json = await (await manejarAnalizar(pedir(cuerpo()), env, deps)).json();
  assert.equal(json.aviso.prohibido, true);
});

test('Turnstile inválido: 403 y no llama a la IA', async () => {
  const { env, llamadas, deps } = entorno([respuesta(avisoBueno)], { turnstileOk: false });
  const r = await manejarAnalizar(pedir(cuerpo()), env, deps);
  assert.equal(r.status, 403);
  assert.equal(llamadas.length, 0);
});

test('entrada inválida: 400 con mensaje y no llama a la IA', async () => {
  const { env, llamadas, deps } = entorno([]);
  const r = await manejarAnalizar(pedir({ fotos: [], turnstile: 'tok' }), env, deps);
  assert.equal(r.status, 400);
  assert.ok((await r.json()).mensaje);
  assert.equal(llamadas.length, 0);
});

test('cuerpo gigante: 413 sin leerlo', async () => {
  const { env, deps } = entorno([]);
  const req = new Request('https://lovendo.pages.dev/api/analizar', {
    method: 'POST', headers: { 'content-length': String(10 * 1024 * 1024) }, body: '{}',
  });
  assert.equal((await manejarAnalizar(req, env, deps)).status, 413);
});

test('JSON roto del navegador: 400', async () => {
  const { env, deps } = entorno([]);
  const req = new Request('https://lovendo.pages.dev/api/analizar', { method: 'POST', body: '{roto' });
  assert.equal((await manejarAnalizar(req, env, deps)).status, 400);
});

test('el 9.º análisis de la misma persona en el día: 429 persona', async () => {
  const respuestas = Array.from({ length: 9 }, () => respuesta(avisoBueno));
  const { env, llamadas, deps } = entorno(respuestas);
  for (let i = 0; i < 8; i++) assert.equal((await manejarAnalizar(pedir(cuerpo()), env, deps)).status, 200);
  const r = await manejarAnalizar(pedir(cuerpo()), env, deps);
  assert.equal(r.status, 429);
  assert.equal((await r.json()).error, 'persona');
  assert.equal(llamadas.length, 8);
});
