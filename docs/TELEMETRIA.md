# Telemetria do carro real — protocolo v1

O firmware do carro (`firmware/telemetria/telemetria.ino`, para **Arduino Nano ESP32**) manda e recebe
as **mesmas mensagens** por três caminhos. A aba **Telemetria** do Bench Labs e o painel servido pelo
próprio carro falam este protocolo, e o carro virtual da aba Telemetria também.

| Caminho | Como conectar | Onde funciona |
| --- | --- | --- |
| **USB** (Web Serial) | Cabo USB → aba Telemetria → **USB** | Chrome/Edge no computador |
| **Bluetooth LE** (UART Nordic) | Aba Telemetria → **Bluetooth** → `CurumimRacing` | Chrome/Edge em Android, Windows, Mac e ChromeOS (não no Safari do iPhone) |
| **Wi-Fi** (WebSocket, porta 81) | Rede `CurumimRacing` (senha `curumim123`) → `http://192.168.4.1` | Qualquer navegador conectado à rede do carro |

> O site do Bench Labs é HTTPS (GitHub Pages), e o navegador bloqueia conexões `ws://`/`http://` para o IP
> do carro (conteúdo misto). Por isso, de dentro do Bench Labs, use USB ou Bluetooth. O Wi-Fi serve para o
> painel que o próprio carro hospeda.

## Pinagem (igual à Bancada e aos Labs)

| Sinal | Pino do Nano |
| --- | --- |
| QRE-8D S1…S8 | D2, D3, D4, D7, D8, D12, A0, A1 |
| QRE-8D CTRL (LEDs IR) | D11 |
| ENA (PWM esq.) / IN1 / IN2 | D5 / A2 / A3 |
| ENB (PWM dir.) / IN3 / IN4 | D6 / A4 / A5 |
| Bateria (divisor 20k/10k) | A7 |
| Encoders (opcional) | D9 (esq.), D10 (dir.) |

**Nano ESP32 × Nano clássico.** A Bancada simula o Nano clássico (5 V). No carro real com **Nano ESP32**
(lógica de 3,3 V): o QRE-8D vai no **3V3**, e o Nano é alimentado por **BAT+ → VIN** (6–21 V). O pino 5V do
Nano ESP32 não é entrada de alimentação, então **não** ligue o 5V da L298N nele.

## Formato

Cada mensagem é **uma linha de JSON** terminada em `\n` (na USB e no Bluetooth). No Bluetooth a linha chega
em pedaços (20 a 244 bytes); junte até o `\n` (`LineFramer` em `src/features/telemetry/engine/protocol.ts`).
Linhas que não começam com `{` (mensagens de boot na USB) devem ser ignoradas.

### Do carro para o painel

**Telemetria** — 25 por segundo no Wi-Fi e na USB, 10 por segundo no Bluetooth:

```json
{"t":12034,"s":24,"n":[0,12,40,820,910,35,0,0],"pos":3512,"e":12,"u":3.4,"pl":143,"pr":137,"vb":7.84,
 "lu":712,"lm":980,"f":0,"fh":1,"m":1,"sr":0,"sx":0,"mc":0,"rl":-1,"rr":-1,"lp":2,"lt":22561,"lc":4120,
 "ox":812,"oy":-35,"dp":-1}
```

| Campo | Significado |
| --- | --- |
| `t` | Tempo do carro (ms) |
| `s` | Canais vendo a linha (bit 0 = S1) |
| `n` | Leitura normalizada 0–1000 de S1…S8 |
| `pos`, `e`, `u` | Posição da linha (0–7000), erro (`pos − 3500`) e saída do PID |
| `pl`, `pr` | PWM pedido para os motores esquerdo e direito (−255…255) |
| `vb` | Tensão da bateria (V); abaixo de 1 V = sem leitura |
| `lu`, `lm` | Duração do último laço de controle e o pior desde a limpeza (µs) |
| `f`, `fh` | Falhas ativas agora / que já ocorreram (bits, tabela abaixo) |
| `m` | Modo: 0 parado, 1 em pista, 2 calibrando, 3 check de box |
| `sr`, `sx`, `mc` | Canais reprovados na calibração / sem leitura (fio solto) / com mau contato |
| `rl`, `rr` | RPM das rodas (−1 = sem encoder) |
| `lp`, `lt`, `lc` | Voltas completas, última volta (ms), volta atual (ms; −1 sem cronômetro) |
| `ox`, `oy` | Posição estimada (mm) desde a linha de chegada (desenha o mapa da pista) |
| `dp` | Progresso do check de box (0–99; −1 fora do check) |

