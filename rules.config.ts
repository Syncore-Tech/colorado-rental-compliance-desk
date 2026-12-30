/**
 * ALL legal rules used by the app live in this file: law names, effective
 * dates, day counts, retention, penalties and source links.
 *
 * These are simplified summaries for a demo. They have not been reviewed by a
 * lawyer and may be incomplete, outdated or wrong. Check the sources before
 * relying on any value, and see CONTRIBUTING.md before changing one.
 */

export type ClockId = 'adverseNotice' | 'toolQuestions' | 'reviewConfirm' | 'reviewFinish';

export interface ClockRule {
  /** Calendar days allowed, counted from the start date (start date = day 0). */
  days: number;
  label: string;
  /** What starts the clock, in plain words. */
  startsFrom: string;
}

export interface LawRule {
  name: string;
  shortTitle: string;
  /** YYYY-MM-DD */
  effectiveDate: string;
  appliesTo: string;
  summary: string[];
  penalties: string[];
}

export interface RulesConfig {
  disclosureLaw: LawRule;
  automatedToolLaw: LawRule;
  clocks: Record<ClockId, ClockRule>;
  retentionYears: number;
  sources: { label: string; url: string }[];
}

export const RULES: RulesConfig = {
  disclosureLaw: {
    name: 'HB26-1196',
    shortTitle: 'Rental application disclosure',
    effectiveDate: '2027-01-01',
    appliesTo: 'Rental applications in Colorado, including those taken by small landlords.',
    summary: [
      'Every rental application must disclose the data accessed or checked.',
      'It must disclose the general factors considered.',
      'It must name the third-party screening service used.',
    ],
    penalties: [
      'Generally $2,500 per violation, plus costs and fees.',
      '$50 if the violation is cured within 7 days.',
    ],
  },

  automatedToolLaw: {
    name: 'SB 26-189',
    shortTitle: 'Automated decision-making tools',
    effectiveDate: '2027-01-01',
    appliesTo:
      'Consequential decisions made on or after the effective date, including the lease or purchase of residential real estate in Colorado, when an automated decision-making tool is used.',
    summary: [
      'Give notice that an automated tool is used.',
      'After a denial or worse terms (such as a higher deposit or a co-signer requirement), give an adverse-outcome notice.',
      'Answer questions about the tool, and handle requests for correction and human review.',
      'Keep decision records for the retention period.',
    ],
    penalties: ['Up to $20,000 per violation.', '60-day cure period for fixable violations.'],
  },

  clocks: {
    adverseNotice: {
      days: 30,
      label: 'Send adverse-outcome notice',
      startsFrom: 'the decision date',
    },
    toolQuestions: {
      days: 15,
      label: 'Answer questions about the tool',
      startsFrom: 'the date the questions were received',
    },
    reviewConfirm: {
      days: 10,
      label: 'Confirm human-review request',
      startsFrom: 'the date the request was received',
    },
    reviewFinish: {
      days: 45,
      label: 'Finish human review',
      startsFrom: 'the date the request was received',
    },
  },

  retentionYears: 3,

  sources: [
    {
      label: 'Colorado Division of Real Estate: SB26-189 summary',
      url: 'https://dre.colorado.gov/sb26-189-summary',
    },
    {
      label: "Entrata: Colorado's new AI law, what property managers must do before January 1, 2027",
      url: 'https://www.entrata.com/blog/colorados-new-ai-law-what-property-managers-must-do-before-january-1-2027',
    },
    {
      label: 'CaseLense: Colorado tenant screening law 2027, renter and landlord guide',
      url: 'https://caselense.com/colorado-tenant-screening-law-2027-renter-landlord-guide/',
    },
  ],
};

/** App behavior, not law: a clock turns "due soon" at this many days left. */
export const DUE_SOON_DAYS = 5;

export const DISCLAIMER =
  'Not legal advice. This is a demo built on simplified summaries of the law. It may be incomplete or wrong. Check the sources and talk to a Colorado attorney before relying on it.';
