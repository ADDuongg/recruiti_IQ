type JwtPayload = {
  sub: string;
  email: string;
  /** Company hiện tại (phase 1: company == organization). */
  companyId: string;
  /**
   * Backward-compat alias for existing code paths.
   * Prefer `companyId`.
   */
  organizationId: string;
  membershipId: string;
  roleSlug: string;
  /** Backward-compat: legacy enum-like role string (e.g. SUPER_ADMIN). */
  legacyRole?: string;
};

export default JwtPayload;
