// @vitest-environment jsdom
/**
 * Smoke tests that drive the real app in a simulated browser. jsdom has no
 * modal dialogs, so the app falls back to window.confirm, which is mocked here.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY } from '../src/ui/store';

const $ = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing element: ${selector}`);
  return found;
};
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const text = (selector: string) => $(selector).textContent!.replace(/\s+/g, ' ').trim();
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!);
const confirm = vi.fn(() => true);

function go(hash: string): void {
  history.replaceState(null, '', hash);
  window.dispatchEvent(new Event('hashchange'));
}

function setValue(name: string, value: string, type = 'change'): void {
  const field = $<HTMLInputElement>(`[name="${name}"]`);
  field.value = value;
  field.dispatchEvent(new Event(type, { bubbles: true }));
}

const choose = (decision: string) => $(`[name="decision"][value="${decision}"]`).click();
const save = () => $('.form .button-primary').click();

beforeAll(async () => {
  window.scrollTo = vi.fn();
  window.confirm = confirm;
  document.body.innerHTML = '<div id="app"></div>';
  await import('../src/main');
});

beforeEach(async () => {
  confirm.mockReset().mockReturnValue(true);
  // Saving navigates; its hashchange event may still be on the way.
  await new Promise((resolve) => setTimeout(resolve, 10));
  go('#/rules');
  // A form left dirty by the previous test asks first; let that finish.
  await vi.waitFor(() => {
    if (location.hash !== '#/rules') go('#/rules');
    expect(text('h1')).toBe('Rules and sources');
  });
  go('#/records');
  $('[data-action="load-sample"]').click();
  await vi.waitFor(() => expect(text('#message')).toBe('Sample data loaded.'));
  confirm.mockClear();
});

describe('pages', () => {
  it.each([
    ['#/', 'Overview'],
    ['#/applications', 'Applications'],
    ['#/applications?show=pending', 'Applications'],
    ['#/clocks', 'Response clocks'],
    ['#/clocks?show=done', 'Response clocks'],
    ['#/records', 'Decision records'],
    ['#/rules', 'Rules and sources'],
    ['#/applications/new', 'Add application'],
    ['#/applications/sample-d', 'Sample Applicant D'],
    ['#/applications/sample-d/edit', 'Edit Sample Applicant D'],
    ['#/applications/nope', 'Not found'],
  ])('%s renders with the disclaimer and focuses its heading', (hash, heading) => {
    go(hash);
    expect(text('h1')).toBe(heading);
    expect(document.activeElement).toBe($('h1'));
    expect(text('.disclaimer')).toContain('Not legal advice');
    expect($('#main').innerHTML).not.toMatch(/undefined|\[object|NaN/);
  });

  it.each(['disclosure', 'tool-notice', 'adverse-notice'])(
    'document %s carries the disclaimer and all sources',
    (kind) => {
      go(`#/applications/sample-d/documents/${kind}`);
      expect(text('.document footer')).toContain('Not legal advice');
      expect($$('.document footer a')).toHaveLength(3);
      expect(text('.document address')).toContain('Sample Applicant D');
    },
  );

  it('does not mention source files on the rules page', () => {
    go('#/rules');
    expect(text('#main')).not.toContain('.ts');
  });

  it('has a skip link that moves focus without changing the page', () => {
    go('#/clocks');
    $('.skip-link').click();
    expect(document.activeElement).toBe($('h1'));
    expect(location.hash).toBe('#/clocks');
  });

  it('labels every table cell, so narrow screens can show rows as cards', () => {
    go('#/applications');
    const labels = $$('tbody tr:first-child td').map((cell) => cell.dataset.label);
    expect(labels).toEqual(['Applied', 'Automated tool', 'Decision', 'Next deadline']);
  });
});

describe('overview', () => {
  it('counts what needs attention and lists the most urgent first', () => {
    go('#/');
    expect($$('.stat strong').map((el) => el.textContent)).toEqual(['2', '2', '2', '1']);
    expect(text('.attention-row')).toContain('6 days overdue');
    expect($$('.attention-row')).toHaveLength(5);
    expect(text('[data-overdue]')).toBe('2 overdue');
  });

  it('records a date in one click, and can undo it', () => {
    go('#/');
    $('[data-action="record-today"]').click();
    expect($$('.attention-row')).toHaveLength(4);
    $('[data-toast="undo"]').click();
    expect($$('.attention-row')).toHaveLength(5);
  });

  it('removes only the samples', async () => {
    go('#/');
    $('[data-action="clear-sample"]').click();
    await vi.waitFor(() => expect(stored().applications).toEqual([]));
    expect(text('#main')).toContain('Start with your first application');
  });
});

describe('application form', () => {
  it('shows errors by field, then saves, escapes input and starts a clock', () => {
    go('#/applications/new');
    expect($('[data-field="decisionDate"]').hidden).toBe(true);
    setValue('applicantLabel', '<img src=x> Z');
    choose('denied');
    expect($('[data-field="decisionDate"]').hidden).toBe(false);
    save();
    expect(text('#error-property')).toBe('Enter the property.');
    expect($('#field-property').getAttribute('aria-invalid')).toBe('true');
    expect($('#error-applicantLabel').hidden).toBe(true);
    expect(text('.form-errors h2')).toBe('Fix 2 problems to save');
    expect($<HTMLInputElement>('[name="applicantLabel"]').value).toBe('<img src=x> Z');
    $('.form-errors [data-name="property"]').click();
    expect(document.activeElement).toBe($('#field-property'));

    setValue('property', '9 Test Rd');
    expect($('#error-property').hidden).toBe(true);
    setValue('decisionDate', $<HTMLInputElement>('[name="applicationDate"]').value);
    $('[name="automatedToolUsed"]').click();
    expect(text('[data-form-hint]')).toContain('will be due');
    save();

    const saved = stored().applications.at(-1);
    go(`#/applications/${saved.id}`);
    expect(text('h1')).toBe('<img src=x> Z');
    expect(document.querySelector('#main img')).toBeNull();
    expect(text('.clocks')).toContain('30 days left');
  });

  it('keeps every value when an application is opened and saved unchanged', () => {
    const before = localStorage.getItem(STORAGE_KEY);
    go('#/applications/sample-d/edit');
    save();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  });

  it('refuses a label that is too long', () => {
    go('#/applications/new');
    setValue('applicantLabel', 'x'.repeat(120));
    save();
    expect(text('#error-applicantLabel')).toContain('60 characters');
  });

  it('asks before leaving with changes, and stays when told to', async () => {
    go('#/applications/sample-d/edit');
    setValue('property', 'Changed');
    confirm.mockReturnValue(false);
    $('[data-section="clocks"]').click();
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(text('h1')).toBe('Edit Sample Applicant D');
    expect($<HTMLInputElement>('[name="property"]').value).toBe('Changed');

    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);

    confirm.mockReturnValue(true);
    go('#/clocks'); // As with the Back button: the address has already changed.
    await vi.waitFor(() => expect(text('h1')).toBe('Response clocks'));
  });

  it('leaves without asking when nothing changed', () => {
    go('#/applications/sample-d/edit');
    go('#/clocks');
    expect(confirm).not.toHaveBeenCalled();
    expect(text('h1')).toBe('Response clocks');
  });
});

describe('recording dates', () => {
  it('closes an overdue clock from the clocks page, late', () => {
    go('#/clocks');
    $('.clock-overdue [data-app="sample-d"][data-key="adverseNoticeSentOn"] button').click();
    const app = stored().applications.find((a: { id: string }) => a.id === 'sample-d');
    expect(app.events).toHaveProperty('adverseNoticeSentOn');
    expect(text('#main')).toContain('Done late');
  });

  it('refuses to clear a request that already has a response', () => {
    go('#/applications/sample-f');
    $('[data-action="clear-event"][data-key="reviewRequestedOn"]').click();
    expect(text('#message')).toContain('first');
    expect(text('.events')).toContain('Correction or human review requested');
  });

  it('clears the message when moving to another page', () => {
    go('#/clocks');
    $('.clock-overdue .record-form button').click();
    expect(text('#message')).not.toBe('');
    go('#/rules');
    expect(text('#message')).toBe('');
    expect($('#toast').classList.contains('toast-visible')).toBe(false);
  });
});

describe('records', () => {
  const shown = () => $$('#log-results tbody tr:not(.off-page)');

  it('pages and filters the log', () => {
    go('#/records');
    expect(shown()).toHaveLength(15);
    $('[data-action="log-page"]:not([disabled])').click();
    expect(text('[data-log-count]')).toBe('Showing 16 to 30 of 30');

    setValue('query', 'applicant a', 'input');
    expect(shown()).toHaveLength(3);
    setValue('type', 'notice', 'input');
    expect(shown()).toHaveLength(2);
    setValue('query', 'nothing like this', 'input');
    expect(text('#log-results')).toContain('No matching entries');
  });

  function chooseFile(content: string): void {
    const input = $<HTMLInputElement>('[data-import]');
    Object.defineProperty(input, 'files', { value: [new File([content], 'export.json')] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('imports an exported file after asking', async () => {
    const { toJson } = await import('../src/lib/export');
    const { applications, log } = stored();
    const file = { version: 1 as const, applications: applications.slice(0, 1), log: log.slice(0, 2) };
    chooseFile(toJson(file, '2027-02-10', '2027-02-10T12:00:00.000Z'));
    await vi.waitFor(() => expect(text('#message')).toBe('Imported 1 application and 2 log entries.'));
    expect(confirm).toHaveBeenCalledOnce();
    expect(stored()).toEqual(file);
  });

  it('keeps everything when the file is not an export', async () => {
    const before = localStorage.getItem(STORAGE_KEY);
    chooseFile('{"hello": true}');
    await vi.waitFor(() => expect(text('#message')).toContain('isn’t an export'));
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  });

  it('downloads JSON and CSV exports', () => {
    const names: string[] = [];
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        names.push(this.download);
      });
    $('[data-action="export-json"]').click();
    $('[data-action="export-csv"]').click();
    click.mockRestore();
    expect(names[0]).toMatch(/^rental-compliance-records-\d{4}-\d{2}-\d{2}\.json$/);
    expect(names[1]).toMatch(/\.csv$/);
  });
});
