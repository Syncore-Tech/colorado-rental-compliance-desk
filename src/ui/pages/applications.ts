import { RULES } from '../../../rules.config';
import { formatDate, isValidDate, type IsoDate } from '../../lib/dates';
import {
  clocksFor,
  compareClocks,
  describeRemaining,
  dueDateFor,
  isOpen,
  retentionUntil,
} from '../../lib/deadlines';
import {
  DOCUMENT_INFO,
  DOCUMENT_KINDS,
  documentGivenOn,
  whyUnavailable,
} from '../../lib/documents';
import { canRecord, EVENT_RULES, LIMITS, type FieldError } from '../../lib/records';
import {
  DECISION_LABELS,
  isAdverse,
  type Application,
  type ApplicationDetails,
  type Decision,
  type EventKey,
} from '../../lib/types';
import {
  clockRow,
  decisionTag,
  emptyState,
  filterLinks,
  NO_CLOCKS_TEXT,
  pageHead,
  recordForm,
  type Page,
  type PageContext,
} from '../components';
import { html, type Html } from '../html';
import { icon } from '../icons';

const DATA_OPTIONS = [
  'Credit report',
  'Eviction history',
  'Criminal history',
  'Income verification',
  'Employment verification',
  'Rental history',
  'Identity verification',
];

// ---- List ---------------------------------------------------------------

export function applicationsPage({ state, today, show }: PageContext): Page {
  const hasDeadline = (app: Application) => clocksFor(app, today).some(isOpen);
  const filters: { value: string; label: string; test: (app: Application) => boolean }[] = [
    { value: '', label: 'All', test: () => true },
    { value: 'pending', label: 'Pending', test: (app) => app.decision === 'pending' },
    { value: 'deadlines', label: 'With deadlines', test: hasDeadline },
    { value: 'decided', label: 'Decided', test: (app) => app.decision !== 'pending' },
  ];
  const current = filters.find((f) => f.value === show) ?? filters[0]!;
  const apps = state.applications
    .filter(current.test)
    .sort((a, b) => b.applicationDate.localeCompare(a.applicationDate));

  return {
    title: 'Applications',
    body: html`${pageHead({
        title: 'Applications',
        actions: html`<a class="button button-primary" href="#/applications/new"
          >${icon('plus')}Add application</a
        >`,
      })}
      ${state.applications.length === 0
        ? emptyState(
            'file',
            'No applications yet',
            'Add one, or load the fictional sample data to look around.',
            html`<div class="button-row">
              <a class="button button-primary" href="#/applications/new">Add application</a>
              <button class="button" data-action="load-sample">Load sample data</button>
            </div>`,
          )
        : html`${filterLinks(
            'Filter applications',
            '#/applications',
            current.value,
            filters.map(({ value, label, test }) => ({
              value,
              label,
              count: state.applications.filter(test).length,
            })),
          )}
          ${apps.length === 0
            ? emptyState('file', 'Nothing here', 'No applications match this filter right now.')
            : applicationsTable(apps, today)}`}`,
  };
}

function applicationsTable(apps: Application[], today: IsoDate): Html {
  return html`<table class="table panel" role="table">
    <thead role="rowgroup">
      <tr role="row">
        <th role="columnheader" scope="col" class="col-wide">Applicant</th>
        <th role="columnheader" scope="col">Applied</th>
        <th role="columnheader" scope="col">Automated tool</th>
        <th role="columnheader" scope="col">Decision</th>
        <th role="columnheader" scope="col">Next deadline</th>
      </tr>
    </thead>
    <tbody role="rowgroup">
      ${apps.map((app) => applicationRow(app, today))}
    </tbody>
  </table>`;
}

