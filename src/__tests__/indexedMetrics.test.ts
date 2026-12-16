/* eslint-env jest */
/* global AbortController */
/* eslint-disable camelcase */
/* eslint-disable no-underscore-dangle */
import { JsonRpcProvider } from 'ethers';
import { buildSchema, graphql } from 'graphql';
import { ClientError, request } from 'graphql-request';
import * as contracts from '../contracts';
import { getFeeAprs } from '../functions/getFeeAprs';
import * as priceFromPool from '../functions/priceFromPool';
import * as vaultModule from '../functions/vault';
import { getVaultMetrics } from '../functions/vaultMetrics';
import {
  _getDeposits,
  _getFeesCollectedEvents,
  _getRebalances,
  _getWithdraws,
  readMetricEvents,
} from '../functions/_vaultEvents';
import {
  graphqlRequest,
  oldestSourceTimestamp,
  readIndexedEventPage,
  sendFeeAprQueryRequest,
} from '../graphql/functions';
import { SupportedChainId, SupportedDex } from '../types';
import cache from '../utils/cache';

jest.mock('graphql-request', () => ({ ...jest.requireActual('graphql-request'), request: jest.fn() }));
jest.mock('../utils/getGraphUrls', () => ({
  getGraphUrls: () => ({
    publishedUrl: 'fixture:primary',
    url: 'fixture:fallback',
    version: 2,
    isAmplifiHosted: false,
  }),
}));

const transport = request as jest.Mock;
const address = '0x1111111111111111111111111111111111111111';
const hash = `0x${'1'.repeat(64)}`;
const nextHash = `0x${'2'.repeat(64)}`;
const timestamp = 1700000000;
const provider = {} as JsonRpcProvider;
const feeData = { feeApr_1d: 2, feeApr_3d: 3, feeApr_7d: 4, feeApr_30d: 5 };
const ONE = 10n ** 18n;

const row = (n: number, createdAtTimestamp = timestamp - 1, vault = address) => ({
  id: String(n).padStart(6, '0'),
  vault,
  createdAtTimestamp: String(createdAtTimestamp),
  totalAmount0: String(n),
  totalAmount1: '0',
  totalSupply: '1',
  sqrtPrice: String(2n ** 96n),
  feeAmount0: '0',
  feeAmount1: '0',
  totalAmount0BeforeEvent: '0',
  totalAmount1BeforeEvent: '0',
});

const page = (
  rows: ReturnType<typeof row>[],
  deployment = 'fixture',
  blockHash = hash,
  blockTimestamp = timestamp,
) => ({
  vaultRebalances: rows,
  _meta: { deployment, block: { timestamp: blockTimestamp, hash: blockHash } },
});

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function mockMetricsDependencies() {
  jest.spyOn(vaultModule, 'validateVaultData').mockResolvedValue({
    chainId: SupportedChainId.ink,
    vault: {
      id: address,
      tokenA: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      tokenB: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      allowTokenA: true,
      allowTokenB: false,
      decimals0: 18,
      decimals1: 18,
    },
  });
  jest.spyOn(contracts, 'getIchiVaultContract').mockReturnValue({
    getTotalAmounts: async () => ({ total0: ONE, total1: ONE }),
    pool: async () => address,
    totalSupply: async () => ONE,
  } as never);
  jest.spyOn(priceFromPool, 'getSqrtPriceFromPool').mockResolvedValue(2n ** 96n);
}

beforeEach(() => {
  transport.mockReset();
  cache.flushAll();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  cache.flushAll();
  jest.restoreAllMocks();
});

test('V2 fee queries accept a Graph Node ID and return the time of the same query', async () => {
  const schema = buildSchema(`
    type Query { ichiVault(id: ID!): Vault, _meta: Meta }
    type Vault { feeApr_1d: Float feeApr_3d: Float feeApr_7d: Float feeApr_30d: Float feeApr_60d: Float feeApr_90d: Float }
    type Meta { block: Block! }
    type Block { timestamp: Int! }
  `);
  transport.mockImplementation(async ({ document, variables }) => {
    const result = await graphql({
      schema,
      source: document,
      variableValues: variables,
      rootValue: {
        ichiVault: ({ id }: { id: string }) => (id === address ? { feeApr_7d: 2 } : null),
        _meta: { block: { timestamp } },
      },
    });
    expect(result.errors).toBeUndefined();
    return result.data;
  });

  const base = await sendFeeAprQueryRequest('fixture:primary', address, false);
  const extended = await sendFeeAprQueryRequest('fixture:primary', address, true);
  expect(base).toMatchObject({ ichiVault: { feeApr_7d: 2 }, sourceTimestamp: timestamp });
  expect(extended).toMatchObject({ ichiVault: { feeApr_7d: 2 }, sourceTimestamp: timestamp });
});

