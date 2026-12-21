/* eslint-env jest */

import { JsonRpcProvider } from 'ethers';
import { request } from 'graphql-request';
import { getFeeAprs } from '../functions/getFeeAprs';
import { getAllUserBalances } from '../functions/userBalances';
import { getIchiVaultInfo, getVaultsByTokens } from '../functions/vault';
import { SupportedChainId, SupportedDex } from '../types';
import cache from '../utils/cache';
import { getConfigByFactory } from '../utils/getConfigByFactory';
import { getGraphUrls } from '../utils/getGraphUrls';

jest.mock('graphql-request', () => ({ ...jest.requireActual('graphql-request'), request: jest.fn() }));

const transport = request as jest.Mock;
const FLARE = SupportedChainId.flare;
const SPARKDEX_FACTORY = '0x85a4dd4ed356A7976a8302b1b690202d58583c55';
const PUBLISHED_URL = 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/flare-v2-sparkdex';
const FALLBACK_URL =
  'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/ichi-org/flare-v2-sparkdex/gn';
const VAULT = '0x1111111111111111111111111111111111111111';
const TOKEN0 = '0x2222222222222222222222222222222222222222';
const TOKEN1 = '0x3333333333333333333333333333333333333333';
const flareProvider = { getNetwork: async () => ({ chainId: BigInt(FLARE) }) } as JsonRpcProvider;

const originalAmplifiKey = process.env.AMPLIFI_SUBGRAPH_API_KEY;

beforeEach(() => {
  delete process.env.AMPLIFI_SUBGRAPH_API_KEY;
  cache.flushAll();
  transport.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  if (originalAmplifiKey === undefined) delete process.env.AMPLIFI_SUBGRAPH_API_KEY;
  else process.env.AMPLIFI_SUBGRAPH_API_KEY = originalAmplifiKey;
  cache.flushAll();
  jest.restoreAllMocks();
});

