import { useMemo, useState } from 'react';
import { WEEKDAYS } from '../../utils/calendar';
import { formatAmount, formatCompact } from '../../utils/format';
import { cycleContaining, cycleFrom, daysBetween, shiftCycle } from '../../utils/paycycle';
import { compareAmount, summarizeRange } from '../../utils/summary';
import CategoryIcon from '../CategoryIcon/CategoryIcon';
import { getCategoryMeta } from '../../constants/categories';
import './Summary.scss';

const TOP_CATEGORIES = 5;

// '11월 13일 (금)'
const dayLabel = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return `${m}월 ${d}일 (${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`;
};

// 개인 통계: 월급 받은 날 ~ 다음 월급 전날
// anchor: 보고 있는 달. 이번 달이면 오늘이 들어 있는 주기, 지난 달이면 그 달 월급날부터
const PaycycleSummary = ({ user, transactions, anchor, todayKey, recordStart }) => {
  const { payday } = user;
  const current = cycleContaining(payday, todayKey);
  const fromAnchor = cycleFrom(payday, anchor.year, anchor.month);
  const initial = anchor.isCurrent || fromAnchor.start > current.start ? current : fromAnchor;
  const [offset, setOffset] = useState(0);

  const cycle = shiftCycle(payday, initial, offset);
  const prevCycle = shiftCycle(payday, cycle, -1);
  const recordStartDay = recordStart ? `${recordStart}-01` : null;
  const canPrev = !recordStartDay || prevCycle.end >= recordStartDay;
  const canNext = cycle.start < current.start;
  const isCurrent = cycle.start === current.start;

  const totals = useMemo(() => summarizeRange(transactions, cycle.start, cycle.end), [transactions, cycle.start, cycle.end]);
  // 지난 주기는 기록 시작 이후로 온전히 있을 때만 비교
  const prevComparable = !recordStartDay || prevCycle.start >= recordStartDay;
  const prevTotals = useMemo(
    () => (prevComparable ? summarizeRange(transactions, prevCycle.start, prevCycle.end) : null),
    [transactions, prevCycle.start, prevCycle.end, prevComparable],
  );

  const length = daysBetween(cycle.start, cycle.end) + 1;
  const elapsed = isCurrent ? daysBetween(cycle.start, todayKey) + 1 : length;
  const daysLeft = daysBetween(todayKey, cycle.nextPayday);
  const dailyAvg = Math.round(totals.expense / elapsed);
  const top = totals.categories.slice(0, TOP_CATEGORIES);
  const compare = prevTotals && prevTotals.expense > 0 ? compareAmount(totals.expense, prevTotals.expense) : null;

  return (
    <section className="summary-card paycycle">
      <div className="paycycle__head">
        <h2 className="summary-card__title">
          월급 주기 <span className="summary-card__scope">{user.name}</span>
        </h2>
        <div className="paycycle__nav">
          <button type="button" onClick={() => setOffset((o) => o - 1)} disabled={!canPrev} aria-label="이전 주기">
            ‹
          </button>
          <button type="button" onClick={() => setOffset((o) => o + 1)} disabled={!canNext} aria-label="다음 주기">
            ›
          </button>
        </div>
      </div>
      <p className="paycycle__range">
        {dayLabel(cycle.start)} ~ {dayLabel(cycle.end)} · {length}일
        <span className="paycycle__badge">
          {isCurrent ? (daysLeft === 0 ? '오늘 월급날' : `월급까지 ${daysLeft}일`) : '지난 주기'}
        </span>
      </p>

      {isCurrent && (
        <div className="paycycle__progress" role="img" aria-label={`${length}일 중 ${elapsed}일째`}>
          <span style={{ width: `${(elapsed / length) * 100}%` }} />
        </div>
      )}

      <dl className="monthly-summary monthly-summary__tiles">
        <div className="monthly-summary__tile monthly-summary__tile--income">
          <dt>수입</dt>
          <dd>{formatCompact(totals.income)}</dd>
        </div>
        <div className="monthly-summary__tile monthly-summary__tile--expense">
          <dt>지출</dt>
          <dd>{formatCompact(totals.expense)}</dd>
        </div>
        <div className="monthly-summary__tile monthly-summary__tile--saving">
          <dt>저축</dt>
          <dd>{formatCompact(totals.saving)}</dd>
        </div>
      </dl>

      <dl className="paycycle__facts">
        <div>
          <dt>남은 돈 (수입 − 지출 − 저축)</dt>
          <dd>{formatAmount(totals.income - totals.expense - totals.saving)}</dd>
        </div>
        <div>
          <dt>하루 평균 지출{isCurrent ? ` (${elapsed}일째)` : ''}</dt>
          <dd>{formatAmount(dailyAvg)}</dd>
        </div>
        {compare && (
          <div>
            <dt>지난 주기 대비 지출</dt>
            <dd className={compare.diff > 0 ? 'is-up' : compare.diff < 0 ? 'is-down' : ''}>
              {compare.diff === 0
                ? '같아요'
                : `${compare.diff > 0 ? '▲' : '▼'} ${formatAmount(Math.abs(compare.diff))}`}
            </dd>
          </div>
        )}
      </dl>

      {top.length === 0 ? (
        <p className="summary-card__empty">이 기간 지출 내역이 없습니다.</p>
      ) : (
        <>
          <h3 className="summary-card__subtitle">많이 쓴 곳</h3>
          <ul className="category-summary__list">
            {top.map(({ category, amount }) => {
              const percent = (amount / totals.expense) * 100;
              return (
                <li key={category} className="category-summary__item">
                  <CategoryIcon category={category} />
                  <div className="category-summary__body">
                    <div className="category-summary__label">
                      <span>{category}</span>
                      <span className="category-summary__value">
                        {formatAmount(amount)} <small>{percent.toFixed(1)}%</small>
                      </span>
                    </div>
                    <div className="category-summary__bar">
                      <div
                        className="category-summary__fill"
                        style={{ width: `${percent}%`, background: getCategoryMeta(category).color }}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
};

export default PaycycleSummary;
