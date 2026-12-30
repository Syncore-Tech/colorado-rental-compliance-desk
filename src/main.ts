import { DISCLAIMER } from '../rules.config';
import { summarize } from './lib/attention';
import { formatDate, localToday } from './lib/dates';
import { DOCUMENT_KINDS, type DocumentKind } from './lib/documents';
import { toCsv, toJson } from './lib/export';
import { parseImport, type ImportResult } from './lib/import';
import { EVENT_RULES, recordEvent, saveApplication, validateDetails } from './lib/records';
import { sampleState, withoutSampleData } from './lib/seed';
import type { AppState, EventKey } from './lib/types';
import { pageHead, type LogView, type Page, type PageContext } from './ui/components';
import { ask, type Question } from './ui/dialog';
import { html } from './ui/html';
import { icon, LOGO, type IconName } from './ui/icons';
import {
  applicationFormPage,
  applicationPage,
  applicationsPage,
  focusField,
  readApplicationForm,
  showFormErrors,
  syncFormVisibility,
} from './ui/pages/applications';
import { clocksPage } from './ui/pages/clocks';
import { documentPage } from './ui/pages/document';
import { overviewPage } from './ui/pages/overview';
import { logResults, recordsPage } from './ui/pages/records';
import { rulesPage } from './ui/pages/rules';
import { loadState, saveState, STORAGE_KEY } from './ui/store';
import './styles.css';

const APP_NAME = 'Colorado Rental Compliance Desk';
const NAV: { href: string; label: string; section: string; icon: IconName }[] = [
  { href: '#/', label: 'Overview', section: 'overview', icon: 'overview' },
  { href: '#/applications', label: 'Applications', section: 'applications', icon: 'file' },
  { href: '#/clocks', label: 'Clocks', section: 'clocks', icon: 'clock' },
  { href: '#/records', label: 'Records', section: 'records', icon: 'archive' },
  { href: '#/rules', label: 'Rules', section: 'rules', icon: 'book' },
];
const DISCLAIMER_LEAD = 'Not legal advice.';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = html`
  <a class="skip-link" href="#main">Skip to main content</a>
  <div class="shell">
    <header class="sidebar">
      <a class="brand" href="#/">${LOGO}<span>${APP_NAME}</span></a>
      <nav class="main-nav" aria-label="Main">
        ${NAV.map(
          (n) =>
            html`<a href="${n.href}" data-section="${n.section}"
              >${icon(n.icon)}<span>${n.label}</span>${n.section === 'clocks' &&
              html`<span class="nav-badge" data-overdue hidden></span>`}</a
            >`,
        )}
      </nav>
      <p class="sidebar-note">
        Records are saved only in this browser. <a href="#/records">Export a copy</a> regularly.
      </p>
    </header>
    <div class="content">
      <p class="disclaimer" role="note">
        ${DISCLAIMER.startsWith(DISCLAIMER_LEAD)
          ? html`<strong>${DISCLAIMER_LEAD}</strong>${DISCLAIMER.slice(DISCLAIMER_LEAD.length)}`
          : DISCLAIMER}
      </p>
      <main id="main" tabindex="-1"></main>
    </div>
  </div>
  <div class="toast" id="toast">
    <span id="message" role="status" aria-live="polite"></span>
    <button type="button" class="toast-button" data-toast="undo" hidden>Undo</button>
    <button type="button" class="toast-button" data-toast="close" aria-label="Dismiss message" hidden>
      ${icon('close')}
    </button>
  </div>
`.value;

const main = document.querySelector<HTMLElement>('#main')!;
const toast = document.querySelector<HTMLElement>('#toast')!;
const message = document.querySelector<HTMLElement>('#message')!;
const undoButton = toast.querySelector<HTMLButtonElement>('[data-toast="undo"]')!;
const closeButton = toast.querySelector<HTMLButtonElement>('[data-toast="close"]')!;

let { state, warning } = loadState(localToday());
let renderedOn = localToday();
let renderedHash = location.hash;
let logView: LogView = { query: '', type: '', page: 1 };

// ---- Rendering ----------------------------------------------------------

