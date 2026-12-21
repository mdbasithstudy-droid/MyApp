import { userSub, docData, monthKey } from '../store.js';
import { monthRange, daysInMonth } from '../lib/dates.js';

const round = (n) => Math.round(n * 100) / 100;

function sortCategories(categories) {
  return categories.sort(
    (a, b) =>
      Number(!!b.is_default) - Number(!!a.is_default) ||
      String(a.created_at).localeCompare(String(b.created_at))
  );
}

export async function getStartingBalance(userId, year, month) {
  const snap = await userSub(userId, 'monthlyFinance').doc(monthKey(year, month)).get();
  if (!snap.exists) return null;
  const data = snap.data();
  return typeof data.starting_balance === 'number' ? data.starting_balance : null;
}

export async function setStartingBalance(userId, year, month, amount) {
  await userSub(userId, 'monthlyFinance')
    .doc(monthKey(year, month))
    .set({ year, month, starting_balance: amount }, { merge: true });
}

export async function getMonthFinanceSummary(userId, year, month) {
  const { start, end } = monthRange(year, month);
  const [catSnap, expSnap, startingBalance] = await Promise.all([
    userSub(userId, 'categories').where('active', '==', true).get(),
    userSub(userId, 'expenses').where('date', '>=', start).where('date', '<=', end).get(),
    getStartingBalance(userId, year, month),
  ]);

  const categories = sortCategories(catSnap.docs.map(docData));
  const expenses = expSnap.docs.map(docData);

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
