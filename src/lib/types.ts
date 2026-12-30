import type { IsoDate } from './dates';

export type Decision = 'pending' | 'approved' | 'approved_worse_terms' | 'denied';

/** Dates the landlord records by hand as things happen. */
export type EventKey =
  | 'disclosureGivenOn'
  | 'toolNoticeGivenOn'
  | 'adverseNoticeSentOn'
  | 'questionsReceivedOn'
  | 'questionsAnsweredOn'
  | 'reviewRequestedOn'
  | 'reviewConfirmedOn'
  | 'reviewCompletedOn';

/** The part of an application edited in the form. */
export interface ApplicationDetails {
  applicantLabel: string;
  property: string;
  applicationDate: IsoDate;
  screeningService: string;
  dataChecked: string[];
  generalFactors: string[];
  automatedToolUsed: boolean;
  automatedToolDescription: string;
  decision: Decision;
  decisionDate: IsoDate | null;
  worseTermsDetails: string;
}

export interface Application extends ApplicationDetails {
  id: string;
  events: Partial<Record<EventKey, IsoDate>>;
}

export type LogType = 'application' | 'decision' | 'notice' | 'request' | 'response';

export const LOG_TYPE_LABELS: Record<LogType, string> = {
  application: 'Application',
  decision: 'Decision',
  notice: 'Notice',
  request: 'Request',
  response: 'Response',
};

/** Append-only log entry. Entries are never edited after they are written. */
export interface LogEntry {
  id: string;
  /** ISO timestamp of when the entry was recorded. */
  recordedAt: string;
  applicationId: string;
  applicantLabel: string;
  property: string;
  type: LogType;
  description: string;
  /** The calendar date the thing happened, as entered by the user. */
  eventDate: IsoDate | null;
  /** Decision and decision date at the time of the entry. */
  decision: Decision;
  decisionDate: IsoDate | null;
}

export interface AppState {
  version: 1;
  applications: Application[];
  log: LogEntry[];
}

export const DECISION_LABELS: Record<Decision, string> = {
  pending: 'Pending',
  approved: 'Approved',
  approved_worse_terms: 'Approved with worse terms',
  denied: 'Denied',
};

export function isAdverse(decision: Decision): boolean {
  return decision === 'denied' || decision === 'approved_worse_terms';
}
