import { JsonRpcProvider } from 'ethers';
import { SupportedDex, SupportedChainId, IchiVault, VaultWithRewards } from '../types';
// eslint-disable-next-line import/no-cycle
import { VaultQueryData, VaultsByPoolQueryData, VaultsByTokensQueryData } from '../types/vaultQueryData';
import { getIchiVaultContract } from '../contracts';
import { allRewardVaults, getVaultQuery, vaultByPoolQuery, vaultByTokensQuery } from '../graphql/queries';
import { getGraphUrls } from '../utils/getGraphUrls';
import cache, { TTL_1H, TTL_6H } from '../utils/cache';
import { graphqlRequest } from '../graphql/functions';
import readAllRewardVaultPages from '../graphql/rewardVaults';

const chainIdCache = new WeakMap<JsonRpcProvider, SupportedChainId>();

export async function getChainId(jsonProvider: JsonRpcProvider): Promise<SupportedChainId> {
  const cached = chainIdCache.get(jsonProvider);
  if (cached != null) return cached;

  const network = await jsonProvider.getNetwork();
  const chainId = Number(network.chainId) as SupportedChainId;

  if (!Object.values(SupportedChainId).includes(chainId)) {
    throw new Error(`Unsupported chainId: ${chainId ?? 'undefined'}`);
  }

  chainIdCache.set(jsonProvider, chainId);
  return chainId;
}

function normalizeVaultData(vaultData: any): IchiVault {
  // If vaultData is null or undefined, throw an error
  if (!vaultData) {
    throw new Error('Vault data is null or undefined');
  }
  // If it's a v2 response (has token0/token1)
  if ('token0' in vaultData && 'token1' in vaultData) {
    return {
      id: vaultData.id,
      tokenA: vaultData.token0,
      tokenB: vaultData.token1,
      allowTokenA: vaultData.allowToken0,
      allowTokenB: vaultData.allowToken1,
      decimals0: vaultData.decimals0 != null ? Number(vaultData.decimals0) : undefined,
      decimals1: vaultData.decimals1 != null ? Number(vaultData.decimals1) : undefined,
      totalSupply: vaultData.totalSupply,
      fee: vaultData.fee,
      holdersCount: vaultData.holdersCount,
      farmingContract: vaultData.farmingContract?.id,
      rewardTokens: vaultData.farmingContract?.rewardTokens,
    };
  }

  // If it's a v1 response (already has tokenA/tokenB)
  return vaultData;
}

async function getVaultInfoFromContract(
  vaultAddress: string,
  jsonProvider: JsonRpcProvider,
  signal?: AbortSignal,
): Promise<IchiVault> {
  if (signal) signal.throwIfAborted();
  const vault: IchiVault = {
    id: vaultAddress,
    tokenA: '',
    tokenB: '',
    allowTokenA: false,
    allowTokenB: false,
  };
  try {
    const vaultContract = getIchiVaultContract(vaultAddress, jsonProvider);
    vault.tokenA = await vaultContract.token0();
    if (signal) signal.throwIfAborted();
    vault.tokenB = await vaultContract.token1();
    if (signal) signal.throwIfAborted();
    vault.allowTokenA = await vaultContract.allowToken0();
    if (signal) signal.throwIfAborted();
    vault.allowTokenB = await vaultContract.allowToken1();
    if (signal) signal.throwIfAborted();
  } catch (error) {
    if (signal) signal.throwIfAborted();
    throw new Error(`Could not get vault info for ${vaultAddress}`);
  }

  return vault;
}

