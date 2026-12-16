import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probe } from './probe-subgraphs.mjs';

const url = 'https://api.goldsky.com/api/public/project/subgraphs/vaults/gn';
const hosted = 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/example';
const gateway = 'https://gateway.thegraph.com/api/[api-key]/subgraphs/id/fixture';
const healthy = { data: { _meta: { deployment: 'fixture', block: { hash: '0xabc' } } } };

test('only unique public routes receive bounded keyless metadata queries', async () => {
  const calls = [];

  const result = await probe(
    {
      1: {
        A: { url, publishedUrl: gateway },
        B: { url: 'none', publishedUrl: url },
        C: { url: hosted, publishedUrl: hosted },
        D: { url: 'none', publishedUrl: 'none' },
      },
    },
    async (endpoint, options) => {
      calls.push([endpoint, options]);

      return Response.json(healthy);
    },
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].failure, undefined);
  assert.equal(calls.length, 1);
  const [[endpoint, options]] = calls;
  assert.equal(endpoint, url);
  assert.equal(options.redirect, 'error');
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(options.headers, { 'content-type': 'application/json' });
  assert.deepEqual(JSON.parse(options.body), { query: '{ _meta { deployment block { hash } } }' });
});

test('warnings are limited to known symptoms, including on hosts that later return 404', async () => {
  const kava = {
    2222: {
      Kinetix: { url: 'https://the-graph.kava.io/subgraphs/name/ichi-org/kava-v1-kinetix', publishedUrl: 'none' },
    },
  };

  const [existing] = await probe(kava, async () => new Response(null, { status: 503 }));
  assert.equal(existing.warning, true);

  for (const response of [
    new Response(null, { status: 404 }),
    Response.json({ errors: [{ message: 'deployment gone' }], ...healthy }),
    Response.json({ data: { _meta: { deployment: 'only' } } }),
  ]) {
    const [changed] = await probe(kava, async () => response);
    assert.ok(changed.failure);
    assert.equal(changed.warning, false);
  }
});

test('a replacement path cannot inherit the same chain and DEX warning', async () => {
  const replacement = 'https://the-graph.kava.io/subgraphs/name/ichi-org/kava-v2-kinetix';

  const [changed] = await probe(
    { 2222: { Kinetix: { url: replacement, publishedUrl: 'none' } } },
    async () => new Response(null, { status: 503 }),
  );

  assert.equal(changed.failure, 'HTTP 503');
  assert.equal(changed.warning, false);
});

test('unexpected hosts and credential-bearing URLs fail without a request', async () => {
  let calls = 0;

  for (const target of ['https://other.example/', url + '?key=fixture', 'https://a:b@api.goldsky.com/']) {
    const [entry] = await probe({ 1: { A: { url: target, publishedUrl: 'none' } } }, async () => {
      calls += 1;
    });

    assert.ok(entry.failure);
    assert.equal(entry.warning, false);
  }

  assert.equal(calls, 0);
});
