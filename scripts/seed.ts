/**
 * Seed PostgreSQL (users, organizations, organization_members, jobs, resumes, audit_logs, …).
 * Chạy: yarn db:seed  (cần DATABASE_URL trong .env)
 *
 * Multi-tenant: mỗi user seed được gắn vào một workspace; job mẫu có `organizationId` trùng workspace đó.
 */

import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../src/modules/users/entities/user.entity';
import { Resume } from '../src/modules/resumes/entities/resume.entity';
import { AuditLog } from '../src/modules/audit-log/entities/audit-log.entity';
import { Job } from '../src/modules/jobs/entities/job.entity';
import { AiReport } from '../src/modules/ai/entities/ai-report.entity';
import { Organization } from '../src/modules/organizations/entities/organization.entity';
import { OrganizationMember } from '../src/modules/organizations/entities/organization-member.entity';
import { OrganizationMemberStatus } from '../src/modules/organizations/entities/organization-member.entity';
import { Role } from '../src/modules/roles/entities/role.entity';
import { Permission } from '../src/modules/permissions/entities/permission.entity';
import { RolePermission } from '../src/modules/rbac/entities/role-permission.entity';
import RBACRole from '../src/common/enums/rbac-role.enum';
import AuditEventType from '../src/common/enums/audit-event-type.enum';
import AuditAction from '../src/common/enums/audit-action.enum';
import ResourceType from '../src/common/enums/resource-type.enum';

config();

const SEED_MARKER_EMAIL = 'seed-admin@recruitiiq.local';
const SEED_ORG_NAME = 'RecruitiIQ Seed Workspace';
/** Login password for seeded app users (not the PostgreSQL superuser). */
const DEFAULT_PASSWORD = '123';

function mapLegacyRoleToRoleSlug(legacyRole: string): string {
  switch (legacyRole) {
    case RBACRole.SUPER_ADMIN:
      return 'OWNER';
    case RBACRole.HIRING_MANAGER:
      return 'INTERVIEWER';
    default:
      return legacyRole;
  }
}

const RBAC_SEED_ROLES = ['OWNER', 'HR_MANAGER', 'RECRUITER', 'INTERVIEWER', 'VIEWER'] as const;
type RbacSeedRoleSlug = (typeof RBAC_SEED_ROLES)[number];