test('future or invalid _meta block timestamps are treated as undated (null)', async () => {
  const futureSeconds = Math.floor(Date.now() / 1000) + 3600;
  transport
    .mockResolvedValueOnce({ ichiVault: feeData, _meta: { block: { timestamp: futureSeconds } } })
    .mockResolvedValueOnce({ ichiVault: feeData, _meta: { block: { timestamp: 0 } } })
    .mockResolvedValueOnce({ ichiVault: feeData, _meta: { block: { timestamp: 'invalid' } } })
    .mockResolvedValueOnce({ ichiVault: feeData, _meta: { block: { timestamp: String(timestamp) } } });

  expect((await sendFeeAprQueryRequest('fixture:primary', address, false)).sourceTimestamp).toBeNull();
  expect((await sendFeeAprQueryRequest('fixture:primary', address, false)).sourceTimestamp).toBeNull();
  expect((await sendFeeAprQueryRequest('fixture:primary', address, false)).sourceTimestamp).toBeNull();
  expect((await sendFeeAprQueryRequest('fixture:primary', address, false)).sourceTimestamp).toBe(timestamp);
  expect(oldestSourceTimestamp([timestamp, timestamp - 50])).toBe(timestamp - 50);
  expect(oldestSourceTimestamp([timestamp, null])).toBeNull();
  expect(oldestSourceTimestamp([])).toBeNull();
});

test('metadata-only resolver errors retry without _meta while data, auth and transport errors propagate', async () => {
  const timestampError = { message: 'Cannot serialize block timestamp', path: ['_meta', 'block', 'timestamp'] };
  const responseError = (
    status: number,
    errors: { message: string; path?: string[]; extensions?: { code: string } }[],
    query = 'fixture',
  ) =>
    new ClientError({ status, headers: new Headers(), data: { ichiVault: feeData, _meta: null }, errors } as never, {
      query,
    });

  const documents: string[] = [];
  transport.mockImplementation(async ({ document }: { document: string }) => {
    documents.push(document);
    if (document.includes('_meta')) throw responseError(200, [timestampError], document);
    return { ichiVault: feeData };
  });
  await expect(sendFeeAprQueryRequest('fixture:primary', address, false)).resolves.toEqual({
    ichiVault: feeData,
    sourceTimestamp: null,
  });
  expect(documents).toHaveLength(2);
  expect(documents[0].replace(' _meta { block { timestamp } }', '')).toBe(documents[1]);

  const dataError = { message: 'Fee resolver failed', path: ['ichiVault', 'feeApr_7d'] };
  const nonMetadataFailures: Error[] = [
    responseError(200, [timestampError, dataError]),
    responseError(200, [{ message: 'Query failed' }]),
    responseError(200, [{ ...timestampError, extensions: { code: 'UNAUTHENTICATED' } }]),
    responseError(403, [timestampError]),
    responseError(503, [timestampError]),
    new Error('Connection reset'),
  ];
  await nonMetadataFailures.reduce(async (previous, failure) => {
    await previous;
    transport.mockReset();
    transport.mockRejectedValue(failure);
    await expect(sendFeeAprQueryRequest('fixture:primary', address, false)).rejects.toBe(failure);
    expect(transport).toHaveBeenCalledTimes(1);
  }, Promise.resolve());
});

test('all events sharing the page-boundary timestamp survive one pinned continuation and cache hit', async () => {
  const first = Array.from({ length: 1000 }, (_, i) => row(i + 1));
  transport.mockResolvedValueOnce(page(first)).mockImplementationOnce(async ({ document, variables }) => {
    expect(document).toContain('orderBy: id');
    expect(variables.vaultRebalances.id_gt).toBe('001000');
    expect(variables.block).toEqual({ hash });
    return page([row(1001)]);
  });
  const read = () => _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome);
  const events = await read();
  expect(events.map((event) => event.totalAmount0)).toEqual([...first, row(1001)].map((e) => e.totalAmount0));
  expect((events[0] as unknown as Record<string, unknown>).id).toBeUndefined();
  expect(await read()).toHaveLength(1001);
  expect(transport).toHaveBeenCalledTimes(2);
});

const collections = [
  { entity: 'VaultRebalance', field: 'vaultRebalances', read: _getRebalances },
  { entity: 'VaultCollectFee', field: 'vaultCollectFees', read: _getFeesCollectedEvents },
  { entity: 'VaultDeposit', field: 'vaultDeposits', read: _getDeposits },
  { entity: 'VaultWithdraw', field: 'vaultWithdraws', read: _getWithdraws },
] as const;

