# Security Specification — ZORO AI Tech Mentor Studio

## 1. Data Invariants
1. **Owner-Only Studio Isolation**: Every project, script, scene, metadata doc, scheduled job, audit log, agent run, usage log, and custom topic belongs strictly to a single authenticated, email-verified user (`ownerId == request.auth.uid`).
2. **Parent Relational Gate**: Subcollections `/projects/{projectId}/scripts/{scriptId}`, `/projects/{projectId}/scenes/{sceneId}`, and `/projects/{projectId}/metadata/{metaId}` require the parent `/projects/{projectId}` document to exist and belong to `request.auth.uid`.
3. **PII Isolation**: User email and channel profile fields under `/users/{userId}` are readable and writable ONLY by `request.auth.uid == userId`. No blanket reads are permitted on any collection.
4. **Temporal & Identity Immutability**: `ownerId`, `projectId`, `uid`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must match `request.time`.
5. **Immutable Audit Trail**: `/auditLogs/{logId}` documents are append-only (`allow update, delete: if false`).
6. **Publishing Terminal Lock**: Once a `/projects/{projectId}` reaches `status == 'published'` or `/scheduledJobs/{jobId}` reaches `status == 'published'`, core publishing fields cannot be forged backward.
7. **Path & Size Poisoning Guards**: All document IDs match `^[a-zA-Z0-9_-]{1,128}$`, and every string and array has strict upper size bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Spoofed Owner on Create**: Creating `/projects/p1` with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Creating `/projects/p2` with `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Ghost Shadow Field**: Creating `/projects/p3` with extra `"isAdmin": true` not in `hasOnly([...])` -> `PERMISSION_DENIED`.
4. **Orphaned Scene Create**: Creating `/projects/nonexistent/scenes/s1` where parent project does not exist -> `PERMISSION_DENIED`.
5. **Cross-Tenant Scene Hijack**: Creating `/projects/victimProj/scenes/s1` while signed in as attacker -> `PERMISSION_DENIED`.
6. **Cross-Tenant User PII Read**: Reading `/users/victimUid` as attacker -> `PERMISSION_DENIED`.
7. **Unbounded List Scrape**: Listing `/projects` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/projects/` with 500-char ID or invalid characters `../etc` -> `PERMISSION_DENIED`.
9. **Value Type Poisoning**: Updating `project.currentStep` to string `"99"` or `title` to 100KB string -> `PERMISSION_DENIED`.
10. **Timestamp Forgery**: Creating a project with backdated client `createdAt` != `request.time` -> `PERMISSION_DENIED`.
11. **Audit Log Tampering**: Updating or deleting `/auditLogs/log1` -> `PERMISSION_DENIED`.
12. **Unbounded Array Injection**: Writing `/projects/p1/metadata/main` with 500 tags in `tags` array -> `PERMISSION_DENIED`.
