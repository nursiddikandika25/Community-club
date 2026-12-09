import React, { useState } from 'react';
import { X, ShieldCheck, UserCheck, Dumbbell } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onGoogleLogin,
}) => {
  const [selectedPortal, setSelectedPortal] = useState<'member' | 'instructor'>('member');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await onGoogleLogin();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Gagal masuk dengan Google. Pastikan pop-up diizinkan oleh browser.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2
              id="auth-modal-title"
              className="text-xl font-bold text-slate-900 font-display"
            >
              Masuk ke Akun Kinetika
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Akses terpisah untuk Peserta, Instruktur, dan Admin
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela login"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role Portal Selector */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg mb-5">
          <button
            type="button"
            onClick={() => setSelectedPortal('member')}
            className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              selectedPortal === 'member'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Akun Peserta</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedPortal('instructor')}
            className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              selectedPortal === 'instructor'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Dumbbell className="w-3.5 h-3.5" />
            <span>Akun Instruktur</span>
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-5 text-xs text-slate-600 leading-relaxed space-y-2">
          {selectedPortal === 'member' ? (
            <>
              <p className="font-semibold text-slate-900">
                Dashboard Peserta &amp; Member
              </p>
              <p>
                Daftar kelas olahraga online, selesaikan pembayaran digital (QRIS /
                Virtual Account / E-Wallet), terima pengingat jadwal otomatis, dan kirim
                ulasan untuk instruktur. Akun baru mendapatkan 2 kredit percobaan.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-slate-900">
                Dashboard Instruktur Spesialis
              </p>
              <p>
                Kelola jadwal kelas bidang olahraga Anda, catat presensi peserta, kirim
                pengingat sesi, dan pantau ulasan rating peserta. Jika akun Anda belum
                berstatus instruktur, Anda dapat mengajukan aktivasi di halaman profil
                untuk disetujui Admin.
              </p>
            </>
          )}
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleSignIn}
          className="w-full py-3 px-4 bg-[#0F172A] text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
        >
          <span>{loading ? 'Menghubungkan Akun...' : 'Lanjutkan dengan Google'}</span>
        </button>

        <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            Login terautentikasi oleh Firebase Auth. Admin terotorisasi otomatis masuk
            ke Laporan Bulanan &amp; Manajemen.
          </span>
        </div>
      </div>
    </div>
  );
};
