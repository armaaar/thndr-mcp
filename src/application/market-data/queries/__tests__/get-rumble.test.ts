import { describe, expect, it } from 'vitest';
import { FakeResearchRepository } from '../../../../__tests__/support/fake-research';
import { UpstreamError } from '../../../errors';
import type { MarketDataDependencies } from '../../dependencies';
import { GetRumble } from '../get-rumble';

function build() {
  const research = new FakeResearchRepository();
  const useCase = new GetRumble({ research } as unknown as MarketDataDependencies);
  return { research, useCase };
}

describe('GetRumble', () => {
  it('answers access none without asking for content when the account is not linked', async () => {
    const { research, useCase } = build();
    const out = await useCase.run({});
    expect(out).toMatchObject({
      section: 'calls',
      access: 'none',
      plan: null,
      linkStatus: 'NOT_LINKED',
      count: 0,
    });
    expect(out.note).toContain('NOT_LINKED');
    expect(research.calls.getRumbleItems).toEqual([]);
  });

  it('says unknown when Thndr gives no link status', async () => {
    const { research, useCase } = build();
    research.rumbleMembership = { access: null, linkStatus: null };
    expect((await useCase.run({})).note).toContain('unknown');
  });

  it('returns the section items when entitled', async () => {
    const { research, useCase } = build();
    research.rumbleMembership = { access: 'PRO', linkStatus: 'LINKED' };
    research.rumbleItems = { portfolios: [{ id: 'p1', name: 'Growth' }] };
    const out = await useCase.run({ section: 'portfolios' });
    expect(out).toEqual({
      section: 'portfolios',
      access: 'granted',
      plan: 'PRO',
      linkStatus: 'LINKED',
      count: 1,
      items: [{ id: 'p1', name: 'Growth' }],
      note: null,
    });
    expect(research.calls.getRumbleItems).toEqual(['portfolios']);
  });

  it('turns a missing entitlement into access none and rethrows other errors', async () => {
    const { research, useCase } = build();
    research.rumbleMembership = { access: 'BASIC', linkStatus: 'LINKED' };
    research.failures.getRumbleItems = new UpstreamError('refused', 403, 'NOT_ENOUGH_ENTITLEMENTS');
    expect(await useCase.run({ section: 'coverage-sectors' })).toMatchObject({
      access: 'none',
      plan: 'BASIC',
      note: expect.stringContaining('NOT_ENOUGH_ENTITLEMENTS'),
    });
    research.failures.getRumbleItems = new UpstreamError('down', 503);
    await expect(useCase.run({})).rejects.toThrow('down');
  });

  it('rejects unknown sections', async () => {
    await expect(build().useCase.run({ section: 'secrets' })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });
});
