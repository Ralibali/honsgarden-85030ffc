// Run from the repository root with Node 24. No network or database credentials needed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { product, receive } from '../supabase/functions/web-withdrawal/handler.ts';
const id = 'a799ae09-eb07-4898-8693-9f2d8ca30923';
const fields = { product, format: 'text-file', id, confirmed: true, name: 'Testperson', agreement: 'Order TEST-17' };
const time = '2026-12-22T09:08:07.000Z';
const req = (input, origin = 'https://honsgarden.se') => new Request('https://example.invalid/', {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(input),
});

test('Do not record an unconfirmed, ambiguous or invalid notice', async () => {
  let records = 0;
  const record = () => { records++; return Promise.resolve(time); };
  for (const bad of [{ confirmed: false }, { confirmed: 'yes' }, { name: '   ' }, { name: 'Test\r\nNamn' },
    { agreement: '' }, { agreement: 'a'.repeat(241) }, { product: 'Unknown' }, { id: '123' }, { format: '' }]) {
    assert.equal((await receive(req({ ...fields, ...bad }), record, () => true)).status, 400);
  }
  assert.equal((await receive(req(fields, 'https://example.invalid'), record, () => true)).status, 403);
  assert.equal((await receive(req(fields), record, () => false)).status, 429);
  assert.equal((await receive(req({ ...fields, padding: 'x'.repeat(4096) }), record, () => true)).status, 413);
  assert.equal(records, 0);
});

test('Do not claim receipt if persistence fails', async () => {
  for (const save of [async () => null, async () => 'bad', async () => { throw Error('internal'); }]) {
    const response = await receive(req(fields), save, () => true);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { received: false });
  }
});

test('A receipt contains the exact declaration, server time and reference, with no payment action', async () => {
  let notice;
  for (const language of ['sv', 'en']) {
    const response = await receive(req({ ...fields, language, receivedAt: '2021-01-01' }), async (n) => {
      notice = n; return time;
    }, () => true);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const result = await response.json();
    assert.equal(result.received, true);
    assert.equal(result.receivedAt, time);
    for (const value of [product, fields.name, fields.agreement, notice.statement, time, id]) {
      assert.ok(result.receipt.includes(value));
    }
    assert.equal(notice.receipt_format, fields.format);
    assert.equal(notice.request_id, id);
  }
});
