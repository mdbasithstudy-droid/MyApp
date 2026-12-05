import type { Occurrence } from '../../types';
import { Button, Modal } from '../ui';

interface Props {
  occurrence: Occurrence | null;
  isRecurring: boolean;
  onClose: () => void;
  onDeleteOccurrence: () => void;
  onDeleteAll: () => void;
}

export default function DeleteOccurrenceDialog({
  occurrence,
  isRecurring,
  onClose,
  onDeleteOccurrence,
  onDeleteAll,
}: Props) {
  return (
    <Modal
      open={!!occurrence}
      title={isRecurring ? 'Delete recurring activity' : 'Delete activity'}
      subtitle={occurrence ? `${occurrence.title} • ${occurrence.date}` : undefined}
      onClose={onClose}
      footer={
        isRecurring ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="soft" onClick={onDeleteOccurrence}>
              This occurrence only
            </Button>
            <Button variant="danger" onClick={onDeleteAll}>
              Entire activity
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" onClick={onDeleteAll}>
              Delete activity
            </Button>
          </>
        )
      }
    >
      <p className="confirm-message">
        {isRecurring
          ? 'This is a recurring activity. Do you want to remove only this occurrence, or delete the entire recurring activity and its history?'
          : 'This activity and its completion history will be permanently deleted.'}
      </p>
    </Modal>
  );
}
