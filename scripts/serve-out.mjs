// Serves the static export in out/ for end-to-end tests. Not used in production.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve('out');
const port = Number(process.env.PORT ?? 4317);
const types = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml'
};

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const file = join(
    root,
    pathname.endsWith('/') ? `${pathname}index.html` : pathname
  );
  const found =
    file.startsWith(root + sep) &&
    statSync(file, { throwIfNoEntry: false })?.isFile();

  if (!found) {
    const missing = join(root, '404.html');
    response.writeHead(404, { 'Content-Type': types['.html'] });
    createReadStream(missing).pipe(response);
    return;
  }

  // Video seeking needs byte ranges.
  const { size } = statSync(file);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  response.writeHead(range ? 206 : 200, {
    'Content-Type': types[extname(file)] ?? 'application/octet-stream',
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
    ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` })
  });
  createReadStream(file, { start, end }).pipe(response);
}).listen(port, '127.0.0.1');
