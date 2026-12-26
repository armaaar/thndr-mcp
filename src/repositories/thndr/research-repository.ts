import { NotFoundError, UpstreamError } from '../../application/errors';
import type {
  AssetYearlyReturnDto,
  FinancialsBatchDto,
  FinancialsDto,
  MacrosDto,
  NewsArticlesResponseDto,
  NewsResponseDto,
  RumbleListDto,
  RumbleMembershipDto,
} from '../../data-sources/thndr/dto/research';
import type { ThndrHttpClient } from '../../data-sources/thndr/http-client';
import { assertNoKrakendError } from '../../data-sources/thndr/krakend';
import type { FinancialMode, FinancialStatements } from '../../domain/market-data/financials';
import type {
  AnalysedNewsPage,
  EconomicIndicators,
  NewsPage,
  YearlyReturn,
} from '../../domain/market-data/research';
import type {
  NewsFeedQuery,
  NewsQuery,
  ResearchRepository,
} from '../../domain/market-data/research-repository';
import type { RumbleItem, RumbleMembership, RumbleSection } from '../../domain/market-data/rumble';
import type { AssetId } from '../../domain/shared-kernel/asset-id';
import type { Market } from '../../domain/shared-kernel/market';
import type { Ticker } from '../../domain/shared-kernel/ticker';
import { accountMarket } from './markets';
import {
  toAnalysedNewsPage,
  toEconomicIndicators,
  toFinancialStatements,
  toFinancialsBatch,
  toNewsPage,
  toRumbleItems,
  toRumbleMembership,
  toYearlyReturn,
} from './translators/research';

/** Rumble through Thndr's KrakenD (ThndrX flag `thndrx_web_rumble_gateway`), reached with the normal session. */
const RUMBLE_GATEWAY = '/krakend-thndr-x/rumble/v1';
const RUMBLE_PATHS: Readonly<Record<RumbleSection, string>> = {
  calls: '/calls',
  'coverage-sectors': '/coverage/sectors',
  portfolios: '/portfolios',
};

const isNotFound = (error: unknown) => error instanceof UpstreamError && error.status === 404;
/** Articles per page, as Thndr's legacy news feed serves them. */
const NEWS_PAGE_SIZE = 25;

/**
 * Adapter for Thndr's research data (docs/api/market-data.md §8, ADR 0018). `api` targets https://prod.thndr.app
 * (news, asset details); `web` targets https://x.thndr.app/api (ThndrX's own routes: financials, macros) and
 * `gateway` the mobile app's KrakenD (https://prod.thndr.app/krakend-thndr-app: per-market news), all with the
 * full-access bearer token.
 */
export class ThndrResearchRepository implements ResearchRepository {
  constructor(
    private readonly api: ThndrHttpClient,
    private readonly web: ThndrHttpClient,
    private readonly gateway: ThndrHttpClient,
  ) {}

  async getFinancials(
    ticker: Ticker,
    mode: FinancialMode,
    dataPointCount?: number,
  ): Promise<FinancialStatements> {
    let data: FinancialsDto;
    try {
      data = await this.web.get<FinancialsDto>('/financials', {
        query: { symbol: ticker.value, mode, dataPointCount },
      });
    } catch (error) {
      if (isNotFound(error)) throw new NotFoundError(`Thndr has no financials for ${ticker.value}.`);
      throw error;
    }
    const statements = toFinancialStatements(data, mode);
    if (Object.keys(statements.series).length === 0) {
      throw new NotFoundError(`Thndr has no financials for ${ticker.value}.`);
    }
    return statements;
  }

  async getFinancialsBatch(
    tickers: readonly Ticker[],
    mode: FinancialMode,
  ): Promise<Map<string, FinancialStatements>> {
    if (tickers.length === 0) return new Map();
    try {
      const data = await this.web.get<FinancialsBatchDto>('/financials', {
        query: { symbols: tickers.map((t) => t.value).join(','), mode },
      });
      return toFinancialsBatch(data, mode);
    } catch (error) {
      // ThndrX treats a failed batch as "no data" ({}); a 404 means none of the symbols is known.
      if (isNotFound(error)) return new Map();
      throw error;
    }
  }

