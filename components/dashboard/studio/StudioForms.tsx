'use client';

import { startTransition, useActionState, useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  actOnCue, archiveMaterial, createCampaignFromLead, moveStudioTask,
  saveStudioBrand, saveStudioLead, saveStudioMaterial, saveStudioTask, type StudioResult,
} from '@/app/dashboard/studio-actions';
import { CAMPAIGN_CURRENCIES, CAMPAIGN_STEPS, type Campaign } from '@/modules/campaigns/domain';
import { MATERIAL_LABEL, STUDIO_CHANNELS, STUDIO_ORIGINS, TASK_STATES,
  type Lead, type Material, type MaterialKind, type StudioBrand, type Task, type TaskState,
} from '@/modules/studio/domain';

const PRIORITIES = [[1, 'Alta'], [2, 'Normal'], [3, 'Baixa']] as const;
export type StudioOption = { id: string; label: string };
type Mutation = (state: StudioResult, data: FormData) => Promise<StudioResult>;

function StudioForm({ submit, button, children, inline = false }: {
  submit: Mutation; button: string; children?: ReactNode; inline?: boolean;
}) {
  const [result, action, pending] = useActionState(submit, {});
  const router = useRouter();
  useEffect(() => {
    if (result.url) router.push(result.url);
  }, [router, result.url]);
  return <form className={inline ? 'stInlineForm' : 'stForm'} action={action} onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }}>
    {children}
    <div className={inline ? undefined : 'stFormEnd'}>
      <button className={inline ? 'stButton stSecondary' : 'stButton'} disabled={pending}>{pending ? 'Aguarde…' : button}</button>
      {result.error && <p className="stFeedback stLate" role="alert">{result.error}</p>}
      {result.notice && <p className="stFeedback" role="status">{result.notice}</p>}
    </div>
  </form>;
}

function RecordFields({ id, version }: { id: string; version?: string }) {
  return <><input type="hidden" name="id" value={id} /><input type="hidden" name="version" value={version ?? ''} /></>;
}

