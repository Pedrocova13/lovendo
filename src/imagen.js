// Reduce las fotos en el navegador antes de subirlas: menos datos móviles y menos tokens.
export const LADO_MAX = 1024;
const LIMITE_BYTES = 650 * 1024; // el servidor acepta 700 KB; dejamos margen

export function medidaReducida(ancho, alto, max = LADO_MAX) {
  const escala = Math.min(1, max / Math.max(ancho, alto));
  return { ancho: Math.max(1, Math.round(ancho * escala)), alto: Math.max(1, Math.round(alto * escala)) };
}

async function decodificar(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch { /* algunos formatos solo los decodifica <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const aDataURL = (blob) => new Promise((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = () => mal(r.error);
  r.readAsDataURL(blob);
});

// Devuelve un data URL JPEG de 1024 px como máximo en el lado mayor.
export async function reducirFoto(file) {
  const img = await decodificar(file);
  const { ancho, alto } = medidaReducida(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // un PNG transparente no queda negro al pasar a JPEG
  ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(img, 0, 0, ancho, alto);
  img.close?.();
  for (const calidad of [0.8, 0.65, 0.5]) {
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', calidad));
    if (blob && blob.size <= LIMITE_BYTES) return aDataURL(blob);
  }
  throw new Error('foto muy pesada');
}