function parseHash(hash: string): { path: string[]; show: string } {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  return {
    path: path.split('/').filter(Boolean),
    show: new URLSearchParams(query).get('show') ?? '',
  };
}

function notFound(): Page {
  return {
    title: 'Not found',
    body: pageHead({
      title: 'Not found',
      lede: 'This page or application doesn’t exist. It may have been deleted.',
      actions: html`<a class="button" href="#/applications">Go to applications</a>`,
    }),
  };
}

function pageFor(path: string[], context: PageContext): Page {
  const [section = 'overview', id, view, kind] = path;
  if (section === 'overview') return overviewPage(context);
  if (section === 'clocks') return clocksPage(context);
  if (section === 'records') return recordsPage(context);
  if (section === 'rules') return rulesPage();
  if (section !== 'applications') return notFound();
  if (!id) return applicationsPage(context);
  if (id === 'new') return applicationFormPage(null, context);

  const app = context.state.applications.find((a) => a.id === id);
  if (!app) return notFound();
  if (!view) return applicationPage(app, context);
  if (view === 'edit') return applicationFormPage(app, context);
  if (view === 'documents' && DOCUMENT_KINDS.includes(kind as DocumentKind)) {
    return documentPage(app, kind as DocumentKind, context);
  }
  return notFound();
}

function render(): void {
  renderedOn = localToday();
  renderedHash = location.hash;
  const { path, show } = parseHash(renderedHash);
  const page = pageFor(path, { state, today: renderedOn, show, logView });
  document.title = `${page.title} | ${APP_NAME}`;
  main.innerHTML = page.body.value;

  const section = path[0] ?? 'overview';
  for (const link of document.querySelectorAll<HTMLElement>('[data-section]')) {
    if (link.dataset.section === section) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const { overdue } = summarize(state.applications, renderedOn);
  const badge = document.querySelector<HTMLElement>('[data-overdue]')!;
  badge.hidden = overdue === 0;
  badge.innerHTML = html`${overdue}<span class="visually-hidden"> overdue</span>`.value;

  const form = editForm();
  if (form) syncFormVisibility(form);
  savedForm = form && serialize(form);
}

/** After an update, keep focus on the row that changed, or the nearest heading. */
function focusAfterUpdate(app: string, key: string): void {
  const row = [...main.querySelectorAll<HTMLElement>('[data-focus]')].find(
    (el) => el.dataset.focus === `${app}:${key}`,
  );
  const target =
    row ??
    main.querySelector<HTMLElement>('[data-focus-fallback]') ??
    main.querySelector<HTMLElement>('h1');
  target?.focus({ preventScroll: !row });
}

// ---- Messages -----------------------------------------------------------

interface Message {
  text: string;
  isError?: boolean;
  undo?: () => void;
}

let messageTimer: number | undefined;
let undoAction: (() => void) | undefined;
/** Shown once the next page has rendered, for an action that also navigates. */
let nextPageMessage: Message | null = null;

function showMessage({ text, isError = false, undo }: Message): void {
  window.clearTimeout(messageTimer);
  message.textContent = text;
  undoAction = undo;
  undoButton.hidden = !undo;
  closeButton.hidden = false;
  toast.classList.toggle('toast-error', isError);
  toast.classList.add('toast-visible');
  messageTimer = window.setTimeout(hideMessage, isError || undo ? 10000 : 5000);
}

function hideMessage(): void {
  window.clearTimeout(messageTimer);
  toast.classList.remove('toast-visible');
  message.textContent = '';
  undoAction = undefined;
  undoButton.hidden = true;
  closeButton.hidden = true;
}

const showError = (error: unknown) =>
  showMessage({ text: error instanceof Error ? error.message : String(error), isError: true });

toast.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('[data-toast]');
  if (!button) return;
  const undo = undoAction;
  hideMessage();
  if (button.dataset.toast === 'undo') undo?.();
  else main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
});

/** Stores the new state; keeps it in memory even if the browser won't save it. */
function commit(next: AppState, success: Message): Message {
  state = next;
  try {
    saveState(state);
    return success;
  } catch {
    return {
      text: 'The browser could not save this change. Export your records before closing the tab.',
      isError: true,
    };
  }
}

// ---- Unsaved changes ----------------------------------------------------

