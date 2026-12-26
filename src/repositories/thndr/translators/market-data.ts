import type {
  AssetDto,
  AssetTagDto,
  CandleDto,
  DepthLevelDto,
  MarketDepthResponseDto,
  MarketIndicatorDto,
  MarketwatchAssetDto,
  TradeDto,
} from '../../../data-sources/thndr/dto/market-data';
import { parseTimestamp, toNumber, toStringOrNull } from '../../../data-sources/thndr/wire';
import { type Candle, type CandleResolution, createCandle } from '../../../domain/market-data/candle';
import type { Instrument, Quote } from '../../../domain/market-data/instrument';
import type { BookLevel, OrderBook, TapeTrade, TradeSide } from '../../../domain/market-data/order-book';
import type { MarketWatchRow } from '../../../domain/market-data/repository';
import { AssetId } from '../../../domain/shared-kernel/asset-id';
import { type Market, parseAssetClass } from '../../../domain/shared-kernel/market';
import type { Currency } from '../../../domain/shared-kernel/money';
import { Ticker } from '../../../domain/shared-kernel/ticker';
import { marketFromWire } from '../markets';

/** Domain candle resolution → Thndr `resolution` query value (§2.2). */
export const WIRE_RESOLUTION: Record<CandleResolution, string> = {
  '1min': '1MIN',
  '5min': '5MIN',
  '10min': '10MIN',
  '1h': '1HR',
  '1d': '1D',
  '1w': '1W',
};

/** Thndr currency codes (§0.4): 1 → EGP, 2 → USD, 0 (index points) and anything else → null. */
export function mapCurrency(raw: unknown): Currency | null {
  if (raw === 1 || raw === '1') return 'EGP';
  if (raw === 2 || raw === '2') return 'USD';
  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase();
    if (upper === 'EGP' || upper === 'USD' || upper === 'AED') return upper;
  }
  return null;
}

export function parseAssetIdOrNull(raw: unknown): AssetId | null {
  return typeof raw === 'string' && AssetId.isAssetId(raw) ? AssetId.of(raw) : null;
}

export function parseTickerOrNull(raw: unknown): Ticker | null {
  if (typeof raw !== 'string') return null;
  try {
    return Ticker.of(raw);
  } catch {
    return null;
  }
}

/**
 * Thndr reference symbols (indices, FX rates) do not always fit the domain `Ticker` pattern
 * (`/^[A-Z0-9][A-Z0-9._-]{0,14}$/`): e.g. `USD/EGP` or `EGX70 EWI`. Rather than dropping them we sanitise them:
 * every character outside `[A-Z0-9._-]` becomes `-`, leading non-alphanumerics are stripped and the result is
 * truncated to 15 characters (`USD/EGP` → `USD-EGP`, `EGX70 EWI` → `EGX70-EWI`). Returns null when nothing
 * usable remains.
 */
export function sanitizeTicker(raw: unknown): Ticker | null {
  if (typeof raw !== 'string') return null;
  const exact = parseTickerOrNull(raw);
  if (exact) return exact;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, '-')
    .replace(/^[^A-Z0-9]+/, '')
    .slice(0, 15);
  return parseTickerOrNull(cleaned);
}

function stringOrNull(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() !== '' ? raw : null;
}

function booleanOrNull(raw: unknown): boolean | null {
  return typeof raw === 'boolean' ? raw : null;
}

function marketOrDefault(raw: unknown, fallback: Market): Market {
  return marketFromWire(raw) ?? fallback;
}

/** `is_3dp` drives TradingView's pricescale (1000 vs 100); `round_digits` wins when present. */
function priceDecimals(dto: AssetDto): number | null {
  const digits = toNumber(dto.round_digits);
  if (digits !== null && Number.isInteger(digits) && digits >= 0) return digits;
  if (typeof dto.is_3dp === 'boolean') return dto.is_3dp ? 3 : 2;
  return null;
}

/**
 * Maps a search hit or an asset-details payload. Returns null when the id or ticker is missing/invalid.
 * `options.sanitizeTicker` applies {@link sanitizeTicker} instead of rejecting non-conforming symbols.
 */
export function toInstrument(
  dto: AssetDto | null | undefined,
  fallbackMarket: Market,
  options: { sanitizeTicker?: boolean } = {},
): Instrument | null {
  if (!dto || typeof dto !== 'object') return null;
  const id = parseAssetIdOrNull(dto.id);
  const ticker = options.sanitizeTicker ? sanitizeTicker(dto.symbol) : parseTickerOrNull(dto.symbol);
  if (!id || !ticker) return null;
  const symbolState = dto.stats?.symbol_state ?? dto.symbol_state;
  return Object.freeze({
    id,
    ticker,
    name: stringOrNull(dto.name) ?? ticker.value,
    assetClass: parseAssetClass(dto.asset_class),
    market: marketOrDefault(dto.market, fallbackMarket),
    currency: mapCurrency(dto.currency),
    sector: stringOrNull(dto.industry) ?? stringOrNull(dto.sector),
    board: stringOrNull(dto.feed?.market_id),
    tradable: booleanOrNull(dto.is_tradable),
    suspended: symbolState === 'S',
    priceDecimals: priceDecimals(dto),
    description: stringOrNull(dto.about),
    logoUrl: stringOrNull(dto.logo),
    ...(Array.isArray(dto.tags) ? { tags: Object.freeze(toTagNames(dto.tags)) } : {}),
  });
}

