/*
  ============================================================================
   CURUMIM RACING — Seguidor de linha com telemetria completa
  ============================================================================
   Placa ......: Arduino Nano ESP32 (ESP32-S3, dois núcleos)
   Sensor .....: RoboCore QRE-8D (8 canais, leitura por tempo de descarga RC)
   Motores ....: 2x N20 + ponte H dupla L298N
   Biblioteca .: "WebSockets" de Markus Sattler (Gerenciador de Bibliotecas)
   IDE ........: Ferramentas > Pin Numbering > "By Arduino pin (default)"
   Protocolo ..: docs/TELEMETRIA.md (versão 1)

   Núcleo 1: controle a 500 Hz (sensor, PID, motores, falhas, check de box)
   Núcleo 0: comunicação — a MESMA mensagem JSON sai por três caminhos:
     • Wi-Fi: rede "CurumimRacing" (senha curumim123) -> http://192.168.4.1
     • USB (Web Serial): aba Telemetria do Bench Labs, botão "USB"
     • Bluetooth LE (UART Nordic): aba Telemetria do Bench Labs, botão "Bluetooth"

   LIGAÇÕES — a mesma pinagem da Bancada e dos Labs do Bench Labs
   QRE-8D  : VCC->3V3 (no Nano ESP32 a lógica é 3,3 V)  GND->GND  CTRL->D11
             S1->D2 S2->D3 S3->D4 S4->D7 S5->D8 S6->D12 S7->A0 S8->A1
   L298N   : ENA->D5 IN1->A2 IN2->A3   ENB->D6 IN3->A4 IN4->A5
             (TIRE os jumpers de ENA e ENB para usar o PWM)
             OUT1/OUT2 -> motor esq   OUT3/OUT4 -> motor dir
             12V -> bateria   GND -> GND da bateria E do Nano (GND comum)
   Nano    : VIN -> bateria (6 a 21 V). No Nano ESP32 NÃO use o 5V da L298N:
             o pino 5V dele não é entrada de alimentação.
   Encoder : (opcional) canal A esq->D9, canal A dir->D10
   Bateria : divisor resistivo 20k/10k -> A7 (NUNCA ligar a bateria direto)

   CHECK DE BOX (botão no painel, carrinho parado SOBRE a linha)
   1. Sensor: detecta fio de canal solto, VCC do sensor solto, mau contato e ruído
   2. Motores: pulso em cada motor e observa para onde a linha anda no sensor
      -> motor que não responde (fio solto), polaridade invertida, zona morta
   3. Corrige as inversões no software e salva na memória do ESP32
  ============================================================================
*/

#include <WiFi.h>
#include <WebServer.h>
#include <WebSocketsServer.h>
#include <Preferences.h>
#include <esp_task_wdt.h>
#include <esp_system.h>
#include <stdarg.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include "painel.h"

// ======================== CONFIGURAÇÃO DE HARDWARE ==========================
#define USE_ENCODER 0          // 1 se os N20 tiverem encoder
#define USE_VBAT    1          // 1 se o divisor da bateria estiver em A7
#define USE_BLE     1          // 1 = telemetria também por Bluetooth LE
#define PROTOCOLO   1          // versão do protocolo (docs/TELEMETRIA.md)

const char* AP_SSID = "CurumimRacing";
const char* AP_PASS = "curumim123";        // mínimo 8 caracteres

// Mesma ordem da Bancada do Bench Labs (SENSOR_MAP em src/features/bench/engine/parts.ts)
const uint8_t SENS_PINS[8] = {D2, D3, D4, D7, D8, D12, A0, A1};
const char*   SENS_NOMES[8] = {"D2", "D3", "D4", "D7", "D8", "D12", "A0", "A1"};
const bool LINHA_PRETA     = true;   // linha preta em fundo branco

// L298N
#define PIN_CTRL  D11   // LEDs IR do QRE-8D (HIGH = ligados)
#define PIN_ENA   D5    // PWM motor esquerdo
#define PIN_IN1   A2
#define PIN_IN2   A3
#define PIN_ENB   D6    // PWM motor direito
#define PIN_IN3   A4
#define PIN_IN4   A5
#define PIN_ENC_E D9
#define PIN_ENC_D D10
#define PIN_VBAT  A7

const float VBAT_DIV = 3.0f;         // (R1+R2)/R2  -> 20k/10k = 3
const float VBAT_MIN = 6.8f;         // 2S LiPo: 6,8 V é o limite seguro

const uint32_t PERIODO_MS        = 2;     // 500 Hz
const uint16_t RC_TIMEOUT_US     = 1000;  // tempo máximo de leitura do QRE
const uint16_t RC_RAPIDO_US      = 8;     // mais rápido que isso = canal sem sensor (fio solto)
const uint16_t RC_SALTO_US       = 600;   // salto entre leituras seguidas: impossível com o carro andando
const uint32_t PERDIDA_PARAR_MS  = 600;
const uint32_t PRETO_PARAR_MS    = 300;
const uint32_t CHEGADA_MAX_MS    = 150;   // faixa preta mais curta que isso = volta
const uint32_t LINK_TIMEOUT_MS   = 1500;
const uint32_t CALIB_MS          = 3000;
const uint32_t TELEM_MS          = 40;    // 25 pacotes por segundo
const float    PULSOS_POR_VOLTA  = 7.0f * 150.0f;
const float    MM_S_POR_PWM      = 2.0f;  // velocidade da roda (mm/s) por unidade de PWM
const float    BITOLA_MM         = 100.0f; // distância entre as rodas

// ================== CONFIGURAÇÃO AJUSTÁVEL (salva no ESP32) =================
struct Config {
  uint16_t versao;
  float    kp, ki, kd;
  int16_t  base, maxv;
  bool     failsafe;
  bool     invE, invD, invS;   // correções de fiação (definidas pelo check de box)
  uint8_t  zmE, zmD;           // zona morta medida de cada motor
  uint16_t calMin[8], calMax[8];
};
const uint16_t CFG_VERSAO = 3;
Config cfg;
Preferences prefs;

void cfgPadrao() {
  cfg.versao = CFG_VERSAO;
  cfg.kp = 0.05f; cfg.ki = 0.0f; cfg.kd = 1.0f;
  cfg.base = 140; cfg.maxv = 230; cfg.failsafe = true;
  cfg.invE = cfg.invD = cfg.invS = false;
  cfg.zmE = cfg.zmD = 40;
  for (int i = 0; i < 8; i++) { cfg.calMin[i] = 0; cfg.calMax[i] = RC_TIMEOUT_US; }
}
void cfgCarregar() {
  cfgPadrao();
  prefs.begin("curumim", true);
  if (prefs.getBytesLength("cfg") == sizeof(Config)) {
    Config c; prefs.getBytes("cfg", &c, sizeof c);
    if (c.versao == CFG_VERSAO) cfg = c;
  }
  prefs.end();
}
void cfgSalvar() {
  prefs.begin("curumim", false);
  prefs.putBytes("cfg", &cfg, sizeof cfg);
  prefs.end();
}

