// Única pieza que habla con el modelo. Para cambiar a otro proveedor (por ejemplo Claude),
// basta reescribir llamarModelo(): debe devolver { texto, neuronas }.
import { ESQUEMA, validarAviso, pareceProhibido } from './aviso.js';

export const MODELO = '@cf/google/gemma-4-26b-a4b-it';

export class ErrorIA extends Error {
  constructor(codigo, neuronas = 0, causa) {
    super(`IA: ${codigo}`);
    this.codigo = codigo; // 'cuota' | 'formato' | 'ia'
    this.neuronas = neuronas;
    this.causa = causa;
  }
}

// Sin ejemplos con datos concretos: en las pruebas, un modelo copió el ejemplo como si fuera real.
const SISTEMA = `Ayudas a personas en Chile a vender cosas usadas. Recibes fotos de un objeto y respondes solo con JSON que cumpla el esquema.

Reglas:
- Describe solo lo que se ve en las fotos. No inventes capacidad, talla, medidas, año, potencia ni si funciona.
- Si un dato importante para vender no se ve, ponlo en datos_faltantes como algo corto que el vendedor debe completar.
- marca y modelo: null si no se leen o no los reconoces con seguridad.
- estado_visible: rayones, manchas, desgaste, roturas o piezas que faltan, si se ven. Si se ve bien, dilo sin exagerar.
- accesorios_visibles: solo lo que aparece en las fotos aparte del objeto principal.
- titulo: máximo 60 caracteres, directo, como lo escribiría una persona en un aviso. Sin signos de exclamación.
- descripcion: de 3 a 5 frases cortas en español de Chile, en primera persona del vendedor ("Vendo..."), tono simple y honesto. Di el estado, qué incluye y qué falta confirmar. Sin emojis, sin signos de exclamación, sin palabras infladas como increíble, impecable, espectacular u oportunidad.
- precio_min_clp y precio_max_clp: rango realista de venta de segunda mano en Chile hoy, en pesos chilenos, números enteros. Considera el estado que se ve.
- prohibido: true si es un arma o parte de un arma, munición, droga, medicamento, animal vivo o documento de identidad. En ese caso explica en motivo_prohibido en una frase y deja el resto lo más corto posible.
- Si el vendedor corrige algo, su corrección es verdad: úsala aunque no se vea en la foto.`;

function mensajes({ fotos, correccion, anterior }) {
  const partes = [{ type: 'text', text: `Fotos del objeto (${fotos.length}). Arma el aviso.` }];
  if (anterior) partes.push({ type: 'text', text: `Aviso que armaste antes: ${JSON.stringify(anterior)}` });
  if (correccion) partes.push({ type: 'text', text: `Corrección del vendedor: ${correccion}` });
  for (const url of fotos) partes.push({ type: 'image_url', image_url: { url } });
  return [{ role: 'system', content: SISTEMA }, { role: 'user', content: partes }];
}

const esCuota = (e) => /4006|daily free allocation|neurons? (limit|exceeded)|quota/i.test(String(e?.message ?? e));

async function llamarModelo(env, entrada) {
  let r;
  try {
    r = await env.AI.run(MODELO, {
      messages: mensajes(entrada),
      max_tokens: 900,
      temperature: 0.2,
      chat_template_kwargs: { enable_thinking: false },
      response_format: { type: 'json_schema', json_schema: { name: 'aviso', schema: ESQUEMA } },
    });
  } catch (e) {
    throw new ErrorIA(esCuota(e) ? 'cuota' : 'ia', 0, e);
  }
  const contenido = r?.choices?.[0]?.message?.content ?? r?.response;
  return {
    texto: typeof contenido === 'string' ? contenido : JSON.stringify(contenido ?? ''),
    neuronas: Number(r?.usage?.neurons) || 0,
  };
}

function leer(texto) {
  try {
    return validarAviso(JSON.parse(texto.replace(/^```(?:json)?\s*|\s*```$/g, '')));
  } catch {
    return { ok: false };
  }
}

export async function generarAviso(env, entrada) {
  let neuronas = 0;
  for (let intento = 0; intento < 2; intento++) {
    let res;
    try {
      res = await llamarModelo(env, entrada);
    } catch (e) {
      e.neuronas += neuronas;
      throw e;
    }
    neuronas += res.neuronas;
    const v = leer(res.texto);
    if (!v.ok) continue;
    const a = v.aviso;
    if (!a.prohibido && (pareceProhibido(a.tipo) || pareceProhibido(a.titulo))) {
      return { aviso: { prohibido: true, motivo: null, tipo: a.tipo }, neuronas };
    }
    return { aviso: a, neuronas };
  }
  throw new ErrorIA('formato', neuronas);
}
