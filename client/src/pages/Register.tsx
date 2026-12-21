import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Field, Input } from '../components/ui';
import { AuthShell } from './Login';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const { register, verifyOtp, resendOtp } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [otp, setOtp] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submitDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Please enter your name.');
    if (!EMAIL_RE.test(form.email.trim())) return setError('Please enter a valid email address.');
    if (form.password.length < 6) return setError('Password must be at least 6 characters long.');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    setLoading(true);
    try {
      const res = await register(
        form.name.trim(),
        form.email.trim(),
        form.password,
        form.confirmPassword
      );
      setPendingEmail(res.email || form.email.trim().toLowerCase());
      setOtp('');
      setInfo('We sent a 6-digit verification code to your email.');
      setCooldown(60);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.');
    } finally {
      setLoading(false);
    }
  };

  const submitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp.trim())) return setError('Please enter the 6-digit verification code.');
    setLoading(true);
    try {
      await verifyOtp(pendingEmail, otp.trim());
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify your code.');
    } finally {
      setLoading(false);
    }
  };

  const onResend = async () => {
    setError('');
    setResending(true);
    try {
      await resendOtp(pendingEmail);
      setOtp('');
      setInfo('A new verification code has been sent.');
      setCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend the code.');
    } finally {
      setResending(false);
    }
  };

  const backToDetails = () => {
    setStep('details');
    setError('');
    setInfo('');
    setOtp('');
  };

  return (
    <AuthShell>
      {step === 'details' ? (
        <div className="auth-card">
          <h2>Create your account</h2>
          <p className="auth-sub">Start tracking your day and your money in one place.</p>
          <form onSubmit={submitDetails} className="auth-form" noValidate>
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
      ) : (
        <div className="auth-card">
          <h2>Verify your email</h2>
          <p className="auth-sub">
            Enter the 6-digit code we sent to <strong>{pendingEmail}</strong>.
          </p>
          <form onSubmit={submitOtp} className="auth-form" noValidate>
            <Field label="Verification code" hint="The code expires in 5 minutes">
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                className="otp-input"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                autoFocus
              />
            </Field>
            {info ? <div className="form-info">{info}</div> : null}
            {error ? <div className="form-error">{error}</div> : null}
            <Button type="submit" size="lg" loading={loading} className="auth-submit">
              Verify &amp; create account
            </Button>
            <div className="otp-actions">
              <button
                type="button"
                className="link-btn"
                onClick={onResend}
                disabled={resending || cooldown > 0}
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : resending ? 'Sending…' : 'Resend code'}
              </button>
              <button type="button" className="link-btn" onClick={backToDetails}>
                Use a different email
              </button>
            </div>
          </form>
          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      )}
    </AuthShell>
  );
}
