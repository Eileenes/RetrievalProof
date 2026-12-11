import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { audit, type Report } from './core/index.js';
import { demos, getDemo } from './demos.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const json = (code: number, data: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
    try {
      if (url.pathname === '/api/health') return json(200, { status: 'ok', service: 'retrievalproof', version: '1.0.0' });
      if (url.pathname === '/api/demos') return json(200, demos.map(d => ({ id: d.id, name: d.name, description: d.description })));
      if (url.pathname.startsWith('/api/demo/')) {
        const demo = getDemo(url.pathname.slice(10));
        return demo ? json(200, { corpus: demo, report: audit(demo) }) : json(404, { error: 'Unknown demo' });
      }
      if (url.pathname === '/api/audit') {
        if (req.method !== 'POST') return json(405, { error: 'Use POST' });
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body) > 2_000_000) return json(413, { error: 'Maximum input is 2 MB' });
        }
        try { return json(200, audit(JSON.parse(body))); }
        catch (e) { return json(400, { error: e instanceof Error ? e.message : 'Invalid corpus' }); }
      }
      if (url.pathname.startsWith('/api/')) return json(404, { error: 'Not found' });
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Method not allowed' });
      const requested = url.pathname === '/' ? '/index.html' : url.pathname;
      const file = path.resolve(root, 'static', '.' + decodeURIComponent(requested));
      if (!file.startsWith(path.resolve(root, 'static') + path.sep)) return json(403, { error: 'Forbidden' });
      try {
        const data = await readFile(file);
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(req.method === 'HEAD' ? undefined : data);
      } catch { json(404, { error: 'Not found' }); }
    } catch { json(500, { error: 'Internal server error' }); }
  });
}
