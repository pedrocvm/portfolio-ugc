import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { localDay } from '@/lib/time';
import { hasDeliveryDue, isOpenPayment, shortDate } from '@/modules/campaigns/domain';
import { listCampaignPayments, listCampaigns } from '@/modules/campaigns/service';
import { listContentBoard } from '@/modules/content-board/service';
import { stageLabel } from '@/modules/content-board/domain';
import { dayOffset, openLead } from '@/modules/studio/domain';
import { listStudioLeads, listStudioTasks } from '@/modules/studio/service';
import { StudioEmpty, StudioHeader, StudioPanel, StudioTabs } from '@/components/dashboard/studio/Studio';
import { TaskForm } from '@/components/dashboard/studio/StudioForms';

export const dynamic = 'force-dynamic';

type Entry = { id: string; date: string; time?: string; title: string; kind: string; href: string };
const root = '/dashboard/agenda';
const modes = [['day','Dia'], ['week','Semana'], ['month','Mês']] as const;

export default async function AgendaPage({ searchParams }: {
  searchParams: Promise<{ date?: string; view?: string; new?: string; edit?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const today = localDay(new Date());
  const cursor = z.iso.date().safeParse(params.date);
  const date = cursor.success && cursor.data >= '1901-01-01' && cursor.data <= '2099-12-31' ? cursor.data : today;
  const mode = modes.find(([id]) => id === params.view)?.[0] ?? 'week';
  const dateTime = new Date(`${date}T12:00Z`);
  const firstInMonth = date.slice(0, 7) + '-01';
  const start = mode === 'month' ? firstInMonth : mode === 'week' ? dayOffset(date, -((dateTime.getUTCDay() + 6) % 7)) : date;
  const nextMonth = (delta: number) => new Date(Date.UTC(dateTime.getUTCFullYear(), dateTime.getUTCMonth() + delta, 1, 12)).toISOString().slice(0, 10);
  const end = mode === 'month' ? dayOffset(nextMonth(1), -1) : dayOffset(start, mode === 'week' ? 6 : 0);
  const link = (at: string, view = mode) => `${root}?view=${view}&date=${at}`;
  const editingLink = (id: string) => `${link(date)}&edit=${id}`;
  const [tasks, leads, campaigns, payments, pieces] = await Promise.all([
    listStudioTasks(), listStudioLeads(), listCampaigns(), listCampaignPayments(), listContentBoard({ from: start, to: end }),
  ]);
  const editing = tasks.find((task) => task.kind === 'event' && task.id === params.edit);
  const entries: Entry[] = [];
  for (const task of tasks) {
    if (!task.due_on || task.state === 'archived') continue;
    entries.push({ id: task.id, date: task.due_on, time: task.starts_at?.slice(0, 5), title: task.title,
      kind: task.kind === 'event' ? 'Compromisso' : task.state === 'done' ? 'Tarefa concluída' : 'Tarefa',
      href: task.kind === 'event' ? editingLink(task.id) : `/dashboard/tasks?edit=${task.id}` });
  }
  for (const lead of leads.filter(openLead)) {
    if (!lead.next_action_due_at) continue;
    entries.push({ id: lead.id, date: localDay(lead.next_action_due_at), title: lead.brandName, kind: 'Retorno', href: `/dashboard/prospects?edit=${lead.id}` });
  }
  for (const campaign of campaigns) {
    if (!campaign.deadline || !hasDeliveryDue(campaign)) continue;
    entries.push({ id: campaign.id, date: campaign.deadline, title: campaign.title, kind: 'Entrega', href: `/dashboard/campaigns/${campaign.id}` });
  }
  for (const payment of payments.filter(isOpenPayment)) {
    if (!payment.dueAt) continue;
    entries.push({ id: payment.id, date: payment.dueAt, title: payment.brandName, kind: payment.kind === 'barter' ? 'Permuta' : 'Parcela a receber',
      href: payment.campaignId ? `/dashboard/campaigns/${payment.campaignId}#pagamentos` : '/dashboard/campaigns/finance' });
  }
  for (const piece of pieces) {
    if (!piece.scheduledFor) continue;
    entries.push({ id: piece.id, date: piece.scheduledFor, title: piece.subject, kind: stageLabel(piece.stage), href: `/dashboard/content?date=${piece.scheduledFor}&piece=${piece.id}` });
  }
  const visible = entries.filter((entry) => entry.date >= start && entry.date <= end).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const days = new Map<string, Entry[]>();
  for (const entry of visible) days.set(entry.date, [...(days.get(entry.date) ?? []), entry]);
  const calendarDays = [];
  if (mode !== 'day') {
    const monday = dayOffset(start, -((new Date(start + 'T12:00Z').getUTCDay() + 6) % 7));
    const sunday = dayOffset(end, (7 - new Date(end + 'T12:00Z').getUTCDay()) % 7);
    for (let cursor = monday; cursor <= sunday; cursor = dayOffset(cursor, 1)) calendarDays.push(cursor);
  }
  const jump = (direction: number) => mode === 'month' ? nextMonth(direction) : dayOffset(date, direction * (mode === 'week' ? 7 : 1));

  return <div className="stPage">
    <StudioHeader title="Agenda" text="Entregas, retornos, publicações e compromissos no mesmo lugar."
      action={<Link className="stButton" href={`${link(date)}&new=1`}>+ Novo compromisso</Link>} />
    {(params.new || editing) && <StudioPanel title={editing ? 'Editar compromisso' : 'Novo compromisso'} action={<Link className="stTextLink" href={link(date)}>Fechar</Link>}>
      <TaskForm key={editing?.id ?? 'event'} id={editing?.id ?? randomUUID()} item={editing} date={date} kind="event" campaigns={campaigns.map(({ id, title }) => ({ id, label: title }))} />
    </StudioPanel>}
    <div className="stToolbar">
      <StudioTabs label="Período da agenda" tabs={modes.map(([id, label]) => ({ label, href: link(date, id), active: id === mode }))} />
      <div className="stActions">
        <Link className="stButton stSecondary" href={link(jump(-1))} aria-label="Período anterior">←</Link>
        <Link className="stButton stSecondary" href={link(today)}>Hoje</Link>
        <Link className="stButton stSecondary" href={link(jump(1))} aria-label="Próximo período">→</Link>
      </div>
    </div>
    <StudioPanel title={mode === 'day' ? shortDate(date) : `${shortDate(start)} a ${shortDate(end)}`}>
      {mode !== 'day' && <div className="stCalendar" aria-label="Calendário">
        {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day) => <span className="stCalendarLabel" key={day}>{day}</span>)}
        {calendarDays.map((day) => <div key={day} className="stCalendarCell" data-outside={day < start || day > end || undefined}>
          <Link className="stCalendarDate" href={link(day, 'day')} aria-current={day === today ? 'date' : undefined}
            aria-label={shortDate(day)}>{Number(day.slice(-2))}</Link>
          {(days.get(day) ?? []).slice(0, 2).map((entry) => <Link className="stCalendarEntry" title={entry.kind + ' · ' + entry.title}
            key={entry.kind + entry.id} href={entry.href}>{entry.title}</Link>)}
          {(days.get(day)?.length ?? 0) > 2 && <Link className="stCalendarEntry" href={link(day, 'day')}>+ {(days.get(day)?.length ?? 0) - 2} itens</Link>}
        </div>)}
      </div>}
      {days.size ? <div className={mode === 'day' ? 'stAgenda' : 'stAgenda stAgendaCompact'}>{[...days].map(([day, items]) =>
        <section key={day} className="stAgendaDay">
          <h3><span>{shortDate(day)}</span>{day === today && <small>Hoje</small>}</h3>
          <ul className="stRows">{items.map((entry) => <li key={entry.kind + entry.id}>
            <Link href={entry.href} className="stRow"><span><strong>{entry.title}</strong><small>{entry.kind}</small></span>{entry.time && <small>{entry.time}</small>}</Link>
          </li>)}</ul>
        </section>)}</div> : <StudioEmpty>A agenda está livre neste período.</StudioEmpty>}
    </StudioPanel>
  </div>;
}
