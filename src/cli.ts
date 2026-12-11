import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { audit, type Report } from './core/index.js';
import { createServer } from './server.js';

function textReport(r: Report) {
  return [
    `${r.name}: ${r.score}/100 (${r.grade}) — ${r.verdict.toUpperCase()}`,
    `${r.summary.cases} cases · ${r.summary.needles} evidence needles · best recall ${(r.summary.bestRecall * 100).toFixed(0)}%`,
    '',
    'Budget frontier:',
    ...r.budgets.map(b => `  ${String(b.budget).padStart(5)} B → evidence ${(b.evidenceRecall * 100).toFixed(0)}% · recall@5 ${(b.recallAt5 * 100).toFixed(0)}% · MRR ${b.mrr.toFixed(2)}`),
    '',
    ...r.findings.map(f => `[${f.severity.toUpperCase()}] ${f.rule} ${f.title}: ${f.detail}`),
    '',
    r.method
  ].join('\n');
}
const args = process.argv.slice(2);
const cmd = args[0] || 'help';
if (cmd === 'serve') {
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '127.0.0.1';
  createServer().listen(port, host, () => console.log(`RetrievalProof listening on http://${host}:${port}`));
} else if (cmd === 'audit') {
  const file = args[1];
  if (!file) { console.error('Usage: retrievalproof audit <corpus.json> [--json]'); process.exit(2); }
  try {
    const result = audit(JSON.parse(await readFile(resolve(file), 'utf8')));
    console.log(args.includes('--json') ? JSON.stringify(result, null, 2) : textReport(result));
    process.exitCode = result.verdict === 'fail' ? 1 : 0;
  } catch (e) { console.error(e instanceof Error ? e.message : 'Audit failed'); process.exitCode = 2; }
} else if (cmd === 'demo') {
  const { getDemo } = await import('./demos.js');
  const demo = getDemo(args[1] || 'clean');
  if (!demo) { console.error('Unknown demo'); process.exitCode = 2; }
  else { const r = audit(demo); console.log(args.includes('--json') ? JSON.stringify(r, null, 2) : textReport(r)); process.exitCode = r.verdict === 'fail' ? 1 : 0; }
} else {
  console.log('RetrievalProof — evidence-recall audits\n\n  retrievalproof serve\n  retrievalproof audit corpus.json [--json]\n  retrievalproof demo clean|clipped|broken\n\nEnvironment: PORT=8787 HOST=127.0.0.1');
}
