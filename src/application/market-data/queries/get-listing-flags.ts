import { z } from 'zod';
import {
  type ListingDetails,
  RESTRICTION_FLAGS,
  type RestrictionFlag,
  restrictionsOf,
} from '../../../domain/market-data/listing';
import type { MarketWatchRow } from '../../../domain/market-data/repository';
import { AssetId } from '../../../domain/shared-kernel/asset-id';
import { symbolInput } from '../../inputs';
import { type InputOf, Query } from '../../use-case';
import type { MarketDataDependencies } from '../dependencies';
import { matchesMarketWatchRow } from '../services/market-watch-match';

const input = {
  symbols: z
    .array(symbolInput)
    .max(500)
    .optional()
    .describe('Only these EGX instruments (ticker, Reuters code or asset id); omit for the whole market'),
  restrictedOnly: z
    .boolean()
    .default(false)
    .describe('Only instruments that raise a restriction flag (volatile, illiquid, close-only, delisting…)'),
};

export type ListingFlagsRow = Omit<ListingDetails, 'instrumentId'> & {
  instrumentId: string;
  /** Restriction flags raised, e.g. ["volatile", "closeOnly"]. */
  restrictions: RestrictionFlag[];
};

export interface ListingFlagsView {
  market: 'egypt';
  count: number;
  /** Instruments per raised restriction flag, plus shariah-compliant ones, over the returned rows. */
  summary: Record<RestrictionFlag | 'shariahCompliant', number>;
  rows: ListingFlagsRow[];
  /** Requested symbols the market watch does not list. */
  missing: string[];
}

export class GetListingFlags extends Query<typeof input, ListingFlagsView> {
  readonly name = 'get_listing_flags';
  readonly title = 'Listing flags';
  readonly description =
    'Egypt only: listing status and trading restrictions per instrument, which ThndrX keeps but does not show in ' +
    'the market watch — shariah compliance, volatile, illiquid, close-only, marked for delisting (with date), ' +
    'foreigners allowed, marginable, OTC, right, IPO, market buy enabled, excluded from movers, risk level, ISIN, ' +
    'Reuters code, board, CEO and headquarters. Each row lists the restriction flags it raises; `summary` counts them.';
  readonly context = 'market-data';
  readonly input = input;

  constructor(private readonly deps: MarketDataDependencies) {
    super();
  }

  async execute(params: InputOf<typeof input>): Promise<ListingFlagsView> {
    // The market watch lists every EGX instrument with its asset id, so no per-symbol search is needed.
    const board = await this.deps.repository.getMarketWatchRows('egypt');
    const missing: string[] = [];
    let picked: MarketWatchRow[] = board;
    if (params.symbols && params.symbols.length > 0) {
      picked = [];
      for (const symbol of params.symbols) {
        const row = board.find((r) => matchesMarketWatchRow(r, symbol));
        // A row without a usable asset id cannot be looked up, so it counts as missing.
        if (row && AssetId.isAssetId(String(row.asset_id))) picked.push(row);
        else missing.push(symbol);
      }
    }
    const ids = picked
      .map((r) => String(r.asset_id))
      .filter((id) => AssetId.isAssetId(id))
      .map((id) => AssetId.of(id));
    const details = await this.deps.repository.getListingDetails(ids);
    let rows = details.map(toRow);
    if (params.restrictedOnly) rows = rows.filter((r) => r.restrictions.length > 0);
    return { market: 'egypt', count: rows.length, summary: summarise(rows), rows, missing };
  }
}

function toRow(details: ListingDetails): ListingFlagsRow {
  return { ...details, instrumentId: details.instrumentId.value, restrictions: restrictionsOf(details) };
}

function summarise(rows: readonly ListingFlagsRow[]): ListingFlagsView['summary'] {
  const summary = Object.fromEntries(
    RESTRICTION_FLAGS.map(([flag]) => [flag, 0]),
  ) as ListingFlagsView['summary'];
  summary.shariahCompliant = 0;
  for (const row of rows) {
    for (const flag of row.restrictions) summary[flag] += 1;
    if (row.shariahCompliant) summary.shariahCompliant += 1;
  }
  return summary;
}
