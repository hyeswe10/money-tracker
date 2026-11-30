import { addMonth, getDaysInMonth, toDateKey } from './calendar';
import { previousWorkday } from './holidays';

const parse = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const toKey = (d) => toDateKey(d.getFullYear(), d.getMonth(), d.getDate());

export const addDays = (dateKey, n) => {
  const d = parse(dateKey);
  d.setDate(d.getDate() + n);
  return toKey(d);
};

// 두 날짜 사이 일수 (같은 날 = 0)
export const daysBetween = (fromKey, toKeyValue) => Math.round((parse(toKeyValue) - parse(fromKey)) / 86400000);

// (year, month) 달의 월급날. 주말·공휴일이면 바로 전 근무일
export const paydayOf = (payday, year, month) =>
  previousWorkday(toDateKey(year, month, Math.min(payday, getDaysInMonth(year, month))));

// (year, month) 월급날부터 다음 달 월급 전날까지
export const cycleFrom = (payday, year, month) => {
  const next = addMonth(year, month, 1);
  const nextPayday = paydayOf(payday, next.year, next.month);
  return { year, month, start: paydayOf(payday, year, month), end: addDays(nextPayday, -1), nextPayday };
};

// dateKey가 들어 있는 월급 주기
export const cycleContaining = (payday, dateKey) => {
  const [y, m] = dateKey.split('-').map(Number);
  const cycle = cycleFrom(payday, y, m - 1);
  if (dateKey >= cycle.start) return cycle;
  const prev = addMonth(y, m - 1, -1);
  return cycleFrom(payday, prev.year, prev.month);
};

export const shiftCycle = (payday, cycle, delta) => {
  const { year, month } = addMonth(cycle.year, cycle.month, delta);
  return cycleFrom(payday, year, month);
};
