/**
 * Security TDD Specification Tests for Kinetika Sports Training Platform
 * Verifies the "Dirty Dozen" attack payloads against firestore.rules.
 */
export const dirtyDozenSecurityCases = [
  {
    id: 1,
    name: 'Privilege Escalation on Signup',
    path: '/users/attacker_uid',
    operation: 'create',
    payload: { uid: 'attacker_uid', role: 'admin', membershipTier: 'Reguler', membershipStatus: 'active', remainingCredits: 2 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().role == 'member'"
  },
  {
    id: 2,
    name: 'Self-Promotion to Instructor',
    path: '/users/member_uid',
    operation: 'update',
    payload: { role: 'instructor' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().role == existing().role'
  },
  {
    id: 3,
    name: 'Credit Forgery',
    path: '/users/member_uid',
    operation: 'update',
    payload: { remainingCredits: 999 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().remainingCredits < existing().remainingCredits'
  },
  {
    id: 4,
    name: 'Ghost / Shadow Field Injection',
    path: '/bookings/class1_member1',
    operation: 'create',
    payload: { isFreeOverride: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.keys().hasOnly(...)'
  },
  {
    id: 5,
    name: 'Unverified Email Spoofing',
    path: '/users/other_uid',
    operation: 'get',
    auth: { email: 'nursiddikandika@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isEmailVerified()'
  },
  {
    id: 6,
    name: 'PII Scraping',
    path: '/users/victim_uid/private/contact',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) || isAdmin()'
  },
  {
    id: 7,
    name: 'ID Poisoning',
    path: `/bookings/${'a'.repeat(500)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(bookingId)'
  },
  {
    id: 8,
    name: 'Booking Spoofing',
    path: '/bookings/class1_victim',
    operation: 'create',
    payload: { userId: 'victim_uid' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().userId == request.auth.uid'
  },
  {
    id: 9,
    name: 'Payment Amount Tampering',
    path: '/payments/pay_1',
    operation: 'update',
    payload: { status: 'paid', amountIdr: 1 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().amountIdr == existing().amountIdr && affectedKeys().hasOnly(["status", "method", "updatedAt"])'
  },
  {
    id: 10,
    name: 'Fake Backdated Timestamp Injection',
    path: '/bookings/class1_member1',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time'
  },
  {
    id: 11,
    name: 'Unscoped List Query Scraping',
    path: '/payments',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() || existing().userId == request.auth.uid'
  },
  {
    id: 12,
    name: 'Fake Review Without Owned Booking',
    path: '/reviews/nonexistent_booking',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'exists(/databases/$(database)/documents/bookings/$(incoming().bookingId))'
  }
];
