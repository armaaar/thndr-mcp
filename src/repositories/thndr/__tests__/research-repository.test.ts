import { describe, expect, it } from 'vitest';
import { fakeFetch, json, type Responder } from '../../../__tests__/support/fake-fetch';
import { NotAuthenticatedError, NotFoundError, UpstreamError } from '../../../application/errors';
import { ThndrHttpClient } from '../../../data-sources/thndr/http-client';
import { AssetId } from '../../../domain/shared-kernel/asset-id';
import { Ticker } from '../../../domain/shared-kernel/ticker';
import { ThndrResearchRepository } from '../research-repository';

const ID = '1923d036-45ad-480b-8c6b-1d1296862f6e';
const API = 'https://prod.thndr.app';
const WEB = 'https://x.thndr.app/api';
const GATEWAY = 'https://prod.thndr.app/krakend-thndr-app';

const tokens = { getAccessToken: async () => 'TOKEN', invalidate: () => {} };

function setup(...responders: Responder[]) {
  const fetch = fakeFetch(...responders);
  const client = (baseUrl: string) =>
    new ThndrHttpClient({ baseUrl, fetch, tokenProvider: tokens, runtimeVersion: '3.8.3' });
  return { fetch, repo: new ThndrResearchRepository(client(API), client(WEB), client(GATEWAY)) };
}

const notFound = () => json({ error: 'Symbol not found' }, 404);

