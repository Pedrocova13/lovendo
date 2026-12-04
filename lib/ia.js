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
- Si un dato importante para vender no se ve, ponlo en datos_faltantes como algo corto que el vendedor debe completar. El precio nunca va ahí.
- marca: null si no se lee o no la reconoces con seguridad. modelo: solo si lo lees completo en el objeto o lo reconoces sin ninguna duda; si se ve solo una parte del nombre (por ejemplo las primeras letras), null. Nunca completes un nombre a medias ni adivines cómo sigue.
- estado_visible: rayones, manchas, desgaste, roturas o piezas que faltan, si se ven. Si se ve bien, dilo sin exagerar.
- accesorios_visibles: solo lo que aparece en las fotos aparte del objeto principal.
- titulo: máximo 60 caracteres, directo, como lo escribiría una persona en un aviso. Sin signos de exclamación.
- descripcion: de 2 a 4 frases cortas en español de Chile, en primera persona del vendedor ("Vendo..."), tono simple y honesto, sobre lo que se ve: qué es, su estado y qué incluye. No escribas dudas ("no sé", "debo confirmar", "hay que revisar"), no menciones las fotos ("según las fotos", "en la imagen") ni hables de lo que no aparece en ellas. Después, en líneas aparte, agrega cada dato importante que falta con el formato "Nombre del dato: [completar]", los mismos de datos_faltantes. Sin emojis, sin signos de exclamación, sin palabras infladas como increíble, impecable, espectacular u oportunidad.
- precio_min_clp y precio_max_clp: rango realista de venta de segunda mano en Chile hoy, en pesos chilenos, números enteros. Considera el estado que se ve.
- tipo: siempre el objeto real que se ve, con palabras simples.
- categoria_prohibida: "ninguna" salvo que el objeto mismo sea un arma o parte de un arma, munición, droga, medicamento con receta, un animal vivo o un documento de identidad. Consolas, herramientas, juguetes y ropa son "ninguna". Si no es "ninguna", explica en motivo_prohibido en una frase y deja el resto lo más corto posible.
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
