import { describe, expect, it } from 'vitest';
import { clocksFor } from '../src/lib/deadlines';
import { buildDocument, documentGivenOn, whyUnavailable } from '../src/lib/documents';
import { csvCell, entryRetentionUntil, toCsv, toJson } from '../src/lib/export';
import { recordEvent, saveApplication, validateDetails, validateEvent } from '../src/lib/records';
import { sampleState } from '../src/lib/seed';
import type { Application, AppState } from '../src/lib/types';
import { html } from '../src/ui/html';
import { makeApp } from './helpers';

const TODAY = '2027-02-10';
const NOW = '2027-02-10T12:00:00.000Z';
const stateWith = (app = makeApp()): AppState => ({ version: 1, applications: [app], log: [] });

describe('records', () => {
  it('logs a new decision and keeps events when editing', () => {
    const app = makeApp({
      decision: 'pending',
      decisionDate: null,
      events: { disclosureGivenOn: '2027-01-15' },
    });
    const { state } = saveApplication(
      stateWith(app),
      app.id,
      { ...app, decision: 'denied', decisionDate: '2027-02-09' },
      NOW,
    );
    expect(state.applications[0]?.events.disclosureGivenOn).toBe('2027-01-15');
    expect(state.log.map((e) => e.type)).toEqual(['application', 'decision']);
    expect(state.log[1]).toMatchObject({ recordedAt: NOW, decisionDate: '2027-02-09' });
  });

  it('does not log a save without changes', () => {
    const app = makeApp();
    expect(saveApplication(stateWith(app), app.id, app, NOW).state.log).toEqual([]);
  });

  it('drops fields that do not apply', () => {
    const { state } = saveApplication(
      { version: 1, applications: [], log: [] },
      null,
      makeApp({ decision: 'pending', worseTermsDetails: 'x', automatedToolUsed: false }),
      NOW,
    );
    expect(state.applications[0]).toMatchObject({
      decisionDate: null,
      worseTermsDetails: '',
      automatedToolDescription: '',
    });
  });

  it('validates application details', () => {
    expect(validateDetails(makeApp(), TODAY)).toEqual([]);
    expect(validateDetails(makeApp({ decisionDate: null }), TODAY)).toHaveLength(1);
    expect(validateDetails(makeApp({ decisionDate: '2027-01-01' }), TODAY)).toHaveLength(1);
    expect(validateDetails(makeApp({ decisionDate: '2027-02-11' }), TODAY)).toHaveLength(1);
    expect(validateDetails(makeApp({ decision: 'approved_worse_terms' }), TODAY)).toHaveLength(1);
  });

  it('names the field each problem belongs to', () => {
    const errors = validateDetails(
      makeApp({ applicantLabel: '', property: '', decisionDate: null }),
      TODAY,
    );
    expect(errors.map((e) => e.field)).toEqual(['applicantLabel', 'property', 'decisionDate']);
  });

  it('limits how long values can be', () => {
    const fieldsWithErrors = (overrides: Partial<Application>) =>
      validateDetails(makeApp(overrides), TODAY).map((e) => e.field);
    expect(fieldsWithErrors({ applicantLabel: 'x'.repeat(60) })).toEqual([]);
    expect(fieldsWithErrors({ applicantLabel: 'x'.repeat(120) })).toEqual(['applicantLabel']);
    expect(fieldsWithErrors({ generalFactors: ['x'.repeat(200)] })).toEqual(['generalFactors']);
    expect(fieldsWithErrors({ dataChecked: Array(11).fill('x') })).toEqual(['dataChecked']);
  });

  it('never doubles a period in log entries', () => {
    const app = makeApp({
      decision: 'pending',
      decisionDate: null,
      screeningService: 'Example Screening Co.',
    });
    const { state } = saveApplication(
      stateWith(app),
      app.id,
      {
        ...app,
        decision: 'approved_worse_terms',
        decisionDate: '2027-02-09',
        worseTermsDetails: 'Higher deposit.',
      },
      NOW,
    );
    const text = state.log.map((e) => e.description).join('\n');
    expect(text).toContain('Terms: Higher deposit. Automated tool used: yes');
    expect(text).toContain('Example Screening Co. Data checked');
    expect(text).not.toContain('..');
  });

  it('stops open review clocks on approval, logs it, and restarts them if reversed', () => {
    const app = makeApp({
      events: { reviewRequestedOn: '2027-02-05', reviewConfirmedOn: '2027-02-06' },
    });
    const statuses = (state: AppState) =>
      clocksFor(state.applications[0]!, TODAY).map((c) => [c.id, c.status]);

    const approved = saveApplication(
      stateWith(app),
      app.id,
      { ...app, decision: 'approved', decisionDate: '2027-02-09' },
      NOW,
    ).state;
    expect(statuses(approved)).toEqual([
      ['reviewConfirm', 'done'],
      ['reviewFinish', 'stopped'],
    ]);
    expect(approved.log.at(-1)?.description).toMatch(/clocks stopped/);

    // The review can still be recorded as finished.
    const finished = recordEvent(approved, app.id, 'reviewCompletedOn', '2027-02-10', TODAY, NOW);
    expect(statuses(finished)[1]).toEqual(['reviewFinish', 'done']);

    const deniedAgain = saveApplication(approved, app.id, app, NOW).state;
    expect(statuses(deniedAgain)).toContainEqual(['reviewFinish', 'upcoming']);
    expect(deniedAgain.log.at(-1)?.description).toMatch(/running again/);
  });

  it('records and clears dates, logging both', () => {
    let state = recordEvent(stateWith(), 'test', 'adverseNoticeSentOn', '2027-02-05', TODAY, NOW);
    expect(state.applications[0]?.events.adverseNoticeSentOn).toBe('2027-02-05');
    state = recordEvent(state, 'test', 'adverseNoticeSentOn', null, TODAY, NOW);
    expect(state.applications[0]?.events.adverseNoticeSentOn).toBeUndefined();
    expect(state.log).toHaveLength(2);
  });

  it('rejects dates that make no sense', () => {
    const app = makeApp({
      events: { reviewRequestedOn: '2027-02-05', reviewConfirmedOn: '2027-02-06' },
    });
    expect(validateEvent(app, 'adverseNoticeSentOn', '2027-01-31', TODAY)).toMatch(/before/);
    expect(validateEvent(app, 'adverseNoticeSentOn', '2027-02-11', TODAY)).toMatch(/future/);
    expect(validateEvent(app, 'questionsAnsweredOn', '2027-02-09', TODAY)).toMatch(/not apply/);
    expect(validateEvent(app, 'reviewRequestedOn', null, TODAY)).toMatch(/first/);
    expect(validateEvent(app, 'reviewCompletedOn', '2027-02-09', TODAY)).toBeNull();
  });
});

