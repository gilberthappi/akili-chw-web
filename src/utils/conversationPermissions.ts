const SPACE_ADMIN_ROLES = new Set(["RBC_COORDINATOR", "SFH_COORDINATOR"]);

export function roleNamesOf(user: {
  roles?: unknown;
  userRoles?: unknown;
} | null | undefined): string[] {
  const raw = user?.roles ?? user?.userRoles ?? [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .map((role) =>
      String(
        typeof role === "string" ? role : (role as { name?: string; role?: string })?.name || (role as { role?: string })?.role || "",
      ).toUpperCase(),
    )
    .filter(Boolean);
}

export function isConversationSpaceAdmin(user: {
  roles?: unknown;
  userRoles?: unknown;
  department?: string | null;
  industry?: string | null;
} | null | undefined): boolean {
  const names = roleNamesOf(user);
  if (names.some((role) => SPACE_ADMIN_ROLES.has(role))) return true;
  const dept = String(user?.department || user?.industry || "").toUpperCase();
  return (dept === "RBC" || dept === "SFH") && names.includes("ADMIN");
}

export function isCehoUser(user: { roles?: unknown; userRoles?: unknown } | null | undefined): boolean {
  return roleNamesOf(user).includes("CEHO");
}