function buildEventSchema(legacyNoTimestamp: boolean) {
  return buildSchema(`
      scalar BigInt
      scalar Bytes
      input Block_height { hash: Bytes }
      enum Order { id createdAtTimestamp }
      enum Direction { asc desc }
      type Event {
        id: ID! vault: Bytes! createdAtTimestamp: BigInt! totalAmount0: BigInt! totalAmount1: BigInt!
        feeAmount0: BigInt! feeAmount1: BigInt! totalSupply: BigInt! sqrtPrice: BigInt!
        totalAmount0BeforeEvent: BigInt! totalAmount1BeforeEvent: BigInt!
      }
      type _Block_ { number: Int! hash: Bytes ${legacyNoTimestamp ? '' : 'timestamp: Int'} }
      type _Meta_ { deployment: String! block: _Block_! }
      ${collections
        .map(({ entity }) => `input ${entity}_filter { id_gt: ID, vault: Bytes, createdAtTimestamp_gt: BigInt }`)
        .join('\n')}
      type Query {
        _meta(block: Block_height): _Meta_
        ${collections
          .map(
            ({ entity, field }) =>
              `${field}(first: Int!, where: ${entity}_filter!, block: Block_height, orderBy: Order!, orderDirection: Direction!): [Event!]!`,
          )
          .join('\n')}
      }
    `);
}

test('metrics use post-transfer balances while full event readers still require unsigned pre-event amounts', async () => {
  mockMetricsDependencies();
  jest.spyOn(Date, 'now').mockReturnValue(timestamp * 1000);
  const schema = buildEventSchema(false);
  const deposit = { ...row(1, timestamp - 86400), totalAmount0BeforeEvent: '-1' };
  const withdrawal = {
    ...row(2, timestamp - 3600),
    totalAmount0: '0',
    totalAmount1: '1',
    totalAmount1BeforeEvent: '-2',
  };
  const rootValue = { ...page([]), vaultCollectFees: [], vaultDeposits: [deposit], vaultWithdraws: [withdrawal] };
  transport.mockImplementation(async ({ document, variables }) => {
    const result = await graphql({ schema, source: document, variableValues: variables, rootValue });
    expect(result.errors).toBeUndefined();
    return result.data;
  });

  const metrics = () => getVaultMetrics(address, provider, SupportedDex.Velodrome, [1]);
  const fullEvents = () => readMetricEvents(address, SupportedChainId.ink, SupportedDex.Velodrome);
  // The deposit sets the historical LP price to 1. The withdrawal sets DTR to 0% before today's 50%.
  const expected = [
    { sourceTimestamp: timestamp, timeInterval: 1, lpPriceChange: 100, lpApr: 36500, avgDtr: 25, feeApr: 0 },
  ];
  expect(await metrics()).toEqual(expected);
  expect(transport.mock.calls[0][0].document).not.toContain('BeforeEvent');
  await expect(fullEvents()).rejects.toThrow('Could not get events');
  await expect(_getDeposits(address, SupportedChainId.ink, SupportedDex.Velodrome)).rejects.toThrow(
    'Could not get deposits',
  );
  await expect(_getWithdraws(address, SupportedChainId.ink, SupportedDex.Velodrome)).rejects.toThrow(
    'Could not get withdraws',
  );

  deposit.totalAmount0BeforeEvent = '3';
  withdrawal.totalAmount1BeforeEvent = '4';
  const { rows } = await fullEvents();
  expect(rows.vaultDeposits[0].totalAmount0BeforeEvent).toBe('3');
  expect(rows.vaultWithdraws[0].totalAmount1BeforeEvent).toBe('4');
  cache.flushAll();
  await fullEvents();
  transport.mockClear();
  expect(await metrics()).toEqual(expected);
  expect(transport).toHaveBeenCalledTimes(1);
  expect(transport.mock.calls[0][0].document).not.toContain('BeforeEvent');
});

test.each([
  ['vaultDeposits', 'totalAmount0', '-1'],
  ['vaultWithdraws', 'totalAmount1', '-1'],
  ['vaultDeposits', 'totalSupply', 'bad'],
  ['vaultWithdraws', 'sqrtPrice', null],
  ['vaultDeposits', 'vault', 'wrong'],
  ['vaultWithdraws', 'createdAtTimestamp', String(timestamp + 1)],
  ['vaultRebalances', 'feeAmount0', '-1'],
  ['vaultCollectFees', 'feeAmount1', undefined],
] as const)('metrics reject malformed %s.%s before caching', async (field, name, value) => {
  mockMetricsDependencies();
  const valid = { ...page([]), vaultCollectFees: [], vaultDeposits: [], vaultWithdraws: [] };
  transport.mockResolvedValue({ ...valid, [field]: [{ ...row(1), [name]: value }] });
  const metrics = () => getVaultMetrics(address, provider, SupportedDex.Velodrome, [1]);
  await expect(metrics()).rejects.toThrow('Could not get events');
  expect(transport).toHaveBeenCalledTimes(2);
  transport.mockResolvedValue(valid);
  expect((await metrics())[0]?.sourceTimestamp).toBe(timestamp);
  expect(transport).toHaveBeenCalledTimes(3);
});