async function sendVaultQueryRequest(
  url: string,
  vaultAddress: string,
  query: string,
  isAmplifiHosted?: boolean,
  signal?: AbortSignal,
): Promise<IchiVault> {
  return graphqlRequest<VaultQueryData, { vaultAddress: string }>(
    url,
    query,
    {
      vaultAddress: vaultAddress.toLowerCase(),
    },
    isAmplifiHosted,
    undefined,
    signal,
  ).then(({ ichiVault }) => ichiVault);
}
async function sendVaultsByTokensRequest(
  url: string,
  token1: string,
  token2: string,
  query: string,
  isAmplifiHosted?: boolean,
): Promise<IchiVault[]> {
  return graphqlRequest<VaultsByTokensQueryData, { addressTokenA: string; addressTokenB: string }>(
    url,
    query,
    {
      addressTokenA: token1,
      addressTokenB: token2,
    },
    isAmplifiHosted,
  ).then(({ ichiVaults }) => ichiVaults);
}
async function sendVaultsByPoolQueryRequest(
  url: string,
  poolAddress: string,
  query: string,
  isAmplifiHosted?: boolean,
): Promise<string[]> {
  return graphqlRequest<VaultsByPoolQueryData, { poolAddress: string }>(
    url,
    query,
    {
      poolAddress: poolAddress.toLowerCase(),
    },
    isAmplifiHosted,
  ).then(({ deployICHIVaults }) => deployICHIVaults);
}
export async function getIchiVaultInfo(
  chainId: SupportedChainId,
  dex: SupportedDex,
  vaultAddress: string,
  jsonProvider?: JsonRpcProvider,
  signal?: AbortSignal,
): Promise<IchiVault> {
  if (signal) signal.throwIfAborted();
  const key = `vault-${chainId}-${dex}-${vaultAddress}`;
  const ttl = TTL_6H;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as IchiVault;
  }

  const { url, publishedUrl, version, publishedVersion, isAmplifiHosted } = getGraphUrls(chainId, dex);
  const effectivePublishedVersion = publishedVersion ?? version;
  const fallbackQuery = getVaultQuery(chainId, dex, version);

  if (url === 'none') {
    if (!jsonProvider) throw new Error(`Could not get vault info for ${vaultAddress}: an RPC provider is required`);
    const result = await getVaultInfoFromContract(vaultAddress, jsonProvider, signal);
    if (signal) signal.throwIfAborted();
    cache.set(key, result, ttl);
    return result;
  }
  try {
    if (publishedUrl) {
      const publishedQuery = getVaultQuery(chainId, dex, effectivePublishedVersion);
      const result = await sendVaultQueryRequest(publishedUrl, vaultAddress, publishedQuery, isAmplifiHosted, signal);
      if (signal) signal.throwIfAborted();
      const normalizedResult = normalizeVaultData(result);
      cache.set(key, normalizedResult, ttl);
      return normalizedResult;
    }
    throw new Error(`Published URL is invalid for ${vaultAddress}`);
  } catch (error) {
    if (signal) signal.throwIfAborted();
    if (publishedUrl) {
      console.error('Request to published graph URL failed:', error);
    }
    try {
      const result = await sendVaultQueryRequest(url, vaultAddress, fallbackQuery, undefined, signal);
      if (signal) signal.throwIfAborted();
      const normalizedResult = normalizeVaultData(result);
      cache.set(key, normalizedResult, ttl);
      return normalizedResult;
    } catch (error2) {
      if (signal) signal.throwIfAborted();
      console.error('Request to public graph URL failed:', error2);
      if (jsonProvider) {
        const result = await getVaultInfoFromContract(vaultAddress, jsonProvider, signal);
        if (signal) signal.throwIfAborted();
        cache.set(key, result, ttl);
        return result;
      } else {
        throw new Error(`Could not get vault info for ${vaultAddress}`);
      }
    }
  }
}

