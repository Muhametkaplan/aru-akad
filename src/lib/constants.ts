import type {
  AcademicTitle,
  BloomLevel,
  ExamType,
  QuestionType,
  RoleType,
  ThresholdStatus,
} from "../types/domain";

export const BLOOM_LEVELS: {
  level: BloomLevel;
  shortLabel: string;
  fullLabel: string;
  description: string;
  colorClass: string;
}[] = [
  {
    level: 1,
    shortLabel: "1-Hatırla",
    fullLabel: "1 - Hatırlama",
    description: "Temel kavram, tanım ve olguları geri çağırma",
    colorClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  {
    level: 2,
    shortLabel: "2-Anla",
    fullLabel: "2 - Anlama",
    description: "Bilgiyi yorumlama, özetleme ve açıklama",
    colorClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  {
    level: 3,
    shortLabel: "3-Uygula",
    fullLabel: "3 - Uygulama",
    description: "Yöntem ve kuralları yeni durumlara uygulama",
    colorClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    level: 4,
    shortLabel: "4-Analiz Et",
    fullLabel: "4 - Analiz Etme",
    description: "Bileşenlere ayırma, neden-sonuç ilişkisi kurma",
    colorClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    level: 5,
    shortLabel: "5-Değerlendir",
    fullLabel: "5 - Değerlendirme",
    description: "Ölçütlere göre yargıya varma ve eleştirel karar",
    colorClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    level: 6,
    shortLabel: "6-Yarat/Oluştur",
    fullLabel: "6 - Yaratma / Oluşturma",
    description: "Özgün çözüm, model, tasarım veya sentez üretme",
    colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

export const EXAM_TYPES: {
  type: ExamType;
  label: string;
  shortPrefix: string;
}[] = [
  { type: "midterm", label: "Ara Sınav (Vize)", shortPrefix: "V" },
  { type: "quiz", label: "Kısa Sınav", shortPrefix: "K" },
  { type: "homework", label: "Ödev / Proje", shortPrefix: "Ö" },
  { type: "final", label: "Final", shortPrefix: "F" },
  { type: "makeup", label: "Bütünleme", shortPrefix: "B" },
];

export const QUESTION_TYPES: QuestionType[] = [
  "Klasik (Yazılı)",
  "Çoktan Seçmeli",
  "Uygulama / Proje",
  "Vaka Analizi",
  "Sözlü / Sunum",
];

export const ACADEMIC_TITLES: AcademicTitle[] = [
  "Prof. Dr.",
  "Doç. Dr.",
  "Dr. Öğr. Üyesi",
  "Öğr. Gör. Dr.",
  "Öğr. Gör.",
  "Arş. Gör. Dr.",
  "Arş. Gör.",
];

export const ROLE_META: Record<
  RoleType,
  { label: string; shortLabel: string; scopeText: string; badgeClass: string }
> = {
  instructor: {
    label: "Öğretim Elemanı / Ders Yürütücüsü",
    shortLabel: "Öğretim Elemanı",
    scopeText: "Yürütücüsü olduğu derslerin ölçme ve DÖÇ/PÖÇ analizi",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  department_head: {
    label: "Bölüm Başkanı",
    shortLabel: "Bölüm Başkanı",
    scopeText: "Bölüm genelindeki tüm dersler, DÖÇ/PÖÇ uyumu ve bölüm yönetimi",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  vice_dean: {
    label: "Dekan Yardımcısı",
    shortLabel: "Dekan Yardımcısı",
    scopeText: "Fakülte geneli izleme, eşik takibi ve akademik koordinasyon",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  dean: {
    label: "Dekan",
    shortLabel: "Dekan",
    scopeText: "Fakülte tam yetkisi: tüm bölümler, kadro, ders ve akreditasyon raporları",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

export const STATUS_META: Record<
  ThresholdStatus,
  {
    label: string;
    badgeClass: string;
    barClass: string;
    dotClass: string;
    printBg: string;
  }
> = {
  success: {
    label: "Hedef Üstü",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    barClass: "bg-emerald-500",
    dotClass: "bg-emerald-500",
    printBg: "#ECFDF5",
  },
  danger: {
    label: "Hedef Altı (Riskli)",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    barClass: "bg-rose-500",
    dotClass: "bg-rose-500",
    printBg: "#FFF1F2",
  },
  warning: {
    label: "Eşik Sınırında",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    barClass: "bg-amber-500",
    dotClass: "bg-amber-500",
    printBg: "#FFFBEB",
  },
  neutral: {
    label: "Veri Bekleniyor / İlişkisiz",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    barClass: "bg-slate-300",
    dotClass: "bg-slate-400",
    printBg: "#F1F5F9",
  },
};

export function getBloomMeta(level: BloomLevel) {
  return BLOOM_LEVELS.find((b) => b.level === level) ?? BLOOM_LEVELS[0];
}

export function getExamLabel(examType: ExamType): string {
  return EXAM_TYPES.find((e) => e.type === examType)?.label ?? examType;
}
