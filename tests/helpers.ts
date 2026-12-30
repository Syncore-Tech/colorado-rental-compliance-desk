import type { Application } from '../src/lib/types';

/** A denied application that used an automated tool, decided 2027-02-01. */
export function makeApp(overrides: Partial<Application> = {}): Application {
  return {
    id: 'test',
    applicantLabel: 'Test Applicant',
    property: '1 Test St',
    applicationDate: '2027-01-15',
    screeningService: 'Test Screening',
    dataChecked: ['Credit report'],
    generalFactors: ['Income compared to rent'],
    automatedToolUsed: true,
    automatedToolDescription: 'Produces a score.',
    decision: 'denied',
    decisionDate: '2027-02-01',
    worseTermsDetails: '',
    events: {},
    ...overrides,
  };
}
