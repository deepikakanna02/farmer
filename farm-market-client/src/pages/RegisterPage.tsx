import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { Button, ErrorNote, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import type { Role } from '../types';

const ROLES: { role: Role; label: string; text: string }[] = [
  { role: 'buyer', label: 'Buyer', text: 'Browse and bid' },
  { role: 'farmer', label: 'Farmer', text: 'List crops to sell' },
  { role: 'representative', label: 'Representative', text: 'Check listings' },
];

export default function RegisterPage() {
  const { user, register } = useAuth();
  // Filled in when someone starts from the form on the front page.
  const { state } = useLocation() as { state: { email?: string } | null };
  const [role, setRole] = useState<Role>('buyer');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setError('');
    setBusy(true);
    try {
      await register({ name: data.name, email: data.email, password: data.password, role, contactNumber: data.contactNumber, inviteCode: data.inviteCode });
    } catch (err) {
      setError(errorMessage(err, 'Could not create the account. Try again.'));
      setBusy(false);
    }
  };

  if (user) return <Navigate to="/home" replace />;
  return (
    <AuthLayout crop="capsicum" title="Create your account">
      <form onSubmit={onSubmit} className="form">
        <fieldset className="choices">
          <legend>I am a</legend>
          {ROLES.map((r) => (
            <label key={r.role}>
              <input type="radio" name="role" value={r.role} checked={role === r.role} onChange={() => setRole(r.role)} />
              <b>{r.label}</b><small>{r.text}</small>
            </label>
          ))}
        </fieldset>
        <Field label="Full name" name="name" autoComplete="name" maxLength={80} required />
        <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={state?.email} required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} hint="At least 8 characters" required />
        <Field label="Phone (optional)" name="contactNumber" type="tel" autoComplete="tel" hint="Shared only with someone you have an order or offer with" />
        {role === 'representative' && <Field label="Invite code" name="inviteCode" hint="From your Farm Trade coordinator" />}
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Create account</Button>
        <p className="form-foot"><span>Already have an account? <Link to="/login">Log in</Link></span></p>
      </form>
    </AuthLayout>
  );
}
