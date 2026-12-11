export type Document = { id: string; title?: string; text: string; tags?: string[] };
export type Needle = { docId: string; text: string; critical?: boolean };
export type Case = { id: string; query: string; needles: Needle[] };
export type Corpus = { name?: string; documents: Document[]; cases: Case[]; budgets?: number[] };
export type Hit = { docId: string; score: number; snippet: string; bytes: number; duplicateOf?: string };
export type BudgetResult = { budget: number; usedBytes: number; recallAt5: number; mrr: number; evidenceRecall: number; cases: CaseResult[]; hits: Hit[] };
export type CaseResult = { id: string; query: string; expectedDocs: string[]; rankedDocs: string[]; found: boolean[]; snippets: { docId: string; text: string; bytes: number }[] };
export type Finding = { rule: string; severity: 'error' | 'warn'; title: string; detail: string };
export type Report = { name: string; score: number; grade: string; verdict: string; summary: { documents: number; cases: number; needles: number; critical: number; bestRecall: number; bestBytes: number }; budgets: BudgetResult[]; findings: Finding[]; method: string };

const STOP = new Set('the a an and or to of in on for is are be with this that 的 了 和 是 在 我 你 它 与 及 一个 请 如 何 怎 么 什 么'.split(' '));
export function tokens(input: string): string[] {
  const latin = input.toLowerCase().match(/[a-z0-9_]+/g) ?? [];
  const cjk = input.toLowerCase().match(/[\u4e00-\u9fff]/g) ?? [];
  return [...latin.filter(t => t.length > 1), ...cjk].filter(t => !STOP.has(t));
}
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
export const byteLength = (s: string) => Buffer.byteLength(s, 'utf8');

function validate(raw: unknown): Corpus {
  if (!raw || typeof raw !== 'object') throw new Error('Input must be a JSON object');
  const c = raw as Corpus;
  if (!Array.isArray(c.documents) || c.documents.length < 1 || c.documents.length > 1000) throw new Error('documents must contain 1-1000 items');
  if (!Array.isArray(c.cases) || c.cases.length < 1 || c.cases.length > 500) throw new Error('cases must contain 1-500 items');
  const ids = new Set<string>();
  for (const d of c.documents) {
    if (!d || typeof d.id !== 'string' || !d.id || ids.has(d.id) || typeof d.text !== 'string' || !d.text) throw new Error('Every document needs a unique id and non-empty text');
    ids.add(d.id);
  }
  const caseIds = new Set<string>();
  for (const q of c.cases) {
    if (!q || typeof q.id !== 'string' || !q.id || caseIds.has(q.id) || typeof q.query !== 'string' || !q.query.trim()) throw new Error('Every case needs a unique id and query');
    caseIds.add(q.id);
    if (!Array.isArray(q.needles) || !q.needles.length) throw new Error(`Case ${q.id} needs at least one evidence needle`);
    for (const n of q.needles) if (!ids.has(n.docId) || typeof n.text !== 'string' || !n.text.trim()) throw new Error(`Case ${q.id} references a missing document or empty needle`);
  }
  if (c.budgets && (!Array.isArray(c.budgets) || !c.budgets.length || c.budgets.some(b => !Number.isInteger(b) || b < 128 || b > 65536))) throw new Error('budgets must be integers from 128 to 65536');
  return { ...c, budgets: c.budgets?.length ? [...new Set(c.budgets)].sort((a, b) => a - b) : [512, 1024, 2048, 4096] };
}

