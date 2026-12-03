// Dicionário técnico (C++ / hardware) exibido no leitor de código.

export interface GlossaryItem {
  term: string;
  category: string;
  desc: string;
}

export const GLOSSARY: GlossaryItem[] = [
  {
    term: "Tempo de Descarga RC",
    category: "Hardware / Sensores",
    desc: "O sensor QRE-8D Digital aplica 5V no pino por 10µs para carregar um capacitor interno. Em seguida, a porta do Nano é definida como entrada e mede quanto tempo (em microssegundos) o capacitor leva para descarregar através do fototransistor. Fundo claro = descarga rápida (<200µs); Fundo escuro = descarga lenta (>2000µs)."
  },
  {
    term: "Ponte H (L298N)",
    category: "Hardware / Eletrônica",
    desc: "Circuito composto por 4 transistores que permite inverter a polaridade da tensão aplicada a um motor DC (mudando o sentido de rotação) e controlar sua velocidade chaveando a alimentação com sinais de modulação por largura de pulso (PWM)."
  },
  {
    term: "GND Comum (Terra Compartilhado)",
    category: "Segurança de bancada",
    desc: "Prática obrigatória de conectar o polo negativo (0V) de todas as fontes de alimentação (Bateria, USB e reguladores) em um mesmo ponto de referência elétrico. Sem GND comum, os sinais lógicos de controle entre o Nano e a Ponte H entram em colapso."
  },
  {
    term: "PWM (analogWrite)",
    category: "C++ / Arduino",
    desc: "Técnica digital que simula uma tensão analógica intermediária chaveando o pino entre 0V e 5V em alta frequência. No Arduino Nano (8-bit), os valores variam de 0 (0% ligado) a 255 (100% ligado)."
  },
  {
    term: "uint16_t e uint8_t",
    category: "Tipos de Dados C++",
    desc: "Tipos de inteiros sem sinal com largura de bits explícita: uint8_t armazena de 0 a 255 (1 byte); uint16_t armazena de 0 a 65535 (2 bytes, ideal para os valores do sensor 0..7000)."
  },
  {
    term: "constrain(x, a, b)",
    category: "Funções Utilitárias",
    desc: "Macro C++ do Arduino que limita o valor de 'x' para que permaneça estritamente entre o limite mínimo 'a' e o limite máximo 'b'."
  },
  {
    term: "Ponto elétrico (rede / net)",
    category: "Bancada de Circuitos",
    desc: "Conjunto de pinos ligados entre si por fios, trilhas ou barramento. Tudo que está no mesmo ponto tem a MESMA tensão. Por isso o simulador valida as ligações por ponto elétrico: D2 ligado ao S1 pelo barramento conta igual a um fio direto."
  },
  {
    term: "Multímetro: tensão × continuidade",
    category: "Instrumentação",
    desc: "Em V⎓ o multímetro mede a diferença de tensão entre a ponta vermelha e a preta (COM) com o circuito LIGADO; em sinais PWM ele mostra a média. Em continuidade (Ω com bipe) ele verifica se dois pontos estão ligados e deve ser usado com o circuito DESLIGADO."
  }
];