let savedForm: string | null = null;
let askingToLeave = false;

const editForm = () => main.querySelector<HTMLFormElement>('[data-form="application"]');

function serialize(form: HTMLFormElement): string {
  return JSON.stringify([...new FormData(form)].map(([name, value]) => [name, String(value)]));
}

function hasUnsavedChanges(): boolean {
  const form = editForm();
  return form !== null && savedForm !== null && serialize(form) !== savedForm;
}

async function leaveForm(target: string): Promise<void> {
  if (askingToLeave || target === renderedHash) return;
  askingToLeave = true;
  const leave = await ask({
    title: 'Leave without saving?',
    body: 'Your changes to this application will be lost.',
    confirm: 'Discard changes',
    cancel: 'Keep editing',
    danger: true,
  });
  askingToLeave = false;
  if (!leave) return;
  savedForm = null;
  location.hash = target;
}

// ---- Actions ------------------------------------------------------------

function download(content: string, extension: 'json' | 'csv', type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `rental-compliance-records-${localToday()}.${extension}`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateEvent(source: HTMLElement, date: string | null, canUndo = false): void {
  const { app = '', key = '' } = source.dataset;
  try {
    const next = recordEvent(
      state,
      app,
      key as EventKey,
      date,
      localToday(),
      new Date().toISOString(),
    );
    const { label } = EVENT_RULES[key as EventKey];
    const result = commit(next, {
      text: date ? `${label}: ${formatDate(date)}.` : `Date cleared: ${label}.`,
      undo: canUndo ? () => updateEvent(source, null) : undefined,
    });
    render();
    focusAfterUpdate(app, key);
    showMessage(result);
  } catch (error) {
    showError(error);
  }
}

function submitApplication(form: HTMLFormElement): void {
  const details = readApplicationForm(form);
  const errors = validateDetails(details, localToday());
  showFormErrors(form, errors);
  if (errors.length) {
    form.querySelector<HTMLElement>('.form-errors')!.focus();
    return;
  }
  try {
    const saved = saveApplication(
      state,
      form.dataset.app || null,
      details,
      new Date().toISOString(),
    );
    const changed = saved.state !== state;
    const result = changed ? commit(saved.state, { text: 'Application saved.' }) : null;
    nextPageMessage = result ?? { text: 'No changes to save.' };
    savedForm = null;
    location.hash = `#/applications/${saved.id}`;
  } catch (error) {
    showError(error);
  }
}

async function replaceAll(next: AppState, question: Question, success: string): Promise<void> {
  const hasData = state.applications.length > 0 || state.log.length > 0;
  if (hasData && !(await ask(question))) return;
  const result = commit(next, { text: success });
  logView = { query: '', type: '', page: 1 };
  render();
  main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  showMessage(result);
}

async function importFile(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0];
  if (!file) return;
  let imported: ImportResult;
  try {
    imported = parseImport(await file.text());
  } catch (error) {
    showError(error);
    return;
  } finally {
    input.value = ''; // So the same file can be chosen again.
  }
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const { applications, log } = imported.state;
  const contents = `${count(applications.length, 'application', 'applications')} and ${count(log.length, 'log entry', 'log entries')}`;
  const from = imported.exportedAt
    ? `, exported ${formatDate(localToday(new Date(imported.exportedAt)))}`
    : '';
  await replaceAll(
    imported.state,
    {
      title: 'Replace your records with this file?',
      body: `The file has ${contents}${from}. Everything stored here now will be replaced. This can’t be undone, so export a copy first if you need it.`,
      confirm: 'Replace records',
      danger: true,
    },
    `Imported ${contents}.`,
  );
}

function updateLog(change: Partial<LogView>): void {
  logView = { ...logView, page: 1, ...change };
  main.querySelector<HTMLElement>('#log-results')!.innerHTML = logResults(state, logView).value;
}

