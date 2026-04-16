import { Injectable } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

type AuditContextRequest = Request & {
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class AuditContextMiddleware {
  use(req: AuditContextRequest, _res: Response, next: NextFunction): void {
    req.requestId =
      (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
    req.ipAddress = req.ip;
    req.userAgent = req.headers['user-agent'];
    next();
  }
}
