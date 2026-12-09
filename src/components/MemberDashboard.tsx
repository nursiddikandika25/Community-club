import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Award,
  Bell,
  Calendar,
  Clock,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  MapPin,
  PlusCircle,
  Sparkles,
  Star,
  User,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  type ClassBooking,
  type DigitalPayment,
  type InstructorProfile,
  type InstructorRequest,
  type MembershipTier,
  type ReminderNotification,
  type SportClass,
  type SportDiscipline,
  type TrainingProgressReport,
  type UserPrivateContact,
  type UserProfile,
} from '../types';
import { DISCIPLINE_LIST } from '../constants/sportsData';
import {
  formatDateTimeId,
  formatIdr,
  getReminderWindowLabel,
  sanitizeId,
} from '../utils/formatters';
import { NotificationCenter } from './NotificationCenter';
import { MemberVirtualReport } from './MemberVirtualReport';

interface MemberDashboardProps {
  userProfile: UserProfile;
  privateContact: UserPrivateContact | null;
  classes: SportClass[];
  instructors: InstructorProfile[];
  bookings: ClassBooking[];
  payments: DigitalPayment[];
  notifications: ReminderNotification[];
  progressReports: TrainingProgressReport[];
  myInstructorRequest: InstructorRequest | null;
  onSelectClassToBook: (cls: SportClass) => void;
  onOpenTopup: (tier: MembershipTier) => void;
  onOpenReview: (booking: ClassBooking) => void;
  onBackToCatalog: () => void;
  onSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
  roleSwitcher?: React.ReactNode;
}

type MemberTab = 'overview' | 'reports' | 'catalog' | 'payments' | 'notifications' | 'profile';

