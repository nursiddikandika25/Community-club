/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  BLUEPRINT_LIMITS,
  type ClassBooking,
  type DigitalPayment,
  type InstructorProfile,
  type InstructorRequest,
  type InstructorReview,
  type MembershipTier,
  type ReminderNotification,
  type SportClass,
  type TrainingProgressReport,
  type UserPrivateContact,
  type UserProfile,
  type UserRole,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicPortal } from './components/PublicPortal';
import { AuthModal } from './components/AuthModal';
import { BookingPaymentModal } from './components/BookingPaymentModal';
import { TopupModal } from './components/TopupModal';
import { ReviewModal } from './components/ReviewModal';
import { MemberDashboard } from './components/MemberDashboard';
import { InstructorDashboard } from './components/InstructorDashboard';
import { AdminDashboard } from './components/AdminDashboard';

function SportsPlatformApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<UserPrivateContact | null>(null);

  // View state: public catalog vs authenticated dashboard
  const [viewMode, setViewMode] = useState<'public' | 'dashboard'>('public');
  const [adminViewRole, setAdminViewRole] = useState<UserRole>('admin');

  // Public catalog data
  const [instructors, setInstructors] = useState<InstructorProfile[]>([]);
  const [classes, setClasses] = useState<SportClass[]>([]);
  const [reviews, setReviews] = useState<InstructorReview[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);

  // Scoped user/role data
  const [bookings, setBookings] = useState<ClassBooking[]>([]);
  const [payments, setPayments] = useState<DigitalPayment[]>([]);
  const [notifications, setNotifications] = useState<ReminderNotification[]>([]);
  const [progressReports, setProgressReports] = useState<TrainingProgressReport[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [instructorRequests, setInstructorRequests] = useState<InstructorRequest[]>([]);
  const [myInstructorRequest, setMyInstructorRequest] =
    useState<InstructorRequest | null>(null);

  // Modals & toast
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [classToBook, setClassToBook] = useState<SportClass | null>(null);
  const [topupTier, setTopupTier] = useState<MembershipTier | null>(null);
  const [bookingToReview, setBookingToReview] = useState<ClassBooking | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // 1. Public Catalog Listeners (zero PII)
  useEffect(() => {
    const unsubInstructors = onSnapshot(
      query(collection(db, 'instructors'), limit(30)),
      (snap) => {
        setInstructors(snap.docs.map((d) => d.data() as InstructorProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'instructors')
    );

    const unsubClasses = onSnapshot(
      query(collection(db, 'classes'), limit(50)),
      (snap) => {
        setClasses(snap.docs.map((d) => d.data() as SportClass));
        setLoadingPublic(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'classes')
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), limit(40)),
      (snap) => {
        setReviews(snap.docs.map((d) => d.data() as InstructorReview));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    return () => {
      unsubInstructors();
      unsubClasses();
      unsubReviews();
    };
  }, []);

  // 2. Auth Gate & User Profile Provisioning
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setPrivateContact(null);
        setBookings([]);
        setPayments([]);
        setNotifications([]);
        setProgressReports([]);
        setAllUsers([]);
        setInstructorRequests([]);
        setMyInstructorRequest(null);
        setViewMode('public');
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        const isBootstrappedAdmin =
          user.email === ADMIN_EMAIL && user.emailVerified === true;

        if (!snap.exists()) {
          const safeName = (
            user.displayName ||
            user.email?.split('@')[0] ||
            'Peserta Kinetika'
          )
            .trim()
            .slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);

          await setDoc(userRef, {
            uid: user.uid,
            displayName: safeName,
            role: isBootstrappedAdmin ? 'admin' : 'member',
            membershipTier: 'Reguler',
            membershipStatus: 'active',
            remainingCredits: 2,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'users', user.uid, 'private', 'contact'), {
            uid: user.uid,
            email: (user.email || 'user@kinetika.id').slice(0, BLUEPRINT_LIMITS.EMAIL_MAX),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubAuth;
  }, []);

  // 3. Live Profile & Private Contact Listener
  const uid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setUserProfile(data);
          setViewMode('dashboard');
          if (data.role !== 'admin') {
            setAdminViewRole(data.role);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubContact = onSnapshot(
      doc(db, 'users', uid, 'private', 'contact'),
      (snap) => {
        if (snap.exists()) {
          setPrivateContact(snap.data() as UserPrivateContact);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/contact`)
    );

    return () => {
      unsubUser();
      unsubContact();
    };
  }, [authReady, uid]);

  // 4. Role-Scoped Collections (Bookings, Payments, Notifications, Admin tables)
  const activeRole = userProfile?.role;
  useEffect(() => {
    if (!authReady || !uid || !activeRole) return;

    const bookingsQuery =
      activeRole === 'admin'
        ? query(collection(db, 'bookings'), limit(200))
        : activeRole === 'instructor'
          ? query(
              collection(db, 'bookings'),
              where('instructorUid', '==', uid),
              limit(100)
            )
          : query(collection(db, 'bookings'), where('userId', '==', uid), limit(60));

    const unsubBookings = onSnapshot(
      bookingsQuery,
      (snap) => setBookings(snap.docs.map((d) => d.data() as ClassBooking)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
    );

    const paymentsQuery =
      activeRole === 'admin'
        ? query(collection(db, 'payments'), limit(200))
        : query(collection(db, 'payments'), where('userId', '==', uid), limit(60));

    const unsubPayments = onSnapshot(
      paymentsQuery,
      (snap) => setPayments(snap.docs.map((d) => d.data() as DigitalPayment)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('userId', '==', uid), limit(40)),
      (snap) => setNotifications(snap.docs.map((d) => d.data() as ReminderNotification)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const reportsQuery =
      activeRole === 'admin'
        ? query(collection(db, 'progressReports'), limit(200))
        : activeRole === 'instructor'
          ? query(
              collection(db, 'progressReports'),
              where('instructorUid', '==', uid),
              limit(100)
            )
          : query(
              collection(db, 'progressReports'),
              where('userId', '==', uid),
              limit(60)
            );

    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) =>
        setProgressReports(snap.docs.map((d) => d.data() as TrainingProgressReport)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'progressReports')
    );

    let unsubUsers = () => {};
    let unsubReq = () => {};

    if (activeRole === 'admin') {
      unsubUsers = onSnapshot(
        query(collection(db, 'users'), limit(100)),
        (snap) => setAllUsers(snap.docs.map((d) => d.data() as UserProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      );

      unsubReq = onSnapshot(
        query(collection(db, 'instructorRequests'), limit(40)),
        (snap) =>
          setInstructorRequests(snap.docs.map((d) => d.data() as InstructorRequest)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'instructorRequests')
      );
    } else {
      unsubReq = onSnapshot(
        doc(db, 'instructorRequests', uid),
        (snap) => {
          setMyInstructorRequest(
            snap.exists() ? (snap.data() as InstructorRequest) : null
          );
        },
        (err) =>
          handleFirestoreError(err, OperationType.GET, `instructorRequests/${uid}`)
      );
    }

    return () => {
      unsubBookings();
      unsubPayments();
      unsubNotifs();
      unsubReports();
      unsubUsers();
      unsubReq();
    };
  }, [authReady, uid, activeRole]);

  const handleGoogleLogin = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setViewMode('public');
    showToast('Anda telah keluar dari akun.');
  };

  const handleSelectClassToBook = (cls: SportClass) => {
    if (!userProfile) {
      setAuthModalOpen(true);
      return;
    }
    setClassToBook(cls);
  };

  const handleSelectPackage = (tier: MembershipTier) => {
    if (!userProfile) {
      setAuthModalOpen(true);
      return;
    }
    if (tier === 'Reguler') {
      setViewMode('dashboard');
      return;
    }
    setTopupTier(tier);
  };

  const alreadyBookedClassIds = useMemo(() => {
    return new Set(
      bookings
        .filter((b) => b.userId === uid && b.attendanceStatus !== 'cancelled')
        .map((b) => b.classId)
    );
  }, [bookings, uid]);

  const effectiveDashboardRole: UserRole =
    userProfile?.role === 'admin' ? adminViewRole : userProfile?.role || 'member';

  const adminRoleSwitcher =
    userProfile?.role === 'admin' ? (
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
        {(
          [
            { role: 'admin', label: 'Admin' },
            { role: 'instructor', label: 'Instruktur' },
            { role: 'member', label: 'Peserta' },
          ] as { role: UserRole; label: string }[]
        ).map((item) => (
          <button
            key={item.role}
            type="button"
            onClick={() => setAdminViewRole(item.role)}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              adminViewRole === item.role
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    ) : undefined;

  return (
    <>
      {viewMode === 'dashboard' && userProfile ? (
        effectiveDashboardRole === 'admin' ? (
          <AdminDashboard
            userProfile={userProfile}
            users={allUsers}
            instructors={instructors}
            instructorRequests={instructorRequests}
            classes={classes}
            bookings={bookings}
            payments={payments}
            onBackToCatalog={() => setViewMode('public')}
            onSignOut={handleSignOut}
            onToast={showToast}
            roleSwitcher={adminRoleSwitcher}
          />
        ) : effectiveDashboardRole === 'instructor' ? (
          <InstructorDashboard
            userProfile={userProfile}
            instructors={instructors}
            classes={classes}
            bookings={bookings}
            progressReports={progressReports}
            reviews={reviews}
            onBackToCatalog={() => setViewMode('public')}
            onSignOut={handleSignOut}
            onToast={showToast}
            roleSwitcher={adminRoleSwitcher}
          />
        ) : (
          <MemberDashboard
            userProfile={userProfile}
            privateContact={privateContact}
            classes={classes}
            instructors={instructors}
            bookings={bookings.filter((b) => b.userId === userProfile.uid)}
            payments={payments.filter((p) => p.userId === userProfile.uid)}
            notifications={notifications}
            progressReports={progressReports.filter(
              (r) => r.userId === userProfile.uid
            )}
            myInstructorRequest={myInstructorRequest}
            onSelectClassToBook={handleSelectClassToBook}
            onOpenTopup={(tier) => setTopupTier(tier)}
            onOpenReview={(bk) => setBookingToReview(bk)}
            onBackToCatalog={() => setViewMode('public')}
            onSignOut={handleSignOut}
            onToast={showToast}
            roleSwitcher={adminRoleSwitcher}
          />
        )
      ) : (
        <PublicPortal
          classes={classes}
          instructors={instructors}
          reviews={reviews}
          loadingData={loadingPublic}
          userProfile={userProfile}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenDashboard={() => setViewMode('dashboard')}
          onSelectClassToBook={handleSelectClassToBook}
          onSelectPackage={handleSelectPackage}
        />
      )}

      {/* Modals */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onGoogleLogin={handleGoogleLogin}
      />

      <BookingPaymentModal
        sportClass={classToBook}
        userProfile={userProfile}
        alreadyBooked={classToBook ? alreadyBookedClassIds.has(classToBook.id) : false}
        onClose={() => setClassToBook(null)}
        onSuccess={showToast}
      />

      <TopupModal
        isOpen={topupTier !== null}
        initialTier={topupTier || 'Pro Atlet'}
        userProfile={userProfile}
        onClose={() => setTopupTier(null)}
        onSuccess={showToast}
      />

      <ReviewModal
        booking={bookingToReview}
        instructor={instructors.find((i) => i.id === bookingToReview?.instructorId)}
        onClose={() => setBookingToReview(null)}
        onSuccess={showToast}
      />

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg border border-slate-700"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SportsPlatformApp />
    </ErrorBoundary>
  );
}