  async getNews(query: NewsQuery): Promise<NewsPage> {
    try {
      if (query.market && !query.assetId) return await this.getMarketNews(query.market, query.page);
      const data = await this.api.get<NewsResponseDto>('/api/post/news/', {
        query: { asset_id: query.assetId?.value, locale: query.locale, page: query.page },
      });
      return toNewsPage(data);
    } catch (error) {
      // Django REST pagination answers 404 ("Invalid page") past the last page.
      if (query.page > 1 && isNotFound(error)) return toNewsPage({ results: [] });
      throw error;
    }
  }

  /**
   * ThndrX 3.11's analysed news: an instrument's from KrakenD `news/v1/articles`, Egypt's market-wide from the app
   * gateway's `explore/v1/news/articles` (both carry sentiment, confidence, category and the EGX-official flag).
   */
  async getNewsFeed(query: NewsFeedQuery): Promise<AnalysedNewsPage> {
    const page = { page: query.page, page_size: query.pageSize };
    try {
      if (query.assetId) {
        const path = '/krakend-thndr-x/news/v1/articles';
        const data = await this.api.get<NewsArticlesResponseDto>(path, {
          query: { asset_id: query.assetId.value, ...page },
        });
        assertNoKrakendError(data, `GET ${path}`);
        return toAnalysedNewsPage(data, query.locale);
      }
      const path = '/explore/v1/news/articles';
      const data = await this.gateway.get<NewsArticlesResponseDto>(path, {
        query: { market: 'egypt', ...page },
      });
      assertNoKrakendError(data, `GET ${path}`);
      return toAnalysedNewsPage(data, query.locale);
    } catch (error) {
      // Django REST pagination answers 404 ("Invalid page") past the last page.
      if (query.page > 1 && isNotFound(error)) return toAnalysedNewsPage({ results: [] }, query.locale);
      throw error;
    }
  }

  /** The gateway's market news (docs/api/mobile-app.md §2.6; same item shape as the legacy feed, live 2026-10-06). */
  private async getMarketNews(market: Market, page: number): Promise<NewsPage> {
    const path = '/news/v1/market';
    const data = await this.gateway.get<NewsResponseDto>(path, {
      query: { markets: accountMarket(market), page, page_size: NEWS_PAGE_SIZE },
    });
    assertNoKrakendError(data, `GET ${path}`);
    return toNewsPage(data);
  }

  /**
   * ThndrX 3.11 serves the macros from KrakenD (`/krakend-thndr-x/macros/v1/egypt`, same shape plus a `gdp` series)
   * and removed the Next.js `/macros` route (404 since 2026-12). The old route stays as a fallback when Thndr answers
   * the KrakenD route with an error; if the fallback fails too, the KrakenD error is the one reported. Auth and
   * network errors are not retried on the old route.
   */
  async getEconomicIndicators(): Promise<EconomicIndicators> {
    const path = '/krakend-thndr-x/macros/v1/egypt';
    try {
      const data = await this.api.get<MacrosDto>(path);
      assertNoKrakendError(data, `GET ${path}`);
      return toEconomicIndicators(data);
    } catch (error) {
      if (!(error instanceof UpstreamError)) throw error;
      try {
        return toEconomicIndicators(await this.web.get<MacrosDto>('/macros'));
      } catch {
        throw error;
      }
    }
  }

  async getRumbleMembership(): Promise<RumbleMembership> {
    const path = `${RUMBLE_GATEWAY}/membership`;
    const data = await this.api.get<RumbleMembershipDto>(path);
    assertNoKrakendError(data, `GET ${path}`);
    return toRumbleMembership(data);
  }

  async getRumbleItems(section: RumbleSection): Promise<RumbleItem[]> {
    const path = `${RUMBLE_GATEWAY}${RUMBLE_PATHS[section]}`;
    const data = await this.api.get<RumbleListDto>(path);
    // A missing entitlement arrives as `error_rumble` (403 NOT_ENOUGH_ENTITLEMENTS) inside an HTTP 200.
    assertNoKrakendError(data, `GET ${path}`);
    return toRumbleItems(data);
  }

  async getYearlyReturn(id: AssetId): Promise<YearlyReturn | null> {
    const data = await this.api.get<AssetYearlyReturnDto>(
      `/assets-service/assets/${encodeURIComponent(id.value)}`,
      {
        query: { include_yearly_return: true },
      },
    );
    return toYearlyReturn(data);
  }
}
