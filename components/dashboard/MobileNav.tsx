'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MOBILE_SECTIONS, SECTIONS, sectionFor } from './nav';
import { useExit } from './useExit';

const ICON = {
  content: (
    <>
      <path d="M5 5.4h14v13.2H5z" />
      <path d="m10 9.4 4.6 2.6-4.6 2.6z" />
    </>
  ),
  campaigns: (
    <path d="M5 8h14v11H5zM9 8V5h6v3m-10 5h14m-9 0v2h4v-2" />
  ),
  home: (
    <>
      <path d="m3.5 10 8.5-6 8.5 6M6 9v10h12V9m-8 10v-5h4v5" />
    </>
  ),
  more: (
    <>
      <circle cx="6" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18" cy="12" r="1.4" />
    </>
  ),
};

function Glyph({ name }: { name: keyof typeof ICON }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICON[name]}
    </svg>
  );
}

export default function MobileNav({
  onSignOut,
}: {
  onSignOut: React.ReactNode;
  /** Compatibilidade com a bancada antiga. A Carol AI global saiu do produto. */
  assistantEnabled?: boolean;
}) {
  const path = usePathname();
  const here = sectionFor(path);
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { closing, close } = useExit(() => setOpen(false), 260);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const trigger = opener.current;
    const dialog = panel.current;
    document.body.style.overflow = 'hidden';
    dialog?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
      if (event.key !== 'Tab') return;
      const stops = dialog?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
      if (!stops?.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  return (
    <>
      <nav className="tabbar" aria-label="Áreas">
        {MOBILE_SECTIONS.map((s) => (
          <Link
            key={s.id}
            href={s.href}
            aria-current={here?.id === s.id ? 'page' : undefined}
          >
            <Glyph name={s.id as 'content' | 'campaigns' | 'home'} />
            <span>{s.label}</span>
          </Link>
        ))}

        <button type="button" ref={opener} aria-haspopup="dialog" aria-expanded={open} data-active={here && !MOBILE_SECTIONS.some((section) => section.id === here.id) || undefined} onClick={() => setOpen(true)}>
          <Glyph name="more" />
          <span>Mais</span>
        </button>
      </nav>

      {open ? (
        <div className="sheet-more" data-closing={closing || undefined}>
          <button className="pickScrim" type="button" aria-label="Fechar" onClick={close} />
          <div ref={panel} tabIndex={-1} className="moreBox" role="dialog" aria-modal="true" aria-label="Mais">
            <span className="moreGrab" aria-hidden="true" />

            <div className="moreGroup">
              <span className="moreLabel">Carol OS</span>
              <div className="moreList">
                {SECTIONS.filter((section) => !MOBILE_SECTIONS.includes(section)).map((section) => (
                  <Link key={section.id} href={section.href} onClick={close}
                    aria-current={here?.id === section.id ? 'page' : undefined}>
                    {section.label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="moreOut">{onSignOut}</div>
          </div>
        </div>
      ) : null}
    </>
  );
}