// ============================== FALHAS =====================================
enum : uint16_t {
  F_LINHA_PERDIDA  = 1 << 0,
  F_TUDO_PRETO     = 1 << 1,
  F_SENSOR_TRAVADO = 1 << 2,
  F_LACO_ATRASADO  = 1 << 3,
  F_BATERIA        = 1 << 4,
  F_MOTOR_E        = 1 << 5,
  F_MOTOR_D        = 1 << 6,
  F_SEM_LINK       = 1 << 7,
  F_RUIDO          = 1 << 8,
  F_MAU_CONTATO    = 1 << 9,   // canal do sensor liga/desliga sozinho
  F_FIO_SENSOR     = 1 << 10,  // canal do sensor sem leitura (fio solto)
  F_BAT_INSTAVEL   = 1 << 11,  // tensão cai de repente: conector da bateria
};

enum Modo : uint8_t { PARADO = 0, CORRENDO = 1, CALIBRANDO = 2, CHECK = 3 };

enum Evento : uint8_t {
  EV_LARGOU, EV_PAROU_CMD, EV_PAROU_PERDIDA, EV_PAROU_PRETO,
  EV_PAROU_LINK, EV_PAROU_MOTOR, EV_CALIB_OK, EV_CALIB_FALHA, EV_VOLTA,
  EV_CHECK_INI, EV_PERGUNTA_FRENTE, EV_CHECK_FIM, EV_BAT_DESC, EV_SALVO, EV_CFG
};

struct Telem {
  uint32_t t;
  uint16_t n[8];
  uint8_t  bits;
  int16_t  pos, erro;
  float    u;
  int16_t  pwmE, pwmD;
  float    vbat;
  uint16_t loopUs, loopMax;
  uint16_t f, fh;
  uint8_t  modo;
  uint8_t  sensRuins, soltos, mauContato;
  float    rpmE, rpmD;
  uint16_t voltas;
  uint32_t ultimaVolta;
  int32_t  voltaAtual;
  float    odoX, odoY;
  int8_t   diagProg;
};

// ===================== ESTADO COMPARTILHADO ================================
volatile bool  cmdLargar = false, cmdParar = false, cmdCalib = false, cmdLimpar = false;
volatile bool  cmdCheck = false, cmdSalvar = false;
volatile int8_t respostaFrente = -1;
volatile uint32_t ultimoHb = 0;

portMUX_TYPE  mux = PORTMUX_INITIALIZER_UNLOCKED;
Telem         telemComp;
QueueHandle_t filaEventos;

char          diagJson[2600];
volatile bool diagPronto = false;

WebServer        http(80);
WebSocketsServer ws(81);

#if USE_ENCODER
volatile uint32_t pulsosE = 0, pulsosD = 0;
void IRAM_ATTR isrE() { pulsosE++; }
void IRAM_ATTR isrD() { pulsosD++; }
#endif

void evento(Evento e) { uint8_t x = e; xQueueSend(filaEventos, &x, 0); }

// ============================ MOTORES ======================================
// zm > 0: abaixo da zona morta o motor é desligado (não gira, só esquentaria)
void motor(int pwm, uint8_t in1, uint8_t in2, uint8_t pinPwm, bool inv, uint8_t zm) {
  pwm = constrain(pwm, -255, 255);
  if (abs(pwm) < zm) pwm = 0;
  if (inv) pwm = -pwm;
  digitalWrite(in1, pwm >= 0 ? HIGH : LOW);
  digitalWrite(in2, pwm <  0 ? HIGH : LOW);
  analogWrite(pinPwm, abs(pwm));
}
void motores(int e, int d, bool usarZM = true) {
  motor(e, PIN_IN1, PIN_IN2, PIN_ENA, cfg.invE, usarZM ? cfg.zmE : 0);
  motor(d, PIN_IN3, PIN_IN4, PIN_ENB, cfg.invD, usarZM ? cfg.zmD : 0);
}

// ============================ SENSOR RC ====================================
void lerRC(uint16_t* v) {
  for (int i = 0; i < 8; i++) { pinMode(SENS_PINS[i], OUTPUT); digitalWrite(SENS_PINS[i], HIGH); }
  delayMicroseconds(10);
  for (int i = 0; i < 8; i++) { pinMode(SENS_PINS[i], INPUT); v[i] = RC_TIMEOUT_US; }
  uint32_t t0 = micros();
  uint8_t pend = 0xFF;
  while (pend) {
    uint32_t dt = micros() - t0;
    if (dt >= RC_TIMEOUT_US) break;
    for (int i = 0; i < 8; i++) {
      if ((pend & (1 << i)) && digitalRead(SENS_PINS[i]) == LOW) {
        v[i] = dt;
        pend &= ~(1 << i);
      }
    }
  }
}

// ========================= CHECK DE BOX ====================================
// Cada problema encontrado aponta o(s) fio(s) suspeito(s), com o mesmo nome
// usado no mapa de ligações do painel:
//   S1..S8 (D2 D3 D4 D7 D8 D12 A0 A1), SVCC, SGND, ENA, IN1, IN2, OUTE, ENB, IN3, IN4, OUTD, V12, GNDC, A7
enum FaseCheck : uint8_t { CK_SENSOR, CK_MOTOR, CK_VOLTA, CK_PAUSA, CK_FRENTE, CK_ESPERA, CK_FIM };

float vbatAtual = 0;   // atualizado pela tarefa de controle

struct Check {
  FaseCheck fase;
  uint32_t  t0, tPasso;
  uint32_t  n, rapidas[8], timeouts[8], toggles[8];
  float     soma[8], soma2[8];
  uint16_t  rawAnt[8];
  uint32_t  nLinha; float posSoma;
  float     base, posF, posDet;
  uint8_t   m;               // 0 = esquerdo, 1 = direito
  int8_t    dir;             // +1 = comando positivo, -1 = negativo
  int       pwm;
  bool      fr[2], tr[2];    // girou com comando positivo / negativo
  int8_t    sinal[2];        // para onde a linha anda com comando positivo
  uint8_t   zm[2];
  uint8_t   ignorar;
  uint16_t  ruido[8];
  uint8_t   nItens;
  uint8_t   nivel[16];       // 0 ok, 1 aviso, 2 falha
  char      txt[16][110];
  char      fio[16][24];
  char      correcao[120];
} ck;

