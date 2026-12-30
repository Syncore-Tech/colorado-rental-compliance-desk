import { describe, expect, it } from 'vitest';
import { toJson } from '../src/lib/export';
import { parseImport } from '../src/lib/import';
import { sampleState } from '../src/lib/seed';

const TODAY = '2027-02-10';
const NOW = '2027-02-10T12:00:00.000Z';
const state = sampleState(TODAY);
const exported = () => JSON.parse(toJson(state, TODAY, NOW));

describe('import', () => {
  it('restores exactly what was exported', () => {
    expect(parseImport(toJson(state, TODAY, NOW))).toEqual({ state, exportedAt: NOW });
  });

  it('accepts files made before exports had a version', () => {
    const { version: _, ...old } = exported();
    expect(parseImport(JSON.stringify(old)).state).toEqual(state);
  });

  it('drops fields it does not know', () => {
    const file = exported();
    file.applications[0].extra = 'x';
    file.applications[0].events.madeUp = 'x';
    expect(parseImport(JSON.stringify(file)).state).toEqual(state);
  });

  it.each([
    ['text that is not JSON', 'nope', /isn’t valid JSON/],
    ['another JSON file', '{"a":1}', /isn’t an export/],
    ['a list', '[]', /isn’t an export/],
    ['a newer version', '{"version":2,"applications":[],"log":[]}', /newer version/],
  ])('rejects %s', (_name, content, message) => {
    expect(() => parseImport(content)).toThrow(message);
  });

  it.each([
    ['an impossible date', (f: any) => (f.applications[1].applicationDate = '2027-02-30')],
    ['an unknown decision', (f: any) => (f.applications[1].decision = 'constructor')],
    ['a decision without a date', (f: any) => (f.applications[1].decisionDate = null)],
    ['an id that would break links', (f: any) => (f.applications[1].id = 'a/b')],
    ['a bad recorded date', (f: any) => (f.applications[1].events.disclosureGivenOn = 'x')],
    ['the wrong type of value', (f: any) => (f.applications[1].dataChecked = 'Credit report')],
  ])('rejects %s and says where', (_name, damage) => {
    const file = exported();
    damage(file);
    expect(() => parseImport(JSON.stringify(file))).toThrow(/Application 2.*Nothing was changed/);
  });

  it('rejects damaged log entries and repeated ids', () => {
    const badLog = exported();
    badLog.log[0].recordedAt = 'yesterday';
    expect(() => parseImport(JSON.stringify(badLog))).toThrow(/Log entry 1/);
    const repeated = exported();
    repeated.applications[1].id = repeated.applications[0].id;
    expect(() => parseImport(JSON.stringify(repeated))).toThrow(/same id/);
  });
});
