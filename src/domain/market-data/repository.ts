import type { AssetId } from '../shared-kernel/asset-id';
import type { Market } from '../shared-kernel/market';
import type { Candle, CandleResolution } from './candle';
import type { ClosePoint, CloseSpan } from './close-series';
import type { Instrument, Quote } from './instrument';
import type { LatestPrice } from './latest-price';
import type { ListingDetails } from './listing';
import type { MarketSession, OrderBook, TapeTrade } from './order-book';
import type { Screener } from './screener';

/** One instrument's market watch fields; values are scalars (string, number, boolean or null). */
export type MarketWatchRow = Readonly<Record<string, string | number | boolean | null>>;

export interface MarketDataRepository {
  searchInstruments(query: string, market: Market): Promise<Instrument[]>;
  getInstrument(id: AssetId): Promise<Instrument>;
  /** Snapshot of every instrument of a market (ThndrX "marketwatch"). */
  getMarketQuotes(market: Market): Promise<Quote[]>;
  /**
   * Every field of every instrument of a market, as the ThndrX market watch shows them today (the KrakenD
   * `securities/v1/marketwatch` feed: price limits, 1W/1M/6M/1Y anchors, 52-week distances, order and trade totals,
   * listed shares, P/E, dividend yield, symbol state). Scalar fields only, keyed as Thndr names them.
   */
  getMarketWatchRows(market: Market): Promise<MarketWatchRow[]>;
  /** Listing status and trading restrictions (shariah, volatile, illiquid, close-only, delisting…) of instruments. */
  getListingDetails(ids: readonly AssetId[]): Promise<ListingDetails[]>;
  /** OHLCV candles (Egypt only: empty for US/UAE instruments). */
  getCandles(id: AssetId, resolution: CandleResolution, from: Date, to: Date): Promise<Candle[]>;
  /** Latest prices of instruments of any market, in one call; instruments Thndr has no price for are absent. */
  getLatestPrices(ids: readonly AssetId[]): Promise<LatestPrice[]>;
  /** Closing prices over a trailing span, oldest first (every market); `market` is the instrument's own market. */
  getCloses(id: AssetId, market: Market, span: CloseSpan): Promise<ClosePoint[]>;
  getOrderBook(id: AssetId): Promise<OrderBook>;
  getRecentTrades(id: AssetId, limit: number, before?: string): Promise<TapeTrade[]>;
  getMarketSession(market: Market, board?: string | null): Promise<MarketSession>;
  /** Index levels (EGX30, EGX70…) and reference rates. */
  getMarketIndicators(market: Market): Promise<Quote[]>;
  /** Member instruments of an index (an `INDX` instrument such as EGX30); empty for anything else. */
  getIndexConstituents(indexId: AssetId): Promise<AssetId[]>;
  /** Thndr's "similar stocks" for an instrument, at most `limit`. */
  getSimilarInstruments(id: AssetId, market: Market, limit: number): Promise<Instrument[]>;
  /** The user's saved screeners of a market. */
  getScreeners(market: Market): Promise<Screener[]>;
  /** One saved screener; `NOT_FOUND` when it does not exist. */
  getScreener(id: string): Promise<Screener>;
}
