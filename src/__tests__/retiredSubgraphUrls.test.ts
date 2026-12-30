/* eslint-env jest */

import { JsonRpcProvider } from 'ethers';
import { request } from 'graphql-request';
import { getIchiVaultContract } from '../contracts';
import { getFeeAprs } from '../functions/getFeeAprs';
import { getIchiVaultInfo, getVaultsByPool } from '../functions/vault';
import { SupportedChainId, SupportedDex } from '../types';
import { getAllFactoryConfigs } from '../utils/getConfigByFactory';
import { getGraphUrls } from '../utils/getGraphUrls';

jest.mock('graphql-request', () => ({ ...jest.requireActual('graphql-request'), request: jest.fn() }));
jest.mock('../contracts', () => ({ getIchiVaultContract: jest.fn() }));

const VAULT = '0x1111111111111111111111111111111111111111';
const TOKEN0 = '0x2222222222222222222222222222222222222222';
const TOKEN1 = '0x3333333333333333333333333333333333333333';

describe.each([
  [SupportedChainId.hedera, SupportedDex.BonzoV2],
  [SupportedChainId.monad, SupportedDex.Atlantis],
  [SupportedChainId.robinhood, SupportedDex.KittyPunch],
] as const)('retired subgraph for chain %s and DEX %s', (chainId, dex) => {
  it('retains the factory and uses RPC for vault info without making a subgraph request', async () => {
    const provider = { getNetwork: async () => ({ chainId: BigInt(chainId) }) } as JsonRpcProvider;
    (getIchiVaultContract as jest.Mock).mockReturnValue({
      token0: async () => TOKEN0,
      token1: async () => TOKEN1,
      allowToken0: async () => true,
      allowToken1: async () => false,
    });

    expect(Array.from(getAllFactoryConfigs(chainId).values())).toContainEqual(
      expect.objectContaining({ dex, graphUrl: 'none', supportsCollectFees: false }),
    );
    expect(getGraphUrls(chainId, dex)).toMatchObject({
      url: 'none',
      publishedUrl: undefined,
      version: 2,
    });
    await expect(getVaultsByPool(VAULT, chainId, dex)).rejects.toThrow(/Function not available/);
    await expect(getIchiVaultInfo(chainId, dex, VAULT)).rejects.toThrow(/RPC provider is required/);
    await expect(getIchiVaultInfo(chainId, dex, VAULT, provider)).resolves.toMatchObject({
      id: VAULT,
      tokenA: TOKEN0,
      tokenB: TOKEN1,
    });
    await expect(getFeeAprs(VAULT, provider, dex)).resolves.toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});
