import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { api } from '../api/client';
import type { DaySummary, Activity, Occurrence } from '../types';
import { useDayData } from '../hooks/useDayData';
import {
  calendarMatrix,
  daysInMonth,
  formatLong,
  formatMonthYear,
  pad,
  todayStr,
  weekdayHeaders,
} from '../lib/date';
import { Button, Card, Spinner } from '../components/ui';
import OccurrenceList from '../components/activity/OccurrenceList';
import ActivityFormModal from '../components/activity/ActivityFormModal';
import DeleteOccurrenceDialog from '../components/activity/DeleteOccurrenceDialog';
import { motivationFor } from './Home';

const LEGEND = [
  { tone: 'green', label: 'Excellent' },
  { tone: 'yellow', label: 'Partial' },
  { tone: 'red', label: 'Poor' },
  { tone: 'grey', label: 'None' },
];

function toneFor(summary?: DaySummary): 'green' | 'yellow' | 'red' | 'grey' {
  if (!summary || summary.total === 0) return 'grey';
  const pct = (summary.completed / summary.total) * 100;
  if (pct >= 80) return 'green';
  if (pct >= 50) return 'yellow';
  return 'red';
}

export default function CalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selected, setSelected] = useState(todayStr());
  const [summary, setSummary] = useState<DaySummary[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(true);

  const day = useDayData(selected);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Occurrence | null>(null);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const start = `${year}-${pad(month)}-01`;
      const end = `${year}-${pad(month)}-${pad(daysInMonth(year, month))}`;
      const res = await api.getRangeSummary(start, end);
      setSummary(res.summary);
    } catch {
      setSummary([]);
    } finally {
      setSummaryLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // Refresh the calendar heatmap whenever the selected day's data changes.
  useEffect(() => {
    if (!day.loading) loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.occurrences]);

  const summaryMap = useMemo(() => new Map(summary.map((s) => [s.date, s])), [summary]);
  const cells = useMemo(() => calendarMatrix(year, month, 1), [year, month]);
  const headers = weekdayHeaders(1);
  const today = todayStr();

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
    setSelected(`${y}-${pad(m)}-01`);
  };

  const goToday = () => {
    setYear(now.getFullYear());
    setMonth(now.getMonth() + 1);
    setSelected(todayStr());
  };

  const score = day.stats.total ? Math.round((day.stats.completed / day.stats.total) * 100) : null;
  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (occ: Occurrence) => {
    setEditing(day.activityFor(occ.activityId));
    setFormOpen(true);
  };
  const deleteIsRecurring = !!deleteTarget && day.activityFor(deleteTarget.activityId)?.recurrence_type !== 'none';

  return (
    <div className="calendar-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Calendar</p>
          <h1 className="page-title">Your month at a glance</h1>
        </div>
        <Button variant="soft" onClick={goToday}>
          Today
        </Button>
      </header>

      <div className="calendar-layout">
        <Card className="calendar-card">
          <div className="calendar-toolbar">
            <button className="icon-btn" onClick={() => goMonth(-1)} aria-label="Previous month">
              <ChevronLeft size={20} />
            </button>
            <h2 className="calendar-month">{formatMonthYear(year, month)}</h2>
            <button className="icon-btn" onClick={() => goMonth(1)} aria-label="Next month">
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="calendar-grid">
            {headers.map((h) => (
              <div key={h} className="calendar-weekday">
                {h}
              </div>
            ))}
            {cells.map((cell) => {
              const s = summaryMap.get(cell.date);
              const tone = cell.inMonth ? toneFor(s) : 'grey';
              const isToday = cell.date === today;
              const isSelected = cell.date === selected;
              const dayNum = Number(cell.date.split('-')[2]);
              return (
                <button
                  key={cell.date}
                  className={`cal-day ${cell.inMonth ? '' : 'out'} ${isToday ? 'today' : ''} ${
                    isSelected ? 'selected' : ''
                  }`}
                  onClick={() => setSelected(cell.date)}
                  aria-label={`${formatLong(cell.date)}${
                    s && s.total ? `, ${s.completed} of ${s.total} completed` : ', no activities'
                  }`}
                  aria-pressed={isSelected}
                >
                  <span className="cal-day-num">{dayNum}</span>
                  <span className={`cal-indicator cal-indicator--${tone}`} aria-hidden>
                    {tone === 'green' ? '✓' : tone === 'yellow' ? '◐' : tone === 'red' ? '✕' : '•'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="calendar-legend">
            {LEGEND.map((l) => (
              <span key={l.tone} className="legend-item">
                <span className={`cal-indicator cal-indicator--${l.tone}`} aria-hidden>
                  {l.tone === 'green' ? '✓' : l.tone === 'yellow' ? '◐' : l.tone === 'red' ? '✕' : '•'}
                </span>
                {l.label}
              </span>
            ))}
          </div>
        </Card>

        <Card className="day-panel">
          <div className="day-panel-head">
            <div>
              <p className="eyebrow">{selected === today ? 'Today' : 'Selected day'}</p>
              <h2 className="day-panel-date">{formatLong(selected)}</h2>
            </div>
            {summaryLoading ? <Spinner /> : null}
          </div>

          {day.loading ? (
            <Spinner label="Loading activities…" />
          ) : (
            <>
              <div className="day-summary-row">
                <div className="day-summary-score">
                  <span className="day-summary-number">{day.stats.completed} / {day.stats.total}</span>
                  <span className="day-summary-label">completed</span>
                </div>
                <div className="day-summary-divider" />
                <div className="day-summary-score">
                  <span className={`day-summary-number tone-${score === null ? 'muted' : score >= 80 ? 'green' : score >= 50 ? 'yellow' : 'red'}`}>
                    {score === null ? '—' : `${score}%`}
                  </span>
                  <span className="day-summary-label">discipline</span>
                </div>
                <div className="day-summary-message">{motivationFor(score)}</div>
              </div>

              <OccurrenceList
                occurrences={day.occurrences}
                loading={day.loading}
                onToggle={day.toggle}
                onStatus={day.setStatus}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
                onAdd={openAdd}
              />

              <Button className="add-activity-btn" onClick={openAdd}>
                <Plus size={18} /> Add Activity
              </Button>
            </>
          )}
        </Card>
      </div>

      <div className="calendar-footnote">
        <CalendarDays size={15} /> Select any date to view and check off its activities.
      </div>

      <ActivityFormModal
        open={formOpen}
        date={selected}
        activity={editing}
        onClose={() => setFormOpen(false)}
        onSaved={day.refresh}
      />

      <DeleteOccurrenceDialog
        occurrence={deleteTarget}
        isRecurring={deleteIsRecurring}
        onClose={() => setDeleteTarget(null)}
        onDeleteOccurrence={() => {
          if (deleteTarget) day.skipOccurrence(deleteTarget.activityId, deleteTarget.date);
          setDeleteTarget(null);
        }}
        onDeleteAll={() => {
          if (deleteTarget) day.deleteEntireActivity(deleteTarget.activityId);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
