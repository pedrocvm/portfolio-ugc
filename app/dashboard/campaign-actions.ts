'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { parseMoneyToCents } from '@/lib/money';
import { localDay } from '@/lib/time';
import { supabaseServer } from '@/lib/supabase/server';
import { COLLABORATION_STATUS } from '@/modules/production/domain';
import { COMPENSATION, PAYMENT_KINDS } from '@/modules/campaigns/domain';

type FormResult = { error?: string; notice?: string };
const root = '/dashboard/campaigns';
const date = z.union([z.literal(''), z.iso.date()]).transform((value) => value || null);
const short = (limit: number) => z.string().trim().max(limit);
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const amount = z.string().trim()
  .regex(/^\d+(?:[.,]\d{1,2})?$/)
  .transform(parseMoneyToCents)
  .refine((value) => value !== null && value > 0 && value <= 100_000_000_00);

const campaignForm = z.object({
  id: z.uuid(),
  version: z.string().max(64),
  name: short(140).min(1),
  status: z.enum(COLLABORATION_STATUS),
  compensation: z.enum(Object.keys(COMPENSATION) as (keyof typeof COMPENSATION)[]),
  deadline: date,
  format: short(100).default(''),
  cadence: z.enum(['once', 'daily', 'weekly', 'monthly']).default('once'),
  bookedThrough: short(100).default(''),
  deliverables: short(1600),
  nextStep: short(160),
  notes: short(4000),
  brand: short(120).optional(),
});

export async function saveCampaign(_state: FormResult, formData: FormData): Promise<FormResult> {
  await requireUser();
  const parsed = campaignForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: 'Revise o nome, a etapa e a data da campanha.' };
  const entry = parsed.data;
  const db = await supabaseServer();

  if (!entry.version) {
    if (!entry.brand) return { error: 'Informe a marca da campanha.' };
    const { error } = await db.rpc('carolos_create_studio_campaign', {
      campaign_id: entry.id,
      brand_name: entry.brand,
      campaign_title: entry.name,
      campaign_status: entry.status,
      compensation: entry.compensation,
      deadline: entry.deadline,
      deliverables: entry.deliverables,
      next_action: entry.nextStep,
      campaign_notes: entry.notes,
      production_format: entry.format,
      production_cadence: entry.cadence,
      booked_through: entry.bookedThrough,
    });
    if (error?.code === 'P0003') return { error: 'Há mais de uma marca com esse nome no histórico.' };
    if (error) return { error: 'Não foi possível criar a campanha. Tente novamente.' };
    revalidatePath(root);
    revalidatePath('/dashboard/content');
    redirect(`${root}/${entry.id}`);
  }

  const { data: current, error: readError } = await db.from('collaboration')
    .select('closed_at').eq('id', entry.id).eq('updated_at', entry.version).maybeSingle();
  if (readError) return { error: 'Não foi possível confirmar a versão da campanha.' };
  if (!current) return { error: 'A campanha mudou em outra sessão. Recarregue antes de editar.' };
  const { data, error } = await db.from('collaboration').update({
    title: entry.name,
    deadline_at: entry.deadline,
    status: entry.status,
    compensation_model: entry.compensation,
    deliverables_note: entry.deliverables,
    next_step: entry.nextStep,
    notes: entry.notes,
    production_format: entry.format,
    production_cadence: entry.cadence,
    booked_through: entry.bookedThrough,
    closed_at: entry.status === 'closed' ? current.closed_at ?? new Date().toISOString() : null,
  }).eq('id', entry.id).eq('updated_at', entry.version).select('id').maybeSingle();
  if (error) return { error: 'Não foi possível salvar a campanha.' };
  if (!data) return { error: 'A campanha mudou em outra sessão. Recarregue antes de editar.' };
  revalidatePath(root);
  revalidatePath(`${root}/${entry.id}`);
  revalidatePath('/dashboard/content');
  return { notice: 'Campanha salva.' };
}

const paymentForm = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
  version: z.string().max(64),
  kind: z.enum(Object.keys(PAYMENT_KINDS) as (keyof typeof PAYMENT_KINDS)[]),
  amount,
  currency: z.string().regex(/^[A-Z]{3}$/),
  dueAt: date,
  paidAt: date,
  invoiceRef: short(140),
  notes: short(800),
});