void ckItem(uint8_t nivel, const char* fio, const char* fmt, ...) {
  if (ck.nItens >= 16) return;
  va_list ap; va_start(ap, fmt);
  vsnprintf(ck.txt[ck.nItens], sizeof ck.txt[0], fmt, ap);
  va_end(ap);
  strncpy(ck.fio[ck.nItens], fio, sizeof ck.fio[0] - 1);
  ck.nivel[ck.nItens++] = nivel;
}

void ckIniciar(uint32_t agora) {
  memset(&ck, 0, sizeof ck);
  ck.fase = CK_SENSOR; ck.t0 = agora;
  strcpy(ck.correcao, "nenhuma");
}

void ckPublicar() {
  int p = snprintf(diagJson, sizeof diagJson, "{\"diag\":1,\"itens\":[");
  for (int i = 0; i < ck.nItens && p < (int)sizeof diagJson - 160; i++)
    p += snprintf(diagJson + p, sizeof diagJson - p, "%s[%u,\"%s\",\"%s\"]", i ? "," : "", ck.nivel[i], ck.txt[i], ck.fio[i]);
  p += snprintf(diagJson + p, sizeof diagJson - p,
    "],\"correcao\":\"%s\",\"ze\":%u,\"zd\":%u,\"ie\":%d,\"id\":%d,\"is\":%d,\"ruido\":[%u,%u,%u,%u,%u,%u,%u,%u]}",
    ck.correcao, cfg.zmE, cfg.zmD, cfg.invE, cfg.invD, cfg.invS,
    ck.ruido[0], ck.ruido[1], ck.ruido[2], ck.ruido[3], ck.ruido[4], ck.ruido[5], ck.ruido[6], ck.ruido[7]);
  diagPronto = true;
}

void ckAnalisarMotores() {
  const char* nome[2]  = {"esquerdo", "direito"};
  const char* en[2]    = {"ENA", "ENB"};
  const char* enPin[2] = {"D5", "D6"};
  const char* inA[2]   = {"IN1", "IN3"};   // nível alto no comando positivo (sem inversão)
  const char* inB[2]   = {"IN2", "IN4"};
  const char* pinA[2]  = {"A2", "A4"};
  const char* pinB[2]  = {"A3", "A5"};
  const char* out[2]   = {"OUTE", "OUTD"};
  const char* outTxt[2]= {"OUT1/OUT2", "OUT3/OUT4"};
  bool inv[2] = {cfg.invE, cfg.invD};
  bool gira[2] = {ck.fr[0] || ck.tr[0], ck.fr[1] || ck.tr[1]};

  if (!gira[0] && !gira[1]) {
#if USE_VBAT
    if (vbatAtual < 1.0f)
      ckItem(2, "V12", "Nenhum motor gira e a bateria lê 0 V: bateria desconectada ou fio 12V da L298N solto");
    else
#endif
      ckItem(2, "V12,GNDC", "Nenhum motor gira: alimentação da L298N (12V / GND da bateria) ou GND comum entre Nano e L298N solto");
    ck.fase = CK_FIM; return;
  }
  for (int m = 0; m < 2; m++) {
    if (!gira[m]) {
      char f[24]; snprintf(f, sizeof f, "%s,%s", en[m], out[m]);
      ckItem(2, f, "Motor %s não gira em nenhum sentido: fio %s (%s) solto, fio do motor %s solto ou motor queimado",
             nome[m], en[m], enPin[m], outTxt[m]);
    } else if (ck.fr[m] != ck.tr[m]) {
      // o sentido que falhou diz qual entrada da L298N não recebe o comando
      bool falhouPos = !ck.fr[m];
      bool usaA = falhouPos != inv[m];      // comando positivo usa INa, a menos que esteja invertido
      ckItem(2, usaA ? inA[m] : inB[m], "Motor %s só gira em um sentido: fio %s (pino %s do Nano) solto ou com mau contato",
             nome[m], usaA ? inA[m] : inB[m], usaA ? pinA[m] : pinB[m]);
    } else {
      ckItem(0, "", "Motor %s gira nos dois sentidos", nome[m]);
    }
  }
#if USE_VBAT
  if (vbatAtual < 1.0f)
    ckItem(1, "A7", "Motores giram mas a bateria lê 0 V: divisor resistivo do A7 solto");
#endif
  if (gira[0]) cfg.zmE = ck.zm[0];
  if (gira[1]) cfg.zmD = ck.zm[1];
  if (gira[0] && gira[1]) {
    ckItem(0, "", "Zona morta medida: esquerdo %u, direito %u", ck.zm[0], ck.zm[1]);
    if (abs((int)ck.zm[0] - (int)ck.zm[1]) > 25)
      ckItem(1, "", "Motores bem diferentes entre si (zona morta %u x %u): o carro tende a puxar para um lado", ck.zm[0], ck.zm[1]);
  } else { ck.fase = CK_FIM; return; }

  // Polaridade: motor esquerdo com comando positivo deve levar a linha para o lado do S1
  int sE = ck.sinal[0], sD = ck.sinal[1];
  if (sE < 0 && sD > 0) { ckItem(0, "", "Polaridade dos dois motores correta"); ck.fase = CK_FIM; }
  else if (sE > 0 && sD > 0) {
    cfg.invE = !cfg.invE;
    ckItem(1, "OUTE", "Motor esquerdo com polaridade invertida");
    strcpy(ck.correcao, "Motor esquerdo invertido no software (ou troque os fios OUT1/OUT2)");
    ck.fase = CK_FIM;
  }
  else if (sE < 0 && sD < 0) {
    cfg.invD = !cfg.invD;
    ckItem(1, "OUTD", "Motor direito com polaridade invertida");
    strcpy(ck.correcao, "Motor direito invertido no software (ou troque os fios OUT3/OUT4)");
    ck.fase = CK_FIM;
  }
  else if (ck.fr[0] && ck.fr[1]) { ck.fase = CK_FRENTE; ck.t0 = millis(); }  // ambíguo: pergunta
  else { ckItem(1, "", "Polaridade não verificada: um motor só gira em um sentido"); ck.fase = CK_FIM; }
}

void ckRampa(uint32_t agora, uint8_t m, int8_t dir) {
  ck.m = m; ck.dir = dir; ck.pwm = 25; ck.fase = CK_MOTOR; ck.t0 = ck.tPasso = agora;
}

