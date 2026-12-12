import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { CampaignForm, PaymentForm } from '@/components/dashboard/CampaignForms';
import { requireUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { CAMPAIGN_STEPS, PAYMENT_KINDS, campaignMoney, isOpenCampaign, isOpenPayment, paymentStatus, shortDate } from '@/modules/campaigns/domain';
import { listCampaignPayments, listCampaigns } from '@/modules/campaigns/service';
import { stageLabel } from '@/modules/content-board/domain';
import { listCampaignContent } from '@/modules/content-board/service';

export const dynamic = 'force-dynamic';

export default async function CampaignPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment?: string; received?: string; saved?: string }>;
}) {
  await requireUser();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [campaigns, payments, pieces] = await Promise.all([listCampaigns(), listCampaignPayments(id), listCampaignContent(id)]);
  const campaign = campaigns.find((row) => row.id === id);
  if (!campaign) notFound();
  const today = localDay(new Date());
  const editing = query.payment && payments.find((row) => row.id === query.payment && row.status !== 'written_off');
  const href = `/dashboard/campaigns/${id}`;
  return (
    <div className="cm cpPage">
      <Link className="cpBack" href="/dashboard/campaigns">← Campanhas</Link>
      <header className="cmTop">
        <div><span className="cmEyebrow">{campaign.brandName}</span><h1>{campaign.title}</h1></div>
        <div className="cmTopActions">
          {isOpenCampaign(campaign) && <Link className="cmGhostBtn" href={`/dashboard/content/workshop?campaign=${id}`}>Criar roteiro</Link>}
          <Link className="cmGhostBtn" href={`/dashboard/campaigns?new=1&duplicate=${id}`}>Duplicar</Link>
        </div>
      </header>
      <p className="cpFocusLine"><strong>{CAMPAIGN_STEPS[campaign.status][0]}</strong> <span>{campaign.nextStep || CAMPAIGN_STEPS[campaign.status][1]}</span></p>

      {pieces.length > 0 && (
        <section className="cpPanel" aria-labelledby="campaign-pieces">
          <h2 id="campaign-pieces">Roteiros e peças</h2>
          <ul className="cpRows">
            {pieces.map((piece) => (
              <li key={piece.id}>
                <Link className="cpRow" href={`/dashboard/content?date=${piece.scheduledFor}&piece=${piece.id}`}>
                  <strong>{piece.subject}</strong>
                  <span>{stageLabel(piece.stage)}</span>
                  <span className="cpMeta">{shortDate(piece.scheduledFor)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="cpPanel" id="pagamentos" aria-labelledby="payment-title">
        <div className="cpSectionHead">
          <h2 id="payment-title">Pagamentos</h2>
          <Link className="cmGhostBtn" href={`${href}?payment=new#payment-form`}>Nova parcela</Link>
        </div>
        {query.saved && <p className="cpFeedback" role="status">Parcela salva.</p>}
        {payments.length ? (
          <ul className="cpRows">
            {payments.map((row) => (
              <li className="cpRow" key={row.id}>
                <div><strong>{campaignMoney(row.amountCents, row.currency)}</strong><span className="cpMeta">{row.notes || PAYMENT_KINDS[row.kind]}</span></div>
                <div><strong>{paymentStatus(row, today)}</strong>
                  <span className="cpMeta">{row.paidAt ? `Recebido em ${shortDate(row.paidAt)}` : row.dueAt ? `Vence em ${shortDate(row.dueAt)}` : 'Sem vencimento'}</span>
                </div>
                {row.status !== 'written_off' && (
                  <div className="cpRowLinks">
                    {isOpenPayment(row) && row.kind !== 'barter' && <Link href={`${href}?payment=${row.id}&received=1#payment-form`}>Registrar recebimento</Link>}
                    <Link href={`${href}?payment=${row.id}#payment-form`}>Editar</Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="cpEmpty">Cadastre o valor com a moeda e a data combinadas. Se o pagamento for dividido, cadastre uma parcela por vez.</p>}
        {(query.payment === 'new' || editing) && (
          <div id="payment-form" className="cpInset">
            <div className="cpSectionHead">
              <h3>{query.received ? 'Registrar recebimento' : editing ? 'Editar parcela' : 'Nova parcela'}</h3>
              <Link href={`${href}#pagamentos`}>Cancelar</Link>
            </div>
            <PaymentForm key={query.payment} id={editing ? editing.id : randomUUID()} campaign={campaign}
              row={editing || undefined} today={today} markReceived={query.received === '1' && !!editing} />
          </div>
        )}
      </section>

      <section className="cpPanel" aria-labelledby="campaign-title">
        <h2 id="campaign-title">Produção</h2>
        <CampaignForm id={id} campaign={campaign} />
      </section>
    </div>
  );
}
