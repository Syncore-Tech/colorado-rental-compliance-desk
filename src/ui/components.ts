import { RULES, type ClockId } from '../../rules.config';
import type { AppClock } from '../lib/attention';
import { daysBetween, formatDate, type IsoDate } from '../lib/dates';
import {
  COMPLETION_EVENT,
  describeRemaining,
  isOpen,
  type Clock,
  type ClockStatus,
} from '../lib/deadlines';
import { EVENT_RULES } from '../lib/records';
import { DECISION_LABELS, type Application, type AppState, type EventKey } from '../lib/types';
import { html, type Html } from './html';
import { icon, type IconName } from './icons';

export interface LogView {
  query: string;
  type: string;
  page: number;
}

export interface PageContext {
  state: AppState;
  today: IsoDate;
  /** The `show` value from the address, used by the list filters. */
  show: string;
  logView: LogView;
}

export interface Page {
  title: string;
  body: Html;
}

export const STATUS_LABELS: Record<ClockStatus, string> = {
  overdue: 'Overdue',
  due_soon: 'Due soon',
  upcoming: 'Upcoming',
  stopped: 'Stopped',
  done: 'Done',
};

/** Button text for recording today's date against a clock. */
export const DONE_TODAY: Record<ClockId, string> = {
  adverseNotice: 'Mark sent today',
  toolQuestions: 'Mark answered today',
  reviewConfirm: 'Mark confirmed today',
  reviewFinish: 'Mark finished today',
};

export function pageHead(options: {
  title: string;
  lede?: Html | string;
  crumbs?: { href: string; label: string }[];
  actions?: Html;
  tag?: Html;
}): Html {
  const { title, lede, crumbs, actions, tag } = options;
  return html`${crumbs &&
    html`<nav class="crumbs" aria-label="Breadcrumb">
      ${crumbs.map((c) => html`<a href="${c.href}">${icon('left')}${c.label}</a>`)}
    </nav>`}
    <div class="page-head">
      <div class="page-title">
        <div class="title-line"><h1 tabindex="-1">${title}</h1>${tag}</div>
        ${lede && html`<p class="lede">${lede}</p>`}
      </div>
      ${actions && html`<div class="button-row page-actions">${actions}</div>`}
    </div>`;
}

export function statusTag(status: ClockStatus): Html {
  return html`<span class="tag tag-${status}">${STATUS_LABELS[status]}</span>`;
}

export function decisionTag(app: Pick<Application, 'decision'>): Html {
  return html`<span class="tag tag-${app.decision}">${DECISION_LABELS[app.decision]}</span>`;
}

export function emptyState(name: IconName, title: string, text: string, action?: Html): Html {
  return html`<div class="empty">
    ${icon(name)}
    <h3>${title}</h3>
    <p>${text}</p>
    ${action}
  </div>`;
}

export const NO_CLOCKS_TEXT =
  'Clocks start when an automated tool was used and there is a denial, worse terms, a question or a review request.';

/** Filter links that change the `show` part of the address. */
export function filterLinks(
  label: string,
  base: string,
  current: string,
  options: { value: string; label: string; count: number }[],
): Html {
  return html`<nav class="segments" aria-label="${label}">
    ${options.map(
      (o) =>
        html`<a
          href="${o.value ? `${base}?show=${o.value}` : base}"
          ${o.value === current && html`aria-current="true"`}
          >${o.label} <span class="count">${o.count}</span></a
        >`,
    )}
  </nav>`;
}

export function sourceLinks(): Html {
  return html`<ul class="sources">
    ${RULES.sources.map(
      (s) =>
        html`<li>
          <a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.label}</a>
          <span class="print-url">${s.url}</span>
        </li>`,
    )}
  </ul>`;
}

