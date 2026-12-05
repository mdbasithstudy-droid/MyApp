import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Category, Expense, FinanceSummary } from '../types';
import { Button, Card, EmptyState, Field, Input, Modal, Select, Spinner } from '../components/ui';
import { formatMedium, formatMoney, formatMonthYear, pad, todayStr } from '../lib/date';
import ExpenseFormModal from '../components/money/ExpenseFormModal';
import CategoryFormModal from '../components/money/CategoryFormModal';

const PIE_COLORS = ['#6d5efc', '#31c8b7', '#f6a623', '#ef5f7a', '#3b9cff', '#9b6bff'];

export default function Money() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const currency = user?.settings?.currency || 'INR';

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const monthKey = `${year}-${pad(month)}`;

  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [startingInput, setStartingInput] = useState('');
  const [startingBusy, setStartingBusy] = useState(false);
  const [startingModalOpen, setStartingModalOpen] = useState(false);

  const [expenseModal, setExpenseModal] = useState<{ open: boolean; categoryId?: string; expense?: Expense | null }>({
    open: false,
  });
  const [categoryModal, setCategoryModal] = useState<{ open: boolean; category?: Category | null }>({ open: false });
  const [deleteCategory, setDeleteCategory] = useState<Category | null>(null);
  const [reassignTo, setReassignTo] = useState('');
  const [deleteCategoryBusy, setDeleteCategoryBusy] = useState(false);
  const [deleteExpense, setDeleteExpense] = useState<Expense | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cats, exps, sum] = await Promise.all([
        api.listCategories(),
        api.listExpenses(monthKey),
        api.financeSummary(monthKey),
      ]);
      setCategories(cats.categories);
      setExpenses(exps.expenses);
      setSummary(sum.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your money data.');
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (summary && !summary.hasStartingBalance) setStartingInput('');
    else if (summary) setStartingInput(String(summary.startingBalance));
  }, [summary]);

  const defaultExpenseDate = todayStr().startsWith(monthKey) ? todayStr() : `${monthKey}-01`;

  const goMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setYear(y);
    setMonth(m);
  };

  const saveStarting = async () => {
    const value = Number(startingInput);
    if (!Number.isFinite(value) || value < 0) {
      showToast('Starting balance cannot be negative.', 'error');
      return;
    }
    setStartingBusy(true);
    try {
      const res = await api.setStartingBalance(year, month, value);
      setSummary(res.summary);
      showToast('Starting balance saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save starting balance.', 'error');
    } finally {
      setStartingBusy(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expensesByCategory = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const e of expenses) {
      if (!map.has(e.category_id)) map.set(e.category_id, []);
      map.get(e.category_id)!.push(e);
    }
    return map;
  }, [expenses]);

  const categoryTotalsMap = useMemo(() => {
    const map = new Map<string, { amount: number; count: number; percentage: number }>();
    for (const c of summary?.categoryTotals || []) map.set(c.categoryId, { amount: c.amount, count: c.count, percentage: c.percentage });
    return map;
  }, [summary]);

  const pieData = (summary?.categoryTotals || []).filter((c) => c.amount > 0);

  const confirmDeleteCategory = async () => {
    if (!deleteCategory) return;
    const totals = categoryTotalsMap.get(deleteCategory.id);
    setDeleteCategoryBusy(true);
    try {
      await api.deleteCategory(deleteCategory.id, {
        reassignTo: totals && totals.count > 0 && reassignTo ? reassignTo : undefined,
        deleteExpenses: totals && totals.count > 0 && !reassignTo ? true : undefined,
      });
      showToast('Category deleted.', 'success');
      setDeleteCategory(null);
      setReassignTo('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete category.', 'error');
    } finally {
      setDeleteCategoryBusy(false);
    }
  };

  const removeExpense = async () => {
    if (!deleteExpense) return;
    try {
      await api.deleteExpense(deleteExpense.id);
      showToast('Expense deleted.', 'success');
      setDeleteExpense(null);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete expense.', 'error');
    }
  };

  if (loading && !summary) return <Spinner label="Loading your money…" />;

  return (
    <div className="money-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Money</p>
          <h1 className="page-title">{formatMonthYear(year, month)}</h1>
        </div>
        <div className="month-nav">
          <button className="icon-btn" onClick={() => goMonth(-1)} aria-label="Previous month">
            <ChevronLeft size={20} />
          </button>
          <span className="month-nav-label">{formatMonthYear(year, month)}</span>
          <button className="icon-btn" onClick={() => goMonth(1)} aria-label="Next month">
            <ChevronRight size={20} />
          </button>
        </div>
      </header>

      {error ? <div className="form-error">{error}</div> : null}

      {summary && !summary.hasStartingBalance ? (
        <Card className="starting-card">
          <div className="starting-icon">
            <Wallet size={22} />
          </div>
          <div className="starting-body">
            <h3>Set your starting balance</h3>
            <p>Enter the amount you had at the start of {formatMonthYear(year, month)} to calculate savings.</p>
          </div>
          <div className="starting-form">
            <Input
              type="number"
              min="0"
              placeholder="Starting balance"
              value={startingInput}
              onChange={(e) => setStartingInput(e.target.value)}
            />
            <Button onClick={saveStarting} loading={startingBusy}>
              Save
            </Button>
          </div>
        </Card>
      ) : null}

      {summary ? (
        <>
          <div className="money-cards">
            <Card className="money-card">
              <div className="money-card-head">
                <span className="money-card-label">Starting balance</span>
                {summary.hasStartingBalance ? (
                  <button className="link-btn" onClick={() => setStartingModalOpen(true)}>
                    Edit
                  </button>
                ) : null}
              </div>
              <span className="money-card-value">{formatMoney(summary.startingBalance, currency)}</span>
            </Card>
            <Card className="money-card">
              <span className="money-card-label">Total spent</span>
              <span className="money-card-value tone-red">{formatMoney(summary.totalSpent, currency)}</span>
            </Card>
            <Card className="money-card highlight">
              <span className="money-card-label">Remaining balance</span>
              <span className="money-card-value">{formatMoney(summary.remaining, currency)}</span>
            </Card>
            <Card className="money-card">
              <span className="money-card-label">Savings rate</span>
              <span className="money-card-value tone-green">
                {summary.savingsPercentage === null ? '—' : `${summary.savingsPercentage}%`}
              </span>
            </Card>
          </div>

          <div className="money-main-grid">
            <Card className="chart-card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Spending by category</h2>
                  <p className="section-subtitle">Where your money went this month.</p>
                </div>
              </div>
              {pieData.length === 0 ? (
                <EmptyState title="No expenses yet" message="No expenses recorded this month. Add one to see your breakdown." />
              ) : (
                <div className="pie-wrap">
                  <div className="pie-chart">
                    <ResponsiveContainer width="100%" height={240}>
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="amount"
                          nameKey="name"
                          innerRadius={62}
                          outerRadius={96}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {pieData.map((entry, i) => (
                            <Cell key={entry.categoryId} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: number) => formatMoney(value, currency)}
                          contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pie-center">
                      <span className="pie-center-value">{formatMoney(summary.totalSpent, currency)}</span>
                      <span className="pie-center-label">total spent</span>
                    </div>
                  </div>
                  <ul className="pie-legend">
                    {pieData.map((c, i) => (
                      <li key={c.categoryId}>
                        <span className="legend-dot" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                        <span className="legend-name">
                          {c.icon} {c.name}
                        </span>
                        <span className="legend-amount">{formatMoney(c.amount, currency)}</span>
                        <span className="legend-pct">{c.percentage}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>

            <Card className="report-card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">
                    {formatMonthYear(year, month).split(' ')[0]} money report
                  </h2>
                  <p className="section-subtitle">A quick monthly summary.</p>
                </div>
              </div>
              <div className="report-rows">
                <div className="report-row">
                  <span>Starting balance</span>
                  <strong>{formatMoney(summary.startingBalance, currency)}</strong>
                </div>
                <div className="report-row">
                  <span>Total spent</span>
                  <strong className="tone-red">{formatMoney(summary.totalSpent, currency)}</strong>
                </div>
                <div className="report-row">
                  <span>Remaining</span>
                  <strong>{formatMoney(summary.remaining, currency)}</strong>
                </div>
                <div className="report-row">
                  <span>Savings rate</span>
                  <strong className="tone-green">
                    {summary.savingsPercentage === null ? '—' : `${summary.savingsPercentage}%`}
                  </strong>
                </div>
              </div>
              <div className="report-breakdown">
                {(summary.categoryTotals || []).filter((c) => c.amount > 0).length === 0 ? (
                  <p className="muted">No category spending this month.</p>
                ) : (
                  summary.categoryTotals
                    .filter((c) => c.amount > 0)
                    .map((c) => (
                      <div key={c.categoryId} className="report-bar-row">
                        <div className="report-bar-head">
                          <span>{c.icon} {c.name}</span>
                          <span>{formatMoney(c.amount, currency)}</span>
                        </div>
                        <div className="report-bar-track">
                          <div className="report-bar-fill" style={{ width: `${Math.max(c.percentage, 2)}%` }} />
                        </div>
                      </div>
                    ))
                )}
              </div>
            </Card>
          </div>

          <div className="section-header money-section-head">
            <div>
              <h2 className="section-title">Categories</h2>
              <p className="section-subtitle">Tap a category to view and manage its expenses.</p>
            </div>
            <Button
              variant="soft"
              onClick={() => setCategoryModal({ open: true, category: null })}
              disabled={categories.length >= 6}
            >
              <Plus size={16} /> Add Category
            </Button>
          </div>

          <div className="category-grid">
            {categories.map((cat) => {
              const totals = categoryTotalsMap.get(cat.id) || { amount: 0, count: 0, percentage: 0 };
              const catExpenses = expensesByCategory.get(cat.id) || [];
              const isOpen = expanded.has(cat.id);
              return (
                <div key={cat.id} className={`category-card ${isOpen ? 'open' : ''}`}>
                  <div className="category-head" onClick={() => toggleExpand(cat.id)} role="button" tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && toggleExpand(cat.id)}>
                    <span className="category-icon">{cat.icon}</span>
                    <div className="category-title">
                      <h3>{cat.name}</h3>
                      <span className="category-count">{totals.count} {totals.count === 1 ? 'expense' : 'expenses'}</span>
                    </div>
                    <div className="category-amount">{formatMoney(totals.amount, currency)}</div>
                    <div className="category-controls" onClick={(e) => e.stopPropagation()}>
                      <button className="icon-btn" aria-label="Rename category" onClick={() => setCategoryModal({ open: true, category: cat })}>
                        <Pencil size={15} />
                      </button>
                      <button className="icon-btn danger" aria-label="Delete category" onClick={() => { setDeleteCategory(cat); setReassignTo(''); }}>
                        <Trash2 size={15} />
                      </button>
                      <ChevronDown size={18} className={`chevron ${isOpen ? 'rotated' : ''}`} />
                    </div>
                  </div>
                  {isOpen ? (
                    <div className="category-body">
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={() => setExpenseModal({ open: true, categoryId: cat.id, expense: null })}
                      >
                        <Plus size={15} /> Add Expense
                      </Button>
                      {catExpenses.length === 0 ? (
                        <p className="muted category-empty">No expenses recorded in this category yet.</p>
                      ) : (
                        <ul className="expense-list">
                          {catExpenses.map((e) => (
                            <li key={e.id} className="expense-row">
                              <div className="expense-info">
                                <span className="expense-desc">{e.description || 'Expense'}</span>
                                <span className="expense-date">{formatMedium(e.date)}</span>
                              </div>
                              <span className="expense-amount">{formatMoney(e.amount, currency)}</span>
                              <div className="expense-actions">
                                <button className="icon-btn" aria-label="Edit expense" onClick={() => setExpenseModal({ open: true, expense: e })}>
                                  <Pencil size={14} />
                                </button>
                                <button className="icon-btn danger" aria-label="Delete expense" onClick={() => setDeleteExpense(e)}>
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="section-header money-section-head">
            <div>
              <h2 className="section-title">Spending insights</h2>
              <p className="section-subtitle">Calculated automatically from this month's expenses.</p>
            </div>
          </div>
          <div className="analytics-grid">
            <Card className="analytics-card">
              <TrendingUp size={18} />
              <span className="analytics-label">Highest category</span>
              <span className="analytics-value">{summary.analytics.highestCategory?.name || '—'}</span>
              <span className="analytics-sub">
                {summary.analytics.highestCategory ? formatMoney(summary.analytics.highestCategory.amount, currency) : 'No data'}
              </span>
            </Card>
            <Card className="analytics-card">
              <TrendingDown size={18} />
              <span className="analytics-label">Largest expense</span>
              <span className="analytics-value">
                {summary.analytics.largestExpense ? formatMoney(summary.analytics.largestExpense.amount, currency) : '—'}
              </span>
              <span className="analytics-sub">{summary.analytics.largestExpense?.description || 'No data'}</span>
            </Card>
            <Card className="analytics-card">
              <Wallet size={18} />
              <span className="analytics-label">Avg. daily spending</span>
              <span className="analytics-value">{formatMoney(summary.analytics.averageDailySpending, currency)}</span>
              <span className="analytics-sub">on {summary.analytics.spendingDays} spending {summary.analytics.spendingDays === 1 ? 'day' : 'days'}</span>
            </Card>
            <Card className="analytics-card">
              <TrendingUp size={18} />
              <span className="analytics-label">Highest spending day</span>
              <span className="analytics-value">
                {summary.analytics.highestSpendingDay ? formatMoney(summary.analytics.highestSpendingDay.amount, currency) : '—'}
              </span>
              <span className="analytics-sub">
                {summary.analytics.highestSpendingDay ? formatMedium(summary.analytics.highestSpendingDay.date) : 'No data'}
              </span>
            </Card>
          </div>
        </>
      ) : null}

      <Modal
        open={startingModalOpen}
        title="Edit starting balance"
        subtitle={`Starting amount for ${formatMonthYear(year, month)}`}
        onClose={() => setStartingModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setStartingModalOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={startingBusy}
              onClick={async () => {
                await saveStarting();
                setStartingModalOpen(false);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Field label="Starting balance">
          <Input
            type="number"
            min="0"
            value={startingInput}
            onChange={(e) => setStartingInput(e.target.value)}
          />
        </Field>
      </Modal>

      <ExpenseFormModal
        open={expenseModal.open}
        onClose={() => setExpenseModal({ open: false })}
        onSaved={load}
        categories={categories}
        defaultCategoryId={expenseModal.categoryId}
        defaultDate={defaultExpenseDate}
        expense={expenseModal.expense}
        currency={currency}
      />

      <CategoryFormModal
        open={categoryModal.open}
        onClose={() => setCategoryModal({ open: false })}
        onSaved={load}
        category={categoryModal.category}
      />

      <Modal
        open={!!deleteCategory}
        title="Delete category"
        subtitle={deleteCategory?.name}
        onClose={() => setDeleteCategory(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteCategory(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDeleteCategory} loading={deleteCategoryBusy}>
              Delete category
            </Button>
          </>
        }
      >
        {deleteCategory && (categoryTotalsMap.get(deleteCategory.id)?.count || 0) > 0 ? (
          <>
            <p className="confirm-message">
              This category has {categoryTotalsMap.get(deleteCategory.id)?.count} expense(s). Choose what to do with them:
            </p>
            <Field label="Move expenses to another category">
              <Select value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
                <option value="">Delete the expenses instead</option>
                {categories
                  .filter((c) => c.id !== deleteCategory.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </option>
                  ))}
              </Select>
            </Field>
          </>
        ) : (
          <p className="confirm-message">This category has no expenses and can be safely deleted.</p>
        )}
      </Modal>

      <Modal
        open={!!deleteExpense}
        title="Delete expense"
        onClose={() => setDeleteExpense(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteExpense(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={removeExpense}>
              Delete
            </Button>
          </>
        }
      >
        <p className="confirm-message">
          Delete "{deleteExpense?.description || 'this expense'}" of{' '}
          {deleteExpense ? formatMoney(deleteExpense.amount, currency) : ''}?
        </p>
      </Modal>
    </div>
  );
}
