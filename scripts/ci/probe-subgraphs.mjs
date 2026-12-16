import { fileURLToPath } from 'node:url';

const hosts = new Set([
  'api.studio.thegraph.com',
  'api.goldsky.com',
  'subgraph.arthera.net',
  'subgraph-test.arthera.net',
  'api.haven1.0xgraph.xyz',
  'the-graph.kava.io',
  'elated-tan-skat-graph.skalenodes.com:8000',
]);

// #24: warn only for the exact endpoint and symptom. A replacement deployment starts with no exception.
const knownFailures = new Map([
  ['https://subgraph.arthera.net/subgraphs/name/ichifarm/thirdfy', 'HTTP 403'],
  ['https://subgraph-test.arthera.net/subgraphs/name/ichifarm/thirdfy', 'HTTP 403'],
  [
    'https://api.haven1.0xgraph.xyz/api/public/4ba4443d-fa4a-4ec0-be0d-ba1a189c2277/subgraphs/haven1-v2-ichi-hswap/v0.0.1/gn',
    'DNS',
  ],
  [
    'https://api.haven1.0xgraph.xyz/api/public/4ba4443d-fa4a-4ec0-be0d-ba1a189c2277/subgraphs/ichi-staging-v2/v0.0.1/gn',
    'DNS',
  ],
  ['https://the-graph.kava.io/subgraphs/name/ichi-org/kava-v1-kinetix', 'HTTP 503'],
  ['https://elated-tan-skat-graph.skalenodes.com:8000/subgraphs/name/ichi-org/skale-europa-v1-sushiswap', 'timeout'],
]);

async function check(url, fetchImpl) {
  if (url.protocol !== 'https:' || !hosts.has(url.host) || url.username || url.password || url.search || url.hash) {
    return 'unexpected public URL';
  }

  try {
    const response = await fetchImpl(url.href, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ _meta { deployment block { hash } } }' }),
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });

    if (!response.ok) return `HTTP ${response.status}`;
    const { data, errors } = await response.json();

    if (errors?.length) return 'GraphQL error';
    const meta = data?._meta;

    if (!meta?.deployment || !meta.block?.hash) return 'missing metadata';
  } catch (error) {
    if (error.name === 'TimeoutError') return 'timeout';

    if (error.cause?.code === 'ENOTFOUND') return 'DNS';

    return 'request or response error';
  }
}

export async function probe(config, fetchImpl = fetch) {
  const endpoints = new Map();

  for (const [chain, dexes] of Object.entries(config)) {
    for (const [dex, graph] of Object.entries(dexes)) {
      for (const route of [graph.url, graph.publishedUrl]) {
        if (route === 'none' || route.includes('[api-key]')) continue;
        const url = new URL(route);

        if (url.hostname === 'graph-api.amplifiliquidity.com') continue;
        endpoints.set(url.href, { url, label: `${chain}/${dex}` });
      }
    }
  }

  const results = [];

  for (const { url, label } of endpoints.values()) {
    const failure = await check(url, fetchImpl);
    results.push({ label, failure, warning: !!failure && knownFailures.get(url.href) === failure });
  }

  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { graphUrls } = await import('../../dist/ci/graphql/constants.js');
  const results = await probe(graphUrls);
  console.log(`Checked ${results.length} public subgraphs`);

  if (!results.length) throw new Error('No public subgraphs configured');

  for (const { label, failure, warning } of results) {
    if (!failure) continue;
    console.log(`::${warning ? 'warning' : 'error'}::${label} – ${failure}`);

    if (!warning) process.exitCode = 1;
  }
}
