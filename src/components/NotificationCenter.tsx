import React from 'react';
import { Bell, CheckCheck, Clock, CreditCard, Info } from 'lucide-react';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { ClassBooking, ReminderNotification } from '../types';
import { formatDateTimeId, getReminderWindowLabel } from '../utils/formatters';

interface NotificationCenterProps {
  notifications: ReminderNotification[];
  upcomingBookings: ClassBooking[];
  userId: string;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  upcomingBookings,
  userId,
}) => {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.slice(0, 20).forEach((item) => {
        batch.update(doc(db, 'notifications', item.id), {
          isRead: true,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/batch_${userId}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Automatic Upcoming Schedule Reminder Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-display">
              Pengingat Jadwal Latihan Mendatang
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ringkasan sesi aktif Anda yang berlangsung dalam waktu dekat
            </p>
          </div>
          <Clock className="w-5 h-5 text-[#0369A1]" />
        </div>

        {upcomingBookings.length === 0 ? (
          <p className="text-sm text-slate-600">
            Belum ada jadwal kelas mendatang. Daftar kelas di katalog untuk menerima
            pengingat otomatis.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {upcomingBookings.map((bk) => {
              const windowInfo = getReminderWindowLabel(bk.classStartTime);
              return (
                <div
                  key={bk.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {bk.classTitle}
                    </p>
                    <p className="text-xs text-slate-500">
                      Coach {bk.instructorName} ·{' '}
                      <span className="tabular-nums">
                        {formatDateTimeId(bk.classStartTime)}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      windowInfo.isUpcomingSoon ? 'text-[#0369A1]' : 'text-slate-600'
                    }`}
                  >
                    {windowInfo.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Persisted Notification Feed */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900 font-display">
              Kotak Masuk Notifikasi
            </h3>
            {unreadCount > 0 && (
              <span className="text-xs font-medium text-[#0369A1] tabular-nums">
                · {unreadCount} belum dibaca
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] hover:underline cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Tandai semua dibaca</span>
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-slate-600 py-4">
            Belum ada notifikasi pengingat atau pembayaran.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((notif) => (
              <div
                key={notif.id}
                className={`py-4 flex items-start justify-between gap-4 ${
                  notif.isRead ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 text-slate-500">
                    {notif.category === 'payment' ? (
                      <CreditCard className="w-4 h-4 text-emerald-700" />
                    ) : notif.category === 'reminder' ? (
                      <Clock className="w-4 h-4 text-[#0369A1]" />
                    ) : (
                      <Info className="w-4 h-4 text-slate-600" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {notif.title}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                      {notif.message}
                    </p>
                  </div>
                </div>

                {!notif.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(notif.id)}
                    className="text-xs font-semibold text-[#0369A1] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tandai dibaca
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
