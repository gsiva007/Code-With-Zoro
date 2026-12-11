// Verification suite for firestore.rules against the Dirty Dozen adversarial payloads.
// Evaluates expected PERMISSION_DENIED vs ALLOWED outcomes for all collections.
export interface RuleTestCase {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  expected: 'ALLOW' | 'DENY';
}

export const dirtyDozenCases: RuleTestCase[] = [
  {
    name: '1. Spoofed ownerId on project create',
    operation: 'create',
    path: '/projects/proj_1',
    auth: { uid: 'attacker', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '2. Unverified email write',
    operation: 'create',
    path: '/projects/proj_2',
    auth: { uid: 'user_1', email_verified: false },
    expected: 'DENY',
  },
  {
    name: '3. Ghost field shadow create',
    operation: 'create',
    path: '/projects/proj_3',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '4. Orphaned scene create',
    operation: 'create',
    path: '/projects/missing_proj/scenes/s1',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '5. Cross-tenant scene write',
    operation: 'create',
    path: '/projects/victim_proj/scenes/s1',
    auth: { uid: 'attacker', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '6. Cross-tenant PII profile read',
    operation: 'get',
    path: '/users/victim_uid',
    auth: { uid: 'attacker', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '7. Blanket un-scoped list query on projects',
    operation: 'list',
    path: '/projects',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '8. Path variable ID poisoning',
    operation: 'create',
    path: '/projects/invalid..id',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '9. Type/size poisoning on project update',
    operation: 'update',
    path: '/projects/proj_1',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '10. Client timestamp forgery',
    operation: 'create',
    path: '/projects/proj_1',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '11. Immutable auditLog delete attempt',
    operation: 'delete',
    path: '/auditLogs/log_1',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
  {
    name: '12. Unbounded tags array in metadata',
    operation: 'create',
    path: '/projects/proj_1/metadata/main',
    auth: { uid: 'user_1', email_verified: true },
    expected: 'DENY',
  },
];
