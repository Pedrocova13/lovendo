# Lovendo

Web para armar un aviso de venta de cosas usadas a partir de 1 a 4 fotos: la IA propone título, descripción y un precio estimado en pesos chilenos, y la persona lo corrige antes de publicarlo en MercadoLibre, Facebook Marketplace o Yapo.

- Sin cuentas. No guarda fotos ni textos.
- Cloudflare Pages + Pages Functions (`functions/api/[[path]].js`), Workers AI y D1 para los contadores diarios.
- Límite de 8 avisos por persona al día y un tope diario global. Turnstile antes de cada análisis.

## Desarrollo

```sh
npm install
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply lovendo --local
npm run dev      # http://localhost:8821
npm test
```

La llamada al modelo está aislada en `lib/ia.js`: para cambiar de proveedor basta reescribir `llamarModelo()`.

## Despliegue

GitHub Actions publica en Cloudflare Pages al hacer push a `main` (ver `.github/workflows/deploy.yml`). Necesita el secreto `CLOUDFLARE_API_TOKEN` y la variable `CLOUDFLARE_ACCOUNT_ID` en el repo, y los secretos `TURNSTILE_SECRET` y `SALT` en el proyecto de Pages.
