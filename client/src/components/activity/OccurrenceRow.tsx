import { Check, Pencil, Trash2 } from 'lucide-react';
import type { Occurrence } from '../../types';
import { formatTime12 } from '../../lib/date';
import { Badge } from '../ui';

interface Props {
  occurrence: Occurrence;
  onToggle: (occ: Occurrence, completed: boolean) => void;
  onStatus: (occ: Occurrence, status: 'present' | 'absent' | null) => void;
  onEdit: (occ: Occurrence) => void;
  onDelete: (occ: Occurrence) => void;
  index: number;
}

export default function OccurrenceRow({ occurrence, onToggle, onStatus, onEdit, onDelete, index }: Props) {
  const isAttendance = occurrence.activityType === 'attendance';
  return (
    <div
      className={`occ-row ${occurrence.completed ? 'is-complete' : ''}`}
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
    >
      {isAttendance ? (
        <div className="attendance-controls">
          <button
            type="button"
            className={`att-btn present ${occurrence.status === 'present' ? 'active' : ''}`}
            onClick={() => onStatus(occurrence, occurrence.status === 'present' ? null : 'present')}
            aria-label="Mark present"
          >
            Present
          </button>
          <button
            type="button"
            className={`att-btn absent ${occurrence.status === 'absent' ? 'active' : ''}`}
            onClick={() => onStatus(occurrence, occurrence.status === 'absent' ? null : 'absent')}
            aria-label="Mark absent"
          >
            Absent
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={`occ-check ${occurrence.completed ? 'checked' : ''}`}
          onClick={() => onToggle(occurrence, !occurrence.completed)}
          aria-pressed={occurrence.completed}
          aria-label={occurrence.completed ? `Mark ${occurrence.title} incomplete` : `Mark ${occurrence.title} complete`}
        >
          {occurrence.completed ? <Check size={16} strokeWidth={3} /> : null}
        </button>
      )}

      <div className="occ-info">
        <div className="occ-top">
          <span className="occ-time">{formatTime12(occurrence.time)}</span>
          <span className="occ-title">{occurrence.title}</span>
        </div>
        <div className="occ-meta">
          <Badge tone="brand">{occurrence.category}</Badge>
          {isAttendance ? <Badge tone="neutral">Attendance</Badge> : null}
          {occurrence.description ? <span className="occ-desc">{occurrence.description}</span> : null}
        </div>
      </div>

      <div className="occ-actions">
        <button className="icon-btn" onClick={() => onEdit(occurrence)} aria-label="Edit activity">
          <Pencil size={16} />
        </button>
        <button className="icon-btn danger" onClick={() => onDelete(occurrence)} aria-label="Delete activity">
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}
