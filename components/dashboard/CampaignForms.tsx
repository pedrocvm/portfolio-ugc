'use client';

import { startTransition, useActionState, type FormEvent } from 'react';
import { markCampaignPaymentReceived, saveCampaign, saveCampaignPayment, saveMonthlyGoal } from '@/app/dashboard/campaign-actions';
import {
  CAMPAIGN_CADENCE, CAMPAIGN_CURRENCIES, CAMPAIGN_STEPS, COMPENSATION, PAYMENT_KINDS, campaignMoney, shortDate,
  type Campaign, type CampaignPayment,
} from '@/modules/campaigns/domain';

function submitWithoutReset(event: FormEvent<HTMLFormElement>, action: (data: FormData) => void) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  startTransition(() => action(data));
}

function Feedback({ state }: { state: { error?: string; notice?: string } }) {
  return (
    <>
      {state.error && <p className="cpFeedback" role="alert">{state.error}</p>}
      {state.notice && <p className="cpFeedback" role="status">{state.notice}</p>}
    </>
  );
}

export function CampaignForm({ id, campaign, template }: { id: string; campaign?: Campaign; template?: Campaign }) {
  const values = campaign ?? template;
  const [state, action, pending] = useActionState(saveCampaign, {});
  return (
    <form className="cpForm" action={action} onSubmit={(event) => submitWithoutReset(event, action)}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={campaign?.updatedAt ?? ''} />
      {!campaign && <label>Marca<input name="brand" required maxLength={120} defaultValue={template?.brandName} /></label>}
      <label>Nome da campanha<input name="name" required maxLength={140} defaultValue={template ? (template.title + ' (cópia)').slice(0, 140) : campaign?.title} /></label>
      <label>Etapa
        <select name="status" defaultValue={campaign?.status ?? 'accepted'}>
          {Object.entries(CAMPAIGN_STEPS).map(([key, [label]]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </label>
      <label>Compensação
        <select name="compensation" defaultValue={values?.compensation ?? 'paid'}>
          {Object.entries(COMPENSATION).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </label>
      <label>Prazo de entrega<input name="deadline" type="date" defaultValue={campaign?.deadline ?? ''} /></label>
      <label>Próxima ação<input name="nextStep" maxLength={160} defaultValue={campaign?.nextStep} placeholder="Ex. Gravar a tela do app" /></label>
      <label>Formato<input name="format" maxLength={100} defaultValue={values?.format} placeholder="Ex. Vídeo vertical com gravação de tela" /></label>
      <label>Frequência<select name="cadence" defaultValue={values?.cadence ?? 'once'}>{Object.entries(CAMPAIGN_CADENCE).map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></label>
      <label>Origem da campanha<input name="bookedThrough" maxLength={100} defaultValue={values?.bookedThrough} placeholder="Ex. Direto com a marca, plataforma" /></label>
      <label className="cpWide">Entregáveis<textarea name="deliverables" rows={2} maxLength={1600} defaultValue={values?.deliverables} placeholder="Ex. Dois vídeos curtos e três variações de abertura" /></label>
      <label className="cpWide">Notas do trabalho<textarea name="notes" rows={3} maxLength={4000} defaultValue={campaign?.notes} /></label>
      <div className="cpFormEnd cpWide">
        <button className="cmPrimary" disabled={pending}>{pending ? 'Salvando…' : 'Salvar campanha'}</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function PaymentForm({ id, campaign, row, today, markReceived = false }: {
  id: string; campaign: Campaign; row?: CampaignPayment; today: string; markReceived?: boolean;
}) {
  const [state, action, pending] = useActionState(markReceived ? markCampaignPaymentReceived : saveCampaignPayment, {});
  if (markReceived && row) {
    return (
      <form className="cpForm" action={action} onSubmit={(event) => submitWithoutReset(event, action)}>
        <input name="id" type="hidden" value={row.id} />
        <input name="campaignId" type="hidden" value={campaign.id} />
        <input name="version" type="hidden" value={row.updatedAt} />
        <p className="cpWide cpReceiptPreview"><strong>{campaignMoney(row.amountCents, row.currency)}</strong>
          <span>{PAYMENT_KINDS[row.kind]} · {row.dueAt ? `Vencimento em ${shortDate(row.dueAt)}` : 'Sem vencimento'}</span>
        </p>
        <label>Data em que entrou<input name="paidAt" type="date" max={today} defaultValue={today} required /></label>
        <div className="cpFormEnd cpWide">
          <button className="cmPrimary" disabled={pending}>{pending ? 'Registrando…' : 'Confirmar recebimento'}</button>
          <Feedback state={state} />
        </div>
      </form>
    );
  }
  const currencies: string[] = [...CAMPAIGN_CURRENCIES];
  if (row && !currencies.includes(row.currency)) currencies.push(row.currency);
  const defaultKind = campaign.compensation === 'barter' ? 'barter'
    : campaign.compensation === 'reimbursement' ? 'reimbursement' : 'cash';
  return (
    <form className="cpForm" action={action} onSubmit={(event) => submitWithoutReset(event, action)}>
      <input name="id" type="hidden" value={id} />
      <input name="campaignId" type="hidden" value={campaign.id} />
      <input name="version" type="hidden" value={row?.updatedAt ?? ''} />
      <label>Tipo
        <select name="kind" defaultValue={row?.kind ?? defaultKind}>
          {Object.entries(PAYMENT_KINDS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </label>
      <label>Valor<input name="amount" required inputMode="decimal" maxLength={14} placeholder="0,00" defaultValue={row ? (row.amountCents / 100).toFixed(2).replace('.', ',') : ''} /></label>
      <label>Moeda
        <select name="currency" defaultValue={row?.currency ?? 'EUR'}>
          {currencies.map((currency) => <option value={currency} key={currency}>{currency}</option>)}
        </select>
      </label>
      <label>Vencimento<input name="dueAt" type="date" defaultValue={row?.dueAt ?? ''} /></label>
      <label>Data em que entrou<input name="paidAt" type="date" max={today} defaultValue={row?.paidAt ?? ''} /></label>
      <label>Referência da fatura<input name="invoiceRef" maxLength={140} defaultValue={row?.invoiceRef ?? ''} /></label>
      <label className="cpWide">Descrição da parcela<input name="notes" maxLength={800} defaultValue={row?.notes ?? ''} placeholder="Ex. Sinal ou parcela final" /></label>
      <div className="cpFormEnd cpWide">
        <button className="cmPrimary" disabled={pending}>{pending ? 'Salvando…' : 'Salvar parcela'}</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function GoalForm({ month, amount }: { month: string; amount: number | null }) {
  const [state, action, pending] = useActionState(saveMonthlyGoal, {});
  return (
    <form className="cpGoalForm" action={action} onSubmit={(event) => submitWithoutReset(event, action)}>
      <input type="hidden" name="month" value={month} />
      <label>Meta em euros
        <input name="amount" inputMode="decimal" maxLength={14} defaultValue={amount === null ? '' : (amount / 100).toFixed(2).replace('.', ',')} placeholder="0,00" />
      </label>
      <button className="cmGhostBtn" disabled={pending}>{pending ? 'Salvando…' : 'Salvar meta'}</button>
      <Feedback state={state} />
    </form>
  );
}
