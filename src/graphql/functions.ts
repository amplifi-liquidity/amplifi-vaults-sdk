/* eslint-disable camelcase */
/* eslint-disable import/no-cycle */
/* eslint-disable no-underscore-dangle */
// eslint-disable-next-line import/no-unresolved
import { ClientError, request } from 'graphql-request';
import {
  CollectFeesQueryData,
  FeeAprQueryResponse,
  RebalancesQueryData,
  VaultDepositsQueryData,
  VaultWithdrawsQueryData,
} from '../types/vaultQueryData';
import { feeAprQuery, extendedFeeAprQuery } from './queries';

function getAmplifiHeaders(): Record<string, string> {
  const apiKey = process.env.AMPLIFI_SUBGRAPH_API_KEY;
  return apiKey ? { 'x-api-key': apiKey } : {};
}

// Without a deadline a subgraph that accepts the connection but never answers is only cut off
// by the socket default (~5 min), which stalls batch jobs. Override with SUBGRAPH_REQUEST_TIMEOUT_MS.
export const DEFAULT_SUBGRAPH_REQUEST_TIMEOUT_MS = 20_000;

function subgraphRequestTimeoutMs(): number {
  const configured = Number(process.env.SUBGRAPH_REQUEST_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_SUBGRAPH_REQUEST_TIMEOUT_MS;
}

// Env secrets shorter than this are treated as placeholders: splitting on them would garble messages.
const MIN_REDACTABLE_SECRET_LENGTH = 8;

// Gateway URLs carry the API key in the path (gateway.thegraph.com/api/<key>/subgraphs/...) and
// node-fetch puts the full URL in network error messages, so scrub keys before errors reach logs.
// URL userinfo (https://user:pass@host) is stripped as well.
function redactSubgraphCredentials(text: string): string {
  let redacted = text
    .replace(/(\b[a-z][a-z\d+.-]*:\/\/)[^/?#\s"'@]+@/gi, '$1[redacted]@')
    .replace(/(\/api\/)[^/?#\s"']+(?=\/(?:subgraphs|deployments)\b)/g, '$1[redacted]')
    .replace(/([?&](?:api[-_]?key|key|token|access_token)=)[^&#\s"'\\]+/gi, '$1[redacted]');
  [process.env.SUBGRAPH_API_KEY, process.env.AMPLIFI_SUBGRAPH_API_KEY].forEach((value) => {
    const secret = value?.trim();
    if (secret && secret.length >= MIN_REDACTABLE_SECRET_LENGTH) redacted = redacted.split(secret).join('[redacted]');
  });
  return redacted;
}

const abortSignalConstructor = AbortSignal as typeof AbortSignal & {
  any(signals: AbortSignal[]): AbortSignal;
};

export async function graphqlRequest<TResult, TVariables extends Record<string, unknown> = Record<string, unknown>>(
  url: string,
  query: string,
  variables?: TVariables,
  isAmplifiHosted?: boolean,
  requestTimeoutMs?: number,
  signal?: AbortSignal,
): Promise<TResult> {
  if (signal) signal.throwIfAborted();
  // Published-only deployments have no public route to retry after a failed request.
  if (url === 'none') throw new Error('No subgraph endpoint configured');
  const headers = isAmplifiHosted ? getAmplifiHeaders() : undefined;
  try {
    const timeout = AbortSignal.timeout(
      Math.min(subgraphRequestTimeoutMs(), requestTimeoutMs ?? Number.POSITIVE_INFINITY),
    );
    const result = await request<TResult>({
      url,
      document: query,
      variables,
      requestHeaders: headers,
      signal: signal ? abortSignalConstructor.any([signal, timeout]) : timeout,
    });
    if (signal) signal.throwIfAborted();
    return result;
  } catch (error) {
    try {
      // Scrub in place so the error keeps its type and fields (ClientError.response, FetchError.code).
      // Only write when something changed: some errors (DOMException) expose message as a getter.
      if (error instanceof Error) {
        const message = redactSubgraphCredentials(error.message);
        if (message !== error.message) error.message = message;
        const stack = error.stack && redactSubgraphCredentials(error.stack);
        if (stack !== error.stack) error.stack = stack;
      }
      if (error instanceof ClientError) {
        // Headers are not JSON-serializable, but console.error still inspects their values.
        const responseHeaders = error.response.headers as Headers | undefined;
        if (responseHeaders) {
          responseHeaders.forEach((value, name) => {
            const redacted = redactSubgraphCredentials(value);
            if (redacted !== value) responseHeaders.set(name, redacted);
          });
        }
        const redactString = (_key: string, value: unknown) =>
          typeof value === 'string' ? redactSubgraphCredentials(value) : value;
        error.response = {
          ...JSON.parse(JSON.stringify(error.response, redactString)),
          headers: responseHeaders,
        };
        // Clone before sanitizing: the error's variables still belong to the caller.
        error.request = JSON.parse(JSON.stringify(error.request, redactString));
      }
    } catch {
      // Never fall back to the unredacted original, or to a redaction error that may quote it.
      throw new Error('Subgraph request failed (details redacted)');
    }
    throw error;
  }
}

export async function sendAllEventsQueryRequest(
  url: string,
  vaultAddress: string,
  createdAtTimestamp_gt: string,
  query: string,
  isAmplifiHosted?: boolean,
): Promise<any> {
  return graphqlRequest<any, { vaultAddress: string; createdAtTimestamp_gt: string }>(
    url,
    query,
    { vaultAddress, createdAtTimestamp_gt },
    isAmplifiHosted,
  ).then((result) => result);
}

export type VaultEventField = 'vaultRebalances' | 'vaultCollectFees' | 'vaultDeposits' | 'vaultWithdraws';

export interface EventPageFilter {
  vault: string;
  createdAtTimestamp_gt: string;
  id_gt?: string;
}

export interface EventPagePin {
  hash: string;
  deployment: string;
}

export interface IndexedEventRow {
  id: string;
  vault: string;
  createdAtTimestamp: string;
  totalAmount0: string;
  totalAmount1: string;
  totalSupply: string;
  sqrtPrice: string;
  feeAmount0?: string;
  feeAmount1?: string;
  totalAmount0BeforeEvent?: string;
  totalAmount1BeforeEvent?: string;
}

export interface IndexedEventPage {
  rows: Partial<Record<VaultEventField, IndexedEventRow[]>>;
  sourceTimestamp: number | null;
  pin: EventPagePin | null;
}

interface GraphQLErrorLike {
  message?: unknown;
  path?: unknown;
  extensions?: { code?: unknown };
}

interface GraphQLClientErrorLike {
  response?: {
    status?: unknown;
    errors?: unknown;
  };
}

interface IndexedMeta {
  deployment?: unknown;
  block?: {
    timestamp?: unknown;
    hash?: unknown;
  } | null;
}

// Graph Node versions differ in the metadata they expose. Only metadata-only
// errors may retry a data query. A pinned continuation must always prove its identity.
function metadataFailure(error: unknown): boolean {
  const { status, errors } = (error as GraphQLClientErrorLike | null | undefined)?.response ?? {};
  if ((status !== 200 && status !== 400) || !Array.isArray(errors) || !errors.length) {
    return false;
  }
  return errors.every((e: GraphQLErrorLike) => {
    if (
      !e ||
      /^(UNAUTHENTICATED|UNAUTHORIZED|FORBIDDEN|ACCESS_DENIED|PERMISSION_DENIED)$/i.test(
        String(e.extensions?.code ?? ''),
      )
    ) {
      return false;
    }
    if (e.path != null) {
      return status === 200 && Array.isArray(e.path) && e.path[0] === '_meta';
    }
    const unsupported =
      /Cannot query field "(?:timestamp|hash)" on type "_Block_"|Type "_Block_" has no field "(?:timestamp|hash)"|Cannot query field "deployment" on type "_Meta_"|Type "_Meta_" has no field "deployment"|Cannot query field "_meta" on type "Query"|Type "Query" has no field "_meta"/i;
    return unsupported.test(String(e.message).replace(/['`]/g, '"'));
  });
}

async function indexedQuery<TResult extends { _meta?: IndexedMeta | null }>(
  url: string,
  query: string,
  variables: Record<string, unknown>,
  hosted?: boolean,
  signal?: AbortSignal,
  eventPage = false,
): Promise<{ data: TResult; sourceTimestamp: number | null }> {
  const meta = variables.block ? '_meta(block: $block)' : '_meta';
  const selections = eventPage
    ? [`${meta} { deployment block { timestamp hash } }`, `${meta} { deployment block { hash } }`]
    : ['_meta { block { timestamp } }'];
  if (!variables.block) {
    selections.push('');
  }
  let data: TResult | undefined;
  for (let i = 0; i < selections.length; i += 1) {
    const document = selections[i] ? query.replace('{', `{ ${selections[i]}`) : query;
    try {
      // eslint-disable-next-line no-await-in-loop
      data = await graphqlRequest<TResult>(url, document, variables, hosted, undefined, signal);
      break;
    } catch (error) {
      if (signal) signal.throwIfAborted();
      if (i === selections.length - 1 || !metadataFailure(error)) {
        throw error;
      }
    }
  }
  const raw = data?._meta?.block?.timestamp;
  const seconds = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  const sourceTimestamp =
    typeof seconds === 'number' && Number.isSafeInteger(seconds) && seconds > 0 && seconds <= Date.now() / 1000
      ? seconds
      : null;
  return { data: data as TResult, sourceTimestamp };
}

export function oldestSourceTimestamp(timestamps: (number | null)[]): number | null {
  if (!timestamps.length || timestamps.some((value) => value == null)) {
    return null;
  }
  return (timestamps as number[]).reduce((oldest, value) => Math.min(oldest, value));
}

function isUnsignedInteger(value: unknown): boolean {
  return typeof value === 'string'
    ? /^\d+$/.test(value)
    : typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

const eventTypes: Record<VaultEventField, string> = {
  vaultRebalances: 'VaultRebalance',
  vaultCollectFees: 'VaultCollectFee',
  vaultDeposits: 'VaultDeposit',
  vaultWithdraws: 'VaultWithdraw',
};

const balanceFields = ['totalAmount0', 'totalAmount1', 'totalSupply', 'sqrtPrice'] as const;
const feeFields = [...balanceFields, 'feeAmount0', 'feeAmount1'] as const;
const transferFields = [...balanceFields, 'totalAmount0BeforeEvent', 'totalAmount1BeforeEvent'] as const;

export type TransferProjection = 'full' | 'post-state';

function validateEventRows(
  rows: unknown,
  field: VaultEventField,
  where: EventPageFilter,
  fields: readonly string[],
  maxTimestamp: number,
): asserts rows is IndexedEventRow[] {
  if (!Array.isArray(rows)) {
    throw new Error(`Missing event page: ${field}`);
  }
  if (!isUnsignedInteger(where.createdAtTimestamp_gt) || !Number.isSafeInteger(Number(where.createdAtTimestamp_gt))) {
    throw new Error(`Invalid event filter: ${field}`);
  }
  const minTimestamp = Number(where.createdAtTimestamp_gt);
  const vaultAddress = where.vault.toLowerCase();
  let previousId = where.id_gt;
  rows.forEach((row) => {
    const eventTimestamp =
      row && typeof row === 'object' && isUnsignedInteger((row as Record<string, unknown>).createdAtTimestamp)
        ? Number((row as Record<string, unknown>).createdAtTimestamp)
        : Number.NaN;
    // A bad or out-of-window event time would silently skew trailing windows.
    // A repeated or unordered ID could double-count events or skip the rest of a page.
    if (
      !row ||
      typeof row !== 'object' ||
      typeof row.vault !== 'string' ||
      row.vault.toLowerCase() !== vaultAddress ||
      typeof row.id !== 'string' ||
      !row.id ||
      (previousId !== undefined && row.id <= previousId) ||
      !Number.isSafeInteger(eventTimestamp) ||
      eventTimestamp <= minTimestamp ||
      eventTimestamp > maxTimestamp ||
      !fields.every((name) => isUnsignedInteger((row as Record<string, unknown>)[name]))
    ) {
      throw new Error(`Invalid event row: ${field}`);
    }
    previousId = row.id;
  });
}

// Collection names come exclusively from the SDK's eventTypes map. Cursor,
// vault address and block hash are passed as GraphQL variables.
export async function readIndexedEventPage(
  url: string,
  filters: Partial<Record<VaultEventField, EventPageFilter>>,
  hosted?: boolean,
  signal?: AbortSignal,
  expected?: EventPagePin | null,
  transfers: TransferProjection = 'full',
): Promise<IndexedEventPage> {
  const variables: Record<string, unknown> = {};
  const declarations: string[] = [];
  const selections: string[] = [];
  const fieldLists: Partial<Record<VaultEventField, readonly string[]>> = {};
  const blockArg = expected ? ', block: $block' : '';
  if (expected) {
    variables.block = { hash: expected.hash };
    declarations.push('$block: Block_height!');
  }
  const transferAmounts = transfers === 'post-state' ? balanceFields : transferFields;
  (Object.entries(filters) as [VaultEventField, EventPageFilter][]).forEach(([field, filter]) => {
    const fields = field === 'vaultRebalances' || field === 'vaultCollectFees' ? feeFields : transferAmounts;
    variables[field] = filter;
    fieldLists[field] = fields;
    declarations.push(`$${field}: ${eventTypes[field]}_filter!`);
    selections.push(
      `${field}(first: 1000, where: $${field}, orderBy: id, orderDirection: asc${blockArg}) { id vault createdAtTimestamp ${fields.join(
        ' ',
      )} }`,
    );
  });
  const query = `query (${declarations.join(', ')}) { ${selections.join(' ')} }`;
  const { data, sourceTimestamp } = await indexedQuery<Record<string, unknown> & { _meta?: IndexedMeta | null }>(
    url,
    query,
    variables,
    hosted,
    signal,
    true,
  );
  const hash = data?._meta?.block?.hash;
  const deployment = data?._meta?.deployment;
  const pin: EventPagePin | null =
    typeof hash === 'string' && /^0x[0-9a-f]{64}$/i.test(hash) && typeof deployment === 'string' && deployment.length
      ? { hash: hash.toLowerCase(), deployment }
      : null;
  if (expected && (expected.hash !== pin?.hash || expected.deployment !== pin?.deployment)) {
    throw new Error('Vault event snapshot changed');
  }
  const maxTimestamp = sourceTimestamp ?? Math.floor(Date.now() / 1000);
  const rows: Partial<Record<VaultEventField, IndexedEventRow[]>> = {};
  (Object.entries(filters) as [VaultEventField, EventPageFilter][]).forEach(([field, where]) => {
    const fieldRows = data?.[field];
    validateEventRows(fieldRows, field, where, fieldLists[field]!, maxTimestamp);
    if (fieldRows.length > 1000 || (fieldRows.length === 1000 && !pin)) {
      throw new Error('Unverifiable vault event continuation');
    }
    rows[field] = fieldRows;
  });
  return { rows, sourceTimestamp, pin };
}

export async function sendRebalancesQueryRequest(
  url: string,
  vaultAddress: string,
  createdAtTimestamp_gt: string,
  query: string,
  isAmplifiHosted?: boolean,
): Promise<RebalancesQueryData['vaultRebalances']> {
  return graphqlRequest<RebalancesQueryData, { vaultAddress: string; createdAtTimestamp_gt: string }>(
    url,
    query,
    { vaultAddress, createdAtTimestamp_gt },
    isAmplifiHosted,
  ).then(({ vaultRebalances }) => vaultRebalances);
}

export async function sendCollectFeesQueryRequest(
  url: string,
  vaultAddress: string,
  createdAtTimestamp_gt: string,
  query: string,
  isAmplifiHosted?: boolean,
): Promise<CollectFeesQueryData['vaultCollectFees']> {
  return graphqlRequest<CollectFeesQueryData, { vaultAddress: string; createdAtTimestamp_gt: string }>(
    url,
    query,
    { vaultAddress, createdAtTimestamp_gt },
    isAmplifiHosted,
  ).then(({ vaultCollectFees }) => vaultCollectFees);
}

export async function sendDepositsQueryRequest(
  url: string,
  vaultAddress: string,
  createdAtTimestamp_gt: string,
  query: string,
  isAmplifiHosted?: boolean,
): Promise<VaultDepositsQueryData['vaultDeposits']> {
  return graphqlRequest<VaultDepositsQueryData, { vaultAddress: string; createdAtTimestamp_gt: string }>(
    url,
    query,
    { vaultAddress, createdAtTimestamp_gt },
    isAmplifiHosted,
  ).then(({ vaultDeposits }) => vaultDeposits);
}

export async function sendWithdrawsQueryRequest(
  url: string,
  vaultAddress: string,
  createdAtTimestamp_gt: string,
  query: string,
  isAmplifiHosted?: boolean,
): Promise<VaultWithdrawsQueryData['vaultWithdraws']> {
  return graphqlRequest<VaultWithdrawsQueryData, { vaultAddress: string; createdAtTimestamp_gt: string }>(
    url,
    query,
    { vaultAddress, createdAtTimestamp_gt },
    isAmplifiHosted,
  ).then(({ vaultWithdraws }) => vaultWithdraws);
}

export async function sendFeeAprQueryRequest(
  url: string,
  vaultAddress: string,
  extended?: boolean,
  isAmplifiHosted?: boolean,
  signal?: AbortSignal,
): Promise<FeeAprQueryResponse & { sourceTimestamp: number | null }> {
  const query = extended ? extendedFeeAprQuery : feeAprQuery;
  const { data, sourceTimestamp } = await indexedQuery<FeeAprQueryResponse & { _meta?: IndexedMeta | null }>(
    url,
    query,
    { vaultAddress: vaultAddress.toLowerCase() },
    isAmplifiHosted,
    signal,
  );
  return { ...data, sourceTimestamp };
}
