import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { CampaignForm } from '@/components/dashboard/CampaignForms';
import { StudioEmpty, StudioHeader, StudioPanel, StudioTabs } from '@/components/dashboard/studio/Studio';
import { requireUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { CAMPAIGN_STEPS, hasDeliveryDue, isOpenCampaign, shortDate, type Campaign } from '@/modules/campaigns/domain';
import { listCampaigns } from '@/modules/campaigns/service';

export const dynamic = 'force-dynamic';
const root = '/dashboard/campaigns';

const columns = [
  ['Preparação', ['accepted','awaiting_terms','awaiting_product','awaiting_brief']],
  ['Produção', ['production_ready','in_production']],
  ['Entrega e revisão', ['delivered','in_revision']],
  ['Aprovadas', ['approved']],
] as const;

export default async function CampaignsPage({ searchParams }: {
  searchParams: Promise<{ new?: string; duplicate?: string; view?: string; q?: string; month?: string }>;
}) {
  await requireUser();
  const [params, campaigns] = await Promise.all([searchParams, listCampaigns()]);
  const today = localDay(new Date());
  const open = campaigns.filter(isOpenCampaign);
  const template = campaigns.find((campaign) => campaign.id === params.duplicate);
  const view = params.view === 'history' || params.view === 'list' ? params.view : 'board';
  const query = typeof params.q === 'string' ? params.q.trim().toLocaleLowerCase() : '';
  const month = typeof params.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : '';
  const shown = (view === 'history' ? campaigns.filter((campaign) => !isOpenCampaign(campaign)) : open)
    .filter((campaign) => (!query || [campaign.title, campaign.brandName].some((value) => value.toLocaleLowerCase().includes(query))) &&
      (!month || campaign.deadline?.startsWith(month)));
  const overdue = open.filter((campaign) => hasDeliveryDue(campaign) && campaign.deadline && campaign.deadline < today).length;
  function campaignCard(campaign: Campaign) {
    return <li className="stLead" key={campaign.id}>
      <Link href={`${root}/${campaign.id}`}><small>{campaign.brandName}</small><strong>{campaign.title}</strong></Link>
      <small>{CAMPAIGN_STEPS[campaign.status][0]}</small>
      {campaign.deadline && <small className={campaign.deadline < today && hasDeliveryDue(campaign) ? 'stLate' : ''}>{shortDate(campaign.deadline)}</small>}
      {campaign.nextStep && <p>{campaign.nextStep}</p>}
    </li>;
  }

  return <div className="stPage">
    <StudioHeader title="Campanhas" text={overdue ? `${overdue} ${overdue === 1 ? 'entrega atrasada' : 'entregas atrasadas'}` : 'Entregas, datas e próxima ação de cada trabalho.'}
      action={<><Link className="stButton stSecondary" href="/dashboard/campaigns/finance">Abrir financeiro</Link>
        <Link className="stButton" href={root + '?new=1'}>+ Nova campanha</Link></>} />
    {params.new && <StudioPanel title={template ? 'Duplicar campanha' : 'Nova campanha'} action={<Link className="stTextLink" href={root}>Fechar</Link>}>
      <CampaignForm key={template?.id ?? 'new'} id={randomUUID()} template={template} />
    </StudioPanel>}
    <StudioTabs label="Exibição de campanhas" tabs={[
      { label: 'Quadro', href: root, active: view === 'board' },
      { label: 'Lista', href: root + '?view=list', active: view === 'list' },
      { label: 'Histórico', href: root + '?view=history', active: view === 'history' },
    ]} />
    <form className="stSearch" action={root}>
      <input type="hidden" name="view" value={view} />
      <label>Buscar campanha<input name="q" defaultValue={query} type="search" maxLength={120} /></label>
      <label>Mês de entrega<input name="month" type="month" defaultValue={month} /></label>
      <button className="stButton stSecondary">Filtrar</button>
    </form>
    {shown.length === 0 && <StudioEmpty>{view === 'history' ? 'As campanhas concluídas aparecem aqui.' : 'Nenhuma campanha encontrada nesta visão.'}</StudioEmpty>}
    {view === 'board' && <div className="stBoard stCampaignBoard" aria-label="Quadro de campanhas">{columns.map(([label, states]) => {
      const group = shown.filter((campaign) => states.some((state) => state === campaign.status));
      return <section className="stColumn" key={label}><h2>{label} <span>{group.length}</span></h2>
        {group.length > 0 && <ul>{group.map(campaignCard)}</ul>}</section>;
    })}</div>}
    {view !== 'board' && shown.length > 0 && <ul className="stCards">{shown.map(campaignCard)}</ul>}
  </div>;
}