/** Explains why clocks for early decisions are marked "Practice". */
export function practiceNote(clocks: AppClock[], today: IsoDate): Html | null {
  const open = clocks.filter(({ clock }) => isOpen(clock));
  const practice = open.filter(({ clock }) => clock.beforeEffectiveDate).length;
  if (practice === 0) return null;
  const { name, effectiveDate } = RULES.automatedToolLaw;
  const days = daysBetween(today, effectiveDate);
  const title =
    days > 0
      ? `Practice mode: ${name} takes effect in ${days} ${days === 1 ? 'day' : 'days'}, on ${formatDate(effectiveDate)}`
      : `${name} took effect on ${formatDate(effectiveDate)}: ${practice} of ${open.length} open clocks ${practice === 1 ? 'is' : 'are'} for practice`;
  return html`<div class="notice" role="note">
    ${icon('info')}
    <div>
      <strong>${title}</strong>
      <p>
        Clocks marked <span class="tag tag-practice">Practice</span> follow decisions made before
        that date, which the law doesn’t cover. They count down the same way, so you can try the
        workflow.
      </p>
    </div>
  </div>`;
}

/** Date field plus button that records one event. */
export function recordForm(
  app: Application,
  key: EventKey,
  today: IsoDate,
  buttonText = 'Record',
): Html {
  const min = EVENT_RULES[key].notBefore?.(app) ?? '';
  const recorded = app.events[key];
  // A date from before the current decision or request is stale; suggest today.
  const value = recorded && recorded >= min ? recorded : today;
  const label = `${EVENT_RULES[key].label}, ${app.applicantLabel}`;
  return html`<form class="record-form" data-form="record-event" data-app="${app.id}" data-key="${key}">
    <input
      type="date"
      name="date"
      required
      value="${value}"
      min="${min}"
      max="${today}"
      aria-label="Date: ${label}"
    />
    <button class="button button-small" aria-label="${buttonText}: ${label}">${buttonText}</button>
  </form>`;
}

/** The day count, drawn like a page of a tear-off calendar. */
export function dayTile(clock: Clock): Html {
  const [first = '', ...rest] = describeRemaining(clock).split(' ');
  const counting = isOpen(clock) && clock.daysRemaining !== 0;
  const mark = clock.status === 'stopped' ? 'pause' : clock.status === 'done' ? 'check' : 'clock';
  return html`<div class="day-tile tone-${clock.status}">
    ${counting
      ? html`<strong>${first}</strong> <span>${rest.join(' ')}</span>`
      : html`${icon(mark)} <span>${describeRemaining(clock)}</span>`}
  </div>`;
}

/** The time allowed, with the elapsed part filled in. */
function clockTrack(clock: Clock, today: IsoDate): Html {
  const total = Math.max(daysBetween(clock.startDate, clock.dueDate), 1);
  const elapsed = daysBetween(clock.startDate, clock.completedOn ?? today);
  const percent = Math.min(Math.max((elapsed / total) * 100, 0), 100);
  return html`${clock.status !== 'stopped' &&
    html`<div class="track" aria-hidden="true">
      <div class="track-fill" style="width:${percent.toFixed(1)}%"></div>
    </div>`}
    <div class="track-ends">
      <span>Started ${formatDate(clock.startDate)}</span>
      <span>Due <strong>${formatDate(clock.dueDate)}</strong></span>
    </div>`;
}

export function clockRow(
  app: Application,
  clock: Clock,
  today: IsoDate,
  options: { showApplicant: boolean },
): Html {
  const key = COMPLETION_EVENT[clock.id];
  return html`<li
    class="clock tone-${clock.status} clock-${clock.status}"
    data-focus="${app.id}:${key}"
    tabindex="-1"
  >
    ${dayTile(clock)}
    <div class="clock-main">
      <h3>
        ${clock.label} ${!options.showApplicant && statusTag(clock.status)}
        ${clock.beforeEffectiveDate &&
        isOpen(clock) &&
        html`<span class="tag tag-practice">Practice</span>`}
      </h3>
      ${options.showApplicant &&
      html`<p class="muted">
        <a href="#/applications/${app.id}">${app.applicantLabel}</a>, ${app.property}
      </p>`}
      ${clockTrack(clock, today)}
      ${clock.status === 'stopped' &&
      html`<p class="note">
        Stopped because the decision is now Approved. If you still answered the request, record the
        date.
      </p>`}
    </div>
    <div class="clock-action">
      ${clock.completedOn
        ? html`<span class="muted">Recorded ${formatDate(clock.completedOn)}</span>`
        : recordForm(app, key, today, 'Mark done')}
    </div>
  </li>`;
}
