import 'server-only';

import { supabaseServer } from '@/lib/supabase/server';
import type { Campaign, CampaignPayment } from './domain';

export async function listCampaigns(): Promise<Campaign[]> {
  const db = await supabaseServer();
  const { data, error } = await db.from('collaboration')
    .select('id, brand_id, title, status, compensation_model, deadline_at, deliverables_note, next_step, notes, production_format, production_cadence, booked_through, updated_at, brand:brand_id(name)')
    .order('deadline_at', { nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error('Não foi possível carregar as campanhas.');
  return data.map((row) => ({
    id: row.id,
    brandId: row.brand_id,
    brandName: row.brand?.name ?? 'Marca',
    title: row.title || row.brand?.name || 'Campanha',
    status: row.status as Campaign['status'],
    compensation: row.compensation_model as Campaign['compensation'],
    deadline: row.deadline_at,
    deliverables: row.deliverables_note,
    nextStep: row.next_step,
    notes: row.notes,
    format: row.production_format,
    cadence: row.production_cadence,
    bookedThrough: row.booked_through,
    updatedAt: row.updated_at,
  }));
}

export async function listCampaignPayments(campaignId?: string): Promise<CampaignPayment[]> {
  const db = await supabaseServer();
  const rows: CampaignPayment[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const query = db.from('payment')
      .select('id, collaboration_id, kind, amount_cents, currency, due_at, paid_at, status, invoice_ref, notes, updated_at, brand:brand_id(name)')
      .order('due_at', { nullsFirst: false }).order('id')
      .range(offset, offset + pageSize - 1);
    const { data, error } = await (campaignId ? query.eq('collaboration_id', campaignId) : query);
    if (error) throw new Error('Não foi possível carregar as parcelas.');
    rows.push(...data.map((row) => ({
      id: row.id,
      campaignId: row.collaboration_id,
      brandName: row.brand?.name ?? 'Marca',
      kind: row.kind as CampaignPayment['kind'],
      amountCents: row.amount_cents,
      currency: /^[A-Z]{3}$/.test(row.currency) ? row.currency : 'XXX',
      status: row.status as CampaignPayment['status'],
      dueAt: row.due_at,
      paidAt: row.paid_at,
      invoiceRef: row.invoice_ref,
      notes: row.notes,
      updatedAt: row.updated_at,
    })));
    if (data.length < pageSize) return rows;
  }
}

export async function loadRevenueGoal(month: string) {
  const db = await supabaseServer();
  const { data, error } = await db.from('app_setting').select('value')
    .eq('key', `campaign_revenue_goal:${month}`).maybeSingle();
  if (error) throw new Error('Não foi possível carregar a meta do mês.');
  return typeof data?.value === 'number' && Number.isSafeInteger(data.value) ? data.value : null;
}
