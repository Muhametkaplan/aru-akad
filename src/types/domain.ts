export type RoleType = "instructor" | "department_head" | "vice_dean" | "dean";

export type AcademicTitle =
  | "Prof. Dr."
  | "Doç. Dr."
  | "Dr. Öğr. Üyesi"
  | "Öğr. Gör. Dr."
  | "Öğr. Gör."
  | "Arş. Gör. Dr."
  | "Arş. Gör.";

export type UnitType = "Fakülte" | "Yüksekokul" | "Meslek Yüksekokulu";

export type ExamType = "midterm" | "quiz" | "homework" | "final" | "makeup";

export type QuestionType =
  | "Klasik (Yazılı)"
  | "Çoktan Seçmeli"
  | "Uygulama / Proje"
  | "Sözlü / Sunum"
  | "Vaka Analizi";

export type BloomLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type DataEntryMode = "granular" | "summary";

export type ThresholdStatus = "success" | "danger" | "warning" | "neutral";

export type MappingWeight = 0 | 1 | 2 | 3;

export interface Faculty {
  id: string;
  name: string;
  shortName: string;
  unitType: UnitType;
  defaultThreshold: number;
}

export interface PocTemplate {
  code: string;
  description: string;
}

export interface Department {
  id: string;
  facultyId: string;
  name: string;
  code: string;
  accredited?: boolean;
  defaultPocs: PocTemplate[];
}

export interface AcademicTerm {
  id: string;
  label: string;
  academicYear: string;
  semester: "Güz" | "Bahar" | "Yaz";
  isActive: boolean;
}

export interface UserAccount {
  id: string;
  tcNo: string;
  username: string;
  password: string;
  title: AcademicTitle;
  fullName: string;
  email: string;
  facultyId: string;
  departmentId: string;
  roles: RoleType[];
  defaultRole: RoleType;
  isActive: boolean;
}

export interface CourseDefinition {
  id: string;
  code: string;
  name: string;
  facultyId: string;
  departmentId: string;
  ects: number;
  credit: number;
  defaultInstructorId: string;
}

export interface ExamWeights {
  midterm: number;
  quiz: number;
  homework: number;
  final: number;
  /** Bütünleme sınavı Final yerine geçtiği için otomatik olarak Final ağırlığı ile senkronize edilir */
  makeupAuto: number;
}

export interface DocItem {
  id: string;
  code: string;
  description: string;
}

export interface PocItem {
  id: string;
  code: string;
  description: string;
  source: "department" | "manual";
}

export interface QuestionItem {
  id: string;
  code: string;
  examType: ExamType;
  questionType: QuestionType;
  bloomLevel: BloomLevel;
  maxPoints: number;
  /** DÖÇ ID -> 0 (ilişkisiz) | 1 (temel) | 2 (orta) | 3 (güçlü) */
  docMappings: Record<string, MappingWeight>;
  /** PÖÇ ID -> 0 (ilişkisiz) | 1 (temel) | 2 (orta) | 3 (güçlü) */
  pocMappings: Record<string, MappingWeight>;
  /** Özet giriş modundaki başarılı öğrenci sayısı (granüler modda otomatik senkronize edilir) */
  summarySuccessfulCount: number;
  /** Özet giriş modundaki ortalama soru puanı (granüler modda otomatik senkronize edilir) */
  summaryAverageScore: number;
}

export interface StudentScoreRow {
  id: string;
  studentNo: string;
  fullName: string;
  /** Question ID -> alınan puan (null = sınava girmedi / henüz girilmedi) */
  scores: Record<string, number | null>;
}

export interface CourseOffering {
  /** Benzersiz dönem-izole anahtar: `${courseId}__${termId}` */
  id: string;
  courseId: string;
  termId: string;
  instructorId: string;
  registeredStudents: number;
  targetSuccess: number;
  dataEntryMode: DataEntryMode;
  weights: ExamWeights;
  docs: DocItem[];
  pocs: PocItem[];
  questions: QuestionItem[];
  students: StudentScoreRow[];
  status: "Taslak" | "Tamamlandı" | "Onaylandı";
  updatedAt: string;
}

export interface QuestionAnalytics {
  questionId: string;
  code: string;
  examType: ExamType;
  questionType: QuestionType;
  bloomLevel: BloomLevel;
  maxPoints: number;
  successfulCount: number;
  registeredCount: number;
  /** Başarı oranı (%) = (Başarılı Öğrenci / Kayıtlı Öğrenci) * 100 */
  successRate: number | null;
  averageScore: number | null;
  averageScoreRate: number | null;
  status: ThresholdStatus;
  linkedDocCodes: string[];
  linkedPocCodes: string[];
}

export interface OutcomeAnalytics {
  id: string;
  code: string;
  description: string;
  mappedQuestionCount: number;
  totalWeight: number;
  successRate: number | null;
  status: ThresholdStatus;
  contributingQuestions: string[];
}

export interface BloomAnalytics {
  level: BloomLevel;
  label: string;
  questionCount: number;
  totalPoints: number;
  sharePercent: number;
  successRate: number | null;
  status: ThresholdStatus;
}

export interface ExamAnalytics {
  examType: ExamType;
  label: string;
  weight: number;
  questionCount: number;
  totalMaxPoints: number;
  successRate: number | null;
  status: ThresholdStatus;
}

export interface StudentAnalyticsRow {
  studentId: string;
  studentNo: string;
  fullName: string;
  weightedAverage: number | null;
  passedTarget: boolean;
  status: ThresholdStatus;
  examTotals: Record<ExamType, number | null>;
}

export interface CourseAnalyticsSummary {
  offeringId: string;
  registeredStudents: number;
  granularStudentCount: number;
  targetSuccess: number;
  weightsValid: boolean;
  weightsTotal: number;
  overallSuccessRate: number | null;
  overallStatus: ThresholdStatus;
  questionAnalytics: QuestionAnalytics[];
  docAnalytics: OutcomeAnalytics[];
  pocAnalytics: OutcomeAnalytics[];
  bloomAnalytics: BloomAnalytics[];
  examAnalytics: ExamAnalytics[];
  studentAnalytics: StudentAnalyticsRow[];
  passedDocsCount: number;
  failedDocsCount: number;
  borderlineDocsCount: number;
  neutralDocsCount: number;
  passedPocsCount: number;
  failedPocsCount: number;
}

export type AiRecommendationPriority = "Kritik" | "Yüksek" | "Orta" | "Bilgi";

export interface AiRecommendationItem {
  id: string;
  category: "DÖÇ İyileştirme" | "PÖÇ Uyum" | "Bloom Dengesi" | "Soru & Ölçme Kalitesi" | "Öğrenci Risk Analizi";
  priority: AiRecommendationPriority;
  title: string;
  detail: string;
  targetItems: string[];
  suggestedAction: string;
}

export interface AiEvaluationReport {
  generatedAt: string;
  source: "local-heuristic" | "external-llm";
  healthScore: number;
  healthLabel: "Mükemmel" | "Yeterli" | "İyileştirme Gerekli" | "Kritik Müdahale";
  executiveSummary: string;
  criticalAlerts: string[];
  recommendations: AiRecommendationItem[];
  nextTermChecklist: string[];
}

export interface AruOdmStoreState {
  version: number;
  faculties: Faculty[];
  departments: Department[];
  terms: AcademicTerm[];
  users: UserAccount[];
  courses: CourseDefinition[];
  offerings: CourseOffering[];
}

export interface SessionState {
  userId: string;
  activeRole: RoleType;
  selectedTermId: string;
  selectedOfferingId: string | null;
}
