import type { MigrationInterface, QueryRunner } from 'typeorm';

type SeedRole = {
  slug: string;
  name: string;
  description: string;
};

type SeedPermission = {
  code: string;
  name: string;
  module: string;
};

const ROLES: SeedRole[] = [
  { slug: 'OWNER', name: 'Owner', description: 'Full access to company.' },
  {
    slug: 'HR_MANAGER',
    name: 'HR Manager',
    description: 'Manage candidates/jobs/reports and invite users.',
  },
  {
    slug: 'RECRUITER',
    name: 'Recruiter',
    description: 'Work on candidates and run AI screening.',
  },
  {
    slug: 'INTERVIEWER',
    name: 'Interviewer',
    description: 'View candidates and add notes.',
  },
  { slug: 'VIEWER', name: 'Viewer', description: 'Read-only access.' },
];

const PERMISSIONS: SeedPermission[] = [
  { module: 'candidate', code: 'candidate.view', name: 'View candidates' },
  { module: 'candidate', code: 'candidate.edit', name: 'Edit candidates' },
  { module: 'candidate', code: 'candidate.delete', name: 'Delete candidates' },
  {
    module: 'candidate',
    code: 'candidate.note.create',
    name: 'Create candidate notes',
  },

  { module: 'job', code: 'job.view', name: 'View jobs' },
  { module: 'job', code: 'job.create', name: 'Create jobs' },
  { module: 'job', code: 'job.edit', name: 'Edit jobs' },
  { module: 'job', code: 'job.delete', name: 'Delete jobs' },

  { module: 'report', code: 'report.view', name: 'View reports' },
  { module: 'report', code: 'report.export', name: 'Export reports' },

  { module: 'user', code: 'user.view', name: 'View users' },
  { module: 'user', code: 'user.invite', name: 'Invite users' },
  { module: 'user', code: 'user.manage', name: 'Manage users' },

  { module: 'role', code: 'role.view', name: 'View roles' },
  { module: 'role', code: 'role.assign', name: 'Assign roles' },

  { module: 'ai', code: 'ai.screen.run', name: 'Run AI screening' },

  {
    module: 'company',
    code: 'company.settings.manage',
    name: 'Manage company settings',
  },
];

const ROLE_PERMISSION_CODES: Record<string, string[] | '*'> = {
  OWNER: '*',
  HR_MANAGER: [
    'candidate.view',
    'candidate.edit',
    'candidate.delete',
    'candidate.note.create',
    'job.view',
    'job.create',
    'job.edit',
    'job.delete',
    'report.view',
    'report.export',
    'user.view',
    'user.invite',
    'role.view',
    'role.assign',
    'ai.screen.run',
  ],
  RECRUITER: [
    'candidate.view',
    'candidate.edit',
    'candidate.note.create',
    'job.view',
    'ai.screen.run',
  ],
  INTERVIEWER: ['candidate.view', 'candidate.note.create'],
  VIEWER: ['candidate.view', 'job.view', 'report.view'],
};

export class RbacSeed20260416100500 implements MigrationInterface {
  name = 'RbacSeed20260416100500';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Upsert roles
    for (const r of ROLES) {
      await queryRunner.query(
        `
        INSERT INTO roles (name, slug, description, "isSystem")
        VALUES ($1, $2, $3, true)
        ON CONFLICT (slug) DO UPDATE
          SET name = EXCLUDED.name,
              description = EXCLUDED.description,
              "updatedAt" = now()
        `,
        [r.name, r.slug, r.description],
      );
    }

    // 2) Upsert permissions
    for (const p of PERMISSIONS) {
      await queryRunner.query(
        `
        INSERT INTO permissions (name, code, module)
        VALUES ($1, $2, $3)
        ON CONFLICT (code) DO UPDATE
          SET name = EXCLUDED.name,
              module = EXCLUDED.module,
              "updatedAt" = now()
        `,
        [p.name, p.code, p.module],
      );
    }

    // 3) Map permissions to roles
    const roleRows = (await queryRunner.query(
      `SELECT id, slug FROM roles`,
    )) as { id: string; slug: string }[];
    const rolesBySlug = new Map(roleRows.map((r) => [r.slug, r.id] as const));

    const permRows = (await queryRunner.query(
      `SELECT id, code FROM permissions`,
    )) as { id: string; code: string }[];
    const permsByCode = new Map(permRows.map((p) => [p.code, p.id] as const));

    // Clear existing mappings for system roles (idempotent)
    const systemRoleIds = ROLES.map((r) => rolesBySlug.get(r.slug)).filter(
      (x): x is string => Boolean(x),
    );
    if (systemRoleIds.length > 0) {
      await queryRunner.query(
        `DELETE FROM role_permissions WHERE "roleId" = ANY($1::uuid[])`,
        [systemRoleIds],
      );
    }

    for (const [roleSlug, codes] of Object.entries(ROLE_PERMISSION_CODES)) {
      const roleId = rolesBySlug.get(roleSlug);
      if (!roleId) continue;

      const effectiveCodes =
        codes === '*' ? PERMISSIONS.map((p) => p.code) : codes;

      for (const code of effectiveCodes) {
        const permissionId = permsByCode.get(code);
        if (!permissionId) continue;
        await queryRunner.query(
          `
          INSERT INTO role_permissions ("roleId", "permissionId")
          VALUES ($1, $2)
          ON CONFLICT ("roleId", "permissionId") DO NOTHING
          `,
          [roleId, permissionId],
        );
      }
    }

    // 4) Migrate legacy organization_members.role -> roleId (best-effort)
    // Legacy RBACRole values: SUPER_ADMIN, HR_MANAGER, RECRUITER, HIRING_MANAGER, VIEWER
    // Map: SUPER_ADMIN -> OWNER, HIRING_MANAGER -> INTERVIEWER, others keep same slug.
    await queryRunner.query(`
      UPDATE organization_members
      SET "roleId" = r.id
      FROM roles r
      WHERE organization_members."roleId" IS NULL
        AND r.slug = (
          CASE organization_members.role
            WHEN 'SUPER_ADMIN' THEN 'OWNER'
            WHEN 'HIRING_MANAGER' THEN 'INTERVIEWER'
            WHEN 'HR_MANAGER' THEN 'HR_MANAGER'
            WHEN 'RECRUITER' THEN 'RECRUITER'
            WHEN 'VIEWER' THEN 'VIEWER'
            ELSE 'VIEWER'
          END
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Keep data, just remove mappings for seeded roles/permissions.
    await queryRunner.query(
      `DELETE FROM role_permissions WHERE "roleId" IN (SELECT id FROM roles WHERE slug = ANY($1))`,
      [ROLES.map((r) => r.slug)],
    );
    await queryRunner.query(`DELETE FROM permissions WHERE code = ANY($1)`, [
      PERMISSIONS.map((p) => p.code),
    ]);
    await queryRunner.query(`DELETE FROM roles WHERE slug = ANY($1)`, [
      ROLES.map((r) => r.slug),
    ]);
  }
}