const ACTIONS: Record<string, (button: HTMLElement) => void> = {
  print: () => window.print(),
  'record-today': (button) => updateEvent(button, localToday(), true),
  'clear-event': (button) => updateEvent(button, null),
  'focus-field': (button) => focusField(main, button.dataset.name!),
  'log-page': (button) => {
    updateLog({ page: Number(button.dataset.page) });
    main.querySelector('#log-title')?.scrollIntoView?.();
    main.querySelector<HTMLElement>('[data-log-count]')?.focus({ preventScroll: true });
  },
  'export-json': () =>
    download(
      toJson(state, localToday(), new Date().toISOString()),
      'json',
      'application/json',
    ),
  // The byte order mark makes Excel read the file as UTF-8.
  'export-csv': () => download(`\uFEFF${toCsv(state)}`, 'csv', 'text/csv;charset=utf-8'),
  'load-sample': () =>
    replaceAll(
      sampleState(localToday()),
      {
        title: 'Replace everything with sample data?',
        body: 'All applications and log entries stored here will be replaced. This can’t be undone.',
        confirm: 'Load sample data',
        danger: true,
      },
      'Sample data loaded.',
    ),
  'clear-sample': () =>
    replaceAll(
      withoutSampleData(state),
      {
        title: 'Remove the sample applications?',
        body: 'The samples and their log entries will be removed. Applications you added stay.',
        confirm: 'Remove samples',
      },
      'Samples removed.',
    ),
  'delete-all': () =>
    replaceAll(
      { version: 1, applications: [], log: [] },
      {
        title: 'Delete all records?',
        body: 'Every application and log entry will be deleted from this browser. This can’t be undone.',
        confirm: 'Delete all records',
        danger: true,
      },
      'All records deleted.',
    ),
};

// ---- Events -------------------------------------------------------------

document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!link) return;
  const href = link.getAttribute('href')!;
  // Addresses after # are pages here, so the skip link moves focus itself.
  if (href === '#main') {
    event.preventDefault();
    (main.querySelector<HTMLElement>('h1') ?? main).focus();
    return;
  }
  const newTab = event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0;
  if (!newTab && hasUnsavedChanges()) {
    event.preventDefault();
    void leaveForm(href);
  }
});

main.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('[data-action]');
  if (button) ACTIONS[button.dataset.action!]?.(button);
});

main.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  if (form.dataset.form === 'application') submitApplication(form);
  if (form.dataset.form === 'record-event') {
    updateEvent(form, String(new FormData(form).get('date') ?? ''));
  }
});

main.addEventListener('change', (event) => {
  const target = event.target as HTMLInputElement;
  if (target.matches('[data-import]')) void importFile(target);
  const form = target.closest<HTMLFormElement>('[data-form="application"]');
  if (!form) return;
  syncFormVisibility(form);
  // Once errors are showing, keep them up to date as they get fixed.
  if (!form.querySelector<HTMLElement>('.form-errors')!.hidden) {
    showFormErrors(form, validateDetails(readApplicationForm(form), localToday()));
  }
});

main.addEventListener('input', (event) => {
  const form = (event.target as Element).closest<HTMLFormElement>('[data-form="log-filter"]');
  if (!form) return;
  const data = new FormData(form);
  updateLog({
    query: String(data.get('query') ?? '').trim(),
    type: String(data.get('type') ?? ''),
  });
});

window.addEventListener('hashchange', () => {
  const target = location.hash;
  if (target !== renderedHash && hasUnsavedChanges()) {
    // Back, forward or a typed address: stay on the form until the user decides.
    history.pushState(null, '', renderedHash);
    void leaveForm(target);
    return;
  }

  const samePage = parseHash(target).path.join('/') === parseHash(renderedHash).path.join('/');
  const filtered = samePage && target !== renderedHash;
  if (!samePage) logView = { query: '', type: '', page: 1 };
  hideMessage();
  render();
  if (filtered) {
    main.querySelector<HTMLElement>('.segments [aria-current]')?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, 0);
    main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }
  if (nextPageMessage) showMessage(nextPageMessage);
  nextPageMessage = null;
});

window.addEventListener('beforeunload', (event) => {
  if (hasUnsavedChanges()) event.preventDefault();
});

// Another tab saved: pick up its data so this tab doesn't overwrite it.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  ({ state, warning } = loadState(localToday()));
  if (!editForm()) render();
});

// A tab left open overnight: recount the days when it is looked at again.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && renderedOn !== localToday() && !editForm()) render();
});

render();
if (warning) showMessage({ text: warning, isError: true });
