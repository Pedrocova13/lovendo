# Lovendo — diseño

Fecha: 2026-12-04. Aprobado por el usuario en el chat ("si es gratis, lo apruebo").

## Intención

Web pública y gratuita para cualquier persona en Chile que quiera vender algo usado. Saca o sube 1 a 4 fotos y obtiene un aviso listo para pegar: título, descripción honesta y rango de precio estimado en CLP, más enlaces para comparar precios y publicar. Pensada para móvil primero y para que la use cualquiera, también personas mayores.

## Objetivos

- Reconocer el objeto (tipo, marca, modelo, estado visible, accesorios visibles) con IA.
- Generar título (≤ 60 caracteres), descripción en español de Chile sin exagerar ni inventar, y rango de precio `$45.000 – $60.000` marcado como estimación.
- Permitir corregir lo que vio la IA ("es 1 TB", "tiene un rayón") y regenerar.
- Botones de copiar (título, descripción, precio) y enlaces: MercadoLibre Chile (búsqueda), Facebook Marketplace (búsqueda en Santiago), Yapo (solo publicar).
- Gratis: debe quedarse siempre dentro de la cuota gratuita diaria de Workers AI.

## No objetivos (v1)

- Cuentas de usuario, historial, guardar avisos.
- Publicar automáticamente en otros sitios.
- Precios reales de MercadoLibre (su API devuelve 403 sin token).

## Anti-objetivos (sería un fracaso aunque funcione)

- Que la IA invente capacidad, talla, año o funcionamiento que no se ve.
- Que un abusador agote la cuota de todos.
- Que aparezca un error técnico en vez de un mensaje claro.
- Que parezca plantilla genérica o sea difícil de usar para una persona mayor.
- Guardar fotos o textos del usuario en el servidor.

## Restricciones (decididas por el usuario)

- Cloudflare Pages + Pages Functions, patrón de `sintonia`: estático sin build pesado, `functions/api/[[path]].js`, `wrangler.toml` con `pages_build_output_dir`, deploy con GitHub Actions (`cloudflare/wrangler-action@v3`, `secrets.CLOUDFLARE_API_TOKEN`, `vars.CLOUDFLARE_ACCOUNT_ID`).
- IA: Cloudflare Workers AI, llamada aislada en un archivo para poder cambiar a Claude después.
- Repo público `Pedrocova13/lovendo`, carpeta `C:\Users\Lenovo\Documents\lovendo`, cuenta Cloudflare de Pedro.
- Turnstile antes de analizar; límite por persona al día en KV o D1.
- Fotos reducidas en el navegador (1024 px lado mayor, JPEG).
- Respuesta del modelo en JSON validado en el servidor; reintento una vez; error amable.
- No generar avisos de objetos prohibidos (armas, drogas, medicamentos con receta, animales, documentos).
- WCAG AA, botones grandes, teclado.

## Datos verificados (2026-12-04)

- Workers AI: 10.000 neuronas gratis/día, reinicio 00:00 UTC, $0,011/1.000 neuronas (docs, actualizadas 2026-11-18).
- Formato de imagen (de `sync-input.json` de Gemma 4): `{"type":"image_url","image_url":{"url":"data:image/jpeg;base64,..."}}` dentro de `messages[].content`.
- Gemma 4 razona por defecto; se apaga con `chat_template_kwargs: { enable_thinking: false }`.
- `response_format: { type: "json_schema", json_schema: { name, schema } }` funciona con Gemma 4.
- Costo medido con fotos reales a 1024 px: ~12 neuronas con 1 foto, ~20 con 4 fotos (~265 tokens por imagen).
- Facebook: `https://www.facebook.com/marketplace/santiago/search/?query=<q>` funciona.
- Yapo.cl activo, sin URL de búsqueda genérica (la búsqueda asigna categoría). Se enlaza solo `https://www.yapo.cl/publish`.
- MercadoLibre: `https://listado.mercadolibre.cl/<búsqueda>` (formato dado por el usuario; desde navegador automatizado muestra verificación anti-bot, no verificado con navegador normal).
- El OAuth de wrangler no tiene `workers_kv:write`; sí D1.

## Enfoques considerados

1. **Estático + Pages Functions + D1 (elegido).** Igual que sintonia, sin build, una función, D1 para contadores. Simple y gratis.
2. Framework (Astro/React) en Pages. Más herramientas, build más pesado; no aporta para una sola pantalla.
3. Worker con assets estáticos. Patrón distinto al que el usuario ya usa y despliega.