function applicationRow(app: Application, today: IsoDate): Html {
  const next = clocksFor(app, today).filter(isOpen).sort(compareClocks)[0];
  return html`<tr role="row">
    <th role="rowheader" scope="row">
      <a href="#/applications/${app.id}">${app.applicantLabel}</a>
      <span class="muted block">${app.property}</span>
    </th>
    <td role="cell" data-label="Applied">${formatDate(app.applicationDate)}</td>
    <td role="cell" data-label="Automated tool">${app.automatedToolUsed ? 'Yes' : 'No'}</td>
    <td role="cell" data-label="Decision">
      <div>
        ${decisionTag(app)}
        ${app.decisionDate &&
        html`<span class="muted block">${formatDate(app.decisionDate)}</span>`}
      </div>
    </td>
    <td role="cell" data-label="Next deadline">
      ${next
        ? html`<div>
            <span class="tag tag-${next.status}">${describeRemaining(next)}</span>
            <span class="muted block">${next.label}</span>
          </div>`
        : html`<span class="muted">None</span>`}
    </td>
  </tr>`;
}

// ---- One application ----------------------------------------------------

function fact(label: string, value: Html | string): Html {
  return html`<div><dt>${label}</dt><dd>${value}</dd></div>`;
}

function valueList(items: string[]): Html | string {
  return items.length
    ? html`<ul class="plain">
        ${items.map((i) => html`<li>${i}</li>`)}
      </ul>`
    : 'Not provided';
}

export function applicationPage(app: Application, { today }: PageContext): Page {
  const clocks = clocksFor(app, today).sort(compareClocks);
  const events = (Object.keys(EVENT_RULES) as EventKey[]).filter((key) => canRecord(app, key));

  return {
    title: app.applicantLabel,
    body: html`${pageHead({
        title: app.applicantLabel,
        tag: decisionTag(app),
        lede: app.property,
        crumbs: [{ href: '#/applications', label: 'Applications' }],
        actions: html`<a class="button" href="#/applications/${app.id}/edit"
          >${icon('edit')}Edit application</a
        >`,
      })}
      <div class="columns">
        <div class="stack">
          <section class="panel">
            <h2 class="panel-title">Response clocks</h2>
            ${clocks.length
              ? html`<ul class="clocks">
                  ${clocks.map((c) => clockRow(app, c, today, { showApplicant: false }))}
                </ul>`
              : emptyState('clock', 'No clocks are running', NO_CLOCKS_TEXT)}
          </section>

          <section class="panel">
            <h2 class="panel-title">Documents</h2>
            <ul class="rows">
              ${DOCUMENT_KINDS.map((kind) => {
                const info = DOCUMENT_INFO[kind];
                const reason = whyUnavailable(app, kind);
                const given = documentGivenOn(app, kind);
                return html`<li class="${reason && 'is-off'}">
                  <div>
                    <strong>${info.title}</strong>
                    <span class="muted block"
                      >${reason ?? (given ? `Given ${formatDate(given)}` : 'Not given yet')}</span
                    >
                  </div>
                  ${!reason &&
                  html`<a
                    class="button button-small"
                    href="#/applications/${app.id}/documents/${kind}"
                    aria-label="Open ${info.title}"
                    >${icon('file')}Open</a
                  >`}
                </li>`;
              })}
            </ul>
          </section>

          <section class="panel">
            <h2 class="panel-title">Recorded dates</h2>
            <ul class="rows events">
              ${events.map((key) => eventRow(app, key, today))}
            </ul>
          </section>
        </div>

        <section class="panel">
          <h2 class="panel-title">Details</h2>
          <dl class="facts">
            ${fact('Applied', formatDate(app.applicationDate))}
            ${app.decisionDate && fact('Decision date', formatDate(app.decisionDate))}
            ${app.decisionDate &&
            fact('Keep records until', formatDate(retentionUntil(app.decisionDate)))}
            ${app.worseTermsDetails && fact('Worse terms', app.worseTermsDetails)}
            ${fact('Screening service', app.screeningService || 'Not provided')}
            ${fact('Automated tool used', app.automatedToolUsed ? 'Yes' : 'No')}
            ${app.automatedToolDescription &&
            fact('What the tool does', app.automatedToolDescription)}
            ${fact('Data checked', valueList(app.dataChecked))}
            ${fact('General factors', valueList(app.generalFactors))}
          </dl>
        </section>
      </div>`,
  };
}

