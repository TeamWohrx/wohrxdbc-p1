/**
 * Wohrx BDC — Firestore Security Rules Specification Suite (Dirty Dozen Verification)
 * Verifies that all 12 adversarial attack vectors in security_spec.md are explicitly
 * guarded in firestore.rules.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface SecurityAssertion {
  id: number;
  name: string;
  verify: (rulesSource: string) => boolean;
}

export const DIRTY_DOZEN_ASSERTIONS: SecurityAssertion[] = [
  {
    id: 1,
    name: 'Role Self-Escalation blocked on /auth_links (isAdmin must be false on self-link)',
    verify: (r) =>
      r.includes('match /auth_links/{uid}') &&
      r.includes('incoming().isAdmin == false') &&
      r.includes('email_invites'),
  },
  {
    id: 2,
    name: 'Unverified Email Spoof blocked (email_verified == true enforced)',
    verify: (r) =>
      r.includes('request.auth.token.email_verified == true') &&
      r.includes('isVerifiedUser()'),
  },
  {
    id: 3,
    name: 'Admin & RR. HH. blocked from reading /wellbeing_responses',
    verify: (r) => {
      const block = r.split('match /wellbeing_responses/{wellbeingId}')[1]?.split('match /leader_reviews')[0] ?? '';
      return (
        block.includes('existing().userId == myMemberId() || existing().mentorId == myMemberId()') &&
        !block.includes('allow get, list: if isAdmin()') &&
        !block.includes('isHr()')
      );
    },
  },
  {
    id: 4,
    name: 'RR. HH. blocked from reading individual /self_assessments',
    verify: (r) => {
      const block = r.split('match /self_assessments/{assessmentId}')[1]?.split('match /wellbeing_responses')[0] ?? '';
      return (
        block.includes('existing().userId == myMemberId() || existing().mentorId == myMemberId()') &&
        !block.includes('isHr()')
      );
    },
  },
  {
    id: 5,
    name: 'Indirect leader blocked (strict direct mentorId == myMemberId() equality)',
    verify: (r) =>
      r.includes('existing().mentorId == myMemberId()') &&
      !r.includes('allow read: if isSignedIn();'),
  },
  {
    id: 6,
    name: 'PII isolated in /users/{memberId}/private/{docId} (owner or Admin only)',
    verify: (r) => {
      const block = r.split('match /private/{docId}')[1]?.split('match /mentor_assignments')[0] ?? '';
      return block.includes('isAdmin() || (isActiveMember() && myMemberId() == memberId)');
    },
  },
  {
    id: 7,
    name: 'Shadow Field Injection blocked via hasOnly() on create and affectedKeys().hasOnly() on update',
    verify: (r) =>
      r.includes('data.keys().hasOnly(') &&
      r.includes('incoming().diff(existing()).affectedKeys().hasOnly('),
  },
  {
    id: 8,
    name: 'ID Poisoning blocked via isValidId() regex & length guard',
    verify: (r) =>
      r.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')") &&
      r.includes('id.size() <= 128'),
  },
  {
    id: 9,
    name: 'Identity Spoofing blocked on /self_assessments create',
    verify: (r) => {
      const block = r.split('match /self_assessments/{assessmentId}')[1]?.split('match /wellbeing_responses')[0] ?? '';
      return block.includes('incoming().userId == myMemberId()');
    },
  },
  {
    id: 10,
    name: 'Terminal State Locking on /leader_reviews when bdcStatus == cerrado',
    verify: (r) => {
      const block = r.split('match /leader_reviews/{reviewId}')[1]?.split('match /commitments')[0] ?? '';
      return block.includes("existing().bdcStatus != 'cerrado'");
    },
  },
  {
    id: 11,
    name: 'Audit Log tampering blocked (immutable update/delete = false)',
    verify: (r) => {
      const block = r.split('match /audit_logs/{logId}')[1]?.split('match /system')[0] ?? '';
      return block.includes('allow update, delete: if false;');
    },
  },
  {
    id: 12,
    name: 'Post-bootstrap seed injection blocked via isPreBootstrap()',
    verify: (r) =>
      r.includes('function isPreBootstrap()') &&
      r.includes('!exists(/databases/$(database)/documents/system/bootstrap)'),
  },
];

export function runDirtyDozenChecks(rulesFilePath: string): { passed: number; failed: string[] } {
  const source = fs.readFileSync(path.resolve(rulesFilePath), 'utf8');
  const failed: string[] = [];
  for (const check of DIRTY_DOZEN_ASSERTIONS) {
    if (!check.verify(source)) {
      failed.push(`#${check.id} ${check.name}`);
    }
  }
  return {
    passed: DIRTY_DOZEN_ASSERTIONS.length - failed.length,
    failed,
  };
}
