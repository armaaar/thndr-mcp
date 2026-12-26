import { z } from 'zod';
import {
  type AnalysedArticle,
  NEWS_LOCALES,
  NEWS_SENTIMENTS,
  type NewsLocale,
  type NewsSentiment,
} from '../../../domain/market-data/research';
import { pageInput } from '../../inputs';
import { type InputOf, Query } from '../../use-case';
import type { MarketDataDependencies } from '../dependencies';

/** Articles per page asked of Thndr. */
const PAGE_SIZE = 25;
const DEFAULT_CONTENT_CHARS = 300;

const input = {
  symbol: z
    .string()
    .min(1)
    .optional()
    .describe('EGX ticker (e.g. "COMI") or Thndr asset id; omit for Egypt’s market-wide feed'),
  page: pageInput.describe('Page number (25 articles per page, newest first)'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(PAGE_SIZE)
    .default(PAGE_SIZE)
    .describe('Return only the first N articles of the page (1–25, default 25)'),
  sentiment: z
    .enum(NEWS_SENTIMENTS)
    .optional()
    .describe('Keep only articles Thndr reads as "positive", "neutral" or "negative" (within the page)'),
  locale: z.enum(NEWS_LOCALES).default('en').describe('"en" (default) or "ar" for title and summary'),
  contentChars: z
    .number()
    .int()
    .min(0)
    .max(5_000)
    .default(DEFAULT_CONTENT_CHARS)
    .describe(`Truncate each summary to N characters (default ${DEFAULT_CONTENT_CHARS}; 0 omits it)`),
};

export interface NewsFeedItemView {
  id: string;
  title: string;
  summary?: string;
  source: string | null;
  link: string | null;
  publishedAt: string | null;
  tickers: readonly string[];
  sentiment: NewsSentiment | null;
  confidence: string | null;
  category: string | null;
  scope: string | null;
  egxOfficial: boolean | null;
  aiStatus: string | null;
}

export interface NewsFeedView {
  ticker: string | null;
  locale: NewsLocale;
  page: number;
  total: number | null;
  hasMore: boolean;
  /** Sentiment of the page's articles before the `sentiment` filter and `limit`. */
  sentimentCounts: Record<NewsSentiment | 'unknown', number>;
  items: NewsFeedItemView[];
}

export class GetNewsFeed extends Query<typeof input, NewsFeedView> {
  readonly name = 'get_news_feed';
  readonly title = 'News feed with sentiment';
  readonly description =
    'Egypt only: ThndrX’s analysed news feed, newest first, for one instrument or market-wide, with Thndr’s AI ' +
    'reading of each article — sentiment (positive / neutral / negative), confidence, category, scope (e.g. global, ' +
    'local) and whether it is an official EGX disclosure — plus the tickers it concerns and a summary. ' +
    '`sentimentCounts` tallies the page. Information only; sentiment is Thndr’s automated reading, not advice.';
  readonly context = 'market-data';
  readonly input = input;

  constructor(private readonly deps: MarketDataDependencies) {
    super();
  }

  async execute(params: InputOf<typeof input>): Promise<NewsFeedView> {
    const locale = params.locale ?? 'en';
    const page = params.page ?? 1;
    const maxChars = params.contentChars ?? DEFAULT_CONTENT_CHARS;
    const instrument = params.symbol ? await this.deps.resolver.resolve(params.symbol, 'egypt') : null;
    const result = await this.deps.research.getNewsFeed({
      assetId: instrument?.id,
      locale,
      page,
      pageSize: PAGE_SIZE,
    });
    const sentimentCounts = { positive: 0, neutral: 0, negative: 0, unknown: 0 };
    for (const article of result.articles) sentimentCounts[article.analysis.sentiment ?? 'unknown'] += 1;
    const kept = params.sentiment
      ? result.articles.filter((a) => a.analysis.sentiment === params.sentiment)
      : result.articles;
    const limit = Math.min(Math.max(params.limit ?? PAGE_SIZE, 1), PAGE_SIZE);
    return {
      ticker: instrument?.ticker.value ?? null,
      locale,
      page,
      total: result.total,
      hasMore: result.hasMore || kept.length > limit,
      sentimentCounts,
      items: kept.slice(0, limit).map((a) => toItem(a, maxChars)),
    };
  }
}

function toItem(article: AnalysedArticle, maxChars: number): NewsFeedItemView {
  const summary =
    article.content.length > maxChars ? `${article.content.slice(0, maxChars).trimEnd()}…` : article.content;
  return {
    id: article.id,
    title: article.title,
    ...(maxChars > 0 && summary ? { summary } : {}),
    source: article.source,
    link: article.link,
    publishedAt: article.publishedAt?.toISOString() ?? null,
    tickers: article.tickers,
    ...article.analysis,
  };
}
