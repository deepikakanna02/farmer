import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import DemoButtons from '../components/DemoButtons';
import { Button, ErrorNote, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';

export default function LoginPage() {
  const { user, login } = useAuth();
  const { state } = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(errorMessage(err, 'Could not log in. Try again.'));
      setBusy(false);
    }
  };

  if (user) return <Navigate to={state?.from || '/home'} replace />;
  return (
    <AuthLayout title="Log in">
      <form onSubmit={onSubmit} className="form">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Log in</Button>
        <p className="form-foot"><Link to="/forgot-password">Forgot your password?</Link> <span>New here? <Link to="/register">Create an account</Link></span></p>
      </form>
      <DemoButtons label="Or look around with sample data as a" />
    </AuthLayout>
  );
}
