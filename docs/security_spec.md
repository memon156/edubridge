# EduBridge Pakistan — Security Specification

## 1. Data Invariants
1. **Owner-Isolated Private Workspace**: All `/users/{userId}` documents (which contain student email PII) and all subcollections (`/notes`, `/tasks`, `/quizAttempts`, `/studySessions`, `/conversations`, `/examSimAttempts`, `/quizResults`, `/studyProgress`, `/savedMaterials`) are strictly readable and writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or a verified admin listed in `/admins/{uid}`.
2. **No Self-Assigned Privileges**: A user cannot create or modify `/admins/{uid}` or set RBAC privilege flags on their `/users/{userId}` document.
3. **Immutable Ownership & Creation Timestamps**: `uid` / `ownerId`, `email`, and `createdAt` (`request.time`) are verified on create and locked immutable on update; `updatedAt` must always equal `request.time`.
4. **Content Moderation & Visibility**: Shared collections (`/papers`, `/textbooks`, `/uploadedNotes`, `/customSubjects`, `/customChapters`, `/adminNotes`, `/shortLongQuestions`, `/adminMcqs`, `/customExams`, `/adminDiagrams`) filter `get` and `list` queries on `resource.data.contentStatus == 'published'` (or admin) so unpublished drafts are never leaked via list queries.
5. **PII Isolation on Contact Submissions**: Anyone may submit `/contactMessages/{messageId}` with bounded fields (`name`, `email`, `message`, `createdAt == request.time`), while `get`, `list`, `update`, and `delete` are strictly restricted to admins.
6. **Strict Schema & Volumetric Bounds**: All document IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars), URLs must be safe `http(s)` or `/api/...` routes, all strings enforce explicit `.size()` ceilings matching `firebase-blueprint.json`, all arrays enforce bounded `.size()` limits, and `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)` block arbitrary shadow fields.

## 2. Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Cross-User Read/PII Theft**: Authenticated user `uid_A` requests `GET /users/uid_B` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: User with `email_verified: false` writes `POST /users/uid_A` -> `PERMISSION_DENIED`.
3. **Self-Privilege Escalation**: Authenticated user writes `PUT /admins/uid_A` (`{ uid: "uid_A", grantedAt: request.time }`) -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on User Profile**: Authenticated owner writes `/users/uid_A` with extra ghost key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Timestamp Forgery on Note Create**: Authenticated owner creates `/users/uid_A/notes/note1` with backdated client `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
6. **Immutable Owner Tampering on Update**: Authenticated owner updates `/users/uid_A/tasks/task1` attempting to mutate `ownerId` to `"uid_B"` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Authenticated user attempts `SET /users/uid_A/notes/bad..id$with#slashes` or 500-char doc ID -> `PERMISSION_DENIED`.
8. **Content Exhaustion / Denial of Wallet**: Authenticated user creates `/users/uid_A/notes/n1` with `content` length > 20,000 chars or `tags` list > 15 items -> `PERMISSION_DENIED`.
9. **Unauthorized Admin Curriculum Write**: Non-admin user creates `/adminMcqs/mcq99` -> `PERMISSION_DENIED`.
10. **Draft Leak via Unfiltered List**: Unauthenticated or non-admin user queries `/papers` without filtering `contentStatus == 'published'` -> `PERMISSION_DENIED`.
11. **Contact Inbox Scraping**: Authenticated non-admin student runs `LIST /contactMessages` -> `PERMISSION_DENIED`.
12. **Type Poisoning on Paper Update**: Student contributor updates `/papers/p1` setting `year: "hacked"` or `title` > 200 chars -> `PERMISSION_DENIED`.
