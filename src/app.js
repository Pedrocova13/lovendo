// Interfaz de Lovendo: fotos → analizando → aviso (o un estado sin aviso).
import { reducirFoto } from './imagen.js';
import { formatearCLP, rangoCLP, enlaces, faltaCompletar } from './formato.js';

const MAX_FOTOS = 4;
// Clave pública de Turnstile. La de prueba de Cloudflare siempre aprueba y sirve en local.
const SITEKEY = document.documentElement.dataset.sitekey || '1x00000000000000000000AA';

const $ = (id) => document.getElementById(id);
const pasos = ['paso-fotos', 'paso-cargando', 'paso-aviso', 'paso-estado'];

const estado = {
  fotos: [], // { id, url (data URL reducida), listo }
  aviso: null,
  enviando: false,
  widget: null,
};

function mostrar(id, { enfocar = true } = {}) {
  for (const p of pasos) $(p).hidden = p !== id;
  if (id === 'paso-fotos') return;
  const titulo = $(id).querySelector('h2');
  if (enfocar) {
    titulo.focus({ preventScroll: true });
    $(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
}

/* ---------- Fotos ---------- */

const ICONO_QUITAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

function pintarFotos() {
  const lista = $('lista-fotos');
  lista.replaceChildren(...estado.fotos.map((f, i) => {
    const li = document.createElement('li');
    li.className = 'foto' + (f.listo ? '' : ' procesando');
    if (!f.pintada) { li.classList.add('nueva'); f.pintada = true; } // solo la foto recién agregada entra animada
    const img = document.createElement('img');
    img.src = f.url;
    img.alt = `Foto ${i + 1}`;
    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.className = 'foto-quitar';
    quitar.setAttribute('aria-label', `Quitar foto ${i + 1}`);
    quitar.innerHTML = ICONO_QUITAR;
    quitar.addEventListener('click', () => quitarFoto(f.id, i));
    li.append(img, quitar);
    return li;
  }));
  const llenas = estado.fotos.length >= MAX_FOTOS;
  for (const id of ['input-camara', 'input-galeria']) $(id).disabled = llenas;
  document.querySelectorAll('.botones-fotos .boton').forEach((b) => b.toggleAttribute('aria-disabled', llenas));
  actualizarBotonCrear();
}

function quitarFoto(id, indice) {
  estado.fotos = estado.fotos.filter((f) => f.id !== id);
  pintarFotos();
  const botones = $('lista-fotos').querySelectorAll('.foto-quitar');
  (botones[Math.min(indice, botones.length - 1)] || $('input-camara').labels[0])?.focus?.();
}

function mensajeFotos(texto) {
  const m = $('mensaje-fotos');
  m.textContent = texto || '';
  m.hidden = !texto;
}

async function agregarFotos(files) {
  mensajeFotos('');
  const libres = MAX_FOTOS - estado.fotos.length;
  const elegidas = [...files].filter((f) => f.type.startsWith('image/') || f.type === '');
  if (elegidas.length > libres) mensajeFotos(`Solo caben ${MAX_FOTOS} fotos. Agregamos las primeras ${libres}.`);
  for (const file of elegidas.slice(0, libres)) {
    const item = { id: crypto.randomUUID(), url: URL.createObjectURL(file), listo: false };
    estado.fotos.push(item);
    pintarFotos();
    try {
      const reducida = await reducirFoto(file);
      URL.revokeObjectURL(item.url);
      item.url = reducida;
      item.listo = true;
    } catch {
      estado.fotos = estado.fotos.filter((f) => f !== item);
      mensajeFotos('No pudimos abrir una de las fotos. Prueba sacándola de nuevo o elige otra.');
    }
    pintarFotos();
  }
}

for (const id of ['input-camara', 'input-galeria']) {
  $(id).addEventListener('change', async (e) => {
    await agregarFotos(e.target.files);
    e.target.value = '';
  });
}

function actualizarBotonCrear() {
  const listas = estado.fotos.length > 0 && estado.fotos.every((f) => f.listo);
  $('boton-crear').disabled = !listas || estado.enviando;
}

/* ---------- Turnstile ---------- */

let resolverToken = null;

// El id del contenedor no puede ser "turnstile": el navegador lo expondría como window.turnstile.
const hayTurnstile = () => typeof window.turnstile?.render === 'function';

function iniciarTurnstile() {
  if (!hayTurnstile() || estado.widget !== null) return;
  estado.widget = window.turnstile.render('#control-humano', {
    sitekey: SITEKEY,
    language: 'es',
    appearance: 'interaction-only',
    execution: 'execute',
    callback: (token) => resolverToken?.({ token }),
    'error-callback': () => resolverToken?.({ error: true }),
    'expired-callback': () => {},
  });
}

function pedirToken() {
  return new Promise((resolve) => {
    if (!hayTurnstile()) return resolve({ error: true });
    const reloj = setTimeout(() => resolve({ error: true }), 30000);
    resolverToken = (r) => { clearTimeout(reloj); resolverToken = null; resolve(r); };
    try {
      iniciarTurnstile();
      window.turnstile.reset(estado.widget);
      window.turnstile.execute(estado.widget);
    } catch {
      resolverToken({ error: true });
    }
  });
}

/* ---------- Análisis ---------- */

// Hora local (Chile) en que se reinicia la cuota: medianoche UTC.
function horaReinicio() {
  const d = new Date();
  d.setUTCHours(24, 0, 0, 0);
  const hora = d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  const mismoDia = d.toDateString() === new Date().toDateString();
  return mismoDia ? `hoy a las ${hora}` : `mañana a las ${hora}`;
}

const ESTADOS = {
  persona: () => ({
    titulo: 'Llegaste al máximo de hoy',
    texto: `Cada persona puede armar 8 avisos al día para que alcance para todos. Puedes volver ${horaReinicio()}.`,
    boton: 'Volver al inicio', accion: reiniciar,
  }),
  cuota: () => ({
    titulo: 'Por hoy no quedan avisos gratis',
    texto: `Se usaron todos los avisos gratis de hoy. Vuelve ${horaReinicio()} y podrás armar tu aviso.`,
    boton: 'Volver al inicio', accion: reiniciar,
  }),
  ia: () => ({
    titulo: 'No pudimos armar el aviso',
    texto: 'Algo falló de nuestro lado. Prueba de nuevo en un rato; si sigue, prueba con otras fotos.',
    boton: 'Probar de nuevo', accion: () => analizar(),
  }),
  red: () => ({
    titulo: 'Sin conexión',
    texto: 'No pudimos conectarnos. Revisa que tengas internet y prueba de nuevo. Tus fotos siguen aquí.',
    boton: 'Probar de nuevo', accion: () => analizar(),
  }),
  turnstile: () => ({
    titulo: 'No pudimos comprobar que eres una persona',
    texto: 'Recarga la página y prueba de nuevo. Es un control para evitar abusos.',
    boton: 'Recargar la página', accion: () => location.reload(),
  }),
  prohibido: (aviso) => ({
    titulo: 'No podemos ayudarte con este objeto',
    texto: (aviso?.motivo ? aviso.motivo + ' ' : '') +
      'Lovendo no arma avisos de armas, drogas, medicamentos, animales ni documentos. Si crees que es un error, prueba con otra foto.',
    boton: 'Vender otra cosa', accion: reiniciar,
  }),
};

function mostrarEstado(clave, dato) {
  const e = ESTADOS[clave](dato);
  $('titulo-estado').textContent = e.titulo;
  $('texto-estado').textContent = e.texto;
  const b = $('boton-estado');
  b.textContent = e.boton;
  b.onclick = e.accion;
  mostrar('paso-estado');
}

async function analizar({ correccion = null } = {}) {
  if (estado.enviando) return;
  estado.enviando = true;
  actualizarBotonCrear();
  $('boton-rehacer').disabled = true;
  mostrar('paso-cargando');
  try {
    if (!navigator.onLine) return mostrarEstado('red');
    const t = await pedirToken();
    if (t.error) return mostrarEstado('turnstile');
    let r;
    try {
      r = await fetch('/api/analizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fotos: estado.fotos.map((f) => f.url),
          turnstile: t.token,
          correccion,
          anterior: correccion && estado.aviso ? resumenAnterior() : null,
        }),
      });
    } catch {
      return mostrarEstado('red');
    }
    const datos = await r.json().catch(() => ({}));
    if (r.ok && datos.aviso) {
      if (datos.aviso.prohibido) return mostrarEstado('prohibido', datos.aviso);
      estado.aviso = datos.aviso;
      return pintarAviso();
    }
    if (datos.error === 'entrada') {
      mostrar('paso-fotos');
      mensajeFotos(datos.mensaje || 'Revisa las fotos y prueba de nuevo.');
      return;
    }
    mostrarEstado(ESTADOS[datos.error] ? datos.error : 'ia');
  } catch (e) {
    // Nunca dejar a la persona mirando la pantalla de carga.
    console.error(e);
    mostrarEstado('ia');
  } finally {
    estado.enviando = false;
    actualizarBotonCrear();
    $('boton-rehacer').disabled = false;
  }
}

