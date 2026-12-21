import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Field, Input, Modal } from '../components/ui';
import { useToast } from '../context/ToastContext';

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-layout">
      <aside className="auth-aside">
        <div className="auth-aside-content">
          <div className="auth-brand">
            <img src="/logo.svg" alt="" />
            <span>Moneypline</span>
          </div>
          <h1>Manage your time. Build discipline. Understand your spending.</h1>
          <p className="auth-quote">One calm place for your daily routine, attendance and personal money.</p>
          <ul className="auth-features">
            <li>✔ Daily schedule &amp; discipline score</li>
            <li>✔ Recurring activities &amp; reminders</li>
            <li>✔ Monthly spending &amp; savings insights</li>
          </ul>
        </div>
        <div className="auth-blob auth-blob-1" />
        <div className="auth-blob auth-blob-2" />
      </aside>
      <main className="auth-main">{children}</main>
    </div>
  );
}

export default function Login() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div className="auth-card">
        <h2>Welcome back</h2>
        <p className="auth-sub">Sign in to continue building your streak.</p>
        <form onSubmit={submit} className="auth-form" noValidate>
          <Field label="Email">
            <Input
              type="email"
              placeholder="you@example.com"
              value={email}
              autoComplete="email"
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              placeholder="••••••••"
              value={password}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error ? <div className="form-error">{error}</div> : null}
          <Button type="submit" size="lg" loading={loading} className="auth-submit">
            Sign in
          </Button>
          <button type="button" className="link-btn" onClick={() => setForgotOpen(true)}>
            Forgot password?
          </button>
        </form>
        <p className="auth-switch">
          New here? <Link to="/register">Create an account</Link>
        </p>
      </div>

      <Modal
        open={forgotOpen}
        title="Reset your password"
        subtitle="We'll email you a link to reset it."
        onClose={() => setForgotOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setForgotOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!forgotEmail.trim()) {
                  showToast('Please enter your email address.', 'error');
                  return;
                }
                setForgotOpen(false);
                showToast('If an account exists for that email, reset instructions are on the way.', 'success');
              }}
            >
              Send reset link
            </Button>
          </>
        }
      >
        <Field label="Email">
          <Input
            type="email"
            placeholder="you@example.com"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
          />
        </Field>
      </Modal>
    </AuthShell>
  );
}
