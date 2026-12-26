import { describe, expect, it } from 'vitest';
import { restrictionsOf } from '../../../../domain/market-data/listing';
import { toListingDetails } from '../listing';

const ID = '1923d036-45ad-480b-8c6b-1d1296862f6e';

describe('toListingDetails', () => {
  it('maps the listing fields of a securities/v1/details result', () => {
    const out = toListingDetails({
      id: ID,
      symbol: 'COMI',
      isin: 'EGS60121C018',
      reuters: 'COMI.CA',
      market_id: 'NOPL',
      industry: 'Banks',
      is_tradable: true,
      is_shariah_compliant: false,
      is_volatile: false,
      is_illiquid: false,
      is_close_only: false,
      is_marked_for_delisting: true,
      delisting_date: '2027-01-15',
      are_foreigners_allowed: true,
      marginable: false,
      is_otc: false,
      is_right: null,
      is_ipo: false,
      is_realtime_price_enabled: false,
      is_buy_market_order_enabled: true,
      is_excluded_from_top_gainers_and_losers: false,
      risk_level: null,
      ceo: 'Hisham Ezz Al-Arab',
      hq: 'Egypt',
      established_at: '',
      about: 'ignored',
    });
    expect(out).toMatchObject({
      ticker: 'COMI',
      isin: 'EGS60121C018',
      reuters: 'COMI.CA',
      board: 'NOPL',
      industry: 'Banks',
      tradable: true,
      markedForDelisting: true,
      delistingDate: '2027-01-15',
      right: null,
      marketBuyEnabled: true,
      riskLevel: null,
      ceo: 'Hisham Ezz Al-Arab',
      headquarters: 'Egypt',
      establishedAt: null,
    });
    expect(out?.instrumentId.value).toBe(ID);
    expect(Object.isFrozen(out)).toBe(true);
    expect(out && restrictionsOf(out)).toEqual(['markedForDelisting']);
  });

  it('rejects rows without a valid id and treats non-booleans as unknown', () => {
    expect(toListingDetails(null)).toBeNull();
    expect(toListingDetails({ symbol: 'X' })).toBeNull();
    expect(toListingDetails({ id: 'nope' })).toBeNull();
    const out = toListingDetails({
      id: ID,
      is_volatile: 'yes' as unknown as boolean,
      symbol: 7 as unknown as string,
    });
    expect(out?.volatile).toBeNull();
    expect(out?.ticker).toBeNull();
    expect(out && restrictionsOf(out)).toEqual([]);
  });
});
