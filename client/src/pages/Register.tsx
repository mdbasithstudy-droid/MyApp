import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Field, Input } from '../components/ui';
import { AuthShell } from './Login';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Please enter your name.');
    if (!EMAIL_RE.test(form.email.trim())) return setError('Please enter a valid email address.');
    if (form.password.length < 6) return setError('Password must be at least 6 characters long.');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    setLoading(true);
    try {
      await register(form.name.trim(), form.email.trim(), form.password, form.confirmPassword);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div className="auth-card">
        <h2>Create your account</h2>
        <p className="auth-sub">Start tracking your day and your money in one place.</p>
        <form onSubmit={submit} className="auth-form" noValidate>
          <Field label="Name">
            <Input placeholder="Your name" value={form.name} autoComplete="name" onChange={set('name')} />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              placeholder="you@example.com"
              value={form.email}
              autoComplete="email"
              onChange={set('email')}
            />
          </Field>
          <div className="field-row">
            <Field label="Password" hint="At least 6 characters">
              <Input
                type="password"
                placeholder="••••••••"
                value={form.password}
                autoComplete="new-password"
                onChange={set('password')}
              />
            </Field>
            <Field label="Confirm password">
              <Input
                type="password"
                placeholder="••••••••"
                value={form.confirmPassword}
                autoComplete="new-password"
                onChange={set('confirmPassword')}
              />
            </Field>
          </div>
          {error ? <div className="form-error">{error}</div> : null}
          <Button type="submit" size="lg" loading={loading} className="auth-submit">
            Create account
          </Button>
        </form>
        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
