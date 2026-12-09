import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  LayoutGrid,
  List,
  MapPin,
  Search,
  Star,
  Users,
} from 'lucide-react';
import type {
  InstructorProfile,
  InstructorReview,
  MembershipTier,
  SportClass,
  SportDiscipline,
  UserProfile,
} from '../types';
import {
  CLASS_LEVELS,
  DISCIPLINE_DESCRIPTIONS,
  DISCIPLINE_IMAGES,
  DISCIPLINE_LIST,
  HERO_IMAGE_PATH,
  IMAGE_KEY_TO_PATH,
  MEMBERSHIP_PACKAGES,
} from '../constants/sportsData';
import {
  formatDateTimeId,
  formatIdr,
  getReminderWindowLabel,
} from '../utils/formatters';

interface PublicPortalProps {
  classes: SportClass[];
  instructors: InstructorProfile[];
  reviews: InstructorReview[];
  loadingData: boolean;
  userProfile: UserProfile | null;
  onOpenAuth: () => void;
  onOpenDashboard: () => void;
  onSelectClassToBook: (sportClass: SportClass) => void;
  onSelectPackage: (tier: MembershipTier) => void;
}

export const PublicPortal: React.FC<PublicPortalProps> = ({
  classes,
  instructors,
  reviews,
  loadingData,
  userProfile,
  onOpenAuth,
  onOpenDashboard,
  onSelectClassToBook,
  onSelectPackage,
}) => {
  const [selectedDiscipline, setSelectedDiscipline] = useState<'Semua' | SportDiscipline>('Semua');
  const [selectedLevel, setSelectedLevel] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [scheduleLayout, setScheduleLayout] = useState<'grid' | 'table'>('grid');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classes
      .filter((item) => item.status !== 'cancelled')
      .filter((item) =>
        selectedDiscipline === 'Semua' ? true : item.discipline === selectedDiscipline
      )
      .filter((item) => (selectedLevel === 'Semua' ? true : item.level === selectedLevel))
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.instructorName.toLowerCase().includes(q) ||
          item.locationRoom.toLowerCase().includes(q) ||
          item.discipline.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [classes, selectedDiscipline, selectedLevel, searchQuery]);

  const avgPlatformRating = useMemo(() => {
    if (instructors.length === 0) return '4.9';
    const sum = instructors.reduce((acc, inst) => acc + (inst.ratingAvg || 0), 0);
    return (sum / instructors.length).toFixed(1);
  }, [instructors]);

  const activeScheduleCount = classes.filter((c) => c.status === 'open').length;

  const getInitials = (name: string) =>
    name
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-xl font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            Kinetika
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#cabang"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cabang Olahraga
            </a>
            <a
              href="#jadwal"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Jadwal Kelas
            </a>
            <a
              href="#instruktur"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Instruktur
            </a>
            <a
              href="#membership"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Membership
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {userProfile ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk Akun
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="top" className="max-w-[1240px] mx-auto px-6 pt-8 pb-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div>
              <p className="text-xs font-semibold text-[#0369A1] tracking-wide mb-3">
                Platform Pelatihan &amp; Penjadwalan Olahraga Online
              </p>
              <h1
                className="font-display font-bold text-slate-900 tracking-tight text-balance mb-4"
                style={{ fontSize: 'clamp(2.1rem, 3.8vw, 3.25rem)', lineHeight: 1.08 }}
              >
                Satu platform untuk jadwal kelas, pelatih ahli, dan progres latihan.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-[58ch] mb-6">
                Daftar sesi olahraga pilihan secara online, bayar instan via QRIS atau
                Virtual Account, pantau Report Virtual perkembangan tiap kelas, dan terima
                pengingat jadwal otomatis.
              </p>

              {/* Scannable Platform Pillars */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 pt-4 border-t border-slate-100 text-xs text-slate-700">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#0369A1] shrink-0" />
                  <span>Penjadwalan &amp; Kuota Real-Time</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#0369A1] shrink-0" />
                  <span>Pembayaran Digital &amp; Kredit</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#0369A1] shrink-0" />
                  <span>Report Virtual Perkembangan</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#0369A1] shrink-0" />
                  <span>Dashboard Peserta &amp; Pelatih</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#jadwal"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Lihat Jadwal Kelas</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={userProfile ? onOpenDashboard : onOpenAuth}
                className="px-5 py-3 text-sm font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {userProfile ? 'Buka Dashboard Saya' : 'Login Peserta / Instruktur'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative w-full h-[300px] lg:h-full min-h-[360px] rounded-xl overflow-hidden bg-slate-900">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Pusat latihan olahraga Kinetika dengan pencahayaan alami"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-sky-950 flex items-center justify-center p-8 text-white">
                  <div className="text-center">
                    <p className="font-display text-2xl font-bold mb-2">Kinetika Studio</p>
                    <p className="text-sm text-slate-300">
                      5 Fasilitas Latihan Khusus · Jakarta Selatan
                    </p>
                  </div>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                <p className="text-xs text-slate-200 mb-0.5">
                  Fasilitas Utama · 06.00 – 21.30 WIB
                </p>
                <p className="text-sm font-semibold">
                  5 Zona Latihan Terdedikasi dengan Pelatih Bersertifikat
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Quick Metrics Strip */}
        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500 mb-1">Cabang Olahraga</p>
            <p className="text-2xl font-bold text-slate-900 font-display tabular-nums">
              {DISCIPLINE_LIST.length} Disiplin
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500 mb-1">Kelas Terjadwal</p>
            <p className="text-2xl font-bold text-slate-900 font-display tabular-nums">
              {activeScheduleCount} Sesi Aktif
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500 mb-1">Rating Rata-rata Pelatih</p>
            <p className="text-2xl font-bold text-slate-900 font-display tabular-nums">
              {avgPlatformRating} / 5.0
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500 mb-1">Kanal Pembayaran</p>
            <p className="text-2xl font-bold text-slate-900 font-display">
              QRIS, VA &amp; Kredit
            </p>
          </div>
        </div>
      </section>

      {/* 5 Sport Disciplines Quick Explorer */}
      <section id="cabang" className="max-w-[1240px] mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 font-display">
              Jelajahi per Cabang Olahraga
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik bidang olahraga di bawah untuk langsung menyaring jadwal kelas yang tersedia
            </p>
          </div>
          {selectedDiscipline !== 'Semua' && (
            <button
              type="button"
              onClick={() => setSelectedDiscipline('Semua')}
              className="text-xs font-semibold text-[#0369A1] hover:underline self-start sm:self-auto cursor-pointer"
            >
              Tampilkan semua cabang
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {DISCIPLINE_LIST.map((discipline) => {
            const isActive = selectedDiscipline === discipline;
            const count = classes.filter(
              (c) => c.discipline === discipline && c.status !== 'cancelled'
            ).length;
            return (
              <a
                key={discipline}
                href="#jadwal"
                onClick={() => setSelectedDiscipline(discipline)}
                className={`group bg-white rounded-xl overflow-hidden border transition-colors flex flex-col ${
                  isActive
                    ? 'border-[#0369A1] ring-1 ring-[#0369A1]'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                  <img
                    src={DISCIPLINE_IMAGES[discipline]}
                    alt={discipline}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 font-display mb-1">
                      {discipline}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {DISCIPLINE_DESCRIPTIONS[discipline]}
                    </p>
                  </div>
                  <p className="text-[11px] font-semibold text-[#0369A1] mt-3 tabular-nums">
                    {count > 0 ? `${count} jadwal tersedia` : 'Program spesialis'}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* Class Schedule & Online Registration Section */}
      <section id="jadwal" className="max-w-[1240px] mx-auto px-6 py-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 font-display mb-1">
                Jadwal Kelas &amp; Pendaftaran Online
              </h2>
              <p className="text-sm text-slate-600">
                Informasi waktu, sisa kuota kursi, instruktur, dan tarif per sesi secara lengkap
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kelas atau pelatih..."
                  className="pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 w-52"
                />
              </div>

              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                aria-label="Filter tingkat kesulitan"
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                <option value="Semua">Semua Level</option>
                {CLASS_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>

              <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setScheduleLayout('grid')}
                  aria-label="Tampilan kartu"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    scheduleLayout === 'grid'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleLayout('table')}
                  aria-label="Tampilan tabel ringkas"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    scheduleLayout === 'table'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Discipline Filter Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg overflow-x-auto mb-6">
            <button
              type="button"
              onClick={() => setSelectedDiscipline('Semua')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedDiscipline === 'Semua'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Cabang
            </button>
            {DISCIPLINE_LIST.map((discipline) => (
              <button
                key={discipline}
                type="button"
                onClick={() => setSelectedDiscipline(discipline)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDiscipline === discipline
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {discipline}
              </button>
            ))}
          </div>

          {loadingData ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] bg-slate-200" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-1/2 bg-slate-200 rounded" />
                    <div className="h-5 w-3/4 bg-slate-200 rounded" />
                    <div className="h-4 w-full bg-slate-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredClasses.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-10 text-center">
              <h3 className="text-base font-bold text-slate-900 mb-1">
                Belum Ada Jadwal Kelas yang Sesuai
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto mb-4">
                {classes.length === 0
                  ? 'Admin dapat masuk ke Portal Admin untuk memuat jadwal kelas awal atau membuat sesi latihan baru.'
                  : 'Ubah filter cabang olahraga atau kata kunci pencarian untuk melihat kelas lainnya.'}
              </p>
              {classes.length === 0 && (
                <button
                  type="button"
                  onClick={userProfile ? onOpenDashboard : onOpenAuth}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  {userProfile ? 'Buka Portal Admin / Dashboard' : 'Masuk Akun'}
                </button>
              )}
            </div>
          ) : scheduleLayout === 'table' ? (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Kelas &amp; Cabang</th>
                    <th className="py-3 px-4">Instruktur &amp; Lokasi</th>
                    <th className="py-3 px-4">Jadwal Sesi</th>
                    <th className="py-3 px-4 text-right">Kuota</th>
                    <th className="py-3 px-4 text-right">Tarif</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredClasses.map((cls) => {
                    const slots = Math.max(0, cls.capacity - cls.enrolledCount);
                    const isFull = cls.status === 'full' || slots === 0;
                    return (
                      <tr key={cls.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900">{cls.title}</p>
                          <p className="text-xs text-slate-500">
                            {cls.discipline} · {cls.level} · {cls.durationMinutes} mnt
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          <p className="font-medium text-slate-900">{cls.instructorName}</p>
                          <p className="text-slate-500">{cls.locationRoom}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 tabular-nums">
                          {formatDateTimeId(cls.startTime)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-xs font-mono tabular-nums">
                          {isFull ? (
                            <span className="text-red-700 font-semibold">Penuh</span>
                          ) : (
                            <span>
                              {slots}/{cls.capacity}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right text-xs font-mono font-semibold tabular-nums">
                          {formatIdr(cls.priceIdr)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={isFull}
                            onClick={() => onSelectClassToBook(cls)}
                            className="px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                          >
                            {isFull ? 'Penuh' : 'Daftar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredClasses.map((cls) => {
                const remainingSlots = Math.max(0, cls.capacity - cls.enrolledCount);
                const isFull = cls.status === 'full' || remainingSlots === 0;
                const imgPath =
                  IMAGE_KEY_TO_PATH[cls.imageKey] || DISCIPLINE_IMAGES[cls.discipline];
                const reminderInfo = getReminderWindowLabel(cls.startTime);

                return (
                  <article
                    key={cls.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                        <img
                          src={imgPath}
                          alt={cls.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-5">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1.5">
                          <span className="font-medium text-[#0369A1]">{cls.discipline}</span>
                          <span aria-hidden="true">·</span>
                          <span>{cls.level}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{cls.durationMinutes} mnt</span>
                        </div>

                        <h3 className="text-base font-bold text-slate-900 font-display mb-1.5">
                          {cls.title}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed mb-4">
                          {cls.description}
                        </p>

                        <div className="space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {formatDateTimeId(cls.startTime)}
                            </span>
                            <span
                              className={
                                reminderInfo.isUpcomingSoon
                                  ? 'text-[#0369A1] font-semibold'
                                  : 'text-slate-500'
                              }
                            >
                              {reminderInfo.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>
                              {cls.locationRoom} · Coach {cls.instructorName}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="tabular-nums">
                              {isFull
                                ? 'Kuota penuh'
                                : `Tersisa ${remainingSlots} dari ${cls.capacity} kursi`}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                          {formatIdr(cls.priceIdr)}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          Atau {cls.creditCost} kredit member
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => onSelectClassToBook(cls)}
                        className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isFull
                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            : 'bg-[#0F172A] text-white hover:bg-slate-800'
                        }`}
                      >
                        {isFull ? 'Penuh' : 'Daftar & Bayar'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Specialist Instructors & Verified Reviews */}
      <section id="instruktur" className="max-w-[1240px] mx-auto px-6 py-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-slate-900 font-display mb-1">
            Instruktur Spesialis &amp; Ulasan Peserta
          </h2>
          <p className="text-sm text-slate-600">
            Profil pelatih bersertifikasi lengkap dengan penilaian langsung dari peserta
          </p>
        </div>

        {instructors.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
            Daftar instruktur akan muncul setelah jadwal studio diaktifkan oleh admin.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {instructors.map((inst) => {
              const latestReview = reviews.find((r) => r.instructorId === inst.id);
              return (
                <div
                  key={inst.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-lg bg-[#0F172A] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                          {getInitials(inst.name)}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[#0369A1]">
                            {inst.discipline}
                          </p>
                          <h3 className="text-base font-bold text-slate-900 font-display">
                            {inst.name}
                          </h3>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-xs font-bold text-slate-900 tabular-nums shrink-0 pt-1">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span>{inst.ratingAvg.toFixed(1)}</span>
                        <span className="font-normal text-slate-500">
                          ({inst.ratingCount})
                        </span>
                      </div>
                    </div>

                    <p className="text-sm font-semibold text-slate-800 mb-1">
                      {inst.headline}
                    </p>
                    <p className="text-xs text-slate-500 mb-3">
                      {inst.certification} · {inst.experienceYears} thn pengalaman
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">{inst.bio}</p>
                  </div>

                  {latestReview && (
                    <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
                      <p className="italic line-clamp-2 mb-1">
                        &ldquo;{latestReview.comment}&rdquo;
                      </p>
                      <p className="text-[11px] font-semibold text-slate-800">
                        — {latestReview.memberName} ({latestReview.rating}.0/5)
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Membership Tiers Section */}
      <section id="membership" className="max-w-[1240px] mx-auto px-6 py-8 pb-14">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-slate-900 font-display mb-1">
            Paket Membership &amp; Kredit Sesi
          </h2>
          <p className="text-sm text-slate-600">
            Fleksibel: bayar satuan per kelas atau aktifkan kredit bulanan lebih hemat
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {MEMBERSHIP_PACKAGES.map((pkg) => (
            <div
              key={pkg.tier}
              className={`bg-white rounded-xl p-6 flex flex-col justify-between ${
                pkg.tier === 'Pro Atlet'
                  ? 'border-2 border-[#0369A1]'
                  : 'border border-slate-200'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-[#0369A1] mb-1">
                  {pkg.audienceLabel}
                </p>
                <h3 className="text-xl font-bold text-slate-900 font-display mb-2">
                  {pkg.tier}
                </h3>
                <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mb-1">
                  {pkg.priceIdr === 0 ? 'Gratis' : formatIdr(pkg.priceIdr)}
                  <span className="text-xs font-sans font-normal text-slate-500">
                    {' '}
                    / {pkg.validityDays} hari
                  </span>
                </p>
                <p className="text-xs text-slate-600 mb-5">{pkg.summary}</p>

                <ul className="space-y-2.5 mb-6">
                  {pkg.highlights.map((hl) => (
                    <li
                      key={hl}
                      className="flex items-start gap-2 text-xs text-slate-700"
                    >
                      <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onSelectPackage(pkg.tier)}
                className={`w-full py-2.5 px-4 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  pkg.tier === 'Pro Atlet'
                    ? 'bg-[#0369A1] text-white hover:bg-sky-800'
                    : 'bg-[#0F172A] text-white hover:bg-slate-800'
                }`}
              >
                {pkg.priceIdr === 0 ? 'Daftar Akun Peserta' : `Aktifkan ${pkg.tier}`}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1240px] mx-auto px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p className="inline-flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Kinetika Sports Academy · Jakarta Selatan · 06.00 – 21.30 WIB</span>
          </p>
          <div className="flex items-center gap-6">
            <a href="#cabang" className="hover:text-slate-900">
              Cabang
            </a>
            <a href="#jadwal" className="hover:text-slate-900">
              Jadwal
            </a>
            <a href="#instruktur" className="hover:text-slate-900">
              Instruktur
            </a>
            <a href="#membership" className="hover:text-slate-900">
              Membership
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
