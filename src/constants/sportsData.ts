import type {
  ClassLevel,
  MembershipTier,
  PaymentMethod,
  SportDiscipline,
} from '../types';

export const HERO_IMAGE_PATH =
  '/src/assets/images/hero_sports_academy_1796806152114.jpg';

export const DISCIPLINE_IMAGES: Record<SportDiscipline, string> = {
  'Pilates & Core': '/src/assets/images/sport_pilates_studio_1796806152931.jpg',
  'Muay Thai & Boxing': '/src/assets/images/sport_muaythai_ring_1796806153597.jpg',
  'Tennis & Padel': '/src/assets/images/sport_tennis_court_1796806152604.jpg',
  'Renang & Akuatik': '/src/assets/images/sport_swimming_pool_1796806154356.jpg',
  'Strength & Conditioning': '/src/assets/images/sport_strength_lab_1796806153029.jpg',
};

export const IMAGE_KEY_TO_PATH: Record<string, string> = {
  pilates: DISCIPLINE_IMAGES['Pilates & Core'],
  muaythai: DISCIPLINE_IMAGES['Muay Thai & Boxing'],
  tennis: DISCIPLINE_IMAGES['Tennis & Padel'],
  swimming: DISCIPLINE_IMAGES['Renang & Akuatik'],
  strength: DISCIPLINE_IMAGES['Strength & Conditioning'],
};

export const DISCIPLINE_LIST: SportDiscipline[] = [
  'Pilates & Core',
  'Muay Thai & Boxing',
  'Tennis & Padel',
  'Renang & Akuatik',
  'Strength & Conditioning',
];

export const DISCIPLINE_DESCRIPTIONS: Record<SportDiscipline, string> = {
  'Pilates & Core': 'Postur, fleksibilitas tulang belakang, dan kontrol otot inti berbasis reformer.',
  'Muay Thai & Boxing': 'Teknik pukulan, tendangan, footwork, serta kardio intensitas tinggi.',
  'Tennis & Padel': 'Presisi pukulan forehand, servis, dan strategi permainan ganda di lapangan.',
  'Renang & Akuatik': 'Efisiensi kayuhan, teknik pernapasan, dan daya tahan lintasan 25m.',
  'Strength & Conditioning': 'Latihan beban terukur, kekuatan fungsional, dan peningkatan performa atletik.',
};

export const DISCIPLINE_IMAGE_KEY: Record<SportDiscipline, string> = {
  'Pilates & Core': 'pilates',
  'Muay Thai & Boxing': 'muaythai',
  'Tennis & Padel': 'tennis',
  'Renang & Akuatik': 'swimming',
  'Strength & Conditioning': 'strength',
};

export const CLASS_LEVELS: ClassLevel[] = [
  'Semua Level',
  'Pemula',
  'Menengah',
  'Lanjutan',
];

export interface MembershipPackage {
  tier: MembershipTier;
  audienceLabel: string;
  priceIdr: number;
  creditsIncluded: number;
  validityDays: number;
  summary: string;
  highlights: string[];
}

export const MEMBERSHIP_PACKAGES: MembershipPackage[] = [
  {
    tier: 'Reguler',
    audienceLabel: 'Untuk peserta baru & latihan mingguan',
    priceIdr: 0,
    creditsIncluded: 2,
    validityDays: 30,
    summary: 'Paket dasar otomatis saat pendaftaran akun peserta.',
    highlights: [
      '2 kredit sesi percobaan saat aktivasi akun',
      'Akses booking seluruh kelas olahraga',
      'Notifikasi pengingat jadwal otomatis',
    ],
  },
  {
    tier: 'Pro Atlet',
    audienceLabel: 'Untuk latihan rutin 2–3 kali seminggu',
    priceIdr: 890000,
    creditsIncluded: 8,
    validityDays: 30,
    summary: '8 kredit sesi per bulan untuk semua cabang olahraga.',
    highlights: [
      '8 kredit kelas aktif selama 30 hari',
      'Hemat hingga 22% dibanding bayar per sesi',
      'Prioritas daftar kelas hingga 7 hari sebelumnya',
    ],
  },
  {
    tier: 'Elite Club',
    audienceLabel: 'Untuk latihan intensif lintas disiplin',
    priceIdr: 1490000,
    creditsIncluded: 16,
    validityDays: 30,
    summary: '16 kredit sesi per bulan dengan akses konsultasi instruktur.',
    highlights: [
      '16 kredit kelas aktif selama 30 hari',
      'Prioritas daftar kelas hingga 14 hari sebelumnya',
      'Evaluasi progres bulanan bersama pelatih',
    ],
  },
];