describe('ThndrResearchRepository', () => {
  describe('getFinancials', () => {
    it('asks x.thndr.app for one symbol with the bearer token and maps the series', async () => {
      const { fetch, repo } = setup(() =>
        json({ currency: 'EGP', revenues: [{ period: 'TTM Q2 26', value: 131 }] }),
      );
      const out = await repo.getFinancials(Ticker.of('COMI'), 'ttm', 4);
      expect(fetch.calls[0]?.url).toBe(`${WEB}/financials?symbol=COMI&mode=ttm&dataPointCount=4`);
      expect(fetch.calls[0]?.headers.authorization).toBe('Bearer TOKEN');
      expect(out.series.revenues).toEqual([{ period: 'TTM Q2 26', value: 131 }]);
    });

    it('omits dataPointCount when not given', async () => {
      const { fetch, repo } = setup(() => json({ revenues: [{ period: '2025', value: 1 }] }));
      await repo.getFinancials(Ticker.of('COMI'), 'yoy');
      expect(fetch.calls[0]?.url).toBe(`${WEB}/financials?symbol=COMI&mode=yoy`);
    });

    it('turns "Symbol not found" and an empty answer into NOT_FOUND', async () => {
      await expect(setup(notFound).repo.getFinancials(Ticker.of('NOPE'), 'ttm')).rejects.toThrow(
        new NotFoundError('Thndr has no financials for NOPE.'),
      );
      await expect(
        setup(() => json({ currency: 'EGP' })).repo.getFinancials(Ticker.of('ETF'), 'ttm'),
      ).rejects.toThrow(NotFoundError);
    });

    it('lets other upstream errors through', async () => {
      const { repo } = setup(() => json({ detail: 'boom' }, 500));
      await expect(repo.getFinancials(Ticker.of('COMI'), 'ttm')).rejects.toThrow(UpstreamError);
    });
  });

  describe('getFinancialsBatch', () => {
    it('asks for every symbol in one call and keys the result by symbol', async () => {
      const { fetch, repo } = setup(() =>
        json({ COMI: { revenues: [{ period: 'Q2 26', value: 5 }] }, ADIB: { revenues: [] } }),
      );
      const out = await repo.getFinancialsBatch([Ticker.of('COMI'), Ticker.of('ADIB')], 'qoq');
      expect(fetch.calls[0]?.url).toBe(`${WEB}/financials?symbols=COMI%2CADIB&mode=qoq`);
      expect([...out.keys()]).toEqual(['COMI', 'ADIB']);
    });

    it('makes no call for no symbols and treats a 404 as no data', async () => {
      const empty = setup(notFound);
      expect((await empty.repo.getFinancialsBatch([], 'ttm')).size).toBe(0);
      expect(empty.fetch.calls).toHaveLength(0);
      expect((await empty.repo.getFinancialsBatch([Ticker.of('NOPE')], 'ttm')).size).toBe(0);
    });

    it('lets other upstream errors through', async () => {
      const { repo } = setup(() => json({}, 502));
      await expect(repo.getFinancialsBatch([Ticker.of('COMI')], 'ttm')).rejects.toThrow(UpstreamError);
    });
  });

  describe('getNews', () => {
    it('reads one page for an instrument from prod', async () => {
      const { fetch, repo } = setup(() =>
        json({
          count: 202,
          next: 'https://prod.thndr.app/api/post/news/?page=3',
          results: [{ id: 1, title: 'T' }],
        }),
      );
      const page = await repo.getNews({ assetId: AssetId.of(ID), locale: 'ar', page: 2 });
      expect(fetch.calls[0]?.url).toBe(`${API}/api/post/news/?asset_id=${ID}&locale=ar&page=2`);
      expect(page).toMatchObject({ total: 202, hasMore: true, articles: [{ id: '1', title: 'T' }] });
    });

    it('reads market-wide news without an asset id', async () => {
      const { fetch, repo } = setup(() => json({ count: 0, next: null, results: [] }));
      await repo.getNews({ locale: 'en', page: 1 });
      expect(fetch.calls[0]?.url).toBe(`${API}/api/post/news/?locale=en&page=1`);
    });

    it('reads US market news from the mobile gateway, 25 per page', async () => {
      const { fetch, repo } = setup(() =>
        json({
          count: 115538,
          next: 'http://backend-service/api/post/news/?markets=us&page=3&page_size=25',
          results: [
            { id: 698475, title: 'Why Marvell Stock Rallied', market: 'us', stocks: [{ symbol: 'NVDA' }] },
          ],
        }),
      );
      const page = await repo.getNews({ market: 'us', locale: 'en', page: 2 });
      expect(fetch.calls[0]?.url).toBe(`${GATEWAY}/news/v1/market?markets=us&page=2&page_size=25`);
      expect(fetch.calls[0]?.headers.authorization).toBe('Bearer TOKEN');
      expect(page).toMatchObject({
        total: 115538,
        hasMore: true,
        articles: [{ id: '698475', tickers: ['NVDA'] }],
      });
    });

    it('surfaces a KrakenD error of the market news, and answers an empty page past the last one', async () => {
      const failed = () =>
        json({ 'error_news-service': { http_status_code: 500, http_body: '{"detail":{"msg":"down"}}' } });
      await expect(setup(failed).repo.getNews({ market: 'us', locale: 'en', page: 1 })).rejects.toThrow(
        /down/,
      );
      const invalid = () => json({ detail: 'Invalid page.' }, 404);
      expect(await setup(invalid).repo.getNews({ market: 'us', locale: 'en', page: 9 })).toMatchObject({
        articles: [],
      });
    });

    it('keeps the legacy feed for an instrument even when a market is given', async () => {
      const { fetch, repo } = setup(() => json({ results: [] }));
      await repo.getNews({ assetId: AssetId.of(ID), market: 'us', locale: 'en', page: 1 });
      expect(fetch.calls[0]?.url).toBe(`${API}/api/post/news/?asset_id=${ID}&locale=en&page=1`);
    });

    it('answers an empty page past the last one, but not a 404 on the first page', async () => {
      const invalid = () => json({ detail: 'Invalid page.' }, 404);
      expect(await setup(invalid).repo.getNews({ locale: 'en', page: 99 })).toEqual({
        total: null,
        hasMore: false,
        articles: [],
      });
      await expect(setup(invalid).repo.getNews({ locale: 'en', page: 1 })).rejects.toThrow(UpstreamError);
    });
  });

  it('reads the macros from the KrakenD route ThndrX 3.11 uses', async () => {
    const { fetch, repo } = setup(() =>
      json({ metadata: { description: 'Egypt Macroeconomic Data' }, overview: {}, inflation_yearly: [] }),
    );
    const out = await repo.getEconomicIndicators();
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0]?.url).toBe(`${API}/krakend-thndr-x/macros/v1/egypt`);
    expect(out.description).toBe('Egypt Macroeconomic Data');
  });

  it('falls back to the old x.thndr.app route when KrakenD fails or reports an error in a 200', async () => {
    const macros = json({ metadata: { description: 'Legacy' }, overview: {} });
    for (const first of [
      () => json({ detail: 'Not Found' }, 404),
      () => json({ error_macros: { http_status_code: 503, http_body: '' } }),
    ]) {
      const { fetch, repo } = setup(first, () => macros.clone());
      expect((await repo.getEconomicIndicators()).description).toBe('Legacy');
      expect(fetch.calls[1]?.url).toBe(`${WEB}/macros`);
    }
  });

  it('reports the KrakenD error when the old macros route fails too', async () => {
    const { fetch, repo } = setup(
      () => json({ error_macros: { http_status_code: 503, http_body: '' } }),
      () => json({ detail: 'Not Found' }, 404),
    );
    await expect(repo.getEconomicIndicators()).rejects.toThrow(/503/);
    expect(fetch.calls).toHaveLength(2);
  });

  it('does not try the old macros route when the session is rejected', async () => {
    const { fetch, repo } = setup(
      () => json({}, 401),
      () => json({}, 401),
    );
    await expect(repo.getEconomicIndicators()).rejects.toBeInstanceOf(NotAuthenticatedError);
    expect(fetch.calls.every((c) => !c.url.startsWith(WEB))).toBe(true);
  });

  it('reads Thndr’s yearly return from the asset details', async () => {
    const { fetch, repo } = setup(() => json({ id: ID, annual_return: { value: 30.01, return: 'gain' } }));
    expect(await repo.getYearlyReturn(AssetId.of(ID))).toEqual({ percent: 30.01, direction: 'gain' });
    expect(fetch.calls[0]?.url).toBe(`${API}/assets-service/assets/${ID}?include_yearly_return=true`);
  });
});

