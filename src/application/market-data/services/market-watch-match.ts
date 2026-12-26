import type { MarketWatchRow } from '../../../domain/market-data/repository';

/** Whether a market watch row is the instrument `symbol` names: its asset id, ticker or Reuters code (any case). */
export function matchesMarketWatchRow(row: MarketWatchRow, symbol: string): boolean {
  const wanted = symbol.trim().toUpperCase();
  return ['asset_id', 'symbol_code', 'reuters'].some((key) => {
    const value = row[key];
    return typeof value === 'string' && value.toUpperCase() === wanted;
  });
}
