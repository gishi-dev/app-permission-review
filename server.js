import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const types = new Map([
  ['index.html', 'text/html'], ['style.css', 'text/css'],
  ['app.js', 'text/javascript'], ['review.js', 'text/javascript'],
  ['records.json', 'application/json'], ['ideas.json', 'application/json']
]);
const port = Number(process.env.PORT || 4262);
createServer((request, response) => {
  const file = request.url === '/' ? 'index.html' : request.url.slice(1);
  if (request.method !== 'GET' || !types.has(file)) return response.writeHead(404).end();
  response.writeHead(200, {
    'Content-Type': types.get(file) + '; charset=utf-8',
    'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store'
  });
  response.end(readFileSync(new URL(file, import.meta.url)));
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