test('all four event streams page with id cursors against a strict GraphQL schema and pin advancing heads', async () => {
  const nowMs = timestamp * 1000;
  jest.spyOn(Date, 'now').mockReturnValue(nowMs);
  const threshold = timestamp - 86400;
  const rows = [
    ...Array.from({ length: 999 }, (_, i) => row(i + 1, threshold + 999 - i)),
    row(1000, threshold + 1000),
    row(1001, threshold + 1000),
    row(0, threshold),
  ];
  const expectedOrder = rows
    .filter((entry) => Number(entry.createdAtTimestamp) > threshold)
    .sort((a, b) => Number(a.createdAtTimestamp) - Number(b.createdAtTimestamp))
    .map((entry) => entry.totalAmount0);

  const schema = buildEventSchema(false);
  let headAdvanced = false;
  const resolveCollection = ({
    first,
    where,
    orderBy,
    block,
  }: {
    first: number;
    where: { vault: string; createdAtTimestamp_gt: string; id_gt?: string };
    orderBy: 'id' | 'createdAtTimestamp';
    block?: { hash: string };
  }) => {
    const atHash = block?.hash ?? (headAdvanced ? nextHash : hash);
    const available = atHash === hash ? rows : [...rows, row(9000, timestamp)];
    return available
      .filter(
        (entry) =>
          entry.vault === where.vault &&
          Number(entry.createdAtTimestamp) > Number(where.createdAtTimestamp_gt) &&
          (!where.id_gt || entry.id > where.id_gt),
      )
      .sort((a, b) =>
        orderBy === 'id' ? a.id.localeCompare(b.id) : Number(a.createdAtTimestamp) - Number(b.createdAtTimestamp),
      )
      .slice(0, first);
  };
  const rootValue = {
    ...Object.fromEntries(collections.map(({ field }) => [field, resolveCollection])),
    _meta: ({ block }: { block?: { hash: string } }) => ({
      deployment: 'fixture-deployment',
      block: { number: 10, timestamp, hash: block?.hash ?? (headAdvanced ? nextHash : hash) },
    }),
  };

  transport.mockImplementation(async ({ document, variables }) => {
    const { data, errors } = await graphql({ schema, source: document, variableValues: variables, rootValue });
    if (errors) throw new ClientError({ status: 400, headers: new Headers(), errors } as never, { query: document });
    headAdvanced = true;
    return data;
  });

  await collections.reduce(async (previous, { read }) => {
    await previous;
    headAdvanced = false;
    const before = transport.mock.calls.length;
    const snapshot = await read(address, SupportedChainId.ink, SupportedDex.Velodrome, 1, true);
    expect(snapshot.rows.map((entry) => entry.totalAmount0)).toEqual(expectedOrder);
    expect(snapshot.sourceTimestamp).toBe(timestamp);
    expect(await read(address, SupportedChainId.ink, SupportedDex.Velodrome, 1)).toEqual(snapshot.rows);
    expect(transport.mock.calls.length - before).toBe(2);
  }, Promise.resolve());

  // Legacy schema where _Block_ has hash but no timestamp retries cleanly without timestamp
  cache.flushAll();
  const legacySchema = buildEventSchema(true);
  transport.mockReset();
  transport.mockImplementation(async ({ document, variables }) => {
    const { data, errors } = await graphql({
      schema: legacySchema,
      source: document,
      variableValues: variables,
      rootValue: {
        ...Object.fromEntries(collections.map(({ field }) => [field, () => [row(1, timestamp - 10)]])),
        _meta: { deployment: 'fixture-deployment', block: { number: 10, hash } },
      },
    });
    if (errors) throw new ClientError({ status: 400, headers: new Headers(), errors } as never, { query: document });
    return data;
  });
  const legacySnapshot = await _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome, 1, true);
  expect(legacySnapshot.rows).toHaveLength(1);
  expect(legacySnapshot.sourceTimestamp).toBeNull();
  expect(transport).toHaveBeenCalledTimes(2);
});

test('a continuation from another deployment or block hash cannot enter the cache', async () => {
  const first = Array.from({ length: 1000 }, (_, i) => row(i + 1));
  const read = () => _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome);

  transport
    .mockResolvedValueOnce(page(first))
    .mockResolvedValueOnce(page([], 'other', hash))
    .mockResolvedValueOnce(page([], 'other', hash));
  await expect(read()).rejects.toThrow('Could not get rebalances');

  transport
    .mockResolvedValueOnce(page(first))
    .mockResolvedValueOnce(page([], 'fixture', nextHash))
    .mockResolvedValueOnce(page([], 'fixture', nextHash));
  await expect(read()).rejects.toThrow('Could not get rebalances');

  transport.mockResolvedValueOnce(page([row(1)]));
  expect(await read()).toHaveLength(1);
});

