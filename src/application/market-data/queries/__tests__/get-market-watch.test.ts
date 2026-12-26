import { describe, expect, it } from 'vitest';
import { FakeMarketDataRepository } from '../../../../__tests__/support/fake-market-data';
import type { MarketDataDependencies } from '../../dependencies';
import { GetMarketWatch } from '../get-market-watch';

const COMI = {
  asset_id: 'a-comi',
  symbol_code: 'COMI',
  reuters: 'COMI.CA',
  last_trade_price: 80,
  pe_ratio: 7.1,
};
const HRHO = {
  asset_id: 'a-hrho',
  symbol_code: 'HRHO',
  reuters: 'HRHO.CA',
  last_trade_price: 25,
  pe_ratio: null,
};

function build() {
  const repository = new FakeMarketDataRepository();
  repository.marketWatch = { egypt: [COMI, HRHO] };
  const deps = { repository } as unknown as MarketDataDependencies;
  return { useCase: new GetMarketWatch(deps), repository };
}

describe('GetMarketWatch', () => {
  it('returns every row and field of the market by default', async () => {
    const { useCase, repository } = build();
    const out = await useCase.run({});
    expect(repository.calls.getMarketWatchRows).toEqual(['egypt']);
    expect(out).toEqual({
      market: 'egypt',
      count: 2,
      fields: ['asset_id', 'last_trade_price', 'pe_ratio', 'reuters', 'symbol_code'],
      rows: [COMI, HRHO],
      missing: [],
    });
  });

  it('picks symbols by ticker, Reuters code or asset id and reports the missing ones', async () => {
    const { useCase } = build();
    const out = await useCase.run({ symbols: ['comi', 'HRHO.CA', 'a-comi', 'NOPE'] });
    expect(out.rows).toEqual([COMI, HRHO]);
    expect(out.missing).toEqual(['NOPE']);
  });

  it('keeps only the asked fields plus the key fields', async () => {
    const { useCase } = build();
    const out = await useCase.run({ symbols: ['COMI'], fields: ['pe_ratio'] });
    expect(out.rows).toEqual([{ asset_id: 'a-comi', symbol_code: 'COMI', pe_ratio: 7.1 }]);
    expect(out.fields).toEqual(['asset_id', 'pe_ratio', 'symbol_code']);
  });

  it('treats empty filters as no filter and is a market-data query', async () => {
    const { useCase } = build();
    expect((await useCase.run({ symbols: [], fields: [] })).count).toBe(2);
    expect(useCase.kind).toBe('query');
    expect(useCase.context).toBe('market-data');
  });
});
