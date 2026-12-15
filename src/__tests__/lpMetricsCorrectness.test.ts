/* eslint-env jest */
import { JsonRpcProvider } from 'ethers';
import { SupportedChainId, SupportedDex } from '../types';
import { getLpApr, getLpPriceChange } from '../functions/calculateApr';
import { getAverageDtr } from '../functions/calculateDtr';
import { getVaultMetrics } from '../functions/vaultMetrics';
import * as priceFromPool from '../functions/priceFromPool';
import * as vaultEvents from '../functions/_vaultEvents';
import * as contracts from '../contracts';
import cache from '../utils/cache';

const ONE = 10n ** 18n;
// Cached vault info carries a subgraph totalSupply that is stale relative to the live vault.
const cachedVault = {
  id: '0x1111111111111111111111111111111111111111',
  tokenA: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  tokenB: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  allowTokenA: true,
  allowTokenB: false,
  decimals0: 18,
  decimals1: 18,
  totalSupply: (4n * ONE).toString(),
};
const initialTime = Date.parse('2026-10-06T08:00:00.000Z');
const day = 86400;
const event = (age: number, price = 1) => ({
  vault: cachedVault.id,
  totalAmount0: String(BigInt(price - 1) * ONE),
  totalAmount1: ONE.toString(),
  totalAmount0BeforeEvent: '0',
  totalAmount1BeforeEvent: '0',
  feeAmount0: ONE.toString(),
  feeAmount1: '0',
  sqrtPrice: (2n ** 96n).toString(),
  totalSupply: ONE.toString(),
  createdAtTimestamp: String(initialTime / 1000 - age * day),
});

jest.mock('../functions/vault', () => ({
  validateVaultData: jest.fn(async (_address: string, provider: JsonRpcProvider) => ({
    chainId: Number((await provider.getNetwork()).chainId),
    vault: cachedVault,
  })),
}));
jest.mock('../functions/_totalBalances', () => ({ getTokenDecimals: jest.fn(async () => 18) }));
jest.mock('../functions/priceFromPool', () => ({ getCurrLpPrice: jest.fn(), getSqrtPriceFromPool: jest.fn() }));
jest.mock('../functions/_vaultEvents', () => ({
  _getAllVaultEvents: jest.fn(async () => [event(10)]),
  getVaultStateAt: jest.requireActual('../functions/_vaultEvents').getVaultStateAt,
  readMetricEvents: jest.fn(),
  _getRebalances: jest.fn(async () => []),
  _getFeesCollectedEvents: jest.fn(async () => []),
  _getDeposits: jest.fn(async () => []),
  _getWithdraws: jest.fn(async () => []),
}));
jest.mock('../contracts', () => ({ getIchiVaultContract: jest.fn() }));
jest.mock('../utils/getGraphUrls', () => ({ getGraphUrls: jest.fn() }));

let now: number;
const provider = (chain: number) =>
  ({
    getNetwork: async () => ({ chainId: BigInt(chain) }),
  } as unknown as JsonRpcProvider);
const currLpPrice = priceFromPool.getCurrLpPrice as jest.Mock;

beforeEach(() => {
  cache.flushAll();
  now = initialTime;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  // Historical LP price of exactly 1, observed 10 days ago.
  (vaultEvents.readMetricEvents as jest.Mock).mockResolvedValue({
    rows: { vaultRebalances: [], vaultCollectFees: [], vaultDeposits: [event(10)], vaultWithdraws: [] },
    sourceTimestamp: null,
  });
  currLpPrice.mockReset();
});
afterEach(() => {
  cache.flushAll();
  jest.restoreAllMocks();
});

const helpers = [
  { name: 'getLpApr', read: getLpApr },
  { name: 'getLpPriceChange', read: getLpPriceChange },
];

