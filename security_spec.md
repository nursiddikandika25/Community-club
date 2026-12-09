# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Role Integrity**: No user may self-assign `role: 'admin'` or `role: 'instructor'` on `/users/{userId}` creation or update. Regular user registration strictly locks `role == 'member'`. Only a verified Admin (`nursiddikandika@gmail.com` with `email_verified == true` or doc in `/admins/{uid}`) may promote a user to `'instructor'` or `'admin'`.
2. **PII Isolation**: Email, phone number, and emergency contact live strictly inside `/users/{userId}/private/contact`, readable and writable only by `isOwner(userId)` or `isAdmin()`. `/instructors/{instructorId}` and `/reviews/{reviewId}` contain zero email/phone PII.
3. **Referential & Deterministic Booking Integrity**: Every booking at `/bookings/{bookingId}` MUST use deterministic ID `${classId}_${uid}` (for regular user bookings), reference an existing `/classes/{classId}` document, enforce `incoming().userId == request.auth.uid`, and start with `attendanceStatus == 'registered'` and `hasReviewed == false`.
4. **Action-Based Update Isolation & Terminal Locking**: Bookings whose `attendanceStatus` is `'cancelled'` cannot be modified by non-admins. Payments whose `status` is `'paid'` or `'refunded'` cannot be reverted by non-admins.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on client writes must strictly equal `request.time`.
6. **Review Authenticity**: A member can only create a review at `/reviews/{bookingId}` if the corresponding `/bookings/{bookingId}` exists and belongs to `request.auth.uid`.
7. **Scoped List Queries**: Collection list queries on `/bookings`, `/payments`, `/notifications`, `/instructorRequests`, and `/users` explicitly enforce `resource.data` ownership (`userId == request.auth.uid` or `instructorUid == request.auth.uid`) or `isAdmin()`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Privilege Escalation on Signup**: Member attempts `POST /users/{uid}` with `role: "admin"` -> **DENIED**.
2. **Self-Promotion to Instructor**: Member attempts `PATCH /users/{uid}` with `role: "instructor"` -> **DENIED**.
3. **Credit Forgery**: Member attempts `PATCH /users/{uid}` with `remainingCredits: 999` -> **DENIED**.
4. **Ghost / Shadow Field Injection**: Member attempts `POST /bookings/{id}` with extra field `isFreeOverride: true` -> **DENIED**.
5. **Unverified Email Spoofing**: Attacker with `email: "nursiddikandika@gmail.com"` and `email_verified: false` attempts admin read/write -> **DENIED**.
6. **PII Scraping**: User A attempts `GET /users/{userB}/private/contact` -> **DENIED**.
7. **ID Poisoning**: User submits a 1,500-character document ID on `/bookings/{hugeId}` -> **DENIED**.
8. **Booking Spoofing**: User A attempts `POST /bookings/{classId}_{userB}` with `userId: userB` -> **DENIED**.
9. **State Shortcutting / Free Payment**: Member attempts `POST /payments/{id}` with `status: "paid"`? Note: digital payment confirmation flow updates `pending -> paid` via interactive checkout; bypassing `bookingId` ownership or mutating `amountIdr` during payment update -> **DENIED**.
10. **Fake Timestamp Injection**: User creates a booking with backdated `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> **DENIED**.
11. **Unscoped List Query Scraping**: Member attempts `LIST /payments` without `where('userId', '==', uid)` -> **DENIED**.
12. **Fake Review Without Booking**: User A attempts `POST /reviews/fake_booking` for an instructor without an owned booking -> **DENIED**.
