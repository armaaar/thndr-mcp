import type { SecuritiesDetailsDto } from '../../../data-sources/thndr/dto/market-data';
import type { ListingDetails } from '../../../domain/market-data/listing';
import { AssetId } from '../../../domain/shared-kernel/asset-id';

const bool = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);
const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

/** Maps one KrakenD `securities/v1/details` result. Rows without an id are rejected. */
export function toListingDetails(dto: SecuritiesDetailsDto | null | undefined): ListingDetails | null {
  if (!dto || typeof dto !== 'object' || typeof dto.id !== 'string' || !AssetId.isAssetId(dto.id))
    return null;
  return Object.freeze({
    instrumentId: AssetId.of(dto.id),
    ticker: str(dto.symbol),
    isin: str(dto.isin),
    reuters: str(dto.reuters),
    board: str(dto.market_id),
    industry: str(dto.industry),
    tradable: bool(dto.is_tradable),
    shariahCompliant: bool(dto.is_shariah_compliant),
    volatile: bool(dto.is_volatile),
    illiquid: bool(dto.is_illiquid),
    closeOnly: bool(dto.is_close_only),
    markedForDelisting: bool(dto.is_marked_for_delisting),
    delistingDate: str(dto.delisting_date),
    foreignersAllowed: bool(dto.are_foreigners_allowed),
    marginable: bool(dto.marginable),
    otc: bool(dto.is_otc),
    right: bool(dto.is_right),
    ipo: bool(dto.is_ipo),
    realtimePrice: bool(dto.is_realtime_price_enabled),
    marketBuyEnabled: bool(dto.is_buy_market_order_enabled),
    excludedFromMovers: bool(dto.is_excluded_from_top_gainers_and_losers),
    riskLevel: str(dto.risk_level),
    ceo: str(dto.ceo),
    headquarters: str(dto.hq),
    establishedAt: str(dto.established_at),
  });
}
