/** Builds the content of the three printable documents. No DOM. */
import { RULES, type RulesConfig } from '../../rules.config';
import { formatDate, type IsoDate } from './dates';
import { dueDateFor } from './deadlines';
import { EVENT_RULES } from './records';
import { DECISION_LABELS, isAdverse, type Application, type EventKey } from './types';

export type DocumentKind = 'disclosure' | 'tool-notice' | 'adverse-notice';

export interface DocumentSection {
  heading: string;
  paragraphs?: string[];
  items?: string[];
  /** Short enough to sit beside its neighbor. */
  half?: boolean;
}

export interface DocumentModel {
  kind: DocumentKind;
  title: string;
  lawName: string;
  recipient: { name: string; property: string };
  facts: [label: string, value: string][];
  sections: DocumentSection[];
  /** Details still missing from the application; shown on screen as a warning. */
  missing: string[];
}

export const DOCUMENT_INFO: Record<
  DocumentKind,
  { title: string; givenEvent: EventKey; givenAction: string }
> = {
  disclosure: {
    title: 'Rental application disclosure',
    givenEvent: 'disclosureGivenOn',
    givenAction: 'Date given to applicant',
  },
  'tool-notice': {
    title: 'Notice that an automated tool is used',
    givenEvent: 'toolNoticeGivenOn',
    givenAction: 'Date given to applicant',
  },
  'adverse-notice': {
    title: 'Adverse-outcome notice',
    givenEvent: 'adverseNoticeSentOn',
    givenAction: 'Date sent to applicant',
  },
};

export const DOCUMENT_KINDS = Object.keys(DOCUMENT_INFO) as DocumentKind[];

/** Why a document does not apply to this application, or null when it does. */
export function whyUnavailable(app: Application, kind: DocumentKind): string | null {
  if (kind === 'disclosure') return null;
  if (!app.automatedToolUsed) return 'Only needed when an automated tool is used.';
  if (kind === 'adverse-notice' && !(isAdverse(app.decision) && app.decisionDate)) {
    return 'Only needed after a denial or worse terms.';
  }
  return null;
}

/** When the document was given; ignores a notice sent before the current decision. */
export function documentGivenOn(app: Application, kind: DocumentKind): IsoDate | null {
  const event = DOCUMENT_INFO[kind].givenEvent;
  const given = app.events[event];
  const earliest = EVENT_RULES[event].notBefore?.(app);
  return given && !(earliest && given < earliest) ? given : null;
}

const BLANK = 'Not provided';

function listOrBlank(items: string[]): string[] {
  return items.length ? items : [BLANK];
}

export function buildDocument(
  app: Application,
  kind: DocumentKind,
  rules: RulesConfig = RULES,
): DocumentModel {
  const unavailable = whyUnavailable(app, kind);
  if (unavailable) throw new Error(unavailable);

  const missing: string[] = [];
  if (!app.screeningService) missing.push('screening service');
  if (!app.dataChecked.length) missing.push('data checked');
  if (!app.generalFactors.length) missing.push('general factors');
  if (kind !== 'disclosure' && !app.automatedToolDescription) {
    missing.push('what the automated tool does');
  }

  const facts: DocumentModel['facts'] = [
    ['Application date', formatDate(app.applicationDate)],
  ];
  const { clocks } = rules;
  const dataSection = {
    heading: 'Data accessed or checked',
    items: listOrBlank(app.dataChecked),
    half: true,
  };
  const factorSection = {
    heading: 'General factors considered',
    items: listOrBlank(app.generalFactors),
    half: true,
  };
  const serviceSection = {
    heading: 'Third-party screening service',
    paragraphs: [app.screeningService || BLANK],
  };
  const toolText = app.automatedToolDescription || BLANK;
  const base = {
    kind,
    title: DOCUMENT_INFO[kind].title,
    recipient: { name: app.applicantLabel, property: app.property },
    missing,
  };

  if (kind === 'disclosure') {
    return {
      ...base,
      lawName: rules.disclosureLaw.name,
      facts,
      sections: [
        {
          heading: 'About this disclosure',
          paragraphs: [
            'This disclosure explains what information is checked for your rental application, what is considered, and who provides the screening.',
          ],
        },
        dataSection,
        factorSection,
        serviceSection,
      ],
    };
  }

  if (kind === 'tool-notice') {
    return {
      ...base,
      lawName: rules.automatedToolLaw.name,
      facts,
      sections: [
        {
          heading: 'An automated tool is used',
          paragraphs: [
            'An automated decision-making tool is used in reviewing your rental application.',
          ],
        },
        { heading: 'What the tool does', paragraphs: [toolText] },
        serviceSection,
        {
          heading: 'If the outcome is a denial or worse terms',
          paragraphs: [
            `You will receive a separate notice within ${clocks.adverseNotice.days} days of the decision. It will explain how to ask questions about the tool, request a correction and request a human review.`,
          ],
        },
      ],
    };
  }

  const decisionDate = app.decisionDate!;
  return {
    ...base,
    lawName: rules.automatedToolLaw.name,
    facts: [
      ...facts,
      ['Decision', DECISION_LABELS[app.decision]],
      ['Decision date', formatDate(decisionDate)],
      [
        `Notice due (decision date + ${clocks.adverseNotice.days} days)`,
        formatDate(dueDateFor('adverseNotice', decisionDate, rules)),
      ],
    ],
    sections: [
      {
        heading: 'Outcome',
        paragraphs:
          app.decision === 'denied'
            ? ['Your rental application was denied.']
            : [
                'Your rental application was approved on less favorable terms:',
                app.worseTermsDetails || BLANK,
              ],
      },
      {
        heading: 'Use of an automated tool',
        paragraphs: ['An automated decision-making tool was used in this decision.', toolText],
      },
      dataSection,
      factorSection,
      serviceSection,
      {
        heading: 'What you can do',
        items: [
          `Ask questions about the tool. We will answer within ${clocks.toolQuestions.days} days.`,
          'Request a correction if information used about you is wrong.',
          `Request a human review. We will confirm your request within ${clocks.reviewConfirm.days} days and finish the review within ${clocks.reviewFinish.days} days of receiving it.`,
        ],
      },
    ],
  };
}
