'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { parseMoneyToCents } from '@/lib/money';
import { supabaseServer } from '@/lib/supabase/server';
import { normalizeName, normalizeHandle } from '@/modules/brands/identity';
import { startCollaboration } from '@/modules/production/service';
import { studioWorkload } from '@/modules/studio/service';
import { safePublicUrl } from '@/modules/studio/domain';

export type StudioResult = { error?: string; notice?: string; url?: string };
const short = (limit: number) => z.string().trim().max(limit);
const blankDate = z.union([z.literal(''), z.iso.date()]).transform((value) => value || null);
const blankUuid = z.union([z.literal(''), z.uuid()]).transform((value) => value || null);
const taskStates = ['open', 'doing', 'done', 'archived'] as const;
const paths = ['/dashboard', '/dashboard/tasks', '/dashboard/agenda', '/dashboard/brands', '/dashboard/prospects', '/dashboard/outreach'];

function refresh() {
  for (const path of paths) revalidatePath(path);
}

const taskSchema = z.object({
  id: z.uuid(), version: z.string().max(64), title: short(200).min(1), notes: short(5000),
  kind: z.enum(['task', 'event']), state: z.enum(taskStates), due: blankDate, campaign: blankUuid,
  priority: z.coerce.number().int().min(1).max(3),
  time: z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$|^$/).transform((value) => value || null),
});

export async function saveStudioTask(_state: StudioResult, formData: FormData): Promise<StudioResult> {
  await requireUser();
  const input = taskSchema.safeParse(Object.fromEntries(formData));
  if (!input.success || (input.data.kind === 'event' && !input.data.due)) return { error: 'Informe o título e a data do compromisso.' };
  const entry = input.data;
  const db = await supabaseServer();
  const fields = {
    title: entry.title, description: entry.notes, kind: entry.kind, state: entry.state,
    priority: entry.priority, due_on: entry.due, starts_at: entry.due ? entry.time : null,
    collaboration_id: entry.campaign, done_at: entry.state === 'done' ? new Date().toISOString() : null,
  };
  if (entry.version) {
    const { data, error } = await db.from('studio_task').update(fields).eq('id', entry.id)
      .eq('updated_at', entry.version).select('id').maybeSingle();
    if (error || !data) return { error: 'O item mudou ou não pôde ser salvo. Atualize a página.' };
  } else {
    const { error } = await db.from('studio_task').upsert({ id: entry.id, ...fields }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) return { error: 'Não foi possível criar o item.' };
  }
  refresh();
  return { notice: entry.kind === 'event' ? 'Compromisso salvo.' : 'Tarefa salva.', url: entry.kind === 'event' ? '/dashboard/agenda' : '/dashboard/tasks' };
}

export async function moveStudioTask(id: string, version: string, state: string): Promise<StudioResult> {
  await requireUser();
  const parsed = z.object({ id: z.uuid(), version: short(64).min(1), state: z.enum(taskStates) }).safeParse({ id, version, state });
  if (!parsed.success) return { error: 'Etapa inválida.' };
  const db = await supabaseServer();
  const { data, error } = await db.from('studio_task').update({
    state, done_at: state === 'done' ? new Date().toISOString() : null,
  }).eq('id', id).eq('updated_at', version).select('id').maybeSingle();
  if (error || !data) return { error: 'O item mudou em outra sessão ou está indisponível.' };
  refresh();
  return { notice: 'Tarefa atualizada.' };
}

export async function actOnCue(key: string, decision: 'add' | 'dismiss'): Promise<StudioResult> {
  await requireUser();
  if (typeof key !== 'string' || key.length > 130 || !['add', 'dismiss'].includes(decision)) return { error: 'Ação inválida.' };
  const { cues } = await studioWorkload();
  const cue = cues.find((item) => item.key === key);
  if (!cue) return { error: 'Esta sugestão já foi tratada ou deixou de estar em aberto.' };
  const db = await supabaseServer();
  const { error } = await db.from('studio_task').upsert({
    source_key: cue.key, title: cue.title, description: cue.context, due_on: cue.date,
    collaboration_id: cue.campaignId ?? null, state: decision === 'add' ? 'open' : 'archived', priority: 1,
  }, { onConflict: 'source_key', ignoreDuplicates: true });
  if (error) return { error: 'Não foi possível registrar a ação.' };
  refresh();
  return { notice: decision === 'add' ? 'Adicionada à lista.' : 'Sugestão arquivada.' };
}