async function getVaultsByTokensAB(
  chainId: SupportedChainId,
  dex: SupportedDex,
  tokenA: string,
  tokenB: string,
): Promise<VaultsByTokensQueryData['ichiVaults']> {
  const key = `vaultByTokens-${chainId}-${dex}-${tokenA}-${tokenB}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as VaultsByTokensQueryData['ichiVaults'];
  }

  const ttl = TTL_1H;
  const { url, publishedUrl, version, publishedVersion, isAmplifiHosted } = getGraphUrls(chainId, dex, true);
  const effectivePublishedVersion = publishedVersion ?? version;

  try {
    if (publishedUrl) {
      const result = await sendVaultsByTokensRequest(
        publishedUrl,
        tokenA,
        tokenB,
        vaultByTokensQuery(effectivePublishedVersion),
        isAmplifiHosted,
      );
      const normalizedResult = result.map(normalizeVaultData);
      cache.set(key, normalizedResult, ttl);
      return normalizedResult;
    } else {
      throw new Error(`Published URL is invalid for dex ${dex} on chain ${chainId}`);
    }
  } catch (error) {
    if (publishedUrl) {
      console.error('Request to published graph URL failed:', error);
    }
    try {
      const result = await sendVaultsByTokensRequest(url, tokenA, tokenB, vaultByTokensQuery(version));
      const normalizedResult = result.map(normalizeVaultData);
      cache.set(key, normalizedResult, ttl);
      return normalizedResult;
    } catch (error2) {
      console.error('Request to public graph URL failed:', error2);
      throw new Error(`Could not get vaults by tokens, dex ${dex} on chain ${chainId}`);
    }
  }
}

export async function getVaultsByTokens(
  chainId: SupportedChainId,
  dex: SupportedDex,
  depositTokenAddress: string,
  pairedTokenAddress: string,
): Promise<VaultsByTokensQueryData['ichiVaults']> {
  const arrVaults1 = (await getVaultsByTokensAB(chainId, dex, depositTokenAddress, pairedTokenAddress)).filter(
    (v) => v.allowTokenA,
  );
  const arrVaults2 = (await getVaultsByTokensAB(chainId, dex, pairedTokenAddress, depositTokenAddress)).filter(
    (v) => v.allowTokenB,
  );

  // eslint-disable-next-line no-return-await
  return [...arrVaults1, ...arrVaults2];
}

export async function getVaultsByPool(
  poolAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
): Promise<VaultsByPoolQueryData['deployICHIVaults']> {
  const key = `pool-${chainId}-${dex}-${poolAddress}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as VaultsByPoolQueryData['deployICHIVaults'];
  }

  const { url, publishedUrl, isAmplifiHosted } = getGraphUrls(chainId, dex, true);
  const ttl = TTL_1H;

  try {
    if (publishedUrl) {
      const result = await sendVaultsByPoolQueryRequest(publishedUrl, poolAddress, vaultByPoolQuery, isAmplifiHosted);
      cache.set(key, result, ttl);
      return result;
    }
    throw new Error(`Published URL is invalid for dex ${dex} on chain ${chainId}`);
  } catch (error) {
    if (publishedUrl) {
      console.error('Request to published graph URL failed:', error);
    }
    try {
      const result = await sendVaultsByPoolQueryRequest(url, poolAddress, vaultByPoolQuery);
      cache.set(key, result, ttl);
      return result;
    } catch (error2) {
      console.error('Request to public graph URL failed:', error2);
      throw new Error(`Could not get vaults by pool ${poolAddress}`);
    }
  }
}

export async function validateVaultData(
  vaultAddress: string,
  jsonProvider: JsonRpcProvider,
  dex: SupportedDex,
  signal?: AbortSignal,
): Promise<{ chainId: SupportedChainId; vault: IchiVault }> {
  if (signal) signal.throwIfAborted();
  const chainId = await getChainId(jsonProvider);
  if (signal) signal.throwIfAborted();
  const vault = await getIchiVaultInfo(chainId, dex, vaultAddress, jsonProvider, signal);
  if (signal) signal.throwIfAborted();

  return { chainId, vault };
}

export async function getChainByProvider(jsonProvider: JsonRpcProvider): Promise<{ chainId: SupportedChainId }> {
  const chainId = await getChainId(jsonProvider);

  return { chainId };
}

export async function getAllRewardVaults(chainId: SupportedChainId, dex: SupportedDex): Promise<VaultWithRewards[]> {
  const key = `allvaults-${chainId}-${dex}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as VaultWithRewards[];
  }

  const { url, publishedUrl, isAmplifiHosted } = getGraphUrls(chainId, dex, true);
  const ttl = TTL_1H;

  try {
    if (publishedUrl) {
      const result = await readAllRewardVaultPages<VaultWithRewards>(publishedUrl, allRewardVaults, isAmplifiHosted);
      cache.set(key, result, ttl);
      return result;
    }
    throw new Error(`Published URL is invalid for dex ${dex} on chain ${chainId}`);
  } catch (error) {
    if (publishedUrl) {
      console.error('Request to published graph URL failed:', error);
    }
    try {
      const result = await readAllRewardVaultPages<VaultWithRewards>(url, allRewardVaults);
      cache.set(key, result, ttl);
      return result;
    } catch (error2) {
      console.error('Request to public graph URL failed:', error2);
      throw new Error(`Could not get reward vaults on dex ${dex}`);
    }
  }
}
