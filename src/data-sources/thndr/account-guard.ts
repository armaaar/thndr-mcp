/**
 * Privacy-mode guard (THNDR_ACCOUNT=off): which Thndr paths read or change personal account data, and which response
 * keys carry it. Built from the ThndrX endpoint list and a live read-only capture of what the web app calls by itself
 * (wallet, orders, positions, cash checks, savings, subscriptions, commissions, notifications).
 */

/** Path segments that only exist on account endpoints. A path is personal when any of its segments is one of these. */
const ACCOUNT_SEGMENTS: ReadonlySet<string> = new Set([
  'account',
  'accounts',
  'account-activities',
  'wallet-and-portfolio',
  'orders',
  'order',
  'positions',
  'position',
  'portfolio',
  'realized-returns',
  'trading-journals',
  'full-trades',
  'grouped-sells',
  'trading-metrics',
  'funding-service',
  'savings',
  'clouds',
  'clouds-stats',
  'max-cash-and-units',
  'waived-commissions',
  'calculate-fees',
  'subscription',
  'subscriptions',
  'notifications',
]);

/** Whether `path` (with or without a query string) is an account endpoint. */
export function isAccountPath(path: string): boolean {
  const bare = path.split(/[?#]/, 1)[0] ?? '';
  return bare
    .toLowerCase()
    .split('/')
    .some((segment) => ACCOUNT_SEGMENTS.has(segment) || segment.startsWith('max-cash'));
}

/**
 * Response keys that carry money held in the account. Market fields (prices, volumes, averages) never match, and
 * neither do ratios such as the financials' `cash_ratio`.
 */
export const ACCOUNT_KEY_RE =
  /^(?![a-z0-9_]*_ratio$)(cash|cash_[a-z0-9_]*|[a-z0-9_]*_cash|balance|balance_[a-z0-9_]*|[a-z0-9_]*_balance|buying_power|purchasing_power|wallet|wallet_[a-z0-9_]*|portfolio_value|cost_basis|average_cost|avg_cost)$/i;

/**
 * Removes every account key from `payload`, at any depth, in place. Returns how many keys were removed, so the caller
 * can log a backstop hit (a hit means an account field reached a market endpoint).
 */
export function stripAccountKeys(payload: unknown, keyRe: RegExp = ACCOUNT_KEY_RE): number {
  let removed = 0;
  const visit = (node: unknown, depth: number): void => {
    if (depth > 64 || node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    const record = node as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (keyRe.test(key)) {
        delete record[key];
        removed += 1;
      } else visit(record[key], depth + 1);
    }
  };
  visit(payload, 0);
  return removed;
}
