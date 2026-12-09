import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'member' | 'instructor' | 'admin';

export type MembershipTier = 'Reguler' | 'Pro Atlet' | 'Elite Club';

export type MembershipStatus = 'active' | 'inactive';

export type SportDiscipline =
  | 'Pilates & Core'
  | 'Muay Thai & Boxing'
  | 'Tennis & Padel'
  | 'Renang & Akuatik'
  | 'Strength & Conditioning';

export type ClassLevel = 'Semua Level' | 'Pemula' | 'Menengah' | 'Lanjutan';

export type ClassStatus = 'open' | 'full' | 'completed' | 'cancelled';

export type PaymentMethod =
  | 'QRIS'
  | 'VA BCA'
  | 'VA Mandiri'
  | 'GoPay'
  | 'OVO'
  | 'Kredit Member';

export type PaymentStatus = 'pending' | 'paid' | 'refunded';

export type LedgerPaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type AttendanceStatus = 'registered' | 'attended' | 'absent' | 'cancelled';

export type NotificationCategory = 'reminder' | 'payment' | 'class_update' | 'system';

export type IntensityLevel = 'Ringan' | 'Sedang' | 'Tinggi' | 'Maksimal';

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  MONTH_KEY_PATTERN: /^[0-9]{4}-[0-9]{2}$/,
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 160,
  PHONE_MAX: 32,
  EMERGENCY_CONTACT_MAX: 120,
  HEADLINE_MAX: 140,
  CERTIFICATION_MAX: 140,
  BIO_MAX: 800,
  CLASS_TITLE_MAX: 120,
  CLASS_DESC_MAX: 600,
  LOCATION_MAX: 100,
  COMMENT_MAX: 600,
  NOTIF_TITLE_MAX: 120,
  NOTIF_MSG_MAX: 400,
  MILESTONE_MAX: 140,
  COACH_NOTES_MAX: 600,
  NEXT_FOCUS_MAX: 160,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  membershipTier: MembershipTier;
  membershipStatus: MembershipStatus;
  remainingCredits: number;
  membershipExpiresAt?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserPrivateContact {
  uid: string;
  email: string;
  phone?: string;
  emergencyContact?: string;
  updatedAt: Timestamp;
}

export interface InstructorProfile {
  id: string;
  uid?: string;
  name: string;
  discipline: SportDiscipline;
  headline: string;
  certification: string;
  experienceYears: number;
  bio: string;
  ratingAvg: number;
  ratingCount: number;
  isActive: boolean;
  imageKey: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface InstructorRequest {
  uid: string;
  fullName: string;
  discipline: SportDiscipline;
  certification: string;
  experienceYears: number;
  bio: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SportClass {
  id: string;
  title: string;
  discipline: SportDiscipline;
  instructorId: string;
  instructorUid?: string;
  instructorName: string;
  level: ClassLevel;
  startTime: string;
  durationMinutes: number;
  locationRoom: string;
  capacity: number;
  enrolledCount: number;
  priceIdr: number;
  creditCost: number;
  status: ClassStatus;
  description: string;
  imageKey: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ClassBooking {
  id: string;
  classId: string;
  classTitle: string;
  discipline: string;
  classStartTime: string;
  instructorId: string;
  instructorUid?: string;
  instructorName: string;
  userId: string;
  memberName: string;
  amountIdr: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  invoiceCode: string;
  attendanceStatus: AttendanceStatus;
  hasReviewed: boolean;
  monthKey: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DigitalPayment {
  id: string;
  invoiceCode: string;
  userId: string;
  memberName: string;
  type: 'class_booking' | 'membership_topup';
  referenceId: string;
  description: string;
  amountIdr: number;
  method: PaymentMethod;
  status: LedgerPaymentStatus;
  monthKey: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface InstructorReview {
  id: string;
  bookingId: string;
  classId: string;
  classTitle: string;
  instructorId: string;
  instructorName: string;
  userId: string;
  memberName: string;
  rating: number;
  comment: string;
  createdAt: Timestamp;
}

export interface ReminderNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  classId?: string;
  scheduledFor?: string;
  isRead: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TrainingProgressReport {
  id: string;
  bookingId: string;
  classId: string;
  classTitle: string;
  discipline: SportDiscipline;
  sessionDate: string;
  userId: string;
  memberName: string;
  instructorId: string;
  instructorUid?: string;
  instructorName: string;
  techniqueScore: number;
  staminaScore: number;
  consistencyScore: number;
  overallScore: number;
  intensityLevel: IntensityLevel;
  caloriesEstimate: number;
  milestoneAchieved: string;
  coachNotes: string;
  nextFocus: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
