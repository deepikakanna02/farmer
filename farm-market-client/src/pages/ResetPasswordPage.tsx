import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { Button, ErrorNote, Field } from '../components/ui';
import { toast } from '../lib/toast';
import api, { errorMessage } from '../services/api';

export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== again) { setError('The two passwords are different'); return; }
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post(`/api/auth/reset-password/${token}`, { password });
      toast(data.message);
      navigate('/login');
    } catch (err) {
      setError(errorMessage(err, 'Could not change the password. Try again.'));
      setBusy(false);
    }
  };

  return (
    <AuthLayout crop="brinjal" title="Choose a new password">
      <form onSubmit={onSubmit} className="form">
        <Field label="New password" type="password" autoComplete="new-password" minLength={8} maxLength={72} hint="At least 8 characters" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Field label="New password again" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Save password</Button>
        <p className="form-foot"><Link to="/forgot-password">Ask for a new link</Link></p>
      </form>
    </AuthLayout>
  );
}
