import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import type { Server, Socket } from 'socket.io';
import RBACRole from '../../common/enums/rbac-role.enum';
import type JwtPayload from '../auth/jwt-payload.type';
import { JobsRepository } from '../jobs/jobs.repository';
import { BULK_WS_EVENTS } from './ws/bulk-ws-events';
import { BulkScreeningRepository } from './bulk-screening.repository';

type SocketUser = { userId: string; role: RBACRole; organizationId: string };
type BulkSocketData = { user?: SocketUser };

@WebSocketGateway({
  cors: {
    origin: ['http://localhost:5173'],
    credentials: true,
  },
})
export class BulkScreeningGateway implements OnGatewayConnection {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly repo: BulkScreeningRepository,
    private readonly jobsRepo: JobsRepository,
  ) {}

  handleConnection(client: Socket): void {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (client.handshake.headers.authorization?.toString().startsWith('Bearer ')
        ? client.handshake.headers.authorization
            .toString()
            .slice('Bearer '.length)
        : undefined);

    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const payloadUnknown: unknown = this.jwt.verify(token);
      const payload = payloadUnknown as JwtPayload;
      if (!payload?.sub || !payload?.legacyRole || !payload?.organizationId) {
        client.disconnect(true);
        return;
      }
      (client.data as BulkSocketData).user = {
        userId: payload.sub,
        role: payload.legacyRole as RBACRole,
        organizationId: payload.organizationId,
      } satisfies SocketUser;
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage(BULK_WS_EVENTS.join)
  async joinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { bulkJobId: string },
  ) {
    const user = (client.data as BulkSocketData).user;
    if (!user) return { ok: false };

    // Minimal role gate (same as AI actions; job scoping can be added later).
    const allowed =
      user.role === RBACRole.SUPER_ADMIN ||
      user.role === RBACRole.HR_MANAGER ||
      user.role === RBACRole.RECRUITER ||
      user.role === RBACRole.HIRING_MANAGER;
    if (!allowed) return { ok: false };

    const bulkJobId = body?.bulkJobId?.trim();
    if (!bulkJobId) return { ok: false };

    const job = await this.repo.findJobById(bulkJobId);
    if (!job) return { ok: false };

    const inOrg = await this.jobsRepo.existsInOrganization(
      job.jobId,
      user.organizationId,
    );
    if (!inOrg) return { ok: false };

    const isOwner = job.createdBy === user.userId;
    const isAdmin =
      user.role === RBACRole.SUPER_ADMIN || user.role === RBACRole.HR_MANAGER;
    if (!isOwner && !isAdmin) return { ok: false };

    await client.join(this.room(bulkJobId));
    return { ok: true };
  }

  emitProgress(args: {
    bulkJobId: string;
    status: string;
    phase: string;
    total: number;
    processed: number;
    successCount: number;
    failedCount: number;
  }) {
    this.server
      .to(this.room(args.bulkJobId))
      .emit(BULK_WS_EVENTS.progress, args);
  }

  emitItem(args: {
    bulkJobId: string;
    itemId: string;
    status: string;
    resumeId?: string;
    error?: string;
  }) {
    this.server.to(this.room(args.bulkJobId)).emit(BULK_WS_EVENTS.item, args);
  }

  emitDone(args: { bulkJobId: string; status: string; phase: string }) {
    this.server.to(this.room(args.bulkJobId)).emit(BULK_WS_EVENTS.done, args);
  }

  private room(bulkJobId: string) {
    return `bulk:${bulkJobId}`;
  }
}
