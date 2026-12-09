import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  type ClassBooking,
  type InstructorProfile,
} from '../types';

interface ReviewModalProps {
  booking: ClassBooking | null;
  instructor: InstructorProfile | undefined;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  booking,
  instructor,
  onClose,
  onSuccess,
}) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!booking) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = comment.trim().slice(0, BLUEPRINT_LIMITS.COMMENT_MAX);
    if (trimmed.length < 4) {
      setErrorMsg('Tuliskan ulasan minimal 4 karakter.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'reviews', booking.id), {
        id: booking.id,
        bookingId: booking.id,
        classId: booking.classId,
        classTitle: booking.classTitle,
        instructorId: booking.instructorId,
        instructorName: booking.instructorName,
        userId: booking.userId,
        memberName: booking.memberName,
        rating,
        comment: trimmed,
        createdAt: serverTimestamp(),
      });

      batch.update(doc(db, 'bookings', booking.id), {
        hasReviewed: true,
        updatedAt: serverTimestamp(),
      });

      if (instructor) {
        const nextCount = instructor.ratingCount + 1;
        const nextAvg = Number(
          (
            (instructor.ratingAvg * instructor.ratingCount + rating) /
            nextCount
          ).toFixed(2)
        );
        batch.update(doc(db, 'instructors', instructor.id), {
          ratingAvg: nextAvg,
          ratingCount: nextCount,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      onSuccess(`Terima kasih, ulasan untuk Coach ${booking.instructorName} telah disimpan.`);
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `reviews/${booking.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2
              id="review-modal-title"
              className="text-lg font-bold text-slate-900 font-display"
            >
              Ulasan Instruktur
            </h2>
            <p className="text-xs text-slate-500">
              {booking.classTitle} · Coach {booking.instructorName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela ulasan"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Penilaian Bintang
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-label={`Beri ${value} bintang`}
                  className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 ${
                      value <= rating
                        ? 'text-amber-500 fill-amber-500'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="text-sm font-semibold text-slate-800 ml-2 tabular-nums">
                {rating} / 5
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="review-comment"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Pengalaman Latihan Anda
            </label>
            <textarea
              id="review-comment"
              rows={4}
              maxLength={BLUEPRINT_LIMITS.COMMENT_MAX}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Bagikan kesan mengenai penyampaian materi, teknik, dan suasana kelas..."
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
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
              {submitting ? 'Mengirim...' : 'Kirim Ulasan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