function rank(docs: Document[], query: string) {
  const qt = [...new Set(tokens(query))];
  const df = new Map<string, number>();
  for (const t of qt) df.set(t, docs.filter(d => norm(d.text).includes(t)).length);
  return docs.map(d => {
    const text = norm(d.text);
    const title = norm(d.title ?? '');
    const tags = norm((d.tags ?? []).join(' '));
    let score = 0;
    for (const t of qt) {
      const count = text.split(t).length - 1;
      if (!count) continue;
      const idf = Math.log(1 + (docs.length - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      score += idf * (1 + Math.log(count)) * (title.includes(t) ? 2 : 1) * (tags.includes(t) ? 1.5 : 1);
    }
    return { doc: d, score };
  }).filter(h => h.score > 0).sort((a, b) => b.score - a.score || a.doc.id.localeCompare(b.doc.id)).slice(0, 20);
}

function snippet(doc: Document, query: string, maxBytes: number) {
  if (maxBytes < 8) return '';
  const contentLimit = maxBytes - 6; // reserve room for leading/trailing ellipses
  const text = doc.text.trim();
  if (byteLength(text) <= maxBytes) return text;
  const qt = tokens(query);
  let start = 0;
  if (qt.length) {
    const lower = text.toLowerCase();
    const at = qt.map(t => lower.indexOf(t)).filter(i => i >= 0).sort((a, b) => a - b)[0];
    if (at !== undefined) start = Math.max(0, at - 120);
  }
  let out = '';
  for (const ch of text.slice(start)) {
    if (byteLength(out + ch) > contentLimit) break;
    out += ch;
  }
  return (start > 0 ? '…' : '') + out + '…';
}

export function audit(input: unknown): Report {
  const corpus = validate(input);
  const budgets = corpus.budgets!;
  const results: BudgetResult[] = budgets.map(budget => {
    const allHits: Hit[] = [];
    const cases: CaseResult[] = corpus.cases.map(c => {
      const ranked = rank(corpus.documents, c.query);
      const expectedDocs = [...new Set(c.needles.map(n => n.docId))];
      const rankedDocs = ranked.map(h => h.doc.id);
      const found = c.needles.map(n => {
        const d = corpus.documents.find(x => x.id === n.docId)!;
        return norm(d.text).includes(norm(n.text));
      });
      // Independent oracle: which expected documents contain the evidence at all?
      const valid = c.needles.filter((n, i) => found[i]).map(n => n.docId);
      const selected: Hit[] = [];
      let used = 0;
      const seenText = new Map<string, string>();
      for (const h of ranked) {
        if (selected.length >= 5) break;
        const s = snippet(h.doc, c.query, Math.min(600, budget - used));
        if (!s || byteLength(s) > budget - used) continue;
        const key = norm(s);
        const duplicateOf = seenText.get(key);
        if (duplicateOf) continue;
        seenText.set(key, h.doc.id);
        used += byteLength(s);
        selected.push({ docId: h.doc.id, score: Number(h.score.toFixed(3)), snippet: s, bytes: byteLength(s), ...(duplicateOf ? { duplicateOf } : {}) });
      }
      const selectedIds = selected.map(h => h.docId);
      const first = valid.findIndex(id => selectedIds.includes(id));
      allHits.push(...selected);
      return {
        id: c.id, query: c.query, expectedDocs, rankedDocs, found,
        snippets: selected.map(h => ({ docId: h.docId, text: h.snippet, bytes: h.bytes }))
      };
    });
    const total = corpus.cases.length;
    const recallAt5 = cases.reduce((s, c) => {
      const valid = c.expectedDocs.filter(id => c.found[c.expectedDocs.indexOf(id)]);
      return s + (valid.length ? valid.filter(id => c.snippets.some(h => h.docId === id)).length / valid.length : 1);
    }, 0) / total;
    const mrr = cases.reduce((s, c) => {
      const valid = c.expectedDocs.filter(id => c.found[c.expectedDocs.indexOf(id)]);
      const positions = valid.map(id => c.rankedDocs.indexOf(id) + 1).filter(p => p > 0 && p <= 5);
      return s + (positions.length ? 1 / Math.min(...positions) : 0);
    }, 0) / total;
    // Evidence recall is stricter than document recall: exact witness text must survive snippet clipping.
    let evidenceFound = 0;
    let evidenceTotal = 0;
    for (const c of corpus.cases) {
      const r = cases.find(x => x.id === c.id)!;
      for (let i = 0; i < c.needles.length; i++) {
        const n = c.needles[i]!;
        if (!r.found[i]) continue;
        evidenceTotal++;
        const returned = r.snippets.filter(h => h.docId === n.docId).map(h => h.text).join(' ');
        if (norm(returned).includes(norm(n.text))) evidenceFound++;
      }
    }
    const usedBytes = Math.max(0, ...cases.map(c => c.snippets.reduce((s, h) => s + h.bytes, 0)));
    return { budget, usedBytes, recallAt5, mrr, evidenceRecall: evidenceTotal ? evidenceFound / evidenceTotal : 1, cases, hits: allHits.slice(0, 20) };
  });
  const best = results.reduce((a, b) => b.evidenceRecall > a.evidenceRecall ? b : a);
  const findings: Finding[] = [];
  for (const c of corpus.cases) {
    const r = best.cases.find(x => x.id === c.id)!;
    c.needles.forEach((n, i) => {
      if (!r.found[i]) findings.push({ rule: 'R101', severity: 'error', title: 'Evidence does not exist in source', detail: `${c.id}: needle "${n.text}" is absent from document ${n.docId}. Fix the fixture before judging retrieval.` });
      else if (!r.snippets.some(h => h.docId === n.docId)) findings.push({ rule: 'R102', severity: n.critical ? 'error' : 'warn', title: n.critical ? 'Critical evidence missing' : 'Evidence missing from returned context', detail: `${c.id}: ${n.docId} ranked #${r.rankedDocs.indexOf(n.docId) + 1 || 'outside top 20'} at ${best.budget} B.` });
      else {
        const text = r.snippets.filter(h => h.docId === n.docId).map(h => h.text).join(' ');
        if (!norm(text).includes(norm(n.text))) findings.push({ rule: 'R103', severity: n.critical ? 'error' : 'warn', title: 'Evidence clipped by snippet budget', detail: `${c.id}: the correct document was retrieved, but the witness text was cut. Increase snippet size or center the match.` });
      }
    });
    if (!r.rankedDocs.some(id => c.needles.some(n => n.docId === id))) findings.push({ rule: 'R104', severity: 'error', title: 'No relevant document ranked', detail: `${c.id}: query "${c.query}" matched none of the expected documents.` });
  }
  if (best.usedBytes > best.budget) findings.push({ rule: 'R105', severity: 'error', title: 'Byte budget exceeded', detail: `${best.usedBytes} B returned for a ${best.budget} B budget.` });
  const score = Math.round(100 * (0.7 * best.evidenceRecall + 0.3 * best.recallAt5));
  const errors = findings.filter(f => f.severity === 'error').length;
  const finalScore = Math.min(score, errors ? 45 : findings.length ? 70 : 100);
  const grade = finalScore >= 90 ? 'A' : finalScore >= 78 ? 'B' : finalScore >= 66 ? 'C' : finalScore >= 52 ? 'D' : 'F';
  return {
    name: corpus.name || 'Untitled corpus', score: finalScore, grade, verdict: errors ? 'fail' : findings.length ? 'review' : 'pass',
    summary: { documents: corpus.documents.length, cases: corpus.cases.length, needles: corpus.cases.reduce((s, c) => s + c.needles.length, 0), critical: corpus.cases.reduce((s, c) => s + c.needles.filter(n => n.critical).length, 0), bestRecall: best.recallAt5, bestBytes: best.usedBytes },
    budgets: results, findings,
    method: 'Deterministic BM25-style lexical ranking; title x2, tags x1.5; top 5; UTF-8 byte-bounded snippets; exact normalized evidence matching. No model calls, no network, no telemetry.'
  };
}
