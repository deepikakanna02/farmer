import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BriefcaseBusiness, ClipboardCheck, Handshake, House, LogOut, MessageCircle, Package, Sprout, Store } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInbox } from '../context/LiveContext';
import { ago } from '../lib/format';
import type { Role } from '../types';
import '../styles/app.css';

const LINKS: Record<Role, { to: string; label: string; Icon: typeof Bell }[]> = {
  farmer: [
    { to: '/home', label: 'Home', Icon: House },
    { to: '/market', label: 'My crops', Icon: Sprout },
    { to: '/my-offers', label: 'Offers', Icon: Handshake },
    { to: '/orders', label: 'Orders', Icon: Package },
    { to: '/chats', label: 'Chats', Icon: MessageCircle },
    { to: '/jobs', label: 'Jobs', Icon: BriefcaseBusiness },
  ],
  buyer: [
    { to: '/home', label: 'Home', Icon: House },
    { to: '/market', label: 'Market', Icon: Store },
    { to: '/my-offers', label: 'Offers', Icon: Handshake },
    { to: '/orders', label: 'Orders', Icon: Package },
    { to: '/chats', label: 'Chats', Icon: MessageCircle },
    { to: '/jobs', label: 'Jobs', Icon: BriefcaseBusiness },
  ],
  representative: [
    { to: '/home', label: 'Home', Icon: House },
    { to: '/market', label: 'Listings', Icon: ClipboardCheck },
    { to: '/chats', label: 'Chats', Icon: MessageCircle },
    { to: '/jobs', label: 'Jobs', Icon: BriefcaseBusiness },
  ],
};

export const Logo = ({ to }: { to: string }) => (
  <Link to={to} className="logo" aria-label="Farm Trade, home">
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#f2b632" />
      <path d="M-2 27C8 19 24 19 34 27M-2 20.5C8 12.5 24 12.5 34 20.5M-2 14C8 6 24 6 34 14" fill="none" stroke="#1d4d2b" strokeWidth="3" />
    </svg>
    Farm Trade
  </Link>
);

function Inbox() {
  const { items, unread, markRead } = useInbox();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);

  return (
    <div className="inbox" ref={box}>
      <button
        ref={button} type="button" className="icon-btn" aria-expanded={open} aria-controls="inbox-list"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        onClick={() => { if (!open && unread) markRead(); setOpen(!open); }}
      >
        <Bell size={21} />
        {unread > 0 && <span className="count" key={unread}>{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="popover" id="inbox-list">
          <h2>Notifications</h2>
          {items.length === 0 && <p>Nothing yet. Offers, orders and messages show up here.</p>}
          <ul>
            {items.map((n) => (
              <li key={n._id}>
                <Link to={n.link} onClick={() => setOpen(false)}>{n.text}<small>{ago(n.createdAt)}</small></Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The frame around every page behind the login. */
export default function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const first = useRef(true);

  // A new page starts at the top, and keyboard and screen reader users start in its content.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [pathname]);

  if (!user) return <Outlet />;
  const links = LINKS[user.role] || [];
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Logo to="/home" />
        <nav aria-label="Main">
          {links.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} viewTransition><Icon size={20} aria-hidden="true" /><span>{label}</span></NavLink>
          ))}
        </nav>
        <div className="topbar-end">
          <Inbox />
          <span className="who"><b>{user.name}</b>{user.role}</span>
          <button type="button" className="icon-btn" aria-label="Log out" title="Log out" onClick={() => { logout(); navigate('/'); }}><LogOut size={20} /></button>
        </div>
      </header>
      <main id="main" tabIndex={-1}><Outlet /></main>
    </div>
  );
}
