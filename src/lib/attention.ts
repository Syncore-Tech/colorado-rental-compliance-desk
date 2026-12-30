/** What the landlord should deal with next, most urgent first. No DOM. */
import type { IsoDate } from './dates';
import { clocksFor, compareClocks, isOpen, type Clock } from './deadlines';
import { documentGivenOn, whyUnavailable, type DocumentKind } from './documents';
import type { Application } from './types';

export type AttentionItem =
  | { kind: 'clock'; app: Application; clock: Clock }
  | { kind: 'document'; app: Application; document: DocumentKind }
  | { kind: 'decision'; app: Application };

export interface AppClock {
  app: Application;
  clock: Clock;
}

/** Every clock across all applications, most urgent first. */
export function allClocks(applications: Application[], today: IsoDate): AppClock[] {
  return applications
    .flatMap((app) => clocksFor(app, today).map((clock) => ({ app, clock })))
    .sort((a, b) => compareClocks(a.clock, b.clock));
}

/**
 * Overdue and due-soon clocks, then pending applications (oldest first): a
 * notice that hasn't been given comes before the decision itself.
 */
export function attentionItems(applications: Application[], today: IsoDate): AttentionItem[] {
  const urgent = allClocks(applications, today)
    .filter(({ clock }) => clock.status === 'overdue' || clock.status === 'due_soon')
    .map(({ app, clock }): AttentionItem => ({ kind: 'clock', app, clock }));

  const pending = applications
    .filter((app) => app.decision === 'pending')
    .sort((a, b) => a.applicationDate.localeCompare(b.applicationDate));
  const notices: AttentionItem[] = [];
  const decisions: AttentionItem[] = [];
  for (const app of pending) {
    const missing = (['disclosure', 'tool-notice'] as const).filter(
      (kind) => !whyUnavailable(app, kind) && !documentGivenOn(app, kind),
    );
    for (const document of missing) notices.push({ kind: 'document', app, document });
    if (missing.length === 0) decisions.push({ kind: 'decision', app });
  }
  return [...urgent, ...notices, ...decisions];
}

export function summarize(applications: Application[], today: IsoDate) {
  const open = allClocks(applications, today).filter(({ clock }) => isOpen(clock));
  const count = (status: Clock['status']) => open.filter((c) => c.clock.status === status).length;
  return {
    overdue: count('overdue'),
    dueSoon: count('due_soon'),
    upcoming: count('upcoming'),
    pending: applications.filter((app) => app.decision === 'pending').length,
  };
}