// Executa um passo do check de box. Devolve os PWMs a aplicar (sem zona morta).
void ckPasso(uint32_t agora, const uint16_t* raw, const uint16_t* n, uint8_t bits, uint8_t ativos, int16_t pos, int& pe, int& pd) {
  pe = pd = 0;
  if (ck.ignorar) {   // recalcula a posição sem os canais com defeito
    uint32_t sm = 0, pw = 0; ativos = 0;
    for (int k = 0; k < 8; k++) {
      int i = cfg.invS ? 7 - k : k;
      if (ck.ignorar >> i & 1) continue;
      if (n[k] > 500) { ativos++; sm += (uint32_t)n[k] * k * 1000; pw += n[k]; }
    }
    if (ativos) pos = sm / pw;
  }
  if (ativos > 0 && ativos < 8) ck.posF = ck.posF * 0.8f + pos * 0.2f;

  switch (ck.fase) {
    case CK_SENSOR: {
      ck.n++;
      for (int i = 0; i < 8; i++) {
        if (raw[i] < RC_RAPIDO_US) ck.rapidas[i]++;
        if (raw[i] >= RC_TIMEOUT_US) ck.timeouts[i]++;
        ck.soma[i] += raw[i]; ck.soma2[i] += (float)raw[i] * raw[i];
        if (ck.n > 1 && abs((int)raw[i] - (int)ck.rawAnt[i]) > RC_SALTO_US) ck.toggles[i]++;
        ck.rawAnt[i] = raw[i];
      }
      if (ativos > 0 && ativos < 8) { ck.nLinha++; ck.posSoma += pos; }
      if (agora - ck.t0 < 600) break;

      uint8_t soltos = 0, pretos = 0;
      for (int i = 0; i < 8; i++) {
        float m = ck.soma[i] / ck.n;
        float var = ck.soma2[i] / ck.n - m * m;
        ck.ruido[i] = var > 0 ? (uint16_t)sqrtf(var) : 0;
        char f[4]; snprintf(f, sizeof f, "S%d", i + 1);
        if (ck.rapidas[i] > ck.n * 8 / 10) { soltos |= 1 << i; ckItem(2, f, "S%d sem leitura: fio do canal S%d (pino %s) solto ou desconectado", i + 1, i + 1, SENS_NOMES[i]); }
        if (ck.timeouts[i] > ck.n * 9 / 10) pretos++;
        if (ck.toggles[i] > 4) ckItem(1, f, "S%d oscilando sozinho: mau contato no fio S%d (pino %s) ou na solda", i + 1, i + 1, SENS_NOMES[i]);
        else if (ck.ruido[i] > 80 && !(soltos >> i & 1)) ckItem(1, f, "S%d com ruído alto (%u µs)", i + 1, ck.ruido[i]);
      }
      if (pretos == 8) {
        ckItem(2, "SVCC,SGND", "Os 8 canais no preto: fio VCC ou GND do sensor solto (ou carro levantado/fora da pista)");
        ck.fase = CK_FIM; break;
      }
      ck.ignorar = soltos;
      for (int i = 0; i < 8; i++) if (ck.toggles[i] > 4) ck.ignorar |= 1 << i;
      if (!soltos) ckItem(0, "", "Sensor: os 8 canais respondendo");
      if (ck.ignorar) ckItem(1, "", "Canais com defeito foram ignorados no teste dos motores");
      if (ck.nLinha < ck.n * 8 / 10) {
        ckItem(2, "", "Linha não encontrada: coloque o carro parado sobre a linha e repita");
        ck.fase = CK_FIM; break;
      }
      ck.base = ck.posSoma / ck.nLinha; ck.posF = ck.base;
      ckRampa(agora, 0, 1);
      break;
    }

    case CK_MOTOR: {   // sobe o PWM aos poucos até a linha se mexer
      if (ativos == 0) { ckItem(2, "", "Perdeu a linha durante o teste do motor %s", ck.m ? "direito" : "esquerdo"); ck.fase = CK_FIM; break; }
      if (agora - ck.tPasso >= 40) { ck.tPasso = agora; ck.pwm += 2; }
      int p = ck.pwm * ck.dir;
      if (ck.m == 0) pe = p; else pd = p;
      float dp = ck.posF - ck.base;
      if (fabsf(dp) > 200) {
        int8_t s = dp > 0 ? 1 : -1;
        if (ck.dir > 0) ck.fr[ck.m] = true; else ck.tr[ck.m] = true;
        if (!ck.zm[ck.m]) ck.zm[ck.m] = max(0, ck.pwm - 4);     // desconta o atraso do motor
        ck.sinal[ck.m] = s * ck.dir;                               // normaliza para o comando positivo
        ck.posDet = ck.posF;
        ck.fase = CK_VOLTA; ck.t0 = agora; pe = pd = 0;
      } else if (ck.pwm > 200) {
        pe = pd = 0;
        if (ck.dir > 0) ckRampa(agora, ck.m, -1);                  // não foi: tenta o outro sentido
        else { ck.fase = CK_PAUSA; ck.t0 = agora; }
      }
      break;
    }

    case CK_VOLTA: {   // sentido oposto: devolve o carro e testa a outra entrada da L298N
      int p = -(ck.zm[ck.m] + 20) * ck.dir;
      if (ck.m == 0) pe = p; else pd = p;
      float voltou = (ck.posDet - ck.posF) * (ck.posDet > ck.base ? 1 : -1);
      if (voltou > 120) {
        if (ck.dir > 0) ck.tr[ck.m] = true; else ck.fr[ck.m] = true;
        pe = pd = 0; ck.fase = CK_PAUSA; ck.t0 = agora;
      } else if (agora - ck.t0 > 1500 || ativos == 0) {
        pe = pd = 0; ck.fase = CK_PAUSA; ck.t0 = agora;
      }
      break;
    }

    case CK_PAUSA:
      if (agora - ck.t0 < 300) break;
      if (ck.m == 0) { ck.base = ck.posF; ckRampa(agora, 1, 1); }
      else ckAnalisarMotores();
      break;

    case CK_FRENTE: {   // os dois com comando positivo por 250 ms
      int p = max(ck.zm[0], ck.zm[1]) + 40;
      pe = pd = p;
      if (agora - ck.t0 > 250) { pe = pd = 0; respostaFrente = -1; evento(EV_PERGUNTA_FRENTE); ck.fase = CK_ESPERA; ck.t0 = agora; }
      break;
    }

    case CK_ESPERA:
      if (respostaFrente == 1) {
        cfg.invS = !cfg.invS;
        ckItem(1, "OUTE,OUTD", "Sensor montado ao contrário OU fios dos motores trocados entre esquerdo e direito");
        strcpy(ck.correcao, "Ordem dos sensores invertida no software (mesmo efeito para os dois casos)");
        ck.fase = CK_FIM;
      } else if (respostaFrente == 0) {
        cfg.invE = !cfg.invE; cfg.invD = !cfg.invD;
        ckItem(1, "OUTE,OUTD", "Os dois motores com polaridade invertida");
        strcpy(ck.correcao, "Os dois motores invertidos no software (ou troque OUT1/OUT2 e OUT3/OUT4)");
        ck.fase = CK_FIM;
      } else if (agora - ck.t0 > 20000) {
        ckItem(1, "", "Sem resposta à pergunta: polaridade não corrigida. Rode o check de novo");
        ck.fase = CK_FIM;
      }
      break;

    case CK_FIM: break;
  }
}

