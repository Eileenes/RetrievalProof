import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createServer } from '../src/server.js';

let server: Server; let base: string;
beforeAll(async () => {
  server = createServer();
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(r => server.close(() => r())));
describe('HTTP API', () => {
  it('health check', async () => { const r = await fetch(base + '/api/health'); expect(r.status).toBe(200); expect((await r.json()).status).toBe('ok'); });
  it('serves the console and assets', async () => {
    expect((await fetch(base + '/')).status).toBe(200);
    expect((await fetch(base + '/app.js')).headers.get('content-type')).toContain('javascript');
    expect((await fetch(base + '/style.css')).headers.get('content-type')).toContain('css');
  });
  it('runs a core audit', async () => {
    const r = await fetch(base + '/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documents: [{ id: 'a', text: 'The answer is forty two.' }], cases: [{ id: 'q', query: 'What is the answer?', needles: [{ docId: 'a', text: 'forty two' }] }] }) });
    expect(r.status).toBe(200); const d = await r.json(); expect(d.score).toBe(100); expect(d.summary.needles).toBe(1);
  });
  it('returns validation errors as 400', async () => { const r = await fetch(base + '/api/audit', { method: 'POST', body: '{}' }); expect(r.status).toBe(400); });
  it('rejects wrong methods', async () => { expect((await fetch(base + '/api/audit')).status).toBe(405); });
  it('lists and loads demos', async () => {
    expect((await (await fetch(base + '/api/demos')).json()).length).toBe(3);
    const r = await (await fetch(base + '/api/demo/clipped')).json(); expect(r.report.verdict).toBe('fail');
  });
  it('handles traversal and unknown APIs', async () => {
    expect((await fetch(base + '/static/..%2f..%2fpackage.json')).status).toBe(403);
    expect((await fetch(base + '/api/nope')).status).toBe(404);
  });
});