**Configuração** — ao conectar e sempre que muda:

```json
{"cfg":1,"v":1,"kp":0.05,"ki":0,"kd":1,"base":140,"max":230,"fs":1,"rst":"ligado",
 "ie":0,"id":0,"is":0,"ze":41,"zd":47,"mmpwm":2,"bitola":100}
```

`v` = versão do protocolo; `fs` = parar se perder o link; `rst` = motivo do último reset (watchdog,
queda de tensão…); `ie`/`id`/`is` = motor esquerdo, motor direito e ordem do sensor invertidos no software;
`ze`/`zd` = zona morta medida de cada motor; `mmpwm`/`bitola` = parâmetros da odometria.

**Evento**: `{"msg":"PAROU: linha perdida"}` · **Pergunta do check de box**: `{"pergunta":"frente"}`
(responda `frente=1` se o carro andou para a frente, `frente=0` se andou para trás).

**Resultado do check de box**:

```json
{"diag":1,"itens":[[2,"Motor esquerdo só gira em um sentido: fio IN1 (pino A2 do Nano) solto","IN1"]],
 "correcao":"nenhuma","ze":43,"zd":44,"ie":0,"id":0,"is":0,"ruido":[21,23,20,25,22,24,19,23]}
```

Cada item é `[nível, texto, fios]`: nível 0 ok, 1 aviso, 2 falha; `fios` são nomes curtos separados por
vírgula. Cada nome corresponde a pinos da Bancada (`WIRE_PINS` em `protocol.ts`):

| Fio | Pinos | Fio | Pinos |
| --- | --- | --- | --- |
| `S1`…`S8` | `qre.Sx` ↔ pino do canal | `ENA` / `ENB` | `l298.ENA`↔`nano.D5` / `l298.ENB`↔`nano.D6` |
| `SVCC` / `SGND` | alimentação do sensor | `IN1`…`IN4` | `l298.INx` ↔ `nano.A2`…`A5` |
| `OUTE` / `OUTD` | OUT1/OUT2 ↔ motor esq. / OUT3/OUT4 ↔ motor dir. | `V12` | bateria ↔ 12V/GND da L298N |
| `GNDC` | GND comum Nano ↔ L298N | `A7` | divisor da bateria |

### Falhas (`f` e `fh`)

| Bit | Falha | Bit | Falha |
| --- | --- | --- | --- |
| 0 | Linha perdida | 6 | Motor direito travado (encoder) |
| 1 | Tudo preto por ≥ 150 ms | 7 | Sem link com o painel |
| 2 | Calibração reprovada | 8 | Ruído (dois grupos de canais ativos) |
| 3 | Laço de controle atrasado | 9 | Mau contato em um canal do sensor |
| 4 | Bateria baixa | 10 | Fio de um canal do sensor solto |
| 5 | Motor esquerdo travado (encoder) | 11 | Bateria instável (conector) |

### Do painel para o carro

Texto curto (na USB e no Bluetooth, uma linha por comando):

| Comando | O que faz |
| --- | --- |
| `hb` | "Estou aqui": mande a cada 300 ms. Sem ele por 1,5 s, o carro para (se `failsafe=1`) |
| `cfg?` | Pede a configuração |
| `start` / `stop` | Larga / para |
| `calib` | Calibra o sensor (gira para os dois lados por 3 s) e salva |
| `check` | Roda o check de box (carro parado sobre a linha) |
| `clear` | Limpa o histórico de falhas |
| `save` | Salva a configuração na memória do ESP32 |
| `kp=` `ki=` `kd=` `base=` `max=` | Ajusta o controle |
| `failsafe=0/1` | Parar ou não se perder o link |
| `ie=` `id=` `is=` | Inverte motor esquerdo, direito ou a ordem do sensor manualmente |
| `frente=0/1` | Resposta à pergunta do check de box |

## Voltas

Uma **faixa preta transversal** na pista (os 8 canais no preto por menos de 150 ms) conta uma volta. A
primeira passagem só liga o cronômetro. Os 8 canais no preto por mais de 300 ms param o carro (carro
levantado ou sensor encostado no chão).

## Compatibilidade

Campos novos podem ser acrescentados sem mudar a versão. Quem lê deve ignorar campos desconhecidos e usar
valores padrão para os que faltarem (`parseMessage` já faz isso). Mudar o significado de um campo exige
`v` = 2.
