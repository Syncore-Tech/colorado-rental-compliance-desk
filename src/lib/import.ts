/**
 * Reads a JSON file made by `toJson`. The file could have been edited or come
 * from somewhere else, so every field is checked and unknown ones are dropped.
 */
import { isValidDate, type IsoDate } from './dates';
import { EVENT_RULES } from './records';
import {
  DECISION_LABELS,
  LOG_TYPE_LABELS,
  type Application,
  type AppState,
  type Decision,
  type EventKey,
  type LogEntry,
  type LogType,
} from './types';

export interface ImportResult {
  state: AppState;
  /** ISO timestamp from the file, when it has one. */
  exportedAt: string | null;
}

type Fields = Record<string, unknown>;

function fail(where: string, problem: string): never {
  throw new Error(`This file can’t be imported. ${where}: ${problem}. Nothing was changed.`);
}

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function reader(source: unknown, where: string) {
  if (!isObject(source)) fail(where, 'not a record');
  const fields = source;
  const text = (key: string): string => {
    const value = fields[key];
    return typeof value === 'string' ? value : fail(where, `“${key}” should be text`);
  };
  return {
    text,
    filled: (key: string): string => text(key).trim() || fail(where, `“${key}” is empty`),
    // Ids are used in page addresses.
    id: (key: string): string =>
      /^[\w-]{1,100}$/.test(text(key)) ? text(key) : fail(where, `“${key}” is not a valid id`),
    flag: (key: string): boolean => {
      const value = fields[key];
      return typeof value === 'boolean' ? value : fail(where, `“${key}” should be true or false`);
    },
    list: (key: string): string[] => {
      const value = fields[key];
      return Array.isArray(value) && value.every((item) => typeof item === 'string')
        ? [...value]
        : fail(where, `“${key}” should be a list of text`);
    },
    date: (key: string): IsoDate => {
      const value = fields[key];
      return isValidDate(value) ? value : fail(where, `“${key}” is not a valid date`);
    },
    optionalDate: (key: string): IsoDate | null => {
      const value = fields[key] ?? null;
      return value === null || isValidDate(value)
        ? value
        : fail(where, `“${key}” is not a valid date`);
    },
    oneOf: <T extends string>(key: string, options: Record<T, unknown>): T => {
      const value = fields[key];
      return typeof value === 'string' && Object.hasOwn(options, value)
        ? (value as T)
        : fail(where, `“${key}” has an unknown value`);
    },
  };
}

function readApplication(source: unknown, index: number): Application {
  const where = `Application ${index + 1}`;
  const read = reader(source, where);
  const decision = read.oneOf<Decision>('decision', DECISION_LABELS);
  const decisionDate = read.optionalDate('decisionDate');
  if ((decision === 'pending') !== (decisionDate === null)) {
    fail(where, 'the decision and decision date don’t match');
  }
  const savedEvents = (source as Fields).events ?? {};
  const readEvent = reader(savedEvents, `${where}, recorded dates`);
  const events: Application['events'] = {};
  for (const key of Object.keys(savedEvents)) {
    if (Object.hasOwn(EVENT_RULES, key)) events[key as EventKey] = readEvent.date(key);
  }
  return {
    id: read.id('id'),
    applicantLabel: read.filled('applicantLabel'),
    property: read.filled('property'),
    applicationDate: read.date('applicationDate'),
    screeningService: read.text('screeningService'),
    dataChecked: read.list('dataChecked'),
    generalFactors: read.list('generalFactors'),
    automatedToolUsed: read.flag('automatedToolUsed'),
    automatedToolDescription: read.text('automatedToolDescription'),
    decision,
    decisionDate,
    worseTermsDetails: read.text('worseTermsDetails'),
    events,
  };
}

function readLogEntry(source: unknown, index: number): LogEntry {
  const where = `Log entry ${index + 1}`;
  const read = reader(source, where);
  const recordedAt = read.text('recordedAt');
  if (Number.isNaN(Date.parse(recordedAt))) fail(where, '“recordedAt” is not a valid time');
  return {
    id: read.id('id'),
    recordedAt,
    applicationId: read.id('applicationId'),
    applicantLabel: read.text('applicantLabel'),
    property: read.text('property'),
    type: read.oneOf<LogType>('type', LOG_TYPE_LABELS),
    description: read.text('description'),
    eventDate: read.optionalDate('eventDate'),
    decision: read.oneOf<Decision>('decision', DECISION_LABELS),
    decisionDate: read.optionalDate('decisionDate'),
  };
}

/** Throws an Error with a readable message when the file can't be used. */
export function parseImport(content: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file isn’t valid JSON. Choose a file made with “Export JSON”.');
  }
  if (!isObject(data) || !Array.isArray(data.applications) || !Array.isArray(data.log)) {
    throw new Error('This file isn’t an export from this app. Choose one made with “Export JSON”.');
  }
  // Exports made before the version field was added have the same format as version 1.
  if ((data.version ?? 1) !== 1) {
    throw new Error('This file was made by a newer version of the app and can’t be read here.');
  }

  const applications = data.applications.map(readApplication);
  const log = data.log.map(readLogEntry);
  if (new Set(applications.map((app) => app.id)).size !== applications.length) {
    fail('Applications', 'two of them have the same id');
  }
  const { exportedAt } = data;
  return {
    state: { version: 1, applications, log },
    exportedAt:
      typeof exportedAt === 'string' && !Number.isNaN(Date.parse(exportedAt)) ? exportedAt : null,
  };
}
