import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { shortDate } from '@/modules/campaigns/domain';
import { pendingTask, TASK_STATES, type Task } from '@/modules/studio/domain';
import { studioWorkload } from '@/modules/studio/service';
import { StudioEmpty, StudioHeader, StudioPanel, StudioTabs } from '@/components/dashboard/studio/Studio';
import { CueAction, TaskAction, TaskForm } from '@/components/dashboard/studio/StudioForms';

const root = '/dashboard/tasks';
const filters = [['all', 'Todas'], ['today', 'Hoje'], ['late', 'Atrasadas'], ['done', 'Concluídas'], ['archive', 'Arquivo']] as const;

export const dynamic = 'force-dynamic';

export default async function TasksPage({ searchParams }: {
  searchParams: Promise<{ view?: string; new?: string; edit?: string; work?: string }>;
}) {
  await requireUser();
  const [{ view, new: create, edit, work }, { today, tasks, campaigns, cues }] = await Promise.all([searchParams, studioWorkload()]);
  const filter = filters.find(([id]) => id === view)?.[0] ?? 'all';
  const items = tasks.filter((task) => task.kind === 'task');
  const editing = items.find((task) => task.id === edit);
  const open = items.filter(pendingTask);
  const visible = (filter === 'archive' ? items.filter((task) => task.state === 'archived')
    : filter === 'done' ? items.filter((task) => task.state === 'done')
    : open.filter((task) => filter === 'all' || (filter === 'today' ? !task.due_on || task.due_on === today : task.due_on && task.due_on < today)))
    .sort((a, b) => a.priority - b.priority);
  const next = open.find((task) => task.state === 'doing') ?? [...open].sort((a, b) => a.priority - b.priority)[0];
  const options = campaigns.map(({ id, title }) => ({ id, label: title }));

  function taskRow(task: Task) {
    return <li className="stTaskRow" key={task.id}>
      <Link href={`${root}?view=${filter}&edit=${task.id}`} className="stTaskTitle">
        <strong>{task.title}</strong>
        <small>{TASK_STATES[task.state]} · {task.due_on ? shortDate(task.due_on) : 'Sem data'}{task.priority === 1 && ' · Prioridade alta'}</small>
      </Link>
      <div className="stActions">
        {task.state === 'open' && <TaskAction task={task} target="doing" label="Iniciar" />}
        {pendingTask(task) && <TaskAction task={task} target="done" label="Concluir" />}
        {(task.state === 'done' || task.state === 'archived') && <TaskAction task={task} target="open" label="Reabrir" />}
      </div>
    </li>;
  }

  return <div className="stPage">
    <StudioHeader title="Tarefas" text="O que precisa de ação, do retorno ao cliente à próxima entrega."
      action={<><Link className="stButton stSecondary" href={`${root}?work=1`}>Modo de trabalho</Link><Link className="stButton" href={`${root}?new=1`}>+ Nova tarefa</Link></>} />
    {work && <StudioPanel title="Uma ação por vez" action={<Link className="stTextLink" href={root}>Sair do modo de trabalho</Link>}>
      {next ? <ul className="stRows">{taskRow(next)}</ul> : <StudioEmpty>Adicione uma tarefa ou aceite uma sugestão para começar.</StudioEmpty>}
    </StudioPanel>}
    {(create || editing) && <StudioPanel title={editing ? 'Editar tarefa' : 'Nova tarefa'} action={<Link className="stTextLink" href={root}>Fechar</Link>}>
      <TaskForm key={editing?.id ?? 'new'} id={editing?.id ?? randomUUID()} item={editing} campaigns={options} />
    </StudioPanel>}
    <StudioTabs label="Filtrar tarefas" tabs={filters.map(([id, label]) => ({ label, href: `${root}?view=${id}`, active: id === filter }))} />
    {visible.length ? <ul className="stRows stPanel">{visible.map(taskRow)}</ul> : <StudioEmpty>Nenhuma tarefa nesta lista.</StudioEmpty>}
    {cues.length > 0 && <StudioPanel title="Sugestões da sua operação">
      <ul className="stRows">{cues.map((cue) => <li className="stTaskRow" key={cue.key}>
        <Link href={cue.href} className="stTaskTitle"><strong>{cue.title}</strong><small>{cue.context} · {shortDate(cue.date)}</small></Link>
        <div className="stActions"><CueAction cueKey={cue.key} /><CueAction cueKey={cue.key} ignore /></div>
      </li>)}</ul>
    </StudioPanel>}
  </div>;
}
