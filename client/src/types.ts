export type ThemeMode = 'system' | 'light' | 'dark';

export interface UserSettings {
  theme: ThemeMode;
  currency: string;
  notificationsEnabled: boolean;
  defaultReminderMinutes: number;
  weekStart: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string;
  settings: UserSettings | null;
}

export type ActivityType = 'normal' | 'attendance';
export type RecurrenceType = 'none' | 'daily' | 'weekdays' | 'weekends' | 'custom';

export interface Activity {
  id: string;
  title: string;
  description: string;
  time: string;
  activity_type: ActivityType;
  category: string;
  recurrence_type: RecurrenceType;
  recurrence_days: number[];
  start_date: string;
  end_date: string | null;
  reminder_enabled: boolean;
  reminder_minutes_before: number;
  active: boolean;
  recurrence_label: string;
}

export interface Occurrence {
  activityId: string;
  date: string;
  title: string;
  description: string;
  time: string;
  activityType: ActivityType;
  category: string;
  recurrence: RecurrenceType;
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  completed: boolean;
  status: 'present' | 'absent' | null;
  notes: string;
  completedAt: string | null;
}

export interface DaySummary {
  date: string;
  total: number;
  completed: number;
  hasActivities: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  is_default: number;
  active: number;
  created_at: string;
}

export interface Expense {
  id: string;
  category_id: string;
  amount: number;
  description: string;
  date: string;
  notes: string;
  category_name?: string;
  category_icon?: string;
}

export interface CategoryTotal {
  categoryId: string;
  name: string;
  icon: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface FinanceSummary {
  year: number;
  month: number;
  daysInMonth: number;
  hasStartingBalance: boolean;
  startingBalance: number;
  totalSpent: number;
  remaining: number;
  savings: number;
  savingsPercentage: number | null;
  expenseCount: number;
  categoryTotals: CategoryTotal[];
  analytics: {
    highestCategory: CategoryTotal | null;
    largestExpense: { id: string; amount: number; description: string; date: string } | null;
    averageDailySpending: number;
    spendingDays: number;
    lowestSpendingDay: { date: string; amount: number } | null;
    highestSpendingDay: { date: string; amount: number } | null;
  };
}

export interface DailyStat {
  date: string;
  total: number;
  completed: number;
  hasActivities: boolean;
  score: number | null;
  color: 'green' | 'yellow' | 'red' | 'grey';
}

export interface WeeklyStat {
  weekStart: string;
  totalScheduled: number;
  totalCompleted: number;
  missed: number;
  avgDiscipline: number | null;
  bestDay: { date: string; score: number } | null;
  worstDay: { date: string; score: number } | null;
}

export interface AttendanceActivityStat {
  activityId: string;
  title: string;
  scheduledDays: number;
  present: number;
  absent: number;
  percentage: number | null;
}

export interface MonthStats {
  year: number;
  month: number;
  daysInMonth: number;
  totalScheduled: number;
  totalCompleted: number;
  totalMissed: number;
  completionPercentage: number | null;
  disciplineScore: number | null;
  daily: DailyStat[];
  weekly: WeeklyStat[];
  attendance: {
    present: number;
    absent: number;
    percentage: number | null;
    perActivity: AttendanceActivityStat[];
  };
}

export interface DayStat {
  date: string;
  total: number;
  completed: number;
  missed: number;
  score: number | null;
}