Modelos comparados con las mismas 5 fotos (PS4, bici, chaqueta, silla, celular):

| Modelo | Neuronas/foto | JSON válido | Calidad |
|---|---|---|---|
| gemma-4-26b-a4b-it (elegido) | ~12 | 5/5 | leyó la marca de la bici, vio rayones, no inventó, buen español |
| llama-4-scout-17b | ~55–66 | 5/5 | llamó "carcasa" al celular, marca equivocada en la bici |
| mistral-small-3.1-24b | ~49–61 | 5/5 | inventó manchas, funda y desgaste |
| llama-3.2-11b-vision | ~36 | 0/5 | sin JSON, copió el ejemplo del prompt como dato |

Lección: no poner ejemplos con datos concretos en el prompt (se copian).

## Diseño

### Pantalla (una sola, tres pasos)

1. **Fotos**: botón grande "Sacar foto" (`<input type="file" accept="image/*" capture="environment">`) y "Elegir de la galería" (sin `capture`, `multiple`). Miniaturas con botón quitar. Máximo 4. Línea de privacidad. Widget Turnstile. Botón "Crear aviso".
2. **Analizando**: estado de carga con texto que explica qué pasa.
3. **Aviso**: campos editables (título, descripción), precio como rango, nota "Precio estimado, compáralo antes de publicar". Lista "Completa esto" con los datos que la IA no pudo ver. Botones copiar. Campo "¿La IA se equivocó en algo?" + "Volver a crear". Enlaces MercadoLibre / Facebook / Yapo. "Empezar con otro objeto".

Estados: prohibido (aviso, sin anuncio), límite personal alcanzado, cuota diaria agotada ("vuelve mañana"), error amable, sin conexión.

### Servidor

- `POST /api/analizar` body `{ fotos: string[] (data URL JPEG), correccion?: string, anterior?: object, turnstile: string }`.
- Orden: validar entrada → verificar Turnstile (`TURNSTILE_SECRET`) → tope global → límite por IP → llamar IA → validar JSON (reintento 1 vez) → contabilizar neuronas → responder.
- Validación de entrada: 1–4 fotos, cada una `data:image/jpeg;base64,` y ≤ 700 KB decodificada; corrección ≤ 500 caracteres.
- Límite por persona: 8 análisis/día por IP (`CF-Connecting-IP`), guardada como SHA-256(IP + fecha UTC + `SALT`). Tabla D1 `uso(dia, clave, n)`.
- Tope global: suma de `usage.neurons` por día en D1 `cuota(dia, neuronas)`; si ≥ 9.000, responde 429 `{ error: "cuota" }`. Si Workers AI devuelve error de cuota, mismo mensaje.
- Solo se cuentan intentos que llegan a llamar a la IA.
- Las fotos y textos no se guardan: solo contadores con claves hasheadas.

### IA (`lib/ia.js`)

- Exporta `generarAviso(env, { fotos, correccion, anterior })` → `{ datos, neuronas }`. Único archivo que sabe de Workers AI.
- Modelo `@cf/google/gemma-4-26b-a4b-it`, `temperature` 0.2, `max_tokens` 900, json_schema, sin razonamiento.
- `lib/aviso.js`: esquema y `validarAviso(obj)` que normaliza (recorta título a 60, precios enteros, min ≤ max, redondeo) o devuelve error.
- Prohibidos: campo `prohibido` del modelo + lista de palabras de respaldo en el servidor.

### Cliente

- `src/imagen.js`: `medidaReducida(w, h, max=1024)` (pura, testeada) + reducción con canvas a JPEG 0.8.
- `src/formato.js`: `formatearCLP(n)` → `$45.000`; `rangoCLP(min, max)`; URLs de enlaces (`enlaceMercadoLibre(q)` con slug, `enlaceFacebook(q)`).
- `src/app.js`: estado y pantallas.

### Tests (`node --test`)

Formato CLP y rango, slug/URLs, `medidaReducida`, `validarAviso`, límite por persona (con D1 simulada), validación de entrada.

## Decisiones del constructor (mías)

- Nombre `lovendo` / `lovendo.pages.dev`.
- D1 en vez de KV (permisos del OAuth).
- 8 análisis por IP al día; tope global 9.000 neuronas.
- Yapo solo como "Publicar".
- Redondeo de precios a múltiplos de 1.000 (≥ $10.000) o 500.
