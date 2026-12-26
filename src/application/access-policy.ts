import type { UseCase } from './use-case';

/** Which kinds of use case a deployment exposes (privacy mode, ADR 0024). */
export interface AccessPolicy {
  /** Portfolio tools and personal engagement use cases (notifications). */
  readonly accountAccess: boolean;
}

/** Engagement use cases that read or change personal account data (notifications carry fills and transfers). */
export const PERSONAL_ENGAGEMENT: ReadonlySet<string> = new Set([
  'get_notifications',
  'mark_notifications_read',
]);

/** Whether `useCase` is exposed under `policy`. */
export function isAllowed(useCase: UseCase, policy: AccessPolicy): boolean {
  if (!policy.accountAccess) {
    if (useCase.context === 'portfolio') return false;
    if (PERSONAL_ENGAGEMENT.has(useCase.name)) return false;
  }
  return true;
}

/**
 * The use cases a deployment exposes. Filtering happens before any delivery mechanism sees the list, so a removed use
 * case is not a denied tool: it does not exist for the MCP server or the CLI.
 */
export function applyAccessPolicy<T extends UseCase>(useCases: readonly T[], policy: AccessPolicy): T[] {
  return useCases.filter((useCase) => isAllowed(useCase, policy));
}
