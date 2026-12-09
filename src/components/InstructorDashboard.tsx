import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCircle,
  Clock,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  MapPin,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  type ClassBooking,
  type ClassLevel,
  type InstructorProfile,
  type SportClass,
  type SportDiscipline,
  type TrainingProgressReport,
  type UserProfile,
} from '../types';
import {
  CLASS_LEVELS,
  DISCIPLINE_IMAGE_KEY,
  DISCIPLINE_LIST,
} from '../constants/sportsData';
import {
  formatDateTimeId,
  formatIdr,
  getReminderWindowLabel,
  sanitizeId,
} from '../utils/formatters';
import { ProgressReportModal } from './ProgressReportModal';

interface InstructorDashboardProps {
  userProfile: UserProfile;
  instructors: InstructorProfile[];
  classes: SportClass[];
  bookings: ClassBooking[];
  progressReports: TrainingProgressReport[];
  reviews: {
    id: string;
    instructorId: string;
    classTitle: string;
    memberName: string;
    rating: number;
    comment: string;
  }[];
  onBackToCatalog: () => void;
  onSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
  roleSwitcher?: React.ReactNode;
}

type InstructorTab = 'classes' | 'create' | 'attendance' | 'reviews' | 'profile';

export const InstructorDashboard: React.FC<InstructorDashboardProps> = ({
  userProfile,
  instructors,
  classes,
  bookings,
  progressReports,
  reviews,
  onBackToCatalog,
  onSignOut,
  onToast,
  roleSwitcher,
}) => {
  const [activeTab, setActiveTab] = useState<InstructorTab>('classes');
  const [selectedClassForAttendance, setSelectedClassForAttendance] = useState<string>('all');
  const [reportTargetBooking, setReportTargetBooking] = useState<ClassBooking | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const linkedInstructor = useMemo(() => {
    return (
      instructors.find((i) => i.uid === userProfile.uid) ||
      (userProfile.role === 'admin' ? instructors[0] : undefined)
    );
  }, [instructors, userProfile]);

  const [title, setTitle] = useState('');
  const [discipline, setDiscipline] = useState<SportDiscipline>(
    linkedInstructor?.discipline || 'Pilates & Core'
  );
  const [level, setLevel] = useState<ClassLevel>('Semua Level');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [startClock, setStartClock] = useState('18:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [locationRoom, setLocationRoom] = useState('Studio Utama');
  const [capacity, setCapacity] = useState(12);
  const [priceIdr, setPriceIdr] = useState(200000);
  const [creditCost, setCreditCost] = useState(1);
  const [description, setDescription] = useState('');

  const [bioHeadline, setBioHeadline] = useState(linkedInstructor?.headline || '');
  const [bioCert, setBioCert] = useState(linkedInstructor?.certification || '');
  const [bioText, setBioText] = useState(linkedInstructor?.bio || '');

  const myClasses = useMemo(() => {
    return classes
      .filter((c) => {
        if (linkedInstructor) {
          return c.instructorId === linkedInstructor.id || c.instructorUid === userProfile.uid;
        }
        return c.instructorUid === userProfile.uid;
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [classes, linkedInstructor, userProfile.uid]);

  const myBookings = useMemo(() => {
    const myClassIds = new Set(myClasses.map((c) => c.id));
    return bookings.filter(
      (b) =>
        b.instructorUid === userProfile.uid ||
        myClassIds.has(b.classId) ||
        (linkedInstructor ? b.instructorId === linkedInstructor.id : false)
    );
  }, [bookings, myClasses, linkedInstructor, userProfile.uid]);

  const activeMyBookings = useMemo(
    () => myBookings.filter((b) => b.attendanceStatus !== 'cancelled'),
    [myBookings]
  );

  const reportByBookingId = useMemo(() => {
    const map = new Map<string, TrainingProgressReport>();
    progressReports.forEach((r) => map.set(r.bookingId, r));
    return map;
  }, [progressReports]);

  const evaluatedCount = useMemo(
    () => activeMyBookings.filter((b) => reportByBookingId.has(b.id)).length,
    [activeMyBookings, reportByBookingId]
  );

  const nextTeachingClass = useMemo(() => {
    const now = Date.now();
    return (
      myClasses.find((c) => c.status !== 'cancelled' && new Date(c.startTime).getTime() >= now) ||
      myClasses[0] ||
      null
    );
  }, [myClasses]);

  const totalEnrolled = useMemo(
    () => myClasses.reduce((sum, c) => sum + c.enrolledCount, 0),
    [myClasses]
  );

  const totalCapacity = useMemo(
    () => myClasses.reduce((sum, c) => sum + c.capacity, 0),
    [myClasses]
  );

  const occupancyPct =
    totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0;

  const myReviews = useMemo(() => {
    if (!linkedInstructor) return [];
    return reviews.filter((r) => r.instructorId === linkedInstructor.id);
  }, [reviews, linkedInstructor]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTitle = title.trim().slice(0, BLUEPRINT_LIMITS.CLASS_TITLE_MAX);
    if (safeTitle.length < 3) {
      onToast('Judul kelas minimal 3 karakter.');
      return;
    }

    setSubmitting(true);
    const classId = sanitizeId(`cls_${userProfile.uid.slice(0, 8)}_${Date.now()}`);
    const isoStart = new Date(`${startDate}T${startClock}:00`).toISOString();
    const instructorId = linkedInstructor?.id || `inst_${userProfile.uid}`;
    const instructorName = linkedInstructor?.name || userProfile.displayName;

    try {
      await setDoc(doc(db, 'classes', classId), {
        id: classId,
        title: safeTitle,
        discipline,
        instructorId,
        instructorUid: linkedInstructor?.uid || userProfile.uid,
        instructorName,
        level,
        startTime: isoStart,
        durationMinutes: Number(durationMinutes),
        locationRoom: locationRoom.trim().slice(0, BLUEPRINT_LIMITS.LOCATION_MAX),
        capacity: Number(capacity),
        enrolledCount: 0,
        priceIdr: Number(priceIdr),
        creditCost: Number(creditCost),
        status: 'open',
        description:
          description.trim().slice(0, BLUEPRINT_LIMITS.CLASS_DESC_MAX) ||
          'Sesi latihan terpandu bersama instruktur spesialis Kinetika.',
        imageKey: DISCIPLINE_IMAGE_KEY[discipline],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setDescription('');
      setActiveTab('classes');
      onToast(`Jadwal kelas "${safeTitle}" berhasil diterbitkan.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classes/${classId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateAttendance = async (
    bookingId: string,
    status: 'attended' | 'absent'
  ) => {
    try {
      await updateDoc(doc(db, 'bookings', bookingId), {
        attendanceStatus: status,
        updatedAt: serverTimestamp(),
      });
      onToast(
        `Presensi peserta diperbarui menjadi ${status === 'attended' ? 'Hadir' : 'Tidak Hadir'}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  };

  const handleSendScheduleReminder = async (cls: SportClass) => {
    const enrolled = myBookings.filter(
      (b) => b.classId === cls.id && b.attendanceStatus === 'registered'
    );
    if (enrolled.length === 0) {
      onToast('Belum ada peserta terdaftar pada sesi ini untuk dikirimi pengingat.');
      return;
    }

    try {
      const batch = writeBatch(db);
      enrolled.slice(0, 20).forEach((bk) => {
        const notifId = sanitizeId(`rem_${cls.id}_${bk.userId}_${Date.now()}`);
        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          userId: bk.userId,
          title: `Pengingat Instruktur: ${cls.title}`,
          message: `Coach ${cls.instructorName} mengingatkan sesi dimulai pada ${formatDateTimeId(cls.startTime)} di ${cls.locationRoom}. Harap hadir 15 menit lebih awal.`,
          category: 'reminder',
          classId: cls.id,
          scheduledFor: cls.startTime,
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      onToast(`Pengingat jadwal dikirim ke ${enrolled.length} peserta.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `notifications/reminder_${cls.id}`);
    }
  };

  const handleUpdateBio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkedInstructor) return;
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'instructors', linkedInstructor.id), {
        headline: bioHeadline.trim().slice(0, BLUEPRINT_LIMITS.HEADLINE_MAX),
        certification: bioCert.trim().slice(0, BLUEPRINT_LIMITS.CERTIFICATION_MAX),
        bio: bioText.trim().slice(0, BLUEPRINT_LIMITS.BIO_MAX),
        updatedAt: serverTimestamp(),
      });
      onToast('Profil instruktur berhasil diperbarui.');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `instructors/${linkedInstructor.id}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const visibleAttendanceBookings = myBookings.filter((b) =>
    selectedClassForAttendance === 'all' ? true : b.classId === selectedClassForAttendance
  );

  const navItems: {
    id: InstructorTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }[] = [
    { id: 'classes', label: 'Jadwal Mengajar', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'create', label: 'Buat Kelas Baru', icon: <CalendarPlus className="w-4 h-4" /> },
    {
      id: 'attendance',
      label: 'Presensi & Report',
      count: activeMyBookings.length > 0 ? activeMyBookings.length : undefined,
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'reviews',
      label: 'Ulasan Masuk',
      count: myReviews.length > 0 ? myReviews.length : undefined,
      icon: <Star className="w-4 h-4" />,
    },
    { id: 'profile', label: 'Profil Pelatih', icon: <UserCheck className="w-4 h-4" /> },
  ];

  const reportCoveragePct =
    activeMyBookings.length > 0
      ? Math.round((evaluatedCount / activeMyBookings.length) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-68 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
            <span className="text-lg font-bold tracking-tight font-display text-slate-900">
              Kinetika
            </span>
            <span className="text-xs font-semibold text-emerald-700">Portal Instruktur</span>
          </div>

          <div className="hidden lg:block px-4 pt-4">
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
              <p className="text-xs text-slate-500 font-medium">Profil Pelatih</p>
              <p className="text-sm font-bold text-slate-900 truncate font-display">
                {linkedInstructor?.name || userProfile.displayName}
              </p>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/80">
                <span className="font-semibold text-emerald-700 truncate">
                  {linkedInstructor?.discipline || 'Semua Bidang'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 tabular-nums shrink-0">
                  <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                  {(linkedInstructor?.ratingAvg || 5.0).toFixed(1)}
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
                      activeTab === item.id ? 'text-emerald-300' : 'text-slate-500'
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
            <span>Dashboard Instruktur</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-slate-900">
              {linkedInstructor?.name || userProfile.displayName}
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Bidang Spesialis</span>
                <Award className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-base font-bold text-slate-900 font-display leading-snug">
                {linkedInstructor?.discipline || 'Semua Bidang'}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {linkedInstructor?.certification || 'Pelatih Terverifikasi'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Kelas Diampu</span>
                <Calendar className="w-4 h-4 text-[#0369A1]" />
              </div>
              <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                {myClasses.length} Sesi
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {myClasses.filter((c) => c.status === 'open').length} sesi aktif dibuka
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Peserta Terdaftar</span>
                <Users className="w-4 h-4 text-slate-700" />
              </div>
              <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                {totalEnrolled} Peserta
              </p>
              <p className="text-xs text-[#0369A1] font-medium tabular-nums">
                Okupansi {occupancyPct}% dari {totalCapacity} kuota
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Rating Rata-rata</span>
                <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
              </div>
              <p className="text-xl font-bold text-slate-900 font-display tabular-nums">
                {(linkedInstructor?.ratingAvg || 5.0).toFixed(1)} / 5.0
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Dari {myReviews.length || linkedInstructor?.ratingCount || 0} ulasan
              </p>
            </div>
          </div>

          {activeTab === 'classes' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#0369A1]">
                        Sesi Mengajar Terdekat
                      </span>
                      {nextTeachingClass && (
                        <span className="text-xs font-semibold text-emerald-700">
                          {getReminderWindowLabel(nextTeachingClass.startTime).label}
                        </span>
                      )}
                    </div>
                    {nextTeachingClass ? (
                      <div className="space-y-2">
                        <h3 className="text-lg font-bold text-slate-900 font-display">
                          {nextTeachingClass.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#0369A1]" />
                            {formatDateTimeId(nextTeachingClass.startTime)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                            {nextTeachingClass.locationRoom}
                          </span>
                        </div>
                        <div className="pt-2">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-slate-500">Keterisian Kelas</span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums">
                              {nextTeachingClass.enrolledCount} / {nextTeachingClass.capacity}{' '}
                              peserta
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0369A1] rounded-full"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (nextTeachingClass.enrolledCount /
                                      Math.max(1, nextTeachingClass.capacity)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">
                        Belum ada jadwal mengajar. Tambahkan kelas baru untuk mulai membuka
                        pendaftaran peserta.
                      </p>
                    )}
                  </div>
                  {nextTeachingClass && (
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleSendScheduleReminder(nextTeachingClass)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5 text-[#0369A1]" />
                        <span>Kirim Pengingat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClassForAttendance(nextTeachingClass.id);
                          setActiveTab('attendance');
                        }}
                        className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        Buka Presensi
                      </button>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                        Kelengkapan Report Virtual Peserta
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {reportCoveragePct}%
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 font-display">
                      {evaluatedCount} dari {activeMyBookings.length} Peserta Dievaluasi
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Isi evaluasi teknik, stamina, konsistensi, serta rekomendasi latihan
                      berikutnya agar progres member tercatat di dashboard Report Virtual mereka.
                    </p>
                    <div className="mt-4 w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${reportCoveragePct}%` }}
                      />
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 tabular-nums">
                      {Math.max(0, activeMyBookings.length - evaluatedCount)} peserta belum
                      memiliki report
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClassForAttendance('all');
                        setActiveTab('attendance');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Isi &amp; Kelola Report</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 font-display">
                      Semua Jadwal Kelas Anda ({myClasses.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Kirim pengingat jadwal ke peserta terdaftar atau kelola presensi dan report
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('create')}
                    className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tambah Sesi Baru
                  </button>
                </div>

                {myClasses.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-600">
                    Belum ada jadwal kelas untuk profil instruktur ini.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {myClasses.map((cls) => {
                      const fillPct = Math.min(
                        100,
                        Math.round((cls.enrolledCount / Math.max(1, cls.capacity)) * 100)
                      );
                      return (
                        <div
                          key={cls.id}
                          className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="space-y-1 flex-1 min-w-0">
                            <p className="text-xs font-medium text-[#0369A1]">
                              {cls.discipline} · {cls.level} · {cls.locationRoom}
                            </p>
                            <h3 className="text-base font-bold text-slate-900 font-display">
                              {cls.title}
                            </h3>
                            <p className="text-xs text-slate-600 tabular-nums">
                              {formatDateTimeId(cls.startTime)} · Kuota terisi:{' '}
                              <strong className="text-slate-900">
                                {cls.enrolledCount} / {cls.capacity} ({fillPct}%)
                              </strong>{' '}
                              · {formatIdr(cls.priceIdr)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSendScheduleReminder(cls)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              <BellRing className="w-3.5 h-3.5 text-[#0369A1]" />
                              <span>Kirim Pengingat</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClassForAttendance(cls.id);
                                setActiveTab('attendance');
                              }}
                              className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                            >
                              Presensi &amp; Report
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'create' && (
            <form
              onSubmit={handleCreateClass}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 max-w-2xl"
            >
              <h2 className="text-lg font-bold text-slate-900 font-display">
                Buat Jadwal Kelas Olahraga Baru
              </h2>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Kelas
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.CLASS_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Morning Muay Thai Technique"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cabang Olahraga
                  </label>
                  <select
                    value={discipline}
                    onChange={(e) => setDiscipline(e.target.value as SportDiscipline)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {DISCIPLINE_LIST.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tingkat Kesulitan
                  </label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as ClassLevel)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {CLASS_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Sesi
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jam Mulai
                  </label>
                  <input
                    type="time"
                    required
                    value={startClock}
                    onChange={(e) => setStartClock(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lokasi / Studio
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.LOCATION_MAX}
                    value={locationRoom}
                    onChange={(e) => setLocationRoom(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kapasitas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Harga (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={priceIdr}
                    onChange={(e) => setPriceIdr(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Materi Latihan
                </label>
                <textarea
                  rows={3}
                  maxLength={BLUEPRINT_LIMITS.CLASS_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Jelaskan fokus teknik, perlengkapan yang dibutuhkan, dan target latihan..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Terbitkan Jadwal Kelas'}
              </button>
            </form>
          )}

          {activeTab === 'attendance' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Presensi &amp; Evaluasi Report Virtual Peserta
                  </h2>
                  <p className="text-xs text-slate-500">
                    Catat kehadiran sekaligus lengkapi skor perkembangan latihan tiap member
                  </p>
                </div>
                <select
                  value={selectedClassForAttendance}
                  onChange={(e) => setSelectedClassForAttendance(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                >
                  <option value="all">Semua Kelas Saya</option>
                  {myClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              {visibleAttendanceBookings.length === 0 ? (
                <p className="p-8 text-sm text-slate-600 text-center">
                  Belum ada peserta terdaftar pada pilihan kelas ini.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                        <th className="py-3.5 px-5">Peserta</th>
                        <th className="py-3.5 px-4">Kelas &amp; Jadwal</th>
                        <th className="py-3.5 px-4">Pembayaran</th>
                        <th className="py-3.5 px-4">Presensi</th>
                        <th className="py-3.5 px-4">Report Virtual</th>
                        <th className="py-3.5 px-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {visibleAttendanceBookings.map((bk) => {
                        const existingReport = reportByBookingId.get(bk.id);
                        return (
                          <tr key={bk.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-5 font-semibold text-slate-900">
                              {bk.memberName}
                            </td>
                            <td className="py-3.5 px-4 text-xs">
                              <p className="font-medium text-slate-800">{bk.classTitle}</p>
                              <p className="text-slate-500 tabular-nums mt-0.5">
                                {formatDateTimeId(bk.classStartTime)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                              {bk.paymentStatus === 'paid' ? (
                                <span className="text-emerald-700 font-medium">Lunas</span>
                              ) : (
                                <span className="text-amber-700 font-medium">Menunggu</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                              {bk.attendanceStatus === 'attended' && (
                                <span className="text-emerald-700">Hadir</span>
                              )}
                              {bk.attendanceStatus === 'absent' && (
                                <span className="text-amber-700">Tidak Hadir</span>
                              )}
                              {bk.attendanceStatus === 'registered' && (
                                <span className="text-[#0369A1]">Terdaftar</span>
                              )}
                              {bk.attendanceStatus === 'cancelled' && (
                                <span className="text-red-700">Dibatalkan</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                              {existingReport ? (
                                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                  Skor {existingReport.overallScore}/100 · Selesai
                                </span>
                              ) : (
                                <span className="text-slate-500">Belum dievaluasi</span>
                              )}
                            </td>
                            <td className="py-3.5 px-5 text-right space-x-2 whitespace-nowrap">
                              {bk.attendanceStatus !== 'cancelled' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setReportTargetBooking(bk)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#0369A1] text-white rounded-md hover:bg-sky-800 cursor-pointer"
                                  >
                                    <Activity className="w-3 h-3" />
                                    <span>
                                      {existingReport ? 'Edit Report' : 'Isi Report'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendance(bk.id, 'attended')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 cursor-pointer"
                                  >
                                    <CheckCircle className="w-3 h-3" />
                                    <span>Hadir</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendance(bk.id, 'absent')}
                                    className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
                                  >
                                    Absen
                                  </button>
                                </>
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
          )}

          {activeTab === 'reviews' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 font-display">
                Ulasan dari Peserta Kelas Anda
              </h2>
              {myReviews.length === 0 ? (
                <p className="text-sm text-slate-600">
                  Belum ada ulasan baru untuk kelas Anda.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myReviews.map((rev) => (
                    <div key={rev.id} className="py-4">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-semibold text-slate-900">
                          {rev.memberName} ·{' '}
                          <span className="font-normal text-slate-500">
                            {rev.classTitle}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          {rev.rating}.0
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && linkedInstructor && (
            <form
              onSubmit={handleUpdateBio}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 max-w-xl"
            >
              <h2 className="text-base font-bold text-slate-900 font-display">
                Profil Publik Instruktur ({linkedInstructor.name})
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Spesialisasi
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.HEADLINE_MAX}
                  value={bioHeadline}
                  onChange={(e) => setBioHeadline(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sertifikasi Resmi
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.CERTIFICATION_MAX}
                  value={bioCert}
                  onChange={(e) => setBioCert(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Biografi Singkat
                </label>
                <textarea
                  rows={4}
                  maxLength={BLUEPRINT_LIMITS.BIO_MAX}
                  value={bioText}
                  onChange={(e) => setBioText(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Profil Pelatih'}
              </button>
            </form>
          )}
        </main>
      </div>

      <ProgressReportModal
        booking={reportTargetBooking}
        existingReport={progressReports.find(
          (r) => r.bookingId === reportTargetBooking?.id
        )}
        onClose={() => setReportTargetBooking(null)}
        onSuccess={onToast}
      />
    </div>
  );
};
