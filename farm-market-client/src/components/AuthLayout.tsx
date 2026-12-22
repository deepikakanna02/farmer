import type { ReactNode } from 'react';
import { Logo } from './Shell';
import '../styles/app.css';

export default function AuthLayout({ title, lead, crop = 'tomato', children }: { title: string; lead?: string; crop?: string; children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-form">
        <header><Logo to="/" /></header>
        <main>
          <h1>{title}</h1>
          {lead && <p className="lead">{lead}</p>}
          {children}
        </main>
      </div>
      <div className="auth-art" aria-hidden="true">
        <img src={`/crops/${crop}.webp`} alt="" width={900} height={1125} />
        <p>Grown here. Sold fair.</p>
      </div>
    </div>
  );
}
