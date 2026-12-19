/**
 * Grants the `admin: true` custom claim to a Firebase Auth user by email.
 *
 * Uses Application Default Credentials (ADC) only — never pass or commit
 * service-account JSON keys into this repository.
 *
 * Prerequisites:
 *   1. A user-owned Firebase / Google Cloud project (does NOT work on
 *      Google-hosted Starter Tier projects).
 *   2. Authenticate locally with `gcloud auth application-default login`
 *      using an account that has `roles/firebaseauth.admin` (or equivalent IAM),
 *      or run in an environment with Workload Identity / ADC configured.
 *
 * Usage:
 *   npx tsx scripts/set-admin-claim.ts admin@example.com
 */
import fs from 'node:fs';
import path from 'node:path';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function resolveProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  if (process.env.GOOGLE_CLOUD_PROJECT?.trim()) {
    return process.env.GOOGLE_CLOUD_PROJECT.trim();
  }
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    if (raw.projectId?.trim()) return raw.projectId.trim();
  }
  throw new Error(
    'Unable to determine Firebase project ID. Set FIREBASE_PROJECT_ID or keep firebase-applet-config.json in the project root.'
  );
}

async function main() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email || !EMAIL_RE.test(email)) {
    console.error('Usage: npx tsx scripts/set-admin-claim.ts <user-email>');
    process.exit(1);
  }

  const projectId = resolveProjectId();
  initializeApp({
    credential: applicationDefault(),
    projectId,
  });

  const auth = getAuth();
  const user = await auth.getUserByEmail(email);
  const existingClaims = user.customClaims || {};
  await auth.setCustomUserClaims(user.uid, {
    ...existingClaims,
    admin: true,
  });

  console.log(`Granted admin: true custom claim to ${user.email} (uid: ${user.uid}) in project ${projectId}.`);
  console.log('Ask the user to sign out and sign back in (or call getIdToken(true)) so the new claim takes effect.');
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Failed to set admin claim: ${msg}`);
  process.exit(1);
});
