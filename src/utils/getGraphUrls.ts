import { graphUrls } from '../graphql/constants';
import { SupportedChainId, SupportedDex } from '../types';

// eslint-disable-next-line import/prefer-default-export
export function getGraphUrls(
  chainId: SupportedChainId,
  dex: SupportedDex,
  isGraphRequired?: boolean,
): {
  url: string;
  publishedUrl: string | undefined;
  version: number;
  publishedVersion: number;
  isAmplifiHosted: boolean;
} {
  const dexConfig = graphUrls[chainId]?.[dex];

  if (!dexConfig?.url) throw new Error(`Unsupported DEX ${dex} on chain ${chainId}`);
  const { url, version = 1, publishedVersion = version, isAmplifiHosted = false } = dexConfig;

  let publishedUrl: string | undefined;

  if (dexConfig.publishedUrl !== 'none') {
    const key = isAmplifiHosted ? process.env.AMPLIFI_SUBGRAPH_API_KEY : process.env.SUBGRAPH_API_KEY;

    if (key) publishedUrl = isAmplifiHosted ? dexConfig.publishedUrl : dexConfig.publishedUrl.replace('[api-key]', key);
  }

  if (url === 'none' && !publishedUrl && isGraphRequired) {
    throw new Error(`Function not available for DEX ${dex} on chain ${chainId}`);
  }

  return { url, publishedUrl, version, publishedVersion, isAmplifiHosted };
}
