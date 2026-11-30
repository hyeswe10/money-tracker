import { useState } from 'react';
import { detectBrand } from '../../constants/brands';
import { CATEGORIES, TRANSACTION_TYPES, TYPE_LABELS } from '../../constants/categories';
import { IS_SINGLE_USER, USERS } from '../../constants/users';
import { formatAmount } from '../../utils/format';
import { INSTALLMENT_MONTHS, buildSchedule, summarizeSchedule } from '../../utils/installment';
import CategoryIcon from '../CategoryIcon/CategoryIcon';

const TYPES = [TRANSACTION_TYPES.EXPENSE, TRANSACTION_TYPES.INCOME, TRANSACTION_TYPES.SAVING, TRANSACTION_TYPES.TRANSFER];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const MONTH_KEY_RE = /^(19|[2-9]\d)\d{2}-(0[1-9]|1[0-2])$/;

const FREQUENCIES = [
  { id: 'monthly', label: '매월' },
  { id: 'yearly', label: '매년' },
];
const REPEATS = [{ id: 'none', label: '반복 안 함' }, ...FREQUENCIES];
const PAYMENTS = [
  { id: 'once', label: '일시불' },
  { id: 'installment', label: '할부' },
];
const INTERESTS = [
  { id: 'free', label: '무이자' },
  { id: 'partial', label: '부분 무이자' },
  { id: 'paid', label: '이자 있음' },
];
const RATE_RE = /^\d{0,2}(\.\d{0,2})?$/;

const EMPTY_FORM = {
  type: TRANSACTION_TYPES.EXPENSE,
  amount: '',
  category: CATEGORIES.expense[0],
  memo: '',
};

// initial: 수정할 내역 또는 고정 항목 규칙. scheduleDefaults: 새 고정 항목의 기본값
// fixedType: 유형을 고정 (쿠페이머니 카드의 충전 폼). defaultDate: 날짜 입력 기본값
const toFormState = (initial, defaultUser, scheduleDefaults = {}, fixedType, defaultDate) => {
  const schedule = {
    dayOfMonth: String(initial?.dayOfMonth ?? scheduleDefaults.dayOfMonth ?? 1),
    startMonth: initial?.startMonth ?? scheduleDefaults.startMonth ?? '',
    frequency: initial?.frequency ?? 'monthly',
    monthOfYear: String(initial?.monthOfYear ?? scheduleDefaults.monthOfYear ?? 1),
    isSubscription: initial?.isSubscription ?? scheduleDefaults.isSubscription ?? false,
    shiftToWorkday: initial?.shiftToWorkday ?? false,
    repeat: 'none',
    payment: 'once',
    months: '3',
    interest: 'free',
    freeMonths: '1',
    rate: '',
    date: initial?.date ?? defaultDate ?? '',
  };
  const fixed = fixedType ? { type: fixedType, category: CATEGORIES[fixedType][0] } : {};
  return initial
    ? {
        type: initial.type,
        amount: String(initial.amount),
        category: initial.category,
        memo: initial.memo,
        user: initial.user,
        ...schedule,
      }
    : { ...EMPTY_FORM, ...fixed, user: defaultUser, ...schedule };
};

// 작은 세그먼트 버튼 묶음 (지출/수입/저축, 매월/매년, 반복 여부)
const Segment = ({ options, value, onChange, label }) => (
  <div className={`tx-form__types tx-form__types--${options.length}`} role="radiogroup" aria-label={label}>
    {options.map((o) => (
      <button
        key={o.id}
        type="button"
        role="radio"
        aria-checked={value === o.id}
        className={`tx-form__type tx-form__type--${o.id}${value === o.id ? ' is-active' : ''}`}
        onClick={() => onChange(o.id)}
      >
        {o.label}
      </button>
    ))}
  </div>
);

