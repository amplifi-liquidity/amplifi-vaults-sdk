/* eslint-disable import/prefer-default-export */
import { JsonRpcProvider } from 'ethers';
import { FeeAprData, SupportedDex } from '../types';
// eslint-disable-next-line import/no-cycle
import { validateVaultData } from './vault';
import { graphUrls } from '../graphql/constants';
import { getGraphUrls } from '../utils/getGraphUrls';
import cache, { TTL_30M } from '../utils/cache';
import { sendFeeAprQueryRequest } from '../graphql/functions';

type FeeAprField = 'feeApr_1d' | 'feeApr_3d' | 'feeApr_7d' | 'feeApr_30d' | 'feeApr_60d' | 'feeApr_90d';

/**
 * Get fee APR values for a vault from a V2 subgraph
 * @param vaultAddress The address of the vault
 * @param jsonProvider A JsonRpcProvider
 * @param dex The DEX identifier
 * @param signal Optional AbortSignal to cancel the request
 * @returns Fee APR data for different time periods or null if data not available
 */
export async function getFeeAprs(
  vaultAddress: string,
  jsonProvider: JsonRpcProvider,
  dex: SupportedDex,
  signal?: AbortSignal,
): Promise<FeeAprData | null> {
  if (signal) signal.throwIfAborted();
  const { chainId } = await validateVaultData(vaultAddress, jsonProvider, dex, signal);
  if (signal) signal.throwIfAborted();
  const key = `feeAprs-${chainId}-${dex}-${vaultAddress}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as FeeAprData;
  }

  const ttl = TTL_30M;

  // Check if the subgraph supports version 2 (either on publishedUrl or fallback url)
  const dexConfig = graphUrls[chainId]?.[dex];
  if (!dexConfig) {
    console.error(`This function is not supported on chain ${chainId} and dex ${dex}:`);
    return null;
  }
  if (dexConfig.url === 'none') return null;

  const extended = dexConfig.supportsExtendedFeeAprs === true;
  const { publishedUrl, url, version, publishedVersion, isAmplifiHosted } = getGraphUrls(chainId, dex, true);
  const effectivePublishedVersion = publishedVersion ?? version;
  const canUsePublished = Boolean(publishedUrl && effectivePublishedVersion === 2);
  const canUseFallback = version === 2;
  if (!canUsePublished && !canUseFallback) {
    console.error(`This function is not supported on chain ${chainId} and dex ${dex}:`);
    return null;
  }
  const fields: FeeAprField[] = ['feeApr_1d', 'feeApr_3d', 'feeApr_7d', 'feeApr_30d'];
  if (extended) {
    fields.push('feeApr_60d', 'feeApr_90d');
  }

  async function readFeeSnapshot(endpoint: string, hosted?: boolean): Promise<FeeAprData | null> {
    const result = await sendFeeAprQueryRequest(endpoint, vaultAddress, extended, hosted, signal);
    const snapshot: Record<string, number | null | undefined> = { sourceTimestamp: result.sourceTimestamp };
    for (let i = 0; i < fields.length; i += 1) {
      const field = fields[i];
      const value: unknown = result.ichiVault?.[field];
      if (value === null) {
        snapshot[field] = null;
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        snapshot[field] = value;
      } else if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) {
          return null;
        }
        snapshot[field] = parsed;
      } else {
        return null;
      }
    }
    return snapshot as FeeAprData;
  }

  try {
    let feeAprData: FeeAprData | null = null;

    if (canUsePublished && publishedUrl) {
      try {
        feeAprData = await readFeeSnapshot(publishedUrl, isAmplifiHosted);
      } catch (error) {
        if (signal) signal.throwIfAborted();
        console.error('Request to published graph URL failed:', error);
      }
    }

    if (signal) signal.throwIfAborted();
    if (!feeAprData && canUseFallback && url && url !== 'none') {
      feeAprData = await readFeeSnapshot(url);
    }

    if (!feeAprData) {
      return null;
    }

    if (signal) signal.throwIfAborted();
    cache.set(key, feeAprData, ttl);
    return feeAprData;
  } catch (error) {
    if (signal) signal.throwIfAborted();
    console.error(`Could not get fee APRs for vault ${vaultAddress} on chain ${chainId} and dex ${dex}:`, error);
    return null;
  }
}
