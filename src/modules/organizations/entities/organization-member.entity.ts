import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export enum OrganizationMemberStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity('organization_members')
@Unique(['userId', 'organizationId'])
@Index(['userId'])
@Index(['organizationId'])
export class OrganizationMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  /**
   * Legacy role string (phase 1 migration).
   * Prefer using `roleId` for permission checks.
   */
  @Column({ type: 'varchar', length: 32 })
  role: string;

  @Column({ type: 'uuid', nullable: true })
  roleId: string | null;

  @Column({
    type: 'varchar',
    length: 16,
    default: OrganizationMemberStatus.ACTIVE,
  })
  status: OrganizationMemberStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