describe('Flare SparkDex primary v2 and Goldsky v1 fallback routing', () => {
  it('exposes publishedVersion=2 while keeping Goldsky fallback at version=1', () => {
    expect(getGraphUrls(FLARE, SupportedDex.SparkDex, true)).toEqual({
      url: FALLBACK_URL,
      publishedUrl: undefined,
      version: 1,
      publishedVersion: 2,
      isAmplifiHosted: true,
    });

    process.env.AMPLIFI_SUBGRAPH_API_KEY = 'amplifi-key';
    expect(getGraphUrls(FLARE, SupportedDex.SparkDex, true)).toEqual({
      url: FALLBACK_URL,
      publishedUrl: PUBLISHED_URL,
      version: 1,
      publishedVersion: 2,
      isAmplifiHosted: true,
    });

    expect(getConfigByFactory(FLARE, SPARKDEX_FACTORY)).toMatchObject({
      dex: SupportedDex.SparkDex,
      publishedUrl: PUBLISHED_URL,
      graphUrl: FALLBACK_URL,
      publishedVersion: 2,
    });
  });

  it('keeps genuine v1 hosted deployments at version=1 and publishedVersion=1', () => {
    process.env.AMPLIFI_SUBGRAPH_API_KEY = 'amplifi-key';
    expect(getGraphUrls(SupportedChainId.ink, SupportedDex.Reservoir, true)).toMatchObject({
      version: 1,
      publishedVersion: 1,
      isAmplifiHosted: true,
    });
    expect(getGraphUrls(SupportedChainId.zircuit, SupportedDex.Ocelex, true)).toMatchObject({
      version: 1,
      publishedVersion: 1,
      isAmplifiHosted: true,
    });
  });

  it('uses v2 query on publishedUrl and falls back to v1 query on Goldsky for getIchiVaultInfo', async () => {
    process.env.AMPLIFI_SUBGRAPH_API_KEY = 'amplifi-key';
    transport.mockResolvedValueOnce({
      ichiVault: {
        id: VAULT,
        token0: TOKEN0,
        token1: TOKEN1,
        allowToken0: true,
        allowToken1: false,
        fee: '500',
        holdersCount: '4',
      },
    });

    const primaryResult = await getIchiVaultInfo(FLARE, SupportedDex.SparkDex, VAULT);
    expect(primaryResult).toMatchObject({ id: VAULT, tokenA: TOKEN0, tokenB: TOKEN1, allowTokenA: true });
    expect(transport).toHaveBeenCalledTimes(1);
    const primaryCall = transport.mock.calls[0][0];
    expect(primaryCall.url).toBe(PUBLISHED_URL);
    expect(primaryCall.document).toContain('token0');
    expect(primaryCall.document).not.toContain('tokenA');

    cache.flushAll();
    transport.mockReset();
    transport.mockRejectedValueOnce(new Error('amplifi down')).mockResolvedValueOnce({
      ichiVault: {
        id: VAULT,
        tokenA: TOKEN0,
        tokenB: TOKEN1,
        allowTokenA: true,
        allowTokenB: false,
        fee: '500',
        holdersCount: '4',
      },
    });

    const fallbackResult = await getIchiVaultInfo(FLARE, SupportedDex.SparkDex, VAULT);
    expect(fallbackResult).toMatchObject({ id: VAULT, tokenA: TOKEN0, tokenB: TOKEN1, allowTokenA: true });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(transport.mock.calls[0][0].url).toBe(PUBLISHED_URL);
    expect(transport.mock.calls[0][0].document).toContain('token0');
    expect(transport.mock.calls[1][0].url).toBe(FALLBACK_URL);
    expect(transport.mock.calls[1][0].document).toContain('tokenA');
    expect(transport.mock.calls[1][0].document).not.toContain('token0');
  });

  it('uses v2 primary and v1 fallback for getVaultsByTokens and getAllUserBalances', async () => {
    process.env.AMPLIFI_SUBGRAPH_API_KEY = 'amplifi-key';
    transport
      .mockRejectedValueOnce(new Error('amplifi down'))
      .mockResolvedValueOnce({
        ichiVaults: [{ id: VAULT, tokenA: TOKEN0, tokenB: TOKEN1, allowTokenA: true, allowTokenB: false }],
      })
      .mockRejectedValueOnce(new Error('amplifi down'))
      .mockResolvedValueOnce({
        ichiVaults: [],
      });

    const byTokens = await getVaultsByTokens(FLARE, SupportedDex.SparkDex, TOKEN0, TOKEN1);
    expect(byTokens).toHaveLength(1);
    expect(transport).toHaveBeenCalledTimes(4);
    expect(transport.mock.calls[0][0].url).toBe(PUBLISHED_URL);
    expect(transport.mock.calls[0][0].document).toContain('token0');
    expect(transport.mock.calls[1][0].url).toBe(FALLBACK_URL);
    expect(transport.mock.calls[1][0].document).toContain('tokenA');
    expect(transport.mock.calls[2][0].url).toBe(PUBLISHED_URL);
    expect(transport.mock.calls[2][0].document).toContain('token0');
    expect(transport.mock.calls[3][0].url).toBe(FALLBACK_URL);
    expect(transport.mock.calls[3][0].document).toContain('tokenA');

    transport.mockReset();
    transport.mockRejectedValueOnce(new Error('amplifi down')).mockResolvedValueOnce({
      user: {
        vaultShares: [{ vault: { id: VAULT, tokenA: TOKEN0, tokenB: TOKEN1 }, vaultShareBalance: '1.5' }],
      },
    });

    const balances = await getAllUserBalances(
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      flareProvider,
      SupportedDex.SparkDex,
    );
    expect(balances).toEqual([{ vaultAddress: VAULT, shares: '1.5' }]);
    expect(transport.mock.calls[0][0].url).toBe(PUBLISHED_URL);
    expect(transport.mock.calls[0][0].document).toContain('token0');
    expect(transport.mock.calls[1][0].url).toBe(FALLBACK_URL);
    expect(transport.mock.calls[1][0].document).toContain('tokenA');

    transport.mockReset();
    transport.mockResolvedValueOnce({
      user: {
        vaultShares: [{ vault: { id: VAULT, token0: TOKEN0, token1: TOKEN1 }, vaultShareBalance: '2.5' }],
      },
    });
    const primaryBalances = await getAllUserBalances(
      '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      flareProvider,
      SupportedDex.SparkDex,
    );
    expect(primaryBalances).toEqual([{ vaultAddress: VAULT, shares: '2.5' }]);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][0].url).toBe(PUBLISHED_URL);
    expect(transport.mock.calls[0][0].document).toContain('token0');
  });

  it('serves getFeeAprs from hosted v2 primary without ever falling back to Goldsky v1', async () => {
    transport.mockResolvedValueOnce({
      ichiVault: { id: VAULT, tokenA: TOKEN0, tokenB: TOKEN1, allowTokenA: true, allowTokenB: false },
    });
    expect(await getFeeAprs(VAULT, flareProvider, SupportedDex.SparkDex)).toBeNull();
    // Only the vault lookup in validateVaultData runs; feeAprQuery must NOT call Goldsky v1.
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][0].document).not.toContain('feeApr_1d');

    cache.flushAll();
    transport.mockReset();
    process.env.AMPLIFI_SUBGRAPH_API_KEY = 'amplifi-key';
    transport
      .mockResolvedValueOnce({
        ichiVault: { id: VAULT, token0: TOKEN0, token1: TOKEN1, allowToken0: true, allowToken1: false },
      })
      .mockResolvedValueOnce({
        ichiVault: { feeApr_1d: '1.1', feeApr_3d: '2.2', feeApr_7d: '3.3', feeApr_30d: '4.4' },
        _meta: { block: { timestamp: 1700000000 } },
      });

    const aprs = await getFeeAprs(VAULT, flareProvider, SupportedDex.SparkDex);
    expect(aprs).toEqual({
      feeApr_1d: 1.1,
      feeApr_3d: 2.2,
      feeApr_7d: 3.3,
      feeApr_30d: 4.4,
      sourceTimestamp: 1700000000,
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(transport.mock.calls[1][0].url).toBe(PUBLISHED_URL);

    cache.flushAll();
    transport.mockReset();
    transport
      .mockResolvedValueOnce({
        ichiVault: { id: VAULT, token0: TOKEN0, token1: TOKEN1, allowToken0: true, allowToken1: false },
      })
      .mockRejectedValueOnce(new Error('hosted timeout'));

    expect(await getFeeAprs(VAULT, flareProvider, SupportedDex.SparkDex)).toBeNull();
    expect(transport).toHaveBeenCalledTimes(2);
    expect(transport.mock.calls[1][0].url).toBe(PUBLISHED_URL);
  });
});
