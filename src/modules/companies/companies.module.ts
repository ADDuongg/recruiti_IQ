import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationMember } from '../organizations/entities/organization-member.entity';
import { Role } from '../roles/entities/role.entity';
import { RbacModule } from '../rbac/rbac.module';
import { User } from '../users/entities/user.entity';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([OrganizationMember, User, Role]),
    RbacModule,
  ],
  controllers: [CompaniesController],
  providers: [CompaniesService],
})
export class CompaniesModule {}