test('a legacy single page remains usable without metadata and a full page throws Unverifiable vault event continuation', async () => {
  const fullPage = Array.from({ length: 1000 }, (_, i) => row(i + 1));
  transport.mockResolvedValueOnce({ vaultRebalances: fullPage });
  await expect(
    readIndexedEventPage('fixture:primary', { vaultRebalances: { vault: address, createdAtTimestamp_gt: '0' } }),
  ).rejects.toThrow('Unverifiable vault event continuation');

  const oversizedPage = Array.from({ length: 1001 }, (_, i) => row(i + 1));
  transport.mockResolvedValueOnce(page(oversizedPage));
  await expect(
    readIndexedEventPage('fixture:primary', { vaultRebalances: { vault: address, createdAtTimestamp_gt: '0' } }),
  ).rejects.toThrow('Unverifiable vault event continuation');

  const read = () => _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome, undefined, true);
  transport
    .mockResolvedValueOnce({ vaultRebalances: fullPage })
    .mockResolvedValueOnce({ vaultRebalances: fullPage })
    .mockResolvedValue({ vaultRebalances: [] });
  await expect(read()).rejects.toThrow('Could not get rebalances');

  transport.mockResolvedValueOnce({ vaultRebalances: [row(3)] });
  const single = await read();
  expect(single.rows).toHaveLength(1);
  expect(single.sourceTimestamp).toBeNull();
});

test('malformed, out-of-order, or mismatched-vault event rows reject before caching and recover via fallback', async () => {
  const good = row(1);
  const badRows = [
    { ...good, createdAtTimestamp: 'unavailable' },
    { ...good, vault: '0x2222222222222222222222222222222222222222' },
    { ...good, feeAmount1: false },
    { ...good, totalSupply: Number.MAX_SAFE_INTEGER + 1 },
  ];

  await badRows.reduce(async (previous, bad) => {
    await previous;
    cache.flushAll();
    transport.mockReset();
    transport.mockImplementation(async ({ url }: { url: string }) => ({
      vaultRebalances: [url === 'fixture:primary' ? bad : good],
      _meta: {
        deployment: 'fixture',
        block: { timestamp: url === 'fixture:primary' ? timestamp + 60 : timestamp, hash },
      },
    }));
    const snapshot = await _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome, undefined, true);
    expect(snapshot.rows).toHaveLength(1);
    expect(snapshot.sourceTimestamp).toBe(timestamp);
    expect(transport).toHaveBeenCalledTimes(2);
  }, Promise.resolve());

  // Repeated cursor ID on a short page triggers fallback
  cache.flushAll();
  transport.mockReset();
  transport.mockImplementation(async ({ url }: { url: string }) => ({
    vaultRebalances: url === 'fixture:primary' ? [good, good] : [good],
    _meta: {
      deployment: 'fixture',
      block: { timestamp: url === 'fixture:primary' ? timestamp + 60 : timestamp, hash },
    },
  }));
  const deduped = await _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome, undefined, true);
  expect(deduped.rows).toHaveLength(1);
  expect(deduped.sourceTimestamp).toBe(timestamp);
});

test('getVaultMetrics bundles event collections, dates every interval, and isolates its cache from getFeeAprs', async () => {
  mockMetricsDependencies();
  let now = timestamp * 1000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  const feeTime = timestamp - 300;
  const eventTime = timestamp - 10;
  let pages = 0;

  transport.mockImplementation(async ({ document, url }: { document: string; url: string }) => {
    if (document.includes('ichiVault(')) {
      return { ichiVault: feeData, _meta: { block: { timestamp: feeTime } } };
    }
    const fields = ['vaultRebalances', 'vaultCollectFees', 'vaultDeposits', 'vaultWithdraws'].filter((f) =>
      document.includes(`${f}(`),
    );
    const result: Record<string, unknown> = Object.fromEntries(fields.map((f) => [f, []]));
    if (pages === 0) {
      expect(fields.slice().sort()).toEqual(['vaultCollectFees', 'vaultDeposits', 'vaultRebalances', 'vaultWithdraws']);
      result.vaultRebalances = Array.from({ length: 1000 }, (_, i) => row(i + 1, timestamp - 2000 + i));
      result.vaultDeposits = Array.from({ length: 1000 }, (_, i) => row(i + 2, timestamp - 2 * 86400));
    } else if (pages === 1 && url === 'fixture:primary') {
      throw new Error('primary unavailable');
    } else {
      result.vaultDeposits = [
        { ...row(1002, timestamp - 86400), totalAmount0: '1', totalAmount0BeforeEvent: undefined },
      ];
    }
    pages += 1;
    return {
      ...result,
      _meta: {
        deployment: 'fixture',
        block: { timestamp: pages === 1 ? eventTime : eventTime - 5, hash },
      },
    };
  });

  const metrics = await getVaultMetrics(address, provider, SupportedDex.Velodrome, [1, 3, 7, 30]);
  expect(metrics[0]?.lpPriceChange).toBe(100);
  expect(transport).toHaveBeenCalledTimes(3);
  transport.mock.calls.slice(1).forEach(([{ document, variables }]) => {
    expect(document).not.toContain('BeforeEvent');
    expect(variables.vaultDeposits.id_gt).toBe('001001');
    expect(variables.block).toEqual({ hash });
  });
  expect(metrics.map((m) => m?.sourceTimestamp)).toEqual([eventTime - 5, eventTime - 5, eventTime - 5, eventTime - 5]);
  const fees = await getFeeAprs(address, provider, SupportedDex.Velodrome);
  expect(fees).toMatchObject({ ...feeData, sourceTimestamp: feeTime });

  const callsAfterInitial = transport.mock.calls.length;
  now += 60_000;
  expect((await getVaultMetrics(address, provider, SupportedDex.Velodrome, [1, 3, 7, 30]))[0]?.sourceTimestamp).toBe(
    eventTime - 5,
  );
  expect((await getFeeAprs(address, provider, SupportedDex.Velodrome))?.sourceTimestamp).toBe(feeTime);
  expect(transport).toHaveBeenCalledTimes(callsAfterInitial);
});

