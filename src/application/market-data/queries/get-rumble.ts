import { z } from 'zod';
import { RUMBLE_SECTIONS, type RumbleItem } from '../../../domain/market-data/rumble';
import { UpstreamError } from '../../errors';
import { type InputOf, Query } from '../../use-case';
import type { MarketDataDependencies } from '../dependencies';

const input = {
  section: z
    .enum(RUMBLE_SECTIONS)
    .default('calls')
    .describe('Rumble section: "calls" (expert calls, default), "coverage-sectors" or "portfolios"'),
};

/** Thndr's answer when the account has no Rumble subscription. */
const NO_ENTITLEMENT = 'NOT_ENOUGH_ENTITLEMENTS';

export interface RumbleView {
  section: (typeof RUMBLE_SECTIONS)[number];
  /** `granted` when the items below are Rumble's; `none` when this account cannot read Rumble content. */
  access: 'granted' | 'none';
  /** Thndr's Rumble plan name when entitled, else null. */
  plan: string | null;
  linkStatus: string | null;
  count: number;
  items: RumbleItem[];
  /** Why there are no items, when access is `none`. */
  note: string | null;
}

export class GetRumble extends Query<typeof input, RumbleView> {
  readonly name = 'get_rumble';
  readonly title = 'Rumble research';
  readonly description =
    "Rumble (Thndr's research partner) through Thndr's gateway: expert calls, covered sectors or model portfolios, " +
    'as Thndr sends them. Needs a Rumble subscription linked in ThndrX; without one it answers access "none" with ' +
    "the link status instead of an empty list. Calls and portfolios are Rumble's own content, returned as " +
    'information only.';
  readonly context = 'market-data';
  readonly input = input;

  constructor(private readonly deps: MarketDataDependencies) {
    super();
  }

  async execute(params: InputOf<typeof input>): Promise<RumbleView> {
    // `run` applies the default; a direct `execute` call may omit it.
    const section = params.section ?? 'calls';
    const membership = await this.deps.research.getRumbleMembership();
    const none = (note: string): RumbleView => ({
      section,
      access: 'none',
      plan: membership.access,
      linkStatus: membership.linkStatus,
      count: 0,
      items: [],
      note,
    });
    if (membership.access === null) {
      return none(
        `This Thndr account has no Rumble access (link status ${membership.linkStatus ?? 'unknown'}). ` +
          'Link a Rumble subscription in ThndrX to read Rumble content.',
      );
    }
    try {
      const items = await this.deps.research.getRumbleItems(section);
      return {
        section,
        access: 'granted',
        plan: membership.access,
        linkStatus: membership.linkStatus,
        count: items.length,
        items,
        note: null,
      };
    } catch (error) {
      if (error instanceof UpstreamError && error.upstreamCode === NO_ENTITLEMENT) {
        return none(`Rumble refused ${section} for this plan (${NO_ENTITLEMENT}).`);
      }
      throw error;
    }
  }
}
