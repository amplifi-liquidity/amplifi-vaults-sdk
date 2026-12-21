/* eslint-disable camelcase */
/* eslint-disable no-shadow */
import { Signer, JsonRpcProvider, Provider } from 'ethers';

export type SignerOrProvider = Signer | Provider | JsonRpcProvider;

export enum SupportedChainId {
  arbitrum = 42161,
  arthera = 10242,
  arthera_testnet = 10243,
  base = 8453,
  base_sepolia = 84532,
  berachain = 80094,
  berachain_bartio = 80084,
  /** @deprecated Blast retired. Kept for compatibility only. */
  blast = 81457,
  /** @deprecated Blast retired. Kept for compatibility only. */
  blast_sepolia_testnet = 168587773,
  botanix = 3637,
  bsc = 56,
  celo = 42220,
  citrea = 4114,
  citrea_testnet = 5115,
  cronos = 25,
  eon = 7332,
  evmos = 9001,
  fantom = 250,
  flare = 14,
  flow = 747,
  fuse = 122,
  haven1 = 8811,
  haven1_devnet = 8110,
  hedera = 295,
  hedera_testnet = 296,
  hemi = 43111,
  hyperevm = 999,
  ink = 57073,
  ink_sepolia = 763373,
  katana = 747474,
  kava = 2222,
  linea = 59144,
  mainnet = 1,
  mantle = 5000,
  megaeth = 4326,
  mode = 34443,
  monad = 143,
  monad_testnet = 10143,
  moonbeam = 1284,
  nibiru = 6900,
  polygon = 137,
  polygon_zkevm = 1101,
  real = 111188,
  robinhood = 4663,
  rootstock = 30,
  scroll = 534352,
  skale_europa = 2046399126,
  sonic = 146,
  tac = 239,
  taiko = 167000,
  taiko_hekla = 167009,
  unichain = 130,
  unreal = 18233,
  x_layer_testnet = 195,
  zircuit = 48900,
  zksync_era_testnet = 280,
  zksync_era = 324,
}

export enum SupportedDex {
  Aerodrome = 'Aerodrome',
  AerodromeV2 = 'AerodromeV2',
  Agni = 'Agni',
  Ascent = 'Ascent',
  Atlantis = 'Atlantis',
  Aux = 'Aux',
  AuxV2 = 'AuxV2',
  Bitzy = 'Bitzy',
  Blueprint = 'Blueprint',
  Bonzo = 'Bonzo',
  BonzoV2 = 'BonzoV2',
  Catex = 'Catex',
  Cleo = 'Cleo',
  Crust = 'Crust',
  Equalizer = 'Equalizer',
  Equalizer2Thick = 'Equalizer2Thick',
  Fenix = 'Fenix',
  FlowSwap = 'FlowSwap',
  Forge = 'Forge',
  Henjin = 'Henjin',
  Honeypot = 'Honeypot',
  hSwap = 'hSwap',
  Hydrex = 'Hydrex',
  HyperSwap = 'HyperSwap',
  Kim = 'Kim',
  Kinetix = 'Kinetix',
  Kumbaya = 'Kumbaya',
  KittyPunch = 'KittyPunch',
  Kodiak = 'Kodiak',
  Linehub = 'Linehub',
  Lynex = 'Lynex',
  Metavault = 'Metavault',
  Nest = 'Nest',
  Nile = 'Nile',
  Ocelex = 'Ocelex',
  Pancakeswap = 'PancakeSwap',
  PancakeswapV3 = 'PancakeSwapV3',
  Pearl = 'Pearl',
  ProjectX = 'ProjectX',
  Quickswap = 'QuickSwap',
  Ramses = 'Ramses',
  Reservoir = 'Reservoir',
  Retro = 'Retro',
  Satsuma = 'Satsuma',
  SaucerSwap = 'SaucerSwap',
  SaucerSwapV2 = 'SaucerSwapV2',
  Snap = 'Snap',
  SparkDex = 'SparkDex',
  SparkDexV1 = 'SparkDexV1',
  SparkDexV4 = 'SparkDexV4',
  SpiritSwap = 'SpiritSwap',
  StellaSwap = 'StellaSwap',
  Sushiswap = 'SushiSwap',
  SwapX = 'SwapX',
  Thena = 'Thena',
  ThenaV3Fees = 'ThenaV3Fees',
  ThenaV3Rewards = 'ThenaV3Rewards',
  ThenaV4Rewards = 'ThenaV4Rewards',
  ThenaV5Rewards = 'ThenaV5Rewards',
  Thirdfy = 'Thirdfy',
  Thruster = 'Thruster',
  Trebleswap = 'Trebleswap',
  TrebleswapV2 = 'TrebleswapV2',
  Ubeswap = 'Ubeswap',
  UniswapNew = 'Uniswap New',
  UniswapV3 = 'Uniswap V3',
  Velocore = 'Velocore',
  Velodrome = 'Velodrome',
  Voltage = 'Voltage',
  VVS = 'VVS',
  Wasabee = 'Wasabee',
  XSwap = 'XSwap',
}

