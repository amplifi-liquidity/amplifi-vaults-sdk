import { JsonRpcProvider } from 'ethers';
import { PriceChange, SupportedDex, VaultApr, VaultState } from '../types';
// eslint-disable-next-line import/no-cycle
import { validateVaultData } from './vault';
import { getTokenDecimals } from './_totalBalances';
import { getCurrLpPrice } from './priceFromPool';
import getLpPriceFromState from '../utils/getLpPriceFromState';
import { getGraphUrls } from '../utils/getGraphUrls';
import { _getAllVaultEvents, getVaultStateAt } from './_vaultEvents';
import cache, { TTL_30M } from '../utils/cache';

export function getLpPriceAt(
  vaultEvents: VaultState[],
  daysAgo: number,
  isVaultInverted: boolean,
  token0decimals: number,
  token1decimals: number,
): PriceChange | null {
  return getLpPriceFromState(
    getVaultStateAt(vaultEvents, daysAgo),
    isVaultInverted,
    token0decimals,
    token1decimals,
    Date.now(),
  );
}

export async function getLpApr(
  vaultAddress: string,
  jsonProvider: JsonRpcProvider,
  dex: SupportedDex,
  timeIntervals?: number[],
): Promise<(VaultApr | null)[]> {
  const { chainId, vault } = await validateVaultData(vaultAddress, jsonProvider, dex);
  const arrDays = timeIntervals && timeIntervals.length > 0 ? timeIntervals : [1, 7, 30];
  const key = `lpApr-${chainId}-${dex}-${vaultAddress}-${arrDays.join(',')}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as (VaultApr | null)[];
  }
  const ttl = TTL_30M;

  getGraphUrls(chainId, dex, true);

  const decimals0 = await getTokenDecimals(vault.tokenA, jsonProvider, chainId);
  const decimals1 = await getTokenDecimals(vault.tokenB, jsonProvider, chainId);
  const isInv = vault.allowTokenB;

  const currLpPrice = await getCurrLpPrice(vault, jsonProvider, dex, chainId, isInv, decimals0, decimals1);

  const maxDays = Math.max(...arrDays) + 30;

  const result = [] as VaultApr[];
  const vaultEvents = await _getAllVaultEvents(vaultAddress, chainId, dex, maxDays);

  arrDays.forEach((d) => {
    const objLpPrice = getLpPriceAt(vaultEvents, d, isInv, decimals0, decimals1);
    if (!objLpPrice?.priceChange) {
      result.push({ timeInterval: d, apr: null });
    } else {
      const days = objLpPrice.timeInterval;
      const apr = ((currLpPrice - objLpPrice.priceChange) / ((objLpPrice.priceChange * days) / 365)) * 100;
      result.push({ timeInterval: d, apr });
    }
  });
  cache.set(key, result, ttl);
  return result;
}

export async function getLpPriceChange(
  vaultAddress: string,
  jsonProvider: JsonRpcProvider,
  dex: SupportedDex,
  timeIntervals?: number[],
): Promise<(PriceChange | null)[]> {
  const { chainId, vault } = await validateVaultData(vaultAddress, jsonProvider, dex);
  const arrDays = timeIntervals && timeIntervals.length > 0 ? timeIntervals : [1, 7, 30];
  const key = `lpPriceChange-${chainId}-${dex}-${vaultAddress}-${arrDays.join(',')}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as (PriceChange | null)[];
  }
  const ttl = TTL_30M;

  getGraphUrls(chainId, dex, true);

  const decimals0 = await getTokenDecimals(vault.tokenA, jsonProvider, chainId);
  const decimals1 = await getTokenDecimals(vault.tokenB, jsonProvider, chainId);
  const isInv = vault.allowTokenB;

  const currLpPrice = await getCurrLpPrice(vault, jsonProvider, dex, chainId, isInv, decimals0, decimals1);

  const maxDays = Math.max(...arrDays) + 30;

  const result = [] as PriceChange[];
  const vaultEvents = await _getAllVaultEvents(vaultAddress, chainId, dex, maxDays);
  arrDays.forEach((d) => {
    const objLpPrice = getLpPriceAt(vaultEvents, d, isInv, decimals0, decimals1);
    const prevLpPrice = objLpPrice?.priceChange;
    if (!prevLpPrice || prevLpPrice === 0) {
      result.push({ timeInterval: d, priceChange: null });
    } else {
      result.push({ timeInterval: d, priceChange: ((currLpPrice - prevLpPrice) / prevLpPrice) * 100 });
    }
  });
  cache.set(key, result, ttl);
  return result;
}
