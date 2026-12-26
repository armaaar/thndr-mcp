import { z } from 'zod';
import type { MarketWatchRow } from '../../../domain/market-data/repository';
import { parseMarket } from '../../../domain/shared-kernel/market';
import { marketInput, symbolInput } from '../../inputs';
import { type InputOf, Query } from '../../use-case';
import type { MarketDataDependencies } from '../dependencies';
import { matchesMarketWatchRow } from '../services/market-watch-match';

const input = {
  market: marketInput,
  symbols: z
    .array(symbolInput)
    .max(500)
    .optional()
    .describe('Only these instruments (ticker, Reuters code or asset id); omit for the whole market'),
  fields: z
    .array(z.string().min(1))
    .max(100)
    .optional()
    .describe(
      'Only these fields (e.g. "last_trade_price", "pe_ratio"); asset_id and symbol_code are always kept',
    ),
};

/** Fields every row keeps, so a filtered row can still be joined back to its instrument. */
const KEY_FIELDS = ['asset_id', 'symbol_code'] as const;

export interface MarketWatchView {
  market: string;
  /** Number of rows returned. */
  count: number;
  /** Every field name present in the returned rows, sorted. */
  fields: string[];
  rows: MarketWatchRow[];
  /** Requested symbols the market watch does not list. */
  missing: string[];
}

export class GetMarketWatch extends Query<typeof input, MarketWatchView> {
  readonly name = 'get_market_watch';
  readonly title = 'Market watch (all fields)';
  readonly description =
    'Every field ThndrX market watch has for each instrument of a market, keyed as Thndr names them: last, change, ' +
    'open/high/low, bid/ask with volumes, total bids/asks and buy/sell, trades, volume, value, 5/30/90-day averages, ' +
    'daily price limits, 1W/1M/6M/1Y price anchors, 52-week range and distances, listed shares, market cap, P/E, EPS, ' +
    'dividend yield, day-trade limit, symbol state and rights flag. Filter by symbols and fields to keep it small. ' +
    'Checked against Egypt; for other markets the fields are whatever Thndr returns.';
  readonly context = 'market-data';
  readonly input = input;

  constructor(private readonly deps: MarketDataDependencies) {
    super();
  }

  async execute(params: InputOf<typeof input>): Promise<MarketWatchView> {
    const market = parseMarket(params.market);
    let rows = await this.deps.repository.getMarketWatchRows(market);
    const missing: string[] = [];
    if (params.symbols && params.symbols.length > 0) {
      const picked: MarketWatchRow[] = [];
      for (const symbol of params.symbols) {
        const row = rows.find((r) => matchesMarketWatchRow(r, symbol));
        if (row) picked.push(row);
        else missing.push(symbol);
      }
      rows = [...new Set(picked)];
    }
    if (params.fields && params.fields.length > 0) {
      const keep = new Set<string>([...KEY_FIELDS, ...params.fields]);
      rows = rows.map((row) =>
        Object.freeze(Object.fromEntries(Object.entries(row).filter(([k]) => keep.has(k)))),
      );
    }
    const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))].sort();
    return { market, count: rows.length, fields, rows, missing };
  }
}
