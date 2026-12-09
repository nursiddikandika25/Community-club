import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  QrCode,
  Smartphone,
  Wallet,
  X,
  Calendar,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { PaymentMethod, SportClass, UserProfile } from '../types';
import { DIGITAL_PAYMENT_CHANNELS } from '../constants/sportsData';
import {
  formatDateTimeId,
  formatIdr,
  generateInvoiceCode,
  getMonthKeyFromIso,
  sanitizeId,
} from '../utils/formatters';

interface BookingPaymentModalProps {
  sportClass: SportClass | null;
  userProfile: UserProfile | null;
  alreadyBooked: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const BookingPaymentModal: React.FC<BookingPaymentModalProps> = ({
  sportClass,
  userProfile,
  alreadyBooked,
  onClose,
  onSuccess,
}) => {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('QRIS');
  const [step, setStep] = useState<'select' | 'checkout' | 'done'>('select');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeInvoice, setActiveInvoice] = useState<{
    bookingId: string;
    paymentId: string;
    invoiceCode: string;
    method: PaymentMethod;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!sportClass || !userProfile) return null;

  const canUseCredits = userProfile.remainingCredits >= sportClass.creditCost;
  const bookingId = `${sportClass.id}_${userProfile.uid}`;

  const handleCreateOrder = async () => {
    if (alreadyBooked) {
      setErrorMsg('Anda sudah terdaftar pada jadwal kelas ini.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const invoiceCode = generateInvoiceCode('KNT');
    const paymentId = sanitizeId(`pay_${sportClass.id}_${userProfile.uid}_${Date.now()}`);
    const notifId = sanitizeId(`notif_${sportClass.id}_${userProfile.uid}_${Date.now()}`);
    const monthKey = getMonthKeyFromIso(sportClass.startTime);
    const isCreditPayment = selectedMethod === 'Kredit Member';

    if (isCreditPayment && !canUseCredits) {
      setSubmitting(false);
      setErrorMsg('Kredit member Anda tidak mencukupi. Silakan pilih metode pembayaran digital.');
      return;
    }

    try {
      const batch = writeBatch(db);
      const nextEnrolled = sportClass.enrolledCount + 1;
      const nextClassStatus = nextEnrolled >= sportClass.capacity ? 'full' : 'open';

      batch.set(doc(db, 'bookings', bookingId), {
        id: bookingId,
        classId: sportClass.id,
        classTitle: sportClass.title,
        discipline: sportClass.discipline,
        classStartTime: sportClass.startTime,
        instructorId: sportClass.instructorId,
        instructorUid: sportClass.instructorUid || '',
        instructorName: sportClass.instructorName,
        userId: userProfile.uid,
        memberName: userProfile.displayName,
        amountIdr: isCreditPayment ? 0 : sportClass.priceIdr,
        paymentMethod: selectedMethod,
        paymentStatus: isCreditPayment ? 'paid' : 'pending',
        invoiceCode,
        attendanceStatus: 'registered',
        hasReviewed: false,
        monthKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'classes', sportClass.id), {
        enrolledCount: nextEnrolled,
        status: nextClassStatus,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'payments', paymentId), {
        id: paymentId,
        invoiceCode,
        userId: userProfile.uid,
        memberName: userProfile.displayName,
        type: 'class_booking',
        referenceId: bookingId,
        description: `Pendaftaran: ${sportClass.title}`,
        amountIdr: isCreditPayment ? 0 : sportClass.priceIdr,
        method: selectedMethod,
        status: isCreditPayment ? 'paid' : 'pending',
        monthKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isCreditPayment) {
        batch.update(doc(db, 'users', userProfile.uid), {
          remainingCredits: userProfile.remainingCredits - sportClass.creditCost,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: userProfile.uid,
        title: `Pengingat Jadwal: ${sportClass.title}`,
        message: `Anda terdaftar pada sesi ${sportClass.title} bersama ${sportClass.instructorName} (${formatDateTimeId(sportClass.startTime)}) di ${sportClass.locationRoom}.`,
        category: 'reminder',
        classId: sportClass.id,
        scheduledFor: sportClass.startTime,
        isRead: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      if (isCreditPayment) {
        setStep('done');
        onSuccess(`Pendaftaran ${sportClass.title} berhasil menggunakan kredit member.`);
      } else {
        setActiveInvoice({
          bookingId,
          paymentId,
          invoiceCode,
          method: selectedMethod,
        });
        setStep('checkout');
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? 'Gagal memproses pendaftaran kelas. Pastikan kuota masih tersedia.'
            : 'Terjadi kesalahan saat menyimpan pendaftaran.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDigitalPayment = async () => {
    if (!activeInvoice) return;
    setSubmitting(true);
    setErrorMsg(null);
    const notifId = sanitizeId(`notif_pay_${userProfile.uid}_${Date.now()}`);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', activeInvoice.bookingId), {
        paymentStatus: 'paid',
        paymentMethod: activeInvoice.method,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'payments', activeInvoice.paymentId), {
        status: 'paid',
        method: activeInvoice.method,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: userProfile.uid,
        title: `Pembayaran Lunas (${activeInvoice.invoiceCode})`,
        message: `Pembayaran sebesar ${formatIdr(sportClass.priceIdr)} via ${activeInvoice.method} untuk ${sportClass.title} telah terverifikasi.`,
        category: 'payment',
        classId: sportClass.id,
        scheduledFor: sportClass.startTime,
        isRead: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setStep('done');
      onSuccess(`Pembayaran ${activeInvoice.invoiceCode} terverifikasi lunas.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `payments/${activeInvoice.paymentId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const channelDetail = DIGITAL_PAYMENT_CHANNELS.find((c) => c.method === selectedMethod);

  const handleCopyAccount = () => {
    if (!channelDetail) return;
    void navigator.clipboard?.writeText(channelDetail.accountHint);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-medium text-[#0369A1] mb-1">
              {sportClass.discipline} · {sportClass.level}
            </p>
            <h2
              id="booking-modal-title"
              className="text-xl font-bold text-slate-900 font-display"
            >
              {step === 'select' && 'Pendaftaran & Pembayaran Kelas'}
              {step === 'checkout' && 'Selesaikan Pembayaran Digital'}
              {step === 'done' && 'Pendaftaran Terkonfirmasi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela pendaftaran"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-5 text-sm">
          <p className="font-semibold text-slate-900 mb-1">{sportClass.title}</p>
          <p className="text-xs text-slate-600 mb-2">
            Instruktur {sportClass.instructorName} · {sportClass.locationRoom}
          </p>
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              {formatDateTimeId(sportClass.startTime)}
            </span>
            <span className="font-bold text-slate-900 font-mono tabular-nums">
              {selectedMethod === 'Kredit Member'
                ? `${sportClass.creditCost} Kredit`
                : formatIdr(sportClass.priceIdr)}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {step === 'select' && (
          <>
            {alreadyBooked ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800 mb-4">
                Anda sudah terdaftar pada kelas ini. Cek status pembayaran dan jadwal
                di Dashboard Peserta.
              </div>
            ) : (
              <div className="space-y-4 mb-6">
                <p className="text-xs font-semibold text-slate-700">
                  Pilih Metode Pembayaran
                </p>

                {/* Member Credit Option */}
                <button
                  type="button"
                  disabled={!canUseCredits}
                  onClick={() => setSelectedMethod('Kredit Member')}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    selectedMethod === 'Kredit Member'
                      ? 'border-[#0369A1] bg-sky-50/50'
                      : 'border-slate-200 hover:border-slate-300'
                  } ${!canUseCredits ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center gap-3">
                    <Wallet className="w-4 h-4 text-[#0369A1] shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Kredit Member ({sportClass.creditCost} Kredit)
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        Sisa kredit Anda: {userProfile.remainingCredits} kredit (
                        {userProfile.membershipTier})
                      </p>
                    </div>
                  </div>
                </button>

                {/* Digital Channels */}
                <div className="grid grid-cols-1 gap-2">
                  {DIGITAL_PAYMENT_CHANNELS.map((ch) => (
                    <button
                      key={ch.method}
                      type="button"
                      onClick={() => setSelectedMethod(ch.method)}
                      className={`w-full text-left p-3.5 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        selectedMethod === ch.method
                          ? 'border-[#0369A1] bg-sky-50/50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {ch.method === 'QRIS' ? (
                          <QrCode className="w-4 h-4 text-slate-700 shrink-0" />
                        ) : ch.method.startsWith('VA') ? (
                          <CreditCard className="w-4 h-4 text-slate-700 shrink-0" />
                        ) : (
                          <Smartphone className="w-4 h-4 text-slate-700 shrink-0" />
                        )}
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {ch.label}
                          </p>
                          <p className="text-xs text-slate-500">{ch.sublabel}</p>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                        {formatIdr(sportClass.priceIdr)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              {!alreadyBooked && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCreateOrder}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Memproses...'
                    : selectedMethod === 'Kredit Member'
                      ? 'Konfirmasi Daftar dengan Kredit'
                      : 'Buat Tagihan & Lanjut Bayar'}
                </button>
              )}
            </div>
          </>
        )}

        {step === 'checkout' && activeInvoice && (
          <div className="space-y-5">
            <div className="border border-slate-200 rounded-lg p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
                <span>Nomor Invoice</span>
                <span className="font-mono font-semibold text-slate-900">
                  {activeInvoice.invoiceCode}
                </span>
              </div>

              {activeInvoice.method === 'QRIS' ? (
                <div className="flex flex-col items-center py-3">
                  <svg
                    viewBox="0 0 120 120"
                    className="w-36 h-36 border border-slate-200 rounded-lg p-2 bg-white mb-3"
                    aria-label="Kode QRIS Pembayaran"
                  >
                    <rect x="8" y="8" width="28" height="28" fill="#0F172A" />
                    <rect x="13" y="13" width="18" height="18" fill="#FFFFFF" />
                    <rect x="17" y="17" width="10" height="10" fill="#0F172A" />
                    <rect x="84" y="8" width="28" height="28" fill="#0F172A" />
                    <rect x="89" y="13" width="18" height="18" fill="#FFFFFF" />
                    <rect x="93" y="17" width="10" height="10" fill="#0F172A" />
                    <rect x="8" y="84" width="28" height="28" fill="#0F172A" />
                    <rect x="13" y="89" width="18" height="18" fill="#FFFFFF" />
                    <rect x="17" y="93" width="10" height="10" fill="#0F172A" />
                    <rect x="44" y="12" width="8" height="8" fill="#0F172A" />
                    <rect x="56" y="12" width="12" height="8" fill="#0F172A" />
                    <rect x="44" y="26" width="16" height="8" fill="#0F172A" />
                    <rect x="12" y="44" width="12" height="10" fill="#0F172A" />
                    <rect x="32" y="46" width="18" height="10" fill="#0F172A" />
                    <rect x="58" y="44" width="14" height="14" fill="#0F172A" />
                    <rect x="80" y="44" width="12" height="8" fill="#0F172A" />
                    <rect x="98" y="48" width="12" height="12" fill="#0F172A" />
                    <rect x="44" y="64" width="10" height="14" fill="#0F172A" />
                    <rect x="62" y="66" width="18" height="10" fill="#0F172A" />
                    <rect x="86" y="66" width="18" height="14" fill="#0F172A" />
                    <rect x="46" y="88" width="14" height="10" fill="#0F172A" />
                    <rect x="68" y="86" width="12" height="14" fill="#0F172A" />
                    <rect x="88" y="90" width="20" height="16" fill="#0F172A" />
                  </svg>
                  <p className="text-xs text-slate-600 text-center">
                    Pindai QRIS di atas dengan aplikasi perbankan atau e-wallet Anda.
                  </p>
                </div>
              ) : (
                <div className="py-2">
                  <p className="text-xs text-slate-500 mb-1">
                    Tujuan Pembayaran ({activeInvoice.method})
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {channelDetail?.accountHint || activeInvoice.invoiceCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyAccount}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0369A1] hover:underline cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copied ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-sm">
                <span className="text-slate-600">Total Tagihan</span>
                <span className="font-bold text-slate-900 font-mono tabular-nums">
                  {formatIdr(sportClass.priceIdr)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  onSuccess(`Tagihan ${activeInvoice.invoiceCode} disimpan sebagai Tertunda.`);
                  onClose();
                }}
                className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Bayar Nanti
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDigitalPayment}
                className="w-full sm:w-auto px-5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Memverifikasi...' : 'Konfirmasi Pembayaran Lunas'}
              </button>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="py-4 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-900 font-display mb-1">
              Kursi Latihan Anda Telah Terdaftar
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              Pengingat jadwal otomatis telah ditambahkan ke pusat notifikasi Anda.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Selesai
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
