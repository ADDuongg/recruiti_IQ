import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { AppError } from '../errors/app-error';
import { defaultMessageForKey } from '../errors/error-default-messages';
import ERROR_KEYS from '../errors/error-keys';
import type { ErrorKey } from '../errors/error-keys';

type ErrorBody = {
  success: false;
  error: { message: string };
};

@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    if (exception instanceof AppError) {
      const message =
        exception.publicMessage ?? defaultMessageForKey(exception.key);
      res.status(exception.statusCode).json(this.toErrorBody(message));
      return;
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const key = this.statusToKey(statusCode);
      const fromResponse = this.messageFromHttpException(exception);
      const message = fromResponse ?? defaultMessageForKey(key);
      res.status(statusCode).json(this.toErrorBody(message));
      return;
    }

    const isProd = process.env.NODE_ENV === 'production';
    let message = defaultMessageForKey(ERROR_KEYS.internal_error);
    if (!isProd && exception instanceof Error && exception.message) {
      message = exception.message;
    }

    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json(this.toErrorBody(message));
  }

  private statusToKey(statusCode: number): ErrorKey {
    if (statusCode === 401) return ERROR_KEYS.unauthorized;
    if (statusCode === 403) return ERROR_KEYS.forbidden;
    if (statusCode === 404) return ERROR_KEYS.not_found;
    if (statusCode === 409) return ERROR_KEYS.conflict;
    if (statusCode === 400) return ERROR_KEYS.invalid;
    return ERROR_KEYS.internal_error;
  }

  private messageFromHttpException(exception: HttpException): string | null {
    const response = exception.getResponse();
    if (typeof response === 'string' && response.trim()) {
      return response;
    }
    if (response && typeof response === 'object' && 'message' in response) {
      const m = (response as { message: unknown }).message;
      if (Array.isArray(m) && m.length > 0) {
        return m.map(String).join('; ');
      }
      if (typeof m === 'string' && m.trim()) {
        return m;
      }
    }
    return null;
  }

  private toErrorBody(message: string): ErrorBody {
    return { success: false, error: { message } };
  }
}
