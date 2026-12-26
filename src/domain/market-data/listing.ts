import type { AssetId } from '../shared-kernel/asset-id';

/**
 * Listing status and trading restrictions of one instrument, as ThndrX keeps them (KrakenD `securities/v1/details`).
 * Booleans are null when Thndr does not say.
 */
export interface ListingDetails {
  readonly instrumentId: AssetId;
  readonly ticker: string | null;
  readonly isin: string | null;
  readonly reuters: string | null;
  /** EGX board (`NOPL` main, `OOTC`, `SME`…). */
  readonly board: string | null;
  readonly industry: string | null;
  readonly tradable: boolean | null;
  readonly shariahCompliant: boolean | null;
  /** Flagged volatile by the exchange. */
  readonly volatile: boolean | null;
  readonly illiquid: boolean | null;
  /** Only selling (closing positions) is allowed. */
  readonly closeOnly: boolean | null;
  readonly markedForDelisting: boolean | null;
  readonly delistingDate: string | null;
  readonly foreignersAllowed: boolean | null;
  readonly marginable: boolean | null;
  /** Traded over the counter. */
  readonly otc: boolean | null;
  /** A subscription right, not a share. */
  readonly right: boolean | null;
  readonly ipo: boolean | null;
  readonly realtimePrice: boolean | null;
  /** Market buy orders are accepted. */
  readonly marketBuyEnabled: boolean | null;
  /** Thndr keeps it out of its top gainers and losers lists. */
  readonly excludedFromMovers: boolean | null;
  readonly riskLevel: string | null;
  readonly ceo: string | null;
  readonly headquarters: string | null;
  readonly establishedAt: string | null;
}

/** Restriction flags: the flag's name, the field it reads and the value that raises it. */
export const RESTRICTION_FLAGS = [
  ['volatile', 'volatile', true],
  ['illiquid', 'illiquid', true],
  ['closeOnly', 'closeOnly', true],
  ['markedForDelisting', 'markedForDelisting', true],
  ['otc', 'otc', true],
  ['right', 'right', true],
  ['notTradable', 'tradable', false],
  ['noForeigners', 'foreignersAllowed', false],
] as const satisfies ReadonlyArray<readonly [string, keyof ListingDetails, boolean]>;

export type RestrictionFlag = (typeof RESTRICTION_FLAGS)[number][0];

/** The restriction flags an instrument raises, in `RESTRICTION_FLAGS` order. */
export function restrictionsOf(details: ListingDetails): RestrictionFlag[] {
  return RESTRICTION_FLAGS.filter(([, field, raised]) => details[field] === raised).map(([flag]) => flag);
}