describe('ThndrResearchRepository Rumble gateway', () => {
  it('reads the membership through KrakenD and keeps only access and link status', async () => {
    const { fetch, repo } = setup(() =>
      json({
        access: null,
        link_status: 'NOT_LINKED',
        next_bill_date: '2027-01-01',
        rumble_email: 'someone@example.com',
        rumble_uid: 'u1',
      }),
    );
    expect(await repo.getRumbleMembership()).toEqual({ access: null, linkStatus: 'NOT_LINKED' });
    expect(fetch.calls[0]?.url).toBe(`${API}/krakend-thndr-x/rumble/v1/membership`);
  });

  it('reads each section from its gateway path, in any list envelope', async () => {
    const { fetch, repo } = setup(
      () => json({ objects: [{ id: 'c1' }, 'junk'], pagination: { total: 1 } }),
      () => json([{ id: 's1' }]),
      () => json({ results: [{ id: 'p1' }] }),
    );
    expect(await repo.getRumbleItems('calls')).toEqual([{ id: 'c1' }]);
    expect(await repo.getRumbleItems('coverage-sectors')).toEqual([{ id: 's1' }]);
    expect(await repo.getRumbleItems('portfolios')).toEqual([{ id: 'p1' }]);
    expect(fetch.calls.map((c) => new URL(c.url).pathname)).toEqual([
      '/krakend-thndr-x/rumble/v1/calls',
      '/krakend-thndr-x/rumble/v1/coverage/sectors',
      '/krakend-thndr-x/rumble/v1/portfolios',
    ]);
  });

  it('surfaces a missing entitlement sent inside an HTTP 200', async () => {
    const body = JSON.stringify({
      detail: { msg: 'Rumble refused the request: NOT_ENOUGH_ENTITLEMENTS', type: 'NOT_ENOUGH_ENTITLEMENTS' },
    });
    const { repo } = setup(() => json({ error_rumble: { http_status_code: 403, http_body: body } }));
    await expect(repo.getRumbleItems('calls')).rejects.toMatchObject({
      status: 403,
      upstreamCode: 'NOT_ENOUGH_ENTITLEMENTS',
    });
  });

  it('treats an empty or odd payload as no items and no membership', async () => {
    const { repo } = setup(
      () => json(null),
      () => json({ objects: 'x' }),
      () => json({ access: '  ', link_status: 7 }),
    );
    expect(await repo.getRumbleItems('calls')).toEqual([]);
    expect(await repo.getRumbleItems('calls')).toEqual([]);
    expect(await repo.getRumbleMembership()).toEqual({ access: null, linkStatus: null });
  });
});
