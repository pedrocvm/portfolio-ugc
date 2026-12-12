# Regras deste projeto

## Commits automáticos

Depois de terminar uma alteração de código, faça um commit por tarefa concluída, com mensagem explicando o porquê. Nunca use Co-Authored-By nem atribuição de IA.

Antes de qualquer push, respeite a autorização explícita da sessão.

## CarolOS

Antes de tocar na área privada, leia `.carolos-devlog/CURRENT_STATE.md`.

### Escopo atual

O CarolOS foi deliberadamente reduzido.

A experiência privada tem três áreas:

1. **Conteúdo**
2. **Campanhas**, com produção de trabalhos confirmados, parcelas, recebimentos e metas
3. **O site**

O pedido de 12/12/2026 autorizou campanhas e financeiro. Inbox, prospecção, funil, pricing, direitos, upsell e Carol AI global continuam fora da navegação. As parcelas da campanha são a fonte do financeiro. Receita em uma moeda jamais é somada à de outra, e permutas e reembolsos ficam fora do total de receita.

Código e migrations históricas podem permanecer quando removê-los acrescentar risco sem valor. Eles não podem voltar a governar navegação, scheduler ou estratégia.

### Conteúdo

A estratégia atual vive em `modules/content-brain/`.

Regras obrigatórias:

- temas centrais são dados em `content_pillar`; UGC Tech Canvas é o foco atual, com temas anteriores preservados para o histórico;
- classificação atual de referências usa Tema central, Assunto, Zona e Formato; Z1 Atração, Z2 Retenção, Z3 Conexão, Z4 Comunidade;
- UGC Tech Canvas é um único recorte editorial e comercial para apps e software;
- foco comercial: SaaS e apps que atendem negócios locais;
- 3 posts por semana é a capacidade padrão;
- documentar a jornada, não transformar a Carol em professora de creators;
- Portugal é contexto, não pilar;
- nada chega a pronto sem validação humana;
- ausência de alternativa não valida formato;
- desconhecido não é zero;
- o Motor de Prioridades é determinístico; IA escreve ângulo e material, não inventa a razão da prioridade;
- aprendizado precisa voltar ao Motor para ter valor.

Não escreva regras editoriais concorrentes em prompts, componentes ou outros módulos.

O contexto atual para aplicação de referências vive em `modules/content-brain/saved-reference-context.ts`, combinado com os temas ativos, conteúdo recente e a rotina editável do CMS. Os prompts antigos de três pilares são históricos e não governam esse fluxo.

Referências são uma subárea de Conteúdo. O conector de Salvos usa sincronização periódica não oficial; Supabase Realtime atualiza a interface depois da ingestão. Nunca afirmar sincronização instantânea da origem nem conexão ativa sem heartbeat. A sessão Instagram fica apenas no dispositivo ou servidor autorizado que executa o conector, sem chegar ao CMS ou à Vercel. A conversão em conteúdo exige revisão da Carol e cria somente a etapa `idea`.

### Arquitetura

Regras puras ficam em `modules/<área>/domain.ts` ou no arquivo puro equivalente, com teste.

Acesso a dados fica em serviços server-only.

Componente de cliente não importa serviço server-only.

A Graph API do Instagram só é chamada pelo módulo de integração.

### Linguagem

É proibido usar PT-PT na interface ou nos textos gerados para a Carol.

Use sempre português do Brasil.
