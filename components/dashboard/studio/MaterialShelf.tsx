import Link from 'next/link';
import { type Material, safePublicUrl } from '@/modules/studio/domain';
import { shortDate } from '@/modules/campaigns/domain';
import { StudioEmpty, StudioPanel } from './Studio';
import { CopyMaterial, MaterialArchive, PrintMaterial } from './StudioForms';

export function MaterialShelf({ title, materials, route }: { title: string; materials: Material[]; route: string }) {
  return <StudioPanel title={title}>
    {materials.length ? <ul className="stRows">{materials.map((item) => {
      const url = safePublicUrl(item.link_url);
      return <li className="stTaskRow" key={item.id}>
        <Link className="stTaskTitle" href={route + (route.includes('?') ? '&' : '?') + 'edit=' + item.id}>
          <strong>{item.title}</strong><small>Atualizado em {shortDate(item.updated_at)}</small>
        </Link>
        <div className="stActions">
          {item.kind === 'script' && <Link className="stTextLink" href={`/dashboard/content?script=${item.id}`}>Levar ao calendário</Link>}
          {item.body && item.kind !== 'help' && <CopyMaterial body={item.body} />}
          {url && <a className="stTextLink" href={url} target="_blank" rel="noreferrer">Abrir referência ↗</a>}
          <MaterialArchive item={item} route={route.split('?')[0]} />
        </div>
      </li>;
    })}</ul> : <StudioEmpty>Nenhum material salvo nesta área.</StudioEmpty>}
  </StudioPanel>;
}

export function PrintPreview({ item }: { item: Material }) {
  return <div className="stPrintTools">
    <PrintMaterial />
    <article className="stPrintOnly"><h1>{item.title}</h1><p>{item.body}</p></article>
  </div>;
}
