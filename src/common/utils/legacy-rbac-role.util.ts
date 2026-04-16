import RBACRole from '../enums/rbac-role.enum';

export function toLegacyRbacRole(input?: string): RBACRole {
  switch (input) {
    case RBACRole.SUPER_ADMIN:
    case RBACRole.HR_MANAGER:
    case RBACRole.RECRUITER:
    case RBACRole.HIRING_MANAGER:
    case RBACRole.VIEWER:
      return input;
    default:
      return RBACRole.VIEWER;
  }
}
