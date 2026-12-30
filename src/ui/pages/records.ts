import { RULES } from '../../../rules.config';
import { formatDate } from '../../lib/dates';
import { retentionUntil } from '../../lib/deadlines';
import { entryRetentionUntil } from '../../lib/export';
import { LOG_TYPE_LABELS, type AppState, type LogEntry, type LogType } from '../../lib/types';
import {
  decisionTag,
  emptyState,
  pageHead,
  type LogView,
  type Page,
  type PageContext,
} from '../components';
import { html, type Html } from '../html';
import { icon } from '../icons';

const TIMESTAMP = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
export const LOG_PAGE_SIZE = 15;

export function recordsPage({ state, logView }: PageContext): Page {
  const decided = state.applications
    .filter((app) => app.decisionDate)
    .sort((a, b) => b.decisionDate!.localeCompare(a.decisionDate!));

  return {
    title: 'Decision records',
    body: html`${pageHead({
        title: 'Decision records',
        lede: `Keep each record for ${RULES.retentionYears} years after the decision. Records live only in this browser, and clearing site data deletes them, so export a copy regularly.`,
        actions: html`<button class="button" data-action="export-csv">
            ${icon('download')}Export CSV
          </button>
          <button class="button button-primary" data-action="export-json">
            ${icon('download')}Export JSON
          </button>`,
      })}

      <section class="section" aria-labelledby="decisions-title">
        <h2 id="decisions-title">Decisions <span class="count">${decided.length}</span></h2>
        ${decided.length === 0
          ? emptyState('archive', 'No decisions yet', 'Decisions appear here once you record them.')
          : html`<table class="table panel" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col" class="col-wide">Applicant</th>
                  <th role="columnheader" scope="col">Decision</th>
                  <th role="columnheader" scope="col">Decision date</th>
                  <th role="columnheader" scope="col">Keep until</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                ${decided.map(
                  (app) =>
                    html`<tr role="row">
                      <th role="rowheader" scope="row">
                        <a href="#/applications/${app.id}">${app.applicantLabel}</a>
                        <span class="muted block">${app.property}</span>
                      </th>
                      <td role="cell" data-label="Decision">${decisionTag(app)}</td>
                      <td role="cell" data-label="Decision date">${formatDate(app.decisionDate!)}</td>
                      <td role="cell" data-label="Keep until">
                        ${formatDate(retentionUntil(app.decisionDate!))}
                      </td>
                    </tr>`,
                )}
              </tbody>
            </table>`}
      </section>

      <section class="section" aria-labelledby="log-title">
        <h2 id="log-title">Log</h2>
        <form class="toolbar" role="search" aria-label="Filter the log" data-form="log-filter">
          <label>
            Search
            <input
              type="search"
              name="query"
              value="${logView.query}"
              placeholder="Applicant, property or entry"
              autocomplete="off"
            />
          </label>
          <label>
            Type
            <select name="type">
              <option value="">All types</option>
              ${(Object.keys(LOG_TYPE_LABELS) as LogType[]).map(
                (type) =>
                  html`<option value="${type}" ${type === logView.type && html`selected`}>
                    ${LOG_TYPE_LABELS[type]}
                  </option>`,
              )}
            </select>
          </label>
        </form>
        <div id="log-results">${logResults(state, logView)}</div>
      </section>

      <section class="section panel data-panel" aria-labelledby="data-title">
        <h2 id="data-title" class="panel-title">Manage data</h2>
        <div class="data-row">
          <div>
            <h3>Import a JSON export</h3>
            <p class="muted">Restores a file made with Export JSON. It replaces everything stored here.</p>
          </div>
          <div>
            <input
              type="file"
              id="import-file"
              class="visually-hidden"
              accept=".json,application/json"
              data-import
            />
            <label class="button" for="import-file">${icon('upload')}Import JSON</label>
          </div>
        </div>
        <div class="data-row">
          <div>
            <h3>Load sample data</h3>
            <p class="muted">Fictional applications to practice with. Replaces everything stored here.</p>
          </div>
          <button class="button" data-action="load-sample">Load sample data</button>
        </div>
        <div class="data-row">
          <div>
            <h3>Delete all records</h3>
            <p class="muted">Removes every application and log entry from this browser.</p>
          </div>
          <button class="button button-danger" data-action="delete-all">
            ${icon('trash')}Delete all records
          </button>
        </div>
      </section>`,
  };
}

function matches(entry: LogEntry, { query, type }: LogView): boolean {
  if (type && entry.type !== type) return false;
  const text = `${entry.applicantLabel} ${entry.property} ${entry.description}`.toLowerCase();
  return text.includes(query.toLowerCase());
}

/** The filtered log, newest first. Rows on other pages are only hidden, so printing includes them. */
export function logResults(state: AppState, view: LogView): Html {
  if (state.log.length === 0) {
    return emptyState('archive', 'Nothing logged yet', 'Each change you save is added to the log.');
  }
  const rows = state.log.filter((entry) => matches(entry, view)).reverse();
  if (rows.length === 0) {
    return emptyState('archive', 'No matching entries', 'Try a different search or type.');
  }

  const pages = Math.ceil(rows.length / LOG_PAGE_SIZE);
  const page = Math.min(Math.max(view.page, 1), pages);
  const first = (page - 1) * LOG_PAGE_SIZE;
  const last = Math.min(first + LOG_PAGE_SIZE, rows.length);

  return html`<table class="table panel" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">Recorded</th>
          <th role="columnheader" scope="col">Applicant</th>
          <th role="columnheader" scope="col" class="col-wide">Entry</th>
          <th role="columnheader" scope="col">Event date</th>
          <th role="columnheader" scope="col">Keep until</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        ${rows.map((entry, i) => {
          const until = entryRetentionUntil(entry, state);
          return html`<tr role="row" class="${(i < first || i >= last) && 'off-page'}">
            <td role="cell" data-label="Recorded">
              <time datetime="${entry.recordedAt}"
                >${TIMESTAMP.format(new Date(entry.recordedAt))}</time
              >
            </td>
            <td role="cell" data-label="Applicant">${entry.applicantLabel}</td>
            <td role="cell" data-label="Entry" class="entry">
              <span class="log-type">${LOG_TYPE_LABELS[entry.type]}</span> ${entry.description}
            </td>
            <td role="cell" data-label="Event date">
              ${entry.eventDate ? formatDate(entry.eventDate) : 'None'}
            </td>
            <td role="cell" data-label="Keep until">
              ${until ? formatDate(until) : 'Set by decision'}
            </td>
          </tr>`;
        })}
      </tbody>
    </table>
    <nav class="pager" aria-label="Log pages">
      <p role="status" tabindex="-1" data-log-count>
        Showing ${first + 1} to ${last} of ${rows.length}
      </p>
      ${pages > 1 &&
      html`<div class="button-row">
        ${pageButton('Newer', page - 1, page === 1)} ${pageButton('Older', page + 1, page === pages)}
      </div>`}
    </nav>`;
}

function pageButton(label: string, page: number, disabled: boolean): Html {
  return html`<button
    class="button button-small"
    data-action="log-page"
    data-page="${page}"
    ${disabled && html`disabled`}
  >
    ${label}
  </button>`;
}
