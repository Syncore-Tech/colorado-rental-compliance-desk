/** JSON and CSV exports. Pure string builders; the download lives in the UI. */
import { DISCLAIMER, RULES } from '../../rules.config';
import type { IsoDate } from './dates';
import { clocksFor, retentionUntil } from './deadlines';
import { DECISION_LABELS, type AppState, type LogEntry } from './types';

/**
 * Keep an entry for the retention period after the decision. If the decision
 * was later redone, the newer date wins, so records are never dropped early.
 */
export function entryRetentionUntil(entry: LogEntry, state: AppState): IsoDate | null {
  const app = state.applications.find((a) => a.id === entry.applicationId);
  const latest = [entry.decisionDate, app?.decisionDate]
    .filter((d): d is IsoDate => Boolean(d))
    .sort()
    .at(-1);
  return latest ? retentionUntil(latest) : null;
}

export function toJson(state: AppState, today: IsoDate, exportedAt: string): string {
  return JSON.stringify(
    {
      version: state.version,
      exportedAt,
      disclaimer: DISCLAIMER,
      retentionYears: RULES.retentionYears,
      applications: state.applications.map((app) => ({
        ...app,
        retainUntil: app.decisionDate ? retentionUntil(app.decisionDate) : null,
        clocks: clocksFor(app, today),
      })),
      log: state.log.map((entry) => ({
        ...entry,
        retainUntil: entryRetentionUntil(entry, state),
      })),
    },
    null,
    2,
  );
}

export function csvCell(value: string): string {
  // A leading = + - @ would run as a formula when opened in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const CSV_HEADER = [
  'recorded_at',
  'application_id',
  'applicant',
  'property',
  'type',
  'description',
  'event_date',
  'decision',
  'decision_date',
  'retain_until',
];

/** The disclaimer, a header row, then one row per log entry. */
export function toCsv(state: AppState): string {
  const rows = state.log.map((entry) => [
    entry.recordedAt,
    entry.applicationId,
    entry.applicantLabel,
    entry.property,
    entry.type,
    entry.description,
    entry.eventDate ?? '',
    DECISION_LABELS[entry.decision],
    entry.decisionDate ?? '',
    entryRetentionUntil(entry, state) ?? '',
  ]);
  return (
    [[DISCLAIMER], CSV_HEADER, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') +
    '\r\n'
  );
}
