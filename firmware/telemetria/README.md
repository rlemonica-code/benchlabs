# Firmware de telemetria — Curumim Racing

Firmware do carro real (**Arduino Nano ESP32** + L298N + QRE-8D + motores N20), com a **mesma pinagem
da Bancada e dos Labs** do Bench Labs. Protocolo e ligações: [docs/TELEMETRIA.md](../../docs/TELEMETRIA.md).

## Gravar

1. Arduino IDE → Gerenciador de Placas → **Arduino ESP32 Boards** → placa **Arduino Nano ESP32**.
2. Ferramentas → **Pin Numbering → By Arduino pin (default)**.
3. Gerenciador de Bibliotecas → **WebSockets** (Markus Sattler). O Bluetooth usa a biblioteca BLE que já vem
   com o pacote do ESP32.
4. Abra `telemetria.ino` (o `painel.h` aparece como segunda aba) e grave.

## Usar

- **No Bench Labs**: aba **Telemetria** → **USB** (cabo) ou **Bluetooth** (`CurumimRacing`).
- **Sem internet / iPhone**: conecte na rede Wi-Fi `CurumimRacing` (senha `curumim123`) e abra
  `http://192.168.4.1`. O painel vem gravado no próprio carro (`painel.h`).

Antes da primeira corrida rode o **check de box** com o carro parado sobre a linha: ele testa cada canal do
sensor e cada motor nos dois sentidos, aponta o fio solto (ex.: *IN1, pino A2*) e corrige no software
motores com polaridade invertida.

## Ajustes no topo do `.ino`

| Constante | Para quê |
| --- | --- |
| `USE_ENCODER` | 1 se os N20 tiverem encoder (D9/D10) |
| `USE_VBAT` | 1 se o divisor da bateria estiver no A7 |
| `USE_BLE` | 1 = telemetria também por Bluetooth |
| `MM_S_POR_PWM`, `BITOLA_MM` | Odometria (desenho do mapa da pista) |
| `VBAT_DIV`, `VBAT_MIN` | Divisor da bateria e tensão mínima |

`painel.h` é o HTML do painel servido pelo carro. Para mudar o visual, edite o HTML entre `R"HTML(` e
`)HTML"`.
