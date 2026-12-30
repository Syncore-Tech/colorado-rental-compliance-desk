import { allClocks } from '../../lib/attention';
import type { ClockStatus } from '../../lib/deadlines';
import {
  clockRow,
  emptyState,
  filterLinks,
  NO_CLOCKS_TEXT,
  pageHead,
  practiceNote,
  STATUS_LABELS,
  type Page,
  type PageContext,
} from '../components';
import { html } from '../html';

const GROUPS: ClockStatus[] = ['overdue', 'due_soon', 'upcoming', 'stopped', 'done'];

export function clocksPage({ state, today, show }: PageContext): Page {
  const rows = allClocks(state.applications, today);
  const inGroup = (status: ClockStatus) => rows.filter((r) => r.clock.status === status);
  const current = GROUPS.find((status) => status === show);
  const visible = (current ? [current] : GROUPS).filter((status) => inGroup(status).length > 0);

  return {
    title: 'Response clocks',
    body: html`${pageHead({
        title: 'Response clocks',
        lede: 'Deadlines are counted in calendar days. A due date that is today still counts as on time.',
      })}
      ${practiceNote(rows, today)}
      ${rows.length > 0 &&
      filterLinks('Filter clocks', '#/clocks', current ?? '', [
        { value: '', label: 'All', count: rows.length },
        // Stopped clocks are rare, so that filter only shows up when it has something in it.
        ...GROUPS.filter((status) => status !== 'stopped' || inGroup(status).length > 0).map(
          (status) => ({
            value: status,
            label: STATUS_LABELS[status],
            count: inGroup(status).length,
          }),
        ),
      ])}
      ${rows.length === 0 && emptyState('clock', 'No clocks are running', NO_CLOCKS_TEXT)}
      ${rows.length > 0 &&
      visible.length === 0 &&
      emptyState('check', 'Nothing here', 'No clocks have this status right now.')}
      ${visible.map((status) => {
        const group = inGroup(status);
        return html`<section class="clock-group">
          <h2>${STATUS_LABELS[status]} <span class="count">${group.length}</span></h2>
          <ul class="clocks panel">
            ${group.map(({ app, clock }) => clockRow(app, clock, today, { showApplicant: true }))}
          </ul>
        </section>`;
      })}`,
  };
}
