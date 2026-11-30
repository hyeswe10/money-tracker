import { useEffect, useMemo, useState } from 'react';
import Header from './components/Header/Header';
import UserFilter from './components/UserFilter/UserFilter';
import Calendar from './components/Calendar/Calendar';
import DayPanel from './components/DayPanel/DayPanel';
import MonthlySummary from './components/Summary/MonthlySummary';
import CategorySummary from './components/Summary/CategorySummary';
import SavingsSummary from './components/Summary/SavingsSummary';
import AverageSummary from './components/Summary/AverageSummary';
import PaycycleSummary from './components/Summary/PaycycleSummary';
import { useLedgerData } from './hooks/useLedgerData';
import RecurringPanel from './components/Recurring/RecurringPanel';
import SubscriptionsPage from './components/Subscriptions/SubscriptionsPage';
import CoupayCard from './components/Coupay/CoupayCard';
import ShoppingList from './components/Planner/ShoppingList';
import NotesCard from './components/Planner/NotesCard';
import { useHashRoute } from './hooks/useHashRoute';
import { usePlannerData } from './hooks/usePlannerData';
import { DEFAULT_PAGE, HAS_SHOPPING, resolvePage } from './constants/pages';
import { ALL_USERS, DEFAULT_USER_ID, IS_SINGLE_USER, RECORD_START, USERS, getUser } from './constants/users';
import { addMonth, getDaysInMonth, getPreviousMonths, getTodayKey, toDateKey, toMonthKey } from './utils/calendar';
import { buildPlannedRows } from './utils/recurring';
import { averageOverMonths, cumulativeSaving, filterByUser, summarizeByUser, summarizeMonth } from './utils/summary';
import { loadLocalTransactions, loadPrefs, savePrefs } from './utils/storage';
import './Ledger.scss';

const getInitialView = () => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
};

const isValidUser = (id) => USERS.some((u) => u.id === id);