helpers.forEach(({ name, read }) => {
  const at = (chain: number, intervals?: number[]) =>
    read(cachedVault.id, provider(chain), SupportedDex.Reservoir, intervals);

  test(`${name}: cache lives for 30 minutes`, async () => {
    currLpPrice.mockResolvedValueOnce(1.1).mockResolvedValueOnce(1.2);
    const first = await at(SupportedChainId.ink);
    now += 30 * 60 * 1000 - 1;
    expect(await at(SupportedChainId.ink)).toEqual(first);
    expect(currLpPrice).toHaveBeenCalledTimes(1);
    now += 2;
    expect(await at(SupportedChainId.ink)).not.toEqual(first);
    expect(currLpPrice).toHaveBeenCalledTimes(2);
  });

  test(`${name}: chain and the ordered interval list are part of the cache identity`, async () => {
    currLpPrice.mockResolvedValueOnce(1.1).mockResolvedValueOnce(1.2).mockResolvedValue(1.3);
    const intervals = (rows: ({ timeInterval: number } | null)[]) => rows.map((r) => r?.timeInterval);

    const ink = await at(SupportedChainId.ink, [7, 30]);
    const base = await at(SupportedChainId.base, [7, 30]);
    expect(base).not.toEqual(ink);
    expect(currLpPrice).toHaveBeenCalledTimes(2);

    expect(intervals(await at(SupportedChainId.ink, [30, 7]))).toEqual([30, 7]);
    expect(intervals(await at(SupportedChainId.ink))).toEqual([1, 7, 30]);
    expect(currLpPrice).toHaveBeenCalledTimes(4);
    expect(await at(SupportedChainId.ink, [7, 30])).toEqual(ink);
    expect(currLpPrice).toHaveBeenCalledTimes(4);
  });
});

function mockLivePrice() {
  const totalSupply = jest.fn(async () => ONE);
  (contracts.getIchiVaultContract as jest.Mock).mockReturnValue({
    getTotalAmounts: async () => ({ total0: 2n * ONE, total1: 0n }),
    pool: async () => '0xpool',
    totalSupply,
  });
  (priceFromPool.getSqrtPriceFromPool as jest.Mock).mockResolvedValue(2n ** 96n);
  return totalSupply;
}

test('getVaultMetrics prices the LP with live totalSupply, not the cached vault-info supply', async () => {
  const totalSupply = mockLivePrice();

  const [metrics] = await getVaultMetrics(cachedVault.id, provider(SupportedChainId.ink), SupportedDex.Reservoir, [7]);

  expect(totalSupply).toHaveBeenCalledTimes(1);
  // Live LP price is 2 (TVL 2 / supply 1) against a historical price of 1: +100%.
  // The stale cached supply of 4 would have produced 0.5, i.e. -50%.
  expect(metrics?.lpPriceChange).toBeCloseTo(100);
});

test('public lookup keeps the first eligible unsorted row and stops reading there', () => {
  const exact = event(3);
  const later = event(8);
  const read = jest.fn(() => event(8).createdAtTimestamp);
  Object.defineProperty(later, 'createdAtTimestamp', { get: read });
  const invalid = { ...event(1), createdAtTimestamp: 'invalid' };
  const missing = { ...event(1), createdAtTimestamp: undefined } as unknown as typeof exact;
  const sparse = new Array<typeof exact>(2);
  sparse[1] = exact;
  expect(vaultEvents.getVaultStateAt(sparse, 3)).toBe(exact);
  expect(vaultEvents.getVaultStateAt([event(1), missing, invalid, exact, later], 3)).toBe(exact);
  expect(read).not.toHaveBeenCalled();
  expect(vaultEvents.getVaultStateAt([event(8), exact], 3)?.createdAtTimestamp).toBe(event(8).createdAtTimestamp);
  expect(vaultEvents.getVaultStateAt([exact], NaN)).toBeNull();
  expect(vaultEvents.getVaultStateAt([], 1)).toBeNull();
});