const brandSchema = z.object({
  id: z.uuid(), version: short(64), name: short(120).min(1), category: short(80), country: short(2),
  website: short(500), handle: short(100), contact: short(150), notes: short(5000),
  status: z.enum(['active','nurture','archived','blocked']),
});

export async function saveStudioBrand(_state: StudioResult, formData: FormData): Promise<StudioResult> {
  await requireUser();
  const input = brandSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: 'Confira o nome e os dados da marca.' };
  const entry = input.data;
  const website = entry.website ? safePublicUrl(entry.website) : null;
  if (entry.website && !website) return { error: 'Use o endereço completo do site, começando com https://.' };
  const fields = {
    name: entry.name, normalized_name: normalizeName(entry.name), category_primary: entry.category || null,
    country_code: entry.country.toUpperCase() || null, website_url: website,
    instagram: normalizeHandle(entry.handle) ?? '', contact: entry.contact, notes: entry.notes, status: entry.status,
  };
  const db = await supabaseServer();
  if (entry.version) {
    const { data, error } = await db.from('brand').update(fields).eq('id', entry.id).eq('updated_at', entry.version).select('id').maybeSingle();
    if (error || !data) return { error: 'A marca mudou ou não pôde ser salva. Atualize a página.' };
  } else {
    const { data: existing, error: readError } = await db.from('brand').select('id').eq('normalized_name', fields.normalized_name).limit(1);
    if (readError) return { error: 'Não consegui conferir se a marca já existe.' };
    if (existing.length && existing[0].id !== entry.id) return { error: 'Já existe uma marca com esse nome. Abra o cadastro existente.' };
    if (!existing.length) {
      const { error } = await db.from('brand').insert({ id: entry.id, ...fields, source: 'studio' });
      if (error) {
        const { data: saved } = await db.from('brand').select('id').eq('id', entry.id).maybeSingle();
        if (!saved) return { error: 'Não foi possível cadastrar a marca.' };
      }
    }
  }
  refresh();
  return { notice: 'Marca salva.', url: '/dashboard/brands' };
}

const leadSchema = z.object({
  id: z.uuid(), version: short(64), title: short(140).min(1), brand: z.uuid(),
  stage: z.enum(['discovered','qualified','outreach','replied','commercial_qualification','proposal','negotiation','won','lost','nurture']),
  source: short(70), channel: short(40), firstContact: blankDate, followup: blankDate,
  nextStep: short(180), notes: short(5000), cash: short(16),
  currency: z.string().regex(/^[A-Z]{3}$/),
});

export async function saveStudioLead(_state: StudioResult, formData: FormData): Promise<StudioResult> {
  await requireUser();
  const input = leadSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: 'Confira marca, assunto e datas.' };
  const entry = input.data;
  const cash = entry.cash && /^\d{1,7}(?:[.,]\d{1,2})?$/.test(entry.cash) ? parseMoneyToCents(entry.cash) : null;
  if (entry.cash && cash === null) return { error: 'Informe o valor no formato 200,00.' };
  const today = localDay(new Date());
  if (entry.firstContact && entry.firstContact > today) return { error: 'O primeiro contato precisa ter ocorrido até hoje.' };
  const db = await supabaseServer();
  const fields = {
    brand_id: entry.brand, title: entry.title, stage: entry.stage, source: entry.source,
    outreach_channel: entry.channel, first_contact_on: entry.firstContact,
    next_action_due_at: entry.followup ? `${entry.followup}T12:00:00Z` : null,
    next_action_text: entry.nextStep, workspace_notes: entry.notes, expected_cash_cents: cash,
    studio_enabled: true,
    currency: entry.currency, last_activity_at: new Date().toISOString(),
  };
  if (entry.version) {
    const { data: old } = await db.from('opportunity').select('brand_id,won_at,lost_at')
      .eq('id', entry.id).eq('updated_at', entry.version).maybeSingle();
    if (!old || old.brand_id !== entry.brand) return { error: 'Atualize a página e confira os dados dessa oportunidade.' };
    const { data, error } = await db.from('opportunity').update({
      ...fields, won_at: entry.stage === 'won' ? old.won_at ?? new Date().toISOString() : null,
      lost_at: entry.stage === 'lost' ? old.lost_at ?? new Date().toISOString() : null,
    }).eq('id', entry.id).eq('updated_at', entry.version).select('id').maybeSingle();
    if (error || !data) return { error: 'Não foi possível salvar. Atualize a página e tente novamente.' };
  } else {
    const { error } = await db.from('opportunity').upsert({
      id: entry.id, ...fields, won_at: entry.stage === 'won' ? new Date().toISOString() : null,
      lost_at: entry.stage === 'lost' ? new Date().toISOString() : null,
    }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) return { error: 'Não foi possível cadastrar o contato.' };
  }
  refresh();
  return { notice: 'Oportunidade salva.', url: '/dashboard/prospects' };
}

