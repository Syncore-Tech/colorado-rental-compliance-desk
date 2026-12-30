import { describe, expect, it } from 'vitest';
import { RULES, type ClockId } from '../rules.config';
import {
  clocksFor,
  clockStatus,
  describeRemaining,
  dueDateFor,
  retentionUntil,
} from '../src/lib/deadlines';
import type { Application } from '../src/lib/types';
import { makeApp } from './helpers';

function clock(app: Application, id: ClockId, today: string) {
  const found = clocksFor(app, today).find((c) => c.id === id);
  if (!found) throw new Error(`No ${id} clock`);
  return found;
}

describe('due dates', () => {
  it.each([
    ['adverseNotice', '2027-03-03'], // 30 days
    ['toolQuestions', '2027-02-16'], // 15 days
    ['reviewConfirm', '2027-02-11'], // 10 days
    ['reviewFinish', '2027-03-18'], // 45 days
  ] as const)('%s from 2027-02-01 is due %s', (id, due) => {
    expect(dueDateFor(id, '2027-02-01')).toBe(due);
  });

  it('handles month ends and leap years', () => {
    expect(dueDateFor('adverseNotice', '2027-01-31')).toBe('2027-03-02');
    expect(dueDateFor('adverseNotice', '2028-01-31')).toBe('2028-03-01');
    expect(dueDateFor('reviewFinish', '2027-12-31')).toBe('2028-02-14');
  });

  it('reads the day counts from the config', () => {
    const rules = {
      ...RULES,
      clocks: { ...RULES.clocks, adverseNotice: { ...RULES.clocks.adverseNotice, days: 7 } },
    };
    expect(dueDateFor('adverseNotice', '2027-02-01', rules)).toBe('2027-02-08');
    expect(clocksFor(makeApp(), '2027-02-01', rules)[0]?.dueDate).toBe('2027-02-08');
  });
});

describe('retention', () => {
  it('is three years after the decision', () => {
    expect(retentionUntil('2027-02-01')).toBe('2030-02-01');
    expect(retentionUntil('2028-02-29')).toBe('2031-02-28');
  });
});

describe('status', () => {
  const due = '2027-03-03';

  it('goes from upcoming to due soon to overdue', () => {
    expect(clockStatus(due, null, '2027-02-25', 5)).toBe('upcoming');
    expect(clockStatus(due, null, '2027-02-26', 5)).toBe('due_soon');
    expect(clockStatus(due, null, '2027-03-03', 5)).toBe('due_soon');
    expect(clockStatus(due, null, '2027-03-04', 5)).toBe('overdue');
  });

  it('reports days remaining', () => {
    expect(describeRemaining(clock(makeApp(), 'adverseNotice', '2027-03-02'))).toBe('1 day left');
    expect(describeRemaining(clock(makeApp(), 'adverseNotice', '2027-03-03'))).toBe('Due today');
    expect(describeRemaining(clock(makeApp(), 'adverseNotice', '2027-03-05'))).toBe(
      '2 days overdue',
    );
  });

  it('is done once recorded, and flags late completion', () => {
    const onTime = makeApp({ events: { adverseNoticeSentOn: '2027-03-03' } });
    expect(clock(onTime, 'adverseNotice', '2027-06-01')).toMatchObject({
      status: 'done',
      completedLate: false,
    });
    const late = makeApp({ events: { adverseNoticeSentOn: '2027-03-04' } });
    expect(clock(late, 'adverseNotice', '2027-06-01')).toMatchObject({
      status: 'done',
      completedLate: true,
    });
  });

  it('ignores a notice sent before the current decision', () => {
    const app = makeApp({ events: { adverseNoticeSentOn: '2027-01-20' } });
    expect(clock(app, 'adverseNotice', '2027-02-02').status).toBe('upcoming');
  });
});

describe('which clocks run', () => {
  const ids = (app: Application) => clocksFor(app, '2027-02-10').map((c) => c.id);

  it('runs the notice clock for denials and worse terms only', () => {
    expect(ids(makeApp())).toEqual(['adverseNotice']);
    expect(ids(makeApp({ decision: 'approved_worse_terms' }))).toEqual(['adverseNotice']);
    expect(ids(makeApp({ decision: 'approved' }))).toEqual([]);
    expect(ids(makeApp({ decision: 'pending', decisionDate: null }))).toEqual([]);
  });

  it('runs no clocks when no automated tool was used', () => {
    expect(ids(makeApp({ automatedToolUsed: false }))).toEqual([]);
  });

  it('starts question and review clocks from the date received', () => {
    const app = makeApp({
      events: { questionsReceivedOn: '2027-02-05', reviewRequestedOn: '2027-02-06' },
    });
    expect(clock(app, 'toolQuestions', '2027-02-10').dueDate).toBe('2027-02-20');
    expect(clock(app, 'reviewConfirm', '2027-02-10').dueDate).toBe('2027-02-16');
    expect(clock(app, 'reviewFinish', '2027-02-10').dueDate).toBe('2027-03-23');
  });

  it('marks decisions made before the law takes effect', () => {
    const before = makeApp({ applicationDate: '2026-12-01', decisionDate: '2026-12-31' });
    const onDay = makeApp({ applicationDate: '2026-12-01', decisionDate: '2027-01-01' });
    expect(clock(before, 'adverseNotice', '2027-01-02').beforeEffectiveDate).toBe(true);
    expect(clock(onDay, 'adverseNotice', '2027-01-02').beforeEffectiveDate).toBe(false);
  });
});
