// Interface única para falar com o carro. O simulador, a USB e o Bluetooth
// implementam a mesma coisa: conectar, desconectar, mandar um comando de texto
// e entregar as linhas JSON que chegam. O painel não sabe com quem está falando.

export type TransportKind = 'sim' | 'usb' | 'ble';
export type LinkStatus = 'off' | 'connecting' | 'on' | 'error';

export interface TransportHandlers {
  /** Uma linha completa recebida do carro (JSON do protocolo ou texto qualquer). */
  onLine: (line: string) => void;
  /** Mudança no estado da conexão, com uma explicação curta para o aluno. */
  onStatus: (status: LinkStatus, detail?: string) => void;
}

export interface Transport {
  readonly kind: TransportKind;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(command: string): void;
}
