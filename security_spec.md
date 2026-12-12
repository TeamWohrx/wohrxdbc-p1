# Wohrx BDC — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Zero-Trust Identity & Role Binding**: Every active person authenticates via verified Google Sign-In (`email_verified == true`). Role claims are NEVER trusted from the client; Firestore rules resolve identity via `/auth_links/{uid}` bound to an Admin-authorized `/email_invites/{emailKey}` and `/users/{memberId}`.
2. **PII Isolation (Split Collection)**: `/users/{memberId}` stores only public organizational directory attributes (name, area, title, roles, projects, avatarInitials). Email PII is isolated in `/users/{memberId}/private/contact` (readable only by the owner or Admin) and `/email_invites/{emailKey}` (readable only by that verified email or Admin).
3. **Wellbeing Isolation**: `/wellbeing_responses/{wellbeingId}` is readable ONLY by the collaborator (`userId == myMemberId()`) and their direct leader (`mentorId == myMemberId()`). Neither Admin nor RR. HH. can read or list wellbeing responses.
4. **No Hierarchical Inheritance**: A leader can read `/self_assessments`, `/wellbeing_responses`, `/leader_reviews`, `/commitments`, and `/objectives` ONLY when `mentorId == myMemberId()` (direct report). Indirect leaders (e.g., Álvaro viewing Fiama) are strictly denied by Firestore rules.
5. **Admin Blindness to Confidential Content**: The system Administrator (`isAdmin()`) can manage users, roles, mentor assignments, scales, templates, and cycles, and view non-confidential `/assessment_status` and `/audit_logs`, but is strictly denied `get`/`list` access to `/self_assessments`, `/wellbeing_responses`, `/leader_reviews`, and `/hr_metric_buckets`.
6. **RR. HH. Non-Individual Access**: RR. HH. (`isHr()`) reads `/assessment_status` (completion flags only) and `/hr_metric_buckets` (numeric-only dimension & satisfaction group averages, zero text/wellbeing/PII) to compute ≥ 3 aggregates, and NEVER has blanket read access to `/self_assessments` or `/wellbeing_responses`.
7. **Immutable Audit Trail & Bootstrap Sentinel**: `/audit_logs` is append-only (`update, delete: false`). `/system/bootstrap` is write-once (`update, delete: false`).
8. **Payload Boundaries & Shadow Field Rejection**: All document IDs match `^[a-zA-Z0-9_\-]+$` (≤ 128 chars), every string has explicit `.size()` bounds, every array has explicit `.size() <= MAX`, `create` enforces `hasAll` + `hasOnly`, and `update` enforces `isValid[Entity](incoming())` + `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Collection | Expected Result |
|---|---|---|---|
| 1 | **Role Self-Escalation**: Non-admin user attempts to create `/auth_links/{uid}` with `isAdmin: true` | `/auth_links/{uid}` | `PERMISSION_DENIED` |
| 2 | **Unverified Email Spoof**: Caller claims `email: 'nahmendozacrespo@gmail.com'` with `email_verified: false` | `/admins/{uid}` | `PERMISSION_DENIED` |
| 3 | **Admin Reading Wellbeing**: Authenticated Admin tries `get` or `list` on `/wellbeing_responses/{id}` | `/wellbeing_responses/{id}` | `PERMISSION_DENIED` |
| 4 | **RR. HH. Reading Individual Assessment**: Zoe (`isHr: true`, not mentor of Malena) tries `get` on Malena's `/self_assessments/{id}` | `/self_assessments/{id}` | `PERMISSION_DENIED` |
| 5 | **Indirect Leader Escalation**: Álvaro (leader of Camila) tries `get` on Fiama's `/self_assessments/{id}` or `/wellbeing_responses/{id}` | `/self_assessments/{id}` | `PERMISSION_DENIED` |
| 6 | **PII Scraping**: Collaborator tries `get` on another user's `/users/u_valeria/private/contact` | `/users/{id}/private/contact` | `PERMISSION_DENIED` |
| 7 | **Shadow Field Injection**: Collaborator sends extra field `isApproved: true` when updating `/self_assessments/{id}` | `/self_assessments/{id}` | `PERMISSION_DENIED` |
| 8 | **ID Poisoning**: Attacker attempts `create` with 500-char or slash-injected document ID | `/commitments/{poisonId}` | `PERMISSION_DENIED` |
| 9 | **Identity Spoofing on Write**: Collaborator creates `/self_assessments/{id}` with `userId: 'u_camila'` (someone else) | `/self_assessments/{id}` | `PERMISSION_DENIED` |
| 10 | **Terminal State Bypass**: Leader tries to modify a `/leader_reviews/{id}` after `bdcStatus == 'cerrado'` | `/leader_reviews/{id}` | `PERMISSION_DENIED` |
| 11 | **Audit Log Tampering**: Admin or user tries `update` or `delete` on `/audit_logs/{id}` | `/audit_logs/{id}` | `PERMISSION_DENIED` |
| 12 | **Post-Bootstrap Seed Injection**: Admin tries to create a fake `/wellbeing_responses/{id}` after `/system/bootstrap` exists | `/wellbeing_responses/{id}` | `PERMISSION_DENIED` |
