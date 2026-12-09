import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MembershipTier, PaymentMethod, UserProfile } from '../types';
import {
  DIGITAL_PAYMENT_CHANNELS,
  MEMBERSHIP_PACKAGES,
} from '../constants/sportsData';
import {
  formatIdr,
  generateInvoiceCode,
  getMonthKeyFromIso,
  sanitizeId,
} from '../utils/formatters';

interface TopupModalProps {
  isOpen: boolean;
  initialTier: MembershipTier;
  userProfile: UserProfile | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const TopupModal: React.FC<TopupModalProps> = ({
  isOpen,
  initialTier,
  userProfile,
  onClose,
  onSuccess,
}) => {
  const paidPackages = MEMBERSHIP_PACKAGES.filter((p) => p.priceIdr > 0);
  const [selectedTier, setSelectedTier] = useState<MembershipTier>(
    initialTier === 'Reguler' ? 'Pro Atlet' : initialTier
  );
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'Kredit Member'>>('QRIS');
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  if (!isOpen || !userProfile) return null;

  const pkg =
    paidPackages.find((p) => p.tier === selectedTier) || paidPackages[0];

  const handleCheckout = async () => {
    setSubmitting(true);
    const paymentId = sanitizeId(`topup_${userProfile.uid}_${Date.now()}`);
    const notifId = sanitizeId(`notif_topup_${userProfile.uid}_${Date.now()}`);
    const invoiceCode = generateInvoiceCode('MBR');
    const expiresDate = new Date();
    expiresDate.setDate(expiresDate.getDate() + pkg.validityDays);
    const monthKey = getMonthKeyFromIso(new Date().toISOString());
    const nextCredits = Math.min(500, userProfile.remainingCredits + pkg.creditsIncluded);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'payments', paymentId), {
        id: paymentId,
        invoiceCode,
        userId: userProfile.uid,
        memberName: userProfile.displayName,
        type: 'membership_topup',
        referenceId: pkg.tier,
        description: `Aktivasi Paket ${pkg.tier} (+${pkg.creditsIncluded} Kredit)`,
        amountIdr: pkg.priceIdr,
        method,
        status: 'paid',
        monthKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'users', userProfile.uid), {
        membershipTier: pkg.tier,
        membershipStatus: 'active',
        remainingCredits: nextCredits,
        membershipExpiresAt: expiresDate.toISOString(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: userProfile.uid,
        title: `Paket ${pkg.tier} Aktif (${invoiceCode})`,
        message: `Penambahan ${pkg.creditsIncluded} kredit latihan berhasil dibayar melalui ${method}. Total kredit Anda kini ${nextCredits}.`,
        category: 'payment',
        isRead: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setCompleted(true);
      onSuccess(`Paket ${pkg.tier} (+${pkg.creditsIncluded} kredit) berhasil diaktifkan.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userProfile.uid}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topup-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2
              id="topup-modal-title"
              className="text-xl font-bold text-slate-900 font-display"
            >
              Aktivasi Paket Membership
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kredit langsung masuk ke saldo akun Anda setelah pembayaran
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela paket"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {completed ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-900 font-display mb-1">
              Membership {pkg.tier} Aktif
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              +{pkg.creditsIncluded} kredit telah ditambahkan ke akun Anda.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Kembali ke Dashboard
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              {paidPackages.map((item) => (
                <button
                  key={item.tier}
                  type="button"
                  onClick={() => setSelectedTier(item.tier)}
                  className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                    selectedTier === item.tier
                      ? 'border-[#0369A1] bg-sky-50/50'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">{item.tier}</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#0369A1] my-1">
                    {formatIdr(item.priceIdr)}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    +{item.creditsIncluded} Kredit · {item.validityDays} Hari
                  </p>
                </button>
              ))}
            </div>

            <div className="mb-6">
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Metode Pembayaran Digital
              </label>
              <select
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as Exclude<PaymentMethod, 'Kredit Member'>)
                }
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                {DIGITAL_PAYMENT_CHANNELS.map((ch) => (
                  <option key={ch.method} value={ch.method}>
                    {ch.label} — {ch.accountHint}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Total Pembayaran</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  {formatIdr(pkg.priceIdr)}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleCheckout}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Memproses...' : 'Bayar & Aktifkan Paket'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
