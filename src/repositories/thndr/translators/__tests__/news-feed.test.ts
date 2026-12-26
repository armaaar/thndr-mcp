import { describe, expect, it } from 'vitest';
import { toAnalysedArticle, toAnalysedNewsPage } from '../research';

const ARTICLE = {
  key: 'https://alborsaanews.com/?p=1',
  title: 'عنوان',
  title_i18n: { ar: 'عنوان', en: 'Short selling launched' },
  summary_i18n: { ar: 'ملخص', en: '  The FRA launched short selling.  ' },
  link: 'https://alborsaanews.com/2026/12/17/1',
  source: 'Al Borsa News',
  published_at: '2026-12-17T08:54:29Z',
  added_at: '2026-12-17T09:00:00Z',
  market: 'egypt',
  tickers: ['COMI', '', 'HRHO'],
  sentiment: 'Positive',
  confidence: 'high',
  category: 'Economic',
  scope: 'local',
  is_egx_official: false,
  ai_status: 'ok',
};

describe('news feed translators', () => {
  it('maps an analysed article in the asked language', () => {
    const en = toAnalysedArticle(ARTICLE, 'en');
    expect(en).toMatchObject({
      id: ARTICLE.key,
      title: 'Short selling launched',
      content: 'The FRA launched short selling.',
      source: 'Al Borsa News',
      tickers: ['COMI', 'HRHO'],
      analysis: {
        sentiment: 'positive',
        confidence: 'high',
        category: 'Economic',
        scope: 'local',
        egxOfficial: false,
        aiStatus: 'ok',
      },
    });
    expect(en?.publishedAt?.toISOString()).toBe('2026-12-17T08:54:29.000Z');
    expect(Object.isFrozen(en?.analysis)).toBe(true);
    expect(toAnalysedArticle(ARTICLE, 'ar')).toMatchObject({ title: 'عنوان', content: 'ملخص' });
  });

  it('falls back to the plain title, English summary and added_at; unknown values become null', () => {
    const out = toAnalysedArticle(
      {
        key: 'k',
        title: 'Plain',
        title_i18n: null,
        summary_i18n: { en: 'English only' },
        published_at: null,
        added_at: '2026-12-18T11:04:39Z',
        tickers: null,
        sentiment: 'Mixed',
        is_egx_official: null,
      },
      'ar',
    );
    expect(out).toMatchObject({ title: 'Plain', content: 'English only', tickers: [] });
    expect(out?.publishedAt?.toISOString()).toBe('2026-12-18T11:04:39.000Z');
    expect(out?.analysis).toEqual({
      sentiment: null,
      confidence: null,
      category: null,
      scope: null,
      egxOfficial: null,
      aiStatus: null,
    });
    expect(toAnalysedArticle({ key: 'k' }, 'en')).toMatchObject({ title: '', content: '' });
    expect(toAnalysedArticle({ title: 'no key' }, 'en')).toBeNull();
    expect(toAnalysedArticle(null, 'en')).toBeNull();
  });

  it('maps a page and tolerates missing parts', () => {
    const page = toAnalysedNewsPage(
      { count: 154, next: 'https://next', results: [ARTICLE, { title: 'x' }] },
      'en',
    );
    expect(page.total).toBe(154);
    expect(page.hasMore).toBe(true);
    expect(page.articles).toHaveLength(1);
    expect(toAnalysedNewsPage(null, 'en')).toEqual({ total: null, hasMore: false, articles: [] });
  });
});
