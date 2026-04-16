import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { OrganizationMember } from '../organizations/entities/organization-member.entity';
import { Permission } from '../permissions/entities/permission.entity';
import { Role } from '../roles/entities/role.entity';
import { RolePermission } from './entities/role-permission.entity';
import { PermissionsGuard } from './guards/permissions.guard';
import { RbacService } from './rbac.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrganizationMember,
      Role,
      Permission,
      RolePermission,
    ]),
    AuditLogModule,
  ],
  providers: [RbacService, PermissionsGuard],
  exports: [RbacService, PermissionsGuard],
})
export class RbacModule {}
