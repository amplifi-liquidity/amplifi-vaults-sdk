/* eslint-disable import/prefer-default-export */
import { SupportedDex, SupportedChainId } from '../types';

type PartialRecord<K extends keyof any, T> = {
  [P in K]?: T;
};
type GraphQL = {
  url: string;
  publishedUrl: string;
  supportsCollectFees: boolean;
  version?: number; // version 2 uses token0/1 instead of tokenA/B, supports vault fee APRs
  publishedVersion?: number; // overrides schema version for publishedUrl when primary and fallback differ
  supportsExtendedFeeAprs?: boolean;
  isAmplifiHosted?: boolean;
};
type dexGraph = PartialRecord<SupportedDex, GraphQL>;

// 'none' disables only that route. A deployment can still be available through its published endpoint.
export const graphUrls: Record<SupportedChainId, dexGraph> = {
  [SupportedChainId.arbitrum]: {
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/EHrAjHvipRZ6oUpdxjMMQmmtTBGEgTeLfAbcGmwDP5MS',
      supportsCollectFees: false,
    },
    [SupportedDex.Pancakeswap]: {
      url: 'https://api.studio.thegraph.com/query/88584/arbitrum-v1-pancakeswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/5LbeEUUQSCgL9H4H1YqF6ef71z2BFnEYdkJF7ETPby6H',
      supportsCollectFees: true,
    },
    [SupportedDex.Ramses]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/GUje3ta3bDgpyT5pUzhpuxZJetRMhYHSuBdbLC6aKh7u',
      supportsCollectFees: false,
    },
    [SupportedDex.Sushiswap]: {
      url: 'https://api.studio.thegraph.com/query/88584/arbitrum-v1-sushiswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/9LLNtWuxZC8CJ8VKNXFonZTfCZ2dkNFQ75WfAjjG5tWu',
      supportsCollectFees: false,
    },
  },
  [SupportedChainId.arthera]: {
    [SupportedDex.Thirdfy]: {
      url: 'https://subgraph.arthera.net/subgraphs/name/ichifarm/thirdfy',
      publishedUrl: 'https://subgraph.arthera.net/subgraphs/name/ichifarm/thirdfy',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.arthera_testnet]: {
    [SupportedDex.Thirdfy]: {
      url: 'https://subgraph-test.arthera.net/subgraphs/name/ichifarm/thirdfy',
      publishedUrl: 'https://subgraph-test.arthera.net/subgraphs/name/ichifarm/thirdfy',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.mainnet]: {
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/rsoxiRb9Ps8nd7FheU2QGeWVhTALCQjUZeUv8pS93gt',
      supportsCollectFees: false,
    },
    [SupportedDex.Blueprint]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/DZ7m2Dr1ZVkeQMgi1LDLwKSCvscEUteGSKbAmcspF68G',
      supportsCollectFees: false,
    },
    [SupportedDex.Pancakeswap]: {
      url: 'https://api.studio.thegraph.com/query/88584/mainnet-v1-pancakeswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/GtYgZPoaEtbiajpAEZCGk9Z6MGHFmXeNyvnG5voF5AuS',
      supportsCollectFees: true,
    },
    [SupportedDex.UniswapNew]: {
      url: 'https://api.studio.thegraph.com/query/88584/ethereum-v-2-uniswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/HRMM3vQ8wxgNzbHcYQxesZ1dp9tQUW5YQSC8H9iC6A6r',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.polygon]: {
    [SupportedDex.UniswapNew]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/9x1nQRYUBpBjr8V4TKAKBKDxoeVuijYYA8PNhkTFECkY',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/6WH2uyXvDZByPEBQ46mieAgvyS9ELiuGXfffyGKbw1Qf',
      supportsCollectFees: false,
    },
    [SupportedDex.Retro]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/5WyaMUnnbvGWkzpGyWNETNhgPgohtmV8wFn7Bn7akcUj',
      supportsCollectFees: false,
    },
    [SupportedDex.Quickswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/CbYdVpAtj6bU1jcb7FcEWn2ydLdVNhwRy1c7C2XGrNa9',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.base]: {
    [SupportedDex.Aerodrome]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/nZnftbmERiB2tY6t2ika7kP9srTcKnYFEnqG3RKa38r',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.AerodromeV2]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/6FbCkQmWjtemPMkuxCtAE4btLBLLyxhh5zWnjUFi5Acf',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Aux]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/6VPXnjNNHVD4pF42txnerqA8zjarFcLFcT6hjmLKurX4',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Equalizer]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/FeWJod9KKVkeRrC7MB54cJNu9qYhoyNzDYPa8D62U2AS',
      supportsCollectFees: true,
    },
    [SupportedDex.Equalizer2Thick]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/45JgzDREhiqSh1RXnJNzgPA7byxQWD8TpUHu4GuHYsdx',
      supportsCollectFees: true,
    },
    [SupportedDex.Henjin]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/BBF1RTBGjEhMzoHg7WV4HYKj3rXxE6BZJGYe4n6BgkMv',
      supportsCollectFees: true,
    },
    [SupportedDex.Hydrex]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/AusreZtgQFkkCDsvGZ6uLZxxCD3KwcpCjrE2sK3ZkW1J',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Kim]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/BWxqY53LHYaYVCHiAjv8mHNPWL3HKaNbZoXt48CnthCw',
      supportsCollectFees: true,
    },
    [SupportedDex.Pancakeswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/AWny6b9W1v63MPFqeCSFQJt5dMP7xX1nzSCJd2zh8Dgd',
      supportsCollectFees: true,
    },
    [SupportedDex.Quickswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/EJLBiJxWkpS4eNGErvpShfCzLnzhAv8GHFMe4kVTebY3',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Thirdfy]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/5hB9frAcP8qbdMof5qmhE7tXu8hdaT1BeA8HBtvKb3KG',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Trebleswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/AdkJodYmr7P6xa221cwdhPBT3xZF3g7FftcrbRV4y75u',
      supportsCollectFees: true,
    },
    [SupportedDex.TrebleswapV2]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/E5F7onPEQgaXnASENVZEoaaAhMxaktzBj9rih4msXNAT',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/EzLMDy8YSDAVw4HJEt7i6Zmo8TsU2bzVYZ1emPKWqTbM',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.base_sepolia]: {
    [SupportedDex.Hydrex]: {
      url: 'https://api.studio.thegraph.com/query/88584/base-sepolia-v-2-hydrex/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/BMMasWpeHafiTQQsG7TC871zzUMLH7LPTrN5aYmAod1o',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Thirdfy]: {
      url: 'https://api.studio.thegraph.com/query/88584/base-sepolia-v2-thirdfy/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/9JrFqJq9MjKR2wibqcvpB98BywRqNuwgencrYGKBsqBD',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.berachain]: {
    [SupportedDex.Kodiak]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/berachain-v2-kodiak',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
    [SupportedDex.Wasabee]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/berachain-v2-wasabee',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.berachain_bartio]: {
    [SupportedDex.Honeypot]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
    [SupportedDex.Kodiak]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.blast]: {},
  [SupportedChainId.blast_sepolia_testnet]: {},
  [SupportedChainId.botanix]: {
    [SupportedDex.Bitzy]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/JCJdoEihvoziMjpMHs9eyMnaBmXijWoeuq73zoy8tNJN',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.bsc]: {
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/A5d7JgbjDdfD2iSgArqdBUQubFEWHG264vCZuqWBiJDU',
      supportsCollectFees: false,
    },
    [SupportedDex.Pancakeswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/zGTwSohEE3tmbnoUSdm5PRTFVscBUPDGgpz2VHvN1vG',
      supportsCollectFees: false,
      version: 2,
    },
    [SupportedDex.Thena]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/6x5DWy8Tnber9jND8qbxjtCtus11tkkjd6r2qJphoLvf',
      supportsCollectFees: true,
    },
    [SupportedDex.ThenaV3Fees]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/CUDHBLjeeqpprHGZeesTi9kxtjsZTQnJrvuT4Sm8nyx5',
      supportsCollectFees: true,
    },
    [SupportedDex.ThenaV3Rewards]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/hsjGcogPgNcYYmdXnZNedrbotTsFxSSn8Sso9FUWc25',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.ThenaV4Rewards]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/oQ2dLgNeZYJcn8gqViDRrEm9r4vkXwbWgZaeUKqYw8h',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.ThenaV5Rewards]: {
      url: 'none',
      publishedUrl:
        'https://gateway.thegraph.com/api/[api-key]/deployments/id/QmWsA7KFwjLrta49t6qbqguUsPCYmMCiEiYVBj1zyDmcUT',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.PancakeswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/BU8LugjaaUYwV1gRTiNExM7US6DTPjiaPovnmFFhzyN4',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.celo]: {
    [SupportedDex.Ubeswap]: {
      url: 'https://api.studio.thegraph.com/query/88584/celo-v1-ubeswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/8N5VoyCYnFxFVLiMgNWXR9dMtcRrTRC1DjHwNeq5DzNY',
      supportsCollectFees: true,
    },
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/7dD1q2C5qCXmQpGCgnUsHmFaufD9c9qfppNoeEjEfkLm',
      supportsCollectFees: true,
    },
    [SupportedDex.UniswapNew]: {
      url: 'https://api.studio.thegraph.com/query/88584/celo-v-1-2/version/latest',
      publishedUrl:
        'https://gateway.thegraph.com/api/[api-key]/deployments/id/QmPwspVsTuhRkLBmsV4d95WuD5WFpWCFgTncvgbNT9KNYa',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Velodrome]: {
      url: 'https://api.studio.thegraph.com/query/88584/celo-v-3-velodrome/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/B5bAxkSXt1oXaDJgTdP3UqigxcwgXjeBY51eo9WMmija',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Aux]: {
      url: 'https://api.studio.thegraph.com/query/88584/celo-v-2-aux-uniswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/71RfxYwsAgGPWb17iBDJJoS1e2Vd8whkduhwPkRNZMCp',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.citrea]: {
    [SupportedDex.Satsuma]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/citrea-v2-satsuma',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.citrea_testnet]: {
    [SupportedDex.Satsuma]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.cronos]: {
    [SupportedDex.VVS]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/2q9731g9mpWPpzNDXuSDZ7o92sxHzBs8Nqq4EUHLoQqc',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.eon]: {
    [SupportedDex.Ascent]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: false,
    },
  },
  [SupportedChainId.evmos]: {
    [SupportedDex.Forge]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: false,
    },
  },
  [SupportedChainId.fantom]: {
    [SupportedDex.Equalizer]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/sB5joTEeHxm7ab61PTbGsrqMpkdsFeMdiwjsURXWXcY',
      supportsCollectFees: true,
    },
    [SupportedDex.SpiritSwap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/62EgsMcsvnSR2vUbS2c6u1Au3janYYtuKFhd3D2NkyMd',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.flare]: {
    [SupportedDex.SparkDex]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/ichi-org/flare-v2-sparkdex/gn',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/flare-v2-sparkdex',
      supportsCollectFees: true,
      publishedVersion: 2,
      isAmplifiHosted: true,
    },
    [SupportedDex.SparkDexV1]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
    [SupportedDex.SparkDexV4]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/flare-v4-sparkdex/gn',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/flare-v4-sparkdex',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.flow]: {
    [SupportedDex.FlowSwap]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/flow-v2-flowswap',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
    [SupportedDex.KittyPunch]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/flow-v2-kittypunch',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
    [SupportedDex.Aux]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/flow-v2-aux',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.fuse]: {
    [SupportedDex.Voltage]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/3vPXgLUrHhG6tRs6YoT7656UQXSa2dN6breZt9P8TfsQ',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.haven1]: {
    [SupportedDex.hSwap]: {
      url: 'https://api.haven1.0xgraph.xyz/api/public/4ba4443d-fa4a-4ec0-be0d-ba1a189c2277/subgraphs/haven1-v2-ichi-hswap/v0.0.1/gn',
      publishedUrl:
        'https://api.haven1.0xgraph.xyz/api/public/4ba4443d-fa4a-4ec0-be0d-ba1a189c2277/subgraphs/haven1-v2-ichi-hswap/v0.0.1/gn',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.haven1_devnet]: {
    [SupportedDex.hSwap]: {
      url: 'https://api.haven1.0xgraph.xyz/api/public/4ba4443d-fa4a-4ec0-be0d-ba1a189c2277/subgraphs/ichi-staging-v2/v0.0.1/gn',
      publishedUrl:
        'https://api.haven1.0xgraph.xyz/api/public/4ba4443d-fa4a-4ec0-be0d-ba1a189c2277/subgraphs/ichi-staging-v2/v0.0.1/gn',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.hedera]: {
    [SupportedDex.SaucerSwapV2]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v2-saucerswap-1.2/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v2-saucerswap-1.2/gn',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.BonzoV2]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v2-bonzo-1.2/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v2-bonzo-1.2/gn',
      supportsCollectFees: true,
      version: 2,
      supportsExtendedFeeAprs: true,
    },
    [SupportedDex.AuxV2]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.SaucerSwap]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v1-saucerswap/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v1-saucerswap/gn',
      supportsCollectFees: true,
    },
    [SupportedDex.Bonzo]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v2-bonzo/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hedera-v2-bonzo/gn',
      supportsCollectFees: true,
      version: 2,
      supportsExtendedFeeAprs: true,
    },
    [SupportedDex.Aux]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.hedera_testnet]: {
    [SupportedDex.SaucerSwap]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: false,
    },
  },
  [SupportedChainId.hemi]: {
    [SupportedDex.Sushiswap]: {
      url: 'https://api.studio.thegraph.com/query/88584/hemi-v-2-sushiswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/GhoXkgbWWpAMQ6C1sgJ7hQJt36ocDR31XxPb9RhjXgL2',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/6vgG6d1icWJ8xYonLW5iZTSgJMMSMsGuuk5F137ksQVf',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.hyperevm]: {
    [SupportedDex.HyperSwap]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.Nest]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hyperevm-v2-nest/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/hyperevm-v2-nest/gn',
      supportsCollectFees: true,
      version: 2,
    },
    [SupportedDex.ProjectX]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.ink]: {
    [SupportedDex.Reservoir]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/ink-v1-reservoir',
      supportsCollectFees: true,
      isAmplifiHosted: true,
    },
    [SupportedDex.Velodrome]: {
      url: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/ink-v3-velodrome',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/ink-v3-velodrome',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.ink_sepolia]: {
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.katana]: {
    [SupportedDex.Sushiswap]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/katana-v2-sushiswap',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.kava]: {
    [SupportedDex.Kinetix]: {
      url: 'https://the-graph.kava.io/subgraphs/name/ichi-org/kava-v1-kinetix',
      publishedUrl: 'https://the-graph.kava.io/subgraphs/name/ichi-org/kava-v1-kinetix',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.linea]: {
    [SupportedDex.Linehub]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/T2KQrNBqn6Et7xEjDAhMrvb9aJBYnHqmQhimbauYW9E',
      supportsCollectFees: true,
    },
    [SupportedDex.Lynex]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/BXngwuUh7YYXg9QY2bFW5tqhuG2okNgczm1utfpEyCX9',
      supportsCollectFees: true,
    },
    [SupportedDex.Metavault]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/CVBmJy2wVp3NPZQRzwHjboNyfVKsp2jaQoXZbFx1rR2A',
      supportsCollectFees: true,
    },
    [SupportedDex.Nile]: {
      url: 'https://api.studio.thegraph.com/query/88584/linea-v1-nile/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/3vrWez6BeB5jnvzXh9Vs9rbUSWmSKNbwDTcnuHQTbehu',
      supportsCollectFees: true,
    },
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/3FDwqSf1ftVtvDiTZExGZut3TPJKVx74htgPL2cuWh7g',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.mantle]: {
    [SupportedDex.Agni]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
    [SupportedDex.Cleo]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
    [SupportedDex.Crust]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.megaeth]: {
    [SupportedDex.Kumbaya]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/megaeth-v2-kumbaya',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.mode]: {
    [SupportedDex.Kim]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.monad]: {
    [SupportedDex.Atlantis]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/monad-v2-atlantis/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/monad-v2-atlantis/gn',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.monad_testnet]: {
    [SupportedDex.Atlantis]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/rJu7xtaKTLrbvhgoqDNGYxULnFnHdMptq19gU8yRqkB',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.moonbeam]: {
    [SupportedDex.StellaSwap]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/moonbeam-v2-stellaswap',
      supportsCollectFees: true,
      version: 2,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.nibiru]: {
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.polygon_zkevm]: {
    [SupportedDex.Pancakeswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/6suvZcqmzNcrr6ewVwjeMtq2vNsZ6Z7pL3dVjWvDF96f',
      supportsCollectFees: true,
    },
    [SupportedDex.Quickswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/4LAUjmgShgrvFFv7W9zPRKKDqLeSHMp1BMtPeR7cfBHt',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.real]: {
    [SupportedDex.Pearl]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.robinhood]: {
    [SupportedDex.KittyPunch]: {
      url: 'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/robinhood-v2-kittypunch/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clynrq1h8gam301xx6vgngo9p/subgraphs/g2/robinhood-v2-kittypunch/gn',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.rootstock]: {
    [SupportedDex.UniswapV3]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/BAvYHGJeD743cE3eg3UXYmjuEjtz72CCJ94Vp1zbFHhY',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.scroll]: {
    [SupportedDex.Metavault]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/J9ftF7FnUTbLDxxTXza1ekix2w39dspgpiFiquRK1qL',
      supportsCollectFees: true,
    },
    [SupportedDex.UniswapV3]: {
      url: 'https://api.studio.thegraph.com/query/88584/scroll-v1/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/3LqDsCLFLTTkwSfoCNVuHufLBeWyogSb1fZYicPmjron',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.skale_europa]: {
    [SupportedDex.Sushiswap]: {
      url: 'https://elated-tan-skat-graph.skalenodes.com:8000/subgraphs/name/ichi-org/skale-europa-v1-sushiswap',
      publishedUrl:
        'https://elated-tan-skat-graph.skalenodes.com:8000/subgraphs/name/ichi-org/skale-europa-v1-sushiswap',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.sonic]: {
    [SupportedDex.Equalizer]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/nPdJMpi6vnGWYWwLXwkmtGe7qW6oUC28pmYPmWz2eY1',
      supportsCollectFees: true,
    },
    [SupportedDex.SwapX]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/Gw1DrPbd1pBNorCWEfyb9i8txJ962qYqqPtuyX6iEH8u',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.tac]: {
    [SupportedDex.Snap]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.taiko]: {
    [SupportedDex.Henjin]: {
      url: 'https://api.goldsky.com/api/public/project_clvwe2yydw1n701uh6yple20i/subgraphs/henjin-ichi/1.0.0/gn',
      publishedUrl:
        'https://api.goldsky.com/api/public/project_clvwe2yydw1n701uh6yple20i/subgraphs/henjin-ichi/1.0.0/gn',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.taiko_hekla]: {
    [SupportedDex.Henjin]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.unichain]: {
    [SupportedDex.Catex]: {
      url: 'https://api.studio.thegraph.com/query/88584/unichain-v-2-uniswap/version/latest',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/8fsJpbjBEzkwBUjsNbnA8tDd94NLSh6DvEUGhvFfNfho',
      supportsCollectFees: true,
      version: 2,
    },
  },
  [SupportedChainId.unreal]: {
    [SupportedDex.Pearl]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.x_layer_testnet]: {
    [SupportedDex.XSwap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/EsPs6Mz2akM2Hbqm66jTb4YrnW1cjHVDnoqcJV2Xvitt',
      supportsCollectFees: true,
    },
  },
  [SupportedChainId.zircuit]: {
    [SupportedDex.Ocelex]: {
      url: 'none',
      publishedUrl: 'https://graph-api.amplifiliquidity.com/subgraphs/name/amplifi/zircuit-v1-ocelex',
      supportsCollectFees: true,
      isAmplifiHosted: true,
    },
  },
  [SupportedChainId.zksync_era]: {
    [SupportedDex.Pancakeswap]: {
      url: 'none',
      publishedUrl:
        'https://gateway-arbitrum.network.thegraph.com/api/[api-key]/subgraphs/id/HRoLbVrr8T8zCbC769cMseTpHq9Ebnqv5fKaJKJ4qkYc',
      supportsCollectFees: true,
    },
    [SupportedDex.Velocore]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: false,
    },
  },
  [SupportedChainId.zksync_era_testnet]: {
    [SupportedDex.Velocore]: {
      url: 'none',
      publishedUrl: 'none',
      supportsCollectFees: true,
    },
  },
};
