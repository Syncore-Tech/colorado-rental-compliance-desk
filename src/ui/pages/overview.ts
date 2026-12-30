import {
  allClocks,
  attentionItems,
  summarize,
  type AppClock,
  type AttentionItem,
} from '../../lib/attention';
import { formatDate, type IsoDate } from '../../lib/dates';
import { COMPLETION_EVENT } from '../../lib/deadlines';
import { DOCUMENT_INFO } from '../../lib/documents';
import { EVENT_RULES } from '../../lib/records';
import { hasSampleData } from '../../lib/seed';
import type { EventKey } from '../../lib/types';
import {
  dayTile,
  DONE_TODAY,
  emptyState,
  pageHead,
  practiceNote,
  type Page,
  type PageContext,
} from '../components';
import { html, type Html } from '../html';
import { icon } from '../icons';

export function overviewPage({ state, today }: PageContext): Page {
  const { applications } = state;
  const summary = summarize(applications, today);
  const clocks = allClocks(applications, today);
  const items = attentionItems(applications, today);
  const upcoming = clocks.filter(({ clock }) => clock.status === 'upcoming').slice(0, 4);
  const recent = state.log.slice(-5).reverse();

  const head = pageHead({
    title: 'Overview',
    lede: headline(summary.overdue, summary.dueSoon),
    actions: html`<a class="button button-primary" href="#/applications/new"
      >${icon('plus')}Add application</a
    >`,
  });
  if (applications.length === 0) {
    return {
      title: 'Overview',
      body: html`${head}
      ${emptyState(
        'file',
        'Start with your first application',
        'Add an application to prepare its notices and track its deadlines, or load fictional sample data to look around.',
        html`<div class="button-row">
          <a class="button button-primary" href="#/applications/new">Add application</a>
          <button class="button" data-action="load-sample">Load sample data</button>
          <a class="button button-quiet" href="#/records">Import a file</a>
        </div>`,
      )}`,
    };
  }

  return {
    title: 'Overview',
    body: html`${head}
      ${hasSampleData(state) &&
      html`<div class="notice notice-sample" role="note">
        ${icon('file')}
        <div>
          <strong>You’re looking at fictional sample data</strong>
          <p>Try anything here. When you’re ready, remove the samples and add your own.</p>
        </div>
        <button class="button button-small" data-action="clear-sample">Remove samples</button>
      </div>`}
      ${practiceNote(clocks, today)}

      <ul class="stats">
        ${stat('overdue', 'Overdue', summary.overdue, '#/clocks?show=overdue')}
        ${stat('due_soon', 'Due soon', summary.dueSoon, '#/clocks?show=due_soon')}
        ${stat('upcoming', 'On track', summary.upcoming, '#/clocks?show=upcoming')}
        ${stat('pending', 'Pending applications', summary.pending, '#/applications?show=pending')}
      </ul>

      <div class="columns">
        <section class="panel" aria-labelledby="attention-title">
          <h2 id="attention-title" class="panel-title" tabindex="-1" data-focus-fallback>
            Needs attention <span class="count">${items.length}</span>
          </h2>
          ${items.length
            ? html`<ol class="attention">
                ${items.map((item) => attentionRow(item, today))}
              </ol>`
            : emptyState(
                'check',
                'You’re all caught up',
                'No overdue or due-soon deadlines, and no pending applications.',
              )}
        </section>

        <div class="stack">
          <section class="panel">
            <h2 class="panel-title">Coming up</h2>
            ${upcoming.length
              ? html`<ul class="mini-list">
                  ${upcoming.map(upcomingRow)}
                </ul>`
              : html`<p class="muted panel-text">No other deadlines are running.</p>`}
          </section>
          <section class="panel">
            <h2 class="panel-title">Recent activity <a href="#/records">View log</a></h2>
            <ul class="mini-list">
              ${recent.map(
                (entry) =>
                  html`<li>
                    <span class="clamp">${entry.description}</span>
                    <span class="muted"
                      >${entry.applicantLabel}${entry.eventDate &&
                      html`, ${formatDate(entry.eventDate)}`}</span
                    >
                  </li>`,
              )}
            </ul>
          </section>
        </div>
      </div>`,
  };
}

