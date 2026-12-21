import type {
  Activity,
  Category,
  DayStat,
  DaySummary,
  Expense,
  FinanceSummary,
  MonthStats,
  Occurrence,
  User,
} from '../types';

const TOKEN_KEY = 'moneypline_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { ...(options.headers as Record<string, string>) };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...options, headers });
  } catch {
    throw new ApiError('Unable to reach the server. Please check your connection.');
  }

  let data: any = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    if (res.status === 401) setToken(null);
    throw new ApiError(data?.error || 'Something went wrong. Please try again.');
  }
  return data as T;
}

export interface ActivityInput {
  title: string;
  description?: string;
  time: string;
  activityType: 'normal' | 'attendance';
  category: string;
  recurrenceType: 'none' | 'daily' | 'weekdays' | 'weekends' | 'custom';
  recurrenceDays?: number[];
  startDate: string;
  endDate?: string | null;
  reminderEnabled?: boolean;
  reminderMinutesBefore?: number;
}

export const api = {
  // Auth
  register: (body: { name: string; email: string; password: string; confirmPassword: string }) =>
    request<{ requiresVerification: boolean; email: string; message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  verifyOtp: (body: { email: string; otp: string }) =>
    request<{ token: string; user: User }>('/auth/verify-otp', { method: 'POST', body: JSON.stringify(body) }),
  resendOtp: (body: { email: string }) =>
    request<{ requiresVerification: boolean; email: string; message: string }>('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request<{ user: User }>('/auth/me'),
  updateProfile: (body: { name: string; email: string }) =>
    request<{ user: User }>('/auth/profile', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ success: boolean }>('/auth/password', { method: 'PUT', body: JSON.stringify(body) }),
  deleteAccount: () => request<{ success: boolean }>('/auth/account', { method: 'DELETE' }),

  // Activities
  listActivities: () => request<{ activities: Activity[] }>('/activities'),
  createActivity: (body: ActivityInput) =>
    request<{ activity: Activity }>('/activities', { method: 'POST', body: JSON.stringify(body) }),
  updateActivity: (id: string, body: ActivityInput) =>
    request<{ activity: Activity }>(`/activities/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteActivity: (id: string) => request<{ success: boolean }>(`/activities/${id}`, { method: 'DELETE' }),
  skipOccurrence: (id: string, date: string) =>
    request<{ success: boolean }>(`/activities/${id}/skip`, { method: 'POST', body: JSON.stringify({ date }) }),

  // Occurrences
  getOccurrences: (date: string) =>
    request<{ date: string; occurrences: Occurrence[] }>(`/occurrences?date=${date}`),
  getRangeSummary: (start: string, end: string) =>
    request<{ summary: DaySummary[] }>(`/occurrences/range?start=${start}&end=${end}`),
  setOccurrence: (body: {
    activityId: string;
    date: string;
    completed?: boolean;
    status?: 'present' | 'absent' | null;
    notes?: string;
  }) => request<{ occurrence: Occurrence }>('/occurrences', { method: 'PATCH', body: JSON.stringify(body) }),

  // Categories
  listCategories: () => request<{ categories: Category[]; maxCategories: number }>('/categories'),
  createCategory: (body: { name: string; icon?: string }) =>
    request<{ category: Category }>('/categories', { method: 'POST', body: JSON.stringify(body) }),
  updateCategory: (id: string, body: { name: string; icon?: string }) =>
    request<{ category: Category }>(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCategory: (id: string, body: { reassignTo?: string; deleteExpenses?: boolean }) =>
    request<{ success: boolean }>(`/categories/${id}`, { method: 'DELETE', body: JSON.stringify(body) }),

  // Expenses
  listExpenses: (month: string) => request<{ expenses: Expense[] }>(`/expenses?month=${month}`),
  createExpense: (body: {
    categoryId: string;
    amount: number;
    description?: string;
    date: string;
    notes?: string;
  }) => request<{ expense: Expense }>('/expenses', { method: 'POST', body: JSON.stringify(body) }),
  updateExpense: (
    id: string,
    body: { categoryId: string; amount: number; description?: string; date: string; notes?: string }
  ) => request<{ expense: Expense }>(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteExpense: (id: string) => request<{ success: boolean }>(`/expenses/${id}`, { method: 'DELETE' }),
  financeSummary: (month: string) =>
    request<{ summary: FinanceSummary }>(`/expenses/summary?month=${month}`),

  // Finance
  getStartingBalance: (year: number, month: number) =>
    request<{ startingBalance: number | null }>(`/finance?year=${year}&month=${month}`),
  setStartingBalance: (year: number, month: number, startingBalance: number) =>
    request<{ summary: FinanceSummary }>('/finance', {
      method: 'PUT',
      body: JSON.stringify({ year, month, startingBalance }),
    }),
  listFinanceMonths: () => request<{ months: string[] }>('/finance/months'),

  // Stats
  dayStats: (date: string) => request<{ stats: DayStat }>(`/stats/day?date=${date}`),
  monthStats: (year: number, month: number) =>
    request<{ stats: MonthStats }>(`/stats/month?year=${year}&month=${month}`),
  combined: (year: number, month: number) =>
    request<{ discipline: MonthStats; finance: FinanceSummary }>(
      `/stats/combined?year=${year}&month=${month}`
    ),

  // Settings
  getSettings: () =>
    request<{
      settings: {
        theme: string;
        currency: string;
        notificationsEnabled: boolean;
        defaultReminderMinutes: number;
        weekStart: number;
      };
    }>('/settings'),
  updateSettings: (body: Partial<{
    theme: string;
    currency: string;
    notificationsEnabled: boolean;
    defaultReminderMinutes: number;
    weekStart: number;
  }>) => request<{ success: boolean }>('/settings', { method: 'PUT', body: JSON.stringify(body) }),
  exportData: () => request<Record<string, unknown>>('/settings/export'),
};
