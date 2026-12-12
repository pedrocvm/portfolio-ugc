import { localDay } from '@/lib/time';
import { type Campaign, type CampaignPayment, CAMPAIGN_STEPS, PAYMENT_KINDS, campaignMoney, hasDeliveryDue, isOpenPayment, isCashRevenue } from '@/modules/campaigns/domain';
import { type ContentBoardItem, stageLabel } from '@/modules/content-board/domain';

export const TASK_STATES = { open: 'Aberta', doing: 'Em andamento', done: 'Concluída', archived: 'Arquivada' } as const;
export type TaskState = keyof typeof TASK_STATES;
export type Task = {
  id: string;
  title: string;
  description: string;
  kind: 'task' | 'event';
  state: TaskState;
  priority: number;
  due_on: string | null;
  starts_at: string | null;
  collaboration_id: string | null;
  source_key: string | null;
  done_at: string | null;
  updated_at: string;
};
export const STUDIO_ORIGINS = { outbound: 'Contato iniciado por você', inbound: 'Contato recebido', platform: 'Plataforma' } as const;
export const STUDIO_CHANNELS = { instagram: 'Instagram', email: 'E-mail', form: 'Formulário', platform: 'Plataforma', other: 'Outro' } as const;
export const STUDIO_PIPELINE = [
  { id: 'discovered', label: 'Prospecção', stages: ['discovered', 'qualified'] },
  { id: 'outreach', label: 'Contato iniciado', stages: ['outreach'] },
  { id: 'replied', label: 'Resposta recebida', stages: ['replied', 'commercial_qualification'] },
  { id: 'negotiation', label: 'Negociação', stages: ['negotiation', 'proposal'] },
  { id: 'won', label: 'Contratado', stages: ['won'] },
] as const;
export type Lead = {
  id: string;
  brand_id: string;
  brandName: string;
  title: string;
  stage: string;
  source: string | null;
  outreach_channel: string;
  first_contact_on: string | null;
  next_action_due_at: string | null;
  next_action_text: string;
  workspace_notes: string;
  studio_enabled: boolean;
  expected_cash_cents: number | null;
  currency: string;
  won_at: string | null;
  updated_at: string;
};
export type StudioBrand = {
  id: string;
  name: string;
  category_primary: string | null;
  country_code: string | null;
  website_url: string | null;
  instagram: string;
  contact: string;
  notes: string;
  status: string;
  updated_at: string;
  people: Array<{ name: string; email: string | null }>;
};
export const MATERIAL_LABEL = { pitch: 'Pitch', script: 'Roteiro', contract: 'Minuta', resource: 'Referência', help: 'Pedido de ajuda' } as const;
export type MaterialKind = keyof typeof MATERIAL_LABEL;
export type Material = {
  id: string;
  title: string;
  kind: MaterialKind;
  body: string;
  link_url: string;
  brand_id: string | null;
  collaboration_id: string | null;
  archived: boolean;
  updated_at: string;
};

export function dayOffset(day: string, delta: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export const pendingTask = (task: Task) => task.state === 'open' || task.state === 'doing';
export const openLead = (row: Lead) => row.stage !== 'won' && row.stage !== 'lost' && row.stage !== 'nurture';

export type WorkCue = { key: string; title: string; context: string; date: string; href: string; campaignId?: string };

export function workCues(input: { today: string; campaigns: Campaign[]; payments: CampaignPayment[]; leads: Lead[]; pieces: ContentBoardItem[] }) {
  const { today, campaigns, payments, leads, pieces } = input;
  const titles = new Map(campaigns.map((row) => [row.id, row.title]));
  const result: WorkCue[] = [];
  for (const row of campaigns) {
    if (!hasDeliveryDue(row) || !row.deadline || row.deadline > today) continue;
    result.push({
      key: `delivery:${row.id}:${row.deadline}`, title: row.nextStep || CAMPAIGN_STEPS[row.status][1],
      context: row.title, date: row.deadline, href: `/dashboard/campaigns/${row.id}`, campaignId: row.id,
    });
  }
  for (const row of leads) {
    const due = row.next_action_due_at && localDay(row.next_action_due_at);
    if (!openLead(row) || !due || due > today) continue;
    result.push({
      key: `lead:${row.id}:${due}`, title: row.next_action_text || 'Retomar o contato',
      context: row.brandName, date: due, href: `/dashboard/prospects?edit=${row.id}`,
    });
  }
  for (const row of payments) {
    if (!isOpenPayment(row) || !isCashRevenue(row) || !row.dueAt || row.dueAt > today) continue;
    result.push({
      key: `receivable:${row.id}:${row.dueAt}`, title: `Conferir ${PAYMENT_KINDS[row.kind].toLowerCase()} · ${campaignMoney(row.amountCents, row.currency)}`,
      context: titles.get(row.campaignId ?? '') || row.brandName, date: row.dueAt,
      href: row.campaignId ? `/dashboard/campaigns/${row.campaignId}?payment=${row.id}&received=1#payment-form` : '/dashboard/campaigns/finance',
    });
  }
  for (const row of pieces) {
    if (row.stage === 'published' || row.scheduledFor !== today) continue;
    result.push({
      key: `piece:${row.id}:${today}:${row.stage}`, title: row.subject,
      context: stageLabel(row.stage), date: row.scheduledFor, href: `/dashboard/content?date=${row.scheduledFor}&piece=${row.id}`,
    });
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

export function contactUrl(brand: StudioBrand, channel: string) {
  if (channel === 'email') {
    const email = brand.people.find((person) => person.email)?.email || brand.contact.trim();
    return /^[^\s@?&#/]+@[^\s@?&#/]+\.[^\s@?&#/]+$/.test(email) ? `mailto:${email}` : null;
  }
  if (channel === 'instagram') {
    const handle = brand.instagram.trim().replace(/^@/, '');
    return /^[a-z\d_.]{1,30}$/i.test(handle) ? `https://www.instagram.com/${handle}/` : null;
  }
  if (channel !== 'form' || !brand.website_url) return null;
  return safePublicUrl(brand.website_url);
}

export function safePublicUrl(candidate: string) {
  try {
    const url = new URL(candidate);
    return /^(https?):$/.test(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
