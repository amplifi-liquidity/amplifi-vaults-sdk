import { PriceChange, VaultState, ichiVaultDecimals } from '../types';
import { millisecondsToDays } from './timestamps';
import getPrice from './getPrice';
import formatBigInt from './formatBigInt';

export default function getLpPriceFromState(
  e: VaultState | null,
  isVaultInverted: boolean,
  token0decimals: number,
  token1decimals: number,
  now: number,
): PriceChange | null {
  if (!e) return null;
  const depositTokenDecimals = isVaultInverted ? token1decimals : token0decimals;
  const scarceTokenDecimals = isVaultInverted ? token0decimals : token1decimals;

  const { totalAmount0, totalAmount1, sqrtPrice } = e;
  const formattedTotalAmount0 = formatBigInt(totalAmount0, token0decimals);
  const formattedTotalAmount1 = formatBigInt(totalAmount1, token1decimals);
  const price = getPrice(isVaultInverted, BigInt(sqrtPrice), depositTokenDecimals, scarceTokenDecimals, 15);
  const tvl = !isVaultInverted
    ? Number(formattedTotalAmount0) + Number(formattedTotalAmount1) * price
    : Number(formattedTotalAmount1) + Number(formattedTotalAmount0) * price;
  const totalSupply = Number(formatBigInt(e.totalSupply, ichiVaultDecimals));
  const days = millisecondsToDays(now - Number(e.createdAtTimestamp) * 1000);
  if (totalSupply === 0) {
    return null;
  }
  return { timeInterval: days, priceChange: tvl / totalSupply };
}
