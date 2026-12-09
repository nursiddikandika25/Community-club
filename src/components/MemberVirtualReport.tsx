import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Download,
  Flame,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  ClassBooking,
  SportClass,
  SportDiscipline,
  TrainingProgressReport,
} from '../types';
import { DISCIPLINE_LIST } from '../constants/sportsData';
import { downloadCsv, formatDateTimeId } from '../utils/formatters';

interface MemberVirtualReportProps {
  memberName: string;
  bookings: ClassBooking[];
  classes: SportClass[];
  reports: TrainingProgressReport[];
  onNavigateToCatalog: () => void;
}

export const MemberVirtualReport: React.FC<MemberVirtualReportProps> = ({
  memberName,
  bookings,
  classes,
  reports,
  onNavigateToCatalog,
}) => {
  const [selectedDiscipline, setSelectedDiscipline] = useState<'Semua' | SportDiscipline>('Semua');
  const [selectedBookingId, setSelectedBookingId] = useState<string>('all');

  const activeBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.attendanceStatus !== 'cancelled')
        .sort(
          (a, b) =>
            new Date(b.classStartTime).getTime() - new Date(a.classStartTime).getTime()
        ),
    [bookings]
  );

  const reportByBookingId = useMemo(() => {
    const map = new Map<string, TrainingProgressReport>();
    reports.forEach((r) => map.set(r.bookingId, r));
    return map;
  }, [reports]);

  const classById = useMemo(() => {
    const map = new Map<string, SportClass>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const filteredReports = useMemo(() => {
    return reports
      .filter((r) =>
        selectedDiscipline === 'Semua' ? true : r.discipline === selectedDiscipline
      )
      .filter((r) =>
        selectedBookingId === 'all' ? true : r.bookingId === selectedBookingId
      )
      .sort(
        (a, b) =>
          new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime()
      );
  }, [reports, selectedDiscipline, selectedBookingId]);

  const filteredBookings = useMemo(() => {
    return activeBookings
      .filter((b) =>
        selectedDiscipline === 'Semua' ? true : b.discipline === selectedDiscipline
      )
      .filter((b) =>
        selectedBookingId === 'all' ? true : b.id === selectedBookingId
      );
  }, [activeBookings, selectedDiscipline, selectedBookingId]);

  const avgOverallScore = useMemo(() => {
    if (filteredReports.length === 0) return 0;
    const sum = filteredReports.reduce((acc, r) => acc + r.overallScore, 0);
    return Math.round(sum / filteredReports.length);
  }, [filteredReports]);

  const totalCalories = useMemo(
    () => filteredReports.reduce((acc, r) => acc + (r.caloriesEstimate || 0), 0),
    [filteredReports]
  );

  const totalMinutes = useMemo(() => {
    return filteredBookings.reduce((acc, b) => {
      if (b.attendanceStatus !== 'attended' && !reportByBookingId.has(b.id)) return acc;
      const cls = classById.get(b.classId);
      return acc + (cls?.durationMinutes || 60);
    }, 0);
  }, [filteredBookings, classById, reportByBookingId]);

  const attendanceRate = useMemo(() => {
    if (filteredBookings.length === 0) return 0;
    const attended = filteredBookings.filter(
      (b) => b.attendanceStatus === 'attended' || reportByBookingId.has(b.id)
    ).length;
    return Math.round((attended / filteredBookings.length) * 100);
  }, [filteredBookings, reportByBookingId]);

  const chartPoints = useMemo(() => {
    return [...filteredReports]
      .sort(
        (a, b) =>
          new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime()
      )
      .slice(-8);
  }, [filteredReports]);

  const disciplineBreakdown = useMemo(() => {
    return DISCIPLINE_LIST.map((discipline) => {
      const items = reports.filter((r) => r.discipline === discipline);
      if (items.length === 0) return null;
      const avgTech = Math.round(
        items.reduce((s, i) => s + i.techniqueScore, 0) / items.length
      );
      const avgStam = Math.round(
        items.reduce((s, i) => s + i.staminaScore, 0) / items.length
      );
      const avgCons = Math.round(
        items.reduce((s, i) => s + i.consistencyScore, 0) / items.length
      );
      const avgAll = Math.round((avgTech + avgStam + avgCons) / 3);
      return {
        discipline,
        sessions: items.length,
        avgTech,
        avgStam,
        avgCons,
        avgAll,
      };
    }).filter((x): x is NonNullable<typeof x> => x !== null);
  }, [reports]);

  const handleDownloadCsv = () => {
    const headers = [
      'Tanggal Sesi',
      'Kelas',
      'Cabang Olahraga',
      'Instruktur',
      'Skor Teknik',
      'Skor Stamina',
      'Skor Konsistensi',
      'Skor Akhir',
      'Intensitas',
      'Estimasi Kalori',
      'Pencapaian Utama',
      'Catatan Pelatih',
      'Fokus Berikutnya',
    ];
    const rows = filteredReports.map((r) => [
      formatDateTimeId(r.sessionDate),
      r.classTitle,
      r.discipline,
      r.instructorName,
      r.techniqueScore,
      r.staminaScore,
      r.consistencyScore,
      r.overallScore,
      r.intensityLevel,
      r.caloriesEstimate,
      r.milestoneAchieved,
      r.coachNotes,
      r.nextFocus,
    ]);
    downloadCsv(
      `report_virtual_${memberName.toLowerCase().replace(/\s+/g, '_')}.csv`,
      headers,
      rows
    );
  };

  // Circular gauge math
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const gaugeOffset =
    circumference - (Math.max(0, Math.min(100, avgOverallScore)) / 100) * circumference;

  // Trend chart coordinates
  const svgWidth = 640;
  const svgHeight = 195;
  const padX = 36;
  const padY = 24;
  const usableW = svgWidth - padX * 2;
  const usableH = svgHeight - padY * 2;

  const getCoord = (idx: number, total: number, score: number) => {
    const x =
      total <= 1 ? padX + usableW / 2 : padX + (idx / (total - 1)) * usableW;
    const clamped = Math.max(0, Math.min(100, score));
    const y = padY + ((100 - clamped) / 100) * usableH;
    return { x, y };
  };

  const overallLinePoints = chartPoints
    .map((pt, i) => {
      const { x, y } = getCoord(i, chartPoints.length, pt.overallScore);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Executive Dark Summary Banner */}
      <div className="bg-[#0F172A] text-white rounded-2xl p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="relative w-22 h-22 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                stroke="#1E293B"
                strokeWidth="7"
              />
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={filteredReports.length > 0 ? gaugeOffset : circumference}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold font-mono tabular-nums">
                {filteredReports.length > 0 ? avgOverallScore : '—'}
              </span>
              <span className="text-[10px] text-slate-400">Skor</span>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-sky-400 mb-1">
              Report Virtual Perkembangan · {memberName}
            </p>
            <h1 className="text-xl lg:text-2xl font-bold font-display text-white">
              Ringkasan Performa Pelatihan Anda
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 mt-2 tabular-nums">
              <span>{filteredReports.length} / {filteredBookings.length} kelas dievaluasi</span>
              <span aria-hidden="true">·</span>
              <span>{totalMinutes} menit latihan</span>
              <span aria-hidden="true">·</span>
              <span>{totalCalories.toLocaleString('id-ID')} kkal</span>
              <span aria-hidden="true">·</span>
              <span>{attendanceRate}% kehadiran</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={selectedDiscipline}
            onChange={(e) => {
              setSelectedDiscipline(e.target.value as 'Semua' | SportDiscipline);
              setSelectedBookingId('all');
            }}
            aria-label="Filter cabang olahraga"
            className="px-3 py-2 text-xs font-medium bg-slate-800 text-white border border-slate-700 rounded-lg"
          >
            <option value="Semua">Semua Cabang</option>
            {DISCIPLINE_LIST.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={selectedBookingId}
            onChange={(e) => setSelectedBookingId(e.target.value)}
            aria-label="Filter kelas spesifik"
            className="px-3 py-2 text-xs font-medium bg-slate-800 text-white border border-slate-700 rounded-lg max-w-[200px]"
          >
            <option value="all">Semua Kelas ({activeBookings.length})</option>
            {activeBookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.classTitle}
              </option>
            ))}
          </select>

          {filteredReports.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-sky-500 text-slate-950 rounded-lg hover:bg-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Visual Trend & Discipline Competency Grid */}
      {filteredReports.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Trend Chart */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#0369A1]" />
                <h2 className="text-base font-bold text-slate-900 font-display">
                  Tren Skor Perkembangan per Sesi
                </h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {chartPoints.length} sesi terbaru
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full min-w-[420px] h-48"
                role="img"
                aria-label="Grafik tren skor perkembangan latihan"
              >
                {[25, 50, 75, 100].map((val) => {
                  const y = padY + ((100 - val) / 100) * usableH;
                  return (
                    <g key={val}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={svgWidth - padX}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={6}
                        y={y + 4}
                        fontSize="10"
                        fill="#64748B"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {chartPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#0284C7"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={overallLinePoints}
                  />
                )}

                {chartPoints.map((pt, idx) => {
                  const { x, y } = getCoord(idx, chartPoints.length, pt.overallScore);
                  const shortTitle =
                    pt.classTitle.length > 14
                      ? `${pt.classTitle.slice(0, 13)}…`
                      : pt.classTitle;
                  return (
                    <g key={pt.id}>
                      <circle
                        cx={x}
                        cy={y}
                        r="5"
                        fill="#FFFFFF"
                        stroke="#0284C7"
                        strokeWidth="2.5"
                      />
                      <text
                        x={x}
                        y={y - 10}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="600"
                        fill="#0F172A"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pt.overallScore}
                      </text>
                      <text
                        x={x}
                        y={svgHeight - 4}
                        textAnchor="middle"
                        fontSize="9.5"
                        fill="#64748B"
                      >
                        {shortTitle}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Discipline Competency Breakdown */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <Activity className="w-4 h-4 text-[#0369A1]" />
              <h2 className="text-base font-bold text-slate-900 font-display">
                Capaian per Cabang Olahraga
              </h2>
            </div>

            <div className="space-y-4">
              {disciplineBreakdown.map((item) => (
                <div key={item.discipline} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">
                      {item.discipline}{' '}
                      <span className="font-normal text-slate-500 tabular-nums">
                        ({item.sessions} sesi)
                      </span>
                    </span>
                    <span className="font-mono font-bold text-[#0369A1] tabular-nums">
                      {item.avgAll} / 100
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0284C7] rounded-full"
                      style={{ width: `${item.avgAll}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                    <span>Teknik {item.avgTech}</span>
                    <span aria-hidden="true">·</span>
                    <span>Stamina {item.avgStam}</span>
                    <span aria-hidden="true">·</span>
                    <span>Konsistensi {item.avgCons}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Per-Class Detailed Virtual Report Cards */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-900 font-display">
          Rincian Evaluasi per Kelas ({filteredBookings.length})
        </h2>

        {filteredBookings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <Activity className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900 mb-1">
              Belum Ada Kelas untuk Dilaporkan
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto mb-4">
              Daftar dan ikuti sesi pelatihan olahraga terlebih dahulu agar instruktur
              dapat menerbitkan report perkembangan Anda.
            </p>
            <button
              type="button"
              onClick={onNavigateToCatalog}
              className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
            >
              Jelajahi Kelas Olahraga
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const report = reportByBookingId.get(booking.id);
              const cls = classById.get(booking.classId);

              return (
                <article
                  key={booking.id}
                  className="bg-white border border-slate-200 rounded-xl p-6"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">
                        <span className="font-semibold text-[#0369A1]">
                          {booking.discipline}
                        </span>{' '}
                        · Coach {booking.instructorName} ·{' '}
                        <span className="tabular-nums">
                          {formatDateTimeId(booking.classStartTime)}
                        </span>
                      </p>
                      <h3 className="text-lg font-bold text-slate-900 font-display">
                        {booking.classTitle}
                      </h3>
                    </div>

                    {report ? (
                      <div className="flex items-baseline gap-1.5 shrink-0">
                        <span className="text-xs text-slate-500 mr-1">Skor Sesi</span>
                        <span className="text-2xl font-bold text-[#0369A1] font-mono tabular-nums">
                          {report.overallScore}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">/100</span>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-amber-700 shrink-0">
                        {booking.attendanceStatus === 'attended'
                          ? 'Menunggu Evaluasi Pelatih'
                          : 'Sesi Terjadwal'}
                      </span>
                    )}
                  </div>

                  {report ? (
                    <div className="pt-5 space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="text-slate-600 font-medium">
                              Penguasaan Teknik
                            </span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums">
                              {report.techniqueScore}/100
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-slate-900 rounded-full"
                              style={{ width: `${report.techniqueScore}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="text-slate-600 font-medium">
                              Stamina &amp; Daya Tahan
                            </span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums">
                              {report.staminaScore}/100
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0284C7] rounded-full"
                              style={{ width: `${report.staminaScore}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="text-slate-600 font-medium">
                              Konsistensi Gerak
                            </span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums">
                              {report.consistencyScore}/100
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-700 rounded-full"
                              style={{ width: `${report.consistencyScore}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-100 text-sm">
                        <div className="space-y-1">
                          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                            <Award className="w-3.5 h-3.5 text-amber-500" />
                            <span>Pencapaian Utama</span>
                          </p>
                          <p className="font-semibold text-slate-900">
                            {report.milestoneAchieved}
                          </p>
                          <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums pt-1">
                            <Flame className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              Intensitas {report.intensityLevel} ·{' '}
                              {report.caloriesEstimate} kkal ·{' '}
                              {cls?.durationMinutes || 60} mnt
                            </span>
                          </p>
                        </div>

                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-slate-500">
                            Catatan Evaluasi Instruktur
                          </p>
                          <p className="text-sm text-slate-700 leading-relaxed">
                            {report.coachNotes}
                          </p>
                        </div>

                        <div className="space-y-1">
                          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1]">
                            <Target className="w-3.5 h-3.5" />
                            <span>Fokus Sesi Berikutnya</span>
                          </p>
                          <p className="text-sm font-medium text-slate-900">
                            {report.nextFocus}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 text-xs text-slate-600 leading-relaxed">
                      Evaluasi virtual terperinci (skor teknik, stamina, milestone, dan
                      catatan pelatih) akan muncul otomatis di sini setelah sesi selesai
                      dan dinilai oleh Coach {booking.instructorName}.
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
