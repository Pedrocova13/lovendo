// Copia a dist/ solo lo que se publica (sin tests, docs ni la lógica del servidor).
import { cpSync, rmSync, existsSync } from 'node:fs';

const files = ['index.html', '404.html', 'styles.css', 'src', 'assets', 'robots.txt', 'sitemap.xml', 'manifest.webmanifest', '_headers'];
rmSync('dist', { recursive: true, force: true });
for (const f of files) if (existsSync(f)) cpSync(f, `dist/${f}`, { recursive: true });
console.log(`dist/ listo: ${files.filter(existsSync).join(', ')}`);
