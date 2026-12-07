import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/organization/access";

/**
 * Every action a member can take, by resource. Better Auth checks the
 * organization/member/invitation entries; the business entries are checked by
 * our own `can()` helper before each server action runs.
 */
export const statements = {
  ...defaultStatements,
  customer: ["create", "update", "archive"],
  order: ["create", "update", "cancel"],
  product: ["create", "update", "archive"],
  stock: ["adjust"],
  invoice: ["create", "void"],
  payment: ["create"],
  settings: ["update"],
} as const;

export const ac = createAccessControl(statements);

const sales = {
  customer: ["create", "update", "archive"],
  order: ["create", "update", "cancel"],
} as const;
const catalog = { product: ["create", "update", "archive"], stock: ["adjust"] } as const;
const billing = { invoice: ["create", "void"], payment: ["create"] } as const;

export const staff = ac.newRole({ ...sales });

export const manager = ac.newRole({ ...sales, ...catalog, ...billing });

export const admin = ac.newRole({
  ...sales,
  ...catalog,
  ...billing,
  member: ["create", "update", "delete"],
  invitation: ["create", "cancel"],
});

export const owner = ac.newRole({
  ...sales,
  ...catalog,
  ...billing,
  member: ["create", "update", "delete"],
  invitation: ["create", "cancel"],
  organization: ["update", "delete"],
  settings: ["update"],
});

export const roles = { owner, admin, manager, staff };
export type RoleName = keyof typeof roles;
export const ROLE_NAMES = Object.keys(roles) as RoleName[];

export type Statements = typeof statements;
export type Permission = {
  [K in keyof Statements]?: Statements[K][number][];
};

/** True when the role grants every action listed in `permission`. */
export function can(role: string, permission: Permission): boolean {
  const r = roles[role as RoleName];
  if (!r) return false;
  return r.authorize(permission as never).success;
}
