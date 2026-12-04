// Límite de análisis por persona y tope diario de neuronas, guardados en D1.
export const LIMITE_PERSONA = 8;
// Workers AI regala 10.000 neuronas al día; cortamos antes para no llegar a pagar ni a ver errores.
export const TOPE_NEURONAS = 9000;

export const diaUTC = (fecha = new Date()) => fecha.toISOString().slice(0, 10);

export async function claveIP(ip, dia, sal) {
  const datos = new TextEncoder().encode(`${ip}|${dia}|${sal}`);
  const hash = await crypto.subtle.digest('SHA-256', datos);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function revisarLimites(db, clave, dia) {
  const cuota = await db.prepare('SELECT neuronas FROM cuota WHERE dia = ?').bind(dia).first();
  if (cuota && cuota.neuronas >= TOPE_NEURONAS) return { ok: false, motivo: 'cuota' };
  const uso = await db.prepare('SELECT n FROM uso WHERE dia = ? AND clave = ?').bind(dia, clave).first();
  if (uso && uso.n >= LIMITE_PERSONA) return { ok: false, motivo: 'persona' };
  return { ok: true };
}

export async function registrarUso(db, clave, dia, neuronas) {
  await db.batch([
    db.prepare('INSERT INTO uso (dia, clave, n) VALUES (?, ?, 1) ON CONFLICT (dia, clave) DO UPDATE SET n = n + 1')
      .bind(dia, clave),
    db.prepare('INSERT INTO cuota (dia, neuronas) VALUES (?, ?) ON CONFLICT (dia) DO UPDATE SET neuronas = neuronas + excluded.neuronas')
      .bind(dia, neuronas),
  ]);
}