// ===================== TAREFA DE CONTROLE (NÚCLEO 1) =======================
void taskControle(void*) {
  esp_task_wdt_add(NULL);

  uint16_t raw[8], n[8], tmpMin[8], tmpMax[8];
  Modo     modo = PARADO;
  float    integ = 0, u = 0;
  int16_t  erro = 0, erroAnt = 0;
  int8_t   ultimoLado = 1;
  int      pwmE = 0, pwmD = 0;
  bool     usarZM = true;
  uint32_t perdidaDesde = 0, pretoDesde = 0, ruidoDesde = 0, atrasoAte = 0, calibIni = 0;
  uint32_t tAnt = 0;
  uint16_t fh = 0, fixas = 0, loopMax = 0;
  uint8_t  sensRuins = 0;
  float    vbat = 0, vAnt = 0;
  uint32_t tBat = 0, batInstAte = 0;
  float    rpmE = -1, rpmD = -1;
  uint16_t voltas = 0;
  uint32_t voltaIni = 0, ultimaVolta = 0;
  float    odoX = 0, odoY = 0, odoH = 0;
  // monitor de fiação do sensor (janelas de 250 ms)
  uint32_t janIni = 0, janN = 0;
  uint16_t janTog[8] = {0}, janRap[8] = {0};
  uint16_t rawAnt[8] = {0};
  uint8_t  mauContato = 0, soltos = 0;
#if USE_ENCODER
  uint32_t tEnc = 0; uint8_t travE = 0, travD = 0;
#endif

  TickType_t ultimo = xTaskGetTickCount();

  for (;;) {
    uint32_t t0 = micros();
    uint32_t agora = millis();
    uint16_t f = fixas;

    // ---------- comandos ----------
    if (cmdLimpar) { cmdLimpar = false; fh = 0; loopMax = 0; }
    if (cmdParar)  { cmdParar  = false; if (modo != PARADO) { modo = PARADO; evento(EV_PAROU_CMD); } }
    if (cmdCalib)  {
      cmdCalib = false;
      if (modo == PARADO) { modo = CALIBRANDO; calibIni = agora; for (int i = 0; i < 8; i++) { tmpMin[i] = 0xFFFF; tmpMax[i] = 0; } }
    }
    if (cmdCheck)  { cmdCheck = false; if (modo == PARADO) { modo = CHECK; ckIniciar(agora); evento(EV_CHECK_INI); } }
    if (cmdLargar) {
      cmdLargar = false;
      if (modo == PARADO) {
        modo = CORRENDO; integ = 0; erroAnt = 0; perdidaDesde = pretoDesde = 0;
        voltas = 0; voltaIni = 0; ultimaVolta = 0; odoX = odoY = odoH = 0;
        ultimoHb = agora;
        evento(EV_LARGOU);
      }
    }
    if (cmdSalvar && modo == PARADO) { cmdSalvar = false; cfgSalvar(); evento(EV_SALVO); }

    // ---------- sensor ----------
    lerRC(raw);
    uint8_t  bits = 0, ativos = 0, grupos = 0;
    uint32_t soma = 0, peso = 0;
    for (int k = 0; k < 8; k++) {
      int i = cfg.invS ? 7 - k : k;               // ordem lógica dos canais
      long faixa = (long)cfg.calMax[i] - cfg.calMin[i];
      long v = faixa > 0 ? ((long)raw[i] - cfg.calMin[i]) * 1000L / faixa : 0;
      v = constrain(v, 0L, 1000L);
      if (!LINHA_PRETA) v = 1000 - v;
      n[k] = v;
      if (v > 500) { bits |= 1 << k; ativos++; soma += (uint32_t)v * k * 1000; peso += v; }
    }
    for (int i = 0; i < 8; i++)
      if ((bits >> i & 1) && (i == 0 || !(bits >> (i - 1) & 1))) grupos++;
    int16_t pos = ativos ? soma / peso : (ultimoLado > 0 ? 7000 : 0);

    // ---------- monitor de fiação do sensor ----------
    if (modo != CHECK) {
      janN++;
      for (int i = 0; i < 8; i++) {
        if (raw[i] < RC_RAPIDO_US) janRap[i]++;
        if (abs((int)raw[i] - (int)rawAnt[i]) > RC_SALTO_US) janTog[i]++;   // salto brusco no canal físico
        rawAnt[i] = raw[i];
      }
      if (agora - janIni >= 250) {
        mauContato = 0; soltos = 0;
        for (int i = 0; i < 8; i++) {
          uint16_t viz = 0;
          if (i > 0) viz = max(viz, janTog[i - 1]);
          if (i < 7) viz = max(viz, janTog[i + 1]);
          if (janTog[i] >= 6 && viz <= 2) mauContato |= 1 << i;
          if (janN && janRap[i] > janN * 8 / 10) soltos |= 1 << i;
          janTog[i] = janRap[i] = 0;
        }
        janN = 0; janIni = agora;
      }
      if (mauContato) f |= F_MAU_CONTATO;
      if (soltos)     f |= F_FIO_SENSOR;
    }

    // ---------- bateria ----------
#if USE_VBAT
    if (agora - tBat >= 100) {
      tBat = agora;
      float v = analogReadMilliVolts(PIN_VBAT) * VBAT_DIV / 1000.0f;
      if (vAnt > 5.0f && v < 1.0f) { batInstAte = agora + 3000; evento(EV_BAT_DESC); }
      else if (vAnt > 5.0f && v < vAnt - 1.0f) batInstAte = agora + 3000;   // queda brusca
      vAnt = v;
      vbat = (vbat < 0.1f) ? v : vbat * 0.8f + v * 0.2f;
      vbatAtual = vbat;
    }
    if (vbat > 1.0f && vbat < VBAT_MIN) f |= F_BATERIA;
    if ((int32_t)(batInstAte - agora) > 0) f |= F_BAT_INSTAVEL;
#endif

    // ---------- encoders ----------
#if USE_ENCODER
    if (agora - tEnc >= 200) {
      tEnc = agora;
      uint32_t pe = pulsosE; pulsosE = 0;
      uint32_t pd = pulsosD; pulsosD = 0;
      rpmE = pe / PULSOS_POR_VOLTA * 300.0f;
      rpmD = pd / PULSOS_POR_VOLTA * 300.0f;
      travE = (abs(pwmE) > 120 && pe == 0) ? travE + 1 : 0;
      travD = (abs(pwmD) > 120 && pd == 0) ? travD + 1 : 0;
    }
    if (travE >= 2) f |= F_MOTOR_E;
    if (travD >= 2) f |= F_MOTOR_D;
#endif

    // ---------- máquina de estados ----------
    u = 0; usarZM = true;
    if (modo == CALIBRANDO) {
      for (int i = 0; i < 8; i++) {
        if (raw[i] < tmpMin[i]) tmpMin[i] = raw[i];
        if (raw[i] > tmpMax[i]) tmpMax[i] = raw[i];
      }
      // começa com meia oscilação para varrer os dois lados da linha por igual
      int s = ((agora - calibIni + 250) / 500) % 2 ? 90 : -90;
      pwmE = s; pwmD = -s;
      if (agora - calibIni >= CALIB_MS) {
        modo = PARADO; sensRuins = 0;
        for (int i = 0; i < 8; i++) if (tmpMax[i] - tmpMin[i] < 150) sensRuins |= 1 << i;
        if (!sensRuins) {
          for (int i = 0; i < 8; i++) { cfg.calMin[i] = tmpMin[i]; cfg.calMax[i] = tmpMax[i]; }
          fixas &= ~F_SENSOR_TRAVADO; cfgSalvar();
          evento(EV_CALIB_OK);
        } else { fixas |= F_SENSOR_TRAVADO; evento(EV_CALIB_FALHA); }
      }
    }
    else if (modo == CHECK) {
      ckPasso(agora, raw, n, bits, ativos, pos, pwmE, pwmD);
      usarZM = false;
      if (ck.fase == CK_FIM) {
        modo = PARADO; pwmE = pwmD = 0;
        cfgSalvar(); ckPublicar(); evento(EV_CHECK_FIM);
      }
    }
    else if (modo == CORRENDO) {
      bool linkOk = agora - ultimoHb < LINK_TIMEOUT_MS;
      if (!linkOk) f |= F_SEM_LINK;

      if (ativos == 0) {
        f |= F_LINHA_PERDIDA;
        if (!perdidaDesde) perdidaDesde = agora;
        erro = ultimoLado > 0 ? 3500 : -3500;
        if (agora - perdidaDesde > PERDIDA_PARAR_MS) { modo = PARADO; evento(EV_PAROU_PERDIDA); }
      } else {
        perdidaDesde = 0;
        erro = pos - 3500;
        if (erro > 300) ultimoLado = 1; else if (erro < -300) ultimoLado = -1;
      }

      if (ativos == 8) {
        if (!pretoDesde) pretoDesde = agora;
        if (agora - pretoDesde >= CHEGADA_MAX_MS) f |= F_TUDO_PRETO;
        if (agora - pretoDesde > PRETO_PARAR_MS) { modo = PARADO; evento(EV_PAROU_PRETO); }
      } else {
        if (pretoDesde && agora - pretoDesde < CHEGADA_MAX_MS) {
          if (voltaIni) { ultimaVolta = agora - voltaIni; voltas++; evento(EV_VOLTA); }
          voltaIni = agora;
          odoX = odoY = odoH = 0;
        }
        pretoDesde = 0;
      }

      if (grupos > 1) { if (!ruidoDesde) ruidoDesde = agora; if (agora - ruidoDesde > 50) f |= F_RUIDO; }
      else ruidoDesde = 0;

      if (modo == CORRENDO && cfg.failsafe && !linkOk)       { modo = PARADO; evento(EV_PAROU_LINK); }
      if (modo == CORRENDO && (f & (F_MOTOR_E | F_MOTOR_D))) { modo = PARADO; evento(EV_PAROU_MOTOR); }

      if (modo == CORRENDO) {
        integ = constrain(integ + erro, -50000.0f, 50000.0f);
        u = cfg.kp * erro + cfg.ki * integ + cfg.kd * (erro - erroAnt);
        erroAnt = erro;
        pwmE = constrain(cfg.base + (int)u, -cfg.maxv, cfg.maxv);
        pwmD = constrain(cfg.base - (int)u, -cfg.maxv, cfg.maxv);
      }
    }
    if (modo == PARADO) { pwmE = 0; pwmD = 0; }
    motores(pwmE, pwmD, usarZM);

    // ---------- odometria ----------
    if (modo == CORRENDO) {
      const float dt = PERIODO_MS / 1000.0f;
      float vE = (abs(pwmE) < cfg.zmE ? 0 : pwmE) * MM_S_POR_PWM;
      float vD = (abs(pwmD) < cfg.zmD ? 0 : pwmD) * MM_S_POR_PWM;
      float v  = (vE + vD) / 2;
      odoH += (vD - vE) / BITOLA_MM * dt;
      odoX += v * cosf(odoH) * dt;
      odoY += v * sinf(odoH) * dt;
    }

    // ---------- tempo do laço ----------
    uint16_t lu = micros() - t0;
    if (lu > loopMax) loopMax = lu;
    bool atrasou = lu > PERIODO_MS * 1000 || (tAnt && (t0 - tAnt) > PERIODO_MS * 1500);
    if (atrasou && modo != CHECK) atrasoAte = agora + 1000;
    if ((int32_t)(atrasoAte - agora) > 0) f |= F_LACO_ATRASADO;
    tAnt = t0;

    fh |= f;

    // ---------- publica ----------
    Telem d;
    d.t = agora; memcpy(d.n, n, sizeof n);
    d.bits = bits; d.pos = pos; d.erro = erro; d.u = u;
    d.pwmE = pwmE; d.pwmD = pwmD; d.vbat = vbat;
    d.loopUs = lu; d.loopMax = loopMax; d.f = f; d.fh = fh;
    d.modo = modo; d.sensRuins = sensRuins; d.soltos = soltos; d.mauContato = mauContato;
    d.rpmE = rpmE; d.rpmD = rpmD;
    d.voltas = voltas; d.ultimaVolta = ultimaVolta;
    d.voltaAtual = (modo == CORRENDO && voltaIni) ? (int32_t)(agora - voltaIni) : -1;
    d.odoX = odoX; d.odoY = odoY;
    d.diagProg = modo == CHECK ? (int8_t)min(99, (int)(ck.fase * 100 / CK_FIM)) : -1;
    portENTER_CRITICAL(&mux);
    telemComp = d;
    portEXIT_CRITICAL(&mux);

    esp_task_wdt_reset();
    vTaskDelayUntil(&ultimo, pdMS_TO_TICKS(PERIODO_MS));
  }
}

