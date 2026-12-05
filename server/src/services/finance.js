import db from '../db.js';
import { monthRange, daysInMonth } from '../lib/dates.js';

const round = (n) => Math.round(n * 100) / 100;

export function getStartingBalance(userId, year, month) {
  const row = db
    .prepare('SELECT starting_balance FROM monthly_finance WHERE user_id = ? AND year = ? AND month = ?')
    .get(userId, year, month);
  return row ? row.starting_balance : null;
}

export function setStartingBalance(userId, year, month, amount) {
  const existing = db
    .prepare('SELECT id FROM monthly_finance WHERE user_id = ? AND year = ? AND month = ?')
    .get(userId, year, month);
  if (existing) {
    db.prepare('UPDATE monthly_finance SET starting_balance = ? WHERE id = ?').run(amount, existing.id);
  } else {
    db.prepare(
      'INSERT INTO monthly_finance (id, user_id, year, month, starting_balance) VALUES (?, ?, ?, ?, ?)'
    ).run(crypto.randomUUID(), userId, year, month, amount);
  }
}

export function getMonthFinanceSummary(userId, year, month) {
  const { start, end } = monthRange(year, month);
  const categories = db
    .prepare('SELECT * FROM expense_categories WHERE user_id = ? AND active = 1 ORDER BY is_default DESC, created_at ASC')
    .all(userId);
  const expenses = db
    .prepare('SELECT * FROM expenses WHERE user_id = ? AND date >= ? AND date <= ? ORDER BY date DESC, created_at DESC')
    .all(userId, start, end);

  const startingBalance = getStartingBalance(userId, year, month);
  const starting = startingBalance ?? 0;

  let totalSpent = 0;
  const byCategory = new Map();
  const byDay = new Map();
  let largestExpense = null;

  for (const e of expenses) {
    totalSpent += e.amount;
    byCategory.set(e.category_id, (byCategory.get(e.category_id) || 0) + e.amount);
    byDay.set(e.date, (byDay.get(e.date) || 0) + e.amount);
    if (!largestExpense || e.amount > largestExpense.amount) {
      largestExpense = { id: e.id, amount: e.amount, description: e.description, date: e.date };
    }
  }

  const categoryTotals = categories.map((c) => {
    const amount = byCategory.get(c.id) || 0;
    return {
      categoryId: c.id,
      name: c.name,
      icon: c.icon,
      amount: round(amount),
      percentage: totalSpent ? round((amount / totalSpent) * 100) : 0,
      count: expenses.filter((e) => e.category_id === c.id).length,
    };
  });

  const remaining = starting - totalSpent;
  const savings = remaining;
  const savingsPercentage = starting > 0 ? round((remaining / starting) * 100) : null;

  const dayEntries = [...byDay.entries()].map(([date, amount]) => ({ date, amount: round(amount) }));
  let highestDay = null;
  let lowestDay = null;
  for (const d of dayEntries) {
    if (!highestDay || d.amount > highestDay.amount) highestDay = d;
    if (!lowestDay || d.amount < lowestDay.amount) lowestDay = d;
  }

  const highestCategory = categoryTotals.reduce(
    (best, c) => (c.amount > (best?.amount || 0) ? c : best),
    null
  );

  return {
    year,
    month,
    daysInMonth: daysInMonth(year, month),
    hasStartingBalance: startingBalance !== null,
    startingBalance: round(starting),
    totalSpent: round(totalSpent),
    remaining: round(remaining),
    savings: round(savings),
    savingsPercentage,
    expenseCount: expenses.length,
    categoryTotals,
    analytics: {
      highestCategory: highestCategory && highestCategory.amount > 0 ? highestCategory : null,
      largestExpense,
      averageDailySpending: dayEntries.length ? round(totalSpent / dayEntries.length) : 0,
      spendingDays: dayEntries.length,
      lowestSpendingDay: lowestDay,
      highestSpendingDay: highestDay,
    },
  };
}
