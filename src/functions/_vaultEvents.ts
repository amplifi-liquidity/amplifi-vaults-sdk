/* eslint-disable no-redeclare */
/* eslint-disable no-underscore-dangle */
/* eslint-disable camelcase */
/* eslint-disable no-await-in-loop */
/* eslint-disable radix */
/* eslint-disable import/no-cycle */
// eslint-disable-next-line import/no-unresolved
import { SupportedDex, SupportedChainId, Fees, VaultTransactionEvent, VaultState } from '../types';
// eslint-disable import/no-cycle
import { graphUrls } from '../graphql/constants';
import { allEventsNoCollectFeesQuery, allEventsQuery } from '../graphql/queries';
import { daysToMilliseconds } from '../utils/timestamps';
import { getGraphUrls } from '../utils/getGraphUrls';
import cache, { TTL_24H, TTL_2M } from '../utils/cache';
import {
  EventPageFilter,
  EventPagePin,
  IndexedEventPage,
  IndexedEventRow,
  TransferProjection,
  VaultEventField,
  oldestSourceTimestamp,
  readIndexedEventPage,
  sendAllEventsQueryRequest,
} from '../graphql/functions';

export async function _getAllEvents(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
): Promise<VaultState[]> {
  const key = `allevents-${chainId}-${dex}-${vaultAddress}-${days}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as Fees[];
  }

  const ttl = TTL_2M;
  const { publishedUrl, url, isAmplifiHosted } = getGraphUrls(chainId, dex, true);
  const currTimestamp = Date.now();
  const startTimestamp = days
    ? parseInt(((currTimestamp - daysToMilliseconds(days)) / 1000).toString()).toString()
    : '0';

  const supportsCollectFees = graphUrls[chainId as SupportedChainId]![dex]?.supportsCollectFees;
  const query = supportsCollectFees ? allEventsQuery : allEventsNoCollectFeesQuery;

  const allEvents = [] as Fees[];
  let endOfData = false;

  // Track last timestamp for each entity type
  const lastTimestamps = {
    rebalances: startTimestamp,
    collectFees: startTimestamp,
    deposits: startTimestamp,
    withdraws: startTimestamp,
  };

  // Track whether each entity type has more data
  const hasMoreData = {
    rebalances: true,
    collectFees: supportsCollectFees,
    deposits: true,
    withdraws: true,
  };

  while (!endOfData) {
    let result;
    try {
      if (publishedUrl) {
        result = await sendAllEventsQueryRequest(
          publishedUrl,
          vaultAddress,
          startTimestamp,
          query(lastTimestamps),
          isAmplifiHosted,
        );
      } else {
        throw new Error(`Published URL is invalid for dex ${dex} on chain ${chainId}`);
      }
    } catch (error) {
      if (publishedUrl) {
        console.error('Request to published graph URL failed:', error);
      }
      try {
        result = await sendAllEventsQueryRequest(url, vaultAddress, startTimestamp, query(lastTimestamps));
      } catch (error2) {
        console.error('Request to public graph URL failed:', error2);
        throw new Error(`Could not get events for vault ${vaultAddress} on chain ${chainId}`);
      }
    }

    if (result) {
      // Add the results to our collection
      if (result.vaultRebalances && result.vaultRebalances.length > 0) {
        allEvents.push(...result.vaultRebalances);
        // Update cursor for next query
        lastTimestamps.rebalances = result.vaultRebalances[result.vaultRebalances.length - 1].createdAtTimestamp;

        // Check if we've reached the end for this entity
        if (result.vaultRebalances.length < 1000) {
          hasMoreData.rebalances = false;
        }
      } else {
        hasMoreData.rebalances = false;
      }

      if (supportsCollectFees && result.vaultCollectFees && result.vaultCollectFees.length > 0) {
        allEvents.push(...result.vaultCollectFees);
        // Update cursor for next query
        lastTimestamps.collectFees = result.vaultCollectFees[result.vaultCollectFees.length - 1].createdAtTimestamp;

        // Check if we've reached the end for this entity
        if (result.vaultCollectFees.length < 1000) {
          hasMoreData.collectFees = false;
        }
      } else {
        hasMoreData.collectFees = false;
      }

      if (result.vaultDeposits && result.vaultDeposits.length > 0) {
        allEvents.push(...result.vaultDeposits);
        // Update cursor for next query
        lastTimestamps.deposits = result.vaultDeposits[result.vaultDeposits.length - 1].createdAtTimestamp;

        // Check if we've reached the end for this entity
        if (result.vaultDeposits.length < 1000) {
          hasMoreData.deposits = false;
        }
      } else {
        hasMoreData.deposits = false;
      }

      if (result.vaultWithdraws && result.vaultWithdraws.length > 0) {
        allEvents.push(...result.vaultWithdraws);
        // Update cursor for next query
        lastTimestamps.withdraws = result.vaultWithdraws[result.vaultWithdraws.length - 1].createdAtTimestamp;

        // Check if we've reached the end for this entity
        if (result.vaultWithdraws.length < 1000) {
          hasMoreData.withdraws = false;
        }
      } else {
        hasMoreData.withdraws = false;
      }

      // Check if we've reached the end for all entity types
      endOfData = !Object.values(hasMoreData).some((hasMore) => hasMore);
    } else {
      endOfData = true;
    }
  }

  cache.set(key, allEvents, ttl);
  return allEvents;
}

export interface MetricEventsRows {
  vaultRebalances: Fees[];
  vaultCollectFees?: Fees[];
  vaultDeposits: VaultTransactionEvent[];
  vaultWithdraws: VaultTransactionEvent[];
}

type MetricStateRows = Omit<MetricEventsRows, 'vaultDeposits' | 'vaultWithdraws'> & {
  vaultDeposits: VaultState[];
  vaultWithdraws: VaultState[];
};

export interface EventBundleSnapshot<TRows = Record<string, VaultState[]>> {
  rows: TRows;
  sourceTimestamp: number | null;
}

export interface IndexedEventsResult<T> {
  rows: T[];
  sourceTimestamp: number | null | undefined;
}

interface CachedEventBundle<TRows = Record<string, VaultState[]>> {
  rows: TRows;
  sourceTimestamp: number | null | undefined;
}

function stripEventId(entry: IndexedEventRow): VaultState {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, ...row } = entry;
  return row;
}

// A metric window reads all of its event collections in one initial operation.
// A continuation can use either endpoint, but only at the original deployment and block.
async function readEventBundle<TRows = Record<string, VaultState[]>>(
  key: string,
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days: number | undefined,
  signal: AbortSignal | undefined,
  fields: VaultEventField[],
  label: string,
  transfers: TransferProjection = 'full',
): Promise<EventBundleSnapshot<TRows>> {
  if (signal) signal.throwIfAborted();
  const cached = cache.get<EventBundleSnapshot<TRows>>(key);
  if (cached) {
    return cached;
  }
  const { publishedUrl, url, isAmplifiHosted } = getGraphUrls(chainId, dex, true);
  const start = days ? String(Math.max(0, Math.trunc((Date.now() - daysToMilliseconds(days)) / 1000))) : '0';
  const filters: Partial<Record<VaultEventField, EventPageFilter>> = Object.fromEntries(
    fields.map((field) => [field, { vault: vaultAddress, createdAtTimestamp_gt: start }]),
  );
  const rows: Record<string, VaultState[]> = Object.fromEntries(fields.map((field) => [field, []]));
  let pin: EventPagePin | null | undefined;
  const timestamps: (number | null)[] = [];
  const endpoints: [string | undefined, boolean][] = [
    [publishedUrl, isAmplifiHosted],
    [url, false],
  ];
  while (Object.keys(filters).length) {
    let page: IndexedEventPage | undefined;
    for (let i = 0; i < endpoints.length; i += 1) {
      const [endpoint, hosted] = endpoints[i];
      if (endpoint && endpoint !== 'none') {
        try {
          page = await readIndexedEventPage(endpoint, filters, hosted, signal, pin, transfers);
          break;
        } catch {
          if (signal) signal.throwIfAborted();
          console.error('Vault event page unavailable');
        }
      }
    }
    if (!page) {
      throw new Error(`Could not get ${label} for vault ${vaultAddress} on chain ${chainId}`);
    }
    if (!pin) {
      pin = page.pin;
    }
    timestamps.push(page.sourceTimestamp);
    (Object.entries(page.rows) as [VaultEventField, IndexedEventRow[]][]).forEach(([field, batch]) => {
      batch.forEach((entry) => {
        rows[field].push(stripEventId(entry));
      });
      if (batch.length === 1000) {
        filters[field]!.id_gt = batch[batch.length - 1].id;
      } else {
        delete filters[field];
      }
    });
  }
  if (signal) signal.throwIfAborted();
  Object.values(rows).forEach((group) => {
    group.sort((a, b) => Number(a.createdAtTimestamp) - Number(b.createdAtTimestamp));
  });
  const snapshot: EventBundleSnapshot<TRows> = {
    rows: rows as unknown as TRows,
    sourceTimestamp: oldestSourceTimestamp(timestamps),
  };
  cache.set(key, snapshot, TTL_2M);
  return snapshot;
}

async function readEventPages<T extends VaultState>(
  key: string,
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days: number | undefined,
  withSource: boolean | undefined,
  signal: AbortSignal | undefined,
  field: VaultEventField,
  label: string,
  supported = true,
): Promise<T[] | IndexedEventsResult<T>> {
  if (signal) signal.throwIfAborted();
  if (!supported) {
    const cached = cache.get<CachedEventBundle>(key);
    if (cached) {
      return withSource
        ? { rows: cached.rows[field] as T[], sourceTimestamp: cached.sourceTimestamp }
        : (cached.rows[field] as T[]);
    }
    const empty: CachedEventBundle = { rows: { [field]: [] }, sourceTimestamp: undefined };
    cache.set(key, empty, TTL_24H);
    return withSource ? { rows: [], sourceTimestamp: undefined } : [];
  }
  const snapshot = await readEventBundle(key, vaultAddress, chainId, dex, days, signal, [field], label);
  return withSource
    ? { rows: snapshot.rows[field] as T[], sourceTimestamp: snapshot.sourceTimestamp }
    : (snapshot.rows[field] as T[]);
}

function metricFields(chainId: SupportedChainId, dex: SupportedDex): VaultEventField[] {
  const fields: VaultEventField[] = ['vaultRebalances', 'vaultDeposits', 'vaultWithdraws'];
  if (graphUrls[chainId]?.[dex]?.supportsCollectFees) {
    fields.push('vaultCollectFees');
  }
  return fields;
}

// Only getVaultMetrics uses post-transfer state. Keep this projection out of the
// public barrel and separate from the full event cache used by readMetricEvents.
export default function readMetricStates(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  signal?: AbortSignal,
): Promise<EventBundleSnapshot<MetricStateRows>> {
  return readEventBundle<MetricStateRows>(
    `metric-states-${chainId}-${dex}-${vaultAddress}`,
    vaultAddress,
    chainId,
    dex,
    undefined,
    signal,
    metricFields(chainId, dex),
    'events',
    'post-state',
  );
}

export function readMetricEvents(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  signal?: AbortSignal,
): Promise<EventBundleSnapshot<MetricEventsRows>> {
  return readEventBundle<MetricEventsRows>(
    `metric-events-${chainId}-${dex}-${vaultAddress}`,
    vaultAddress,
    chainId,
    dex,
    undefined,
    signal,
    metricFields(chainId, dex),
    'events',
  );
}

// eslint-disable-next-line no-underscore-dangle
export async function _getRebalances(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: false,
  signal?: AbortSignal,
): Promise<Fees[]>;
export async function _getRebalances(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days: number | undefined,
  withSource: true,
  signal?: AbortSignal,
): Promise<IndexedEventsResult<Fees>>;
export async function _getRebalances(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: boolean,
  signal?: AbortSignal,
): Promise<Fees[] | IndexedEventsResult<Fees>> {
  const key = `rebalances-${chainId}-${dex}-${vaultAddress}-${days}`;
  return readEventPages<Fees>(
    key,
    vaultAddress,
    chainId,
    dex,
    days,
    withSource,
    signal,
    'vaultRebalances',
    'rebalances',
  );
}

// eslint-disable-next-line no-underscore-dangle
export async function _getFeesCollectedEvents(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: false,
  signal?: AbortSignal,
): Promise<Fees[]>;
export async function _getFeesCollectedEvents(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days: number | undefined,
  withSource: true,
  signal?: AbortSignal,
): Promise<IndexedEventsResult<Fees>>;
export async function _getFeesCollectedEvents(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: boolean,
  signal?: AbortSignal,
): Promise<Fees[] | IndexedEventsResult<Fees>> {
  const key = `fees-${chainId}-${dex}-${vaultAddress}-${days}`;
  return readEventPages<Fees>(
    key,
    vaultAddress,
    chainId,
    dex,
    days,
    withSource,
    signal,
    'vaultCollectFees',
    'collected fees',
    Boolean(graphUrls[chainId]?.[dex]?.supportsCollectFees),
  );
}

// eslint-disable-next-line no-underscore-dangle
export async function _getDeposits(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: false,
  signal?: AbortSignal,
): Promise<VaultTransactionEvent[]>;
export async function _getDeposits(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days: number | undefined,
  withSource: true,
  signal?: AbortSignal,
): Promise<IndexedEventsResult<VaultTransactionEvent>>;
export async function _getDeposits(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: boolean,
  signal?: AbortSignal,
): Promise<VaultTransactionEvent[] | IndexedEventsResult<VaultTransactionEvent>> {
  const key = `deposits-${chainId}-${dex}-${vaultAddress}-${days}`;
  return readEventPages<VaultTransactionEvent>(
    key,
    vaultAddress,
    chainId,
    dex,
    days,
    withSource,
    signal,
    'vaultDeposits',
    'deposits',
  );
}

// eslint-disable-next-line no-underscore-dangle
export async function _getWithdraws(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: false,
  signal?: AbortSignal,
): Promise<VaultTransactionEvent[]>;
export async function _getWithdraws(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days: number | undefined,
  withSource: true,
  signal?: AbortSignal,
): Promise<IndexedEventsResult<VaultTransactionEvent>>;
export async function _getWithdraws(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
  withSource?: boolean,
  signal?: AbortSignal,
): Promise<VaultTransactionEvent[] | IndexedEventsResult<VaultTransactionEvent>> {
  const key = `withdraws-${chainId}-${dex}-${vaultAddress}-${days}`;
  return readEventPages<VaultTransactionEvent>(
    key,
    vaultAddress,
    chainId,
    dex,
    days,
    withSource,
    signal,
    'vaultWithdraws',
    'withdraws',
  );
}

// eslint-disable-next-line no-underscore-dangle
export async function _getAllVaultEvents(
  vaultAddress: string,
  chainId: SupportedChainId,
  dex: SupportedDex,
  days?: number,
): Promise<VaultState[]> {
  const key = `allEvents-${chainId}-${dex}-${vaultAddress}-${days}`;
  const cachedData = cache.get(key);
  if (cachedData) {
    return cachedData as VaultState[];
  }

  const ttl = TTL_2M;
  const allEvents = await _getAllEvents(vaultAddress, chainId, dex, days);
  const result = allEvents.sort(
    (a, b) => Number(b.createdAtTimestamp) - Number(a.createdAtTimestamp), // recent events first
  );
  cache.set(key, result, ttl);

  return result;
}

export function getVaultStateAt(vaultEvents: VaultState[], daysAgo: number): VaultState | null {
  // Public callers may supply unsorted or sparse arrays. Keep the first match in input order.
  const cutoff = Date.now() - daysToMilliseconds(daysAgo);
  return vaultEvents.find((e) => e && Number(e.createdAtTimestamp) * 1000 <= cutoff) ?? null;
}
