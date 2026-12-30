/**
 * State changes: saving applications and recording dates. Pure functions that
 * take a state and return a new one, always appending to the log.
 */
import { isValidDate, formatDate, type IsoDate } from './dates';
import { clocksFor } from './deadlines';
import {
  DECISION_LABELS,
  isAdverse,
  type Application,
  type ApplicationDetails,
  type AppState,
  type EventKey,
  type LogEntry,
  type LogType,
} from './types';

interface EventRule {
  /** Shown in the UI and the log. */
  label: string;
  type: LogType;
  /** Earliest date allowed, or null when the thing it follows has not happened. */
  notBefore?: (app: Application) => IsoDate | null;
  notBeforeLabel?: string;
  /** Dates that depend on this one; it can't be cleared while they exist. */
  requiredBy?: EventKey[];
}

export const EVENT_RULES: Record<EventKey, EventRule> = {
  disclosureGivenOn: { label: 'Application disclosure given', type: 'notice' },
  toolNoticeGivenOn: { label: 'Automated-tool notice given', type: 'notice' },
  adverseNoticeSentOn: {
    label: 'Adverse-outcome notice sent',
    type: 'notice',
    notBefore: (app) => app.decisionDate,
    notBeforeLabel: 'the decision date',
  },
  questionsReceivedOn: {
    label: 'Questions about the tool received',
    type: 'request',
    requiredBy: ['questionsAnsweredOn'],
  },
  questionsAnsweredOn: {
    label: 'Questions about the tool answered',
    type: 'response',
    notBefore: (app) => app.events.questionsReceivedOn ?? null,
    notBeforeLabel: 'the date the questions were received',
  },
  reviewRequestedOn: {
    label: 'Correction or human review requested',
    type: 'request',
    notBefore: (app) => app.decisionDate,
    notBeforeLabel: 'the decision date',
    requiredBy: ['reviewConfirmedOn', 'reviewCompletedOn'],
  },
  reviewConfirmedOn: {
    label: 'Human-review request confirmed',
    type: 'response',
    notBefore: (app) => app.events.reviewRequestedOn ?? null,
    notBeforeLabel: 'the date the review was requested',
  },
  reviewCompletedOn: {
    label: 'Human review finished',
    type: 'response',
    notBefore: (app) => app.events.reviewRequestedOn ?? null,
    notBeforeLabel: 'the date the review was requested',
  },
};

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function makeLogEntry(
  app: Application,
  type: LogType,
  description: string,
  eventDate: IsoDate | null,
  recordedAt: string,
): LogEntry {
  return {
    id: newId(),
    recordedAt,
    applicationId: app.id,
    applicantLabel: app.applicantLabel,
    property: app.property,
    type,
    description,
    eventDate,
    decision: app.decision,
    decisionDate: app.decisionDate,
  };
}

/** Joins sentences without doubling a period the user already typed. */
export function joinSentences(parts: string[]): string {
  return parts.reduce((out, part) => (/[.!?]$/.test(out) ? `${out} ${part}` : `${out}. ${part}`));
}

export function describeDecision(app: ApplicationDetails): string {
  const parts = [`Decision: ${DECISION_LABELS[app.decision]}`];
  if (app.decision === 'approved_worse_terms') parts.push(`Terms: ${app.worseTermsDetails}`);
  parts.push(`Automated tool used: ${app.automatedToolUsed ? 'yes' : 'no'}`);
  if (app.screeningService) parts.push(`Screening service: ${app.screeningService}`);
  if (app.dataChecked.length) parts.push(`Data checked: ${app.dataChecked.join(', ')}`);
  if (app.generalFactors.length) parts.push(`Factors: ${app.generalFactors.join(', ')}`);
  return joinSentences(parts);
}

/** Longest values the form accepts, so notices stay on one printed page. */
export const LIMITS = {
  applicantLabel: 60,
  property: 120,
  screeningService: 100,
  automatedToolDescription: 400,
  worseTermsDetails: 300,
  listItem: 60,
  listItems: 10,
} as const;

export interface FieldError {
  field: keyof ApplicationDetails;
  message: string;
}