function eventRow(app: Application, key: EventKey, today: IsoDate): Html {
  const recorded = app.events[key];
  const { label } = EVENT_RULES[key];
  return html`<li data-focus="${app.id}:${key}" tabindex="-1">
    <div>
      ${label}
      <span class="muted block">${recorded ? formatDate(recorded) : 'Not recorded'}</span>
    </div>
    ${recorded
      ? html`<details class="change">
          <summary class="button button-small" aria-label="Change date: ${label}">Change</summary>
          <div class="change-body">
            ${recordForm(app, key, today, 'Save date')}
            <button
              class="button button-small button-quiet"
              data-action="clear-event"
              data-app="${app.id}"
              data-key="${key}"
              aria-label="Clear date: ${label}"
            >
              Clear
            </button>
          </div>
        </details>`
      : recordForm(app, key, today)}
  </li>`;
}

// ---- Form ---------------------------------------------------------------

interface FieldOptions {
  name: keyof ApplicationDetails;
  label: string;
  hint?: string;
  optional?: boolean;
  showWhen?: 'tool' | 'decided' | 'worse-terms';
}

/** Label, hint and error around one control. `control` gets the attributes that tie them together. */
function field(options: FieldOptions, control: (attributes: Html) => Html): Html {
  const { name, label, hint, optional, showWhen } = options;
  const describedBy = `${hint ? `hint-${name} ` : ''}error-${name}`;
  return html`<div class="field" data-field="${name}" data-show-when="${showWhen ?? 'always'}">
    <label for="field-${name}"
      >${label}${optional && html` <span class="optional">(optional)</span>`}</label
    >
    ${hint && html`<p class="hint" id="hint-${name}">${hint}</p>`}
    ${control(html`id="field-${name}" name="${name}" aria-describedby="${describedBy}"`)}
    ${errorSlot(name)}
  </div>`;
}

function errorSlot(name: string): Html {
  return html`<p class="field-error" id="error-${name}" hidden></p>`;
}

function formSection(id: string, title: string, text: string, fields: Html): Html {
  return html`<div class="form-section panel" role="group" aria-labelledby="${id}">
    <div class="form-section-head">
      <h2 id="${id}">${title}</h2>
      <p class="muted">${text}</p>
    </div>
    <div class="form-section-body">${fields}</div>
  </div>`;
}

const DECISION_HINTS: Record<Decision, string> = {
  pending: 'No decision yet',
  approved: 'On the terms you advertised',
  approved_worse_terms: 'For example a higher deposit or a co-signer',
  denied: 'The application was turned down',
};

