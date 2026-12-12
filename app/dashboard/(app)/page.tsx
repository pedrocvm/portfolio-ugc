import Link from 'next/link';
import { localDay } from '@/lib/time';
import { requireUser } from '@/lib/auth';
import { campaignMoney, financeSummary, isOpenCampaign, shortDate } from '@/modules/campaigns/domain';
import { loadRevenueGoal } from '@/modules/campaigns/service';
import { openLead, pendingTask } from '@/modules/studio/domain';
import { studioWorkload } from '@/modules/studio/service';
import { StudioEmpty, StudioHeader, StudioPanel } from '@/components/dashboard/studio/Studio';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  await requireUser();
  const { today, campaigns, payments, leads, tasks, cues } = await studioWorkload();
  const month = today.slice(0, 7);
  const goal = await loadRevenueGoal(month);
  const active = campaigns.filter(isOpenCampaign);
  const prospects = leads.filter(openLead);
  const openTasks = tasks.filter((task) => pendingTask(task) && task.kind === 'task');
  const ready = openTasks.filter((task) => !task.due_on || task.due_on <= today);
  const work = [
    ...ready.map((task) => ({ id: task.id, title: task.title, context: task.description || 'Tarefa', date: task.due_on, href: `/dashboard/tasks?edit=${task.id}` })),
    ...cues.map((cue) => ({ ...cue, id: cue.key })),
  ].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  const monthTotals = financeSummary(payments, month, today).filter((row) => row.received || row.dueInMonth);
  const euro = monthTotals.find((row) => row.currency === 'EUR');
  const progress = goal ? Math.min(100, Math.round((euro?.received ?? 0) * 100 / goal)) : 0;
  const sent = leads.filter((lead) => lead.first_contact_on?.startsWith(month));
  const replied = sent.filter((lead) => ['replied','commercial_qualification','proposal','negotiation','won'].includes(lead.stage));
  const won = leads.filter((lead) => lead.won_at?.startsWith(month));
  const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${today}T12:00Z`));
  const next = work[0];

  return <div className="stPage stHome">
    <StudioHeader title="Seu estúdio, hoje" kicker={date}
      action={<Link className="stButton stSecondary" href="/dashboard/tasks?new=1">+ Nova tarefa</Link>} />
    <div className="stHomeTop">
      <section className="stFocus" aria-labelledby="st-focus-title">
        <p className="stKicker">{next ? 'Próxima ação' : 'Perfil da Carol'}</p>
        <h2 id="st-focus-title">{next?.title ?? 'Planeje sua próxima demonstração'}</h2>
        <p>{next ? `${next.context} · ${work.length} ${work.length === 1 ? 'ação aberta' : 'ações abertas'} na fila de hoje` : 'Monte um roteiro Tech Canvas e escolha quando publicar no calendário editorial.'}</p>
        <Link className="stFocusButton" href={next?.href ?? '/dashboard/content/workshop'}>{next ? 'Começar agora' : 'Criar roteiro'} <span aria-hidden="true">→</span></Link>
      </section>
      <StudioPanel title="Dinheiro do mês" action={<Link className="stTextLink" href="/dashboard/campaigns/finance">Financeiro →</Link>} className="stMoney">
        {monthTotals.length ? <ul className="stMoneyRows">{monthTotals.map((row) => <li key={row.currency}>
          <div><small>Recebido</small><strong>{campaignMoney(row.received, row.currency)}</strong></div>
          <div><small>Previsto no mês</small><strong>{campaignMoney(row.dueInMonth, row.currency)}</strong></div>
        </li>)}</ul> : <StudioEmpty>Sem recebimentos ou previsões cadastradas.</StudioEmpty>}
        {goal !== null && <div className="stGoal">
          <div><span>Meta em euros</span><strong>{campaignMoney(goal, 'EUR')}</strong></div>
          <progress aria-label="Progresso da meta mensal em euros" value={progress} max={100} />
        </div>}
      </StudioPanel>
    </div>

    <div className="stHomeBottom">
      <StudioPanel title="Na sequência" action={<Link className="stTextLink" href="/dashboard/tasks?view=today">Ver tarefas →</Link>}>
        {work.length > 1 ? <ul className="stRows">{work.slice(1, 6).map((item) => <li key={item.id}>
          <Link className="stRow" href={item.href}>
            <span><strong>{item.title}</strong><small>{item.context}</small></span>
            {item.date && <small className={item.date < today ? 'stLate' : ''}>{item.date === today ? 'Hoje' : shortDate(item.date)}</small>}
          </Link>
        </li>)}</ul> : <StudioEmpty>Os próximos prazos e retornos aparecem aqui.</StudioEmpty>}
      </StudioPanel>
      <StudioPanel title="Prospecção no mês" action={<Link className="stTextLink" href="/dashboard/prospects">Ver quadro →</Link>}>
        <dl className="stScore">
          <div><dt>Contatos registrados</dt><dd>{sent.length}</dd></div>
          <div><dt>Contatos que avançaram</dt><dd>{replied.length}</dd></div>
          <div><dt>Taxa de avanço</dt><dd>{sent.length ? `${Math.round(replied.length / sent.length * 100)}%` : '—'}</dd></div>
          <div><dt>Contratos fechados</dt><dd>{won.length}</dd></div>
        </dl>
      </StudioPanel>
    </div>
    <nav className="stMetrics" aria-label="Totais do estúdio">
      {[
        { href: '/dashboard/tasks', label: 'Tarefas abertas', value: openTasks.length },
        { href: '/dashboard/campaigns', label: 'Campanhas ativas', value: active.length },
        { href: '/dashboard/prospects', label: 'Oportunidades em aberto', value: prospects.length },
        { href: '/dashboard/prospects?due=1', label: 'Retornos a fazer', value: prospects.filter((row) => row.next_action_due_at && localDay(row.next_action_due_at) <= today).length },
      ].map(({ href, label, value }) => <Link key={href} href={href}><strong>{value}</strong><span>{label}</span><b aria-hidden="true">↗</b></Link>)}
    </nav>

  </div>;
}
