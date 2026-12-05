import { useState } from 'react';
import { Plus, Flame } from 'lucide-react';
import { useDayData } from '../hooks/useDayData';
import { formatLong, todayStr } from '../lib/date';
import { Button, Card, ProgressRing } from '../components/ui';
import OccurrenceList from '../components/activity/OccurrenceList';
import ActivityFormModal from '../components/activity/ActivityFormModal';
import DeleteOccurrenceDialog from '../components/activity/DeleteOccurrenceDialog';
import type { Activity, Occurrence } from '../types';

export function motivationFor(score: number | null) {
  if (score === null) return 'Add an activity to begin.';
  if (score >= 90) return 'Excellent discipline!';
  if (score >= 75) return 'Great job! Keep going.';
  if (score >= 50) return "You're making progress.";
  return "Let's improve tomorrow.";
}

export function scoreTone(score: number | null) {
  if (score === null) return 'muted';
  if (score >= 80) return 'green';
  if (score >= 50) return 'yellow';
  return 'red';
}

export default function Home() {
  const date = todayStr();
  const day = useDayData(date);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Occurrence | null>(null);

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
    <div className="home-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Today</p>
          <h1 className="page-title">{formatLong(date)}</h1>
        </div>
        <Button onClick={openAdd} className="hide-mobile">
          <Plus size={18} /> Add Activity
        </Button>
      </header>

      {day.error ? <div className="form-error">{day.error}</div> : null}

      <Card className="discipline-card">
        <div className="discipline-main">
          <ProgressRing value={score} size={188} stroke={14} color={`var(--${scoreTone(score) === 'muted' ? 'brand' : scoreTone(score)})`}>
            <div className="ring-value">
              <span className="ring-number">{score === null ? '—' : `${score}%`}</span>
              <span className="ring-label">Discipline</span>
            </div>
          </ProgressRing>
        </div>
        <div className="discipline-side">
          <div className="discipline-badge">
            <Flame size={16} />
            {day.stats.total === 0 ? 'Nothing scheduled' : `${day.stats.completed} / ${day.stats.total} activities completed`}
          </div>
          <h2 className="discipline-message">{motivationFor(score)}</h2>
          <p className="discipline-sub">
            {day.stats.total === 0
              ? 'You have no activities scheduled for today.'
              : `${day.stats.missed} ${day.stats.missed === 1 ? 'activity' : 'activities'} left for today.`}
          </p>
          <div className="mini-stats">
            <div>
              <span className="mini-stat-value">{day.stats.completed}</span>
              <span className="mini-stat-label">Completed</span>
            </div>
            <div>
              <span className="mini-stat-value">{day.stats.missed}</span>
              <span className="mini-stat-label">Remaining</span>
            </div>
            <div>
              <span className="mini-stat-value">{day.stats.total}</span>
              <span className="mini-stat-label">Scheduled</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="section-header">
        <div>
          <h2 className="section-title">Today's activities</h2>
          <p className="section-subtitle">Check off what you've completed.</p>
        </div>
        <Button variant="soft" size="sm" onClick={openAdd} className="show-mobile">
          <Plus size={16} /> Add
        </Button>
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

      <button className="fab show-mobile" onClick={openAdd} aria-label="Add activity">
        <Plus size={26} />
      </button>

      <ActivityFormModal
        open={formOpen}
        date={date}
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
