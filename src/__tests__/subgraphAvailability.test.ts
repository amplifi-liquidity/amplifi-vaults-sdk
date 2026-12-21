/* eslint-env jest */
import { request } from 'graphql-request';
import { getIchiVaultContract } from '../contracts';
import { getChainId, getIchiVaultInfo, getVaultsByPool } from '../functions/vault';
import { getChainsForDex, getSupportedDexes } from '../functions/chains';
import { graphUrls } from '../graphql/constants';
import { SupportedChainId, SupportedDex } from '../types';
import { MULTICALL_ADDRESSES } from '../utils/config/addresses';
import { getAllFactoryConfigs } from '../utils/getConfigByFactory';
import { getGraphUrls } from '../utils/getGraphUrls';
import cache from '../utils/cache';

jest.mock('graphql-request', () => ({ ...jest.requireActual('graphql-request'), request: jest.fn() }));
jest.mock('../contracts', () => ({ getIchiVaultContract: jest.fn() }));

const vault = '0x1111111111111111111111111111111111111111';
const { bsc, citrea, monad, mode } = SupportedChainId;
const { ThenaV5Rewards, Satsuma, Atlantis, Kim } = SupportedDex;

beforeEach(() => {
  delete process.env.SUBGRAPH_API_KEY;
  delete process.env.AMPLIFI_SUBGRAPH_API_KEY;
  cache.flushAll();
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test.each([SupportedChainId.blast, SupportedChainId.blast_sepolia_testnet])(
  'Blast %i is inert even with credentials and a provider',
  async (chainId) => {
    expect([81457, 168587773]).toContain(chainId);
    expect(getSupportedDexes(chainId)).toEqual([]);
    expect(getChainsForDex(SupportedDex.Fenix)).not.toContain(chainId);
    expect(getAllFactoryConfigs(chainId).size).toBe(0);
    expect(MULTICALL_ADDRESSES[chainId]).toBeUndefined();
    expect(graphUrls[chainId]).toEqual({});
    process.env.SUBGRAPH_API_KEY = 'fixture-key';
    const provider = { getNetwork: async () => ({ chainId }) } as never;
    await expect(getChainId(provider)).rejects.toThrow('Unsupported chainId');
    await expect(getIchiVaultInfo(chainId, SupportedDex.Fenix, vault, provider)).rejects.toThrow('Unsupported DEX');
    expect(request).not.toHaveBeenCalled();
    expect(getIchiVaultContract).not.toHaveBeenCalled();
  },
);

test('a deleted public-only deployment cannot be revived by a gateway key', async () => {
  process.env.SUBGRAPH_API_KEY = 'fixture-key';
  expect(getGraphUrls(mode, Kim)).toMatchObject({ url: 'none', publishedUrl: undefined });
  await expect(getVaultsByPool(vault, mode, Kim)).rejects.toThrow('Function not available');
  expect(request).not.toHaveBeenCalled();
  expect(getSupportedDexes(mode)).toContain(Kim);
});

test('a hosted graph still works after its public Goldsky deployment is deleted', async () => {
  process.env.SUBGRAPH_API_KEY = 'wrong-provider';
  expect(() => getGraphUrls(citrea, Satsuma, true)).toThrow('Function not available');
  process.env.AMPLIFI_SUBGRAPH_API_KEY = 'fixture-key';
  (request as jest.Mock).mockResolvedValue({ ichiVault: { id: vault } });
  await expect(getIchiVaultInfo(citrea, Satsuma, vault, {} as never)).resolves.toMatchObject({ id: vault });
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({
      url: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/citrea-v2-satsuma',
      requestHeaders: { 'x-api-key': 'fixture-key' },
    }),
  );
  expect(getIchiVaultContract).not.toHaveBeenCalled();
});

test('a failed gateway request never retries a disabled URL and keeps contract fallback', async () => {
  process.env.SUBGRAPH_API_KEY = 'fixture-key';
  (request as jest.Mock).mockRejectedValue(new Error('unavailable'));
  (getIchiVaultContract as jest.Mock).mockReturnValue({
    token0: async () => 'a',
    token1: async () => 'b',
    allowToken0: async () => true,
    allowToken1: async () => false,
  });
  await expect(getIchiVaultInfo(bsc, ThenaV5Rewards, vault, {} as never)).resolves.toMatchObject({ tokenA: 'a' });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('/api/fixture-key/') }));
});

test('a live public deployment stays usable without a key', async () => {
  (request as jest.Mock).mockResolvedValue({ ichiVault: { id: vault } });
  await getIchiVaultInfo(monad, Atlantis, vault);
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('monad-v2-atlantis') }));
});
