import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Download,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  ShieldAlert,
  Tag,
  CalendarClock,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import type { Activity, Category, ThemeMode } from '../types';
import { Button, Card, ConfirmDialog, Field, Input, Modal, SegmentedControl, Select } from '../components/ui';
import { formatTime12 } from '../lib/date';
import ActivityFormModal from '../components/activity/ActivityFormModal';
import CategoryFormModal from '../components/money/CategoryFormModal';

const CURRENCIES = [
  { value: 'INR', label: 'INR ₹ — Indian Rupee' },
  { value: 'USD', label: 'USD $ — US Dollar' },
  { value: 'EUR', label: 'EUR € — Euro' },
  { value: 'GBP', label: 'GBP £ — British Pound' },
  { value: 'AED', label: 'AED — UAE Dirham' },
  { value: 'SAR', label: 'SAR — Saudi Riyal' },
];

export default function Settings() {
  const { user, logout, refreshUser } = useAuth();
  const { mode, setMode } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [currency, setCurrency] = useState(user?.settings?.currency || 'INR');
  const [notifications, setNotifications] = useState(user?.settings?.notificationsEnabled ?? true);
  const [defaultReminder, setDefaultReminder] = useState(String(user?.settings?.defaultReminderMinutes ?? 10));
  const [settingsBusy, setSettingsBusy] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const [activities, setActivities] = useState<Activity[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activityModal, setActivityModal] = useState<{ open: boolean; activity?: Activity | null }>({ open: false });
  const [categoryModal, setCategoryModal] = useState<{ open: boolean; category?: Category | null }>({ open: false });
  const [deleteActivityTarget, setDeleteActivityTarget] = useState<Activity | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<Category | null>(null);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const loadLists = useCallback(async () => {
    try {
      const [acts, cats] = await Promise.all([api.listActivities(), api.listCategories()]);
      setActivities(acts.activities);
      setCategories(cats.categories);
    } catch {
      /* handled elsewhere */
    }
  }, []);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
      setCurrency(user.settings?.currency || 'INR');
      setNotifications(user.settings?.notificationsEnabled ?? true);
      setDefaultReminder(String(user.settings?.defaultReminderMinutes ?? 10));
    }
  }, [user]);

  const saveProfile = async () => {
    setProfileError('');
    if (!name.trim()) return setProfileError('Please enter your name.');
    if (!email.trim()) return setProfileError('Please enter your email address.');
    setProfileBusy(true);
    try {
      await api.updateProfile({ name: name.trim(), email: email.trim() });
      await refreshUser();
      showToast('Profile updated.', 'success');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const persistSettings = async (patch: Record<string, unknown>) => {
    setSettingsBusy(true);
    try {
      await api.updateSettings(patch);
      await refreshUser();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSettingsBusy(false);
    }
  };

  const changeTheme = async (next: ThemeMode) => {
    setMode(next);
    await persistSettings({ theme: next });
  };

  const changeCurrency = async (value: string) => {
    setCurrency(value);
    await persistSettings({ currency: value });
    showToast('Currency updated.', 'success');
  };

  const toggleNotifications = async () => {
    const next = !notifications;
    if (next && 'Notification' in window) {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          showToast('Notifications are blocked in your browser settings.', 'error');
          return;
        }
      } catch {
        /* ignore */
      }
    }
    setNotifications(next);
    await persistSettings({ notificationsEnabled: next });
    showToast(next ? 'Reminders enabled.' : 'Reminders disabled.', 'success');
  };

  const saveReminderDefault = async () => {
    const n = Number(defaultReminder);
    if (!Number.isFinite(n) || n < 0 || n > 1440) {
      showToast('Please enter a valid number of minutes (0–1440).', 'error');
      return;
    }
    await persistSettings({ defaultReminderMinutes: n });
    showToast('Default reminder saved.', 'success');
  };

  const changePassword = async () => {
    setPwError('');
    if (!pw.currentPassword || !pw.newPassword) return setPwError('Please fill in both password fields.');
    if (pw.newPassword.length < 6) return setPwError('New password must be at least 6 characters long.');
    if (pw.newPassword !== pw.confirm) return setPwError('New passwords do not match.');
    setPwBusy(true);
    try {
      await api.changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      showToast('Password changed.', 'success');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setPwBusy(false);
    }
  };

  const exportData = async () => {
    try {
      const data = await api.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `moneypline-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Your data has been exported.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to export data.', 'error');
    }
  };

  const confirmDeleteActivity = async () => {
    if (!deleteActivityTarget) return;
    try {
      await api.deleteActivity(deleteActivityTarget.id);
      showToast('Activity deleted.', 'success');
      setDeleteActivityTarget(null);
      loadLists();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete activity.', 'error');
    }
  };

  const confirmDeleteCategory = async () => {
    if (!deleteCategoryTarget) return;
    try {
      await api.deleteCategory(deleteCategoryTarget.id, { deleteExpenses: true });
      showToast('Category deleted.', 'success');
      setDeleteCategoryTarget(null);
      loadLists();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to delete category. Try reassigning expenses in Money.',
        'error'
      );
    }
  };

  const confirmDeleteAccount = async () => {
    try {
      await api.deleteAccount();
      logout();
      showToast('Your account has been deleted.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete account.', 'error');
    }
  };

  return (
    <div className="settings-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h1 className="page-title">Profile &amp; preferences</h1>
        </div>
      </header>

      <div className="settings-grid">
        <Card className="settings-card">
          <h2 className="settings-title">Profile</h2>
          <div className="settings-profile">
            <div className="avatar avatar-lg">{name?.[0]?.toUpperCase() || 'U'}</div>
            <div className="settings-profile-info">
              <strong>{user?.name}</strong>
              <span>{user?.email}</span>
            </div>
          </div>
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {profileError ? <div className="form-error">{profileError}</div> : null}
          <Button onClick={saveProfile} loading={profileBusy}>
            Save profile
          </Button>
        </Card>

        <Card className="settings-card">
          <h2 className="settings-title">Appearance</h2>
          <p className="settings-desc">Choose how Moneypline looks to you.</p>
          <SegmentedControl
            value={mode}
            onChange={(v) => changeTheme(v as ThemeMode)}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />

          <div className="divider" />
          <h2 className="settings-title">Reminders</h2>
          <button className={`toggle-row ${notifications ? 'on' : ''}`} onClick={toggleNotifications} disabled={settingsBusy}>
            <span className="toggle-row-left">
              <Bell size={18} />
              <span>
                <strong>Activity reminders</strong>
                <small>Get notified before your activities start</small>
              </span>
            </span>
            <span className="toggle-switch" aria-hidden />
          </button>
          <Field label="Default reminder time (minutes before)">
            <div className="inline-form">
              <Input
                type="number"
                min={0}
                max={1440}
                value={defaultReminder}
                onChange={(e) => setDefaultReminder(e.target.value)}
              />
              <Button variant="soft" onClick={saveReminderDefault} loading={settingsBusy}>
                Save
              </Button>
            </div>
          </Field>
        </Card>

        <Card className="settings-card">
          <h2 className="settings-title">Currency</h2>
          <p className="settings-desc">Used across your money tracker.</p>
          <Select value={currency} onChange={(e) => changeCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>

          <div className="divider" />
          <h2 className="settings-title">Security</h2>
          <Field label="Current password">
            <Input
              type="password"
              value={pw.currentPassword}
              onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
            />
          </Field>
          <div className="field-row">
            <Field label="New password">
              <Input
                type="password"
                value={pw.newPassword}
                onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
              />
            </Field>
            <Field label="Confirm new password">
              <Input
                type="password"
                value={pw.confirm}
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              />
            </Field>
          </div>
          {pwError ? <div className="form-error">{pwError}</div> : null}
          <Button variant="soft" onClick={changePassword} loading={pwBusy}>
            Change password
          </Button>
        </Card>

        <Card className="settings-card">
          <div className="settings-card-head">
            <h2 className="settings-title">Manage activities</h2>
            <Button variant="soft" size="sm" onClick={() => setActivityModal({ open: true, activity: null })}>
              <Plus size={15} /> Add
            </Button>
          </div>
          {activities.length === 0 ? (
            <p className="muted">No activities yet.</p>
          ) : (
            <ul className="manage-list">
              {activities.map((a) => (
                <li key={a.id} className="manage-row">
                  <CalendarClock size={16} />
                  <div className="manage-info">
                    <span className="manage-title">{a.title}</span>
                    <span className="manage-sub">
                      {formatTime12(a.time)} • {a.recurrence_label} • {a.category}
                    </span>
                  </div>
                  <button className="icon-btn" aria-label="Edit" onClick={() => setActivityModal({ open: true, activity: a })}>
                    <Pencil size={15} />
                  </button>
                  <button className="icon-btn danger" aria-label="Delete" onClick={() => setDeleteActivityTarget(a)}>
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="settings-card">
          <div className="settings-card-head">
            <h2 className="settings-title">Manage categories</h2>
            <Button
              variant="soft"
              size="sm"
              onClick={() => setCategoryModal({ open: true, category: null })}
              disabled={categories.length >= 6}
            >
              <Plus size={15} /> Add
            </Button>
          </div>
          {categories.length === 0 ? (
            <p className="muted">No categories yet.</p>
          ) : (
            <ul className="manage-list">
              {categories.map((c) => (
                <li key={c.id} className="manage-row">
                  <Tag size={16} />
                  <div className="manage-info">
                    <span className="manage-title">{c.icon} {c.name}</span>
                    <span className="manage-sub">{c.is_default ? 'Default category' : 'Custom category'}</span>
                  </div>
                  <button className="icon-btn" aria-label="Rename" onClick={() => setCategoryModal({ open: true, category: c })}>
                    <Pencil size={15} />
                  </button>
                  <button className="icon-btn danger" aria-label="Delete" onClick={() => setDeleteCategoryTarget(c)}>
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="settings-note">{categories.length} / 6 categories used.</p>
        </Card>

        <Card className="settings-card danger-zone">
          <h2 className="settings-title">Data &amp; account</h2>
          <Button variant="soft" onClick={exportData}>
            <Download size={16} /> Export my data
          </Button>
          <div className="divider" />
          <Button variant="secondary" onClick={() => setLogoutOpen(true)}>
            <LogOut size={16} /> Log out
          </Button>
          <Button variant="danger" onClick={() => setDeleteAccountOpen(true)}>
            <ShieldAlert size={16} /> Delete account
          </Button>
        </Card>
      </div>

      <ActivityFormModal
        open={activityModal.open}
        date={activityModal.activity?.start_date || new Date().toISOString().slice(0, 10)}
        activity={activityModal.activity}
        onClose={() => setActivityModal({ open: false })}
        onSaved={loadLists}
      />

      <CategoryFormModal
        open={categoryModal.open}
        onClose={() => setCategoryModal({ open: false })}
        onSaved={loadLists}
        category={categoryModal.category}
      />

      <ConfirmDialog
        open={!!deleteActivityTarget}
        title="Delete activity"
        message={`Delete "${deleteActivityTarget?.title}" and all of its history? This can't be undone.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteActivity}
        onCancel={() => setDeleteActivityTarget(null)}
      />

      <ConfirmDialog
        open={!!deleteCategoryTarget}
        title="Delete category"
        message={`Delete "${deleteCategoryTarget?.name}" and all expenses inside it? This can't be undone.`}
        confirmLabel="Delete category"
        danger
        onConfirm={confirmDeleteCategory}
        onCancel={() => setDeleteCategoryTarget(null)}
      />

      <ConfirmDialog
        open={deleteAccountOpen}
        title="Delete your account?"
        message="This permanently deletes your account, activities, expenses and all history. This action cannot be undone."
        confirmLabel="Delete account"
        danger
        onConfirm={confirmDeleteAccount}
        onCancel={() => setDeleteAccountOpen(false)}
      />

      <ConfirmDialog
        open={logoutOpen}
        title="Log out?"
        message="You can sign back in anytime."
        confirmLabel="Log out"
        onConfirm={logout}
        onCancel={() => setLogoutOpen(false)}
      />
    </div>
  );
}