// ======================= TAREFA DE REDE (NÚCLEO 0) =========================
const char* motivoReset() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON:  return "ligado";
    case ESP_RST_SW:       return "reinicio por software";
    case ESP_RST_PANIC:    return "travamento (panic)";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT:      return "watchdog";
    case ESP_RST_BROWNOUT: return "queda de tensao (brownout)";
    default:               return "outro";
  }
}

const char* textoEvento(uint8_t e) {
  switch (e) {
    case EV_LARGOU:        return "Largou";
    case EV_PAROU_CMD:     return "Parado pelo painel";
    case EV_PAROU_PERDIDA: return "PAROU: linha perdida";
    case EV_PAROU_PRETO:   return "PAROU: todos os sensores no preto";
    case EV_PAROU_LINK:    return "PAROU: perdeu o link com o painel";
    case EV_PAROU_MOTOR:   return "PAROU: motor travado";
    case EV_CALIB_OK:      return "Calibracao concluida e salva";
    case EV_CALIB_FALHA:   return "Calibracao reprovada: algum canal nao variou";
    case EV_VOLTA:         return "Volta completa";
    case EV_CHECK_INI:     return "Check de box iniciado";
    case EV_CHECK_FIM:     return "Check de box concluido";
    case EV_BAT_DESC:      return "Bateria desconectada (rodando so pelo USB?)";
    case EV_SALVO:         return "Configuracao salva no carro";
    default:               return "?";
  }
}