test('metrics skip the full history when all events predate the longest window', async () => {
  mockLivePrice();
  let reads = 0;
  const history = Array.from({ length: 4096 }, (_, i) => {
    const row = event(31, i + 1);
    return Object.freeze({
      ...row,
      get createdAtTimestamp() {
        reads += 1;
        return row.createdAtTimestamp;
      },
    });
  });
  (vaultEvents.readMetricEvents as jest.Mock).mockResolvedValue({
    // Equal timestamps across and within collections must select the first deposit.
    rows: { vaultRebalances: [event(31, 3)], vaultDeposits: Object.freeze(history), vaultWithdraws: [event(31, 2)] },
    sourceTimestamp: null,
  });
  const metrics = await getVaultMetrics(
    cachedVault.id,
    provider(SupportedChainId.ink),
    SupportedDex.Reservoir,
    [1, 3, 7, 30],
  );
  expect(metrics.map((m) => m?.lpPriceChange)).toEqual([100, 100, 100, 100]);
  expect(reads).toBeLessThan(history.length);
});

test('frozen event windows match stable sorting and filtering across ties, cutoffs and repeated intervals', async () => {
  mockLivePrice();
  let seed = 12345678;
  const random = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const timestamp = (e: ReturnType<typeof event>) => Number(e.createdAtTimestamp);
  const history = () =>
    Object.freeze(
      Array.from({ length: random(15) }, () =>
        Object.freeze(event([1, 1.25, 3, 7, 30, 31][random(6)], 1 + random(10))),
      ).sort((a, b) => timestamp(a) - timestamp(b)),
    );
  const sourceTimestamp = now / 1000;
  const intervals = [
    [1, 3, 7, 30],
    [7, 1, 1.25, 7, 30, 3],
    [0, -1, 30, 60],
    [NaN, 3, Infinity],
  ];
  for (let trial = 0; trial < 32; trial += 1) {
    const [vaultDeposits, vaultWithdraws, vaultRebalances, vaultCollectFees] = [
      history(),
      history(),
      history(),
      history(),
    ];
    const rows = Object.freeze({ vaultDeposits, vaultWithdraws, vaultRebalances, vaultCollectFees });
    (vaultEvents.readMetricEvents as jest.Mock).mockResolvedValue({ rows, sourceTimestamp });
    const days = intervals[trial % intervals.length];
    const ordered = Object.values(rows)
      .flat()
      .sort((a, b) => timestamp(b) - timestamp(a));
    const recent = ordered.filter((e) => timestamp(e) > sourceTimestamp - Math.max(...days) * day);
    const dtrs = [
      { atTimestamp: String(sourceTimestamp), percent: 100 },
      ...recent.map((e) => {
        const amount0 = Number(BigInt(e.totalAmount0) / ONE);
        return { atTimestamp: e.createdAtTimestamp, percent: (amount0 / (amount0 + 1)) * 100 };
      }),
    ];
    const expected = days.map((d) => {
      const cutoff = sourceTimestamp - d * day;
      const state = ordered.find((e) => timestamp(e) <= cutoff);
      const price = state && Number(BigInt(state.totalAmount0) / ONE) + 1;
      const age = state && (sourceTimestamp - timestamp(state)) / day;
      const fees = [...vaultRebalances, ...vaultCollectFees].filter((e) => timestamp(e) > cutoff).length;
      return {
        timeInterval: d,
        sourceTimestamp,
        lpPriceChange: price ? ((2 - price) / price) * 100 : null,
        lpApr: price && age ? ((2 - price) / ((price * age) / 365)) * 100 : null,
        avgDtr: getAverageDtr(dtrs.filter((e) => Number(e.atTimestamp) >= cutoff)),
        feeApr: d !== 0 ? (((fees / d) * 365) / 2) * 100 : 0,
      };
    });
    // eslint-disable-next-line no-await-in-loop
    const actual = await getVaultMetrics(cachedVault.id, provider(SupportedChainId.ink), SupportedDex.Reservoir, days);
    expect(actual).toEqual(expected);
  }
});
