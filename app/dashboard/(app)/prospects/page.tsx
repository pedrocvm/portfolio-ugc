import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { campaignMoney, shortDate } from '@/modules/campaigns/domain';
import { openLead, STUDIO_ORIGINS, STUDIO_PIPELINE, type Lead } from '@/modules/studio/domain';
import { listStudioBrands, listStudioLeads } from '@/modules/studio/service';
import { StudioEmpty, StudioHeader, StudioPanel, StudioTabs } from '@/components/dashboard/studio/Studio';
import { LeadForm, StartCampaign } from '@/components/dashboard/studio/StudioForms';

export const dynamic = 'force-dynamic';
const root = '/dashboard/prospects';

export default async function ProspectsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; origin?: string; new?: string; edit?: string; brand?: string; channel?: string; view?: string; due?: string }>;
}) {
  await requireUser();
  const [params, leads, brands] = await Promise.all([searchParams, listStudioLeads(true), listStudioBrands()]);
  const q = (typeof params.q === 'string' ? params.q : '').trim().toLocaleLowerCase();
  const origin = params.origin && Object.hasOwn(STUDIO_ORIGINS, params.origin) ? params.origin : '';
  const today = localDay(new Date());
  const editing = leads.find((lead) => lead.id === params.edit);
  const history = params.view === 'history';
  const archives = params.view === 'archive';
  const dueOnly = params.due === '1';
  const shown = leads.filter((lead) => (history ? !lead.studio_enabled : lead.studio_enabled && (archives === ['lost','nurture'].includes(lead.stage))) &&
    (!origin || lead.source === origin) && (!q || [lead.brandName, lead.title].some((value) => value.toLocaleLowerCase().includes(q))) &&
    (!dueOnly || (openLead(lead) && lead.next_action_due_at && localDay(lead.next_action_due_at) <= today)));
  const options = brands.filter((brand) => brand.id === editing?.brand_id || !['archived','blocked'].includes(brand.status))
    .map(({ id, name }) => ({ id, label: name }));

  function leadCard(lead: Lead) {
    const due = lead.next_action_due_at && localDay(lead.next_action_due_at);
    return <li key={lead.id} className="stLead">
      <Link href={`${root}?edit=${lead.id}${history ? '&view=history' : ''}`}><small>{lead.brandName}</small><strong>{lead.title}</strong></Link>
      {due && <small className={due < today && openLead(lead) ? 'stLate' : ''}>Retorno em {shortDate(due)}</small>}
      {lead.expected_cash_cents !== null && <small>{campaignMoney(lead.expected_cash_cents, lead.currency)}</small>}
      {lead.next_action_text && <p>{lead.next_action_text}</p>}
      {history && <small>{STUDIO_PIPELINE.find((column) => column.stages.some((stage) => stage === lead.stage))?.label ?? (lead.stage === 'lost' ? 'Perdida' : 'Em pausa')}</small>}
      {lead.stage === 'won' && lead.studio_enabled && <StartCampaign lead={lead} />}
    </li>;
  }

  return <div className="stPage">
    <StudioHeader title="Prospecção" text="Acompanhe cada negociação do primeiro contato ao contrato fechado."
      action={<Link className="stButton" href={`${root}?new=1`}>+ Nova oportunidade</Link>} />
    {(params.new || editing) && <StudioPanel title={editing ? 'Editar oportunidade' : 'Nova oportunidade'} action={<Link className="stTextLink" href={root}>Fechar</Link>}>
      {editing && !editing.studio_enabled && <p className="stHint">Revise o assunto e a data de retorno antes de trazer o contato para o quadro Tech Canvas.</p>}
      {options.length ? <LeadForm key={editing?.id ?? 'new'} id={editing?.id ?? randomUUID()} lead={editing} brands={options}
        defaultBrand={options.find((option) => option.id === params.brand)?.id} defaultChannel={params.channel} />
        : <StudioEmpty>Cadastre uma <Link className="stTextLink" href="/dashboard/brands?new=1">marca</Link> para abrir uma oportunidade.</StudioEmpty>}
    </StudioPanel>}
    <StudioTabs label="Exibição da prospecção" tabs={[
      { label: 'Quadro', href: root, active: !archives && !dueOnly && !history },
      { label: 'Retornos a fazer', href: root + '?due=1', active: dueOnly },
      { label: 'Arquivo', href: root + '?view=archive', active: archives },
      { label: 'Histórico anterior', href: root + '?view=history', active: history },
    ]} />
    <form className="stSearch" action={root}>
      {(archives || history) && <input type="hidden" name="view" value={params.view} />}
      {dueOnly && <input type="hidden" name="due" value="1" />}
      <label>Buscar oportunidade<input name="q" type="search" maxLength={120} defaultValue={q} /></label>
      <label>Origem<select name="origin" defaultValue={origin}><option value="">Todas</option>
        {Object.entries(STUDIO_ORIGINS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <button className="stButton stSecondary">Filtrar</button>
    </form>
    {!archives && !history && !shown.length && <StudioEmpty>{dueOnly ? 'Nenhum retorno pendente.' : <>Cadastre uma oportunidade Tech Canvas ou escolha um contato no <Link className="stTextLink" href={root + '?view=history'}>histórico anterior</Link>.</>}</StudioEmpty>}
    {archives || history ? (shown.length ? <ul className="stCards">{shown.map(leadCard)}</ul> : <StudioEmpty>Nenhuma oportunidade nesta visão.</StudioEmpty>)
      : <div className="stBoard" aria-label="Quadro de prospecção">{STUDIO_PIPELINE.map((column) => {
        const items = shown.filter((lead) => column.stages.some((stage) => stage === lead.stage));
        return <section className="stColumn" key={column.id}><h2>{column.label} <span>{items.length}</span></h2>
          {items.length > 0 && <ul>{items.map(leadCard)}</ul>}</section>;
      })}</div>}
  </div>;
}
