import { DISCLAIMER } from '../../../rules.config';
import { formatDate } from '../../lib/dates';
import {
  buildDocument,
  DOCUMENT_INFO,
  DOCUMENT_KINDS,
  documentGivenOn,
  whyUnavailable,
  type DocumentKind,
} from '../../lib/documents';
import type { Application } from '../../lib/types';
import {
  emptyState,
  pageHead,
  recordForm,
  sourceLinks,
  type Page,
  type PageContext,
} from '../components';
import { html } from '../html';
import { icon } from '../icons';

/** Above this many characters of content, print uses smaller type to stay on one page. */
const DENSE_LENGTH = 1500;

export function documentPage(
  app: Application,
  kind: DocumentKind,
  { today }: PageContext,
): Page {
  const info = DOCUMENT_INFO[kind];
  const title = `${info.title}: ${app.applicantLabel}`;
  const crumbs = [{ href: `#/applications/${app.id}`, label: app.applicantLabel }];

  const reason = whyUnavailable(app, kind);
  if (reason) {
    return {
      title,
      body: html`${pageHead({ title: info.title, crumbs })}
      ${emptyState('file', 'This notice isn’t needed', reason)}`,
    };
  }

  const doc = buildDocument(app, kind);
  const given = documentGivenOn(app, kind);
  const others = DOCUMENT_KINDS.filter((k) => k !== kind && !whyUnavailable(app, k));
  const length = JSON.stringify([doc.recipient, doc.sections]).length;

  return {
    title,
    body: html`<div class="doc-head">
        ${pageHead({
          title: info.title,
          crumbs,
          lede: 'Check the letter, fill in the blank lines by hand, then give a copy to the applicant.',
        })}
      </div>
      <div class="doc-layout">
        <aside class="doc-side" aria-label="Document actions">
          <div class="panel">
            <button class="button button-primary button-wide" data-action="print">
              ${icon('print')}Print or save as PDF
            </button>
            <div class="doc-given" data-focus="${app.id}:${info.givenEvent}" tabindex="-1">
              <h2>${info.givenAction}</h2>
              <p>
                ${given
                  ? html`<span class="tag tag-done">${formatDate(given)}</span>`
                  : html`<span class="tag tag-due_soon">Not recorded</span>`}
              </p>
              ${recordForm(app, info.givenEvent, today, given ? 'Change' : 'Record')}
            </div>
            ${others.length > 0 &&
            html`<div>
              <h2>Other documents</h2>
              <ul class="plain">
                ${others.map(
                  (k) =>
                    html`<li>
                      <a href="#/applications/${app.id}/documents/${k}">${DOCUMENT_INFO[k].title}</a>
                    </li>`,
                )}
              </ul>
            </div>`}
          </div>
          ${doc.missing.length > 0 &&
          html`<div class="notice notice-warning" role="note">
            ${icon('alert')}
            <div>
              <strong>Details are missing</strong>
              <p>
                Add ${doc.missing.join(', ')}.
                <a href="#/applications/${app.id}/edit">Edit application</a>
              </p>
            </div>
          </div>`}
        </aside>

        <article class="document ${length > DENSE_LENGTH && 'document-dense'}">
          <div class="letterhead">
            <div class="blank"><span>Landlord or property manager</span></div>
            <div class="blank"><span>Phone or email</span></div>
            <div class="blank"><span>Date provided</span></div>
          </div>
          <address>
            <strong>${doc.recipient.name}</strong>
            <span>${doc.recipient.property}</span>
          </address>
          <h2 class="doc-title">${doc.title}</h2>
          <p class="doc-law">Colorado ${doc.lawName}</p>
          <dl class="doc-facts">
            ${doc.facts.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}
          </dl>
          <div class="doc-body">
            ${doc.sections.map(
              (section) =>
                html`<section class="${section.half && 'half'}">
                  <h3>${section.heading}</h3>
                  ${section.paragraphs?.map((p) => html`<p>${p}</p>`)}
                  ${section.items &&
                  html`<ul>
                    ${section.items.map((item) => html`<li>${item}</li>`)}
                  </ul>`}
                </section>`,
            )}
          </div>
          <div class="signature">
            <div class="blank"><span>Signature, landlord or property manager</span></div>
          </div>
          <footer>
            <p><strong>${DISCLAIMER}</strong></p>
            <p>Sources</p>
            ${sourceLinks()}
          </footer>
        </article>
      </div>`,
  };
}