export const ichiVaultDecimals = 18;

export type TotalAmountsBN = [bigint, bigint] & { total0: bigint; total1: bigint };
export type UserAmountsBN = [bigint, bigint] & { amount0: bigint; amount1: bigint };
export type TotalAmounts = [string, string] & { total0: string; total1: string };
export type UserAmounts = [string, string] & { amount0: string; amount1: string };

export type UserAmountsInVault = {
  vaultAddress: string;
  userAmounts: UserAmounts;
};

export type UserAmountsInVaultBN = {
  vaultAddress: string;
  userAmounts: UserAmountsBN;
};

export interface IchiVault {
  id: string;
  tokenA: string;
  tokenB: string;
  allowTokenA: boolean;
  allowTokenB: boolean;
  decimals0?: number;
  decimals1?: number;
  totalSupply?: string;
  holdersCount?: string;
  fee?: string;
  farmingContract?: string; // used for Velodrome vaults only
  rewardTokens?: {
    // used for Velodrome vaults only
    token: string;
    tokenDecimals: number;
  }[];
}

export interface VaultWithRewards {
  id: string;
  farmingContract: {
    id: string;
    rewardTokens: {
      token: string;
      tokenDecimals: number;
    }[];
  };
}

export type VaultShares = {
  vault: {
    id: string;
    tokenA: string;
    tokenB: string;
    farmingContract?: string;
  };
  vaultShareBalance: string;
  stakedVaultShareBalance?: string;
};
export type UserBalances = {
  vaultShares: VaultShares[];
};

export interface VaultState {
  totalAmount0: string;
  totalAmount1: string;
  createdAtTimestamp: string;
  vault: string;
  sqrtPrice: string;
  totalSupply: string;
}

export interface Fees extends VaultState {
  feeAmount0: string;
  feeAmount1: string;
  totalAmount0: string;
  totalAmount1: string;
  createdAtTimestamp: string;
  vault: string;
  sqrtPrice: string;
  totalSupply: string;
}

export interface VaultTransactionEvent extends VaultState {
  totalAmount0: string;
  totalAmount1: string;
  totalAmount0BeforeEvent: string;
  totalAmount1BeforeEvent: string;
  createdAtTimestamp: string;
  vault: string;
  sqrtPrice: string;
  totalSupply: string;
}

export type FeesInfo = {
  timePeriod: number;
  feeAmount0: string;
  feeAmount1: string;
  pctAPR: number;
};

export type DepositTokenRatio = {
  atTimestamp: string;
  percent: number;
};

export type AverageDepositTokenRatio = {
  timePeriod: number; // in days
  percent: number;
};

export type VaultApr = {
  timeInterval: number; // in days
  apr: number | null; // percent
};

export type FeeAprData = {
  /** Oldest indexed block timestamp (Unix seconds) of the subgraph windows used. */
  sourceTimestamp?: number | null;
  feeApr_1d: number | null;
  feeApr_3d: number | null;
  feeApr_7d: number | null;
  feeApr_30d: number | null;
  feeApr_60d?: number | null;
  feeApr_90d?: number | null;
};

export type PriceChange = {
  timeInterval: number; // in days
  priceChange: number | null;
};

export type UserBalanceInVault = {
  vaultAddress: string;
  /** Total owned shares, including staked shares for MFD-enabled vaults. */
  shares: string;
  /** Staked subset already included in shares; do not add it again. */
  stakedShares?: string;
};
export type UserBalanceInVaultBN = {
  vaultAddress: string;
  /** Total owned shares in raw vault units, including MFD-staked shares. */
  shares: bigint;
  /** Staked subset already included in shares; do not add it again. */
  stakedShares?: bigint;
};

export type VaultMetrics = {
  /** Oldest indexed block timestamp (Unix seconds) of the subgraph windows used. */
  sourceTimestamp?: number | null;
  timeInterval: number; // in days
  lpPriceChange: number | null;
  lpApr: number | null; // percent
  avgDtr: number;
  feeApr: number;
};

// used for Velodrome vaults only
export type RewardToken = {
  rewardRatePerToken_1d: string;
  rewardRatePerToken_3d: string;
  token: string;
  tokenDecimals: number;
};

export type UserRewardsByToken = {
  token: string;
  tokenDecimals: number;
  rewardAmount: string;
};

export type UserRewardsByTokenBN = {
  token: string;
  tokenDecimals: number;
  rewardAmount: bigint;
};

export type RewardInfo = {
  id: string;
  farmingContract: {
    id: string;
    rewardTokens: RewardToken[];
  };
};

export type UserRewards = {
  vaultAddress: string;
  rewardTokens: UserRewardsByToken[];
};
export type UserRewardsBN = {
  vaultAddress: string;
  rewardTokens: UserRewardsByTokenBN[];
};
export type UserRewardsDetailed = {
  rewards: UserRewards[];
  failedVaultAddresses: string[];
};
export type UserRewardsDetailedBN = {
  rewards: UserRewardsBN[];
  failedVaultAddresses: string[];
};
