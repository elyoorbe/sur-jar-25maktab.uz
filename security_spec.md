# Security Specification — 25-sonli maktab Portal

## Data Invariants
1. **Public Read, Admin-Only Write (Teachers)**: Any visitor (authenticated or guest) can read `/teachers/{teacherId}` so that class assignments and certificates entered by administrators are immediately visible to everyone. Creating, updating, or deleting `/teachers/{teacherId}` requires `isSignedIn() && request.auth.token.email_verified == true` and verified administrator status (`elyorbe900@gmail.com` or `/admins/{uid}`).
2. **Strict Schema & No Ghost Fields**: Every write to `/teachers/{teacherId}` must pass `isValidTeacher(incoming(), teacherId)` enforcing exact `hasAll` and `hasOnly` keys, string length limits, bounded `certificates` array (`<= 15`), immutable `id`, `updatedBy == request.auth.uid`, and `updatedAt == request.time`.
3. **Admin Delegation Isolation**: Only the bootstrapped verified administrator (`elyorbe900@gmail.com`) can list, create, or delete `/admins/{adminId}` documents. Non-admin users cannot escalate privileges or read other admins' email addresses.
4. **No Unauthenticated Writes / No PII Exposure**: Teacher records contain only institutional directory fields (name, subject, homeroom class, taught classes, room, education, bio, certificates). Personal contact info is never stored in public documents.
5. **Teacher Self-Service Account Isolation**: Verified administrators or pre-mapped teacher credentials (`teacherIdForAuthEmail(request.auth.token.email) == teacherId`) may create a `/teacherAccounts/{uid}` link restricted strictly to the teacher's own UID and assigned `teacherId` (with no plaintext passwords ever persisted). A signed-in teacher may read only their own `/teacherAccounts/{request.auth.uid}` record and initialize or update only their assigned `/teachers/{teacherId}` profile fields (`photoUrl`, `about`, `education`, `q`, `classes`, `room`, `certificates`, `subj`, `grp`, `exp`, `cat`, `ini`), while `id`, `order`, `name`, and `home` remain locked to administrator control.

## Dirty Dozen Adversarial Payloads (All Rejected with PERMISSION_DENIED)
1. Unauthenticated `create` on `/teachers/t-103` -> Rejected (`isSignedIn()` false).
2. Signed-in non-admin user `update` on `/teachers/t-001` changing `home` to `"5-A"` -> Rejected (`isAdmin()` false and `home` is immutable for teachers).
3. Spoofed admin token (`email == "elyorbe900@gmail.com"`, `email_verified == false`) writing `/teachers/t-001` -> Rejected (`isVerified()` false).
4. Shadow/ghost field injection (`{ ...validTeacher, isVerified: true }`) -> Rejected (`hasOnly` check in `isValidTeacher`).
5. Oversized ID poisoning (`/teachers/` + 200-char ID or invalid chars `$bad`) -> Rejected (`isValidId` regex/length).
6. Oversized bio/name poisoning (`about` > 2000 chars or `name` > 140 chars) -> Rejected (`.size()` check).
7. Certificate overflow (`certificates` length 16) or invalid certificate shape (`certificates[0]` missing `title` or oversized `url` > 45000 chars) -> Rejected (`isValidCertificate` and `.size() <= 15`).
8. Timestamp spoofing (`updatedAt` set to client date instead of `request.time`) -> Rejected (`data.updatedAt == request.time`).
9. Identity spoofing (`updatedBy` set to another UID) -> Rejected (`data.updatedBy == request.auth.uid`).
10. Immutable `id` mutation on `update` (`incoming().id != existing().id`) -> Rejected.
11. Self-promotion by regular user creating `/admins/{ownUid}` -> Rejected (`isBootstrappedAdmin()` false).
12. Regular user listing `/admins` or reading `/admins/{otherUid}` -> Rejected (`allow list: if isBootstrappedAdmin()`, `allow get` checks `uid == adminId || isBootstrappedAdmin()`).
13. Unauthenticated or non-admin/non-teacher write to `/schedules/5-A`, or shadow field injection / oversized `days` array (`size > 8`) / spoofed `updatedAt` -> Rejected (`canEditSchedules()`, `isValidSchedule()`, `request.time`).
14. Unauthenticated or non-admin `get`/`list`/`update`/`delete` on `/admissions/{admissionId}` -> Rejected (`isAdmin()` / `isBootstrappedAdmin()` isolation protects applicant PII such as phone numbers).
15. Visitor creating `/admissions/{id}` with `status: "accepted"`, shadow fields, invalid grade `"99"`, or client-forged `createdAt` -> Rejected (`status == 'new'`, `createdAt == request.time`, `isValidAdmission()`).
16. Unauthenticated or non-admin `create`/`update`/`delete` on `/news/{newsId}`, invalid category, shadow field injection, or client-forged `createdAt`/`createdBy` -> Rejected (`isAdmin()`, `isValidNews()`, `request.time`).
17. Oversized or non-string `photoUrl` (> 45000 chars or boolean/map) on `/teachers/{teacherId}` -> Rejected (`isValidTeacher()` type and `.size() <= 45000` check).
18. Signed-in teacher A attempting to update teacher B (`/teachers/t-002`) or delete their own teacher document -> Rejected (`isTeacherOwner('t-002')` false; `delete` requires `isAdmin()`).
19. Signed-in teacher writing `/teacherAccounts/{uid}` to link themselves to another `teacherId` or another `uid`, or listing `/teacherAccounts` -> Rejected (`teacherIdForAuthEmail` and `request.auth.uid == accountId` enforce 1:1 ownership; `list`/`update`/`delete` require `isAdmin()`).

