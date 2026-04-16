import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RbacInit20260416100000 implements MigrationInterface {
  name = 'RbacInit20260416100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS roles (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        name varchar(64) NOT NULL,
        slug varchar(64) NOT NULL UNIQUE,
        description varchar(255),
        "isSystem" boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS permissions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        name varchar(128) NOT NULL,
        code varchar(128) NOT NULL UNIQUE,
        module varchar(64) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "roleId" uuid NOT NULL,
        "permissionId" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_role_permissions_role_permission" UNIQUE ("roleId", "permissionId"),
        CONSTRAINT "fk_role_permissions_role" FOREIGN KEY ("roleId") REFERENCES roles(id) ON DELETE CASCADE,
        CONSTRAINT "fk_role_permissions_permission" FOREIGN KEY ("permissionId") REFERENCES permissions(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "idx_role_permissions_roleId" ON role_permissions("roleId")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "idx_role_permissions_permissionId" ON role_permissions("permissionId")',
    );

    await queryRunner.query(
      'ALTER TABLE organization_members ADD COLUMN IF NOT EXISTS "roleId" uuid',
    );
    await queryRunner.query(
      "ALTER TABLE organization_members ADD COLUMN IF NOT EXISTS status varchar(16) NOT NULL DEFAULT 'active'",
    );
    await queryRunner.query(
      'ALTER TABLE organization_members ADD COLUMN IF NOT EXISTS "updatedAt" timestamptz NOT NULL DEFAULT now()',
    );
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM information_schema.table_constraints
          WHERE constraint_name = 'fk_organization_members_role'
            AND table_name = 'organization_members'
        ) THEN
          ALTER TABLE organization_members
            ADD CONSTRAINT fk_organization_members_role
            FOREIGN KEY ("roleId") REFERENCES roles(id) ON DELETE SET NULL;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE organization_members DROP CONSTRAINT IF EXISTS fk_organization_members_role',
    );
    await queryRunner.query(
      'ALTER TABLE organization_members DROP COLUMN IF EXISTS "updatedAt"',
    );
    await queryRunner.query(
      'ALTER TABLE organization_members DROP COLUMN IF EXISTS status',
    );
    await queryRunner.query(
      'ALTER TABLE organization_members DROP COLUMN IF EXISTS "roleId"',
    );

    await queryRunner.query('DROP TABLE IF EXISTS role_permissions');
    await queryRunner.query('DROP TABLE IF EXISTS permissions');
    await queryRunner.query('DROP TABLE IF EXISTS roles');
  }
}
