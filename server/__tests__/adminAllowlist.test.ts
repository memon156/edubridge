import { describe, expect, it } from 'vitest';
import { evaluateFirebaseAdminClaim, parseAdminEmails } from '../middleware/auth';

describe('Task 1: Server-side admin allow-list & custom claim checks', () => {
  it('parses comma-separated ADMIN_EMAILS case-insensitively and ignores placeholders/blanks', () => {
    const list = parseAdminEmails(
      '  AdminOne@Example.com , , REPLACE_WITH_ADMIN_EMAIL@example.com, admin2@example.org , adminone@example.com '
    );
    expect(list).toEqual(['adminone@example.com', 'admin2@example.org']);
  });

  it('allows a verified email in ADMIN_EMAILS', () => {
    const res = evaluateFirebaseAdminClaim(
      { email: 'Principal@School.edu', email_verified: true, admin: false },
      'principal@school.edu,other@school.edu'
    );
    expect(res).toEqual({ isAdmin: true, method: 'email-allowlist' });
  });

  it('denies a verified email not in ADMIN_EMAILS', () => {
    const res = evaluateFirebaseAdminClaim(
      { email: 'student@school.edu', email_verified: true },
      'principal@school.edu'
    );
    expect(res).toEqual({ isAdmin: false, method: 'none' });
  });

  it('denies an unverified email even if it is in ADMIN_EMAILS or has custom claim', () => {
    expect(
      evaluateFirebaseAdminClaim(
        { email: 'principal@school.edu', email_verified: false },
        'principal@school.edu'
      )
    ).toEqual({ isAdmin: false, method: 'none' });

    expect(
      evaluateFirebaseAdminClaim(
        { email: 'principal@school.edu', email_verified: false, admin: true },
        ''
      )
    ).toEqual({ isAdmin: false, method: 'none' });
  });

  it('allows a verified user with the admin custom claim even if email is not in ADMIN_EMAILS', () => {
    const res = evaluateFirebaseAdminClaim(
      { email: 'owner@example.com', email_verified: true, admin: true },
      ''
    );
    expect(res).toEqual({ isAdmin: true, method: 'custom-claim' });
  });

  it('never grants admin to the literal placeholder email', () => {
    const res = evaluateFirebaseAdminClaim(
      { email: 'REPLACE_WITH_ADMIN_EMAIL@example.com', email_verified: true },
      'REPLACE_WITH_ADMIN_EMAIL@example.com'
    );
    expect(res).toEqual({ isAdmin: false, method: 'none' });
  });
});
