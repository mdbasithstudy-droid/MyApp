import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Category } from '../../types';
import { Button, Field, Input, Modal } from '../ui';
import { useToast } from '../../context/ToastContext';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  category?: Category | null;
}

const ICONS = ['🍔', '📚', '🎉', '🧾', '🚌', '🏠', '💊', '🎁', '☕', '🛒', '💰', '✈️'];

export default function CategoryFormModal({ open, onClose, onSaved, category }: Props) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('💸');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const editing = !!category;

  useEffect(() => {
    if (!open) return;
    setError('');
    setName(category?.name || '');
    setIcon(category?.icon || '💸');
  }, [open, category]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Category name cannot be empty.');
    setBusy(true);
    try {
      if (editing && category) await api.updateCategory(category.id, { name: name.trim(), icon });
      else await api.createCategory({ name: name.trim(), icon });
      showToast(editing ? 'Category updated.' : 'Category added.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Rename category' : 'Add category'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="category-form" type="submit" loading={busy}>
            {editing ? 'Save' : 'Add category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={submit} className="form-grid" noValidate>
        <Field label="Category name">
          <Input value={name} maxLength={30} placeholder="e.g. Transport" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Icon">
          <div className="icon-picker">
            {ICONS.map((i) => (
              <button
                type="button"
                key={i}
                className={`icon-pick ${icon === i ? 'active' : ''}`}
                onClick={() => setIcon(i)}
              >
                {i}
              </button>
            ))}
          </div>
        </Field>
        {error ? <div className="form-error">{error}</div> : null}
      </form>
    </Modal>
  );
}