test('getFeeAprs rejects malformed or missing selected fields, tries fallback, and keeps explicit nulls', async () => {
  mockMetricsDependencies();
  let primary: unknown = { feeApr_7d: 2 };
  let fallback: unknown = { ...feeData, feeApr_1d: 'invalid' };
  const urls: string[] = [];

  transport.mockImplementation(async ({ url }: { url: string }) => {
    urls.push(url);
    const isPrimary = url === 'fixture:primary';
    return {
      ichiVault: isPrimary ? primary : fallback,
      _meta: { block: { timestamp: isPrimary ? timestamp : timestamp - 50 } },
    };
  });

  expect(await getFeeAprs(address, provider, SupportedDex.Velodrome)).toBeNull();
  expect(urls).toEqual(['fixture:primary', 'fixture:fallback']);

  primary = null;
  fallback = { ...feeData, feeApr_1d: null, feeApr_3d: 0 };
  const recovered = await getFeeAprs(address, provider, SupportedDex.Velodrome);
  expect(recovered).toEqual({
    sourceTimestamp: timestamp - 50,
    feeApr_1d: null,
    feeApr_3d: 0,
    feeApr_7d: 4,
    feeApr_30d: 5,
  });
  expect(await getFeeAprs(address, provider, SupportedDex.Velodrome)).toEqual(recovered);
  expect(urls).toEqual(['fixture:primary', 'fixture:fallback', 'fixture:primary', 'fixture:fallback']);
});

test('AbortSignal stops pre-aborted and in-flight requests and prevents late cache writes', async () => {
  mockMetricsDependencies();

  // Pre-aborted signals never touch transport
  const preAborted = new AbortController();
  preAborted.abort(new Error('already aborted'));
  await expect(
    graphqlRequest('fixture:primary', '{ ok }', undefined, false, undefined, preAborted.signal),
  ).rejects.toThrow('already aborted');
  await expect(getVaultMetrics(address, provider, SupportedDex.Velodrome, [1, 7], preAborted.signal)).rejects.toThrow(
    'already aborted',
  );
  await expect(getFeeAprs(address, provider, SupportedDex.Velodrome, preAborted.signal)).rejects.toThrow(
    'already aborted',
  );
  await expect(
    _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome, undefined, false, preAborted.signal),
  ).rejects.toThrow('already aborted');
  expect(transport).not.toHaveBeenCalled();

  // In-flight getVaultMetrics abort forwards composite signal and blocks late cache writes
  const metricsController = new AbortController();
  const metricsStarted = deferred();
  const metricsResume = deferred();
  const seenSignals: AbortSignal[] = [];
  let blockFirst = true;

  transport.mockImplementation(async ({ signal }: { signal: AbortSignal }) => {
    seenSignals.push(signal);
    if (blockFirst) {
      metricsStarted.resolve();
      await metricsResume.promise;
    }
    return {
      vaultRebalances: [],
      vaultCollectFees: [],
      vaultDeposits: [],
      vaultWithdraws: [],
      _meta: { deployment: 'fixture', block: { timestamp, hash } },
    };
  });

  const pendingMetrics = getVaultMetrics(address, provider, SupportedDex.Velodrome, [1, 7], metricsController.signal);
  await metricsStarted.promise;
  metricsController.abort(new Error('metrics cancelled'));
  metricsResume.resolve();
  await expect(pendingMetrics).rejects.toThrow('metrics cancelled');
  expect(seenSignals).toHaveLength(1);
  expect(seenSignals[0].aborted).toBe(true);

  blockFirst = false;
  const freshMetrics = await getVaultMetrics(address, provider, SupportedDex.Velodrome, [1, 7]);
  expect(freshMetrics[0]?.sourceTimestamp).toBe(timestamp);
  expect(seenSignals).toHaveLength(2);

  // In-flight getFeeAprs abort prevents late cache writes
  transport.mockReset();
  const feeController = new AbortController();
  const feeStarted = deferred();
  const feeResume = deferred();
  let feeCalls = 0;
  transport.mockImplementation(async () => {
    feeCalls += 1;
    if (feeCalls === 1) {
      feeStarted.resolve();
      await feeResume.promise;
    }
    return { ichiVault: feeData, _meta: { block: { timestamp } } };
  });
  const pendingFees = getFeeAprs(address, provider, SupportedDex.Velodrome, feeController.signal);
  await feeStarted.promise;
  feeController.abort(new Error('fees cancelled'));
  feeResume.resolve();
  await expect(pendingFees).rejects.toThrow('fees cancelled');
  expect((await getFeeAprs(address, provider, SupportedDex.Velodrome))?.sourceTimestamp).toBe(timestamp);
  expect(feeCalls).toBe(2);
});

