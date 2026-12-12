import { currentUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { PAYMENT_KINDS, isOpenPayment, paymentStatus } from '@/modules/campaigns/domain';
import { listCampaigns, listCampaignPayments } from '@/modules/campaigns/service';

function csvCell(value: string) {
  const cleaned = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${cleaned.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  if (!(await currentUser())) return new Response('Acesso restrito', { status: 401 });
  const month = new URL(request.url).searchParams.get('month') ?? '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return new Response('Mês inválido', { status: 400 });
  const [rows, campaigns] = await Promise.all([listCampaignPayments(), listCampaigns()]);
  const names = new Map(campaigns.map((row) => [row.id, row.title]));
  const today = localDay(new Date());
  const lines = [
    ['Marca', 'Campanha', 'Tipo', 'Moeda', 'Valor', 'Situação', 'Vencimento', 'Recebimento', 'Fatura'],
    ...rows.filter((row) => isOpenPayment(row) || (row.status === 'paid' && row.paidAt?.startsWith(month)))
      .map((row) => [
        row.brandName, names.get(row.campaignId ?? '') ?? '', PAYMENT_KINDS[row.kind], row.currency,
        (row.amountCents / 100).toFixed(2).replace('.', ','), paymentStatus(row, today),
        row.dueAt ?? '', row.paidAt ?? '', row.invoiceRef,
      ]),
  ];
  return new Response('\uFEFF' + lines.map((row) => row.map(csvCell).join(';')).join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="carol-os-financeiro-${month}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