describe('documents', () => {
  it('shows the due date on the adverse-outcome notice', () => {
    const doc = buildDocument(makeApp(), 'adverse-notice');
    expect(doc.facts).toContainEqual(['Notice due (decision date + 30 days)', 'Mar 3, 2027']);
  });

  it('puts data, factors and service in the disclosure', () => {
    const text = JSON.stringify(buildDocument(makeApp(), 'disclosure'));
    expect(text).toContain('Credit report');
    expect(text).toContain('Income compared to rent');
    expect(text).toContain('Test Screening');
  });

  it('only offers notices that apply', () => {
    const noTool = makeApp({ automatedToolUsed: false });
    expect(whyUnavailable(noTool, 'disclosure')).toBeNull();
    expect(whyUnavailable(noTool, 'tool-notice')).not.toBeNull();
    expect(whyUnavailable(makeApp({ decision: 'approved' }), 'adverse-notice')).not.toBeNull();
  });

  it('does not count a notice sent before the current decision as given', () => {
    const sentOn = (date: string) => makeApp({ events: { adverseNoticeSentOn: date } });
    expect(documentGivenOn(sentOn('2027-01-20'), 'adverse-notice')).toBeNull();
    expect(documentGivenOn(sentOn('2027-02-01'), 'adverse-notice')).toBe('2027-02-01');
  });

  it('lists missing details', () => {
    expect(buildDocument(makeApp({ screeningService: '' }), 'disclosure').missing).toEqual([
      'screening service',
    ]);
  });
});

describe('export', () => {
  it('quotes CSV cells and defuses formulas', () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('plain')).toBe('plain');
  });

  it('includes every log entry with its retention date', () => {
    const state = recordEvent(
      stateWith(),
      'test',
      'adverseNoticeSentOn',
      '2027-02-05',
      TODAY,
      NOW,
    );
    const lines = toCsv(state).trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Not legal advice');
    expect(lines[1]).toMatch(/^recorded_at,/);
    expect(toCsv(state)).toContain('2030-02-01');
    const json = JSON.parse(toJson(state, TODAY, NOW));
    expect(json.applications[0].retainUntil).toBe('2030-02-01');
    expect(json.log).toHaveLength(1);
  });

  it('uses the newest decision date for retention', () => {
    const state = recordEvent(
      stateWith(),
      'test',
      'adverseNoticeSentOn',
      '2027-02-05',
      TODAY,
      NOW,
    );
    const redone = { ...state, applications: [makeApp({ decisionDate: '2027-02-08' })] };
    expect(entryRetentionUntil(state.log[0]!, redone)).toBe('2030-02-08');
  });
});

it('sample data shows every clock status and decision', () => {
  const { applications } = sampleState(TODAY);
  const statuses = new Set(applications.flatMap((a) => clocksFor(a, TODAY)).map((c) => c.status));
  expect(statuses).toEqual(new Set(['overdue', 'due_soon', 'upcoming', 'done']));
  expect(new Set(applications.map((a) => a.decision)).size).toBe(4);
  for (const app of applications) expect(validateDetails(app, TODAY)).toEqual([]);
});

it('html escapes user input', () => {
  const input = '"><script>alert(1)</script>';
  expect(html`<b title="${input}">${html`<i>ok</i>`}</b>`.value).toBe(
    '<b title="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"><i>ok</i></b>',
  );
});
