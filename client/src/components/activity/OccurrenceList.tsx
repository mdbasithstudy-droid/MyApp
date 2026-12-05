import type { ReactNode } from 'react';
import { CalendarPlus } from 'lucide-react';
import type { Occurrence } from '../../types';
import OccurrenceRow from './OccurrenceRow';
import { EmptyState, Spinner } from '../ui';

interface Props {
  occurrences: Occurrence[];
  loading: boolean;
  onToggle: (occ: Occurrence, completed: boolean) => void;
  onStatus: (occ: Occurrence, status: 'present' | 'absent' | null) => void;
  onEdit: (occ: Occurrence) => void;
  onDelete: (occ: Occurrence) => void;
  onAdd: () => void;
  addLabel?: string;
  emptyAction?: ReactNode;
}

export default function OccurrenceList({
  occurrences,
  loading,
  onToggle,
  onStatus,
  onEdit,
  onDelete,
  onAdd,
  addLabel = 'Add Activity',
  emptyAction,
}: Props) {
  if (loading) return <Spinner label="Loading activities…" />;

  if (occurrences.length === 0) {
    return (
      <EmptyState
        icon={<CalendarPlus size={26} />}
        title="No activities scheduled"
        message="You don't have any activities scheduled for this day. Add one to start building your routine."
        action={
          emptyAction || (
            <button className="btn btn-primary btn-md" onClick={onAdd}>
              + {addLabel}
            </button>
          )
        }
      />
    );
  }

  return (
    <div className="occ-list">
      {occurrences.map((occ, i) => (
        <OccurrenceRow
          key={`${occ.activityId}-${occ.date}`}
          occurrence={occ}
          index={i}
          onToggle={onToggle}
          onStatus={onStatus}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