export function applicationFormPage(app: Application | null, { today }: PageContext): Page {
  const title = app ? `Edit ${app.applicantLabel}` : 'Add application';
  const otherData = app?.dataChecked.filter((d) => !DATA_OPTIONS.includes(d)) ?? [];
  const decision = app?.decision ?? 'pending';
  const back = app ? `#/applications/${app.id}` : '#/applications';

  const applicantFields = html`${field(
    {
      name: 'applicantLabel',
      label: 'Applicant label',
      hint: `A unit number or initials work. The full name isn’t needed. Up to ${LIMITS.applicantLabel} characters.`,
    },
    (attributes) =>
      html`<input ${attributes} value="${app?.applicantLabel ?? ''}" maxlength="${LIMITS.applicantLabel}" autocomplete="off" required />`,
  )}
  ${field(
    { name: 'property', label: 'Property', hint: 'Address and unit, as it should read on notices.' },
    (attributes) =>
      html`<input ${attributes} value="${app?.property ?? ''}" maxlength="${LIMITS.property}" autocomplete="off" required />`,
  )}
  ${field(
    { name: 'applicationDate', label: 'Application date' },
    (attributes) =>
      html`<input type="date" ${attributes} value="${app?.applicationDate ?? today}" max="${today}" required />`,
  )}`;

  const screeningFields = html`${field(
    { name: 'screeningService', label: 'Screening service name', optional: true },
    (attributes) =>
      html`<input ${attributes} value="${app?.screeningService ?? ''}" maxlength="${LIMITS.screeningService}" autocomplete="off" />`,
  )}
  <div class="field" data-field="dataChecked">
    <div role="group" aria-labelledby="data-label">
      <span id="data-label" class="group-label">Data checked</span>
      <div class="checks">
        ${DATA_OPTIONS.map(
          (option) =>
            html`<label class="check">
              <input
                type="checkbox"
                name="dataChecked"
                value="${option}"
                ${app?.dataChecked.includes(option) && html`checked`}
              />
              ${option}
            </label>`,
        )}
      </div>
    </div>
    <label for="field-otherData">Other data checked <span class="optional">(optional)</span></label>
    <p class="hint" id="hint-otherData">One per line.</p>
    <textarea id="field-otherData" name="otherData" rows="2" aria-describedby="hint-otherData error-dataChecked">
${otherData.join('\n')}</textarea>
    ${errorSlot('dataChecked')}
  </div>
  ${field(
    {
      name: 'generalFactors',
      label: 'General factors considered',
      hint: 'One per line, for example “Income compared to rent”.',
    },
    (attributes) =>
      html`<textarea ${attributes} rows="4">
${app?.generalFactors.join('\n') ?? ''}</textarea>`,
  )}`;

  const toolFields = html`<label class="check check-card">
      <input
        type="checkbox"
        name="automatedToolUsed"
        ${app?.automatedToolUsed && html`checked`}
      />
      <span
        ><strong>An automated tool was used</strong>
        <span class="muted block">It produced a score, ranking or recommendation</span></span
      >
    </label>
    ${field(
      {
        name: 'automatedToolDescription',
        label: 'What the tool does',
        hint: 'Plain words. This appears in the notices.',
        showWhen: 'tool',
      },
      (attributes) =>
        html`<textarea ${attributes} rows="3" maxlength="${LIMITS.automatedToolDescription}">
${app?.automatedToolDescription ?? ''}</textarea>`,
    )}`;

  const decisionFields = html`<div class="choices" role="radiogroup" aria-labelledby="section-decision">
      ${(Object.keys(DECISION_LABELS) as Decision[]).map(
        (value) =>
          html`<label class="check check-card">
            <input
              type="radio"
              name="decision"
              value="${value}"
              ${value === decision && html`checked`}
            />
            <span
              ><strong>${DECISION_LABELS[value]}</strong>
              <span class="muted block">${DECISION_HINTS[value]}</span></span
            >
          </label>`,
      )}
    </div>
    ${field(
      { name: 'decisionDate', label: 'Decision date', showWhen: 'decided' },
      (attributes) =>
        html`<input type="date" ${attributes} value="${app?.decisionDate ?? ''}" max="${today}" />`,
    )}
    ${field(
      {
        name: 'worseTermsDetails',
        label: 'Worse terms',
        hint: 'For example a higher deposit or a co-signer requirement. This appears in the notice.',
        showWhen: 'worse-terms',
      },
      (attributes) =>
        html`<textarea ${attributes} rows="2" maxlength="${LIMITS.worseTermsDetails}">
${app?.worseTermsDetails ?? ''}</textarea>`,
    )}
    <p class="form-hint" role="status" data-form-hint hidden></p>`;

  return {
    title,
    body: html`${pageHead({
        title,
        crumbs: [{ href: back, label: app ? app.applicantLabel : 'Applications' }],
      })}
      <form
        class="form"
        data-form="application"
        data-app="${app?.id ?? ''}"
        data-review-open="${app &&
        clocksFor({ ...app, decision: 'denied' }, today).some(
          (c) => isOpen(c) && c.id !== 'adverseNotice' && c.id !== 'toolQuestions',
        ) &&
        'yes'}"
        novalidate
      >
        <div class="form-errors" role="group" aria-label="Problems to fix" tabindex="-1" hidden></div>
        ${formSection(
          'section-applicant',
          'Applicant and property',
          'Who applied, and for which unit.',
          applicantFields,
        )}
        ${formSection(
          'section-screening',
          'Screening',
          `What you check and consider. ${RULES.disclosureLaw.name} asks you to disclose this.`,
          screeningFields,
        )}
        ${formSection(
          'section-tool',
          'Automated tool',
          `${RULES.automatedToolLaw.name} notices and clocks apply only when a tool is used.`,
          toolFields,
        )}
        ${formSection(
          'section-decision',
          'Decision',
          'Leave this as pending until you decide.',
          decisionFields,
        )}
        <div class="form-actions">
          <button class="button button-primary">Save application</button>
          <a class="button button-quiet" href="${back}">Cancel</a>
        </div>
      </form>`,
  };
}