export async function saveCampaignPayment(_state: FormResult, formData: FormData): Promise<FormResult> {
  await requireUser();
  const parsed = paymentForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success || parsed.data.amount === null) {
    return { error: 'Informe um valor positivo e revise moeda e datas.' };
  }
  const entry = parsed.data;
  const amountCents = parsed.data.amount;
  if (entry.paidAt && entry.paidAt > localDay(new Date())) return { error: 'A data de recebimento precisa ser hoje ou anterior.' };
  const db = await supabaseServer();
  const { data: campaign, error: campaignError } = await db.from('collaboration')
    .select('id, brand_id, opportunity_id').eq('id', entry.campaignId).maybeSingle();
  if (campaignError || !campaign) return { error: 'Não foi possível encontrar a campanha.' };

  const fields = {
    kind: entry.kind,
    amount_cents: amountCents,
    currency: entry.currency,
    due_at: entry.dueAt,
    paid_at: entry.paidAt,
    status: entry.paidAt ? 'paid' : entry.invoiceRef ? 'invoiced' : 'due',
    invoice_ref: entry.invoiceRef,
    notes: entry.notes,
  };
  if (entry.version) {
    const { data, error } = await db.from('payment').update(fields).eq('id', entry.id)
      .eq('collaboration_id', campaign.id).eq('updated_at', entry.version)
      .neq('status', 'written_off').select('id').maybeSingle();
    if (error) return { error: 'Não foi possível salvar a parcela.' };
    if (!data) return { error: 'A parcela mudou em outra sessão. Recarregue antes de editar.' };
  } else {
    const { error } = await db.from('payment').upsert({
      id: entry.id,
      brand_id: campaign.brand_id,
      opportunity_id: campaign.opportunity_id,
      collaboration_id: campaign.id,
      ...fields,
    }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) return { error: 'Não foi possível registrar a parcela.' };
  }

  refreshPayment(campaign.id);
}

const receiveForm = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
  version: z.string().min(1).max(64),
  paidAt: z.iso.date(),
});

export async function markCampaignPaymentReceived(_state: FormResult, formData: FormData): Promise<FormResult> {
  await requireUser();
  const result = receiveForm.safeParse(Object.fromEntries(formData));
  if (!result.success || result.data.paidAt > localDay(new Date())) {
    return { error: 'Informe a data em que o valor entrou.' };
  }
  const { id, campaignId, version, paidAt } = result.data;
  const db = await supabaseServer();
  const { data, error } = await db.from('payment').update({ status: 'paid', paid_at: paidAt })
    .eq('id', id).eq('collaboration_id', campaignId).eq('updated_at', version)
    .in('status', ['due', 'invoiced']).neq('kind', 'barter').select('id').maybeSingle();
  if (error) return { error: 'Não foi possível registrar o recebimento.' };
  if (!data) return { error: 'A parcela mudou em outra sessão. Confira os dados novamente.' };
  refreshPayment(campaignId);
}

function refreshPayment(campaignId: string): never {
  revalidatePath(`${root}/${campaignId}`);
  revalidatePath(`${root}/finance`);
  revalidatePath('/dashboard/content');
  redirect(`${root}/${campaignId}?saved=payment#pagamentos`);
}

export async function saveMonthlyGoal(_state: FormResult, formData: FormData): Promise<FormResult> {
  await requireUser();
  const month = String(formData.get('month') ?? '');
  const raw = String(formData.get('amount') ?? '').trim();
  const result = raw ? amount.safeParse(raw) : null;
  if (!monthPattern.test(month) || (result && !result.success)) return { error: 'Informe uma meta em euros ou deixe em branco.' };

  const db = await supabaseServer();
  const key = `campaign_revenue_goal:${month}`;
  const { error } = await (result?.success && result.data !== null
    ? db.from('app_setting').upsert({
      key,
      value: result.data,
      description: 'Meta mensal de receita recebida em euros.',
    })
    : db.from('app_setting').delete().eq('key', key));
  if (error) return { error: 'Não foi possível salvar a meta.' };
  revalidatePath(`${root}/finance`);
  return { notice: raw ? 'Meta salva.' : 'Meta removida.' };
}
