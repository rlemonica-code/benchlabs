// Conteúdo das 5 lições (Labs 00–04) da bancada CURUMIM RACING.
// Extraído sem alterações do app original; apenas tipado.

export interface WiringRow {
  component: string;
  pinComp: string;
  arduinoPin: string;
  type: string;
  note: string;
}

export interface TourStep {
  line: number;
  text: string;
}

export interface Lab {
  id: number;
  title: string;
  subtitle: string;
  difficulty: string;
  duration: string;
  badgeColor: string;
  goal: string;
  checklist: string[];
  wiring: WiringRow[];
  code: string;
  codeExplorations: Record<number, string>;
  tourSteps: TourStep[];
}

export const LABS: Lab[] = [
  {
    id: 0,
    title: "Lab 00: Bancada & Pinout",
    subtitle: "Inspeção de Hardware e Regra do GND Comum",
    difficulty: "Iniciante",
    duration: "20 min",
    badgeColor: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    goal: "Compreender os módulos do robô, mapear pinos e garantir alimentação segura mantendo o GND Comum entre Bateria, L298N e Arduino Nano.",
    checklist: [
      "Verificar se o Arduino Nano está desconectado do USB antes de ligar a Bateria.",
      "Conectar o GND da bateria (7.4V/9V) ao GND da Ponte H L298N.",
      "Conectar um jumper entre o GND da Ponte H e o pino GND do Arduino Nano (GND COMUM).",
      "Garantir a alimentação de 5V do sensor QRE-8D a partir do pino 5V regulado do Nano ou L298N.",
      "Posicionar o módulo QRE-8D a exatamente 3mm a 4mm do solo."
    ],
    wiring: [
      { component: "L298N", pinComp: "GND", arduinoPin: "GND", type: "Power", note: "GND Comum Obrigatório!" },
      { component: "L298N", pinComp: "12V / Power", arduinoPin: "Bateria (+)", type: "Power", note: "Entrada de energia dos motores" },
      { component: "L298N", pinComp: "5V Out", arduinoPin: "VIN / 5V", type: "Power", note: "Alimenta Nano se jumper 5V_EN ativo" },
      { component: "QRE-8D", pinComp: "VCC", arduinoPin: "5V", type: "Power", note: "Alimentação do arranjo IR" },
      { component: "QRE-8D", pinComp: "GND", arduinoPin: "GND", type: "Power", note: "Terra do sensor" },
      { component: "QRE-8D", pinComp: "CTRL / LEDON", arduinoPin: "D11", type: "Digital", note: "Liga/Desliga os LEDs Emissores IR" }
    ],
    code: `// Lab 00: Teste de Inicializacao e Status da Bancada
// Robo Seguidor de Linha - Arduino Nano + QRE-8D + L298N

#define LED_PLACA 13
#define CTRL_QRE  11

void setup() {
  Serial.begin(9600);
  pinMode(LED_PLACA, OUTPUT);
  pinMode(CTRL_QRE, OUTPUT);

  // Ativa os leds infravermelhos do QRE-8D
  digitalWrite(CTRL_QRE, HIGH);
  
  Serial.println("====================================");
  Serial.println("  BANCADA INICIALIZADA COM SUCESSO  ");
  Serial.println("  Verifique se o GND eh Comum!     ");
  Serial.println("====================================");
}

void loop() {
  // Pisca LED indicador de sistema operando
  digitalWrite(LED_PLACA, HIGH);
  delay(500);
  digitalWrite(LED_PLACA, LOW);
  delay(500);
}`,
    codeExplorations: {
      3: "Define o LED embutido da placa Nano (Pino 13) para teste visual de firmware.",
      4: "Define o pino D11 para controlar o acendimento dos emissores infravermelhos do QRE-8D.",
      7: "Inicializa a comunicação Serial no Baud Rate padrao de 9600 bps para o Monitor Serial.",
      12: "Coloca o pino CTRL_QRE em Nivel ALTO (5V), ligando a emissao de luz IR dos sensores.",
      21: "Instrução no loop principal que faz o LED piscar a 1Hz, confirmando a operacao da CPU ATmega328P."
    },
    tourSteps: [
      { line: 3, text: "Configuração dos pinos de apoio e controle de iluminação do sensor." },
      { line: 7, text: "Inicialização do canal serial para comunicação de diagnóstico." },
      { line: 12, text: "Ativação do controle de iluminação infravermelha do QRE-8D." }
    ]
  },
  {
    id: 1,
    title: "Lab 01: Sensor QRE-8D Digital (RC Timing)",
    subtitle: "Leitura por Tempo de Descarga e Calibração QTRSensors",
    difficulty: "Intermediário",
    duration: "30 min",
    badgeColor: "bg-cyan-500/20 text-cyan-400 border-cyan-500/30",
    goal: "Entender a leitura Digital por tempo de descarga (RC) do sensor RoboCore QRE-8D e realizar a calibração de contraste branco/preto.",
    checklist: [
      "Conectar os pinos S1..S8 do QRE-8D às portas D2, D3, D4, D7, D8, D12, A0, A1 do Nano.",
      "Instalar ou vincular a biblioteca QTRSensors.h no seu projeto Arduino IDE.",
      "Garantir que os sensores estão paralelos à fita preta e a 3mm do solo.",
      "Rodar a rotina de calibração movendo o robô lateralmente sobre a fita durante a inicialização."
    ],
    wiring: [
      { component: "QRE-8D", pinComp: "S1 (Esquerda Ext)", arduinoPin: "D2", type: "Digital Input", note: "Canal Digital 1 (RC)" },
      { component: "QRE-8D", pinComp: "S2", arduinoPin: "D3", type: "Digital Input", note: "Canal Digital 2 (RC)" },
      { component: "QRE-8D", pinComp: "S3", arduinoPin: "D4", type: "Digital Input", note: "Canal Digital 3 (RC)" },
      { component: "QRE-8D", pinComp: "S4 (Esquerda Int)", arduinoPin: "D7", type: "Digital Input", note: "Canal Digital 4 (RC)" },
      { component: "QRE-8D", pinComp: "S5 (Direita Int)", arduinoPin: "D8", type: "Digital Input", note: "Canal Digital 5 (RC)" },
      { component: "QRE-8D", pinComp: "S6", arduinoPin: "D12", type: "Digital Input", note: "Canal Digital 6 (RC)" },
      { component: "QRE-8D", pinComp: "S7", arduinoPin: "A0 (D14)", type: "Digital Input", note: "Canal Digital 7 (Usado como E/S)" },
      { component: "QRE-8D", pinComp: "S8 (Direita Ext)", arduinoPin: "A1 (D15)", type: "Digital Input", note: "Canal Digital 8 (Usado como E/S)" }
    ],
    code: `// Lab 01: Leitura do Sensor QRE-8D Digital (QTR-8RC Mode)
#include <QTRSensors.h>

QTRSensors qtr;
const uint8_t NUM_SENSORS = 8;
uint16_t sensorValues[NUM_SENSORS];

void setup() {
  Serial.begin(115200);
  
  // Configura tipo RC (Digital) e os pinos mapeados no Nano
  qtr.setTypeRC();
  qtr.setSensorPins((const uint8_t[]){2, 3, 4, 7, 8, 12, A0, A1}, NUM_SENSORS);
  qtr.setEmitterPin(11); // Pino de acendimento dos LEDs IR

  Serial.println("Iniciando Calibracao... Passe o robo sobre a linha preta/branca!");
  
  // Calibra durante aprox. 10 segundos (400 iterações x 25ms)
  for (uint16_t i = 0; i < 400; i++) {
    qtr.calibrate();
    delay(25);
  }
  Serial.println("Calibracao Concluida!");
}

void loop() {
  // Le a posicao estimada da fita preta (retorna de 0 a 7000)
  uint16_t position = qtr.readLineBlack(sensorValues);

  // Exibe valores calibrados (0 = Branco / 1000 = Preto Absoluto)
  for (uint8_t i = 0; i < NUM_SENSORS; i++) {
    Serial.print(sensorValues[i]);
    Serial.print("\\t");
  }
  Serial.print(" | Posicao: ");
  Serial.println(position);
  delay(100);
}`,
    codeExplorations: {
      2: "#include <QTRSensors.h> carrega o motor otimizado de temporizacao RC de microsegundos.",
      10: "setTypeRC() informa à biblioteca que o sensor usa o método de medição por descarga de capacitor.",
      11: "setSensorPins define o vetor ordenado de pinos conectados do pino S1 até S8.",
      18: "O loop de calibração calcula dinamicamente o valor mínimo (fundo claro) e máximo (linha escura) para cada sensor.",
      25: "readLineBlack executa a medição ponderada de massa (centroide) retornando 3500 quando a fita está centralizada."
    },
    tourSteps: [
      { line: 10, text: "Definição do modo de leitura digital RC para os sensores infravermelhos." },
      { line: 18, text: "Rotina de calibração dinâmica dos limites de luz refletida." },
      { line: 25, text: "Cálculo ponderado da posição central da linha sobre a fita." }
    ]
  },
  {
    id: 2,
    title: "Lab 02: Ponte H L298N & Controle de Motores",
    subtitle: "Pinos de Direção (IN1..IN4) e Velocidade por PWM (ENA/ENB)",
    difficulty: "Intermediário",
    duration: "25 min",
    badgeColor: "bg-amber-500/20 text-amber-400 border-amber-500/30",
    goal: "Acionar os motores DC através das saídas PWM do Nano e pontes H em módulo L298N para efetuar movimentos de avanço, ré e giros.",
    checklist: [
      "Remover os jumpers físicos dos pinos ENA e ENB da placa L298N.",
      "Conectar ENA ao pino D5 (PWM) e ENB ao pino D6 (PWM) do Arduino Nano.",
      "Conectar IN1..IN4 aos pinos A2, A3, A4, A5 do Arduino Nano.",
      "Conectar as saídas de motor OUT1/OUT2 ao motor Esquerdo e OUT3/OUT4 ao motor Direito.",
      "Testar se os motores giram para a frente quando IN1=HIGH, IN2=LOW e IN3=HIGH, IN4=LOW."
    ],
    wiring: [
      { component: "L298N", pinComp: "ENA (Habilita Motor Esq)", arduinoPin: "D5 (PWM)", type: "PWM Output", note: "Controle de velocidade (0-255)" },
      { component: "L298N", pinComp: "IN1 (Sentido Motor Esq)", arduinoPin: "A2 (D16)", type: "Digital Output", note: "HIGH para frente" },
      { component: "L298N", pinComp: "IN2 (Sentido Motor Esq)", arduinoPin: "A3 (D17)", type: "Digital Output", note: "LOW para frente" },
      { component: "L298N", pinComp: "IN3 (Sentido Motor Dir)", arduinoPin: "A4 (D18)", type: "Digital Output", note: "HIGH para frente" },
      { component: "L298N", pinComp: "IN4 (Sentido Motor Dir)", arduinoPin: "A5 (D19)", type: "Digital Output", note: "LOW para frente" },
      { component: "L298N", pinComp: "ENB (Habilita Motor Dir)", arduinoPin: "D6 (PWM)", type: "PWM Output", note: "Controle de velocidade (0-255)" }
    ],
    code: `// Lab 02: Controle de Motores DC via Ponte H L298N
#define ENA 5  // PWM Motor Esquerdo
#define IN1 A2
#define IN2 A3
#define IN3 A4
#define IN4 A5
#define ENB 6  // PWM Motor Direito

void setup() {
  pinMode(ENA, OUTPUT);
  pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
}

void moverMotores(int velEsq, int velDir) {
  // Motor Esquerdo
  if (velEsq >= 0) {
    digitalWrite(IN1, HIGH);
    digitalWrite(IN2, LOW);
  } else {
    digitalWrite(IN1, LOW);
    digitalWrite(IN2, HIGH);
    velEsq = -velEsq;
  }
  analogWrite(ENA, constrain(velEsq, 0, 255));

  // Motor Direito
  if (velDir >= 0) {
    digitalWrite(IN3, HIGH);
    digitalWrite(IN4, LOW);
  } else {
    digitalWrite(IN3, LOW);
    digitalWrite(IN4, HIGH);
    velDir = -velDir;
  }
  analogWrite(ENB, constrain(velDir, 0, 255));
}

void loop() {
  moverMotores(180, 180); // Avançar reto
  delay(1500);
  moverMotores(-150, 150); // Giro Tank Turn para Esquerda
  delay(800);
  moverMotores(0, 0); // Parar
  delay(1000);
}`,
    codeExplorations: {
      2: "Define D5 e D6 como saídas PWM (Hardware Timers) para controle da largura de pulso da tensão dos motores.",
      16: "A função moverMotores trata sinal de velocidade (positivo = frente, negativo = ré) e aplica analogWrite.",
      25: "constrain(val, 0, 255) garante que o duty-cycle do sinal PWM permaneça dentro dos limites aceitos pelo ATmega328P.",
      37: "Exemplo de manobra Tank Turn onde a roda esquerda gira em sentido inverso à direita."
    },
    tourSteps: [
      { line: 2, text: "Mapeamento dos pinos PWM e digitais de comando da Ponte H." },
      { line: 16, text: "Função utilitária para conversão de módulo e sentido em sinais elétricos H-Bridge." },
      { line: 35, text: "Execução sequencial de padrões de movimento na malha aberta." }
    ]
  },
  {
    id: 3,
    title: "Lab 03: Seguidor Proporcional (Zonas)",
    subtitle: "Cálculo de Erro e Ajuste Proporcional Simples",
    difficulty: "Avançado",
    duration: "35 min",
    badgeColor: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    goal: "Unir a leitura da barra QRE-8D ao controle da Ponte H utilizando uma malha de realimentação proporcional P.",
    checklist: [
      "Garantir leitura estável da linha entre 0 e 7000 (centro em 3500).",
      "Calcular o Erro da Posição: erro = posicao - 3500.",
      "Calcular a Correção Proporcional: correcao = Kp * erro.",
      "Ajustar motores: vEsq = vBase + correcao e vDir = vBase - correcao.",
      "Testar resposta nas curvas leves e ajustar a constante Kp para evitar oscilações severas."
    ],
    wiring: [
      { component: "Arduino Nano", pinComp: "D2,D3,D4,D7,D8,D12,A0,A1", arduinoPin: "Barra QRE-8D S1..S8", type: "Digital Input", note: "Sinais digitais de refletância" },
      { component: "Arduino Nano", pinComp: "D5 (PWM), D6 (PWM)", arduinoPin: "L298N ENA / ENB", type: "PWM Output", note: "Sinais de velocidade" },
      { component: "Arduino Nano", pinComp: "A2, A3, A4, A5", arduinoPin: "L298N IN1..IN4", type: "Digital Output", note: "Sinais de direção dos ponte H" }
    ],
    code: `// Lab 03: Controlar Robô Seguidor de Linha Proporcional (P)
#include <QTRSensors.h>

QTRSensors qtr;
const uint8_t NUM_SENSORS = 8;
uint16_t sensorValues[NUM_SENSORS];

// Pinos L298N
#define ENA 5
#define IN1 A2
#define IN2 A3
#define IN3 A4
#define IN4 A5
#define ENB 6

// Parâmetros de Controle Proporcional
float Kp = 0.05; 
int velBase = 150;

void setup() {
  qtr.setTypeRC();
  qtr.setSensorPins((const uint8_t[]){2, 3, 4, 7, 8, 12, A0, A1}, NUM_SENSORS);
  
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);

  // Calibração ao ligar
  for (int i = 0; i < 250; i++) {
    qtr.calibrate();
    delay(20);
  }
}

void moverMotores(int vEsq, int vDir) {
  digitalWrite(IN1, vEsq >= 0 ? HIGH : LOW);
  digitalWrite(IN2, vEsq >= 0 ? LOW : HIGH);
  analogWrite(ENA, constrain(abs(vEsq), 0, 255));

  digitalWrite(IN3, vDir >= 0 ? HIGH : LOW);
  digitalWrite(IN4, vDir >= 0 ? LOW : HIGH);
  analogWrite(ENB, constrain(abs(vDir), 0, 255));
}

void loop() {
  uint16_t pos = qtr.readLineBlack(sensorValues);
  
  // O centro ideal eh 3500 ((8-1)*1000 / 2)
  int erro = pos - 3500;
  
  // Correcao Proporcional
  int correcao = Kp * erro;

  int velEsquerda = velBase + correcao;
  int velDireita  = velBase - correcao;

  moverMotores(velEsquerda, velDireita);
}`,
    codeExplorations: {
      17: "Kp é a constante proporcional. Define o quão agressivamente os motores reagem a cada mm de desvio.",
      44: "Cálculo do erro centralizado em zero. Se o robô está à esquerda, erro > 0; se à direita, erro < 0.",
      47: "A correção proporcional multiplica linearmente o erro de posição.",
      49: "O motor externo acelera enquanto o interno desacelera para virar o robô na direção da linha."
    },
    tourSteps: [
      { line: 17, text: "Definição do ganho de resposta proporcional Kp." },
      { line: 44, text: "Obtenção do sinal de erro centralizado na referência (3500)." },
      { line: 49, text: "Diferenciação simétrica das velocidades dos motores." }
    ]
  },
  {
    id: 4,
    title: "Lab 04: Controle PID Completo de Alta Performance",
    subtitle: "Malha Fechada PID Completa (Proporcional, Integral e Derivativo)",
    difficulty: "Especialista",
    duration: "45 min",
    badgeColor: "bg-purple-500/20 text-purple-400 border-purple-500/30",
    goal: "Implementar o algoritmo PID completo para suavizar trajetórias em alta velocidade e eliminar oscilações em curvas fechadas.",
    checklist: [
      "Adicionar o termo Derivativo (Kd) para prever a tendência do erro e amortecer oscilações.",
      "Adicionar o termo Integral (Ki) para zerar erros de regime permanente (com limite anti-windup).",
      "Ajustar os ganhos na bancada: comece com Kp, aumente Kd para estabilizar e Ki sutil para precisão.",
      "Implementar parada de emergência caso o robô perca a linha por completo (todos sensores no branco)."
    ],
    wiring: [
      { component: "Arduino Nano", pinComp: "Pinos D2,D3,D4,D7,D8,D12,A0,A1", arduinoPin: "Barra QRE-8D S1..S8", type: "Digital Input", note: "Sinais digitais de reflecção" },
      { component: "Arduino Nano", pinComp: "Pinos D5, D6, A2, A3, A4, A5", arduinoPin: "Ponte H L298N", type: "PWM / Digital", note: "Saídas de força motorizadora" }
    ],
    code: `// Lab 04: Controle PID Completo para Robo Seguidor de Linha
#include <QTRSensors.h>

QTRSensors qtr;
const uint8_t NUM_SENSORS = 8;
uint16_t sensorValues[NUM_SENSORS];

// Pinos Ponte H
#define ENA 5
#define IN1 A2
#define IN2 A3
#define IN3 A4
#define IN4 A5
#define ENB 6

// Ganhos PID Otimizados
float Kp = 0.085;
float Ki = 0.0002;
float Kd = 0.450;

int velBase = 180;
int maxVel  = 255;

int ultimoErro = 0;
long integral  = 0;

void setup() {
  Serial.begin(115200);
  qtr.setTypeRC();
  qtr.setSensorPins((const uint8_t[]){2, 3, 4, 7, 8, 12, A0, A1}, NUM_SENSORS);

  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);

  // Calibração Inicial com LED indicador
  for (int i = 0; i < 300; i++) {
    qtr.calibrate();
    delay(15);
  }
}

void moverMotores(int vEsq, int vDir) {
  vEsq = constrain(vEsq, -maxVel, maxVel);
  vDir = constrain(vDir, -maxVel, maxVel);

  digitalWrite(IN1, vEsq >= 0 ? HIGH : LOW);
  digitalWrite(IN2, vEsq >= 0 ? LOW : HIGH);
  analogWrite(ENA, abs(vEsq));

  digitalWrite(IN3, vDir >= 0 ? HIGH : LOW);
  digitalWrite(IN4, vDir >= 0 ? LOW : HIGH);
  analogWrite(ENB, abs(vDir));
}

void loop() {
  uint16_t position = qtr.readLineBlack(sensorValues);
  
  // 1. Calculo do Erro Atual
  int erro = position - 3500;

  // 2. Acumulo Integral (com anti-windup)
  integral += erro;
  integral = constrain(integral, -10000, 10000);

  // 3. Calculo Derivativo (Taxa de variacao)
  int derivativo = erro - ultimoErro;
  ultimoErro = erro;

  // 4. Sinal de Saida PID
  float PID = (Kp * erro) + (Ki * integral) + (Kd * derivativo);

  // 5. Aplicacao aos Motores
  int motorEsquerdo = velBase + PID;
  int motorDireito  = velBase - PID;

  moverMotores(motorEsquerdo, motorDireito);
}`,
    codeExplorations: {
      17: "Ganhos PID: Kp atua no erro presente, Ki acumula desvios passados e Kd prevê a variação futura.",
      56: "anti-windup limita a soma da integral para evitar que a inércia trave os motores em valores máximos.",
      59: "A derivada (erro - ultimoErro) amortece oscilações repentinas e estabiliza o robô ao sair de curvas.",
      63: "O sinal da equação PID é somado/subtraído das velocidades base para gerar manobra precisa."
    },
    tourSteps: [
      { line: 17, text: "Declaração e inicialização dos coeficientes de ganho PID." },
      { line: 53, text: "Aquisição da posição da linha e computação do erro atual." },
      { line: 56, text: "Cálculo dos termos integral e derivativo do PID." },
      { line: 63, text: "Geração da saída combinada PID e acionamento PWM diferencial." }
    ]
  }
];
