/** Fictional sample data. All dates are relative to `today`. */
import { addDays, type IsoDate } from './dates';
import { describeDecision, EVENT_RULES, makeLogEntry } from './records';
import type { Application, AppState, EventKey, LogEntry } from './types';

const COMMON_DATA = ['Credit report', 'Eviction history', 'Income verification'];
const COMMON_FACTORS = ['Income compared to rent', 'Payment history', 'Rental references'];
const TOOL = 'Produces a screening score from 0 to 100 that is considered with the application.';

export function sampleApplications(today: IsoDate): Application[] {
  const ago = (days: number) => addDays(today, -days);
  return [
    {
      id: 'sample-a',
      applicantLabel: 'Sample Applicant A',
      property: '100 Example St, Unit 1, Denver',
      applicationDate: ago(2),
      screeningService: 'Example Screening Co.',
      dataChecked: COMMON_DATA,
      generalFactors: COMMON_FACTORS,
      automatedToolUsed: true,
      automatedToolDescription: TOOL,
      decision: 'pending',
      decisionDate: null,
      worseTermsDetails: '',
      events: { disclosureGivenOn: ago(2), toolNoticeGivenOn: ago(2) },
    },
    {
      id: 'sample-b',
      applicantLabel: 'Sample Applicant B',
      property: '100 Example St, Unit 2, Denver',
      applicationDate: ago(12),
      screeningService: 'Example Screening Co.',
      dataChecked: COMMON_DATA,
      generalFactors: COMMON_FACTORS,
      automatedToolUsed: false,
      automatedToolDescription: '',
      decision: 'approved',
      decisionDate: ago(6),
      worseTermsDetails: '',
      events: { disclosureGivenOn: ago(12) },
    },
    {
      id: 'sample-c',
      applicantLabel: 'Sample Applicant C',
      property: '200 Placeholder Ave, Boulder',
      applicationDate: ago(31),
      screeningService: 'Demo Tenant Check',
      dataChecked: [...COMMON_DATA, 'Criminal history'],
      generalFactors: COMMON_FACTORS,
      automatedToolUsed: true,
      automatedToolDescription: TOOL,
      decision: 'denied',
      decisionDate: ago(27),
      worseTermsDetails: '',
      events: { disclosureGivenOn: ago(31), toolNoticeGivenOn: ago(31) },
    },
    {
      id: 'sample-d',
      applicantLabel: 'Sample Applicant D',
      property: '300 Fictional Way, Colorado Springs',
      applicationDate: ago(41),
      screeningService: 'Demo Tenant Check',
      dataChecked: COMMON_DATA,
      generalFactors: COMMON_FACTORS,
      automatedToolUsed: true,
      automatedToolDescription: TOOL,
      decision: 'approved_worse_terms',
      decisionDate: ago(36),
      worseTermsDetails: 'Higher security deposit and a co-signer required',
      events: {
        disclosureGivenOn: ago(41),
        toolNoticeGivenOn: ago(41),
        questionsReceivedOn: ago(4),
      },
    },
    {
      id: 'sample-e',
      applicantLabel: 'Sample Applicant E',
      property: '400 Imaginary Ln, Fort Collins',
      applicationDate: ago(26),
      screeningService: 'Example Screening Co.',
      dataChecked: COMMON_DATA,
      generalFactors: COMMON_FACTORS,
      automatedToolUsed: true,
      automatedToolDescription: TOOL,
      decision: 'denied',
      decisionDate: ago(20),
      worseTermsDetails: '',
      events: {
        disclosureGivenOn: ago(26),
        toolNoticeGivenOn: ago(26),
        adverseNoticeSentOn: ago(15),
        reviewRequestedOn: ago(8),
      },
    },
    {
      id: 'sample-f',
      applicantLabel: 'Sample Applicant F',
      property: '200 Placeholder Ave, Boulder',
      applicationDate: ago(76),
      screeningService: 'Demo Tenant Check',
      dataChecked: COMMON_DATA,
      generalFactors: COMMON_FACTORS,
      automatedToolUsed: true,
      automatedToolDescription: TOOL,
      decision: 'denied',
      decisionDate: ago(70),
      worseTermsDetails: '',
      events: {
        disclosureGivenOn: ago(76),
        toolNoticeGivenOn: ago(76),
        adverseNoticeSentOn: ago(60),
        questionsReceivedOn: ago(50),
        questionsAnsweredOn: ago(41),
        reviewRequestedOn: ago(48),
        reviewConfirmedOn: ago(42),
      },
    },
  ];
}

const isSampleId = (id: string) => id.startsWith('sample-');

export function hasSampleData(state: AppState): boolean {
  return state.applications.some((app) => isSampleId(app.id));
}

/** Removes the samples and their log entries; anything the user added stays. */
export function withoutSampleData(state: AppState): AppState {
  return {
    ...state,
    applications: state.applications.filter((app) => !isSampleId(app.id)),
    log: state.log.filter((entry) => !isSampleId(entry.applicationId)),
  };
}

export function sampleState(today: IsoDate): AppState {
  const applications = sampleApplications(today);
  const log: LogEntry[] = [];

  for (const app of applications) {
    // Log entries carry the decision only once it has been made.
    const at = (date: IsoDate): Application =>
      app.decisionDate && date >= app.decisionDate
        ? app
        : { ...app, decision: 'pending', decisionDate: null };
    const add = (
      type: LogEntry['type'],
      description: string,
      date: IsoDate,
      time: string,
    ): void => {
      const entry = makeLogEntry(at(date), type, description, date, `${date}T${time}:00.000Z`);
      log.push({ ...entry, id: `sample-${log.length + 1}` });
    };

    add('application', 'Application created', app.applicationDate, '00:00');
    if (app.decisionDate) add('decision', describeDecision(app), app.decisionDate, '00:01');
    for (const [key, date] of Object.entries(app.events) as [EventKey, IsoDate][]) {
      add(EVENT_RULES[key].type, EVENT_RULES[key].label, date, '00:02');
    }
  }

  log.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  return { version: 1, applications, log };
}