function SelectField({ label, name, options, value, blank, required, locked }: {
  label: string; name: string; options: ReadonlyArray<readonly [string | number, string]>;
  value?: string | number | null; blank?: string; required?: boolean; locked?: boolean;
}) {
  return <label>{label}
    {locked && <input type="hidden" name={name} value={value ?? ''} />}
    <select name={locked ? undefined : name} defaultValue={value ?? ''} disabled={locked} required={required}>
      {blank && <option value="">{blank}</option>}
      {options.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </select>
  </label>;
}

export function TaskForm({ id, item, kind = 'task', date, campaigns }: {
  id: string; item?: Task; kind?: Task['kind']; date?: string; campaigns: StudioOption[];
}) {
  return <StudioForm submit={saveStudioTask} button={kind === 'event' ? 'Salvar compromisso' : 'Salvar tarefa'}>
    <RecordFields id={id} version={item?.updated_at} />
    <input type="hidden" name="kind" value={kind} />
    <label className="stWide">Título<input name="title" defaultValue={item?.title} maxLength={200} required /></label>
    <label>Data<input name="due" type="date" defaultValue={item?.due_on ?? date ?? ''} required={kind === 'event'} /></label>
    <label>Horário<input name="time" type="time" defaultValue={item?.starts_at?.slice(0, 5) ?? ''} /></label>
    <SelectField label="Prioridade" name="priority" options={PRIORITIES} value={item?.priority ?? 2} />
    <SelectField label="Situação" name="state" options={Object.entries(TASK_STATES)} value={item?.state ?? 'open'} />
    <SelectField label="Campanha vinculada" name="campaign" options={campaigns.map(({ id, label }) => [id, label])} blank="Sem vínculo" value={item?.collaboration_id} />
    <label className="stWide">Notas<textarea name="notes" maxLength={5000} rows={3} defaultValue={item?.description} /></label>
  </StudioForm>;
}

export function TaskAction({ task, target, label }: { task: Task; target: TaskState; label: string }) {
  return <StudioForm submit={moveStudioTask.bind(null, task.id, task.updated_at, target)} button={label} inline />;
}

export function CueAction({ cueKey, ignore = false }: { cueKey: string; ignore?: boolean }) {
  return <StudioForm submit={actOnCue.bind(null, cueKey, ignore ? 'dismiss' : 'add')} button={ignore ? 'Dispensar' : 'Adicionar à lista'} inline />;
}

const BRAND_STATUSES = [['active','Ativa'], ['nurture','Para prospectar'], ['archived','Arquivada'], ['blocked','Evitar contato']] as const;

export function BrandForm({ id, brand }: { id: string; brand?: StudioBrand }) {
  return <StudioForm submit={saveStudioBrand} button="Salvar marca">
    <RecordFields id={id} version={brand?.updated_at} />
    <label>Nome<input name="name" defaultValue={brand?.name} maxLength={120} required /></label>
    <label>Nicho<input name="category" defaultValue={brand?.category_primary ?? ''} maxLength={80} placeholder="Ex. Apps de produtividade" /></label>
    <label>País (código de 2 letras)<input name="country" defaultValue={brand?.country_code ?? ''} maxLength={2} placeholder="PT" /></label>
    <label>Site ou formulário<input name="website" type="url" defaultValue={brand?.website_url ?? ''} maxLength={500} placeholder="https://" /></label>
    <label>Instagram<input name="handle" defaultValue={brand?.instagram} maxLength={100} placeholder="@perfil" /></label>
    <label>Contato ou e-mail<input name="contact" defaultValue={brand?.contact} maxLength={150} /></label>
    <SelectField label="Situação" name="status" options={BRAND_STATUSES} value={brand?.status ?? 'nurture'} />
    <label className="stWide">Notas<textarea name="notes" rows={3} maxLength={5000} defaultValue={brand?.notes} /></label>
  </StudioForm>;
}

const LEAD_STAGES = [
  ['discovered', 'Prospecção'], ['qualified', 'Qualificada'], ['outreach','Contato iniciado'], ['replied','Resposta recebida'],
  ['commercial_qualification','Em avaliação'], ['proposal','Proposta enviada'], ['negotiation','Negociação'],
  ['won','Contratada'], ['lost','Perdida'], ['nurture','Em pausa'],
] as const;

export function LeadForm({ id, lead, brands, defaultBrand, defaultChannel }: {
  id: string; lead?: Lead; brands: StudioOption[]; defaultBrand?: string; defaultChannel?: string;
}) {
  const sources: Array<[string, string]> = Object.entries(STUDIO_ORIGINS);
  if (lead?.source && !Object.hasOwn(STUDIO_ORIGINS, lead.source)) sources.push([lead.source, lead.source]);
  const currencies: string[] = [...CAMPAIGN_CURRENCIES];
  if (lead && !currencies.includes(lead.currency)) currencies.push(lead.currency);
  return <StudioForm submit={saveStudioLead} button={lead && !lead.studio_enabled ? "Trazer para o quadro" : "Salvar oportunidade"}>
    <RecordFields id={id} version={lead?.updated_at} />
    <SelectField label="Marca" name="brand" options={brands.map(({ id, label }) => [id, label])}
      blank="Selecione" value={lead?.brand_id ?? defaultBrand} required locked={Boolean(lead)} />
    <label>Assunto<input name="title" defaultValue={lead?.title} maxLength={140} required placeholder="Ex. Demonstração do app" /></label>
    <SelectField label="Origem" name="source" options={sources} blank="Selecione" value={lead?.source ?? 'outbound'} />
    <SelectField label="Canal" name="channel" options={Object.entries(STUDIO_CHANNELS)} blank="Selecione" value={lead?.outreach_channel || defaultChannel} />
    <SelectField label="Etapa" name="stage" options={LEAD_STAGES} value={lead?.stage ?? 'discovered'} />
    <label>Primeiro contato<input name="firstContact" type="date" defaultValue={lead?.first_contact_on ?? ''} /></label>
    <label>Retomar em<input name="followup" type="date" defaultValue={lead?.next_action_due_at?.slice(0, 10) ?? ''} /></label>
    <label>Próxima ação<input name="nextStep" maxLength={180} defaultValue={lead?.next_action_text} /></label>
    <label>Valor em negociação<input name="cash" maxLength={16} inputMode="decimal" defaultValue={lead?.expected_cash_cents == null ? '' : (lead.expected_cash_cents / 100).toFixed(2)} /></label>
    <SelectField label="Moeda" name="currency" options={currencies.map((currency) => [currency, currency])} value={lead?.currency ?? 'EUR'} />
    <label className="stWide">Notas<textarea name="notes" rows={3} maxLength={5000} defaultValue={lead?.workspace_notes} /></label>
  </StudioForm>;
}

export function StartCampaign({ lead }: { lead: Lead }) {
  return <StudioForm submit={createCampaignFromLead.bind(null, lead.id)} button="Abrir campanha" inline />;
}

export function MaterialForm({ id, kind, item, brands = [], campaigns = [], brand, campaign, draft }: {
  id: string; kind: MaterialKind; item?: Material; brands?: StudioOption[]; campaigns?: Campaign[];
  brand?: string; campaign?: string; draft?: string;
}) {
  return <StudioForm submit={saveStudioMaterial} button={kind === 'help' ? 'Registrar pedido' : 'Salvar ' + MATERIAL_LABEL[kind].toLowerCase()}>
    <RecordFields id={id} version={item?.updated_at} />
    <input type="hidden" name="kind" value={kind} />
    <label className="stWide">Título<input name="title" defaultValue={item?.title} maxLength={200} required /></label>
    {brands.length ? <SelectField label="Marca" name="brand" options={brands.map(({ id, label }) => [id, label])}
      blank="Sem vínculo" value={item?.brand_id ?? brand} /> : <input name="brand" type="hidden" value={item?.brand_id ?? ''} />}
    {campaigns.length ? <SelectField label="Campanha" name="campaign" options={campaigns.map((row) => [row.id, row.title + ' · ' + CAMPAIGN_STEPS[row.status][0]])}
      blank="Sem vínculo" value={item?.collaboration_id ?? campaign} /> : <input name="campaign" type="hidden" value={item?.collaboration_id ?? ''} />}
    {kind === 'resource' ? <label className="stWide">Link<input name="link" type="url" maxLength={700} defaultValue={item?.link_url} placeholder="https://" /></label>
      : <input name="link" type="hidden" value={item?.link_url ?? ''} />}
    <label className="stWide">{kind === 'resource' ? 'Anotações' : 'Texto'}<textarea name="body" rows={kind === 'resource' || kind === 'help' ? 4 : 12}
      maxLength={30000} defaultValue={item?.body ?? draft} /></label>
  </StudioForm>;
}

export function MaterialArchive({ item, route }: { item: Material; route: string }) {
  return <StudioForm submit={archiveMaterial.bind(null, item.id, item.updated_at, route)} button="Arquivar" inline />;
}

export function CopyMaterial({ body }: { body: string }) {
  const [state, copy] = useActionState(async () => {
    try {
      await navigator.clipboard.writeText(body);
      return 'Texto copiado.';
    } catch {
      return 'Selecione e copie o texto manualmente.';
    }
  }, '');
  return <form action={copy} className="stInlineForm"><button className="stButton stSecondary">Copiar texto</button>
    {state && <p role="status" className="stFeedback">{state}</p>}
  </form>;
}

export function PrintMaterial() {
  return <button className="stButton stSecondary" type="button" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>;
}