function headline(overdue: number, dueSoon: number): string {
  const deadlines = (n: number) => `${n} ${n === 1 ? 'deadline' : 'deadlines'}`;
  if (overdue && dueSoon) return `${deadlines(overdue)} overdue and ${dueSoon} due soon.`;
  if (overdue) return `${deadlines(overdue)} overdue.`;
  if (dueSoon) return `${deadlines(dueSoon)} due soon.`;
  return 'No deadlines need action right now.';
}

function stat(tone: string, label: string, value: number, href: string): Html {
  return html`<li class="stat ${value > 0 ? `tone-${tone}` : 'tone-none'}">
    <a href="${href}"><strong>${value}</strong> <span>${label}</span></a>
  </li>`;
}

function upcomingRow({ app, clock }: AppClock): Html {
  return html`<li>
    <a href="#/applications/${app.id}">${clock.label}</a>
    <span class="muted"
      >${app.applicantLabel}, due ${formatDate(clock.dueDate)} (${clock.daysRemaining} days)</span
    >
  </li>`;
}

function recordToday(appId: string, key: EventKey, text: string, label: string): Html {
  return html`<button
    class="button button-small"
    data-action="record-today"
    data-app="${appId}"
    data-key="${key}"
    aria-label="${text}: ${EVENT_RULES[key].label}, ${label}"
  >
    ${icon('check')}${text}
  </button>`;
}

function attentionRow(item: AttentionItem, today: IsoDate): Html {
  const { app } = item;
  const base = `#/applications/${app.id}`;
  let tile: Html;
  let title: string;
  let detail: string;
  let practice = false;
  let actions: Html;

  if (item.kind === 'clock') {
    const { clock } = item;
    practice = clock.beforeEffectiveDate;
    tile = dayTile(clock);
    title = clock.label;
    detail = `Due ${formatDate(clock.dueDate)}`;
    actions = html`${recordToday(
        app.id,
        COMPLETION_EVENT[clock.id],
        DONE_TODAY[clock.id],
        app.applicantLabel,
      )}
      ${clock.id === 'adverseNotice' &&
      html`<a
        class="button button-small button-quiet"
        href="${base}/documents/adverse-notice"
        aria-label="Open notice for ${app.applicantLabel}"
        >Open notice</a
      >`}`;
  } else if (item.kind === 'document') {
    const { title: name, givenEvent } = DOCUMENT_INFO[item.document];
    tile = html`<div class="day-tile tone-pending">${icon('file')} <span>To give</span></div>`;
    title = `Give: ${name}`;
    detail = `Applied ${formatDate(app.applicationDate)}`;
    actions = html`${recordToday(app.id, givenEvent, 'Mark given today', app.applicantLabel)}
      <a
        class="button button-small button-quiet"
        href="${base}/documents/${item.document}"
        aria-label="Open document for ${app.applicantLabel}"
        >Open document</a
      >`;
  } else {
    tile = html`<div class="day-tile tone-pending">${icon('edit')} <span>Pending</span></div>`;
    title = 'Record a decision';
    detail = `Applied ${app.applicationDate === today ? 'today' : formatDate(app.applicationDate)}`;
    actions = html`<a
      class="button button-small"
      href="${base}/edit"
      aria-label="Record decision for ${app.applicantLabel}"
      >${icon('edit')}Record decision</a
    >`;
  }

  return html`<li class="attention-row">
    ${tile}
    <div class="attention-main">
      <h3>${title} ${practice && html`<span class="tag tag-practice">Practice</span>`}</h3>
      <p>
        <a href="${base}">${app.applicantLabel}</a>
        <span class="muted">${app.property}</span>
      </p>
      <p class="muted">${detail}</p>
    </div>
    <div class="attention-actions">${actions}</div>
  </li>`;
}