export async function createCampaignFromLead(id: string): Promise<StudioResult> {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return { error: 'Oportunidade inválida.' };
  const result = await startCollaboration(id, user.app.id);
  let campaignId = result.id;
  if (!campaignId) {
    const db = await supabaseServer();
    const { data } = await db.from('collaboration').select('id').eq('opportunity_id', id).maybeSingle();
    campaignId = data?.id;
  }
  if (!campaignId) return { error: result.error ?? 'Não foi possível abrir a campanha.' };
  refresh();
  revalidatePath('/dashboard/campaigns');
  return { url: `/dashboard/campaigns/${campaignId}`, notice: 'Campanha aberta.' };
}

const materialSchema = z.object({
  id: z.uuid(), version: short(64), title: short(200).min(1), body: short(30000), link: short(700),
  kind: z.enum(['pitch','script','contract','resource','help']), brand: blankUuid, campaign: blankUuid,
});

export async function saveStudioMaterial(_state: StudioResult, formData: FormData): Promise<StudioResult> {
  await requireUser();
  const input = materialSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: 'Confira título e texto.' };
  const entry = input.data;
  const link = entry.link && safePublicUrl(entry.link);
  if (entry.link && !link) return { error: 'Use um link começando com https://.' };
  const fields = {
    kind: entry.kind, title: entry.title, body: entry.body, link_url: link || '',
    brand_id: entry.brand, collaboration_id: entry.campaign,
  };
  const db = await supabaseServer();
  if (entry.version) {
    const { data, error } = await db.from('studio_material').update(fields)
      .eq('id', entry.id).eq('updated_at', entry.version).eq('kind', entry.kind).select('id').maybeSingle();
    if (error || !data) return { error: 'O material mudou em outra sessão. Atualize a página.' };
  } else {
    const { error } = await db.from('studio_material').upsert({ id: entry.id, ...fields }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) return { error: 'Não foi possível guardar o material.' };
  }
  const route = entry.kind === 'script' ? '/dashboard/content/workshop'
    : entry.kind === 'resource' || entry.kind === 'help' ? '/dashboard/help' : '/dashboard/prospects/tools';
  revalidatePath(route);
  const tab = entry.kind === 'help' ? '?tab=support' : entry.kind === 'contract' ? '?tab=contract' : '';
  return { notice: 'Material salvo.', url: route + tab };
}

export async function archiveMaterial(id: string, version: string, route: string): Promise<StudioResult> {
  await requireUser();
  if (!z.uuid().safeParse(id).success || version.length > 64) return { error: 'Material inválido.' };
  const db = await supabaseServer();
  const { data, error } = await db.from('studio_material').update({ archived: true })
    .eq('id', id).eq('updated_at', version).select('id').maybeSingle();
  if (error || !data) return { error: 'O material mudou em outra sessão. Atualize a página.' };
  if (['/dashboard/content/workshop','/dashboard/help','/dashboard/prospects/tools'].includes(route)) revalidatePath(route);
  return { notice: 'Material arquivado.' };
}
