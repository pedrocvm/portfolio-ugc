import 'server-only';

import { supabaseServer } from '@/lib/supabase/server';
import { localDay } from '@/lib/time';
import { listCampaignPayments, listCampaigns } from '@/modules/campaigns/service';
import { listContentBoard } from '@/modules/content-board/service';
import { workCues, type Lead, type Task, type Material, type MaterialKind, type StudioBrand } from './domain';

export async function listStudioTasks() {
  const db = await supabaseServer();
  const { data, error } = await db.from('studio_task').select('*')
    .order('due_on', { nullsFirst: false }).order('priority').order('created_at', { ascending: false });
  if (error) throw new Error('Não foi possível carregar as tarefas.');
  return data as Task[];
}

export async function listStudioBrands() {
  const db = await supabaseServer();
  const { data, error } = await db.from('brand')
    .select('id,name,category_primary,country_code,website_url,instagram,contact,notes,status,updated_at,people:contact(name,email)').order('name');
  if (error) throw new Error('Não foi possível carregar as marcas.');
  return data as StudioBrand[];
}

export async function listStudioLeads(includeHistory = false): Promise<Lead[]> {
  const db = await supabaseServer();
  const query = db.from('opportunity')
    .select('id,brand_id,title,stage,source,outreach_channel,first_contact_on,next_action_due_at,next_action_text,workspace_notes,studio_enabled,expected_cash_cents,currency,won_at,updated_at,brand:brand_id(name)')
    .order('updated_at', { ascending: false });
  const { data, error } = await (includeHistory ? query : query.eq('studio_enabled', true));
  if (error) throw new Error('Não foi possível carregar a prospecção.');
  return data.map(({ brand, ...row }) => ({ ...row, brandName: brand?.name ?? 'Marca' }));
}

export async function listStudioMaterials(kinds: MaterialKind[]) {
  const db = await supabaseServer();
  const { data, error } = await db.from('studio_material').select('*')
    .in('kind', kinds).eq('archived', false).order('updated_at', { ascending: false }).limit(80);
  if (error) throw new Error('Não foi possível carregar os materiais.');
  return data as Material[];
}

export async function studioWorkload() {
  const today = localDay(new Date());
  const [campaigns, payments, leads, pieces, tasks] = await Promise.all([
    listCampaigns(), listCampaignPayments(), listStudioLeads(), listContentBoard({ from: today, to: today }), listStudioTasks(),
  ]);
  const existing = new Set(tasks.map((task) => task.source_key));
  const cues = workCues({ today, campaigns, payments, leads, pieces }).filter((cue) => !existing.has(cue.key));
  return { today, campaigns, payments, leads, tasks, cues };
}
