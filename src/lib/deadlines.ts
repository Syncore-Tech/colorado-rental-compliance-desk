/**
 * Deadline logic. Pure functions, no DOM. Every day count comes from
 * rules.config.ts; pass a different config to test other values.
 */
import { DUE_SOON_DAYS, RULES, type ClockId, type RulesConfig } from '../../rules.config';
import { addDays, addYears, daysBetween, type IsoDate } from './dates';
import { isAdverse, type Application, type EventKey } from './types';

/** `stopped`: a review clock left open when the decision was changed to approved. */
export type ClockStatus = 'overdue' | 'due_soon' | 'upcoming' | 'stopped' | 'done';

export interface Clock {
  id: ClockId;
  label: string;
  startDate: IsoDate;
  dueDate: IsoDate;
  completedOn: IsoDate | null;
  /** Days until the due date. 0 = due today, negative = overdue. */
  daysRemaining: number;
  status: ClockStatus;
  /** Completed, but after the due date. */
  completedLate: boolean;
  /** The decision predates the law, so the clock is shown for practice only. */
  beforeEffectiveDate: boolean;
}

/** Which recorded date closes each clock. */
export const COMPLETION_EVENT: Record<ClockId, EventKey> = {
  adverseNotice: 'adverseNoticeSentOn',
  toolQuestions: 'questionsAnsweredOn',
  reviewConfirm: 'reviewConfirmedOn',
  reviewFinish: 'reviewCompletedOn',
};

const CLOCK_ORDER: ClockId[] = ['adverseNotice', 'toolQuestions', 'reviewConfirm', 'reviewFinish'];

export function dueDateFor(id: ClockId, startDate: IsoDate, rules: RulesConfig = RULES): IsoDate {
  return addDays(startDate, rules.clocks[id].days);
}

export function clockStatus(
  dueDate: IsoDate,
  completedOn: IsoDate | null,
  today: IsoDate,
  dueSoonDays: number = DUE_SOON_DAYS,
): ClockStatus {
  if (completedOn) return 'done';
  const remaining = daysBetween(today, dueDate);
  if (remaining < 0) return 'overdue';
  return remaining <= dueSoonDays ? 'due_soon' : 'upcoming';
}

function startDateFor(id: ClockId, app: Application): IsoDate | null {
  // These clocks come from the automated-tool law only.
  if (!app.automatedToolUsed) return null;
  switch (id) {
    case 'adverseNotice':
      return isAdverse(app.decision) ? app.decisionDate : null;
    case 'toolQuestions':
      return app.events.questionsReceivedOn ?? null;
    case 'reviewConfirm':
    case 'reviewFinish':
      return app.events.reviewRequestedOn ?? null;
  }
}

/** All clocks running (or finished) for one application. */
export function clocksFor(app: Application, today: IsoDate, rules: RulesConfig = RULES): Clock[] {
  return CLOCK_ORDER.flatMap((id) => {
    const startDate = startDateFor(id, app);
    if (!startDate) return [];

    const dueDate = dueDateFor(id, startDate, rules);
    const recorded = app.events[COMPLETION_EVENT[id]] ?? null;
    // A completion dated before the clock started belongs to an earlier
    // decision or request, so it does not close this one.
    const completedOn = recorded && recorded >= startDate ? recorded : null;

    // An approval replaces the outcome the review was about. The clock is kept,
    // marked as stopped, so the request never silently disappears.
    const stopped =
      !completedOn &&
      app.decision === 'approved' &&
      (id === 'reviewConfirm' || id === 'reviewFinish');

    return [
      {
        id,
        label: rules.clocks[id].label,
        startDate,
        dueDate,
        completedOn,
        daysRemaining: daysBetween(today, dueDate),
        status: stopped ? 'stopped' : clockStatus(dueDate, completedOn, today),
        completedLate: completedOn !== null && completedOn > dueDate,
        beforeEffectiveDate:
          (app.decisionDate ?? startDate) < rules.automatedToolLaw.effectiveDate,
      },
    ];
  });
}

/** Still counting down, or overdue. */
export function isOpen(clock: Clock): boolean {
  return clock.status !== 'done' && clock.status !== 'stopped';
}

const URGENCY: Record<ClockStatus, number> = {
  overdue: 0,
  due_soon: 1,
  upcoming: 2,
  stopped: 3,
  done: 4,
};

/** Most urgent first; finished clocks last. */
export function compareClocks(a: Clock, b: Clock): number {
  return URGENCY[a.status] - URGENCY[b.status] || a.dueDate.localeCompare(b.dueDate);
}

export function retentionUntil(decisionDate: IsoDate, rules: RulesConfig = RULES): IsoDate {
  return addYears(decisionDate, rules.retentionYears);
}

export function describeRemaining(clock: Clock): string {
  if (clock.completedOn) return clock.completedLate ? 'Done late' : 'Done';
  if (clock.status === 'stopped') return 'Stopped';
  const n = Math.abs(clock.daysRemaining);
  const days = `${n} ${n === 1 ? 'day' : 'days'}`;
  if (clock.daysRemaining === 0) return 'Due today';
  return clock.daysRemaining < 0 ? `${days} overdue` : `${days} left`;
}
