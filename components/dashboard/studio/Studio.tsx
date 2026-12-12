import Link from 'next/link';
import type { ReactNode } from 'react';

export function StudioHeader({ title, text, action, kicker }: {
  title: string; text?: string; action?: ReactNode; kicker?: string;
}) {
  return <header className="stHeader">
    <div>{kicker && <p className="stKicker">{kicker}</p>}<h1>{title}</h1>{text && <p>{text}</p>}</div>
    {action && <div className="stHeaderActions">{action}</div>}
  </header>;
}

export function StudioPanel({ title, action, children, className = '' }: {
  title: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return <section className={`stPanel ${className}`}>
    <div className="stPanelHead"><h2>{title}</h2>{action}</div>
    {children}
  </section>;
}

export function StudioTabs({ label, tabs }: {
  label: string; tabs: Array<{ label: string; href: string; active: boolean }>;
}) {
  return <nav className="stTabs" aria-label={label}>{tabs.map((tab) =>
    <Link key={tab.href} href={tab.href} aria-current={tab.active ? 'page' : undefined}>{tab.label}</Link>
  )}</nav>;
}

export function StudioEmpty({ children }: { children: ReactNode }) {
  return <p className="stEmpty">{children}</p>;
}
