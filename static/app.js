const $ = s => document.querySelector(s);
const corpus = $('#corpus');
const result = $('#result');
const schema = {
  name: 'my-knowledge-base', budgets: [256, 512, 1024],
  documents: [{ id: 'billing', title: 'Refund policy', tags: ['refund'], text: 'Refunds are available within 30 days. Processing takes 5 business days.' }],
  cases: [{ id: 'window', query: 'How long do I have to request a refund?', needles: [{ docId: 'billing', text: 'within 30 days', critical: true }] }]
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function loadDemo(id) {
  $('#status').textContent = 'Loading…';
  const res = await fetch(`/api/demo/${id}`);
  const data = await res.json();
  corpus.value = JSON.stringify(data.corpus, null, 2);
  render(data.report); $('#status').textContent = `Loaded ${id} example`;
}
function render(r) {
  const v = r.verdict;
  $('#result').innerHTML = `<div class="score-head"><div class="ring ${v}" style="--p:${r.score}"><div><b>${r.score}</b><small>/ 100 · ${r.grade}</small></div></div><div><div class="verdict ${v}">${esc(v)}</div><h2>${esc(r.name)}</h2><p>${r.summary.cases} cases · ${r.summary.needles} evidence needles · ${r.summary.documents} documents</p></div></div>
  <h3>BYTE-BUDGET FRONTIER</h3>${r.budgets.map(b => `<div class="budget-row"><code>${b.budget} B</code><div class="bar"><i style="width:${Math.round(b.evidenceRecall*100)}%"></i></div><strong>${Math.round(b.evidenceRecall*100)}%</strong></div>`).join('')}
  <h3>EVIDENCE FINDINGS (${r.findings.length})</h3>${r.findings.length ? r.findings.map(f => `<div class="finding ${f.severity}"><b><span class="rule">${f.rule} · ${f.severity.toUpperCase()}</span>${esc(f.title)}</b><p>${esc(f.detail)}</p></div>`).join('') : '<div class="pass">✓ Every expected witness survived the best budget. No findings.</div>'}
  <details><summary>Inspect retrieval method and full JSON report</summary><pre>${esc(JSON.stringify(r, null, 2))}</pre></details>`;
}
async function run() {
  $('#run').disabled = true; $('#status').textContent = 'Auditing locally…';
  try {
    const input = JSON.parse(corpus.value);
    const res = await fetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Audit failed');
    render(data); $('#status').textContent = `Done · ${data.findings.length} findings`;
  } catch (e) { $('#status').textContent = e.message; }
  finally { $('#run').disabled = false; }
}
document.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => loadDemo(b.dataset.demo));
$('#sample').onclick = () => { corpus.value = JSON.stringify(schema, null, 2); $('#status').textContent = 'Schema loaded'; };
$('#run').onclick = run;
$('#file').onclick = () => $('#fileinput').click();
$('#fileinput').onchange = async e => { const f = e.target.files[0]; if (f) { corpus.value = await f.text(); $('#status').textContent = `Imported ${f.name}`; } };
corpus.value = JSON.stringify(schema, null, 2);
const demo = new URLSearchParams(location.search).get('demo');
if (demo) loadDemo(demo);
