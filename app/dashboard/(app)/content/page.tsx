import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import ContentManager from '@/components/dashboard/ContentManager';
import { requireUser } from '@/lib/auth';
import { listCampaigns } from '@/modules/campaigns/service';
import { isOpenCampaign } from '@/modules/campaigns/domain';
import {
  listContentBoard,
  listContentPillars,
  nextContentItem,
} from '@/modules/content-board/service';

export const dynamic = 'force-dynamic';

type View = 'week' | 'day';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const fromIso = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
};

const toIso = (date: Date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate(),
  ).padStart(2, '0')}`;

const addDays = (value: string, amount: number) => {
  const date = fromIso(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return toIso(date);
};

const startOfWeek = (value: string) => {
  const date = fromIso(value);
  const day = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() - (day === 0 ? 6 : day - 1));
  return toIso(date);
};

const todayInLisbon = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Lisbon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';

  return `${part('year')}-${part('month')}-${part('day')}`;
};

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string; campaign?: string; piece?: string; script?: string }>;
}) {
  await requireUser();
  const params = await searchParams;

  const today = todayInLisbon();
  const view: View = params.view === 'day' ? 'day' : 'week';
  const selectedDate = params.date && DATE.test(params.date) ? params.date : today;

  // A semana inteira vem numa leitura só. Assim Semana ↔ Dia troca no cliente
  // sem esperar uma nova consulta apenas para mudar a forma de visualizar.
  const from = startOfWeek(selectedDate);
  const to = addDays(from, 6);

  const [items, pillars, nextItem, campaigns] = await Promise.all([
    listContentBoard({ from, to }),
    listContentPillars(),
    nextContentItem(today),
    listCampaigns(),
  ]);

  const scriptId = z.uuid().safeParse(params.script);
  const draft = scriptId.success
    ? (await (await supabaseServer()).from('studio_material').select('id,title,body,collaboration_id')
        .eq('id', scriptId.data).eq('kind', 'script').eq('archived', false).maybeSingle()).data
    : null;
  const activeCampaign = campaigns.find((campaign) => campaign.id === (draft?.collaboration_id ?? params.campaign) && isOpenCampaign(campaign));

  const initialPiece = items.find((item) => item.id === params.piece);

  return (
    <ContentManager
      key={`${from}:${activeCampaign?.id ?? initialPiece?.id ?? draft?.id ?? ''}`}
      items={items}
      pillars={pillars}
      nextItem={nextItem}
      campaigns={campaigns}
      initialCampaignId={activeCampaign?.id ?? null}
      initialPiece={initialPiece}
      initialScript={draft ? { title: draft.title, body: draft.body } : undefined}
      today={today}
      view={view}
      selectedDate={selectedDate}
    />
  );
}
