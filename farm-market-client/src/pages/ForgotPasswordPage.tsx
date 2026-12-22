import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { Button, ErrorNote, Field } from '../components/ui';
import api, { errorMessage } from '../services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      setDone((await api.post('/api/auth/forgot-password', { email })).data.message);
    } catch (err) {
      setError(errorMessage(err, 'Could not send the link. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout crop="carrot" title="Reset your password" lead={done ? undefined : 'We will email you a link that works for one hour.'}>
      {done ? <p className="lead" role="status">{done}</p> : (
        <form onSubmit={onSubmit} className="form">
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" busy={busy}>Send the link</Button>
        </form>
      )}
      <p className="form-foot"><Link to="/login">Back to log in</Link></p>
    </AuthLayout>
  );
}