/** Shows only the fields that apply to the current choices, and what saving will start or stop. */
export function syncFormVisibility(form: HTMLFormElement): void {
  const details = readApplicationForm(form);
  const { decision, decisionDate, automatedToolUsed } = details;
  const visible: Record<string, boolean> = {
    always: true,
    tool: automatedToolUsed,
    decided: decision !== 'pending',
    'worse-terms': decision === 'approved_worse_terms',
  };
  for (const element of form.querySelectorAll<HTMLElement>('[data-show-when]')) {
    element.hidden = !visible[element.dataset.showWhen!];
  }

  let hint = '';
  if (automatedToolUsed && isAdverse(decision)) {
    hint = decisionDate
      ? `The adverse-outcome notice will be due ${formatDate(dueDateFor('adverseNotice', decisionDate))}.`
      : `The adverse-outcome notice is due ${RULES.clocks.adverseNotice.days} days after the decision date.`;
  } else if (automatedToolUsed && decision === 'approved' && form.dataset.reviewOpen) {
    hint =
      'There is an open human-review request. Saving this as Approved stops its clocks. The request stays in the records.';
  }
  const slot = form.querySelector<HTMLElement>('[data-form-hint]')!;
  if (slot.textContent !== hint) slot.textContent = hint;
  slot.hidden = !hint;
}

/** Puts each message next to its field and lists them all at the top. */
export function showFormErrors(form: HTMLFormElement, errors: FieldError[]): void {
  for (const wrapper of form.querySelectorAll<HTMLElement>('[data-field]')) {
    const message = errors.find((e) => e.field === wrapper.dataset.field)?.message ?? '';
    const slot = wrapper.querySelector<HTMLElement>('.field-error')!;
    slot.textContent = message;
    slot.hidden = !message;
    wrapper.classList.toggle('has-error', Boolean(message));
    const control = errorControl(wrapper);
    if (message) control?.setAttribute('aria-invalid', 'true');
    else control?.removeAttribute('aria-invalid');
  }

  const box = form.querySelector<HTMLElement>('.form-errors')!;
  box.hidden = errors.length === 0;
  box.innerHTML = errors.length
    ? html`<h2>${errors.length === 1 ? 'Fix 1 problem' : `Fix ${errors.length} problems`} to save</h2>
        <ul>
          ${errors.map(
            (e) =>
              html`<li>
                <button type="button" class="link" data-action="focus-field" data-name="${e.field}">
                  ${e.message}
                </button>
              </li>`,
          )}
        </ul>`.value
    : '';
}

function errorControl(wrapper: HTMLElement): HTMLElement | null {
  return wrapper.querySelector<HTMLElement>('textarea, input:not([type="checkbox"])');
}

export function focusField(form: HTMLElement, name: string): void {
  const wrapper = form.querySelector<HTMLElement>(`[data-field="${name}"]`);
  if (wrapper) errorControl(wrapper)?.focus();
}

export function readApplicationForm(form: HTMLFormElement): ApplicationDetails {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? '').trim();
  const lines = (name: string) =>
    text(name)
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  const unique = (items: string[]) => [...new Set(items)];
  const decisionDate = text('decisionDate');

  return {
    applicantLabel: text('applicantLabel'),
    property: text('property'),
    applicationDate: text('applicationDate'),
    screeningService: text('screeningService'),
    dataChecked: unique([...data.getAll('dataChecked').map(String), ...lines('otherData')]),
    generalFactors: unique(lines('generalFactors')),
    automatedToolUsed: data.has('automatedToolUsed'),
    automatedToolDescription: text('automatedToolDescription'),
    decision: text('decision') as Decision,
    decisionDate: isValidDate(decisionDate) ? decisionDate : null,
    worseTermsDetails: text('worseTermsDetails'),
  };
}
