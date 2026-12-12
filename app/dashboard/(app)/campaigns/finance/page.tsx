import Link from 'next/link';
import { GoalForm } from '@/components/dashboard/CampaignForms';
import { requireUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { PAYMENT_KINDS, campaignMoney, financeSummary, isOpenPayment, paymentStatus, shortDate } from '@/modules/campaigns/domain';
import { listCampaignPayments, listCampaigns, loadRevenueGoal } from '@/modules/campaigns/service';

export const dynamic = 'force-dynamic';

const href = '/dashboard/campaigns/finance';
const months = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default async function FinancePage({ searchParams }: {
  searchParams: Promise<{ month?: string; view?: string }>;
}) {
  await requireUser();
  const query = await searchParams;
  const today = localDay(new Date());
  const month = query.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) ? query.month : today.slice(0, 7);
  const monthLabel = months.format(new Date(`${month}-01T12:00:00Z`));
  const [rows, campaigns, goal] = await Promise.all([listCampaignPayments(), listCampaigns(), loadRevenueGoal(month)]);
  const labels = new Map(campaigns.map((row) => [row.id, row.title]));
  const totals = financeSummary(rows, month, today);
  const receivedEur = totals.find((entry) => entry.currency === 'EUR')?.received ?? 0;
  const visible = query.view === 'received'
    ? rows.filter((row) => row.status === 'paid' && row.paidAt?.startsWith(month))
    : rows.filter(isOpenPayment);
  return (
    <div className="cm cpPage">
      <header className="cmTop">
        <div><h1>Financeiro</h1><p className="cpDescription">Veja o que entrou, o que falta receber e o que passou do prazo.</p></div>
        <a className="cmGhostBtn" href={`${href}/export?month=${month}`}>Exportar CSV</a>
      </header>

      <div className="cpSectionHead">
        <h2 className="cpMonth">{monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}</h2>
        <form className="cpMonthForm" method="get" action={href}>
          <label htmlFor="finance-month">Mês</label>
          <input type="month" id="finance-month" name="month" defaultValue={month} required />
          <button className="cmGhostBtn">Ver mês</button>
        </form>
      </div>

      <div className="cpFinanceGrid">
        <section className="cpPanel" aria-labelledby="finance-summary">
          <h2 id="finance-summary">Resumo por moeda</h2>
          {totals.length ? totals.map((tot) => (
            <div className="cpCurrency" key={tot.currency}>
              <h3>{tot.currency}</h3>
              <dl className="cpTotals">
                <div><dt>Recebido no mês</dt><dd>{campaignMoney(tot.received, tot.currency)}</dd></div>
                <div><dt>Em aberto no mês</dt><dd>{campaignMoney(tot.dueInMonth, tot.currency)}</dd></div>
                <div><dt>Total em aberto</dt><dd>{campaignMoney(tot.open, tot.currency)}</dd></div>
                <div><dt>Em atraso até hoje</dt><dd className={tot.overdue ? 'cpLate' : ''}>{campaignMoney(tot.overdue, tot.currency)}</dd></div>
              </dl>
              {(tot.reimbursements > 0 || tot.barter > 0 || tot.undated > 0) && (
                <ul className="cpFinanceNotes">
                  {tot.undated > 0 && <li>{campaignMoney(tot.undated, tot.currency)} em aberto sem vencimento</li>}
                  {tot.reimbursements > 0 && <li>{campaignMoney(tot.reimbursements, tot.currency)} em reembolsos em aberto ou recebidos no mês</li>}
                  {tot.barter > 0 && <li>{campaignMoney(tot.barter, tot.currency)} em permutas em aberto ou concluídas no mês</li>}
                </ul>
              )}
            </div>
          )) : <p className="cpEmpty">Cadastre os valores na campanha para acompanhar o financeiro aqui.</p>}
        </section>

        <section className="cpPanel cpGoal" aria-labelledby="goal-title">
          <h2 id="goal-title">Meta do mês</h2>
          <p>A meta acompanha cachês e direitos de uso recebidos em euros.</p>
          {goal && goal > 0 ? (
            <div className="cpGoalValue">
              <strong>{campaignMoney(receivedEur, 'EUR')}</strong>
              <span>de {campaignMoney(goal, 'EUR')}</span>
              <progress max={goal} value={Math.min(receivedEur, goal)} aria-label="Progresso da meta mensal" />
              <span>{receivedEur >= goal ? 'Meta atingida' : `Faltam ${campaignMoney(goal - receivedEur, 'EUR')}`}</span>
            </div>
          ) : <p className="cpEmpty">Defina a meta se quiser acompanhar o progresso deste mês.</p>}
          <GoalForm key={month} month={month} amount={goal} />
        </section>
      </div>

      <section className="cpPanel" aria-labelledby="finance-parcels">
        <div className="cpSectionHead">
          <h2 id="finance-parcels">Parcelas</h2>
          <nav className="cpFilter" aria-label="Parcelas por situação">
            <Link href={`${href}?month=${month}`} aria-current={query.view !== 'received' ? 'page' : undefined}>Em aberto</Link>
            <Link href={`${href}?month=${month}&view=received`} aria-current={query.view === 'received' ? 'page' : undefined}>Recebidas no mês</Link>
          </nav>
        </div>
        {visible.length ? (
          <ul className="cpRows">
            {visible.map((row) => {
              const date = row.paidAt ?? row.dueAt;
              return (
              <li className="cpRow" key={row.id}>
                <div>
                  <span className="cpMeta">{row.brandName}</span>
                  <strong>{(row.campaignId && labels.get(row.campaignId)) || PAYMENT_KINDS[row.kind]}</strong>
                </div>
                <div>
                  <strong>{campaignMoney(row.amountCents, row.currency)}</strong>
                  <span className="cpMeta">{PAYMENT_KINDS[row.kind]} · {paymentStatus(row, today)}{date ? ` · ${shortDate(date)}` : ''}</span>
                </div>
                {row.campaignId && <Link href={isOpenPayment(row) && row.kind !== 'barter'
                  ? `/dashboard/campaigns/${row.campaignId}?payment=${row.id}&received=1#payment-form`
                  : `/dashboard/campaigns/${row.campaignId}#pagamentos`}>
                  {isOpenPayment(row) && row.kind !== 'barter' ? 'Registrar recebimento' : 'Abrir campanha'}
                </Link>}
              </li>
              );
            })}
          </ul>
        ) : <p className="cpEmpty">{query.view === 'received' ? 'Nenhum recebimento registrado neste mês.' : 'Nenhuma parcela em aberto.'}</p>}
      </section>
    </div>
  );
}