const ROLE_PERMISSION_CODES: Record<RbacSeedRoleSlug, string[] | '*'> = {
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
    'company.settings.manage',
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

/** Tạo database nếu chưa có (volume Postgres cũ, hoặc instance local chưa tạo DB). */
async function ensureDatabaseExists(databaseUrl: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    return;
  }

  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!dbName || dbName === 'postgres') return;

  if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error(
      `Cannot auto-create database with name "${dbName}" — use only letters, digits, underscore.`,
    );
  }

  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = '/postgres';

  const adminDs = new DataSource({
    type: 'postgres',
    url: adminUrl.toString(),
    synchronize: false,
    logging: false,
  });

  await adminDs.initialize();
  try {
    const found = await adminDs.query(
      'SELECT 1 FROM pg_database WHERE datname = $1 LIMIT 1',
      [dbName],
    );
    if (Array.isArray(found) && found.length > 0) return;

    await adminDs.query(`CREATE DATABASE ${dbName}`);
    console.log('Created missing database: %s', dbName);
  } finally {
    await adminDs.destroy();
  }
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error(
      'Missing DATABASE_URL. Set it in .env or export before running.',
    );
    process.exit(1);
  }

  await ensureDatabaseExists(url);

  // Luôn tạo/cập nhật bảng khi seed (không phụ thuộc NODE_ENV). App runtime vẫn chỉ sync khi development.
  // Đặt SEED_SKIP_SCHEMA_SYNC=true nếu DB đã có migration và không muốn TypeORM đụng schema.
  const syncSchema = process.env.SEED_SKIP_SCHEMA_SYNC !== 'true';

  const ds = new DataSource({
    type: 'postgres',
    url,
    entities: [
      User,
      Job,
      Resume,
      AuditLog,
      AiReport,
      Organization,
      OrganizationMember,
      Role,
      Permission,
      RolePermission,
    ],
    synchronize: syncSchema,
    logging: false,
  });

  await ds.initialize();

  const userRepo = ds.getRepository(User);
  const resumeRepo = ds.getRepository(Resume);
  const auditRepo = ds.getRepository(AuditLog);
  const orgRepo = ds.getRepository(Organization);
  const memberRepo = ds.getRepository(OrganizationMember);
  const roleRepo = ds.getRepository(Role);
  const permissionRepo = ds.getRepository(Permission);
  const rolePermissionRepo = ds.getRepository(RolePermission);

  const roles = await roleRepo.find();
  const roleIdBySlug = new Map(roles.map((r) => [r.slug, r.id] as const));
  const ownerRoleId = roleIdBySlug.get('OWNER') ?? null;
  if (!ownerRoleId) {
    console.error(
      'Missing OWNER role. Run migrations first: yarn db:migrate (DATABASE_URL set).',
    );
    await ds.destroy();
    process.exit(1);
  }

  // Ensure role_permissions are reset to seeded defaults (so accidental edits can be repaired by db:seed).
  {
    const perms = await permissionRepo.find({ select: { id: true, code: true } });
    const permIdByCode = new Map(perms.map((p) => [p.code, p.id] as const));

    const systemRoleIds = RBAC_SEED_ROLES.map((slug) => roleIdBySlug.get(slug)).filter(
      (x): x is string => Boolean(x),
    );
    if (systemRoleIds.length > 0) {
      await ds.query(
        `DELETE FROM role_permissions WHERE "roleId" = ANY($1::uuid[])`,
        [systemRoleIds],
      );
    }

    for (const roleSlug of RBAC_SEED_ROLES) {
      const roleId = roleIdBySlug.get(roleSlug);
      if (!roleId) continue;

      const codes =
        ROLE_PERMISSION_CODES[roleSlug] === '*'
          ? perms.map((p) => p.code)
          : ROLE_PERMISSION_CODES[roleSlug];

      for (const code of codes) {
        const permissionId = permIdByCode.get(code);
        if (!permissionId) continue;
        await ds.query(
          `
          INSERT INTO role_permissions ("roleId", "permissionId")
          VALUES ($1, $2)
          ON CONFLICT ("roleId", "permissionId") DO NOTHING
          `,
          [roleId, permissionId],
        );
      }
    }
  }

  const existing = await userRepo.findOne({ where: { email: SEED_MARKER_EMAIL } });
  if (existing) {
    // Ensure Seed Admin has full permissions under new RBAC model (primary org can differ).
    const memberships = await memberRepo.find({ where: { userId: existing.id } });
    if (memberships.length === 0) {
      const org =
        (await orgRepo.findOne({ where: { name: SEED_ORG_NAME } })) ??
        (await orgRepo.save(orgRepo.create({ name: SEED_ORG_NAME })));
      memberships.push(
        memberRepo.create({
          userId: existing.id,
          organizationId: org.id,
          role: RBACRole.SUPER_ADMIN,
        }),
      );
    }

    for (const m of memberships) {
      m.role = RBACRole.SUPER_ADMIN;
      m.roleId = ownerRoleId;
      m.status = OrganizationMemberStatus.ACTIVE;
    }
    await memberRepo.save(memberships);

    console.log(
      'Seed admin already exists; ensured OWNER roleId and active status for %s (all memberships).',
      SEED_MARKER_EMAIL,
    );
    await ds.destroy();
    return;
  }

  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 12);

  const seedUsers = userRepo.create([
    {
      name: 'Seed Admin',
      email: SEED_MARKER_EMAIL,
      password: passwordHash,
      role: RBACRole.SUPER_ADMIN,
      isActive: true,
    },
    {
      name: 'HR Manager Demo',
      email: 'hr.demo@recruitiiq.local',
      password: passwordHash,
      role: RBACRole.HR_MANAGER,
      isActive: true,
    },
    {
      name: 'Recruiter Demo',
      email: 'recruiter.demo@recruitiiq.local',
      password: passwordHash,
      role: RBACRole.RECRUITER,
      isActive: true,
    },
    {
      name: 'Hiring Manager Demo',
      email: 'hiring.demo@recruitiiq.local',
      password: passwordHash,
      role: RBACRole.HIRING_MANAGER,
      isActive: true,
    },
    {
      name: 'Viewer Demo',
      email: 'viewer.demo@recruitiiq.local',
      password: passwordHash,
      role: RBACRole.VIEWER,
      isActive: true,
    },
  ]);

  const insertedUsers = await userRepo.save(seedUsers);
  const recruiter = insertedUsers.find(
    (u) => u.email === 'recruiter.demo@recruitiiq.local',
  );
  const admin = insertedUsers.find((u) => u.email === SEED_MARKER_EMAIL);
  if (!recruiter || !admin) {
    await ds.destroy();
    throw new Error('seed_users_incomplete');
  }

  const recruiterId = recruiter.id;
  const adminId = admin.id;

  const seedOrg = await orgRepo.save(
    orgRepo.create({
      name: SEED_ORG_NAME,
    }),
  );
  const organizationId = seedOrg.id;

  for (const u of insertedUsers) {
    const roleSlug = mapLegacyRoleToRoleSlug(u.role);
    const roleId = roleIdBySlug.get(roleSlug) ?? null;
    await memberRepo.save(
      memberRepo.create({
        userId: u.id,
        organizationId,
        role: u.role,
        roleId,
        status: OrganizationMemberStatus.ACTIVE,
      }),
    );
  }

  const candidateId = randomUUID();
  const jobId = randomUUID();

  const jobRepo = ds.getRepository(Job);
  await jobRepo.save(
    jobRepo.create({
      id: jobId,
      title: 'Senior Backend Engineer (Seed)',
      description: `Requirements:
- 5+ years TypeScript and Node.js (NestJS preferred).
- Strong PostgreSQL and REST API design.
- Docker and CI/CD exposure.
- English for technical communication.`,
      requiredSkills: ['TypeScript', 'NestJS', 'PostgreSQL', 'Docker'],
      experienceYears: 5,
      level: 'senior',
      companyId: null,
      organizationId,
      createdBy: recruiterId,
      status: 'open',
    }),
  );

  const seedResumes = resumeRepo.create([
    {
      candidateId,
      jobId,
      uploadedBy: recruiterId,
      originalFileName: 'jane-doe-cv.pdf',
      fileUrl:
        'https://res.cloudinary.com/demo/image/upload/v1/recruitiiq/seed/jane-doe.pdf',
      cloudinaryPublicId: 'recruitiiq/seed/jane-doe',
      fileType: 'pdf',
      fileSizeBytes: 245_760,
      rawText: 'Jane Doe\nSoftware Engineer\n...',
      parsedData: {
        name: 'Jane Doe',
        email: 'jane.doe@example.com',
        phone: '+1 555 0100',
        skills: ['TypeScript', 'NestJS', 'PostgreSQL'],
        experience: [
          {
            company: 'Acme Corp',
            role: 'Backend Engineer',
            duration: '2022 — Present',
          },
        ],
        education: [
          { school: 'Example University', degree: 'BSc CS', year: '2020' },
        ],
        languages: ['English', 'Vietnamese'],
        projects: ['Internal ATS integration'],
      },
      parseStatus: 'parsed',
    },
    {
      candidateId: randomUUID(),
      jobId,
      uploadedBy: recruiterId,
      originalFileName: 'john-smith-resume.docx',
      fileUrl:
        'https://res.cloudinary.com/demo/image/upload/v1/recruitiiq/seed/john-smith.docx',
      cloudinaryPublicId: 'recruitiiq/seed/john-smith',
      fileType: 'docx',
      fileSizeBytes: 128_000,
      parseStatus: 'pending',
    },
  ]);

  const insertedResumes = await resumeRepo.save(seedResumes);
  const firstResumeId = insertedResumes[0].id;

  const seedAuditLogs = auditRepo.create([
    {
      eventType: AuditEventType.AUTH,
      action: AuditAction.USER_LOGIN,
      actorId: adminId,
      actorRole: RBACRole.SUPER_ADMIN,
      resourceType: ResourceType.USER,
      resourceId: adminId,
      httpMethod: 'POST',
      requestPath: '/auth/login',
      ipAddress: '127.0.0.1',
      userAgent: 'seed-script',
      metadata: { source: 'db-seed' },
    },
    {
      eventType: AuditEventType.CRUD,
      action: AuditAction.UPLOAD_CV,
      actorId: recruiterId,
      actorRole: RBACRole.RECRUITER,
      resourceType: ResourceType.RESUME,
      resourceId: firstResumeId,
      httpMethod: 'POST',
      requestPath: '/resumes/upload',
      metadata: { source: 'db-seed' },
    },
  ]);

  await auditRepo.save(seedAuditLogs);

  console.log('Seed completed.');
  console.log('  Marker user: %s', SEED_MARKER_EMAIL);
  console.log('  Workspace: %s (%s)', SEED_ORG_NAME, organizationId);
  console.log('  Sample jobId: %s', jobId);
  console.log('  Default password (all seed users): %s', DEFAULT_PASSWORD);
  console.log(
    '  Sample resume ids: %s',
    insertedResumes.map((r) => r.id).join(', '),
  );

  await ds.destroy();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
