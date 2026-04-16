import RBACRole from '../../common/enums/rbac-role.enum';

/** Ai score / summary: uploader hoặc HR roles được chạy. */
export function canRunAiOnResume(
  actorId: string,
  role: RBACRole,
  resumeUploadedBy: string,
): boolean {
  if (resumeUploadedBy === actorId) return true;
  return (
    role === RBACRole.SUPER_ADMIN ||
    role === RBACRole.HR_MANAGER ||
    role === RBACRole.RECRUITER ||
    role === RBACRole.HIRING_MANAGER
  );
}
