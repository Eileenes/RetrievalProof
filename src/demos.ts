import type { Corpus } from './core/index.js';

const ops: Corpus = {
  name: 'deploy-runbook',
  documents: [
    { id: 'rollback', title: 'Production rollback runbook', tags: ['deploy', 'rollback'], text: 'To roll back checkout-api, first verify the current release with `deployctl status`. If error rate exceeds 2 percent for five minutes, run `deployctl rollback checkout-api --to previous`. The previous artifact remains available for 30 days. Never delete the release artifact before validation completes.' },
    { id: 'database', title: 'Database migration safety', tags: ['database', 'deploy'], text: 'Migrations are expand-then-contract. Add the nullable column first. Backfill in batches of 500 rows. Only remove the old column after two successful production deploys and a verified backup. The backup bucket is s3://ops-backups with a 35 day retention policy.' },
    { id: 'secrets', title: 'Key rotation policy', tags: ['security'], text: 'Rotate the signing key every 90 days. Keep the previous key active for a 24 hour overlap. Store keys in the vault, never in environment logs. Revoke the old key after verifying zero authentication failures.' },
    { id: 'noise', title: 'Team lunch', tags: [], text: 'The team lunch is on Friday. Please choose pizza or salad by Thursday noon. The office plants need watering.' }
  ],
  budgets: [256, 512, 1024, 2048],
  cases: [
    { id: 'rollback-command', query: 'How do I roll back checkout-api after errors?', needles: [{ docId: 'rollback', text: 'deployctl rollback checkout-api --to previous', critical: true }, { docId: 'rollback', text: 'error rate exceeds 2 percent for five minutes' }] },
    { id: 'migration-order', query: 'When can I remove the old database column?', needles: [{ docId: 'database', text: 'after two successful production deploys and a verified backup', critical: true }] },
    { id: 'rotation-overlap', query: 'How long does the previous signing key remain active?', needles: [{ docId: 'secrets', text: '24 hour overlap', critical: true }] }
  ]
};

const clipped: Corpus = {
  name: 'clipped-evidence',
  documents: [
    { id: 'policy', title: 'Refund policy', tags: ['refund'], text: 'Section 1. Customers may request a refund within thirty days of purchase. Section 2. Refunds are issued to the original payment method. Section 3. Enterprise customers must obtain written approval from their account manager. Section 4. Refund processing takes five to seven business days. Section 5. Digital gift cards are non-refundable. The exact refund window starts on the delivery confirmation timestamp, not the order creation timestamp.' },
    { id: 'faq', title: 'Shipping FAQ', tags: ['delivery'], text: 'Standard shipping takes three to five business days. Refund requests do not cancel an existing shipment automatically. Contact support to stop delivery.' }
  ],
  budgets: [128, 192, 256],
  cases: [{ id: 'window', query: 'When does the refund window start?', needles: [{ docId: 'policy', text: 'starts on the delivery confirmation timestamp, not the order creation timestamp', critical: true }] }]
};

const broken: Corpus = {
  name: 'broken-fixture',
  documents: [
    { id: 'guide', title: 'Rate limits', tags: ['api'], text: 'The API allows 100 requests per minute. Burst traffic may receive HTTP 429. Retry after the number of seconds in the Retry-After header.' }
  ],
  cases: [{ id: 'limit', query: 'What is the API request limit?', needles: [{ docId: 'guide', text: '500 requests per minute', critical: true }] }]
};

const all: Array<Corpus & { id: string; description: string }> = [
  { ...ops, id: 'clean', description: 'A realistic runbook where evidence survives tight byte budgets.' },
  { ...clipped, id: 'clipped', description: 'The right document ranks first, but the exact witness is cut off.' },
  { ...broken, id: 'broken', description: 'A fixture that cites evidence absent from its source: catch bad tests first.' }
];
export const demos = all;
export function getDemo(id: string) { return all.find(d => d.id === id); }