/** Returns a list of problems; empty when the details can be saved. */
export function validateDetails(details: ApplicationDetails, today: IsoDate): FieldError[] {
  const errors: FieldError[] = [];
  const add = (field: FieldError['field'], message: string) => {
    errors.push({ field, message });
  };
  const checkLength = (
    field: Exclude<keyof typeof LIMITS, 'listItem' | 'listItems'>,
    name: string,
  ) => {
    if (details[field].length > LIMITS[field]) {
      add(field, `Shorten ${name} to ${LIMITS[field]} characters or fewer.`);
    }
  };
  const checkList = (field: 'dataChecked' | 'generalFactors', name: string) => {
    if (details[field].length > LIMITS.listItems) {
      add(field, `List ${LIMITS.listItems} ${name} or fewer.`);
    } else if (details[field].some((item) => item.length > LIMITS.listItem)) {
      add(field, `Keep each line to ${LIMITS.listItem} characters or fewer.`);
    }
  };

  if (!details.applicantLabel) add('applicantLabel', 'Enter an applicant label.');
  checkLength('applicantLabel', 'the label');
  if (!details.property) add('property', 'Enter the property.');
  checkLength('property', 'the property');
  if (!isValidDate(details.applicationDate)) {
    add('applicationDate', 'Enter a valid application date.');
  } else if (details.applicationDate > today) {
    add('applicationDate', 'The application date can’t be in the future.');
  }
  checkLength('screeningService', 'the screening service');
  checkList('dataChecked', 'kinds of data');
  checkList('generalFactors', 'factors');
  if (details.automatedToolUsed) checkLength('automatedToolDescription', 'the description');

  if (details.decision !== 'pending') {
    if (!isValidDate(details.decisionDate)) {
      add('decisionDate', 'Enter the decision date.');
    } else if (details.decisionDate > today) {
      add('decisionDate', 'The decision date can’t be in the future.');
    } else if (details.decisionDate < details.applicationDate) {
      add('decisionDate', 'The decision date can’t be before the application date.');
    }
  }
  if (details.decision === 'approved_worse_terms') {
    if (!details.worseTermsDetails) {
      add('worseTermsDetails', 'Describe the worse terms, for example a higher deposit.');
    }
    checkLength('worseTermsDetails', 'the terms');
  }
  return errors;
}

/** Drops fields that don't apply, so hidden form values are never stored. */
function normalize(details: ApplicationDetails): ApplicationDetails {
  return {
    ...details,
    automatedToolDescription: details.automatedToolUsed ? details.automatedToolDescription : '',
    decisionDate: details.decision === 'pending' ? null : details.decisionDate,
    worseTermsDetails:
      details.decision === 'approved_worse_terms' ? details.worseTermsDetails : '',
  };
}

const FIELD_LABELS: Record<keyof ApplicationDetails, string> = {
  applicantLabel: 'applicant label',
  property: 'property',
  applicationDate: 'application date',
  screeningService: 'screening service',
  dataChecked: 'data checked',
  generalFactors: 'general factors',
  automatedToolUsed: 'automated tool used',
  automatedToolDescription: 'tool description',
  decision: 'decision',
  decisionDate: 'decision date',
  worseTermsDetails: 'worse terms',
};

const DECISION_FIELDS: (keyof ApplicationDetails)[] = [
  'decision',
  'decisionDate',
  'worseTermsDetails',
];

function showValue(value: ApplicationDetails[keyof ApplicationDetails]): string {
  if (value === null || value === '') return 'empty';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'empty';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return value;
}

function hasStoppedClocks(app: Application): boolean {
  // Whether a clock is stopped doesn't depend on today, so any date works here.
  return clocksFor(app, app.applicationDate).some((clock) => clock.status === 'stopped');
}

