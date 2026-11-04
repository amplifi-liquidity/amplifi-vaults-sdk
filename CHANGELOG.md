# Changelog

## 1.0.29

### Behavior changes

- `sendUserBalancesQueryRequest` accepts the 1.0.27 `(url, account, query, vaultAddress?, isAmplifiHosted?)` form again alongside the 1.0.28 `(url, account, query, isAmplifiHosted?)` form. A `vaultAddress` is sent lowercased as the `vaultAddress` query variable.
- SDK-computed formatted amounts (MFD `shares` and `stakedShares`, user amounts, rewards) are fixed-point decimal strings with no exponent notation, exact beyond 20 decimals.
- `getAllUserRewards`: when on-chain decimals for a positive reward cannot be resolved, it rejects with `PartialUserRewardsError` (exposing `failedVaultAddresses` and the verified `rewards`) instead of omitting the affected vault as in 1.0.28.

## 1.0.28

### Behavior changes

- `getAllRewardInfo` now returns only vaults with a farming contract (matching `getAllRewardVaults`). Do not use it as a complete vault list.
- `getAllRewardInfo` / `getAllRewardVaults` read the full catalog with id-cursor pagination (previously capped at the subgraph default of 100). Malformed, unordered or incomplete catalogs reject instead of being cached.
- `getAllUserBalances`: on MFD-enabled vaults, `shares` is wallet plus staked shares summed exactly, and formatted `stakedShares` uses the same formatting as `shares` (a missing stake is now `'0'` instead of `undefined`).
- `getAllUserAmounts`: on MFD-enabled vaults, amounts now include staked shares.
- `getAllUserRewards`: a vault with nothing claimable returns `{ vaultAddress, rewardTokens: [] }` instead of a bare `[]`.
- `getAllUserRewards` / `getUserRewards`: decimals for reward tokens missing from subgraph metadata are read on-chain instead of reporting `undefined` decimals and formatting with an assumed 18. If that fails, `getAllUserRewards` omits only the affected vault and `getUserRewards` rejects.
- Malformed user balance responses reject instead of resolving to an empty portfolio.
- `sendUserBalancesQueryRequest`: the unused `vaultAddress` parameter was removed; `isAmplifiHosted` is now the 4th argument.
