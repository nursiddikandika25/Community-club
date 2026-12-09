import React, { useState } from 'react';
import { X } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  type ClassBooking,
  type IntensityLevel,
  type SportDiscipline,
  type TrainingProgressReport,
} from '../types';
import { sanitizeId } from '../utils/formatters';

interface ProgressReportModalProps {
  booking: ClassBooking | null;
  existingReport?: TrainingProgressReport;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const INTENSITY_LEVELS: IntensityLevel[] = ['Ringan', 'Sedang', 'Tinggi', 'Maksimal'];

export const ProgressReportModal: React.FC<ProgressReportModalProps> = ({
  booking,
  existingReport,
  onClose,
  onSuccess,
}) => {
  const [techniqueScore, setTechniqueScore] = useState(
    existingReport?.techniqueScore ?? 85
  );
  const [staminaScore, setStaminaScore] = useState(
    existingReport?.staminaScore ?? 82
  );
  const [consistencyScore, setConsistencyScore] = useState(
    existingReport?.consistencyScore ?? 88
  );
  const [intensityLevel, setIntensityLevel] = useState<IntensityLevel>(
    existingReport?.intensityLevel ?? 'Tinggi'
  );
  const [caloriesEstimate, setCaloriesEstimate] = useState(
    existingReport?.caloriesEstimate ?? 420
  );
  const [milestoneAchieved, setMilestoneAchieved] = useState(
    existingReport?.milestoneAchieved ?? ''
  );
  const [coachNotes, setCoachNotes] = useState(existingReport?.coachNotes ?? '');
  const [nextFocus, setNextFocus] = useState(existingReport?.nextFocus ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!booking) return null;

  const overallScore = Math.round(
    (Number(techniqueScore) + Number(staminaScore) + Number(consistencyScore)) / 3
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeMilestone = milestoneAchieved
      .trim()
      .slice(0, BLUEPRINT_LIMITS.MILESTONE_MAX);
    const safeNotes = coachNotes.trim().slice(0, BLUEPRINT_LIMITS.COACH_NOTES_MAX);
    const safeNextFocus = nextFocus.trim().slice(0, BLUEPRINT_LIMITS.NEXT_FOCUS_MAX);

    if (safeMilestone.length < 2 || safeNotes.length < 4 || safeNextFocus.length < 2) {
      setErrorMsg('Lengkapi pencapaian, catatan evaluasi, dan fokus sesi berikutnya.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const batch = writeBatch(db);
      const reportRef = doc(db, 'progressReports', booking.id);

      const payload = {
        id: booking.id,
        bookingId: booking.id,
        classId: booking.classId,
        classTitle: booking.classTitle,
        discipline: booking.discipline as SportDiscipline,
        sessionDate: booking.classStartTime,
        userId: booking.userId,
        memberName: booking.memberName,
        instructorId: booking.instructorId,
        instructorUid: booking.instructorUid || '',
        instructorName: booking.instructorName,
        techniqueScore: Math.min(100, Math.max(1, Number(techniqueScore))),
        staminaScore: Math.min(100, Math.max(1, Number(staminaScore))),
        consistencyScore: Math.min(100, Math.max(1, Number(consistencyScore))),
        overallScore: Math.min(100, Math.max(1, overallScore)),
        intensityLevel,
        caloriesEstimate: Math.min(5000, Math.max(0, Number(caloriesEstimate))),
        milestoneAchieved: safeMilestone,
        coachNotes: safeNotes,
        nextFocus: safeNextFocus,
        createdAt: existingReport?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(reportRef, payload);

      if (booking.attendanceStatus === 'registered') {
        batch.update(doc(db, 'bookings', booking.id), {
          attendanceStatus: 'attended',
          updatedAt: serverTimestamp(),
        });
      }

      if (!existingReport) {
        const notifId = sanitizeId(`notif_rep_${booking.id}_${Date.now()}`);
        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          userId: booking.userId,
          title: `Report Virtual Tersedia: ${booking.classTitle}`,
          message: `Coach ${booking.instructorName} telah menerbitkan evaluasi perkembangan sesi Anda dengan skor akhir ${overallScore}/100.`,
          category: 'class_update',
          classId: booking.classId,
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      onSuccess(
        `Report perkembangan latihan untuk ${booking.memberName} berhasil disimpan.`
      );
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `progressReports/${booking.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-xs font-medium text-[#0369A1] mb-0.5">
              {booking.discipline} · {booking.memberName}
            </p>
            <h2
              id="progress-modal-title"
              className="text-lg font-bold text-slate-900 font-display"
            >
              {existingReport
                ? 'Perbarui Report Perkembangan Latihan'
                : 'Isi Report Perkembangan Latihan'}
            </h2>
            <p className="text-xs text-slate-500">{booking.classTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela report"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Teknik (1–100)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={techniqueScore}
                onChange={(e) => setTechniqueScore(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Stamina (1–100)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={staminaScore}
                onChange={(e) => setStaminaScore(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Konsistensi (1–100)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={consistencyScore}
                onChange={(e) => setConsistencyScore(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">
              Skor Rata-rata Sesi (Otomatis)
            </span>
            <span className="font-mono text-base font-bold text-[#0369A1] tabular-nums">
              {overallScore} / 100
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Intensitas Latihan
              </label>
              <select
                value={intensityLevel}
                onChange={(e) => setIntensityLevel(e.target.value as IntensityLevel)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {INTENSITY_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estimasi Kalori (kkal)
              </label>
              <input
                type="number"
                min={0}
                max={5000}
                required
                value={caloriesEstimate}
                onChange={(e) => setCaloriesEstimate(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pencapaian Utama Sesi (Milestone)
            </label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.MILESTONE_MAX}
              value={milestoneAchieved}
              onChange={(e) => setMilestoneAchieved(e.target.value)}
              placeholder="Contoh: Kontrol inti reformer stabil 45 detik penuh"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Catatan Evaluasi Instruktur
            </label>
            <textarea
              rows={3}
              required
              maxLength={BLUEPRINT_LIMITS.COACH_NOTES_MAX}
              value={coachNotes}
              onChange={(e) => setCoachNotes(e.target.value)}
              placeholder="Uraikan perkembangan gerak, postur, kekuatan, serta aspek yang sudah baik..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Fokus Sesi Berikutnya
            </label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.NEXT_FOCUS_MAX}
              value={nextFocus}
              onChange={(e) => setNextFocus(e.target.value)}
              placeholder="Contoh: Tingkatkan beban pegas dan ritme transisi kaki"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Report Virtual'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