function resumenAnterior() {
  const a = estado.aviso;
  return { titulo: $('campo-titulo').value, descripcion: $('campo-descripcion').value, tipo: a.tipo, marca: a.marca, modelo: a.modelo, faltantes: a.faltantes };
}

function pintarAviso() {
  const a = estado.aviso;
  $('precio').textContent = rangoCLP(a.precioMin, a.precioMax);
  $('campo-titulo').value = a.titulo;
  $('campo-descripcion').value = a.descripcion;
  requestAnimationFrame(() => ajustarAlto($('campo-descripcion')));
  $('campo-precio').value = formatearCLP(Math.round((a.precioMin + a.precioMax) / 2 / 1000) * 1000 || a.precioMax);
  const faltan = a.faltantes || [];
  $('bloque-faltantes').hidden = faltan.length === 0;
  $('lista-faltantes').replaceChildren(...faltan.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  const busqueda = [a.marca, a.modelo].filter(Boolean).join(' ') || a.tipo;
  const e = enlaces(busqueda);
  $('enlace-ml').href = e.mercadolibre;
  $('enlace-fb').href = e.facebook;
  $('enlace-yapo').href = e.yapo;
  $('campo-correccion').value = '';
  $('aviso-copiado').textContent = '';
  const paso = $('paso-aviso');
  paso.classList.remove('entra');
  void paso.offsetWidth; // reinicia la animación de la etiqueta al rehacer
  paso.classList.add('entra');
  mostrar('paso-aviso');
}

// La descripción crece con el texto: las líneas [completar] del final tienen que verse.
function ajustarAlto(t) {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 2 + 'px';
}
$('campo-descripcion').addEventListener('input', (e) => ajustarAlto(e.target));

/* ---------- Copiar ---------- */

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = Object.assign(document.createElement('textarea'), { value: texto });
    t.setAttribute('readonly', '');
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

document.querySelectorAll('[data-copiar]').forEach((b) => {
  const original = b.textContent;
  b.addEventListener('click', async () => {
    const campo = $(b.dataset.copiar);
    const ok = await copiar(campo.value);
    const nombre = campo.labels[0].textContent.toLowerCase();
    const [art, lo] = campo.tagName === 'TEXTAREA' ? ['la', 'la'] : ['el', 'lo'];
    const pendiente = ok && faltaCompletar(campo.value);
    $('aviso-copiado').textContent = !ok ? 'No pudimos copiar. Mantén apretado el texto para copiarlo a mano.'
      : pendiente ? `Copiamos ${art} ${nombre}, pero todavía dice [completar] en algunas partes. Cámbialas por el dato real antes de publicar.`
      : `Copiamos ${art} ${nombre}. Ya ${lo} puedes pegar en tu aviso.`;
    if (!ok) return;
    b.classList.add('listo');
    b.textContent = 'Copiado';
    setTimeout(() => { b.classList.remove('listo'); b.textContent = original; }, 2200);
  });
});

/* ---------- Acciones ---------- */

function reiniciar() {
  estado.fotos = [];
  estado.aviso = null;
  pintarFotos();
  mensajeFotos('');
  mostrar('paso-fotos');
  window.scrollTo({ top: 0 });
  $('titulo-pagina').focus?.();
}

$('boton-crear').addEventListener('click', () => analizar());
$('boton-rehacer').addEventListener('click', () => {
  const correccion = $('campo-correccion').value.trim();
  analizar({ correccion: correccion || null });
});
$('boton-otra').addEventListener('click', reiniciar);

// Recargar o cerrar con un aviso armado lo pierde y ya gastó uno de los del día.
addEventListener('beforeunload', (e) => { if (estado.aviso && !$('paso-aviso').hidden) e.preventDefault(); });

// Turnstile carga async: lo dejamos listo apenas exista para que el primer análisis no espere.
if (hayTurnstile()) iniciarTurnstile();
else document.querySelector('script[src*="turnstile"]')?.addEventListener('load', iniciarTurnstile);

pintarFotos();