test('cancellation during real vault metadata lookup stops fallback requests and 6-hour cache writes', async () => {
  const realProvider = {
    getNetwork: async () => ({ chainId: BigInt(SupportedChainId.ink) }),
  } as unknown as JsonRpcProvider;
  const contractSpy = jest.spyOn(contracts, 'getIchiVaultContract');
  const vaultCacheKey = `vault-${SupportedChainId.ink}-${SupportedDex.Velodrome}-${address}`;
  const vaultPayload = {
    ichiVault: {
      id: address,
      token0: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      token1: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      allowToken0: true,
      allowToken1: false,
      decimals0: 18,
      decimals1: 18,
    },
  };

  // Case 1: primary vault metadata request resolves late after abort
  const lateController = new AbortController();
  const lateStarted = deferred();
  const lateResume = deferred();
  const lateSignals: AbortSignal[] = [];
  transport.mockImplementation(async ({ signal }: { signal: AbortSignal }) => {
    lateSignals.push(signal);
    lateStarted.resolve();
    await lateResume.promise;
    return vaultPayload;
  });

  const pendingLate = getFeeAprs(address, realProvider, SupportedDex.Velodrome, lateController.signal);
  await lateStarted.promise;
  lateController.abort(new Error('metadata late cancelled'));
  lateResume.resolve();
  await expect(pendingLate).rejects.toThrow('metadata late cancelled');
  expect(transport).toHaveBeenCalledTimes(1);
  expect(lateSignals).toHaveLength(1);
  expect(lateSignals[0].aborted).toBe(true);
  expect(contractSpy).not.toHaveBeenCalled();
  expect(cache.get(vaultCacheKey)).toBeUndefined();

  // Case 2: primary vault metadata request fails after abort (must not fall back to public URL or contract RPC)
  transport.mockReset();
  const rejectController = new AbortController();
  const rejectStarted = deferred();
  const rejectResume = deferred();
  transport.mockImplementation(async () => {
    rejectStarted.resolve();
    await rejectResume.promise;
    throw new Error('primary aborted');
  });

  const pendingReject = getFeeAprs(address, realProvider, SupportedDex.Velodrome, rejectController.signal);
  await rejectStarted.promise;
  rejectController.abort(new Error('metadata reject cancelled'));
  rejectResume.resolve();
  await expect(pendingReject).rejects.toThrow('metadata reject cancelled');
  expect(transport).toHaveBeenCalledTimes(1);
  expect(contractSpy).not.toHaveBeenCalled();
  expect(cache.get(vaultCacheKey)).toBeUndefined();

  // Case 3: getVaultMetrics also forwards signal through real vault metadata lookup
  transport.mockReset();
  const metricsController = new AbortController();
  const metricsStarted = deferred();
  const metricsResume = deferred();
  transport.mockImplementation(async () => {
    metricsStarted.resolve();
    await metricsResume.promise;
    return vaultPayload;
  });

  const pendingMetrics = getVaultMetrics(
    address,
    realProvider,
    SupportedDex.Velodrome,
    [1, 7],
    metricsController.signal,
  );
  await metricsStarted.promise;
  metricsController.abort(new Error('metrics metadata cancelled'));
  metricsResume.resolve();
  await expect(pendingMetrics).rejects.toThrow('metrics metadata cancelled');
  expect(transport).toHaveBeenCalledTimes(1);
  expect(contractSpy).not.toHaveBeenCalled();
  expect(cache.get(vaultCacheKey)).toBeUndefined();

  // Subsequent non-aborted read populates the 6-hour metadata cache and reads fee APRs normally
  transport.mockReset();
  transport
    .mockResolvedValueOnce(vaultPayload)
    .mockResolvedValueOnce({ ichiVault: feeData, _meta: { block: { timestamp } } });
  const recovered = await getFeeAprs(address, realProvider, SupportedDex.Velodrome);
  expect(recovered).toEqual({ ...feeData, sourceTimestamp: timestamp });
  expect(cache.get(vaultCacheKey)).toBeDefined();
  expect(transport).toHaveBeenCalledTimes(2);
});

