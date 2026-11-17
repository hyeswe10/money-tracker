import { Fragment, useState } from 'react';
import { TYPE_LABELS } from '../../constants/categories';
import { getTodayKey } from '../../utils/calendar';
import { formatAmount } from '../../utils/format';
import { scheduleLabel } from '../../utils/recurring';
import CategoryIcon from '../CategoryIcon/CategoryIcon';
import UserBadge from '../UserBadge/UserBadge';
import RuleDeleteChoice from './RuleDeleteChoice';
import TransactionForm from '../DayPanel/TransactionForm';
import '../DayPanel/DayPanel.scss';
import '../Summary/Summary.scss';
import './RecurringPanel.scss';

const SIGNS = { income: '+', expense: '-', saving: '', transfer: '+' };

const startLabel = (monthKey) => {
  const [y, m] = monthKey.split('-').map(Number);
  return `${y}년 ${m}월부터`;
};

// 통신비·보험료·구독료처럼 매달(또는 매년) 같은 날 나가는 항목 관리
const RecurringPanel = ({ rules, viewLabel, defaultUser, onAdd, onUpdate, onDelete }) => {
  const [mode, setMode] = useState(null); // null | 'new' | 수정 중인 규칙 id
  const [deletingId, setDeletingId] = useState(null); // 삭제 방법을 고르는 중인 규칙 id
  const editing = rules.find((r) => r.id === mode);
  const todayKey = getTodayKey();

  // 매달 합계는 매월 항목만, 연 결제는 따로
  const monthlyRules = rules.filter((r) => r.frequency !== 'yearly');
  const yearlyRules = rules.filter((r) => r.frequency === 'yearly');
  const totals = ['expense', 'income', 'saving']
    .map((type) => ({ type, sum: monthlyRules.filter((r) => r.type === type).reduce((s, r) => s + r.amount, 0) }))
    .filter((t) => t.sum > 0);
  const yearlyTotal = yearlyRules.reduce((s, r) => s + r.amount, 0);

  const handleSubmit = (data) => {
    if (editing) onUpdate(editing.id, data);
    else onAdd(data);
    setMode(null);
  };

  const handleDelete = (rule, options) => {
    onDelete(rule.id, options);
    setDeletingId(null);
    if (mode === rule.id) setMode(null);
  };

  return (
    <section className="summary-card recurring">
      <div className="recurring__head">
        <h2 className="summary-card__title">
          고정 항목 <span className="summary-card__scope">{viewLabel}</span>
        </h2>
        {mode === null && (
          <button type="button" className="recurring__add" onClick={() => setMode('new')}>
            + 추가
          </button>
        )}
      </div>

      {totals.length > 0 && (
        <p className="recurring__totals">
          매달{' '}
          {totals.map(({ type, sum }, i) => (
            <span key={type}>
              {i > 0 && ' · '}
              {TYPE_LABELS[type]} <strong className={type}>{formatAmount(sum)}</strong>
            </span>
          ))}
        </p>
      )}
      {yearlyRules.length > 0 && (
        <p className="recurring__totals">
          연 결제 {yearlyRules.length}건 · 1년 <strong>{formatAmount(yearlyTotal)}</strong>
        </p>
      )}

      {rules.length === 0 && mode === null && (
        <p className="summary-card__empty">
          통신비, 보험료, OTT 구독료처럼 매달(또는 매년) 같은 날 나가는 항목을 등록하면 자동으로 기록됩니다.
        </p>
      )}

      {rules.length > 0 && (
        <ul className="day-panel__list recurring__list">
          {rules.map((rule) => (
            <Fragment key={rule.id}>
              <li className={`tx-item${mode === rule.id ? ' is-editing' : ''}`}>
                <span className="tx-item__icon">
                  <CategoryIcon category={rule.category} memo={rule.memo} />
                </span>
                <div className="tx-item__info">
                  <span className="tx-item__title">{rule.memo || rule.category}</span>
                  <span className="tx-item__meta">
                    <UserBadge userId={rule.user} />
                    {rule.isSubscription && <span className="tx-item__tag tx-item__tag--sub">구독</span>}
                    {rule.frequency === 'yearly' && <span className="tx-item__tag">연</span>}
                    <span>
                      {scheduleLabel(rule)} · {rule.category} · {startLabel(rule.startMonth)}
                    </span>
                  </span>
                </div>
                <span className={`tx-item__amount ${rule.type}`}>
                  {SIGNS[rule.type]}
                  {formatAmount(rule.amount)}
                </span>
                <div className="tx-item__actions">
                  <button type="button" onClick={() => setMode(rule.id)}>
                    수정
                  </button>
                  <button type="button" className="is-danger" onClick={() => setDeletingId(rule.id)}>
                    삭제
                  </button>
                </div>
              </li>
              {deletingId === rule.id && (
                <RuleDeleteChoice
                  name={rule.memo || rule.category}
                  onChoose={(options) => handleDelete(rule, options)}
                  onCancel={() => setDeletingId(null)}
                />
              )}
            </Fragment>
          ))}
        </ul>
      )}

      {mode !== null && (
        <div className="recurring__form">
          <h3 className="day-panel__form-title">{editing ? '고정 항목 수정' : '고정 항목 추가'}</h3>
          {editing && (
            <p className="tx-form__hint recurring__hint">
              수정 내용은 아직 날짜가 안 된 내역과 앞으로 생길 내역에 반영됩니다. 날짜·주기 변경은 다음 결제부터
              적용됩니다.
            </p>
          )}
          <TransactionForm
            key={mode}
            initial={editing}
            defaultUser={defaultUser}
            schedule
            scheduleDefaults={{ dayOfMonth: Number(todayKey.slice(8, 10)), startMonth: todayKey.slice(0, 7) }}
            onSubmit={handleSubmit}
            onCancel={() => setMode(null)}
          />
        </div>
      )}
    </section>
  );
};

export default RecurringPanel;