export interface PaymentChannelInfo {
  method: Exclude<PaymentMethod, 'Kredit Member'>;
  label: string;
  sublabel: string;
  accountHint: string;
}

export const DIGITAL_PAYMENT_CHANNELS: PaymentChannelInfo[] = [
  {
    method: 'QRIS',
    label: 'QRIS Instan',
    sublabel: 'Scan kode QR dari semua bank & dompet digital',
    accountHint: 'ID Merchant: KINETIKA-STUDIO-01',
  },
  {
    method: 'VA BCA',
    label: 'BCA Virtual Account',
    sublabel: 'Verifikasi otomatis tanpa unggah bukti transfer',
    accountHint: '88019 0812 4400 7721',
  },
  {
    method: 'VA Mandiri',
    label: 'Mandiri Virtual Account',
    sublabel: 'Mendukung Livin by Mandiri & ATM',
    accountHint: '89508 0812 4400 7721',
  },
  {
    method: 'GoPay',
    label: 'GoPay',
    sublabel: 'Pembayaran langsung melalui aplikasi Gojek',
    accountHint: 'Tautkan nomor GoPay terdaftar',
  },
  {
    method: 'OVO',
    label: 'OVO Cash',
    sublabel: 'Konfirmasi push notification ke ponsel Anda',
    accountHint: 'Tautkan nomor OVO aktif',
  },
];

