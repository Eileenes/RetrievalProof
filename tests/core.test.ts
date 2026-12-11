import { describe, it, expect } from 'vitest';
import { audit, tokens, byteLength } from '../src/core/index.js';
import { getDemo } from '../src/demos.js';

describe('tokenization', () => {
  it('handles CJK, identifiers and stopwords', () => {
    expect(tokens('如何 Rollback checkout_api now')).toEqual(['rollback', 'checkout_api', 'now']);
    expect(tokens('退款期限是多久')).toEqual(['退', '款', '期', '限', '多', '久']);
  });
  it('counts UTF-8 bytes, not characters', () => expect(byteLength('退款')).toBe(6));
});
describe('audit calibration', () => {
  it('clean corpus passes with full evidence recall', () => {
    const r = audit(getDemo('clean'));
    expect(r.verdict).toBe('pass'); expect(r.score).toBe(100); expect(r.grade).toBe('A'); expect(r.findings).toHaveLength(0);
    expect(r.budgets.reduce((a, b) => a.evidenceRecall > b.evidenceRecall ? a : b).evidenceRecall).toBe(1);
    expect(r.budgets.every(b => b.usedBytes <= b.budget)).toBe(true);
  });
  it('clipped corpus flags lost witness despite correct ranking', () => {
    const r = audit(getDemo('clipped'));
    expect(r.verdict).toBe('fail');
    expect(r.findings.some(f => f.rule === 'R103' && f.severity === 'error')).toBe(true);
    const best = r.budgets.reduce((a, b) => a.evidenceRecall > b.evidenceRecall ? a : b);
    expect(best.cases[0]?.rankedDocs[0]).toBe('policy');
  });
  it('broken fixture fails before retrieval can be blamed', () => {
    const r = audit(getDemo('broken'));
    expect(r.verdict).toBe('fail');
    expect(r.findings.some(f => f.rule === 'R101')).toBe(true);
    expect(r.score).toBeLessThanOrEqual(45);
  });
  it('budget frontier improves monotonically', () => {
    const r = audit({ ...getDemo('clipped'), budgets: [128, 256, 512, 1024, 4096] });
    for (let i = 1; i < r.budgets.length; i++) expect(r.budgets[i]!.evidenceRecall).toBeGreaterThanOrEqual(r.budgets[i - 1]!.evidenceRecall);
  });
});
describe('validation and edge cases', () => {
  it('rejects duplicate document ids', () => {
    const c = getDemo('clean')!;
    expect(() => audit({ ...c, documents: [c.documents[0], c.documents[0]] })).toThrow(/unique id/);
  });
  it('rejects missing source references', () => {
    const c = getDemo('clean')!;
    expect(() => audit({ ...c, cases: [{ id: 'x', query: 'x', needles: [{ docId: 'missing', text: 'x' }] }] })).toThrow(/missing document/);
  });
  it('rejects out-of-range budgets', () => expect(() => audit({ ...getDemo('clean'), budgets: [1] })).toThrow(/budgets/));
  it('deduplicates and sorts budgets', () => expect(audit({ ...getDemo('clean'), budgets: [1024, 256, 1024] }).budgets.map(b => b.budget)).toEqual([256, 1024]));
  it('empty matches fail clearly', () => {
    const r = audit({ documents: [{ id: 'a', text: 'alpha beta' }], cases: [{ id: 'x', query: 'zzzz', needles: [{ docId: 'a', text: 'alpha' }] }] });
    expect(r.findings.some(f => f.rule === 'R104')).toBe(true);
  });
  it('is deterministic', () => { const c = getDemo('clipped'); expect(audit(c)).toEqual(audit(c)); });
});
