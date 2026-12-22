import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, ShoppingBasket, Sprout } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import type { Role } from '../types';
import { Button, ErrorNote } from './ui';

const ROLES: { role: Role; label: string; Icon: typeof Sprout }[] = [
  { role: 'farmer', label: 'Farmer', Icon: Sprout },
  { role: 'buyer', label: 'Buyer', Icon: ShoppingBasket },
  { role: 'representative', label: 'Representative', Icon: ClipboardCheck },
];

/** Signs in to a shared account with sample data. */
export default function DemoButtons({ label }: { label: string }) {
  const { demoLogin } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState('');

  const open = async (role: Role) => {
    setBusy(role);
    setError('');
    try {
      await demoLogin(role);
      navigate('/home');
    } catch (err) {
      setError(errorMessage(err, 'Could not open the demo. Try again.'));
      setBusy(null);
    }
  };

  return (
    <div className="demo" role="group" aria-label={label}>
      <p>{label}</p>
      <div>
        {ROLES.map(({ role, label: name, Icon }) => (
          <Button key={role} look="plain" busy={busy === role} disabled={Boolean(busy)} onClick={() => open(role)}>
            {busy !== role && <Icon size={18} aria-hidden="true" />}{name}
          </Button>
        ))}
      </div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
