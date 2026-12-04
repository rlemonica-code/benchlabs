# CURUMIM RACING BENCH LABS

Bancada virtual da equipe **Curumim Racing** para aprender a montar e ajustar o robô seguidor de linha
(**Arduino Nano + Ponte H L298N + sensor QRE-8D**).

**Acesse:** https://rlemonica-code.github.io/benchlabs/

| Tela | O que faz |
| --- | --- |
| **Lições & Código** (`#licoes`) | 5 Labs com checklist salvo no navegador, tabela de ligações, leitor de código com realce de sintaxe, explicação por linha, tour guiado, glossário com busca e download do `.ino`. |
| **Bancada de Circuitos** (`#bancada`) | Editor de fios estilo Tinkercad com simulador elétrico em tempo real: curto-circuito, sobretensão, falta de GND comum, peças queimadas, multímetro (V e continuidade), Monitor Serial e o firmware de cada Lab rodando no Nano virtual. Escolha a placa: **Nano clássico (5 V)** ou **Nano ESP32 (3,3 V, a do carro de telemetria)**; no ESP32 a bateria vai no VIN, o QRE-8D no 3V3, e ligar 5 V no VBUS ou nos pinos é apontado como erro. A montagem pode ser exportada/importada em `.json`. |
| **Pista F1 & PID** (`#pista`) | Pistas de F1 em miniatura (Interlagos, Monza, Mônaco, Suzuka e Oval). Física com inércia, atraso de atuação, ruído e limite de aderência: o robô **derrapa e sai da pista**. O **Instrutor de PID** lê a telemetria e diz quando mexer no Kp, no Kd e na velBase, com assistente passo a passo. |
| **Telemetria** (`#telemetria`) | Muro dos boxes do carro: cronometragem, mapa, gráficos, falhas ao vivo, rádio da equipe com voz e **check de box** que aponta o fio solto pelo nome do pino. Funciona com um **carro virtual** que usa a física da Pista e a **fiação montada na Bancada** (um fio esquecido lá vira um fio solto aqui). Conecta no **carro real** por **USB** ou **Bluetooth** (Chrome/Edge). |

Os links `#licoes`, `#bancada`, `#pista` e `#telemetria` abrem direto a tela (bom para mandar aos alunos).

## Rodar no computador

Requer Node.js 20.19+ (ou 22+).

```bash
npm install
npm run dev        # abre em http://localhost:5173/benchlabs/
npm test           # testes do simulador elétrico, da física e do instrutor
npm run typecheck  # TypeScript estrito
npm run build      # gera o site em dist/
```

## Publicação

Cada `push` na branch `main` roda o workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):
checagem de tipos → testes → build → publicação no GitHub Pages. Se algum passo falhar, o site antigo continua no ar.

## Logo da equipe

Cada aluno pode clicar no emblema do cabeçalho e carregar o logo (fica salvo no navegador).
Para fixar o logo oficial para todo mundo: coloque o arquivo em `public/logo.png` e, em
[`src/app/config.ts`](src/app/config.ts), troque o valor por `` `${import.meta.env.BASE_URL}logo.png` ``.

## Carro real (telemetria)

O firmware do carro (Arduino Nano ESP32) fica em [`firmware/telemetria`](firmware/telemetria) e usa a
**mesma pinagem da Bancada**. O protocolo (mensagens, comandos, falhas e nomes dos fios) está em
[docs/TELEMETRIA.md](docs/TELEMETRIA.md).

## Estrutura

```
firmware/
  telemetria/     Firmware do carro real (Nano ESP32): Wi-Fi, USB e Bluetooth com o mesmo protocolo
src/
  app/            App (rotas por hash, telas sob demanda), cabeçalho e configuração
  state/          Contextos: Lab ativo, ganhos PID, progresso e Monitor Serial
  hooks/          usePersistentState, useEvent/useLatest, useFlash, useHashRoute
  components/     Monitor Serial, ErrorBoundary, controles reutilizáveis
  components/ui/  Botão, abas/rádios (Segmented), painel, placar e barra: a base visual do app
  data/           Conteúdo dos Labs e glossário
  features/
    lessons/      Tela de lições + realce de sintaxe C++
    bench/        Bancada: engine/ (peças, redes, energia, firmware, fios) + interface
    track/        Pista: engine/ (pistas, física, instrutor) + canvas + interface
    telemetry/    Telemetria: engine/ (protocolo, fiação vinda da Bancada, carro virtual) + transportes (simulador, USB, Bluetooth) + interface
```

A lógica dos simuladores (`features/*/engine`) é TypeScript puro, sem React — por isso é coberta por testes
(`*.test.ts`) com simulações determinísticas.

## Identidade visual

Inspirada no muro de boxes da F1 e na bancada de eletrônica: fundo asfalto, faixa de zebra sob o cabeçalho,
números de cronometragem em **Saira Condensed**, texto em **Barlow** e código em **JetBrains Mono** (fontes
servidas pelo próprio site). As cores sempre significam algo: verde = ok/largar, zebra = erro/fora da pista,
âmbar = atenção, roxo = melhor volta/pista, cobre = fios/bancada. Os tokens ficam em `src/index.css` (`@theme`).

Detalhes da revisão técnica e das melhorias: [docs/AUDITORIA.md](docs/AUDITORIA.md).
