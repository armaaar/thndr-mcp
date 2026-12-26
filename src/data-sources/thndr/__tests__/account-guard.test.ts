import { describe, expect, it, vi } from 'vitest';
import { fakeFetch, json } from '../../../__tests__/support/fake-fetch';
import { AccessDeniedError } from '../../../application/errors';
import { ACCOUNT_KEY_RE, isAccountPath, stripAccountKeys } from '../account-guard';
import { ThndrHttpClient } from '../http-client';

/** Account endpoints ThndrX calls (portfolio repository paths plus the web app's own calls seen in a live capture). */
const ACCOUNT_PATHS = [
  '/market-service/accounts/wallet-and-portfolio',
  '/market-service/v3/orders?page=1',
  '/market-service/realized-returns',
  '/market-service/trading-journals/full-trades',
  '/trading-journals/v1/grouped-sells',
  '/trading-journals/v1/trading-metrics',
  '/funding-service/account-activities',
  '/savings/v1/clouds',
  '/savings/v1/clouds-stats',
  '/portfolio/v1/position/abc',
  '/market-service/max-cash-and-units',
  '/market-service/waived-commissions',
  '/payments/v1/subscriptions',
  '/notifications/v1',
  '/workspaces/account?_rsc=1',
];

/** Market, research and engagement paths that must stay reachable in privacy mode. */
const PUBLIC_PATHS = [
  '/assets-service/assets/marketwatch?market=egypt',
  '/securities/v1/marketwatch?market=egypt',
  '/securities/v1/details',
  '/securities/v2/price?asset_id=a',
  '/feed/advanced-charts/v2/comi/trades',
  '/market-depth/abc',
  '/market-depth/v3/trades-book/abc',
  '/market-service/markets/status',
  '/market-service/markets/hours',
  '/assets-service/assets/market-indicators',
  '/assets-service/assets/rank',
  '/users-service/watchlists',
  '/users-service/screeners',
  '/price-alerts/v1/alerts',
  '/macros/v1/egypt',
  '/financials?mode=peers',
  '/explore/v1/assets/trending',
  '/compliance-service/eligibilities/v2/visible-markets',
  '/api/thndrx/portfolios/12/updates',
  '/news/v1/articles?page=1',
  '/explore/v1/news/articles',
  '/rumble/v1/membership',
  '/rumble/v1/calls?page=1',
  '/rumble/v1/coverage/sectors',
  '/rumble/v1/portfolios',
];

describe('isAccountPath', () => {
  it.each(ACCOUNT_PATHS)('denies %s', (path) => expect(isAccountPath(path)).toBe(true));
  it.each(PUBLIC_PATHS)('allows %s', (path) => expect(isAccountPath(path)).toBe(false));
  it('ignores the query string and case', () => {
    expect(isAccountPath('/Market-Service/ACCOUNTS/x')).toBe(true);
    expect(isAccountPath('/assets-service/assets/search?query=orders')).toBe(false);
  });
});

describe('stripAccountKeys', () => {
  it('removes account keys at any depth and keeps market fields', () => {
    const payload = {
      cash: 1,
      data: [{ available_cash: 2, buying_power: 3, last_price: 4, avg_30_day: 5, total_bids: 6 }],
      nested: { wallet: { x: 1 }, cash_balance: 7, keep: { balance: 8, bid_volume: 9 } },
    };
    expect(stripAccountKeys(payload)).toBe(6);
    expect(payload).toEqual({
      data: [{ last_price: 4, avg_30_day: 5, total_bids: 6 }],
      nested: { keep: { bid_volume: 9 } },
    });
  });

  it('leaves scalars and null alone', () => {
    expect(stripAccountKeys(null)).toBe(0);
    expect(stripAccountKeys('cash')).toBe(0);
    expect(stripAccountKeys(3)).toBe(0);
  });

  it('never matches market watch or financials fields', () => {
    for (const key of [
      'ask_price',
      'avg_change',
      'price_anchor_1w',
      'total_buy',
      'listed_shares',
      'pe_ratio',
      'cash_ratio',
      'total_cash_and_cash_equivalents',
    ]) {
      expect(ACCOUNT_KEY_RE.test(key)).toBe(false);
    }
  });
});

describe('ThndrHttpClient guard', () => {
  const tokens = { getAccessToken: vi.fn(async () => 'T'), invalidate: vi.fn() };

  it('refuses denied paths and strips account keys from allowed ones', async () => {
    const fetch = fakeFetch(() => json({ assets: [{ last_price: 1, cash: 2 }] }));
    const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const client = new ThndrHttpClient({
      baseUrl: 'https://api.test',
      fetch,
      tokenProvider: tokens,
      runtimeVersion: '1',
      logger,
      guard: { denyPath: isAccountPath, stripKeys: ACCOUNT_KEY_RE },
    });
    await expect(client.get('/market-service/accounts/wallet-and-portfolio')).rejects.toThrow(
      /unset THNDR_ACCOUNT/,
    );
    await expect(client.post('/notifications/v1/read', {})).rejects.toBeInstanceOf(AccessDeniedError);
    expect(fetch.calls).toHaveLength(0);
    expect(await client.get('/assets-service/assets/marketwatch')).toEqual({ assets: [{ last_price: 1 }] });
    expect(logger.info).toHaveBeenCalledWith('thndr: privacy mode removed account keys', expect.anything());
  });

  it('logs nothing when there was nothing to strip', async () => {
    const fetch = fakeFetch(() => json({ last_price: 1 }));
    const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const client = new ThndrHttpClient({
      baseUrl: 'https://api.test',
      fetch,
      tokenProvider: tokens,
      runtimeVersion: '1',
      logger,
      guard: { stripKeys: ACCOUNT_KEY_RE },
    });
    await client.get('/x');
    expect(logger.info).not.toHaveBeenCalled();
  });
});
