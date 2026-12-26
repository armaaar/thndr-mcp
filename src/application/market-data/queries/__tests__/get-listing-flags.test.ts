import { describe, expect, it } from 'vitest';
import { FakeMarketDataRepository } from '../../../../__tests__/support/fake-market-data';
import type { ListingDetails } from '../../../../domain/market-data/listing';
import { AssetId } from '../../../../domain/shared-kernel/asset-id';
import type { MarketDataDependencies } from '../../dependencies';
import { GetListingFlags } from '../get-listing-flags';

const COMI_ID = '1923d036-45ad-480b-8c6b-1d1296862f6e';
const UTOP_ID = 'b0a4c53e-b12f-4e93-b94b-759b8eeaef14';

function details(id: string, ticker: string, overrides: Partial<ListingDetails> = {}): ListingDetails {
  return {
    instrumentId: AssetId.of(id),
    ticker,
    isin: null,
    reuters: null,
    board: 'NOPL',
    industry: null,
    tradable: true,
    shariahCompliant: false,
    volatile: false,
    illiquid: false,
    closeOnly: false,
    markedForDelisting: false,
    delistingDate: null,
    foreignersAllowed: true,
    marginable: false,
    otc: false,
    right: false,
    ipo: false,
    realtimePrice: false,
    marketBuyEnabled: true,
    excludedFromMovers: false,
    riskLevel: null,
    ceo: null,
    headquarters: null,
    establishedAt: null,
    ...overrides,
  };
}

function build() {
  const repository = new FakeMarketDataRepository();
  repository.marketWatch = {
    egypt: [
      { asset_id: COMI_ID, symbol_code: 'COMI', reuters: 'COMI.CA' },
      { asset_id: UTOP_ID, symbol_code: 'UTOP', reuters: null },
      { asset_id: 'not-a-uuid', symbol_code: 'ODD', reuters: null },
    ],
  };
  repository.listing = [
    details(COMI_ID, 'COMI', { shariahCompliant: true }),
    details(UTOP_ID, 'UTOP', { board: 'SME', volatile: true, tradable: false, foreignersAllowed: false }),
  ];
  const deps = { repository } as unknown as MarketDataDependencies;
  return { useCase: new GetListingFlags(deps), repository };
}

describe('GetListingFlags', () => {
  it('reads the whole board by asset id, skips malformed ids and counts restrictions', async () => {
    const { useCase, repository } = build();
    const out = await useCase.run({});
    expect(repository.calls.getMarketWatchRows).toEqual(['egypt']);
    expect(repository.calls.getListingDetails).toEqual([[COMI_ID, UTOP_ID]]);
    expect(out.count).toBe(2);
    expect(out.missing).toEqual([]);
    expect(out.rows[0]).toMatchObject({ instrumentId: COMI_ID, ticker: 'COMI', restrictions: [] });
    expect(out.rows[1]).toMatchObject({
      instrumentId: UTOP_ID,
      restrictions: ['volatile', 'notTradable', 'noForeigners'],
    });
    expect(out.summary).toEqual({
      volatile: 1,
      illiquid: 0,
      closeOnly: 0,
      markedForDelisting: 0,
      otc: 0,
      right: 0,
      notTradable: 1,
      noForeigners: 1,
      shariahCompliant: 1,
    });
  });

  it('picks symbols by ticker, Reuters code or id, reports missing ones and filters restricted rows', async () => {
    const { useCase, repository } = build();
    const out = await useCase.run({ symbols: ['comi', 'UTOP', 'NOPE', 'odd'], restrictedOnly: true });
    expect(repository.calls.getListingDetails).toEqual([[COMI_ID, UTOP_ID]]);
    expect(out.missing).toEqual(['NOPE', 'odd']);
    expect(out.rows.map((r) => r.ticker)).toEqual(['UTOP']);
    expect(out.count).toBe(1);
    expect(out.summary.shariahCompliant).toBe(0);
  });

  it('passes repository failures through', async () => {
    const { useCase, repository } = build();
    repository.failures.getListingDetails = new Error('boom');
    await expect(useCase.run({})).rejects.toThrow();
  });
});
