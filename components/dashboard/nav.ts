export type NavItem = { href: string; label: string; quiet?: boolean; exact?: boolean };
export type Section = { id: string; label: string; href: string; items: readonly NavItem[] };

export const SECTIONS = [
  { id: 'home', label: 'Hoje', href: '/dashboard', items: [] },
  { id: 'tasks', label: 'Tarefas', href: '/dashboard/tasks', items: [] },
  { id: 'agenda', label: 'Agenda', href: '/dashboard/agenda', items: [] },
  {
    id: 'content', label: 'Conteúdo', href: '/dashboard/content',
    items: [
      { href: '/dashboard/content', label: 'Calendário editorial', exact: true },
      { href: '/dashboard/content/workshop', label: 'Roteiros' },
      { href: '/dashboard/content/references', label: 'Referências' },
    ],
  },
  { id: 'campaigns', label: 'Campanhas', href: '/dashboard/campaigns', items: [] },
  { id: 'finance', label: 'Financeiro', href: '/dashboard/campaigns/finance', items: [] },
  { id: 'brands', label: 'Marcas', href: '/dashboard/brands', items: [] },
  {
    id: 'prospects', label: 'Prospecção', href: '/dashboard/prospects',
    items: [
      { href: '/dashboard/prospects', label: 'Oportunidades', exact: true },
      { href: '/dashboard/prospects/tools', label: 'Pitch, orçamento e minuta' },
    ],
  },
  { id: 'outreach', label: 'Abordagem', href: '/dashboard/outreach', items: [] },
  {
    id: 'site', label: 'Portfólio', href: '/dashboard/site',
    items: [
      { href: '/dashboard/site', label: 'Editor', exact: true },
      { href: '/dashboard/site/library', label: 'Biblioteca' },
      { href: '/dashboard/site/links', label: 'Links' },
    ],
  },
  { id: 'help', label: 'Recursos e ajuda', href: '/dashboard/help', items: [] },
] satisfies readonly Section[];

export const MOBILE_SECTIONS = SECTIONS.filter((section) => ['home','content','campaigns'].includes(section.id));
export const UTILITY: readonly NavItem[] = [];
export const EXTRA: readonly NavItem[] = [];

export const isCurrent = (path: string, href: string) =>
  path === href || (href !== '/dashboard' && path.startsWith(`${href}/`));

export function sectionFor(path: string): Section | null {
  return SECTIONS.filter((section) => isCurrent(path, section.href))
    .sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}

export const ALL_DESTINATIONS: readonly NavItem[] = [
  ...SECTIONS.map((section) => ({ href: section.href, label: section.label })),
  ...SECTIONS.flatMap<NavItem>((section) => section.items),
].filter((item, index, all) => all.findIndex((other) => other.href === item.href) === index);
