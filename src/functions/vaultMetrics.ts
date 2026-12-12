/* eslint-disable import/prefer-default-export */
import { JsonRpcProvider } from 'ethers';
import { DepositTokenRatio, SupportedDex, TotalAmounts, VaultMetrics, VaultState, ichiVaultDecimals } from '../types';
// eslint-disable-next-line import/no-cycle
import { validateVaultData } from './vault';
import { getTokenDecimals } from './_totalBalances';
import { getSqrtPriceFromPool } from './priceFromPool';
import { daysToMilliseconds } from '../utils/timestamps';
import getPrice from '../utils/getPrice';
import { getIchiVaultContract } from '../contracts';
import formatBigInt from '../utils/formatBigInt';
import { getAverageDtr, getDtrAtFeeCollectionEvent, getDtrAtTransactionEvent } from './calculateDtr';
import { getTotalFeesAmountInBaseTokens } from './calculateFees';
import getLpPriceFromState from '../utils/getLpPriceFromState';
import { readMetricEvents } from './_vaultEvents';

// readMetricEvents validates timestamps and sorts each collection oldest first before caching.
// Find the first matching timestamp for a monotone predicate, or rows.length if none match.
function firstIndex(rows: readonly VaultState[], matches: (timeMs: number) => boolean): number {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (matches(Number(rows[mid].createdAtTimestamp) * 1000)) high = mid;
    else low = mid + 1;
  }
  return low;
}

function eventsAfter<T extends VaultState>(rows: readonly T[], cutoff: number): T[] {
  return rows.slice(firstIndex(rows, (time) => time > cutoff));
}

function latestStateAt(collections: readonly (readonly VaultState[])[], cutoff: number): VaultState | null {
  let state: VaultState | null = null;
  let latest = -Infinity;
  collections.forEach((rows) => {
    const end = firstIndex(rows, (time) => time > cutoff);
    if (end === 0) return;
    const time = Number(rows[end - 1].createdAtTimestamp) * 1000;
    // Match the old stable descending sort: keep the first collection and the first row in a tie.
    if (time <= cutoff && time > latest) {
      latest = time;
      state = rows[firstIndex(rows, (t) => t >= time)];
    }
  });
  return state;
}

