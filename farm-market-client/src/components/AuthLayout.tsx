import type { ReactNode } from 'react';
import { cropArt } from '../lib/cropArt';
import { Logo } from './Shell';
import '../styles/app.css';

const CROPS = ['Tomato', 'Mustard', 'Alphonso mango', 'Spinach', 'Red onion', 'Wheat', 'Banana', 'Green chilli', 'Potato'];

export default function AuthLayout({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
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
        {CROPS.map((c) => <img key={c} src={cropArt(c)} alt="" />)}
      </div>
    </div>
  );
}
