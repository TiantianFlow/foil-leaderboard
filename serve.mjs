// 本地预览：node serve.mjs [目录] [端口]。站点挂在 /foil-leaderboard/ 下，和 GitHub Pages 的地址结构一样。
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const dir = process.argv[2] ?? 'dist'; const port = Number(process.argv[3] ?? 4173); const base = '/foil-leaderboard/';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') { res.writeHead(302, { location: base }); return res.end(); }
  let file = join(dir, normalize(path.startsWith(base) ? path.slice(base.length - 1) : '/404.html')); let code = 200;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { const en = /(?:^|\/)en(?:\/|$)/.test(path); file = join(dir, en ? 'en/404.html' : '404.html'); code = 404; }
  const size = statSync(file).size; const type = types[extname(file)] ?? 'application/octet-stream'; const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
  if (m) { const a = Number(m[1]); const b = m[2] ? Number(m[2]) : size - 1; res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${b}/${size}`, 'accept-ranges': 'bytes', 'content-length': b - a + 1 }); return createReadStream(file, { start: a, end: b }).pipe(res); }
  res.writeHead(code, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes' }); createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}${base}`));
