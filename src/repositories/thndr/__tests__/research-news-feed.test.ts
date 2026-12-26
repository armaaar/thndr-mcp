import { describe, expect, it } from 'vitest';
import { fakeFetch, json, type Responder } from '../../../__tests__/support/fake-fetch';
import { UpstreamError } from '../../../application/errors';
import { ThndrHttpClient } from '../../../data-sources/thndr/http-client';
import { AssetId } from '../../../domain/shared-kernel/asset-id';
import { ThndrResearchRepository } from '../research-repository';

const ID = '1923d036-45ad-480b-8c6b-1d1296862f6e';
const API = 'https://prod.thndr.app';
const WEB = 'https://x.thndr.app/api';
const GATEWAY = 'https://prod.thndr.app/krakend-thndr-app';
const tokens = { getAccessToken: async () => 'TOKEN', invalidate: () => {} };

function setup(...responders: Responder[]) {
  const fetch = fakeFetch(...responders);
  const client = (baseUrl: string) =>
    new ThndrHttpClient({ baseUrl, fetch, tokenProvider: tokens, runtimeVersion: '3.11.3' });
  return { fetch, repo: new ThndrResearchRepository(client(API), client(WEB), client(GATEWAY)) };
}

function url(raw: string | undefined) {
  const parsed = new URL(raw ?? '');
  return { path: `${parsed.origin}${parsed.pathname}`, query: Object.fromEntries(parsed.searchParams) };
}

const PAGE = { count: 1, next: null, results: [{ key: 'k1', title: 'T', sentiment: 'Negative' }] };

describe('ThndrResearchRepository.getNewsFeed', () => {
  it('reads an instrument’s analysed news from KrakenD', async () => {
    const { fetch, repo } = setup(() => json(PAGE));
    const out = await repo.getNewsFeed({ assetId: AssetId.of(ID), locale: 'en', page: 2, pageSize: 25 });
    expect(url(fetch.calls[0]?.url)).toEqual({
      path: `${API}/krakend-thndr-x/news/v1/articles`,
      query: { asset_id: ID, page: '2', page_size: '25' },
    });
    expect(out.articles[0]?.analysis.sentiment).toBe('negative');
  });

  it('reads Egypt’s market feed from the app gateway', async () => {
    const { fetch, repo } = setup(() => json(PAGE));
    const out = await repo.getNewsFeed({ locale: 'en', page: 1, pageSize: 25 });
    expect(url(fetch.calls[0]?.url)).toEqual({
      path: `${GATEWAY}/explore/v1/news/articles`,
      query: { market: 'egypt', page: '1', page_size: '25' },
    });
    expect(out.total).toBe(1);
  });

  it('answers an empty page past the last one and surfaces other errors', async () => {
    const past = setup(() => json({ detail: 'Invalid page.' }, 404));
    expect(await past.repo.getNewsFeed({ locale: 'en', page: 9, pageSize: 25 })).toEqual({
      total: null,
      hasMore: false,
      articles: [],
    });
    const first = setup(() => json({ detail: 'Not found.' }, 404));
    await expect(first.repo.getNewsFeed({ locale: 'en', page: 1, pageSize: 25 })).rejects.toThrow();
    const krakend = setup(() => json({ error_news: { http_status_code: 502, http_body: '' } }));
    await expect(
      krakend.repo.getNewsFeed({ assetId: AssetId.of(ID), locale: 'en', page: 1, pageSize: 25 }),
    ).rejects.toBeInstanceOf(UpstreamError);
  });
});