/** Visible tag names, in Thndr's order, without duplicates. */
function toTagNames(tags: readonly AssetTagDto[]): string[] {
  const names = tags
    .filter((tag) => tag && typeof tag === 'object' && tag.hidden !== true)
    .map((tag) => stringOrNull(tag.name)?.trim() ?? stringOrNull(tag.slug)?.trim() ?? null)
    .filter((name): name is string => name !== null && name !== '');
  return [...new Set(names)];
}

/** Member ids of an index (`constituents[].id`); invalid ids are skipped. */
export function toConstituentIds(dto: AssetDto | null | undefined): AssetId[] {
  if (!dto || typeof dto !== 'object' || !Array.isArray(dto.constituents)) return [];
  return dto.constituents
    .map((member) => (member && typeof member === 'object' ? parseAssetIdOrNull(member.id) : null))
    .filter((id): id is AssetId => id !== null);
}

function positiveOrNull(value: number | null): number | null {
  return value !== null && value > 0 ? value : null;
}

/** Maps one marketwatch row (§1.3). Returns null when the asset id or ticker is missing/invalid. */
export function toQuote(dto: MarketwatchAssetDto | null | undefined): Quote | null {
  if (!dto || typeof dto !== 'object') return null;
  const instrumentId = parseAssetIdOrNull(dto.asset_id);
  const board = stringOrNull(dto.market_id);
  const isIndex = board === 'INDX';
  // Index symbols such as `EGX70 EWI` do not fit the Ticker pattern: sanitise them instead of dropping the row.
  const ticker = isIndex ? sanitizeTicker(dto.reuters) : parseTickerOrNull(dto.reuters);
  if (!instrumentId || !ticker) return null;
  // Index rows fill stock-only fields with placeholders (zero bid/ask/P/E/shares, inverted price limits, a
  // 1900-01-01 trade date): report those as unknown. Their value and volume are the members' totals.
  const stockOnly = (value: number | null) => (isIndex ? null : value);
  // ThndrX: `last_trade_price || close_price` (0 means "no trade yet today").
  const last = positiveOrNull(toNumber(dto.last_trade_price)) ?? toNumber(dto.close_price);
  const previousClose = toNumber(dto.previous_close);
  const listedShares = stockOnly(toNumber(dto.listed_shares));
  const change =
    toNumber(dto.last_change) ?? (last !== null && previousClose !== null ? last - previousClose : null);
  const lastTradeAt = parseTimestamp(dto.last_trade_date);
  return Object.freeze({
    instrumentId,
    ticker,
    name: stringOrNull(dto.eng_name),
    sector: stringOrNull(dto.eng_desc?.trim()),
    board,
    currency: mapCurrency(dto.currency),
    last,
    previousClose,
    open: toNumber(dto.open_price),
    high: toNumber(dto.high_price),
    low: toNumber(dto.low_price),
    change,
    changePercent: toNumber(dto.last_change_prc),
    bid: stockOnly(toNumber(dto.bid_price)),
    bidSize: stockOnly(toNumber(dto.bid_volume)),
    ask: stockOnly(toNumber(dto.ask_price)),
    askSize: stockOnly(toNumber(dto.ask_volume)),
    volume: toNumber(dto.total_volume),
    value: toNumber(dto.total_value),
    trades: stockOnly(toNumber(dto.total_trades)),
    lowerLimit: stockOnly(toNumber(dto.low_price_limit) ?? toNumber(dto.min_limit)),
    upperLimit: stockOnly(toNumber(dto.high_price_limit) ?? toNumber(dto.max_limit)),
    week52High: toNumber(dto.high_52_week),
    week52Low: toNumber(dto.low_52_week),
    peRatio: stockOnly(toNumber(dto.pe_ratio)),
    eps: stockOnly(toNumber(dto.eps)),
    dividendYieldPercent: stockOnly(toNumber(dto.dividend_yield_perc)),
    listedShares,
    marketCap: listedShares !== null && last !== null ? listedShares * last : null,
    averageVolume30d: toNumber(dto.avg_30_day),
    averageVolume5d: toNumber(dto.avg_5_day),
    averageVolume90d: toNumber(dto.avg_90_day),
    lastTradePrice: toNumber(dto.last_trade_price),
    lastTradeVolume: stockOnly(toNumber(dto.last_trade_volume)),
    suspended: dto.symbol_state === 'S',
    lastTradeAt: isIndex ? null : lastTradeAt,
  });
}