test('event validator rejects pre-window, post-snapshot, and future event timestamps', async () => {
  const windowStart = timestamp - 100;
  const filter = { vaultRebalances: { vault: address, createdAtTimestamp_gt: String(windowStart) } };

  // Pre-window: equal to createdAtTimestamp_gt boundary
  transport.mockResolvedValueOnce(page([row(1, windowStart)]));
  await expect(readIndexedEventPage('fixture:primary', filter)).rejects.toThrow('Invalid event row: vaultRebalances');

  // Pre-window: strictly older than createdAtTimestamp_gt
  transport.mockResolvedValueOnce(page([row(1, windowStart - 50)]));
  await expect(readIndexedEventPage('fixture:primary', filter)).rejects.toThrow('Invalid event row: vaultRebalances');

  // Post-snapshot: newer than _meta.block.timestamp
  transport.mockResolvedValueOnce(page([row(1, timestamp + 1)], 'fixture', hash, timestamp));
  await expect(readIndexedEventPage('fixture:primary', filter)).rejects.toThrow('Invalid event row: vaultRebalances');

  // Exact snapshot head timestamp is accepted
  transport.mockResolvedValueOnce(page([row(1, timestamp)], 'fixture', hash, timestamp));
  const atBoundary = await readIndexedEventPage('fixture:primary', filter);
  expect(atBoundary.rows.vaultRebalances).toHaveLength(1);

  // Future timestamp on an undated legacy single page (no _meta) is rejected
  const futureSeconds = Math.floor(Date.now() / 1000) + 120;
  transport.mockResolvedValueOnce({ vaultRebalances: [row(1, futureSeconds)] });
  await expect(readIndexedEventPage('fixture:primary', filter)).rejects.toThrow('Invalid event row: vaultRebalances');

  // End-to-end: out-of-window / future rows on primary fall back to valid in-window rows and do not enter cache
  jest.spyOn(Date, 'now').mockReturnValue(timestamp * 1000);
  const validRow = row(2, timestamp - 30);
  const badTimestamps = [timestamp - 86400, timestamp - 90000, timestamp + 60];
  await badTimestamps.reduce(async (previous, badTs) => {
    await previous;
    cache.flushAll();
    transport.mockReset();
    transport.mockImplementation(async ({ url }: { url: string }) =>
      url === 'fixture:primary'
        ? page([row(1, badTs)], 'fixture', hash, timestamp)
        : page([validRow], 'fixture', hash, timestamp),
    );
    const snapshot = await _getRebalances(address, SupportedChainId.ink, SupportedDex.Velodrome, 1, true);
    expect(snapshot.rows).toHaveLength(1);
    expect(snapshot.rows[0].createdAtTimestamp).toBe(String(timestamp - 30));
    expect(transport).toHaveBeenCalledTimes(2);
  }, Promise.resolve());
});

test('getFeeAprs converts validated numeric strings into finite JS numbers', async () => {
  mockMetricsDependencies();
  transport.mockResolvedValueOnce({
    ichiVault: {
      feeApr_1d: '0',
      feeApr_3d: ' 2.5 ',
      feeApr_7d: '-1.25',
      feeApr_30d: null,
    },
    _meta: { block: { timestamp } },
  });

  const parsed = await getFeeAprs(address, provider, SupportedDex.Velodrome);
  expect(parsed).toEqual({
    sourceTimestamp: timestamp,
    feeApr_1d: 0,
    feeApr_3d: 2.5,
    feeApr_7d: -1.25,
    feeApr_30d: null,
  });
  expect(typeof parsed?.feeApr_1d).toBe('number');
  expect(typeof parsed?.feeApr_3d).toBe('number');
  expect(typeof parsed?.feeApr_7d).toBe('number');
  expect(parsed?.feeApr_30d).toBeNull();

  // Whitespace-only or non-finite numeric strings still reject and stay uncached
  const invalidValues = ['', '   ', 'NaN', 'Infinity', '-Infinity'];
  await invalidValues.reduce(async (previous, badValue) => {
    await previous;
    cache.flushAll();
    transport.mockReset();
    transport.mockResolvedValue({
      ichiVault: { ...feeData, feeApr_1d: badValue },
      _meta: { block: { timestamp } },
    });
    expect(await getFeeAprs(address, provider, SupportedDex.Velodrome)).toBeNull();
  }, Promise.resolve());
});
