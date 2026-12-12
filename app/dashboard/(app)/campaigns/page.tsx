import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { CampaignForm } from '@/components/dashboard/CampaignForms';
import { requireUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { CAMPAIGN_STEPS, hasDeliveryDue, isOpenCampaign, shortDate } from '@/modules/campaigns/domain';
import { listCampaigns } from '@/modules/campaigns/service';

export const dynamic = 'force-dynamic';

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; view?: string }>;
}) {
  await requireUser();
  const [{ new: create, view }, campaigns] = await Promise.all([searchParams, listCampaigns()]);
  const today = localDay(new Date());
  const open = campaigns.filter(isOpenCampaign);
  const late = open.filter((row) => hasDeliveryDue(row) && row.deadline && row.deadline < today);
  const visible = view === 'history' ? campaigns.filter((row) => !isOpenCampaign(row)) : open;

  return (
    <div className="cm cpPage">
      <header className="cmTop">
        <div><h1>Campanhas</h1><p className="cpDescription">Entregas, datas e próxima ação de cada trabalho.</p></div>
        <div className="cmTopActions">
          <Link className="cmGhostBtn" href="/dashboard/campaigns/finance">Abrir financeiro</Link>
          {!create && <Link className="cmPrimary" href="/dashboard/campaigns?new=1">Nova campanha</Link>}
        </div>
      </header>

      {create && (
        <section className="cpPanel" aria-labelledby="create-campaign">
          <div className="cpSectionHead">
            <h2 id="create-campaign">Cadastrar uma campanha</h2>
            <Link href="/dashboard/campaigns">Cancelar</Link>
          </div>
          <CampaignForm id={randomUUID()} />
        </section>
      )}

      <div className="cpSectionHead">
        <nav className="cpFilter" aria-label="Campanhas por situação">
          <Link href="/dashboard/campaigns" aria-current={view !== 'history' ? 'page' : undefined}>Abertas <b>{open.length}</b></Link>
          <Link href="/dashboard/campaigns?view=history" aria-current={view === 'history' ? 'page' : undefined}>Histórico</Link>
        </nav>
        {late.length > 0 && <span className="cpLate">{late.length} {late.length === 1 ? 'entrega atrasada' : 'entregas atrasadas'}</span>}
      </div>

      {visible.length ? (
        <ul className="cpRows">
          {visible.map((row) => (
            <li key={row.id}>
              <Link className="cpRow" href={`/dashboard/campaigns/${row.id}`}>
                <div><span className="cpMeta">{row.brandName}</span><strong>{row.title}</strong></div>
                <div><span className="cpMeta">{CAMPAIGN_STEPS[row.status][0]}</span><span>{row.nextStep || CAMPAIGN_STEPS[row.status][1]}</span></div>
                <span className={row.deadline && row.deadline < today && hasDeliveryDue(row) ? 'cpLate' : 'cpMeta'}>
                  {row.deadline ? shortDate(row.deadline) : 'Sem prazo'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="cpEmpty">{view === 'history' ? 'As campanhas concluídas aparecem aqui.' : 'Cadastre um trabalho confirmado para acompanhar as entregas e os valores.'}</p>}
    </div>
  );
}
