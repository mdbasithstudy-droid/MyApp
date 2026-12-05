import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Category, Expense } from '../../types';
import { Button, Field, Input, Modal, Select, Textarea } from '../ui';
import { currencySymbol, todayStr } from '../../lib/date';
import { useToast } from '../../context/ToastContext';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  categories: Category[];
  defaultCategoryId?: string;
  defaultDate?: string;
  expense?: Expense | null;
  currency: string;
}

export default function ExpenseFormModal({
  open,
  onClose,
  onSaved,
  categories,
  defaultCategoryId,
  defaultDate,
  expense,
  currency,
}: Props) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(defaultCategoryId || categories[0]?.id || '');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(defaultDate || todayStr());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const editing = !!expense;

  useEffect(() => {
    if (!open) return;
    setError('');
    if (expense) {
      setAmount(String(expense.amount));
      setCategoryId(expense.category_id);
      setDescription(expense.description);
      setDate(expense.date);
      setNotes(expense.notes);
    } else {
      setAmount('');
      setCategoryId(defaultCategoryId || categories[0]?.id || '');
      setDescription('');
      setDate(defaultDate || todayStr());
      setNotes('');
    }
  }, [open, expense, defaultCategoryId, defaultDate, categories]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return setError('Amount must be greater than 0.');
    if (!categoryId) return setError('Please choose a category.');
    if (!date) return setError('Please choose a valid date.');

    const payload = { categoryId, amount: value, description: description.trim(), date, notes: notes.trim() };
    setBusy(true);
    try {
      if (editing && expense) await api.updateExpense(expense.id, payload);
      else await api.createExpense(payload);
      showToast(editing ? 'Expense updated.' : 'Expense added.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your expense. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit expense' : 'Add expense'}
      subtitle="Record what you spent and where."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="expense-form" type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Add expense'}
          </Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={submit} className="form-grid" noValidate>
        <Field label="Amount">
          <div className="amount-input">
            <span className="amount-prefix">{currencySymbol(currency)}</span>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </Field>
        <div className="field-row">
          <Field label="Category">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Description">
          <Input
            placeholder="e.g. Lunch, Bus fare, Notebook"
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label="Notes" hint="Optional">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error ? <div className="form-error">{error}</div> : null}
      </form>
    </Modal>
  );
}