const Ledger = ({ session, memberId, onSignOut }) => {
  const [view, setView] = useState(getInitialView);
  const [selectedDate, setSelectedDate] = useState(getTodayKey);
  // 기기별로 기억: 보기 필터와 마지막으로 입력한 사람
  const [prefs, setPrefs] = useState(() => {
    const saved = loadPrefs();
    return {
      userFilter: saved.userFilter === ALL_USERS || isValidUser(saved.userFilter) ? saved.userFilter : ALL_USERS,
      lastUser: isValidUser(saved.lastUser) ? saved.lastUser : DEFAULT_USER_ID,
      localImportDone: Boolean(saved.localImportDone),
      lastPage: saved.lastPage,
    };
  });
  const {
    transactions,
    loading,
    error,
    clearError,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    importTransactions,
    addInstallment,
    deleteInstallment,
    rules,
    addRule,
    updateRule,
    deleteRule,
  } = useLedgerData(session.user.id);
  const planner = usePlannerData(session.user.id, { withItems: HAS_SHOPPING });

  // Supabase 전환 전에 이 브라우저에만 저장돼 있던 내역
  const [localTransactions] = useState(loadLocalTransactions);
  const [importing, setImporting] = useState(false);
  const showImport = !prefs.localImportDone && localTransactions.length > 0;

  const handleImport = async () => {
    setImporting(true);
    const count = await importTransactions(localTransactions);
    setImporting(false);
    if (count !== null) setPrefs((p) => ({ ...p, localImportDone: true }));
  };

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  // 주소에 탭이 없으면(앱 첫 실행) 마지막으로 보던 탭
  const route = useHashRoute('');
  const page = resolvePage(route) ?? resolvePage(prefs.lastPage) ?? DEFAULT_PAGE;

  useEffect(() => {
    setPrefs((p) => (p.lastPage === page ? p : { ...p, lastPage: page }));
    window.scrollTo(0, 0);
  }, [page]);
  const { year, month } = view;
  const { userFilter, lastUser } = prefs;
  const monthKey = toMonthKey(year, month);
  // 혼자 쓰는 가계부면 카드 제목 옆 보기 범위(전체/정우/계주)를 비워서 숨긴다
  const viewLabel = IS_SINGLE_USER ? '' : userFilter === ALL_USERS ? '전체' : getUser(userFilter).name;

  // 필터가 특정 사람이면 그 사람, 전체면 로그인한 본인(없으면 마지막 작성자)을 입력 기본값으로
  const defaultUser = userFilter === ALL_USERS ? (memberId ?? lastUser) : userFilter;
  const me = memberId ? getUser(memberId).name : session.user.email;

  // 월이 바뀌면 같은 '일'을 유지하되, 그 달에 없는 날(예: 31일)이면 말일로 맞춘다
  const changeView = (nextYear, nextMonth) => {
    const currentDay = Number(selectedDate.slice(8, 10));
    const day = Math.min(currentDay, getDaysInMonth(nextYear, nextMonth));
    setView({ year: nextYear, month: nextMonth });
    setSelectedDate(toDateKey(nextYear, nextMonth, day));
  };

  const handleMove = (delta) => {
    const next = addMonth(year, month, delta);
    changeView(next.year, next.month);
  };

  const handleToday = () => {
    setView(getInitialView());
    setSelectedDate(getTodayKey());
  };

  // 이전/다음 달 칸을 누르면 그 달로 이동
  const handleSelect = (cell) => {
    if (!cell.inMonth) {
      const [y, m] = cell.dateKey.split('-').map(Number);
      setView({ year: y, month: m - 1 });
    }
    setSelectedDate(cell.dateKey);
  };

  const handleAdd = (data) => {
    addTransaction(data);
    setPrefs((prev) => ({ ...prev, lastUser: data.user }));
  };

  // 다음 달 이후를 보고 있으면 고정 항목을 '예정'으로 미리 보여준다 (저장하지 않음, 최대 10년치)
  const todayMonthKey = getTodayKey().slice(0, 7);
  const planned = useMemo(() => {
    if (monthKey <= todayMonthKey) return [];
    const [ty, tm] = todayMonthKey.split('-').map(Number);
    const next = addMonth(ty, tm - 1, 1);
    const cap = addMonth(year, month, -119);
    const fromKey = [toMonthKey(next.year, next.month), toMonthKey(cap.year, cap.month)].sort().pop();
    return buildPlannedRows(rules, fromKey, monthKey);
  }, [rules, monthKey, todayMonthKey, year, month]);

  const visible = useMemo(
    () => filterByUser([...transactions, ...planned], userFilter, ALL_USERS),
    [transactions, planned, userFilter],
  );
  const visibleRules = useMemo(() => filterByUser(rules, userFilter, ALL_USERS), [rules, userFilter]);

  const dailyTotals = useMemo(
    () =>
      visible.reduce((acc, t) => {
        const entry = acc[t.date] ?? { income: 0, expense: 0, saving: 0, transfer: 0, spenders: [] };
        entry[t.type] += t.amount;
        // 달력에 '누가 썼는지' 색 점으로 표시
        if (t.type === 'expense' && !entry.spenders.includes(t.user)) entry.spenders.push(t.user);
        acc[t.date] = entry;
        return acc;
      }, {}),
    [visible],
  );

  const prev = addMonth(year, month, -1);
  const prevMonthKey = toMonthKey(prev.year, prev.month);

  const monthly = useMemo(() => summarizeMonth(visible, monthKey), [visible, monthKey]);
  const prevMonthly = useMemo(() => summarizeMonth(visible, prevMonthKey), [visible, prevMonthKey]);
  // 보고 있는 달 직전 3개월 평균 (진행 중인 이번 달은 제외). 기록 시작 달 이전은 빼고 계산
  const avgMonths = useMemo(
    () =>
      getPreviousMonths(year, month, 3).filter((m) => !RECORD_START || toMonthKey(m.year, m.month) >= RECORD_START),
    [year, month],
  );
  const average = useMemo(
    () => averageOverMonths(visible, avgMonths.map((m) => toMonthKey(m.year, m.month))),
    [visible, avgMonths],
  );
  const savingTotal = useMemo(() => cumulativeSaving(visible, monthKey), [visible, monthKey]);
  // 사람별 표는 필터와 상관없이 항상 두 사람 모두 보여준다
  const userSummary = useMemo(() => summarizeByUser(transactions, monthKey), [transactions, monthKey]);

  // 통계 탭에서 월급날이 있는 사람을 고르면 월급 주기 통계를 따로 보여준다
  const paycycleUser = userFilter !== ALL_USERS && getUser(userFilter).payday ? getUser(userFilter) : null;

  const visibleItems = useMemo(() => filterByUser(planner.items, userFilter, ALL_USERS), [planner.items, userFilter]);

  // 살 것 '샀어요': 오늘 지출로 기록한 뒤 체크 (미정이던 것은 이번 달로)
  const handleRecordItem = async (item) => {
    const saved = await addTransaction({
      date: getTodayKey(),
      type: 'expense',
      amount: item.amount,
      category: item.category ?? '기타지출',
      memo: item.name,
      user: item.user,
    });
    if (saved !== null) planner.itemActions.update(item.id, { done: true, ...(item.month ? {} : { month: todayMonthKey }) });
  };

  const dayTransactions = useMemo(
    () => visible.filter((t) => t.date === selectedDate).sort((a, b) => a.createdAt - b.createdAt),
    [visible, selectedDate],
  );

  return (
    <div className="app">
      <Header page={page} year={year} month={month} onMove={handleMove} onChange={changeView} onToday={handleToday} />
      <div className="app__toolbar">
        {IS_SINGLE_USER ? (
          <span />
        ) : (
          <UserFilter value={userFilter} onChange={(id) => setPrefs((p) => ({ ...p, userFilter: id }))} />
        )}
        <div className="app__account">
          {loading && <span className="app__loading">불러오는 중…</span>}
          <span>{me}</span>
          <button type="button" className="app__signout" onClick={onSignOut}>
            로그아웃
          </button>
        </div>
      </div>

      {error && (
        <div className="app__notice app__notice--error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={clearError} aria-label="닫기">
            ✕
          </button>
        </div>
      )}

      {planner.error && (
        <div className="app__notice app__notice--error" role="alert">
          <span>{planner.error}</span>
          <button type="button" onClick={planner.clearError} aria-label="닫기">
            ✕
          </button>
        </div>
      )}

      {showImport && (
        <div className="app__notice">
          <span>
            이 브라우저에 예전에 저장한 내역 <strong>{localTransactions.length}건</strong>이 있습니다. Supabase로 옮길까요?
          </span>
          <div className="app__notice-actions">
            <button type="button" className="btn btn--primary" onClick={handleImport} disabled={importing}>
              {importing ? '옮기는 중…' : '옮기기'}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setPrefs((p) => ({ ...p, localImportDone: true }))}
              disabled={importing}
            >
              무시
            </button>
          </div>
        </div>
      )}
      {page === 'ledger' && (
        <main className="app__main">
          <div className="app__col">
            <MonthlySummary
              month={month}
              isCurrent={monthKey === todayMonthKey}
              viewLabel={viewLabel}
              totals={monthly}
              userSummary={userSummary}
              prevExpense={prevMonthly.expense}
              compact
            />
            <Calendar
              year={year}
              month={month}
              selectedDate={selectedDate}
              dailyTotals={dailyTotals}
              onSelect={handleSelect}
            />
          </div>
          <div className="app__col">
            <DayPanel
              key={`${selectedDate}-${userFilter}`}
              date={selectedDate}
              transactions={dayTransactions}
              defaultUser={defaultUser}
              onAdd={handleAdd}
              onAddRule={addRule}
              onAddInstallment={addInstallment}
              onUpdate={updateTransaction}
              onDelete={deleteTransaction}
              onDeleteInstallment={deleteInstallment}
            />
          </div>
        </main>
      )}

      {page === 'stats' && (
        <main className="app__main app__main--even">
          <div className="app__col">
            {paycycleUser && (
              <PaycycleSummary
                key={`${paycycleUser.id}-${monthKey}`}
                user={paycycleUser}
                transactions={visible}
                anchor={{ year, month, isCurrent: monthKey === todayMonthKey }}
                todayKey={getTodayKey()}
                recordStart={RECORD_START}
              />
            )}
            <MonthlySummary
              month={month}
              prevMonth={prev.month}
              isCurrent={monthKey === todayMonthKey}
              viewLabel={viewLabel}
              totals={monthly}
              userSummary={userSummary}
              activeUser={userFilter}
              prevExpense={prevMonthly.expense}
            />
            <CategorySummary
              key={`${monthKey}-${userFilter}`}
              items={monthly.categories}
              total={monthly.expense}
              prevByCategory={prevMonthly.byCategory}
              viewLabel={viewLabel}
            />
          </div>
          <div className="app__col">
            <AverageSummary year={year} months={avgMonths} viewLabel={viewLabel} average={average} current={monthly} />
            <SavingsSummary
              year={year}
              month={month}
              viewLabel={viewLabel}
              monthTotal={monthly.saving}
              monthByCategory={monthly.savingByCategory}
              cumulative={savingTotal}
            />
          </div>
        </main>
      )}

      {page === 'fixed' && (
        <main className="app__stack">
          <RecurringPanel
            rules={visibleRules}
            viewLabel={viewLabel}
            defaultUser={defaultUser}
            onAdd={addRule}
            onUpdate={updateRule}
            onDelete={deleteRule}
          />
          <SubscriptionsPage
            rules={visibleRules}
            viewLabel={viewLabel}
            defaultUser={defaultUser}
            onAdd={addRule}
            onUpdate={updateRule}
            onDelete={deleteRule}
          />
        </main>
      )}

      {/* 쿠페이머니는 집 전체 지갑 하나 → 보기 필터와 관계없이 전체 내역으로 계산 */}
      {page === 'coupay' && (
        <main className="app__single">
          <CoupayCard
            transactions={transactions}
            month={month}
            monthKey={monthKey}
            defaultUser={defaultUser}
            onAdd={handleAdd}
          />
        </main>
      )}

      {page === 'plan' &&
        (planner.needsSetup ? (
          <div className="app__notice">
            <span>
              {HAS_SHOPPING ? '계획' : '메모'} 탭을 쓰려면 Supabase SQL Editor에서 <strong>supabase/006_planner.sql</strong>을 한 번 실행해주세요.
            </span>
          </div>
        ) : (
          <main className={HAS_SHOPPING ? 'app__main app__main--even' : 'app__single'}>
            {HAS_SHOPPING && (
              <div className="app__col">
                <ShoppingList
                  items={visibleItems}
                  month={month}
                  monthKey={monthKey}
                  todayMonthKey={todayMonthKey}
                  viewLabel={viewLabel}
                  defaultUser={defaultUser}
                  onAdd={planner.itemActions.add}
                  onUpdate={planner.itemActions.update}
                  onDelete={planner.itemActions.remove}
                  onRecord={handleRecordItem}
                />
              </div>
            )}
            <div className="app__col">
              <NotesCard
                notes={planner.notes}
                defaultUser={defaultUser}
                onAdd={planner.noteActions.add}
                onUpdate={planner.noteActions.update}
                onDelete={planner.noteActions.remove}
              />
            </div>
          </main>
        ))}
    </div>
  );
};

export default Ledger;
