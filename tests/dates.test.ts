import { describe, expect, it } from 'vitest';
import { addDays, addYears, daysBetween, formatDate, isValidDate, localToday } from '../src/lib/dates';

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('counts Feb 29 only in leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('is not shifted by daylight saving changes', () => {
    // US clocks change on 2027-03-14 and 2027-11-07.
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15');
    expect(addDays('2027-11-06', 2)).toBe('2027-11-08');
  });
});

describe('addYears', () => {
  it('keeps the month and day', () => {
    expect(addYears('2027-05-31', 3)).toBe('2030-05-31');
  });

  it('moves Feb 29 to Feb 28 when the target year is not a leap year', () => {
    expect(addYears('2028-02-29', 3)).toBe('2031-02-28');
    expect(addYears('2028-02-29', 4)).toBe('2032-02-29');
  });
});

describe('daysBetween', () => {
  it('is signed', () => {
    expect(daysBetween('2027-01-01', '2027-01-31')).toBe(30);
    expect(daysBetween('2027-01-31', '2027-01-01')).toBe(-30);
    expect(daysBetween('2027-01-01', '2027-01-01')).toBe(0);
  });
});

describe('isValidDate', () => {
  it('rejects impossible and malformed dates', () => {
    expect(isValidDate('2028-02-29')).toBe(true);
    for (const bad of ['2027-02-29', '2027-04-31', '2027-13-01', '2027-1-1', '', null]) {
      expect(isValidDate(bad)).toBe(false);
    }
  });

  it('makes arithmetic throw instead of guessing', () => {
    expect(() => addDays('2027-02-30', 1)).toThrow(RangeError);
  });
});

it('localToday uses the local calendar date', () => {
  expect(localToday(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  expect(localToday(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05');
});

it('formatDate shows the same calendar day', () => {
  expect(formatDate('2027-01-01')).toBe('Jan 1, 2027');
});
