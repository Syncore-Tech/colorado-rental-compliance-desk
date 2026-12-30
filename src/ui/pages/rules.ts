import { RULES, type LawRule } from '../../../rules.config';
import { formatDate } from '../../lib/dates';
import { pageHead, sourceLinks, type Page } from '../components';
import { html, type Html } from '../html';

function law(rule: LawRule): Html {
  return html`<section class="panel prose">
    <h2>${rule.name}: ${rule.shortTitle}</h2>
    <p><strong>Effective ${formatDate(rule.effectiveDate)}.</strong> ${rule.appliesTo}</p>
    <h3>What it asks for</h3>
    <ul>
      ${rule.summary.map((s) => html`<li>${s}</li>`)}
    </ul>
    <h3>Penalties</h3>
    <ul>
      ${rule.penalties.map((p) => html`<li>${p}</li>`)}
    </ul>
  </section>`;
}

export function rulesPage(): Page {
  return {
    title: 'Rules and sources',
    body: html`${pageHead({
        title: 'Rules and sources',
        lede: 'These are the simplified rules behind every clock and notice in this app. Check them against the sources before relying on them.',
      })}
      <section class="panel">
        <h2 class="panel-title">Deadlines used by the clocks</h2>
        <dl class="rule-days">
          ${Object.values(RULES.clocks).map((clock) =>
            ruleDays(clock.days, 'days', clock.label, `From ${clock.startsFrom}`),
          )}
          ${ruleDays(RULES.retentionYears, 'years', 'Keep decision records', 'From the decision date')}
        </dl>
      </section>
      <div class="two-up">${law(RULES.disclosureLaw)} ${law(RULES.automatedToolLaw)}</div>
      <section class="panel prose">
        <h2>Sources</h2>
        ${sourceLinks()}
      </section>`,
  };
}

function ruleDays(count: number, unit: string, label: string, from: string): Html {
  return html`<div>
    <dt>${label}<span class="muted">${from}</span></dt>
    <dd><strong>${count}</strong> ${unit}</dd>
  </div>`;
}
