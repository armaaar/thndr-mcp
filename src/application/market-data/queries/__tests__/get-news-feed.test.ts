import { describe, expect, it } from 'vitest';
import { COMI_ID, setupMarketData, withInstruments } from '../../../../__tests__/support/fake-market-data';
import { anAnalysedArticle, FakeResearchRepository } from '../../../../__tests__/support/fake-research';
import { GetNewsFeed } from '../get-news-feed';

function setup() {
  const research = new FakeResearchRepository();
  const neutral = anAnalysedArticle().analysis;
  research.newsFeed = {
    total: 154,
    hasMore: false,
    articles: [
      anAnalysedArticle({ id: 'a', content: 'x'.repeat(400) }),
      anAnalysedArticle({ id: 'b', content: '', analysis: { ...neutral, sentiment: 'negative' } }),
      anAnalysedArticle({ id: 'c', publishedAt: null, analysis: { ...neutral, sentiment: null } }),
    ],
  };
  return setupMarketData(withInstruments('COMI'), undefined, research);
}

describe('GetNewsFeed', () => {
  it('declares its contract', async () => {
    const uc = new GetNewsFeed(setup());
    expect(uc).toMatchObject({ name: 'get_news_feed', kind: 'query', context: 'market-data' });
    for (const input of [
      { page: 0 },
      { locale: 'fr' },
      { sentiment: 'great' },
      { limit: 26 },
      { symbol: '' },
    ]) {
      await expect(uc.run(input), JSON.stringify(input)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    }
  });

  it('reads an instrument’s analysed news, counts sentiment and truncates summaries', async () => {
    const deps = setup();
    const out = await new GetNewsFeed(deps).run({ symbol: 'COMI', page: 2, locale: 'ar' });
    expect(deps.research.calls.getNewsFeed).toEqual([
      { assetId: expect.objectContaining({ value: COMI_ID }), locale: 'ar', page: 2, pageSize: 25 },
    ]);
    expect(out).toMatchObject({ ticker: 'COMI', locale: 'ar', page: 2, total: 154, hasMore: false });
    expect(out.sentimentCounts).toEqual({ positive: 1, neutral: 0, negative: 1, unknown: 1 });
    expect(out.items[0]).toMatchObject({
      id: 'a',
      sentiment: 'positive',
      confidence: 'high',
      category: 'Corporate',
      egxOfficial: false,
      aiStatus: 'ok',
      publishedAt: '2026-07-21T08:16:53.000Z',
    });
    expect(out.items[0]?.summary).toHaveLength(301);
    expect(out.items[1]).not.toHaveProperty('summary');
    expect(out.items[2]?.publishedAt).toBeNull();
  });

  it('reads the market feed, filters by sentiment, applies the limit and can omit summaries', async () => {
    const deps = setup();
    const out = await new GetNewsFeed(deps).run({ sentiment: 'negative', contentChars: 0 });
    expect(deps.research.calls.getNewsFeed[0]).toEqual({
      assetId: undefined,
      locale: 'en',
      page: 1,
      pageSize: 25,
    });
    expect(out.ticker).toBeNull();
    expect(out.items.map((i) => i.id)).toEqual(['b']);
    expect(out.sentimentCounts.positive).toBe(1);
    const limited = await new GetNewsFeed(deps).run({ limit: 1 });
    expect(limited.items).toHaveLength(1);
    expect(limited.hasMore).toBe(true);
    expect(limited.items[0]).not.toHaveProperty('summary', undefined);
  });
});