// ---------- saídas: Wi-Fi, USB e Bluetooth recebem as mesmas linhas JSON ----------
QueueHandle_t filaCmd;                 // comandos de USB/Bluetooth, tratados na tarefa de rede
volatile uint32_t serialVisto = 0;     // última linha recebida pela USB (só transmite se há alguém ouvindo)
const uint32_t TELEM_BLE_MS = 100;     // Bluetooth: 10 pacotes por segundo

#if USE_BLE
#define NUS_SERVICO "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define NUS_RX      "6e400002-b5a3-f393-e0a9-e50e24dcca9e"   // painel -> carro (write)
#define NUS_TX      "6e400003-b5a3-f393-e0a9-e50e24dcca9e"   // carro -> painel (notify)
BLECharacteristic* bleTx = nullptr;
volatile bool      bleConectado = false;
volatile uint16_t  bleMtu = 23;

class BleServidor : public BLEServerCallbacks {
  void onConnect(BLEServer*) { bleConectado = true; ultimoHb = millis(); }
  void onDisconnect(BLEServer* s) { bleConectado = false; bleMtu = 23; s->startAdvertising(); }
  void onMtuChanged(BLEServer*, esp_ble_gatts_cb_param_t* p) { bleMtu = p->mtu.mtu; }
};
class BleRx : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* c) {   // cada escrita é um comando
    auto v = c->getValue();
    char cmd[48];
    size_t n = 0;
    for (size_t i = 0; i < (size_t)v.length() && n < sizeof cmd - 1; i++) {
      char ch = v[i];
      if (ch != '\n' && ch != '\r') cmd[n++] = ch;
    }
    cmd[n] = 0;
    if (n) xQueueSend(filaCmd, cmd, 0);
  }
};

