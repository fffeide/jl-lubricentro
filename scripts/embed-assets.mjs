// Empaqueta dist/ dentro del Worker: genera worker/static.gen.ts con cada archivo en base64.
// Así el deploy es un solo script, sin la subida aparte de archivos estáticos.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const DIST = 'dist';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
};
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(DIST);

const entries = files.sort().map((p) => {
  const path = '/' + relative(DIST, p).split('\\').join('/');
  const type = TYPES[extname(p)];
  if (!type) throw new Error(`Tipo desconocido para ${path}`);
  return `  ${JSON.stringify(path)}: [${JSON.stringify(type)}, ${JSON.stringify(readFileSync(p).toString('base64'))}],`;
});
writeFileSync('worker/static.gen.ts', `// Generado por scripts/embed-assets.mjs. No editar.\nexport const FILES: Record<string, [string, string]> = {\n${entries.join('\n')}\n};\n`);
console.log(`static.gen.ts: ${files.length} archivos`);
