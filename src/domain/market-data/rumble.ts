/**
 * Rumble (Thndr's research partner: expert calls, coverage, model portfolios), served since ThndrX 3.11 through Thndr's
 * own gateway with the normal session. Content needs a linked Rumble subscription.
 */

/** Rumble content sections the gateway serves. */
export const RUMBLE_SECTIONS = ['calls', 'coverage-sectors', 'portfolios'] as const;
export type RumbleSection = (typeof RUMBLE_SECTIONS)[number];

/**
 * Whether this Thndr account can read Rumble content. Only the access level and the link state are kept: the Rumble
 * e-mail, user id and billing date are personal and never leave the repository.
 */
export interface RumbleMembership {
  /** Thndr's access level when linked and entitled (e.g. a plan name), otherwise null. */
  readonly access: string | null;
  /** `LINKED`, `NOT_LINKED`… as Thndr reports it; null when absent. */
  readonly linkStatus: string | null;
}

/** One Rumble item (a call, a sector, a portfolio) as Thndr sends it. */
export type RumbleItem = Readonly<Record<string, unknown>>;
