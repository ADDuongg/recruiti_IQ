import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditContextMiddleware } from './common/middleware/audit-context.middleware';
import { EnvModule } from './config/env/env.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { AuditLogModule } from './modules/audit-log/audit-log.module';
import { AiModule } from './modules/ai/ai.module';
import { BulkScreeningModule } from './modules/bulk-screening/bulk-screening.module';
import { CandidatesModule } from './modules/candidates/candidates.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ResumesModule } from './modules/resumes/resumes.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { RolesModule } from './modules/roles/roles.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    EnvModule,
    DatabaseModule,
    UsersModule,
    AuthModule,
    PermissionsModule,
    AuditLogModule,
    RbacModule,
    RolesModule,
    CompaniesModule,
    JobsModule,
    ResumesModule,
    AiModule,
    BulkScreeningModule,
    CandidatesModule,
    ReportsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(AuditContextMiddleware).forRoutes('*');
  }
}