void bleIniciar() {
  BLEDevice::init("CurumimRacing");
  BLEDevice::setMTU(247);
  BLEServer* srv = BLEDevice::createServer();
  srv->setCallbacks(new BleServidor());
  BLEService* svc = srv->createService(NUS_SERVICO);
  bleTx = svc->createCharacteristic(NUS_TX, BLECharacteristic::PROPERTY_NOTIFY);
  bleTx->addDescriptor(new BLE2902());
  BLECharacteristic* rx = svc->createCharacteristic(NUS_RX, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  rx->setCallbacks(new BleRx());
  svc->start();
  BLEAdvertising* adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(NUS_SERVICO);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
}

// Envia uma linha (JSON + '\n') em pedaços do tamanho do MTU negociado
void bleEnviar(const char* s) {
  if (!bleConectado || !bleTx) return;
  size_t n = strlen(s);
  size_t pedaco = bleMtu > 23 ? bleMtu - 3 : 20;
  if (pedaco > 180) pedaco = 180;
  static char tmp[184];
  for (size_t i = 0; i <= n; i += pedaco) {
    size_t k = (n + 1 - i) < pedaco ? (n + 1 - i) : pedaco;   // n + 1 inclui o '\n'
    for (size_t j = 0; j < k; j++) tmp[j] = (i + j < n) ? s[i + j] : '\n';
    bleTx->setValue((uint8_t*)tmp, k);
    bleTx->notify();
    if (n + 1 - i > pedaco) vTaskDelay(1);
  }
}
#else
void bleEnviar(const char*) {}
#endif

// telem = pacote de telemetria (frequente); senão é evento, configuração ou diagnóstico
void publicar(const char* json, bool telem) {
  ws.broadcastTXT(json);
  if (millis() - serialVisto < 3000) Serial.println(json);
#if USE_BLE
  static uint32_t tBle = 0;
  if (!telem || millis() - tBle >= TELEM_BLE_MS) {
    if (telem) tBle = millis();
    bleEnviar(json);
  }
#endif
}

void enviaCfg(int num) {
  char b[340];
  snprintf(b, sizeof b,
    "{\"cfg\":1,\"v\":%d,\"kp\":%.4f,\"ki\":%.5f,\"kd\":%.3f,\"base\":%d,\"max\":%d,\"fs\":%d,\"rst\":\"%s\","
    "\"ie\":%d,\"id\":%d,\"is\":%d,\"ze\":%u,\"zd\":%u,\"mmpwm\":%.2f,\"bitola\":%.0f}",
    PROTOCOLO, (double)cfg.kp, (double)cfg.ki, (double)cfg.kd, (int)cfg.base, (int)cfg.maxv, cfg.failsafe ? 1 : 0, motivoReset(),
    cfg.invE, cfg.invD, cfg.invS, cfg.zmE, cfg.zmD, (double)MM_S_POR_PWM, (double)BITOLA_MM);
  if (num < 0) publicar(b, false); else ws.sendTXT((uint8_t)num, b);
}

// Interpreta um comando (mesmo formato em Wi-Fi, USB e Bluetooth). Devolve true se a configuração mudou.
bool processarComando(char* c) {
  ultimoHb = millis();
  if      (!strcmp(c, "hb"))    return false;
  else if (!strcmp(c, "cfg?"))  return true;
  else if (!strcmp(c, "start")) cmdLargar = true;
  else if (!strcmp(c, "stop"))  cmdParar  = true;
  else if (!strcmp(c, "calib")) cmdCalib  = true;
  else if (!strcmp(c, "clear")) cmdLimpar = true;
  else if (!strcmp(c, "check")) cmdCheck  = true;
  else if (!strcmp(c, "save"))  cmdSalvar = true;
  else {
    char* eq = strchr(c, '=');
    if (!eq) return false;
    *eq = 0;
    float v = atof(eq + 1);
    if      (!strcmp(c, "kp"))       cfg.kp = v;
    else if (!strcmp(c, "ki"))       cfg.ki = v;
    else if (!strcmp(c, "kd"))       cfg.kd = v;
    else if (!strcmp(c, "base"))     cfg.base = constrain((int)v, 0, 255);
    else if (!strcmp(c, "max"))      cfg.maxv = constrain((int)v, 0, 255);
    else if (!strcmp(c, "failsafe")) cfg.failsafe = v != 0;
    else if (!strcmp(c, "frente"))   { respostaFrente = v != 0 ? 1 : 0; return false; }
    else if (!strcmp(c, "ie"))       cfg.invE = v != 0;      // ajuste manual da fiação
    else if (!strcmp(c, "id"))       cfg.invD = v != 0;
    else if (!strcmp(c, "is"))       cfg.invS = v != 0;
    else return false;
    return true;
  }
  return false;
}

void onWs(uint8_t num, WStype_t type, uint8_t* payload, size_t len) {
  if (type == WStype_CONNECTED) { ultimoHb = millis(); enviaCfg(num); return; }
  if (type != WStype_TEXT) return;
  char c[48];
  size_t m = len < sizeof(c) - 1 ? len : sizeof(c) - 1;
  memcpy(c, payload, m); c[m] = 0;
  if (processarComando(c)) enviaCfg(-1);
}

// Lê comandos da USB, uma linha por vez
void lerSerial() {
  static char linha[48];
  static size_t n = 0;
  while (Serial.available()) {
    char ch = (char)Serial.read();
    if (ch == '\n' || ch == '\r') {
      if (!n) continue;
      linha[n] = 0; n = 0;
      bool novo = millis() - serialVisto >= 3000;
      serialVisto = millis();
      if (processarComando(linha) || novo) enviaCfg(-1);
    } else if (n < sizeof linha - 1) linha[n++] = ch;
  }
}

void taskRede(void*) {
  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_SSID, AP_PASS);
  WiFi.setSleep(false);

  http.on("/", []() { http.send(200, "text/html", PAINEL_HTML); });
  http.begin();
  ws.begin();
  ws.onEvent(onWs);
#if USE_BLE
  bleIniciar();
#endif

  Serial.printf("Painel: http://%s  (rede %s)\n", WiFi.softAPIP().toString().c_str(), AP_SSID);
  Serial.printf("Ultimo reset: %s\n", motivoReset());

  uint32_t tEnvio = 0;
#if USE_BLE
  bool bleAntes = false;
#endif
  char buf[560];
  for (;;) {
    http.handleClient();
    ws.loop();
    lerSerial();
    char cmd[48];
    while (xQueueReceive(filaCmd, cmd, 0) == pdTRUE)
      if (processarComando(cmd)) enviaCfg(-1);
#if USE_BLE
    if (bleConectado && !bleAntes) { vTaskDelay(pdMS_TO_TICKS(300)); enviaCfg(-1); }   // quem conectou recebe a configuração
    bleAntes = bleConectado;
#endif

    uint8_t ev;
    while (xQueueReceive(filaEventos, &ev, 0) == pdTRUE) {
      if (ev == EV_PERGUNTA_FRENTE) { publicar("{\"pergunta\":\"frente\"}", false); continue; }
      char m[110];
      snprintf(m, sizeof m, "{\"msg\":\"%s\"}", textoEvento(ev));
      publicar(m, false);
      if (ev == EV_CHECK_FIM || ev == EV_CALIB_OK || ev == EV_SALVO) enviaCfg(-1);
    }
    if (diagPronto) { diagPronto = false; publicar(diagJson, false); }

    if (millis() - tEnvio >= TELEM_MS) {
      tEnvio = millis();
      Telem d;
      portENTER_CRITICAL(&mux);
      d = telemComp;
      portEXIT_CRITICAL(&mux);
      snprintf(buf, sizeof buf,
        "{\"t\":%lu,\"s\":%u,\"n\":[%u,%u,%u,%u,%u,%u,%u,%u],\"pos\":%d,\"e\":%d,\"u\":%.1f,"
        "\"pl\":%d,\"pr\":%d,\"vb\":%.2f,\"lu\":%u,\"lm\":%u,\"f\":%u,\"fh\":%u,\"m\":%u,"
        "\"sr\":%u,\"sx\":%u,\"mc\":%u,\"rl\":%.0f,\"rr\":%.0f,\"lp\":%u,\"lt\":%lu,\"lc\":%ld,"
        "\"ox\":%.0f,\"oy\":%.0f,\"dp\":%d}",
        (unsigned long)d.t, (unsigned)d.bits,
        (unsigned)d.n[0], (unsigned)d.n[1], (unsigned)d.n[2], (unsigned)d.n[3],
        (unsigned)d.n[4], (unsigned)d.n[5], (unsigned)d.n[6], (unsigned)d.n[7],
        (int)d.pos, (int)d.erro, (double)d.u, (int)d.pwmE, (int)d.pwmD, (double)d.vbat,
        (unsigned)d.loopUs, (unsigned)d.loopMax, (unsigned)d.f, (unsigned)d.fh,
        (unsigned)d.modo, (unsigned)d.sensRuins, (unsigned)d.soltos, (unsigned)d.mauContato,
        (double)d.rpmE, (double)d.rpmD,
        (unsigned)d.voltas, (unsigned long)d.ultimaVolta, (long)d.voltaAtual,
        (double)d.odoX, (double)d.odoY, (int)d.diagProg);
      publicar(buf, true);
    }
    vTaskDelay(1);
  }
}

// ================================ SETUP ====================================
void setup() {
  Serial.begin(115200);
  cfgCarregar();

  pinMode(PIN_IN1, OUTPUT); pinMode(PIN_IN2, OUTPUT); pinMode(PIN_ENA, OUTPUT);
  pinMode(PIN_IN3, OUTPUT); pinMode(PIN_IN4, OUTPUT); pinMode(PIN_ENB, OUTPUT);
  pinMode(PIN_CTRL, OUTPUT); digitalWrite(PIN_CTRL, HIGH);   // LEDs IR do QRE-8D ligados
  motores(0, 0);

#if USE_ENCODER
  pinMode(PIN_ENC_E, INPUT_PULLUP);
  pinMode(PIN_ENC_D, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PIN_ENC_E), isrE, RISING);
  attachInterrupt(digitalPinToInterrupt(PIN_ENC_D), isrD, RISING);
#endif

  filaEventos = xQueueCreate(12, sizeof(uint8_t));
  filaCmd     = xQueueCreate(8, 48);
  xTaskCreatePinnedToCore(taskControle, "controle", 6144, NULL, 5, NULL, 1);
  xTaskCreatePinnedToCore(taskRede,     "rede",     12288, NULL, 1, NULL, 0);
}

void loop() { vTaskDelete(NULL); }