export const MemberDashboard: React.FC<MemberDashboardProps> = ({
  userProfile,
  privateContact,
  classes,
  bookings,
  payments,
  notifications,
  progressReports,
  myInstructorRequest,
  onSelectClassToBook,
  onOpenTopup,
  onOpenReview,
  onBackToCatalog,
  onSignOut,
  onToast,
  roleSwitcher,
}) => {
  const [activeTab, setActiveTab] = useState<MemberTab>('overview');
  const [disciplineFilter, setDisciplineFilter] = useState<'Semua' | SportDiscipline>('Semua');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [displayNameInput, setDisplayNameInput] = useState(userProfile.displayName);
  const [phoneInput, setPhoneInput] = useState(privateContact?.phone || '');
  const [emergencyInput, setEmergencyInput] = useState(
    privateContact?.emergencyContact || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [reqDiscipline, setReqDiscipline] = useState<SportDiscipline>('Pilates & Core');
  const [reqCert, setReqCert] = useState('');
  const [reqExp, setReqExp] = useState(3);
  const [reqBio, setReqBio] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  const classById = useMemo(() => {
    const map = new Map<string, SportClass>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const activeBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.attendanceStatus !== 'cancelled')
        .sort(
          (a, b) =>
            new Date(a.classStartTime).getTime() - new Date(b.classStartTime).getTime()
        ),
    [bookings]
  );

  const nextUpcomingBooking = useMemo(() => {
    const now = Date.now();
    return (
      activeBookings.find((b) => new Date(b.classStartTime).getTime() >= now) ||
      activeBookings[activeBookings.length - 1] ||
      null
    );
  }, [activeBookings]);

  const latestReport = useMemo(() => {
    if (progressReports.length === 0) return null;
    return [...progressReports].sort(
      (a, b) => new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime()
    )[0];
  }, [progressReports]);

  const pendingBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.paymentStatus === 'pending' && b.attendanceStatus !== 'cancelled'
      ),
    [bookings]
  );

  const pendingPaymentsCount = pendingBookings.length;
  const pendingAmountTotal = pendingBookings.reduce((sum, b) => sum + b.amountIdr, 0);

  const filteredCatalog = useMemo(() => {
    return classes
      .filter((c) => c.status !== 'cancelled')
      .filter((c) =>
        disciplineFilter === 'Semua' ? true : c.discipline === disciplineFilter
      )
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [classes, disciplineFilter]);

  const handlePayPendingBooking = async (booking: ClassBooking) => {
    setBusyId(booking.id);
    const matchedPayment = payments.find(
      (p) => p.referenceId === booking.id && p.status === 'pending'
    );
    const notifId = sanitizeId(`notif_paid_${userProfile.uid}_${Date.now()}`);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', booking.id), {
        paymentStatus: 'paid',
        paymentMethod: booking.paymentMethod === 'Kredit Member' ? 'QRIS' : booking.paymentMethod,
        updatedAt: serverTimestamp(),
      });
      if (matchedPayment) {
        batch.update(doc(db, 'payments', matchedPayment.id), {
          status: 'paid',
          method: matchedPayment.method,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: userProfile.uid,
        title: `Pembayaran Lunas (${booking.invoiceCode})`,
        message: `Tagihan ${formatIdr(booking.amountIdr)} untuk kelas ${booking.classTitle} telah terkonfirmasi lunas.`,
        category: 'payment',
        classId: booking.classId,
        isRead: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      onToast(`Invoice ${booking.invoiceCode} berhasil dibayar lunas.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelBooking = async (booking: ClassBooking) => {
    setBusyId(booking.id);
    const targetClass = classes.find((c) => c.id === booking.classId);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', booking.id), {
        attendanceStatus: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      if (targetClass && targetClass.enrolledCount > 0) {
        batch.update(doc(db, 'classes', targetClass.id), {
          enrolledCount: targetClass.enrolledCount - 1,
          status: 'open',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onToast(`Pendaftaran kelas ${booking.classTitle} telah dibatalkan.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = displayNameInput.trim().slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
    if (!safeName) return;

    setSavingProfile(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', userProfile.uid), {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', userProfile.uid, 'private', 'contact'), {
        uid: userProfile.uid,
        email: privateContact?.email || '',
        phone: phoneInput.trim().slice(0, BLUEPRINT_LIMITS.PHONE_MAX),
        emergencyContact: emergencyInput
          .trim()
          .slice(0, BLUEPRINT_LIMITS.EMERGENCY_CONTACT_MAX),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      onToast('Profil dan kontak pribadi berhasil diperbarui.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userProfile.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleApplyInstructor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reqCert.trim().length < 2 || reqBio.trim().length < 10) {
      onToast('Lengkapi sertifikasi dan bio minimal 10 karakter.');
      return;
    }
    setSubmittingReq(true);
    try {
      await setDoc(doc(db, 'instructorRequests', userProfile.uid), {
        uid: userProfile.uid,
        fullName: userProfile.displayName,
        discipline: reqDiscipline,
        certification: reqCert.trim().slice(0, BLUEPRINT_LIMITS.CERTIFICATION_MAX),
        experienceYears: Number(reqExp) || 1,
        bio: reqBio.trim().slice(0, BLUEPRINT_LIMITS.BIO_MAX),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onToast('Pengajuan akun instruktur berhasil dikirim ke Admin.');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `instructorRequests/${userProfile.uid}`
      );
    } finally {
      setSubmittingReq(false);
    }
  };

  const navItems: {
    id: MemberTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }[] = [
    { id: 'overview', label: 'Jadwal Saya', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'reports',
      label: 'Report Virtual',
      count: progressReports.length > 0 ? progressReports.length : undefined,
      icon: <Activity className="w-4 h-4" />,
    },
    { id: 'catalog', label: 'Daftar Kelas', icon: <PlusCircle className="w-4 h-4" /> },
    { id: 'payments', label: 'Pembayaran', icon: <CreditCard className="w-4 h-4" /> },
    {
      id: 'notifications',
      label: 'Pengingat Jadwal',
      count: unreadNotifCount > 0 ? unreadNotifCount : undefined,
      icon: <Bell className="w-4 h-4" />,
    },
    { id: 'profile', label: 'Profil Member', icon: <User className="w-4 h-4" /> },
  ];

  const tabTitles: Record<MemberTab, string> = {
    overview: 'Ringkasan & Jadwal Saya',
    reports: 'Report Virtual Perkembangan Latihan',
    catalog: 'Pilih & Daftar Kelas Online',
    payments: 'Riwayat Pembayaran Digital',
    notifications: 'Pengingat Jadwal & Notifikasi',
    profile: 'Profil & Keanggotaan',
  };

  const nextClassDetail = nextUpcomingBooking
    ? classById.get(nextUpcomingBooking.classId)
    : undefined;

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-68 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
            <span className="text-lg font-bold tracking-tight font-display text-slate-900">
              Kinetika
            </span>
            <span className="text-xs font-semibold text-[#0369A1]">Portal Peserta</span>
          </div>

          <div className="hidden lg:block px-4 pt-4">
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
              <p className="text-xs text-slate-500 font-medium">Akun Peserta</p>
              <p className="text-sm font-bold text-slate-900 truncate font-display">
                {userProfile.displayName}
              </p>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/80">
                <span className="font-semibold text-[#0369A1]">
                  {userProfile.membershipTier}
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {userProfile.remainingCredits} kredit
                </span>
              </div>
            </div>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`text-xs font-mono font-bold tabular-nums ${
                      activeTab === item.id ? 'text-sky-300' : 'text-[#0369A1]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-slate-200 space-y-2">
          <button
            type="button"
            onClick={onBackToCatalog}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <span>Lihat Beranda Publik</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4">
          <div className="text-sm text-slate-500 truncate">
            <span>Dashboard Peserta</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-slate-900">{tabTitles[activeTab]}</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {roleSwitcher}
            <button
              type="button"
              onClick={onBackToCatalog}
              className="lg:hidden px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => onOpenTopup('Pro Atlet')}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Top Up Kredit
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Keluar Akun"
              className="lg:hidden p-2 text-red-700 border border-slate-200 rounded-lg hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="p-6 max-w-[1200px] w-full mx-auto space-y-6">
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Paket Membership</span>
                    <Award className="w-4 h-4 text-[#0369A1]" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-display">
                    {userProfile.membershipTier}
                  </p>
                  <p className="text-xs text-emerald-700 font-medium">
                    Status {userProfile.membershipStatus === 'active' ? 'Aktif' : 'Nonaktif'}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Sisa Kredit Sesi</span>
                    <Sparkles className="w-4 h-4 text-[#0369A1]" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                    {userProfile.remainingCredits} Kredit
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenTopup('Pro Atlet')}
                    className="text-left text-xs font-semibold text-[#0369A1] hover:underline cursor-pointer"
                  >
                    Tambah kuota kredit
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Kelas Terdaftar</span>
                    <Calendar className="w-4 h-4 text-slate-600" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                    {activeBookings.length} Sesi
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {progressReports.length} evaluasi report virtual
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Tagihan Tertunda</span>
                    <CreditCard
                      className={`w-4 h-4 ${
                        pendingPaymentsCount > 0 ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                    />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                    {pendingPaymentsCount} Invoice
                  </p>
                  <p
                    className={`text-xs font-medium tabular-nums ${
                      pendingPaymentsCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {pendingPaymentsCount > 0
                      ? `Total ${formatIdr(pendingAmountTotal)}`
                      : 'Semua pembayaran lunas'}
                  </p>
                </div>
              </div>

              {pendingPaymentsCount > 0 && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        Ada {pendingPaymentsCount} tagihan kelas yang menunggu konfirmasi
                        ({formatIdr(pendingAmountTotal)})
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Selesaikan pembayaran digital untuk mengunci slot latihan Anda.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === pendingBookings[0].id}
                    onClick={() => handlePayPendingBooking(pendingBookings[0])}
                    className="px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Bayar {pendingBookings[0].invoiceCode}
                  </button>
                </div>
              )}

              {/* At-a-Glance Spotlight Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#0369A1]">
                        Sesi Terdekat &amp; Pengingat
                      </span>
                      {unreadNotifCount > 0 && (
                        <span className="text-xs font-semibold text-amber-700 tabular-nums">
                          {unreadNotifCount} pengingat belum dibaca
                        </span>
                      )}
                    </div>

                    {nextUpcomingBooking ? (
                      <div className="space-y-2">
                        <h3 className="text-lg font-bold text-slate-900 font-display">
                          {nextUpcomingBooking.classTitle}
                        </h3>
                        <p className="text-xs text-slate-600">
                          {nextUpcomingBooking.discipline} · Coach{' '}
                          {nextUpcomingBooking.instructorName}
                        </p>
                        <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 tabular-nums">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#0369A1]" />
                            {formatDateTimeId(nextUpcomingBooking.classStartTime)}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                            {nextClassDetail?.locationRoom || 'Studio Kinetika'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">
                        Belum ada jadwal kelas aktif terdekat. Pilih sesi olahraga baru untuk
                        mulai berlatih minggu ini.
                      </p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#0369A1]">
                      {nextUpcomingBooking
                        ? getReminderWindowLabel(nextUpcomingBooking.classStartTime).label
                        : 'Siap menjadwalkan sesi'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveTab(nextUpcomingBooking ? 'notifications' : 'catalog')
                      }
                      className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {nextUpcomingBooking ? 'Buka Pengingat' : 'Cari Jadwal Kelas'}
                    </button>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                        Snapshot Report Virtual Terakhir
                      </span>
                      {latestReport && (
                        <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                          Skor {latestReport.overallScore} / 100
                        </span>
                      )}
                    </div>

                    {latestReport ? (
                      <div className="space-y-2">
                        <h3 className="text-lg font-bold text-slate-900 font-display">
                          {latestReport.classTitle}
                        </h3>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {latestReport.discipline} · Coach {latestReport.instructorName} ·{' '}
                          {latestReport.caloriesEstimate} kkal
                        </p>
                        <div className="pt-2 space-y-1 text-xs">
                          <p className="text-slate-800">
                            <strong className="text-slate-900">Capaian:</strong>{' '}
                            {latestReport.milestoneAchieved}
                          </p>
                          <p className="text-[#0369A1]">
                            <strong>Fokus Berikutnya:</strong> {latestReport.nextFocus}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">
                        Setelah mengikuti sesi latihan, instruktur akan mengisi skor teknik,
                        stamina, konsistensi, serta catatan evaluasi pribadi Anda di sini.
                      </p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 tabular-nums">
                      Total {progressReports.length} report tersedia
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="px-3.5 py-2 text-xs font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Lihat Report Virtual
                    </button>
                  </div>
                </div>
              </div>

              {/* My Bookings Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 font-display">
                      Jadwal Kelas &amp; Riwayat Pendaftaran
                    </h2>
                    <p className="text-xs text-slate-500">
                      Kelola kehadiran, selesaikan pembayaran, lihat report, atau tulis ulasan
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('catalog')}
                    className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Daftar Kelas Baru
                  </button>
                </div>

                {bookings.length === 0 ? (
                  <div className="p-10 text-center">
                    <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-900 mb-1">
                      Belum Ada Kelas Terdaftar
                    </p>
                    <p className="text-xs text-slate-500 mb-4">
                      Pilih sesi olahraga pertama Anda untuk mulai berlatih bersama
                      instruktur spesialis.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
                    >
                      Lihat Jadwal Kelas
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                          <th className="py-3.5 px-5">Kelas &amp; Instruktur</th>
                          <th className="py-3.5 px-4">Jadwal</th>
                          <th className="py-3.5 px-4">Pembayaran</th>
                          <th className="py-3.5 px-4">Kehadiran</th>
                          <th className="py-3.5 px-5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {bookings.map((bk) => {
                          const win = getReminderWindowLabel(bk.classStartTime);
                          const clsInfo = classById.get(bk.classId);
                          const hasReport = progressReports.some(
                            (r) => r.bookingId === bk.id
                          );
                          return (
                            <tr key={bk.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3.5 px-5">
                                <p className="font-semibold text-slate-900">
                                  {bk.classTitle}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {bk.discipline} · Coach {bk.instructorName}
                                  {clsInfo?.locationRoom ? ` · ${clsInfo.locationRoom}` : ''}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                                <p className="font-medium text-slate-800">
                                  {formatDateTimeId(bk.classStartTime)}
                                </p>
                                <p className="text-[#0369A1] mt-0.5">{win.label}</p>
                              </td>
                              <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                                <p className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {bk.amountIdr === 0
                                    ? 'Kredit Member'
                                    : formatIdr(bk.amountIdr)}
                                </p>
                                <p
                                  className={`mt-0.5 ${
                                    bk.paymentStatus === 'paid'
                                      ? 'text-emerald-700 font-medium'
                                      : bk.paymentStatus === 'pending'
                                        ? 'text-amber-700 font-medium'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {bk.paymentStatus === 'paid'
                                    ? `Lunas (${bk.paymentMethod})`
                                    : bk.paymentStatus === 'pending'
                                      ? `Menunggu (${bk.invoiceCode})`
                                      : 'Refund'}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                                {bk.attendanceStatus === 'registered' && (
                                  <span className="text-[#0369A1]">Terdaftar</span>
                                )}
                                {bk.attendanceStatus === 'attended' && (
                                  <span className="text-emerald-700">Hadir</span>
                                )}
                                {bk.attendanceStatus === 'absent' && (
                                  <span className="text-amber-700">Tidak Hadir</span>
                                )}
                                {bk.attendanceStatus === 'cancelled' && (
                                  <span className="text-red-700">Dibatalkan</span>
                                )}
                              </td>
                              <td className="py-3.5 px-5 text-right space-x-2 whitespace-nowrap">
                                {bk.paymentStatus === 'pending' &&
                                  bk.attendanceStatus !== 'cancelled' && (
                                    <button
                                      type="button"
                                      disabled={busyId === bk.id}
                                      onClick={() => handlePayPendingBooking(bk)}
                                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 cursor-pointer"
                                    >
                                      Bayar Lunas
                                    </button>
                                  )}
                                {!bk.hasReviewed &&
                                  bk.attendanceStatus !== 'cancelled' && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenReview(bk)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 cursor-pointer"
                                    >
                                      <Star className="w-3 h-3 text-amber-500" />
                                      <span>Ulas</span>
                                    </button>
                                  )}
                                {hasReport && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('reports')}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-sky-50 border border-sky-200 text-[#0369A1] rounded-md hover:bg-sky-100 cursor-pointer"
                                  >
                                    <Activity className="w-3 h-3" />
                                    <span>Report</span>
                                  </button>
                                )}
                                {bk.attendanceStatus === 'registered' && (
                                  <button
                                    type="button"
                                    disabled={busyId === bk.id}
                                    onClick={() => handleCancelBooking(bk)}
                                    className="px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  >
                                    Batalkan
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'catalog' && (
            <div className="space-y-5">
              <div className="flex items-center gap-1.5 p-1 bg-slate-200/75 rounded-xl overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setDisciplineFilter('Semua')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                    disciplineFilter === 'Semua'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua Cabang
                </button>
                {DISCIPLINE_LIST.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDisciplineFilter(d)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                      disciplineFilter === d
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCatalog.map((cls) => {
                  const slots = Math.max(0, cls.capacity - cls.enrolledCount);
                  const isBooked = bookings.some(
                    (b) => b.classId === cls.id && b.attendanceStatus !== 'cancelled'
                  );
                  return (
                    <div
                      key={cls.id}
                      className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                    >
                      <div>
                        <p className="text-xs font-medium text-[#0369A1] mb-1">
                          {cls.discipline} · {cls.level} ·{' '}
                          <span className="tabular-nums">{cls.durationMinutes} mnt</span>
                        </p>
                        <h3 className="text-base font-bold text-slate-900 font-display mb-1">
                          {cls.title}
                        </h3>
                        <p className="text-xs text-slate-600 mb-2">
                          Coach {cls.instructorName} · {cls.locationRoom}
                        </p>
                        <p className="text-xs font-medium text-slate-700 tabular-nums">
                          {formatDateTimeId(cls.startTime)} ·{' '}
                          <span className={slots <= 3 ? 'text-amber-700' : 'text-emerald-700'}>
                            Tersisa {slots} kursi
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3.5 border-t border-slate-100">
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {formatIdr(cls.priceIdr)}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            / {cls.creditCost} kredit
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={slots === 0 || isBooked}
                          onClick={() => onSelectClassToBook(cls)}
                          className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                        >
                          {isBooked
                            ? 'Sudah Terdaftar'
                            : slots === 0
                              ? 'Penuh'
                              : 'Daftar & Bayar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Riwayat Transaksi Pembayaran Digital
                  </h2>
                  <p className="text-xs text-slate-500">
                    Catatan pembayaran kelas dan aktivasi paket kredit member
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenTopup('Pro Atlet')}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Beli Paket Kredit
                </button>
              </div>

              {payments.length === 0 ? (
                <p className="p-8 text-sm text-slate-600 text-center">
                  Belum ada transaksi pembayaran digital.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                        <th className="py-3.5 px-5">Invoice</th>
                        <th className="py-3.5 px-4">Deskripsi</th>
                        <th className="py-3.5 px-4">Metode</th>
                        <th className="py-3.5 px-4 text-right">Nominal</th>
                        <th className="py-3.5 px-5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {payments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-slate-50/60">
                          <td className="py-3.5 px-5 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {pay.invoiceCode}
                          </td>
                          <td className="py-3.5 px-4 text-slate-900">{pay.description}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {pay.method}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {pay.amountIdr === 0 ? 'Kredit' : formatIdr(pay.amountIdr)}
                          </td>
                          <td className="py-3.5 px-5 text-xs font-semibold whitespace-nowrap">
                            {pay.status === 'paid' && (
                              <span className="text-emerald-700">Lunas</span>
                            )}
                            {pay.status === 'pending' && (
                              <span className="text-amber-700">Menunggu</span>
                            )}
                            {pay.status === 'refunded' && (
                              <span className="text-slate-500">Refund</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'reports' && (
            <MemberVirtualReport
              memberName={userProfile.displayName}
              bookings={bookings}
              classes={classes}
              reports={progressReports}
              onNavigateToCatalog={() => setActiveTab('catalog')}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationCenter
              notifications={notifications}
              upcomingBookings={activeBookings}
              userId={userProfile.uid}
            />
          )}

          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <h2 className="text-base font-bold text-slate-900 font-display">
                  Informasi Akun &amp; Kontak Pribadi
                </h2>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                    value={displayNameInput}
                    onChange={(e) => setDisplayNameInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Terdaftar
                  </label>
                  <input
                    type="email"
                    disabled
                    value={privateContact?.email || '-'}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor WhatsApp / Ponsel
                  </label>
                  <input
                    type="tel"
                    maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="0812..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kontak Darurat
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.EMERGENCY_CONTACT_MAX}
                    value={emergencyInput}
                    onChange={(e) => setEmergencyInput(e.target.value)}
                    placeholder="Nama & nomor keluarga terdekat"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900 font-display">
                  Daftar Menjadi Instruktur Spesialis
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Jika Anda seorang pelatih olahraga bersertifikasi, ajukan aktivasi
                  dashboard instruktur agar dapat membuat jadwal kelas, mencatat presensi,
                  dan mengisi Report Virtual perkembangan peserta.
                </p>

                {myInstructorRequest ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm space-y-1">
                    <p className="font-semibold text-slate-900">
                      Status Pengajuan:{' '}
                      <span className="text-[#0369A1] uppercase">
                        {myInstructorRequest.status === 'pending'
                          ? 'Menunggu Persetujuan Admin'
                          : myInstructorRequest.status === 'approved'
                            ? 'Disetujui'
                            : 'Ditolak'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600">
                      Cabang: {myInstructorRequest.discipline} ·{' '}
                      {myInstructorRequest.certification}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleApplyInstructor} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Bidang Olahraga
                      </label>
                      <select
                        value={reqDiscipline}
                        onChange={(e) =>
                          setReqDiscipline(e.target.value as SportDiscipline)
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {DISCIPLINE_LIST.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Sertifikasi
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={BLUEPRINT_LIMITS.CERTIFICATION_MAX}
                          value={reqCert}
                          onChange={(e) => setReqCert(e.target.value)}
                          placeholder="Contoh: NASM-CPT"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pengalaman (Tahun)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={reqExp}
                          onChange={(e) => setReqExp(Number(e.target.value))}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Ringkasan Pengalaman Melatih
                      </label>
                      <textarea
                        rows={3}
                        required
                        maxLength={BLUEPRINT_LIMITS.BIO_MAX}
                        value={reqBio}
                        onChange={(e) => setReqBio(e.target.value)}
                        placeholder="Jelaskan spesialisasi dan pengalaman melatih Anda..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingReq}
                      className="px-4 py-2 text-sm font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-sky-800 disabled:opacity-60 cursor-pointer"
                    >
                      {submittingReq ? 'Mengirim...' : 'Kirim Pengajuan Instruktur'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