/** Creates the application when `id` is null, otherwise updates it. */
export function saveApplication(
  state: AppState,
  id: string | null,
  input: ApplicationDetails,
  now: string,
): { state: AppState; id: string } {
  const details = normalize(input);
  const existing = id ? state.applications.find((a) => a.id === id) : undefined;
  if (id && !existing) throw new Error('This application no longer exists.');

  const entries: LogEntry[] = [];
  const app: Application = {
    ...details,
    id: existing?.id ?? newId(),
    events: existing?.events ?? {},
  };

  let decisionChanged: boolean;
  if (existing) {
    const changed = (Object.keys(FIELD_LABELS) as (keyof ApplicationDetails)[]).filter(
      (key) => JSON.stringify(existing[key]) !== JSON.stringify(details[key]),
    );
    if (changed.length === 0) return { state, id: app.id };
    decisionChanged = changed.some((key) => DECISION_FIELDS.includes(key));
    const changes = changed.map(
      (key) => `${FIELD_LABELS[key]}: ${showValue(existing[key])} → ${showValue(details[key])}`,
    );
    entries.push(
      makeLogEntry(
        app,
        'application',
        joinSentences(['Application edited', changes.join('; ')]),
        null,
        now,
      ),
    );
  } else {
    decisionChanged = app.decision !== 'pending';
    entries.push(
      makeLogEntry(app, 'application', 'Application created', app.applicationDate, now),
    );
  }
  if (decisionChanged) {
    entries.push(makeLogEntry(app, 'decision', describeDecision(app), app.decisionDate, now));
  }
  if (existing && hasStoppedClocks(existing) !== hasStoppedClocks(app) && app.automatedToolUsed) {
    const description = hasStoppedClocks(app)
      ? 'Human-review clocks stopped because the decision is now Approved'
      : 'Human-review clocks running again';
    entries.push(makeLogEntry(app, 'decision', description, app.decisionDate, now));
  }

  const applications = existing
    ? state.applications.map((a) => (a.id === app.id ? app : a))
    : [...state.applications, app];
  return { state: { ...state, applications, log: [...state.log, ...entries] }, id: app.id };
}

/** Which dates it makes sense to record for this application right now. */
export function canRecord(app: Application, key: EventKey): boolean {
  if (app.events[key]) return true;
  switch (key) {
    case 'disclosureGivenOn':
      return true;
    case 'toolNoticeGivenOn':
    case 'questionsReceivedOn':
      return app.automatedToolUsed;
    case 'adverseNoticeSentOn':
    case 'reviewRequestedOn':
      return app.automatedToolUsed && isAdverse(app.decision);
    case 'questionsAnsweredOn':
      return Boolean(app.events.questionsReceivedOn);
    case 'reviewConfirmedOn':
    case 'reviewCompletedOn':
      return Boolean(app.events.reviewRequestedOn);
  }
}

export function validateEvent(
  app: Application,
  key: EventKey,
  date: IsoDate | null,
  today: IsoDate,
): string | null {
  const rule = EVENT_RULES[key];
  if (date === null) {
    const blocking = rule.requiredBy?.find((k) => app.events[k]);
    return blocking ? `Clear “${EVENT_RULES[blocking].label}” first.` : null;
  }
  if (!canRecord(app, key)) return 'This date does not apply to this application.';
  if (!isValidDate(date)) return 'Enter a valid date.';
  if (date > today) return 'The date can’t be in the future.';
  if (rule.notBefore) {
    const earliest = rule.notBefore(app);
    if (!earliest) return `Record ${rule.notBeforeLabel} first.`;
    if (date < earliest) {
      return `The date can’t be before ${rule.notBeforeLabel} (${formatDate(earliest)}).`;
    }
  }
  return null;
}

/** Records a date, or clears it when `date` is null. Throws on invalid input. */
export function recordEvent(
  state: AppState,
  id: string,
  key: EventKey,
  date: IsoDate | null,
  today: IsoDate,
  now: string,
): AppState {
  const app = state.applications.find((a) => a.id === id);
  if (!app) throw new Error('This application no longer exists.');
  const problem = validateEvent(app, key, date, today);
  if (problem) throw new Error(problem);

  const previous = app.events[key];
  if ((previous ?? null) === date) return state;

  const events = { ...app.events };
  if (date) events[key] = date;
  else delete events[key];

  const { label, type } = EVENT_RULES[key];
  let description = label;
  if (!date) description = `Date cleared: ${label} (was ${previous})`;
  else if (previous) description = `${label} (date changed from ${previous})`;

  const updated = { ...app, events };
  return {
    ...state,
    applications: state.applications.map((a) => (a.id === id ? updated : a)),
    log: [...state.log, makeLogEntry(updated, type, description, date, now)],
  };
}
