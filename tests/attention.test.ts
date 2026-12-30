import { describe, expect, it } from 'vitest';
import { attentionItems, summarize } from '../src/lib/attention';
import { hasSampleData, sampleState, withoutSampleData } from '../src/lib/seed';
import { makeApp } from './helpers';

const TODAY = '2027-03-05';
const given = { disclosureGivenOn: '2027-01-15', toolNoticeGivenOn: '2027-01-15' };
const pending = { decision: 'pending', decisionDate: null } as const;

describe('needs attention', () => {
  it('lists overdue, due soon, notices to give, then decisions', () => {
    const items = attentionItems(
      [
        makeApp({ id: 'ready', ...pending, events: given }),
        makeApp({ id: 'no-notices', ...pending }),
        makeApp({ id: 'soon', decisionDate: '2027-02-05' }), // due 2027-03-07
        makeApp({ id: 'late', decisionDate: '2027-02-01' }), // due 2027-03-03
        makeApp({ id: 'later', decisionDate: '2027-03-01' }),
        makeApp({ id: 'fine', decision: 'approved' }),
      ],
      TODAY,
    );
    expect(items.map((i) => [i.app.id, i.kind])).toEqual([
      ['late', 'clock'],
      ['soon', 'clock'],
      ['no-notices', 'document'],
      ['no-notices', 'document'],
      ['ready', 'decision'],
    ]);
  });

  it('does not ask for a tool notice when no tool is used', () => {
    const items = attentionItems([makeApp({ ...pending, automatedToolUsed: false })], TODAY);
    expect(items).toMatchObject([{ kind: 'document', document: 'disclosure' }]);
  });

  it('counts open clocks and pending applications', () => {
    const apps = [makeApp(), makeApp({ id: 'b', ...pending })];
    expect(summarize(apps, TODAY)).toEqual({ overdue: 1, dueSoon: 0, upcoming: 0, pending: 1 });
  });
});

it('removes samples but keeps what the user added', () => {
  const sample = sampleState(TODAY);
  const own = makeApp({ id: 'mine' });
  const entry = { ...sample.log[0]!, id: 'log-1', applicationId: 'mine' };
  const cleaned = withoutSampleData({
    ...sample,
    applications: [...sample.applications, own],
    log: [...sample.log, entry],
  });
  expect(hasSampleData(sample)).toBe(true);
  expect(hasSampleData(cleaned)).toBe(false);
  expect(cleaned.applications).toEqual([own]);
  expect(cleaned.log).toEqual([entry]);
});
