export interface TelegramBridge {
  ready(): Promise<void>;
  send(_msg: string): Promise<void>;
}

export const TelegramBridge: TelegramBridge = {
  async ready(): Promise<void> {
    // no-op fallback — real implementation resolves when WebApp is ready
  },
  async send(_msg: string): Promise<void> {
    // no-op fallback
  },
};