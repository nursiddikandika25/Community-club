import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  LogOut,
  Plus,
  Search,
  Star,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  type ClassBooking,
  type ClassLevel,
  type DigitalPayment,
  type InstructorProfile,
  type InstructorRequest,
  type MembershipTier,
  type PaymentMethod,
  type SportClass,
  type SportDiscipline,
  type UserProfile,
} from '../types';
import {
  buildInitialSeedPayload,
  CLASS_LEVELS,
  DISCIPLINE_IMAGE_KEY,
  DISCIPLINE_LIST,
} from '../constants/sportsData';
import {
  downloadCsv,
  formatDateTimeId,
  formatIdr,
  formatMonthLabel,
  getMonthKeyFromIso,
  sanitizeId,
} from '../utils/formatters';

interface AdminDashboardProps {
  userProfile: UserProfile;
  users: UserProfile[];
  instructors: InstructorProfile[];
  instructorRequests: InstructorRequest[];
  classes: SportClass[];
  bookings: ClassBooking[];
  payments: DigitalPayment[];
  onBackToCatalog: () => void;
  onSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
  roleSwitcher?: React.ReactNode;
}

type AdminTab = 'reports' | 'members' | 'instructors' | 'classes' | 'payments';

const PAYMENT_METHODS_ORDER: PaymentMethod[] = [
  'QRIS',
  'VA BCA',
  'VA Mandiri',
  'GoPay',
  'OVO',
  'Kredit Member',
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  userProfile,
  users,
  instructors,
  instructorRequests,
  classes,
  bookings,
  payments,
  onBackToCatalog,
  onSignOut,
  onToast,
  roleSwitcher,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('reports');
  const [seeding, setSeeding] = useState(false);

  const currentMonthKey = getMonthKeyFromIso(new Date().toISOString());
  const availableMonths = useMemo(() => {
    const keys = new Set<string>([currentMonthKey, '2026-12', '2026-11']);
    bookings.forEach((b) => keys.add(b.monthKey));
    payments.forEach((p) => keys.add(p.monthKey));
    return Array.from(keys).sort().reverse();
  }, [bookings, payments, currentMonthKey]);

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [memberSearch, setMemberSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'paid' | 'pending' | 'refunded'>('all');

  const [showNewClassForm, setShowNewClassForm] = useState(false);
  const [newClassTitle, setNewClassTitle] = useState('');
  const [newClassInstructorId, setNewClassInstructorId] = useState('');
  const [newClassLevel, setNewClassLevel] = useState<ClassLevel>('Semua Level');
  const [newClassDate, setNewClassDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [newClassTime, setNewClassTime] = useState('18:30');
  const [newClassPrice, setNewClassPrice] = useState(200000);
  const [newClassRoom, setNewClassRoom] = useState('Studio Utama');

  const monthlyPayments = useMemo(
    () =>
      payments.filter(
        (p) => selectedMonth === 'all' || p.monthKey === selectedMonth
      ),
    [payments, selectedMonth]
  );

  const monthlyBookings = useMemo(
    () =>
      bookings.filter(
        (b) => selectedMonth === 'all' || b.monthKey === selectedMonth
      ),
    [bookings, selectedMonth]
  );

  const paidMonthlyPayments = useMemo(
    () => monthlyPayments.filter((p) => p.status === 'paid'),
    [monthlyPayments]
  );

  const pendingMonthlyRevenue = useMemo(
    () =>
      monthlyPayments
        .filter((p) => p.status === 'pending')
        .reduce((sum, p) => sum + p.amountIdr, 0),
    [monthlyPayments]
  );

  const totalRevenue = useMemo(
    () => paidMonthlyPayments.reduce((sum, p) => sum + p.amountIdr, 0),
    [paidMonthlyPayments]
  );

  const activeMonthlyBookings = monthlyBookings.filter(
    (b) => b.attendanceStatus !== 'cancelled'
  );
  const attendedCount = activeMonthlyBookings.filter(
    (b) => b.attendanceStatus === 'attended'
  ).length;
  const attendanceRate =
    activeMonthlyBookings.length > 0
      ? Math.round((attendedCount / activeMonthlyBookings.length) * 100)
      : 0;

  const revenueByDiscipline = useMemo(() => {
    const map = new Map<SportDiscipline, { revenue: number; count: number }>();
    DISCIPLINE_LIST.forEach((d) => map.set(d, { revenue: 0, count: 0 }));

    monthlyBookings.forEach((b) => {
      if (b.attendanceStatus === 'cancelled') return;
      const d = b.discipline as SportDiscipline;
      const prev = map.get(d) || { revenue: 0, count: 0 };
      map.set(d, {
        revenue: prev.revenue + (b.paymentStatus === 'paid' ? b.amountIdr : 0),
        count: prev.count + 1,
      });
    });

    const maxRev = Math.max(
      1,
      ...Array.from(map.values()).map((item) => item.revenue)
    );

    return Array.from(map.entries()).map(([discipline, stats]) => ({
      discipline,
      ...stats,
      widthPct: Math.round((stats.revenue / maxRev) * 100),
    }));
  }, [monthlyBookings]);

  const paymentMethodBreakdown = useMemo(() => {
    const map = new Map<PaymentMethod, { amount: number; count: number }>();
    PAYMENT_METHODS_ORDER.forEach((m) => map.set(m, { amount: 0, count: 0 }));

    paidMonthlyPayments.forEach((p) => {
      const prev = map.get(p.method) || { amount: 0, count: 0 };
      map.set(p.method, {
        amount: prev.amount + p.amountIdr,
        count: prev.count + 1,
      });
    });

    const totalPaidCount = Math.max(1, paidMonthlyPayments.length);
    return PAYMENT_METHODS_ORDER.map((method) => {
      const stats = map.get(method) || { amount: 0, count: 0 };
      return {
        method,
        amount: stats.amount,
        count: stats.count,
        sharePct: Math.round((stats.count / totalPaidCount) * 100),
      };
    });
  }, [paidMonthlyPayments]);

  const instructorMonthlySummary = useMemo(() => {
    return instructors.map((inst) => {
      const instBookings = monthlyBookings.filter(
        (b) => b.instructorId === inst.id && b.attendanceStatus !== 'cancelled'
      );
      const rev = instBookings
        .filter((b) => b.paymentStatus === 'paid')
        .reduce((sum, b) => sum + b.amountIdr, 0);
      return {
        ...inst,
        monthlyBookings: instBookings.length,
        monthlyRevenue: rev,
      };
    });
  }, [instructors, monthlyBookings]);

  const handleSeedStudioData = async () => {
    setSeeding(true);
    try {
      const { instructors: seedInst, classes: seedCls, historicalData } =
        buildInitialSeedPayload();
      const batch = writeBatch(db);

      seedInst.forEach((inst) => {
        batch.set(doc(db, 'instructors', inst.id), {
          ...inst,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      seedCls.forEach((cls) => {
        batch.set(doc(db, 'classes', cls.id), {
          ...cls,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      historicalData.forEach((hist) => {
        batch.set(doc(db, 'bookings', hist.bookingId), {
          id: hist.bookingId,
          classId: hist.classId,
          classTitle: hist.classTitle,
          discipline: hist.discipline,
          classStartTime: hist.classStartTime,
          instructorId: hist.instructorId,
          instructorName: hist.instructorName,
          userId: userProfile.uid,
          memberName: hist.memberName,
          amountIdr: hist.amountIdr,
          paymentMethod: hist.method,
          paymentStatus: 'paid',
          invoiceCode: hist.invoiceCode,
          attendanceStatus: hist.attendanceStatus,
          hasReviewed: true,
          monthKey: hist.monthKey,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'payments', hist.paymentId), {
          id: hist.paymentId,
          invoiceCode: hist.invoiceCode,
          userId: userProfile.uid,
          memberName: hist.memberName,
          type: 'class_booking',
          referenceId: hist.bookingId,
          description: `Pendaftaran: ${hist.classTitle}`,
          amountIdr: hist.amountIdr,
          method: hist.method,
          status: 'paid',
          monthKey: hist.monthKey,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'reviews', hist.bookingId), {
          id: hist.bookingId,
          bookingId: hist.bookingId,
          classId: hist.classId,
          classTitle: hist.classTitle,
          instructorId: hist.instructorId,
          instructorName: hist.instructorName,
          userId: userProfile.uid,
          memberName: hist.memberName,
          rating: hist.reviewRating,
          comment: hist.reviewComment,
          createdAt: serverTimestamp(),
        });

        batch.set(doc(db, 'progressReports', hist.bookingId), {
          id: hist.bookingId,
          bookingId: hist.bookingId,
          classId: hist.classId,
          classTitle: hist.classTitle,
          discipline: hist.discipline,
          sessionDate: hist.classStartTime,
          userId: userProfile.uid,
          memberName: hist.memberName,
          instructorId: hist.instructorId,
          instructorName: hist.instructorName,
          techniqueScore: hist.progress.techniqueScore,
          staminaScore: hist.progress.staminaScore,
          consistencyScore: hist.progress.consistencyScore,
          overallScore: hist.progress.overallScore,
          intensityLevel: hist.progress.intensityLevel,
          caloriesEstimate: hist.progress.caloriesEstimate,
          milestoneAchieved: hist.progress.milestoneAchieved,
          coachNotes: hist.progress.coachNotes,
          nextFocus: hist.progress.nextFocus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      onToast('Data awal studio (5 instruktur, 6 kelas, dan histori laporan) berhasil dimuat.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seed_studio_data');
    } finally {
      setSeeding(false);
    }
  };

  const handleExportMonthlyCsv = () => {
    const label = selectedMonth === 'all' ? 'semua_bulan' : selectedMonth;
    const headers = [
      'Kode Invoice',
      'Nama Member',
      'Tipe Transaksi',
      'Deskripsi',
      'Metode Pembayaran',
      'Nominal (IDR)',
      'Status',
      'Bulan',
    ];
    const rows = monthlyPayments.map((p) => [
      p.invoiceCode,
      p.memberName,
      p.type === 'class_booking' ? 'Pendaftaran Kelas' : 'Paket Membership',
      p.description,
      p.method,
      p.amountIdr,
      p.status,
      p.monthKey,
    ]);
    downloadCsv(`laporan_bulanan_kinetika_${label}.csv`, headers, rows);
    onToast('Laporan bulanan CSV berhasil diunduh.');
  };

  const handleAdjustCredits = async (member: UserProfile, delta: number) => {
    const nextCredits = Math.max(0, Math.min(500, member.remainingCredits + delta));
    try {
      await updateDoc(doc(db, 'users', member.uid), {
        remainingCredits: nextCredits,
        updatedAt: serverTimestamp(),
      });
      onToast(`Kredit ${member.displayName} diperbarui menjadi ${nextCredits}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${member.uid}`);
    }
  };

  const handleChangeTier = async (member: UserProfile, tier: MembershipTier) => {
    try {
      await updateDoc(doc(db, 'users', member.uid), {
        membershipTier: tier,
        updatedAt: serverTimestamp(),
      });
      onToast(`Paket ${member.displayName} diubah ke ${tier}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${member.uid}`);
    }
  };

  const handleToggleMemberStatus = async (member: UserProfile) => {
    const nextStatus = member.membershipStatus === 'active' ? 'inactive' : 'active';
    try {
      await updateDoc(doc(db, 'users', member.uid), {
        membershipStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onToast(`Status keanggotaan ${member.displayName} diubah menjadi ${nextStatus}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${member.uid}`);
    }
  };

  const handleApproveInstructor = async (req: InstructorRequest) => {
    const instId = sanitizeId(`inst_${req.uid}`);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'instructorRequests', req.uid), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', req.uid), {
        role: 'instructor',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'instructors', instId), {
        id: instId,
        uid: req.uid,
        name: req.fullName,
        discipline: req.discipline,
        headline: `Instruktur Spesialis ${req.discipline}`,
        certification: req.certification,
        experienceYears: req.experienceYears,
        bio: req.bio,
        ratingAvg: 5.0,
        ratingCount: 0,
        isActive: true,
        imageKey: DISCIPLINE_IMAGE_KEY[req.discipline],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const notifId = sanitizeId(`notif_inst_${req.uid}_${Date.now()}`);
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: req.uid,
        title: 'Akun Instruktur Disetujui',
        message: `Selamat ${req.fullName}, pengajuan Anda sebagai instruktur ${req.discipline} telah disetujui. Silakan buka Dashboard Instruktur.`,
        category: 'system',
        isRead: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      onToast(`${req.fullName} resmi diaktifkan sebagai Instruktur.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `instructorRequests/${req.uid}`);
    }
  };

  const handleRejectInstructor = async (req: InstructorRequest) => {
    try {
      await updateDoc(doc(db, 'instructorRequests', req.uid), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      onToast(`Pengajuan instruktur ${req.fullName} ditolak.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `instructorRequests/${req.uid}`);
    }
  };

  const handleCreateAdminClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenInst =
      instructors.find((i) => i.id === newClassInstructorId) || instructors[0];
    if (!chosenInst) {
      onToast('Tambahkan atau muat data instruktur terlebih dahulu.');
      return;
    }
    const classId = sanitizeId(`cls_adm_${Date.now()}`);
    const isoStart = new Date(`${newClassDate}T${newClassTime}:00`).toISOString();
    try {
      await setDoc(doc(db, 'classes', classId), {
        id: classId,
        title: newClassTitle.trim().slice(0, BLUEPRINT_LIMITS.CLASS_TITLE_MAX),
        discipline: chosenInst.discipline,
        instructorId: chosenInst.id,
        instructorUid: chosenInst.uid || '',
        instructorName: chosenInst.name,
        level: newClassLevel,
        startTime: isoStart,
        durationMinutes: 60,
        locationRoom: newClassRoom.trim().slice(0, BLUEPRINT_LIMITS.LOCATION_MAX),
        capacity: 12,
        enrolledCount: 0,
        priceIdr: Number(newClassPrice),
        creditCost: 1,
        status: 'open',
        description: `Sesi ${chosenInst.discipline} terpandu oleh ${chosenInst.name}.`,
        imageKey: chosenInst.imageKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewClassTitle('');
      setShowNewClassForm(false);
      onToast('Jadwal kelas baru berhasil ditambahkan.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classes/${classId}`);
    }
  };

  const handleMarkPaymentStatus = async (
    pay: DigitalPayment,
    nextStatus: 'paid' | 'refunded'
  ) => {
    try {
      await updateDoc(doc(db, 'payments', pay.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onToast(`Status invoice ${pay.invoiceCode} diperbarui ke ${nextStatus}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `payments/${pay.id}`);
    }
  };

  const filteredMembers = users.filter((u) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.membershipTier.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const filteredPayments = useMemo(
    () =>
      payments.filter((p) =>
        paymentStatusFilter === 'all' ? true : p.status === paymentStatusFilter
      ),
    [payments, paymentStatusFilter]
  );

  const pendingReqCount = instructorRequests.filter((r) => r.status === 'pending').length;
  const activeMembersCount = users.filter((u) => u.membershipStatus === 'active').length;

  const navItems: {
    id: AdminTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }[] = [
    { id: 'reports', label: 'Laporan Bulanan', icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'members',
      label: 'Manajemen Member',
      count: users.length > 0 ? users.length : undefined,
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'instructors',
      label: 'Instruktur',
      count: pendingReqCount > 0 ? pendingReqCount : undefined,
      icon: <UserCheck className="w-4 h-4" />,
    },
    {
      id: 'classes',
      label: 'Semua Jadwal',
      count: classes.length > 0 ? classes.length : undefined,
      icon: <CalendarDays className="w-4 h-4" />,
    },
    { id: 'payments', label: 'Log Pembayaran', icon: <CreditCard className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-68 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
            <span className="text-lg font-bold tracking-tight font-display text-slate-900">
              Kinetika
            </span>
            <span className="text-xs font-semibold text-slate-700">Portal Admin</span>
          </div>

          <div className="hidden lg:block px-4 pt-4">
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
              <p className="text-xs text-slate-500 font-medium">Ringkasan Studio</p>
              <p className="text-sm font-bold text-slate-900 font-display truncate">
                {userProfile.displayName}
              </p>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/80 tabular-nums">
                <span className="text-slate-600">{activeMembersCount} member aktif</span>
                <span className="font-mono font-bold text-[#0369A1]">
                  {classes.length} kelas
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
            <span>Portal Admin</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-slate-900">
              {navItems.find((n) => n.id === activeTab)?.label}
            </span>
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
              onClick={onSignOut}
              aria-label="Keluar Akun"
              className="lg:hidden p-2 text-red-700 border border-slate-200 rounded-lg hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="p-6 max-w-[1200px] w-full mx-auto space-y-6">
          {classes.length === 0 && (
            <div className="bg-white border border-sky-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 font-display">
                  Inisialisasi Jadwal &amp; Data Studio Awal
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Database kelas masih kosong. Klik tombol di samping untuk memuat 5
                  instruktur spesialis, 6 jadwal kelas awal, serta histori transaksi
                  untuk Laporan Bulanan.
                </p>
              </div>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedStudioData}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Database className="w-4 h-4" />
                <span>{seeding ? 'Memuat Data...' : 'Muat Data Studio Awal'}</span>
              </button>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              {/* Executive Financial Header */}
              <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-1.5">
                  <p className="text-xs uppercase tracking-wider text-sky-400 font-semibold">
                    Laporan Bulanan Operasional &amp; Keuangan
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold font-display tracking-tight tabular-nums">
                    {formatIdr(totalRevenue)}
                  </h1>
                  <p className="text-xs text-slate-300 tabular-nums">
                    Periode {selectedMonth === 'all' ? 'Semua Bulan' : formatMonthLabel(selectedMonth)}{' '}
                    · {paidMonthlyPayments.length} transaksi lunas ·{' '}
                    {pendingMonthlyRevenue > 0
                      ? `${formatIdr(pendingMonthlyRevenue)} menunggu pelunasan`
                      : 'Tidak ada tagihan tertunda'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    aria-label="Pilih bulan laporan"
                    className="px-3.5 py-2 text-xs font-semibold bg-slate-800 text-white border border-slate-700 rounded-lg"
                  >
                    {availableMonths.map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthLabel(mk)}
                      </option>
                    ))}
                    <option value="all">Semua Periode</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleExportMonthlyCsv}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh CSV</span>
                  </button>
                </div>
              </div>

              {/* Monthly KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Pendapatan Lunas</span>
                    <Wallet className="w-4 h-4 text-[#0369A1]" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {formatIdr(totalRevenue)}
                  </p>
                  <p className="text-xs text-emerald-700 font-medium tabular-nums">
                    {paidMonthlyPayments.length} invoice terkonfirmasi
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Total Pendaftaran</span>
                    <CalendarDays className="w-4 h-4 text-slate-700" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                    {activeMonthlyBookings.length} Peserta
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Dari {monthlyBookings.length} total histori booking
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Tingkat Kehadiran</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                    {attendanceRate}%
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {attendedCount} peserta tercatat hadir
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Total Member Aktif</span>
                    <Users className="w-4 h-4 text-[#0369A1]" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                    {activeMembersCount} Akun
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {instructors.length} instruktur aktif di studio
                  </p>
                </div>
              </div>

              {/* 2-Column Analytical Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                  <h2 className="text-base font-bold text-slate-900 font-display mb-1">
                    Kontribusi Pendapatan per Cabang Olahraga
                  </h2>
                  <p className="text-xs text-slate-500 mb-5">
                    Perbandingan omzet lunas dan jumlah peserta aktif tiap disiplin
                  </p>
                  <div className="space-y-4">
                    {revenueByDiscipline.map((item) => (
                      <div key={item.discipline}>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-slate-800">
                            {item.discipline}{' '}
                            <span className="font-normal text-slate-500 tabular-nums">
                              ({item.count} sesi)
                            </span>
                          </span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatIdr(item.revenue)}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0369A1] rounded-full transition-all"
                            style={{
                              width: `${Math.max(item.widthPct, item.revenue > 0 ? 4 : 0)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                  <h2 className="text-base font-bold text-slate-900 font-display mb-1">
                    Ringkasan Kanal Pembayaran Digital
                  </h2>
                  <p className="text-xs text-slate-500 mb-5">
                    Distribusi transaksi lunas berdasarkan metode yang dipilih member
                  </p>
                  <div className="divide-y divide-slate-100">
                    {paymentMethodBreakdown.map((item) => (
                      <div
                        key={item.method}
                        className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {item.method}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {item.count} transaksi ({item.sharePct}% porsi)
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {item.method === 'Kredit Member' && item.amount === 0
                            ? `${item.count} klaim kredit`
                            : formatIdr(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Instructor Performance Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Rekapitulasi Performa Instruktur
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                        <th className="py-3.5 px-5">Instruktur</th>
                        <th className="py-3.5 px-4">Cabang Olahraga</th>
                        <th className="py-3.5 px-4 text-right">Peserta Periode Ini</th>
                        <th className="py-3.5 px-4 text-right">Pendapatan Kelas</th>
                        <th className="py-3.5 px-5 text-right">Rating Rata-rata</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {instructorMonthlySummary.map((inst) => (
                        <tr key={inst.id} className="hover:bg-slate-50/60">
                          <td className="py-3.5 px-5 font-semibold text-slate-900">
                            {inst.name}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            {inst.discipline}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            {inst.monthlyBookings}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                            {formatIdr(inst.monthlyRevenue)}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums">
                            <span className="inline-flex items-center justify-end gap-1">
                              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                              {inst.ratingAvg.toFixed(1)} ({inst.ratingCount})
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'members' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Manajemen Member &amp; Kuota Kredit ({filteredMembers.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Kelola paket membership, sisa kredit, dan status aktif akun
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Cari nama, paket, peran..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                      <th className="py-3.5 px-5">Nama Member</th>
                      <th className="py-3.5 px-4">Peran</th>
                      <th className="py-3.5 px-4">Paket Membership</th>
                      <th className="py-3.5 px-4 text-right">Kredit Sesi</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Kontrol</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredMembers.map((m) => (
                      <tr key={m.uid} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-5 font-semibold text-slate-900">
                          {m.displayName}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 capitalize">
                          {m.role}
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={m.membershipTier}
                            onChange={(e) =>
                              handleChangeTier(m, e.target.value as MembershipTier)
                            }
                            className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
                          >
                            <option value="Reguler">Reguler</option>
                            <option value="Pro Atlet">Pro Atlet</option>
                            <option value="Elite Club">Elite Club</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                          {m.remainingCredits}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold">
                          {m.membershipStatus === 'active' ? (
                            <span className="text-emerald-700">Aktif</span>
                          ) : (
                            <span className="text-red-700">Nonaktif</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleAdjustCredits(m, 2)}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-slate-100 text-slate-800 rounded-md hover:bg-slate-200 cursor-pointer"
                          >
                            +2 Kredit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleMemberStatus(m)}
                            className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
                          >
                            {m.membershipStatus === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'instructors' && (
            <div className="space-y-6">
              {instructorRequests.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                  <h2 className="text-base font-bold text-slate-900 font-display mb-4">
                    Permohonan Akun Instruktur
                  </h2>
                  <div className="divide-y divide-slate-100">
                    {instructorRequests.map((req) => (
                      <div
                        key={req.uid}
                        className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {req.fullName} ·{' '}
                            <span className="font-normal text-[#0369A1]">
                              {req.discipline}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {req.certification} · {req.experienceYears} tahun pengalaman ·
                            Status:{' '}
                            <strong
                              className={
                                req.status === 'approved'
                                  ? 'text-emerald-700'
                                  : req.status === 'rejected'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }
                            >
                              {req.status}
                            </strong>
                          </p>
                          <p className="text-xs text-slate-600 mt-1">{req.bio}</p>
                        </div>

                        {req.status === 'pending' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApproveInstructor(req)}
                              className="px-3.5 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
                            >
                              Setujui Instruktur
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectInstructor(req)}
                              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                            >
                              Tolak
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Direktori Instruktur Aktif ({instructors.length})
                  </h2>
                  {classes.length > 0 && (
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={handleSeedStudioData}
                      className="text-xs font-semibold text-[#0369A1] hover:underline cursor-pointer"
                    >
                      Sinkronkan Data Awal
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-100">
                  {instructors.map((inst) => (
                    <div
                      key={inst.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">{inst.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {inst.discipline} · {inst.certification} ·{' '}
                          <span className="tabular-nums">{inst.experienceYears} thn</span>
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-xs text-slate-800 font-mono font-semibold tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span>
                          {inst.ratingAvg.toFixed(1)} ({inst.ratingCount} ulasan)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'classes' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 font-display">
                  Semua Jadwal Kelas Olahraga ({classes.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewClassForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Jadwal</span>
                </button>
              </div>

              {showNewClassForm && (
                <form
                  onSubmit={handleCreateAdminClass}
                  className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4"
                >
                  <input
                    type="text"
                    required
                    placeholder="Judul kelas baru"
                    value={newClassTitle}
                    onChange={(e) => setNewClassTitle(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <select
                    value={newClassInstructorId}
                    onChange={(e) => setNewClassInstructorId(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Pilih Instruktur</option>
                    {instructors.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.discipline})
                      </option>
                    ))}
                  </select>
                  <select
                    value={newClassLevel}
                    onChange={(e) => setNewClassLevel(e.target.value as ClassLevel)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {CLASS_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={newClassDate}
                    onChange={(e) => setNewClassDate(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="time"
                    required
                    value={newClassTime}
                    onChange={(e) => setNewClassTime(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={newClassPrice}
                    onChange={(e) => setNewClassPrice(Number(e.target.value))}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newClassRoom}
                    onChange={(e) => setNewClassRoom(e.target.value)}
                    placeholder="Ruang studio"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-sky-800 cursor-pointer"
                  >
                    Simpan Jadwal
                  </button>
                </form>
              )}

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                        <th className="py-3.5 px-5">Kelas</th>
                        <th className="py-3.5 px-4">Instruktur</th>
                        <th className="py-3.5 px-4">Jadwal</th>
                        <th className="py-3.5 px-4 text-right">Kuota</th>
                        <th className="py-3.5 px-5 text-right">Tarif</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {classes.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/60">
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-slate-900">{c.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {c.discipline} · {c.level} · {c.locationRoom}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            {c.instructorName}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTimeId(c.startTime)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                            {c.enrolledCount} / {c.capacity}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono font-semibold text-xs tabular-nums whitespace-nowrap">
                            {formatIdr(c.priceIdr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Seluruh Transaksi Pembayaran Digital ({filteredPayments.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Verifikasi pembayaran tertunda atau kelola pengembalian dana
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'paid', label: 'Lunas' },
                      { id: 'pending', label: 'Menunggu' },
                      { id: 'refunded', label: 'Refund' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPaymentStatusFilter(st.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                        paymentStatusFilter === st.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                      <th className="py-3.5 px-5">Invoice</th>
                      <th className="py-3.5 px-4">Member</th>
                      <th className="py-3.5 px-4">Deskripsi</th>
                      <th className="py-3.5 px-4">Metode</th>
                      <th className="py-3.5 px-4 text-right">Nominal</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredPayments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-5 font-mono text-xs whitespace-nowrap">
                          {pay.invoiceCode}
                        </td>
                        <td className="py-3.5 px-4 font-medium">{pay.memberName}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {pay.description}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          {pay.method}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {formatIdr(pay.amountIdr)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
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
                        <td className="py-3.5 px-5 text-right space-x-2 whitespace-nowrap">
                          {pay.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleMarkPaymentStatus(pay, 'paid')}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 cursor-pointer"
                            >
                              Verifikasi
                            </button>
                          )}
                          {pay.status === 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleMarkPaymentStatus(pay, 'refunded')}
                              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