export async function getVaultMetrics(
  vaultAddress: string,
  jsonProvider: JsonRpcProvider,
  dex: SupportedDex,
  timeIntervals?: number[],
  signal?: AbortSignal,
): Promise<(VaultMetrics | null)[]> {
  if (signal) signal.throwIfAborted();
  const { chainId, vault } = await validateVaultData(vaultAddress, jsonProvider, dex, signal);
  if (signal) signal.throwIfAborted();

  // Use subgraph decimals if available (v2), otherwise fall back to RPC
  const [decimals0, decimals1] =
    vault.decimals0 != null && vault.decimals1 != null
      ? [vault.decimals0, vault.decimals1]
      : await Promise.all([
          getTokenDecimals(vault.tokenA, jsonProvider, chainId),
          getTokenDecimals(vault.tokenB, jsonProvider, chainId),
        ]);

  const isInv = vault.allowTokenB;
  const depositTokenDecimals = isInv ? decimals1 : decimals0;
  const scarceTokenDecimals = isInv ? decimals0 : decimals1;
  const vaultContract = getIchiVaultContract(vaultAddress, jsonProvider);

  const arrDays = timeIntervals && timeIntervals.length > 0 ? timeIntervals : [1, 7, 30];
  const maxTimeInterval = Math.max(...arrDays);

  let currLpPrice = 0;
  let currTvl = 0;
  let currentDtrPercent = 0;
  try {
    if (signal) signal.throwIfAborted();
    // Read supply live with the totals: vault info is cached, so its subgraph totalSupply can be stale.
    const [totalAmountsBN, poolAddress, totalSupplyBN] = await Promise.all([
      vaultContract.getTotalAmounts(),
      vaultContract.pool(),
      vaultContract.totalSupply(),
    ]);

    const totalAmounts = {
      total0: formatBigInt(totalAmountsBN.total0, decimals0),
      total1: formatBigInt(totalAmountsBN.total1, decimals1),
      0: formatBigInt(totalAmountsBN.total0, decimals0),
      1: formatBigInt(totalAmountsBN.total1, decimals1),
    } as TotalAmounts;

    if (signal) signal.throwIfAborted();
    const sqrtPrice = await getSqrtPriceFromPool(poolAddress, jsonProvider, chainId, dex);
    const price = getPrice(isInv, sqrtPrice, depositTokenDecimals, scarceTokenDecimals, 15);

    currTvl = !isInv
      ? Number(totalAmounts.total0) + Number(totalAmounts.total1) * price
      : Number(totalAmounts.total1) + Number(totalAmounts.total0) * price;

    const totalSupply = formatBigInt(totalSupplyBN, ichiVaultDecimals);

    if (Number(totalSupply) === 0) {
      throw new Error(`Could not get LP price. Vault total supply is 0 for vault ${vaultAddress} on chain ${chainId}`);
    }

    currLpPrice = currTvl / Number(totalSupply);

    // Compute current DTR inline instead of calling getCurrentDtr (which duplicates RPC calls)
    const total0Num = Number(totalAmounts.total0);
    const total1Num = Number(totalAmounts.total1);
    if (total0Num + total1Num * price === 0) {
      currentDtrPercent = 0;
    } else {
      currentDtrPercent = !isInv
        ? (total0Num / (total0Num + total1Num * price)) * 100
        : (total1Num / (total1Num + total0Num * price)) * 100;
    }
  } catch (e) {
    if (signal) signal.throwIfAborted();
    console.error(`Could not get LP price from vault ${vaultAddress} `);
    throw e;
  }

  const { rows, sourceTimestamp } = await readMetricEvents(vaultAddress, chainId, dex, signal);
  const {
    vaultRebalances: rebalances,
    vaultCollectFees: collectedFees = [],
    vaultDeposits: deposits,
    vaultWithdraws: withdraws,
  } = rows;

  const collections = [deposits, withdraws, rebalances, collectedFees];
  // Use one time for every cutoff and the LP age, even if calculation spans a clock tick.
  const now = Date.now();
  const oldest = now - daysToMilliseconds(maxTimeInterval);
  const arrRebalances = eventsAfter(rebalances, oldest).map((e) =>
    getDtrAtFeeCollectionEvent(e, isInv, decimals0, decimals1),
  );
  const arrOtherFees = eventsAfter(collectedFees, oldest).map((e) =>
    getDtrAtFeeCollectionEvent(e, isInv, decimals0, decimals1),
  );
  const arrDeposits = eventsAfter(deposits, oldest).map((e) =>
    getDtrAtTransactionEvent(e, isInv, decimals0, decimals1),
  );
  const arrWithdraws = eventsAfter(withdraws, oldest).map((e) =>
    getDtrAtTransactionEvent(e, isInv, decimals0, decimals1),
  );
  const currentDtr = {
    atTimestamp: Math.floor(now / 1000).toString(),
    percent: currentDtrPercent,
  } as DepositTokenRatio;

  const allDtrs = [...arrDeposits, ...arrWithdraws, ...arrRebalances, ...arrOtherFees, currentDtr].sort(
    (a, b) => Number(b.atTimestamp) - Number(a.atTimestamp), // recent events first, starting with current value
  );

  const result = [] as VaultMetrics[];

  arrDays.forEach((d) => {
    const cutoff = now - daysToMilliseconds(d);
    const objLpPrice = getLpPriceFromState(latestStateAt(collections, cutoff), isInv, decimals0, decimals1, now);
    const prevLpPrice = objLpPrice?.priceChange;
    const priceChange = !prevLpPrice || prevLpPrice === 0 ? null : ((currLpPrice - prevLpPrice) / prevLpPrice) * 100;

    const lpApr = !prevLpPrice
      ? null
      : ((currLpPrice - prevLpPrice) / ((prevLpPrice * objLpPrice.timeInterval) / 365)) * 100;

    const dtrsForTimeInterval = allDtrs.filter((elem) => Number(elem.atTimestamp) * 1000 >= cutoff);
    const averageDtr = getAverageDtr(dtrsForTimeInterval);

    const filteredRebalances = eventsAfter(rebalances, cutoff);
    const filteredFees = eventsAfter(collectedFees, cutoff);
    const totalFeesAmount =
      getTotalFeesAmountInBaseTokens(filteredRebalances, decimals0, decimals1, isInv) +
      getTotalFeesAmountInBaseTokens(filteredFees, decimals0, decimals1, isInv);
    const feeApr = d !== 0 && currTvl !== 0 ? (((totalFeesAmount / d) * 365) / currTvl) * 100 : 0;

    result.push({
      sourceTimestamp,
      timeInterval: d,
      lpPriceChange: priceChange,
      lpApr,
      avgDtr: averageDtr,
      feeApr,
    });
  });
  return result;
}