/** Maps one market indicator (§8.2) to a sparse quote; non-conforming symbols are sanitised. */
export function indicatorToQuote(dto: MarketIndicatorDto | null | undefined): Quote | null {
  if (!dto || typeof dto !== 'object') return null;
  const instrumentId = parseAssetIdOrNull(dto.id);
  const ticker = sanitizeTicker(dto.symbol);
  if (!instrumentId || !ticker) return null;
  const feed = dto.feed ?? {};
  // ThndrX (lazy_2102): `last_trade_price` when > 0, else `price`.
  const last = positiveOrNull(toNumber(feed.last_trade_price)) ?? toNumber(feed.price);
  return Object.freeze({
    instrumentId,
    ticker,
    name: stringOrNull(dto.name),
    sector: null,
    board: stringOrNull(feed.market_id),
    currency: null,
    last,
    previousClose: toNumber(feed.previous_close),
    open: null,
    high: null,
    low: null,
    change: null,
    changePercent: toNumber(feed.last_change_prc),
    bid: null,
    bidSize: null,
    ask: null,
    askSize: null,
    volume: null,
    value: null,
    trades: null,
    lowerLimit: null,
    upperLimit: null,
    week52High: null,
    week52Low: null,
    peRatio: null,
    eps: null,
    dividendYieldPercent: null,
    listedShares: null,
    marketCap: null,
    averageVolume30d: null,
    averageVolume5d: null,
    averageVolume90d: null,
    lastTradePrice: toNumber(feed.last_trade_price),
    lastTradeVolume: null,
    suspended: false,
    lastTradeAt: null,
  });
}

/** Maps one OHLCV row (§2.2); malformed rows (missing values, high < low…) yield null. */
export function toCandle(dto: CandleDto | null | undefined): Candle | null {
  if (!dto || typeof dto !== 'object') return null;
  const time = parseTimestamp(dto.timestamp);
  const open = toNumber(dto.open);
  const high = toNumber(dto.high);
  const low = toNumber(dto.low);
  const close = toNumber(dto.close);
  const volume = toNumber(dto.volume);
  if (time === null || open === null || high === null || low === null || close === null || volume === null) {
    return null;
  }
  try {
    return createCandle({ time, open, high, low, close, volume });
  } catch {
    return null;
  }
}

function toBookLevel(dto: DepthLevelDto | null | undefined): BookLevel | null {
  if (!dto || typeof dto !== 'object') return null;
  const price = toNumber(dto.order_price);
  const quantity = toNumber(dto.volume_traded);
  if (price === null || quantity === null) return null;
  return Object.freeze({ price, quantity, orders: toNumber(dto.split) });
}

function toBookLevels(rows: DepthLevelDto[] | null | undefined): BookLevel[] {
  return mapRows(rows, toBookLevel);
}

/** Maps market depth (§3.1): bids best (highest) first, asks best (lowest) first. */
export function toOrderBook(dto: MarketDepthResponseDto | null | undefined): OrderBook {
  const totals = dto?.total_bids_and_asks;
  return Object.freeze({
    bids: toBookLevels(dto?.bids_per_price).sort((a, b) => b.price - a.price),
    asks: toBookLevels(dto?.asks_per_price).sort((a, b) => a.price - b.price),
    totalBidQuantity: toNumber(totals?.total_bids),
    totalAskQuantity: toNumber(totals?.total_asks),
  });
}

/**
 * The trades book labels each print by the side that took liquidity: `BID` = buyer-initiated (a buy), `ASK` =
 * seller-initiated (a sell), as live payloads show since 2026-12. `BUY`/`SELL` are accepted too.
 */
function toTradeSide(raw: unknown): TradeSide {
  const value = typeof raw === 'string' ? raw.toUpperCase() : '';
  if (value === 'BUY' || value === 'BID') return 'BUY';
  if (value === 'SELL' || value === 'ASK') return 'SELL';
  return 'UNKNOWN';
}

/** Maps one trades-book print (§3.2); rows without a cursor, price or volume yield null. */
export function toTapeTrade(dto: TradeDto | null | undefined): TapeTrade | null {
  if (!dto || typeof dto !== 'object') return null;
  const cursor = toStringOrNull(dto.cursor);
  const price = toNumber(dto.price);
  const quantity = toNumber(dto.volume);
  if (cursor === null || cursor === '' || price === null || quantity === null) return null;
  return Object.freeze({
    price,
    quantity,
    side: toTradeSide(dto.side),
    time: parseTimestamp(dto.time),
    cursor,
  });
}

/**
 * One market watch row with every scalar field kept as Thndr names it (objects and arrays dropped, so the row stays
 * flat). Rows without an `asset_id` are rejected.
 */
export function toMarketWatchRow(dto: Record<string, unknown> | null | undefined): MarketWatchRow | null {
  if (!dto || typeof dto !== 'object' || typeof dto.asset_id !== 'string' || dto.asset_id === '') return null;
  const row: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(dto)) {
    // Parsed JSON has no NaN or Infinity, so every number is finite.
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      row[key] = value as string | number | boolean | null;
    }
  }
  return Object.freeze(row);
}

/** Maps every row of a list, dropping the ones the row mapper rejects (null). */
export function mapRows<T, R>(rows: readonly T[] | null | undefined, map: (row: T) => R | null): R[] {
  if (!Array.isArray(rows)) return [];
  const out: R[] = [];
  for (const row of rows) {
    const mapped = map(row);
    if (mapped !== null) out.push(mapped);
  }
  return out;
}
