// Tipos mínimos das APIs Web Serial e Web Bluetooth (ainda não estão na
// biblioteca DOM do TypeScript). Só o que usamos — e sem `any`.

export interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
}
export interface SerialLike {
  requestPort(options?: { filters?: { usbVendorId?: number }[] }): Promise<SerialPortLike>;
}

export interface BleCharacteristicLike extends EventTarget {
  readonly value?: DataView | null;
  startNotifications(): Promise<BleCharacteristicLike>;
  writeValue(data: BufferSource): Promise<void>;
  writeValueWithoutResponse?(data: BufferSource): Promise<void>;
}
export interface BleServiceLike {
  getCharacteristic(uuid: string): Promise<BleCharacteristicLike>;
}
export interface BleServerLike {
  readonly connected: boolean;
  getPrimaryService(uuid: string): Promise<BleServiceLike>;
  disconnect(): void;
}
export interface BleDeviceLike extends EventTarget {
  readonly name?: string;
  readonly gatt?: { connect(): Promise<BleServerLike> };
}
export interface BluetoothLike {
  requestDevice(options: {
    filters: ({ namePrefix: string } | { services: string[] })[];
    optionalServices?: string[];
  }): Promise<BleDeviceLike>;
}

type WithWebApis = Navigator & { serial?: SerialLike; bluetooth?: BluetoothLike };

/** API Web Serial do navegador (Chrome/Edge no computador), ou null. */
export const serialApi = (): SerialLike | null =>
  typeof navigator !== 'undefined' && typeof window !== 'undefined' && window.isSecureContext ? (navigator as WithWebApis).serial ?? null : null;

/** API Web Bluetooth do navegador (Chrome/Edge em Android, Windows, Mac), ou null. */
export const bluetoothApi = (): BluetoothLike | null =>
  typeof navigator !== 'undefined' && typeof window !== 'undefined' && window.isSecureContext ? (navigator as WithWebApis).bluetooth ?? null : null;

/** UART Nordic (NUS): o mesmo serviço que o firmware anuncia. */
export const NUS_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // painel → carro
export const NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'; // carro → painel

/** Mensagem de erro amigável para o aluno. */
export function friendlyError(e: unknown, what: string): string {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotFoundError') return `Nenhum ${what} escolhido.`;
  if (name === 'SecurityError') return `O navegador bloqueou o acesso ao ${what}.`;
  if (name === 'NetworkError') return `Não deu para falar com o ${what}. Ele está ligado e perto?`;
  if (name === 'InvalidStateError') return `O ${what} já está em uso por outra janela (feche o Monitor Serial do Arduino IDE).`;
  return e instanceof Error && e.message ? e.message : `Falha ao conectar no ${what}.`;
}