function futureIso(daysFromNow: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function buildInitialSeedPayload() {
  const instructors = [
    {
      id: 'inst_nadia_pilates',
      name: 'Nadia Kusuma',
      discipline: 'Pilates & Core' as SportDiscipline,
      headline: 'Spesialis Reformer Pilates & Koreksi Postur',
      certification: 'STOTT Pilates Certified Lead Instructor',
      experienceYears: 8,
      bio: 'Berpengalaman membimbing atlet dan pekerja profesional memperbaiki stabilitas otot inti, mobilitas pinggul, serta pemulihan cedera ringan.',
      ratingAvg: 4.9,
      ratingCount: 28,
      isActive: true,
      imageKey: 'pilates',
    },
    {
      id: 'inst_bima_muaythai',
      name: 'Bima Pratama',
      discipline: 'Muay Thai & Boxing' as SportDiscipline,
      headline: 'Pelatih Muay Thai & Conditioning Kompetitif',
      certification: 'KRU Muay Thai Level 3 & NASM-CPT',
      experienceYears: 10,
      bio: 'Mantan petarung nasional kelas ringan yang berfokus pada akurasi kombinasi pukulan, pertahanan clinch, dan daya tahan kardiovaskular.',
      ratingAvg: 4.8,
      ratingCount: 34,
      isActive: true,
      imageKey: 'muaythai',
    },
    {
      id: 'inst_rama_tennis',
      name: 'Rama Wijaya',
      discipline: 'Tennis & Padel' as SportDiscipline,
      headline: 'Pelatih Utama Tennis Lapangan Keras & Padel',
      certification: 'ITF Level 2 Coaching & Padel Pro Coach',
      experienceYears: 9,
      bio: 'Membantu pemain pemula hingga kompetitif menyempurnakan biomekanika servis, konsistensi reli baseline, dan taktik ganda.',
      ratingAvg: 4.9,
      ratingCount: 22,
      isActive: true,
      imageKey: 'tennis',
    },
    {
      id: 'inst_sinta_renang',
      name: 'Sinta Mahendra',
      discipline: 'Renang & Akuatik' as SportDiscipline,
      headline: 'Pelatih Teknik Gaya Bebas & Triathlon Swim',
      certification: 'PRSI Accredited Coach & ASCA Level 2',
      experienceYears: 11,
      bio: 'Fokus pada efisiensi gerak di air, kontrol ritme pernapasan bilateral, dan persiapan renang jarak menengah.',
      ratingAvg: 4.7,
      ratingCount: 19,
      isActive: true,
      imageKey: 'swimming',
    },
    {
      id: 'inst_dimas_strength',
      name: 'Dimas Hartono',
      discipline: 'Strength & Conditioning' as SportDiscipline,
      headline: 'Pelatih Kekuatan Fungsional & Barbell Performance',
      certification: 'CSCS (NSCA) & Olympic Lifting Level 1',
      experienceYears: 7,
      bio: 'Merancang program hipertrofi terstruktur, teknik angkat beban aman, dan peningkatan kekuatan eksplosif untuk semua level.',
      ratingAvg: 4.8,
      ratingCount: 25,
      isActive: true,
      imageKey: 'strength',
    },
  ];

  const classes = [
    {
      id: 'cls_pilates_morning',
      title: 'Reformer Core & Spine Alignment',
      discipline: 'Pilates & Core' as SportDiscipline,
      instructorId: 'inst_nadia_pilates',
      instructorName: 'Nadia Kusuma',
      level: 'Semua Level' as ClassLevel,
      startTime: futureIso(0, 18, 30),
      durationMinutes: 55,
      locationRoom: 'Studio Reformer A',
      capacity: 10,
      enrolledCount: 7,
      priceIdr: 220000,
      creditCost: 1,
      status: 'open' as const,
      description: 'Latihan penguatan otot inti mendalam menggunakan mesin reformer untuk meningkatkan keseimbangan dan kelenturan tulang belakang.',
      imageKey: 'pilates',
    },
    {
      id: 'cls_muaythai_bagwork',
      title: 'Muay Thai Pad & Heavy Bag Conditioning',
      discipline: 'Muay Thai & Boxing' as SportDiscipline,
      instructorId: 'inst_bima_muaythai',
      instructorName: 'Bima Pratama',
      level: 'Menengah' as ClassLevel,
      startTime: futureIso(1, 7, 0),
      durationMinutes: 60,
      locationRoom: 'Arena Ring Lt. 2',
      capacity: 14,
      enrolledCount: 10,
      priceIdr: 185000,
      creditCost: 1,
      status: 'open' as const,
      description: 'Kombinasi 8 titik serangan khas Muay Thai, latihan pad berpasangan, dan interval kardio penutup berintensitas tinggi.',
      imageKey: 'muaythai',
    },
    {
      id: 'cls_tennis_serve',
      title: 'Tennis Forehand Precision & Serve Clinic',
      discipline: 'Tennis & Padel' as SportDiscipline,
      instructorId: 'inst_rama_tennis',
      instructorName: 'Rama Wijaya',
      level: 'Pemula' as ClassLevel,
      startTime: futureIso(1, 16, 30),
      durationMinutes: 75,
      locationRoom: 'Lapangan Hardcourt 1',
      capacity: 8,
      enrolledCount: 5,
      priceIdr: 260000,
      creditCost: 1,
      status: 'open' as const,
      description: 'Klinik teknik dasar grip, ayunan forehand modern, penempatan bola servis, dan simulasi reli terarah.',
      imageKey: 'tennis',
    },
    {
      id: 'cls_swim_endurance',
      title: 'Freestyle Efficiency & Lap Endurance',
      discipline: 'Renang & Akuatik' as SportDiscipline,
      instructorId: 'inst_sinta_renang',
      instructorName: 'Sinta Mahendra',
      level: 'Menengah' as ClassLevel,
      startTime: futureIso(2, 6, 30),
      durationMinutes: 60,
      locationRoom: 'Kolam Akuatik 25m',
      capacity: 12,
      enrolledCount: 8,
      priceIdr: 195000,
      creditCost: 1,
      status: 'open' as const,
      description: 'Koreksi posisi kepala dan pinggul saat gaya bebas, drill tarikan lengan bawah air, serta set interval daya tahan.',
      imageKey: 'swimming',
    },
    {
      id: 'cls_strength_barbell',
      title: 'Foundational Barbell & Metabolic Turf',
      discipline: 'Strength & Conditioning' as SportDiscipline,
      instructorId: 'inst_dimas_strength',
      instructorName: 'Dimas Hartono',
      level: 'Semua Level' as ClassLevel,
      startTime: futureIso(2, 18, 0),
      durationMinutes: 60,
      locationRoom: 'Strength Lab & Turf',
      capacity: 12,
      enrolledCount: 9,
      priceIdr: 175000,
      creditCost: 1,
      status: 'open' as const,
      description: 'Penguasaan pola gerak squat, deadlift, dan overhead press dilanjutkan sirkuit sled push di lintasan turf.',
      imageKey: 'strength',
    },
    {
      id: 'cls_padel_doubles',
      title: 'Padel Doubles Tactics & Net Play',
      discipline: 'Tennis & Padel' as SportDiscipline,
      instructorId: 'inst_rama_tennis',
      instructorName: 'Rama Wijaya',
      level: 'Lanjutan' as ClassLevel,
      startTime: futureIso(3, 19, 0),
      durationMinutes: 90,
      locationRoom: 'Lapangan Padel Kaca A',
      capacity: 8,
      enrolledCount: 6,
      priceIdr: 280000,
      creditCost: 2,
      status: 'open' as const,
      description: 'Strategi transisi dari kaca belakang ke area net, pukulan bandeja, dan komunikasi pasangan ganda.',
      imageKey: 'tennis',
    },
  ];

  const historicalData = [
    {
      bookingId: 'hist_dec_01',
      paymentId: 'pay_dec_01',
      classId: 'cls_pilates_morning',
      classTitle: 'Reformer Core & Spine Alignment',
      discipline: 'Pilates & Core' as SportDiscipline,
      classStartTime: '2026-12-03T18:30:00.000Z',
      instructorId: 'inst_nadia_pilates',
      instructorName: 'Nadia Kusuma',
      memberName: 'Aulia Putri',
      amountIdr: 220000,
      method: 'QRIS' as PaymentMethod,
      invoiceCode: 'KNT-2612-A104',
      monthKey: '2026-12',
      attendanceStatus: 'attended' as const,
      reviewRating: 5,
      reviewComment: 'Instruksi postur dari Coach Nadia sangat detail dan mudah diikuti meski kelas penuh.',
      progress: {
        techniqueScore: 88,
        staminaScore: 84,
        consistencyScore: 91,
        overallScore: 88,
        intensityLevel: 'Sedang' as const,
        caloriesEstimate: 310,
        milestoneAchieved: 'Stabilitas panggul netral pada seri footwork reformer',
        coachNotes: 'Kontrol napas diafragma membaik signifikan dibanding sesi awal. Bahu sudah rileks saat menahan beban pegas.',
        nextFocus: 'Tingkatkan resistensi pegas ke medium untuk seri hundred dan plank kontrol.',
      },
    },
    {
      bookingId: 'hist_dec_02',
      paymentId: 'pay_dec_02',
      classId: 'cls_muaythai_bagwork',
      classTitle: 'Muay Thai Pad & Heavy Bag Conditioning',
      discipline: 'Muay Thai & Boxing' as SportDiscipline,
      classStartTime: '2026-12-05T07:00:00.000Z',
      instructorId: 'inst_bima_muaythai',
      instructorName: 'Bima Pratama',
      memberName: 'Reza Mahardika',
      amountIdr: 185000,
      method: 'GoPay' as PaymentMethod,
      invoiceCode: 'KNT-2612-B209',
      monthKey: '2026-12',
      attendanceStatus: 'attended' as const,
      reviewRating: 5,
      reviewComment: 'Ritme latihan pas, koreksi tendangan langsung terasa bedanya di ronde kedua.',
      progress: {
        techniqueScore: 84,
        staminaScore: 90,
        consistencyScore: 86,
        overallScore: 87,
        intensityLevel: 'Maksimal' as const,
        caloriesEstimate: 640,
        milestoneAchieved: 'Kombinasi jab-cross-roundhouse kick tanpa menurunkan guard',
        coachNotes: 'Kecepatan rotasi pinggul pada tendangan kanan meningkat tajam dan pemulihan detak jantung antar ronde sangat baik.',
        nextFocus: 'Pertahankan pivot kaki tumpu pada switch kick dan variasi teep jarak dekat.',
      },
    },
    {
      bookingId: 'hist_dec_03',
      paymentId: 'pay_dec_03',
      classId: 'cls_tennis_serve',
      classTitle: 'Tennis Forehand Precision & Serve Clinic',
      discipline: 'Tennis & Padel' as SportDiscipline,
      classStartTime: '2026-12-06T16:30:00.000Z',
      instructorId: 'inst_rama_tennis',
      instructorName: 'Rama Wijaya',
      memberName: 'Kevin Tanoto',
      amountIdr: 260000,
      method: 'VA BCA' as PaymentMethod,
      invoiceCode: 'KNT-2612-C318',
      monthKey: '2026-12',
      attendanceStatus: 'attended' as const,
      reviewRating: 5,
      reviewComment: 'Servis saya jauh lebih konsisten setelah sesi bersama Coach Rama.',
      progress: {
        techniqueScore: 92,
        staminaScore: 86,
        consistencyScore: 89,
        overallScore: 89,
        intensityLevel: 'Tinggi' as const,
        caloriesEstimate: 480,
        milestoneAchieved: 'Akurasi servis pertama mencapai 76% ke kotak target',
        coachNotes: 'Toss bola lebih konsisten di atas bahu kanan sehingga titik kontak raket menghasilkan topspin yang bersih.',
        nextFocus: 'Latih split-step lebih cepat saat transisi menuju net volley.',
      },
    },
    {
      bookingId: 'hist_nov_01',
      paymentId: 'pay_nov_01',
      classId: 'cls_strength_barbell',
      classTitle: 'Foundational Barbell & Metabolic Turf',
      discipline: 'Strength & Conditioning' as SportDiscipline,
      classStartTime: '2026-11-18T18:00:00.000Z',
      instructorId: 'inst_dimas_strength',
      instructorName: 'Dimas Hartono',
      memberName: 'Bagas Santoso',
      amountIdr: 175000,
      method: 'OVO' as PaymentMethod,
      invoiceCode: 'KNT-2611-D412',
      monthKey: '2026-11',
      attendanceStatus: 'attended' as const,
      reviewRating: 5,
      reviewComment: 'Program barbell sangat terstruktur, aman untuk punggung bawah.',
      progress: {
        techniqueScore: 83,
        staminaScore: 81,
        consistencyScore: 84,
        overallScore: 83,
        intensityLevel: 'Tinggi' as const,
        caloriesEstimate: 510,
        milestoneAchieved: 'Kedalaman back squat penuh dengan punggung netral',
        coachNotes: 'Bracing perut sangat solid pada 5 set kerja. Kecepatan dorong sled di lintasan turf tetap stabil hingga akhir.',
        nextFocus: 'Naikkan beban kerja back squat sebesar 2.5 kg di tiap sisi.',
      },
    },
    {
      bookingId: 'hist_nov_02',
      paymentId: 'pay_nov_02',
      classId: 'cls_swim_endurance',
      classTitle: 'Freestyle Efficiency & Lap Endurance',
      discipline: 'Renang & Akuatik' as SportDiscipline,
      classStartTime: '2026-11-24T06:30:00.000Z',
      instructorId: 'inst_sinta_renang',
      instructorName: 'Sinta Mahendra',
      memberName: 'Clarissa Wijaya',
      amountIdr: 195000,
      method: 'VA Mandiri' as PaymentMethod,
      invoiceCode: 'KNT-2611-E507',
      monthKey: '2026-11',
      attendanceStatus: 'attended' as const,
      reviewRating: 4,
      reviewComment: 'Kolam bersih dan drill napas bilateral dari Coach Sinta sangat membantu.',
      progress: {
        techniqueScore: 80,
        staminaScore: 78,
        consistencyScore: 82,
        overallScore: 80,
        intensityLevel: 'Sedang' as const,
        caloriesEstimate: 430,
        milestoneAchieved: 'Menyelesaikan 800m gaya bebas dengan pola napas 3 kayuhan',
        coachNotes: 'Posisi kepala sudah sejajar permukaan air sehingga hambatan berkurang. Fase catch lengan kiri semakin halus.',
        nextFocus: 'Fokus memperpanjang glide sebelum tarikan dan flip turn lebih rapat.',
      },
    },
  ];

  return { instructors, classes, historicalData };
}
