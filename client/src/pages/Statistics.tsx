import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Award, TrendingUp, CalendarCheck, Wallet } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { DayStat, FinanceSummary, MonthStats } from '../types';
import { Card, EmptyState, Spinner } from '../components/ui';
import {
  calendarMatrix,
  formatMedium,
  formatMoney,
  formatMonthYear,
  formatShort,
  pad,
  todayStr,
  weekdayHeaders,
} from '../lib/date';

function barColor(score: number | null) {
  if (score === null) return 'var(--border-strong)';
  if (score >= 80) return 'var(--green)';
  if (score >= 50) return 'var(--yellow)';
  return 'var(--red)';
}

export default function Statistics() {
  const { user } = useAuth();
  const currency = user?.settings?.currency || 'INR';
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [stats, setStats] = useState<MonthStats | null>(null);
  const [finance, setFinance] = useState<FinanceSummary | null>(null);
  const [todayStat, setTodayStat] = useState<DayStat | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [combined, day] = await Promise.all([
        api.combined(year, month),
        api.dayStats(todayStr()),
      ]);
      setStats(combined.discipline);
      setFinance(combined.finance);
      setTodayStat(day.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load statistics.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    load();
  }, [load]);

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

  const chartData = useMemo(
    () =>
      (stats?.daily || []).map((d) => ({
        day: String(Number(d.date.split('-')[2])),
        score: d.score ?? 0,
        color: barColor(d.score),
        has: d.hasActivities,
      })),
    [stats]
  );

  const matrix = useMemo(() => calendarMatrix(year, month, 1), [year, month]);
  const dailyMap = useMemo(() => new Map((stats?.daily || []).map((d) => [d.date, d])), [stats]);
  const headers = weekdayHeaders(1);

  const bestWeek = useMemo(() => {
    if (!stats?.weekly.length) return null;
    return stats.weekly.reduce((best, w) =>
      (w.avgDiscipline ?? -1) > (best.avgDiscipline ?? -1) ? w : best
    );
  }, [stats]);

  const hasAnyActivity = (stats?.totalScheduled || 0) > 0 || (todayStat?.total || 0) > 0;

  return (
    <div className="stats-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Statistics</p>
          <h1 className="page-title">Your progress</h1>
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

      {loading && !stats ? (
        <Spinner label="Crunching your numbers…" />
      ) : !hasAnyActivity ? (
        <EmptyState
          icon={<TrendingUp size={26} />}
          title="No statistics yet"
          message="Complete some activities to start building your statistics."
        />
      ) : (
        <>
          <div className="overview-grid">
            <Card className="overview-card brand">
              <CalendarCheck size={20} />
              <span className="overview-label">Monthly discipline</span>
              <span className="overview-value">
                {stats?.disciplineScore === null || stats?.disciplineScore === undefined ? '—' : `${stats.disciplineScore}%`}
              </span>
              <span className="overview-sub">
                {stats?.totalCompleted ?? 0} / {stats?.totalScheduled ?? 0} completed
              </span>
            </Card>
            <Card className="overview-card">
              <Award size={20} />
              <span className="overview-label">Today's discipline</span>
              <span className="overview-value">
                {todayStat?.score === null || todayStat?.score === undefined ? '—' : `${todayStat.score}%`}
              </span>
              <span className="overview-sub">
                {todayStat?.completed ?? 0} of {todayStat?.total ?? 0} completed
              </span>
            </Card>
            <Card className="overview-card">
              <TrendingUp size={20} />
              <span className="overview-label">Attendance</span>
              <span className="overview-value">
                {stats?.attendance.percentage === null || stats?.attendance.percentage === undefined
                  ? '—'
                  : `${stats.attendance.percentage}%`}
              </span>
              <span className="overview-sub">
                {stats?.attendance.present ?? 0} present • {stats?.attendance.absent ?? 0} absent
              </span>
            </Card>
            <Card className="overview-card">
              <Wallet size={20} />
              <span className="overview-label">Savings rate</span>
              <span className="overview-value">
                {finance?.savingsPercentage === null || finance?.savingsPercentage === undefined
                  ? '—'
                  : `${finance.savingsPercentage}%`}
              </span>
              <span className="overview-sub">
                {formatMoney(finance?.remaining ?? 0, currency)} remaining
              </span>
            </Card>
          </div>

          <Card className="stats-chart-card">
            <div className="section-header">
              <div>
                <h2 className="section-title">Daily discipline</h2>
                <p className="section-subtitle">Each bar is a day in {formatMonthYear(year, month)}.</p>
              </div>
            </div>
            <div className="bar-chart">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={11} stroke="var(--text-muted)" />
                  <YAxis domain={[0, 100]} tickLine={false} axisLine={false} fontSize={11} stroke="var(--text-muted)" />
                  <Tooltip
                    cursor={{ fill: 'var(--surface-2)' }}
                    formatter={(v: number) => [`${v}%`, 'Discipline']}
                    labelFormatter={(l) => `Day ${l}`}
                    contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)' }}
                  />
                  <Bar dataKey="score" radius={[5, 5, 0, 0]}>
                    {chartData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="stats-two-col">
            <Card className="heatmap-card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Monthly heatmap</h2>
                  <p className="section-subtitle">Your daily performance this month.</p>
                </div>
              </div>
              <div className="heatmap-grid">
                {headers.map((h) => (
                  <div key={h} className="heatmap-weekday">{h}</div>
                ))}
                {matrix.map((cell) => {
                  const d = dailyMap.get(cell.date);
                  const inMonth = cell.inMonth;
                  const score = d?.score ?? null;
                  return (
                    <div
                      key={cell.date}
                      className={`heatmap-cell ${inMonth ? '' : 'out'} ${
                        inMonth && d?.hasActivities ? (score! >= 80 ? 'good' : score! >= 50 ? 'mid' : 'bad') : 'none'
                      } ${cell.date === todayStr() ? 'today' : ''}`}
                      title={inMonth ? `${formatMedium(cell.date)} — ${d?.hasActivities ? `${score}%` : 'No activities'}` : ''}
                    >
                      <span>{Number(cell.date.split('-')[2])}</span>
                    </div>
                  );
                })}
              </div>
              <div className="heatmap-legend">
                <span><i className="heat-dot good" /> Excellent</span>
                <span><i className="heat-dot mid" /> Partial</span>
                <span><i className="heat-dot bad" /> Poor</span>
                <span><i className="heat-dot none" /> None</span>
              </div>
            </Card>

            <Card className="weekly-card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Weekly breakdown</h2>
                  <p className="section-subtitle">Average discipline per week.</p>
                </div>
              </div>
              {stats?.weekly.length ? (
                <ul className="weekly-list">
                  {stats.weekly.map((w) => (
                    <li key={w.weekStart} className="weekly-row">
                      <div className="weekly-week">
                        <span className="weekly-label">Week of {formatShort(w.weekStart)}</span>
                        <span className="weekly-days">{w.totalCompleted}/{w.totalScheduled} completed</span>
                      </div>
                      <div className="weekly-bar">
                        <div
                          className={`weekly-fill ${(w.avgDiscipline ?? 0) >= 80 ? 'good' : (w.avgDiscipline ?? 0) >= 50 ? 'mid' : 'bad'}`}
                          style={{ width: `${Math.max(w.avgDiscipline ?? 0, 3)}%` }}
                        />
                      </div>
                      <span className="weekly-score">{w.avgDiscipline === null ? '—' : `${w.avgDiscipline}%`}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No weekly data yet.</p>
              )}
              <div className="weekly-extras">
                <div>
                  <span className="weekly-extra-label">Best week</span>
                  <strong>{bestWeek ? `${bestWeek.avgDiscipline ?? 0}%` : '—'}</strong>
                </div>
                <div>
                  <span className="weekly-extra-label">Activities missed</span>
                  <strong>{stats?.totalMissed ?? 0}</strong>
                </div>
                <div>
                  <span className="weekly-extra-label">Completion</span>
                  <strong>{stats?.completionPercentage === null || stats?.completionPercentage === undefined ? '—' : `${stats.completionPercentage}%`}</strong>
                </div>
              </div>
            </Card>
          </div>

          <Card className="attendance-card">
            <div className="section-header">
              <div>
                <h2 className="section-title">Attendance</h2>
                <p className="section-subtitle">Only attendance-type activities are counted here.</p>
              </div>
            </div>
            {stats?.attendance.perActivity.length ? (
              <div className="attendance-list">
                {stats.attendance.perActivity.map((a) => (
                  <div key={a.activityId} className="attendance-row">
                    <div className="attendance-info">
                      <span className="attendance-title">{a.title}</span>
                      <span className="attendance-sub">
                        {a.scheduledDays} scheduled • {a.present} present • {a.absent} absent
                      </span>
                    </div>
                    <div className="attendance-bar">
                      <div className="attendance-fill" style={{ width: `${a.percentage ?? 0}%` }} />
                    </div>
                    <span className="attendance-pct">{a.percentage === null ? '—' : `${a.percentage}%`}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">
                No attendance activities yet. Mark an activity as "Attendance activity" when creating it to track
                attendance.
              </p>
            )}
          </Card>

          <Card className="combined-card">
            <div className="section-header">
              <div>
                <h2 className="section-title">{formatMonthYear(year, month)} summary</h2>
                <p className="section-subtitle">Your personal monthly report.</p>
              </div>
            </div>
            <div className="combined-grid">
              <div className="combined-block">
                <h3>Discipline</h3>
                <div className="combined-value">{stats?.disciplineScore === null ? '—' : `${stats?.disciplineScore}%`}</div>
                <div className="combined-sub">
                  {stats?.totalCompleted ?? 0} / {stats?.totalScheduled ?? 0} activities
                </div>
                <div className="combined-sub">Attendance: {stats?.attendance.percentage === null ? '—' : `${stats?.attendance.percentage}%`}</div>
              </div>
              <div className="combined-divider" />
              <div className="combined-block">
                <h3>Money</h3>
                <div className="combined-finance-row"><span>Starting</span><strong>{formatMoney(finance?.startingBalance ?? 0, currency)}</strong></div>
                <div className="combined-finance-row"><span>Spent</span><strong>{formatMoney(finance?.totalSpent ?? 0, currency)}</strong></div>
                <div className="combined-finance-row"><span>Saved</span><strong>{formatMoney(finance?.savings ?? 0, currency)}</strong></div>
                <div className="combined-finance-row"><span>Savings rate</span><strong>{finance?.savingsPercentage === null ? '—' : `${finance?.savingsPercentage}%`}</strong></div>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