// schedule: 고정 항목 편집 모드 (주기, 날짜, 시작 월, 정기구독)
// fixedType + withDate: 유형·카테고리를 고정하고 날짜를 직접 입력 (쿠페이머니 충전)
// allowRepeat: 일반 입력에서 '반복' 선택 표시. repeatDay/repeatMonth는 선택한 날짜의 일/월
const TransactionForm = ({
  initial,
  defaultUser,
  schedule = false,
  scheduleDefaults,
  allowRepeat = false,
  repeatDay,
  repeatMonth,
  fixedType,
  withDate = false,
  defaultDate,
  submitLabel,
  onSubmit,
  onCancel,
}) => {
  const [form, setForm] = useState(() => toFormState(initial, defaultUser, scheduleDefaults, fixedType, defaultDate));
  const [error, setError] = useState('');

  const isEdit = Boolean(initial);
  const brand = detectBrand(form.memo);
  const showCancel = isEdit || schedule || Boolean(fixedType);
  const isTransfer = form.type === TRANSACTION_TYPES.TRANSFER;
  const usesCoupay = form.type === TRANSACTION_TYPES.EXPENSE && brand?.id === 'coupang';
  // 할부는 새 지출을 날짜 칸에서 입력할 때만 (고정 항목과 함께 쓰지 않음)
  const isInstallment = allowRepeat && !isEdit && form.type === TRANSACTION_TYPES.EXPENSE && form.payment === 'installment';
  const isRepeating = allowRepeat && !isEdit && !isInstallment && form.repeat !== 'none';
  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleTypeChange = (type) => set({ type, category: CATEGORIES[type][0] });

  const handleChange = (e) => set({ [e.target.name]: e.target.value });

  // 숫자만 남겨서 보관 (표시할 때만 콤마)
  const handleAmountChange = (e) => set({ amount: e.target.value.replace(/[^\d]/g, '') });

  // 연 이자율: 소수점 둘째 자리까지 (예: 15.9)
  const handleRateChange = (e) => {
    if (RATE_RE.test(e.target.value)) set({ rate: e.target.value });
  };

  // 무이자 회차는 전체 개월 수보다 적게 (개월 수를 줄이면 맞춰 줄인다)
  const months = Number(form.months);
  const freeMonths = Math.min(Number(form.freeMonths), months - 1);
  const rate = Number(form.rate);
  const installment = {
    months,
    rate: form.interest === 'free' ? 0 : rate,
    freeMonths: form.interest === 'free' ? months : form.interest === 'partial' ? freeMonths : 0,
  };
  const plan = isInstallment && Number(form.amount) > 0 ? buildSchedule({ amount: Number(form.amount), ...installment }) : null;
  const planTotals = plan && summarizeSchedule(plan);

  const handleSubmit = (e) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!amount || amount <= 0) {
      setError('금액을 입력해주세요.');
      return;
    }
    if (!form.category) {
      setError('카테고리를 선택해주세요.');
      return;
    }
    if (withDate && !DATE_RE.test(form.date)) {
      setError('날짜를 입력해주세요.');
      return;
    }
    if (isInstallment && form.interest !== 'free' && !(rate > 0 && rate <= 30)) {
      setError('연 이자율(%)을 입력해주세요.');
      return;
    }
    if (schedule && !MONTH_KEY_RE.test(form.startMonth)) {
      setError('시작 월을 YYYY-MM 형식으로 입력해주세요.');
      return;
    }
    const base = { type: form.type, amount, category: form.category, memo: form.memo.trim(), user: form.user };
    const scheduleData = schedule
      ? {
          dayOfMonth: Number(form.dayOfMonth),
          startMonth: form.startMonth,
          frequency: form.frequency,
          monthOfYear: form.frequency === 'yearly' ? Number(form.monthOfYear) : null,
          isSubscription: form.isSubscription,
          shiftToWorkday: form.shiftToWorkday,
        }
      : {};
    const repeatData = isRepeating ? { repeat: form.repeat, isSubscription: form.isSubscription } : {};
    const installmentData = isInstallment ? { installment } : {};
    onSubmit({ ...base, ...scheduleData, ...repeatData, ...installmentData, ...(withDate ? { date: form.date } : {}) });
    setError('');
    if (!isEdit) set({ amount: '', memo: '', repeat: 'none', isSubscription: false, payment: 'once' });
  };

  const repeatLabel = form.repeat === 'yearly' ? `매년 ${repeatMonth}월 ${repeatDay}일` : `매월 ${repeatDay}일`;

  const subscriptionCheck = (
    <label className="tx-form__check">
      <input type="checkbox" checked={form.isSubscription} onChange={(e) => set({ isSubscription: e.target.checked })} />
      <span>
        정기구독 <small>넷플릭스·쿠팡 와우처럼 구독 서비스면 체크 (구독 메뉴에 모아 보기)</small>
      </span>
    </label>
  );

  return (
    <form className="tx-form" onSubmit={handleSubmit}>
      {!IS_SINGLE_USER && (
        <div className="tx-form__field">
          <span>누가</span>
          <div className="tx-form__users" role="radiogroup" aria-label="작성자">
            {USERS.map(({ id, name, color }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={form.user === id}
                className={`tx-form__user${form.user === id ? ' is-active' : ''}`}
                style={{ '--user-color': color }}
                onClick={() => set({ user: id })}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      )}

      {withDate && (
        <label className="tx-form__field">
          <span>날짜</span>
          <input type="date" name="date" value={form.date} onChange={handleChange} />
        </label>
      )}

      {!fixedType && (
        <Segment
          label="유형"
          options={TYPES.map((t) => ({ id: t, label: TYPE_LABELS[t] }))}
          value={form.type}
          onChange={handleTypeChange}
        />
      )}
      {isTransfer && (
        <p className="tx-form__hint">쿠페이머니 잔액에 더해집니다. 수입·지출 합계에는 들어가지 않아요.</p>
      )}

      <label className="tx-form__field">
        <span>금액</span>
        <input
          name="amount"
          inputMode="numeric"
          placeholder="0"
          value={form.amount ? Number(form.amount).toLocaleString('ko-KR') : ''}
          onChange={handleAmountChange}
          autoFocus={isEdit}
        />
      </label>

      {!fixedType && !isTransfer && (
        <div className="tx-form__field">
          <span>카테고리</span>
          <div className="tx-form__categories" role="radiogroup" aria-label="카테고리">
            {CATEGORIES[form.type].map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={form.category === c}
                className={`tx-form__category${form.category === c ? ' is-active' : ''}`}
                onClick={() => set({ category: c })}
              >
                <CategoryIcon category={c} size="sm" />
                <span>{c}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="tx-form__field">
        <span>{schedule ? '이름' : '메모'}</span>
        <input
          name="memo"
          placeholder={schedule ? '예: 넷플릭스, 휴대폰 요금 (선택)' : '메모 (선택)'}
          value={form.memo}
          onChange={handleChange}
          maxLength={100}
        />
      </label>
      {brand && (
        <p className="tx-form__brand">
          <CategoryIcon category={form.category} memo={form.memo} size="sm" />
          {brand.name} 아이콘으로 표시됩니다
          {usesCoupay && ' · 쿠페이머니에서 차감돼요'}
        </p>
      )}

      {schedule && (
        <>
          <div className="tx-form__field">
            <span>주기</span>
            <Segment label="주기" options={FREQUENCIES} value={form.frequency} onChange={(id) => set({ frequency: id })} />
          </div>
          <div className={`tx-form__row${form.frequency === 'yearly' ? ' tx-form__row--3' : ''}`}>
            {form.frequency === 'yearly' && (
              <label className="tx-form__field">
                <span>매년</span>
                <select name="monthOfYear" value={form.monthOfYear} onChange={handleChange}>
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {m}월
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="tx-form__field">
              <span>{form.frequency === 'yearly' ? '날짜' : '매월'}</span>
              <select name="dayOfMonth" value={form.dayOfMonth} onChange={handleChange}>
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}일
                  </option>
                ))}
              </select>
            </label>
            <label className="tx-form__field">
              <span>시작 월</span>
              <input type="month" name="startMonth" value={form.startMonth} onChange={handleChange} />
            </label>
          </div>
          {Number(form.dayOfMonth) > 28 && (
            <p className="tx-form__hint">{form.dayOfMonth}일이 없는 달에는 그 달 말일에 나갑니다.</p>
          )}
          <label className="tx-form__check">
            <input
              type="checkbox"
              checked={form.shiftToWorkday}
              onChange={(e) => set({ shiftToWorkday: e.target.checked })}
            />
            <span>
              주말·공휴일이면 앞당기기 <small>월급처럼 쉬는 날이면 바로 전 근무일로 기록</small>
            </span>
          </label>
          {!isTransfer && subscriptionCheck}
        </>
      )}

      {allowRepeat && !isEdit && form.type === TRANSACTION_TYPES.EXPENSE && (
        <div className="tx-form__field">
          <span>결제</span>
          <Segment label="결제" options={PAYMENTS} value={form.payment} onChange={(id) => set({ payment: id })} />
        </div>
      )}
      {isInstallment && (
        <>
          <div className="tx-form__row">
            <label className="tx-form__field">
              <span>개월 수</span>
              <select name="months" value={form.months} onChange={handleChange}>
                {INSTALLMENT_MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}개월
                  </option>
                ))}
              </select>
            </label>
            {form.interest !== 'free' && (
              <label className="tx-form__field">
                <span>연 이자율 (%)</span>
                <input name="rate" inputMode="decimal" placeholder="예: 15.9" value={form.rate} onChange={handleRateChange} />
              </label>
            )}
          </div>
          <Segment label="이자" options={INTERESTS} value={form.interest} onChange={(id) => set({ interest: id })} />
          {form.interest === 'partial' && (
            <label className="tx-form__field">
              <span>무이자 회차</span>
              <select name="freeMonths" value={freeMonths} onChange={handleChange}>
                {Array.from({ length: months - 1 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}회차까지 무이자 ({n + 1}회차부터 이자)
                  </option>
                ))}
              </select>
            </label>
          )}
          {plan && (
            <div className="tx-form__plan">
              {planTotals.fee === 0 ? (
                <span>
                  매월 <strong>{formatAmount(plan[plan.length - 1].amount)}</strong> × {months}개월
                  {plan[0].amount !== plan[plan.length - 1].amount && ` (1회차 ${formatAmount(plan[0].amount)})`}
                </span>
              ) : (
                <span>
                  1회차 <strong>{formatAmount(plan[0].amount)}</strong> · 이자 합계 <strong>{formatAmount(planTotals.fee)}</strong> · 총{' '}
                  <strong>{formatAmount(planTotals.total)}</strong>
                </span>
              )}
              <details>
                <summary>회차별 보기 · 매달 {repeatDay}일에 기록</summary>
                <ol>
                  {plan.map((r) => (
                    <li key={r.no}>
                      <span>{r.no}회차</span>
                      <span>
                        {formatAmount(r.amount)}
                        {r.fee > 0 && <small> (이자 {formatAmount(r.fee)})</small>}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          )}
        </>
      )}

      {allowRepeat && !isEdit && !isInstallment && (
        <div className="tx-form__field">
          <span>반복 {isRepeating && <small className="tx-form__repeat-hint">{repeatLabel}에 자동 기록</small>}</span>
          <Segment label="반복" options={REPEATS} value={form.repeat} onChange={(id) => set({ repeat: id })} />
        </div>
      )}
      {isRepeating && !isTransfer && subscriptionCheck}

      {error && <p className="tx-form__error">{error}</p>}

      <div className="tx-form__actions">
        {showCancel && (
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            취소
          </button>
        )}
        <button type="submit" className="btn btn--primary">
          {submitLabel ?? (isEdit ? '수정' : isInstallment ? `${months}개월 할부로 추가` : isRepeating ? '고정 항목으로 추가' : isTransfer ? '충전' : '추가')}
        </button>
      </div>
    </form>
  );
};

export default TransactionForm;
