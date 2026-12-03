# Auditoria front-end do BENCH LABS (v1 → v2)

Revisão completa do app original (um único arquivo `curumim_racing_bench_labs.tsx`) e do que mudou na v2.

## Diagnóstico da v1

| Área | Situação encontrada |
| --- | --- |
| Estrutura | 4.615 linhas num só arquivo: dados, motor elétrico, física, instrutor e interface misturados. |
| Tipagem | 55 usos de `any` (`useRef<any>`, `useState<any>`), sem checagem de tipos. |
| Estado | `App` com 20 `useState`, `CircuitBench` com 17 e `TrackSimulator` com 22; dados repassados por muitas props (`serialProps`, `setKp`, `setKi`…). |
| Desempenho | Durante a simulação da bancada (60 quadros/s), **todo** o editor re-renderizava a cada quadro: 80 pinos, todos os fios, painel lateral e inspetores. |
| Efeitos | Atalho de teclado registrado de novo a cada render (efeito sem dependências); 8 `setTimeout` sem limpeza ao desmontar; efeitos com dependências incompletas. |
| Persistência | Só a fiação era salva. Checklist, ganhos PID, Lab ativo, logo e ajustes da pista se perdiam ao recarregar. |
| Navegação | Sem URL por tela: não dava para mandar o link direto da Pista ou da Bancada. |
| Robustez | Um erro em qualquer tela derrubava o app inteiro; montagem salva corrompida podia quebrar a bancada. |
| Acessibilidade | 0 atributos `aria-*` e 0 `role`; abas sem semântica, controles deslizantes sem rótulo, sem foco visível, animações ignoravam “reduzir movimento”. |
| Testes / CI | Nenhum teste automatizado, nenhum pipeline. |

## O que foi feito na v2

### Arquitetura React
- Projeto **Vite + React 19 + TypeScript estrito + Tailwind 4**, dividido em ~50 módulos por funcionalidade.
- **Motores puros** (`features/*/engine`): peças e redes elétricas, solução de energia, firmware dos Labs,
  roteamento de fios, geometria das pistas, física e instrutor — sem React, 100% tipados, **0 `any`**.
- **Contextos pequenos** (`state/`): Lab ativo, ganhos PID, progresso e Monitor Serial separados; o log do
  Serial fica num contexto próprio, então quem só escreve no Serial não re-renderiza a cada linha.
- **`useReducer` com histórico** para a montagem (`commit` / `preview` / `checkpoint` / desfazer / refazer):
  arrastar uma peça gera um único passo de desfazer, e o “desfazer” captura sempre o estado anterior correto.
- **Camadas memoizadas** no SVG da bancada (`WireLayer`, `PinLayer`, peças com `memo`) e `useEvent`
  (callback estável) — na simulação só redesenha o que mudou (LEDs, motores, corrente nos fios).
- **Pista fora do React**: física e canvas rodam no `requestAnimationFrame`; o React recebe o placar 10×/s
  e os eventos (volta, saída de pista, janela de telemetria).
- **Telas sob demanda** (`React.lazy` + `Suspense`) pré-carregadas quando o navegador fica ocioso, e mantidas
  montadas depois da primeira visita (trocar de aba não perde fiação nem corrida). A simulação pausa quando a tela some.
- **`ErrorBoundary` por tela**, com “Tentar de novo” (na bancada, também limpa a montagem salva).
- **Rotas por hash** (`#licoes`, `#bancada`, `#pista`) compatíveis com GitHub Pages, e título da aba por tela.

### Experiência do aluno
- Checklist, Lab ativo, ganhos PID, ajustes da pista, inventário e logo **salvos no navegador** (com validação).
- Leitor de código com **realce de sintaxe C++**, glossário com **busca**, botão para **baixar o `.ino`**.
- Bancada: **exportar/importar a montagem** (`.json`) para continuar em outro computador.
- Monitor Serial com histórico de comandos (↑/↓), rolagem inteligente, botão limpar, comando `vel` e
  validação dos valores do `pid`.
- Pista: atalho **barra de espaço** para largar/pausar; o robô recolocado na pista não aplica mais comandos
  “velhos” que estavam na fila do atraso de atuação.
- Logo: redimensionado antes de salvar e com botão de remover; progresso real das lições no cabeçalho.

### Acessibilidade
- Abas com `role="tablist"/"tab"`, grupos de opção com `radiogroup`, `aria-pressed`, `aria-live` nos avisos,
  `role="log"` no Serial, rótulos em todos os controles deslizantes, link “Pular para o conteúdo”,
  foco visível e respeito a `prefers-reduced-motion`.

### Qualidade
- **51 testes** (Vitest): gabaritos dos 5 Labs sem erro, curto, sobretensão, GND comum, firmware dos Labs 02/04,
  canal trocado, roteamento ortogonal, histórico da montagem, leitura segura do armazenamento, geometria das
  pistas, corridas determinísticas (com semente) e regras do instrutor.
- **GitHub Actions**: tipos → testes → build → GitHub Pages a cada push na `main`.
