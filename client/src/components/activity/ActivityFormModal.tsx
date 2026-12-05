import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Activity, ActivityType, RecurrenceType } from '../../types';
import { Button, Field, Input, Modal, Select, Textarea } from '../ui';
import { WEEKDAY_SHORT } from '../../lib/date';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const CATEGORY_SUGGESTIONS = ['Health', 'Prayer', 'Education', 'Work', 'Personal', 'Fitness', 'Other'];

const REMINDER_OPTIONS = [
  { value: 'off', label: 'No reminder' },
  { value: '0', label: 'At activity time' },
  { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: 'custom', label: 'Custom…' },
];

interface Props {
  open: boolean;
  date: string;
  activity?: Activity | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function ActivityFormModal({ open, date, activity, onClose, onSaved }: Props) {
  const { showToast } = useToast();
  const { user } = useAuth();
  const editing = !!activity;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [time, setTime] = useState('08:00');
  const [activityType, setActivityType] = useState<ActivityType>('normal');
  const [category, setCategory] = useState('Personal');
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>('none');
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([]);
  const [startDate, setStartDate] = useState(date);
  const [endDate, setEndDate] = useState('');
  const [reminderChoice, setReminderChoice] = useState('off');
  const [customReminder, setCustomReminder] = useState('10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (activity) {
      setTitle(activity.title);
      setDescription(activity.description);
      setTime(activity.time);
      setActivityType(activity.activity_type);
      setCategory(activity.category);
      setRecurrenceType(activity.recurrence_type);
      setRecurrenceDays(activity.recurrence_days || []);
      setStartDate(activity.start_date);
      setEndDate(activity.end_date || '');
      if (!activity.reminder_enabled) setReminderChoice('off');
      else {
        const opts = ['0', '5', '10', '15', '30'];
        if (opts.includes(String(activity.reminder_minutes_before))) setReminderChoice(String(activity.reminder_minutes_before));
        else {
          setReminderChoice('custom');
          setCustomReminder(String(activity.reminder_minutes_before));
        }
      }
    } else {
      setTitle('');
      setDescription('');
      setTime('08:00');
      setActivityType('normal');
      setCategory('Personal');
      setRecurrenceType('none');
      setRecurrenceDays([]);
      setStartDate(date);
      setEndDate('');
      // Apply the user's default reminder preference to new activities.
      const mins = user?.settings?.defaultReminderMinutes ?? 0;
      if (mins > 0) {
        if (['0', '5', '10', '15', '30'].includes(String(mins))) setReminderChoice(String(mins));
        else {
          setReminderChoice('custom');
          setCustomReminder(String(mins));
        }
      } else {
        setReminderChoice('off');
        setCustomReminder('10');
      }
    }
  }, [open, activity, date, user?.settings?.defaultReminderMinutes]);

  const toggleDay = (d: number) => {
    setRecurrenceDays((days) => (days.includes(d) ? days.filter((x) => x !== d) : [...days, d]));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) return setError('Activity name cannot be empty.');
    if (!time) return setError('Please choose a valid time.');
    if (recurrenceType === 'custom' && recurrenceDays.length === 0)
      return setError('Please pick at least one day for a custom repeat.');
    if (!startDate) return setError('Please choose a start date.');
    if (endDate && endDate < startDate) return setError('End date cannot be before the start date.');

    const reminderEnabled = reminderChoice !== 'off';
    const reminderMinutesBefore =
      reminderChoice === 'custom' ? Math.max(0, Number(customReminder) || 0) : Number(reminderChoice) || 0;

    const payload = {
      title: title.trim(),
      description: description.trim(),
      time,
      activityType,
      category: category.trim() || 'Other',
      recurrenceType,
      recurrenceDays,
      startDate,
      endDate: endDate || null,
      reminderEnabled,
      reminderMinutesBefore,
    };

    setBusy(true);
    try {
      if (editing && activity) await api.updateActivity(activity.id, payload);
      else await api.createActivity(payload);
      showToast(editing ? 'Activity updated.' : 'Activity added.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your activity. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={editing ? 'Edit activity' : 'Add activity'}
      subtitle={editing ? 'Update the details of this activity.' : 'Create something you want to stay consistent with.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="activity-form" type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Save activity'}
          </Button>
        </>
      }
    >
      <form id="activity-form" onSubmit={submit} className="form-grid" noValidate>
        <Field label="Activity name">
          <Input
            value={title}
            placeholder="e.g. Gym, Fajr Prayer, College"
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>

        <div className="field-row">
          <Field label="Time">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          <Field label="Activity type">
            <Select value={activityType} onChange={(e) => setActivityType(e.target.value as ActivityType)}>
              <option value="normal">Normal activity</option>
              <option value="attendance">Attendance activity</option>
            </Select>
          </Field>
        </div>

        <div className="field-row">
          <Field label="Category" hint="Choose a suggestion or type your own">
            <Input
              list="activity-category-list"
              value={category}
              placeholder="Personal"
              onChange={(e) => setCategory(e.target.value)}
            />
            <datalist id="activity-category-list">
              {CATEGORY_SUGGESTIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Repeat">
            <Select value={recurrenceType} onChange={(e) => setRecurrenceType(e.target.value as RecurrenceType)}>
              <option value="none">Does not repeat</option>
              <option value="daily">Every day</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekends">Weekends</option>
              <option value="custom">Custom days</option>
            </Select>
          </Field>
        </div>

        {recurrenceType === 'custom' ? (
          <div className="day-picker">
            {WEEKDAY_SHORT.map((label, idx) => (
              <button
                type="button"
                key={label}
                className={`day-chip ${recurrenceDays.includes(idx) ? 'active' : ''}`}
                onClick={() => toggleDay(idx)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="field-row">
          <Field label={recurrenceType === 'none' ? 'Date' : 'Starts on'}>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          {recurrenceType !== 'none' ? (
            <Field label="Ends on" hint="Optional">
              <Input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
          ) : (
            <div />
          )}
        </div>

        <div className="field-row">
          <Field label="Reminder">
            <Select value={reminderChoice} onChange={(e) => setReminderChoice(e.target.value)}>
              {REMINDER_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          {reminderChoice === 'custom' ? (
            <Field label="Minutes before">
              <Input
                type="number"
                min={0}
                max={1440}
                value={customReminder}
                onChange={(e) => setCustomReminder(e.target.value)}
              />
            </Field>
          ) : (
            <div />
          )}
        </div>

        <Field label="Description" hint="Optional">
          <Textarea
            rows={2}
            value={description}
            placeholder="Add a short note about this activity"
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>

        {error ? <div className="form-error">{error}</div> : null}
      </form>
    </Modal>
  );
}
