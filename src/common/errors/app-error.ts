import type { ErrorKey } from './error-keys';

type AppErrorArgs = {
  key: ErrorKey;
  statusCode: number;
  /** Gửi cho client (ưu tiên hơn message mặc định theo key). */
  publicMessage?: string;
};

export class AppError extends Error {
  public readonly key: ErrorKey;
  public readonly statusCode: number;
  public readonly publicMessage?: string;

  constructor(args: AppErrorArgs) {
    super(args.publicMessage ?? args.key);
    this.key = args.key;
    this.statusCode = args.statusCode;
    this.publicMessage = args.publicMessage;
  }
}
