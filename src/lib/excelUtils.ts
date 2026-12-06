import * as XLSX from "xlsx";
import { syncQuestionsWithGranularData } from "./calculations";
import { ACADEMIC_TITLES } from "./constants";
import type {
  AcademicTitle,
  AruOdmStoreState,
  CourseDefinition,
  CourseOffering,
  Department,
  StudentScoreRow,
  UserAccount,
} from "../types/domain";

export interface ParsedBulkStudentRow {
  studentNo: string;
  fullName: string;
  scores: Record<string, number | null>;
  isExisting: boolean;
}

export interface BulkStudentParseResult {
  rows: ParsedBulkStudentRow[];
  matchedQuestionCodes: string[];
  skippedRows: number;
  hasHeader: boolean;
  newCount: number;
  existingCount: number;
}

export type BulkImportMode = "merge" | "replace";

export interface BulkApplyResult {
  updatedOffering: CourseOffering;
  addedCount: number;
  updatedCount: number;
  totalCount: number;
  message: string;
}

const STUDENT_NO_ALIASES = new Set([
  "ogrencino",
  "ogrencinumarasi",
  "ogrno",
  "ogrnumarasi",
  "numara",
  "no",
  "studentno",
  "studentid",
  "ogrencikodu",
]);

const FULL_NAME_ALIASES = new Set([
  "adsoyad",
  "adisoyadi",
  "ogrenciadisoyadi",
  "ogrenciadsoyad",
  "isimsoyisim",
  "advesoyad",
  "adivesoyadi",
  "fullname",
  "name",
  "isim",
]);

const FIRST_NAME_ALIASES = new Set([
  "ad",
  "adi",
  "ogrenciadi",
  "firstname",
  "isim",
]);

const LAST_NAME_ALIASES = new Set([
  "soyad",
  "soyadi",
  "ogrencisoyadi",
  "soyisim",
  "lastname",
  "surname",
]);

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]/g, "");
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  if (delimiter === "\t") {
    return line.split("\t").map((cell) => cell.trim());
  }
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function looksLikeStudentId(val: string): boolean {
  const cleaned = val.trim();
  return /^[A-Za-z0-9\-]{4,20}$/.test(cleaned) && /\d/.test(cleaned);
}

function looksLikeName(val: string): boolean {
  const cleaned = val.trim();
  return cleaned.length >= 2 && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(cleaned);
}

/**
 * 2 boyutlu tablo matrisini (Excel satırları veya kopyala-yapıştır satırları)
 * öğrenci listesine dönüştürür. Başlıklı (OBS/Excel) ve başlıksız listeleri otomatik tanır.
 */
export function parseBulkStudentMatrix(
  rawMatrix: unknown[][],
  offering: CourseOffering
): BulkStudentParseResult {
  const matrix: string[][] = rawMatrix
    .map((row) =>
      Array.isArray(row)
        ? row.map((cell) =>
            cell === null || cell === undefined ? "" : String(cell).trim()
          )
        : []
    )
    .filter((row) => row.some((cell) => cell.length > 0));

  if (matrix.length === 0) {
    throw new Error("İçe aktarılacak öğrenci verisi bulunamadı.");
  }

  // İlk anlamlı başlık satırını bul (OBS çıktılarında bazen üstte 1-3 satır başlık/ders bilgisi olabiliyor)
  let headerRowIndex = -1;
  let noIdx = -1;
  let fullNameIdx = -1;
  let firstNameIdx = -1;
  let lastNameIdx = -1;

  const scanLimit = Math.min(matrix.length, 6);
  for (let r = 0; r < scanLimit; r++) {
    const normRow = matrix[r].map(normalizeHeader);
    const foundNo = normRow.findIndex((h) => STUDENT_NO_ALIASES.has(h));
    const foundFull = normRow.findIndex((h) => FULL_NAME_ALIASES.has(h));
    const foundFirst = normRow.findIndex((h) => FIRST_NAME_ALIASES.has(h));
    const foundLast = normRow.findIndex((h) => LAST_NAME_ALIASES.has(h));

    const hasNameCols = foundFull >= 0 || (foundFirst >= 0 && foundLast >= 0);
    if (foundNo >= 0 && hasNameCols) {
      headerRowIndex = r;
      noIdx = foundNo;
      fullNameIdx = foundFull;
      firstNameIdx = foundFirst;
      lastNameIdx = foundLast;
      break;
    }
    if (foundFull >= 0 && foundFirst < 0 && normRow.length >= 2) {
      headerRowIndex = r;
      fullNameIdx = foundFull;
      noIdx = foundNo >= 0 ? foundNo : foundFull === 0 ? 1 : 0;
      break;
    }
    if (foundFirst >= 0 && foundLast >= 0) {
      headerRowIndex = r;
      firstNameIdx = foundFirst;
      lastNameIdx = foundLast;
      noIdx = foundNo;
      break;
    }
  }

  const hasHeader = headerRowIndex >= 0;
  const questionColMap: {
    colIdx: number;
    questionId: string;
    code: string;
    maxPoints: number;
  }[] = [];

  if (hasHeader) {
    const headerCells = matrix[headerRowIndex];
    const usedCols = new Set(
      [noIdx, fullNameIdx, firstNameIdx, lastNameIdx].filter((idx) => idx >= 0)
    );
    for (let c = 0; c < headerCells.length; c++) {
      if (usedCols.has(c)) continue;
      const cellUpper = headerCells[c].trim().toUpperCase();
      if (!cellUpper) continue;
      const qMatch = offering.questions.find(
        (q) => q.code.toUpperCase() === cellUpper
      );
      if (qMatch) {
        questionColMap.push({
          colIdx: c,
          questionId: qMatch.id,
          code: qMatch.code,
          maxPoints: qMatch.maxPoints,
        });
      }
    }
  } else {
    // Başlıksız Excel yapıştırma veya ham liste tespiti
    const firstRow = matrix[0];
    if (
      firstRow.length >= 3 &&
      /^\d{1,3}$/.test(firstRow[0]) &&
      looksLikeStudentId(firstRow[1]) &&
      looksLikeName(firstRow[2])
    ) {
      // Ör: [SıraNo, OgrenciNo, Ad Soyad] veya [SıraNo, OgrenciNo, Ad, Soyad]
      noIdx = 1;
      if (
        firstRow.length >= 4 &&
        looksLikeName(firstRow[3]) &&
        !firstRow[2].includes(" ")
      ) {
        firstNameIdx = 2;
        lastNameIdx = 3;
      } else {
        fullNameIdx = 2;
      }
    } else if (firstRow.length >= 3 && looksLikeStudentId(firstRow[0]) && looksLikeName(firstRow[1]) && looksLikeName(firstRow[2]) && !firstRow[1].includes(" ")) {
      // Ör: [OgrenciNo, Ad, Soyad]
      noIdx = 0;
      firstNameIdx = 1;
      lastNameIdx = 2;
    } else if (firstRow.length >= 2) {
      // Ör: [OgrenciNo, Ad Soyad] veya [Ad Soyad, OgrenciNo]
      if (!looksLikeStudentId(firstRow[0]) && looksLikeStudentId(firstRow[1])) {
        noIdx = 1;
        fullNameIdx = 0;
      } else {
        noIdx = 0;
        fullNameIdx = 1;
      }
    } else {
      throw new Error(
        "En az iki sütun gereklidir: 'Öğrenci No' ve 'Ad Soyad' (veya 'Ad' ve 'Soyad')."
      );
    }
  }

  const existingNos = new Set(
    offering.students.map((st) => st.studentNo.trim().toLocaleLowerCase("tr-TR"))
  );

  const dedupedByNo = new Map<string, ParsedBulkStudentRow>();
  let skippedRows = 0;
  const startRow = hasHeader ? headerRowIndex + 1 : 0;

  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r];
    const studentNo = noIdx >= 0 ? (row[noIdx] ?? "").trim() : "";

    let fullName = "";
    if (fullNameIdx >= 0) {
      fullName = (row[fullNameIdx] ?? "").trim();
    } else if (firstNameIdx >= 0 || lastNameIdx >= 0) {
      const f = firstNameIdx >= 0 ? (row[firstNameIdx] ?? "").trim() : "";
      const l = lastNameIdx >= 0 ? (row[lastNameIdx] ?? "").trim() : "";
      fullName = `${f} ${l}`.trim();
    }

    if (!studentNo || !fullName) {
      skippedRows++;
      continue;
    }

    // Tekrarlı başlık satırı gelirse atla
    if (
      STUDENT_NO_ALIASES.has(normalizeHeader(studentNo)) &&
      (FULL_NAME_ALIASES.has(normalizeHeader(fullName)) ||
        FIRST_NAME_ALIASES.has(normalizeHeader(fullName)))
    ) {
      skippedRows++;
      continue;
    }

    const scores: Record<string, number | null> = {};
    for (const qCol of questionColMap) {
      const rawVal = (row[qCol.colIdx] ?? "").replace(",", ".").trim();
      if (rawVal === "") {
        scores[qCol.questionId] = null;
      } else {
        const num = Number(rawVal);
        scores[qCol.questionId] = Number.isNaN(num)
          ? null
          : Math.max(0, Math.min(qCol.maxPoints, num));
      }
    }

    const key = studentNo.toLocaleLowerCase("tr-TR");
    dedupedByNo.set(key, {
      studentNo,
      fullName,
      scores,
      isExisting: existingNos.has(key),
    });
  }

  const rows = Array.from(dedupedByNo.values());
  if (rows.length === 0) {
    throw new Error(
      "Geçerli öğrenci satırı bulunamadı. Lütfen 'Öğrenci No' ve 'Ad Soyad' sütunlarının dolu olduğundan emin olun."
    );
  }

  const existingCount = rows.filter((r) => r.isExisting).length;
  const newCount = rows.length - existingCount;

  return {
    rows,
    matchedQuestionCodes: questionColMap.map((q) => q.code),
    skippedRows,
    hasHeader,
    newCount,
    existingCount,
  };
}

/**
 * Excel (.xlsx / .xls) veya CSV dosyasının ikili içeriğini (ArrayBuffer) ayrıştırır.
 */
export function parseBulkStudentsFromExcelBuffer(
  buffer: ArrayBuffer,
  offering: CourseOffering
): BulkStudentParseResult {
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("Excel dosyasında okunabilir çalışma sayfası bulunamadı.");
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });

  return parseBulkStudentMatrix(matrix, offering);
}

/**
 * Excel veya OBS'den kopyalanıp yapıştırılan metni (Sekme / Noktalı Virgül / Virgül ayracı)
 * öğrenci listesine dönüştürür.
 */
export function parseBulkStudentsFromPastedText(
  rawText: string,
  offering: CourseOffering
): BulkStudentParseResult {
  const clean = rawText.replace(/^\uFEFF/, "").trim();
  if (!clean) {
    throw new Error("Yapıştırılan alan boş. Excel'den satırları kopyalayıp yapıştırın.");
  }

  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const firstLine = lines[0];
  const delimiter = firstLine.includes("\t")
    ? "\t"
    : firstLine.includes(";")
      ? ";"
      : ",";

  const matrix = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseBulkStudentMatrix(matrix, offering);
}

/**
 * Ayrıştırılan öğrenci listesini mevcut ders dönem kaydına ekler veya değiştirir
 * ve soru bazlı özet başarı sayılarını otomatik senkronize eder.
 */
export function applyBulkStudentsToOffering(
  offering: CourseOffering,
  parsed: BulkStudentParseResult,
  mode: BulkImportMode
): BulkApplyResult {
  const now = Date.now();
  const matchedQuestionIds = new Set(
    offering.questions
      .filter((q) => parsed.matchedQuestionCodes.includes(q.code))
      .map((q) => q.id)
  );

  let nextStudents: StudentScoreRow[];
  let addedCount = 0;
  let updatedCount = 0;

  if (mode === "replace") {
    nextStudents = parsed.rows.map((row, idx) => ({
      id: `st-xl-${now}-${idx}`,
      studentNo: row.studentNo,
      fullName: row.fullName,
      scores: { ...row.scores },
    }));
    addedCount = nextStudents.length;
  } else {
    nextStudents = offering.students.map((st) => ({
      ...st,
      scores: { ...st.scores },
    }));
    const indexByNo = new Map<string, number>();
    nextStudents.forEach((st, idx) => {
      indexByNo.set(st.studentNo.trim().toLocaleLowerCase("tr-TR"), idx);
    });

    parsed.rows.forEach((row, idx) => {
      const key = row.studentNo.trim().toLocaleLowerCase("tr-TR");
      const existingIdx = indexByNo.get(key);
      if (existingIdx !== undefined) {
        const current = nextStudents[existingIdx];
        const mergedScores = { ...current.scores };
        for (const qId of matchedQuestionIds) {
          if (Object.prototype.hasOwnProperty.call(row.scores, qId)) {
            mergedScores[qId] = row.scores[qId];
          }
        }
        nextStudents[existingIdx] = {
          ...current,
          fullName: row.fullName || current.fullName,
          scores: mergedScores,
        };
        updatedCount++;
      } else {
        indexByNo.set(key, nextStudents.length);
        nextStudents.push({
          id: `st-xl-${now}-${idx}`,
          studentNo: row.studentNo,
          fullName: row.fullName,
          scores: { ...row.scores },
        });
        addedCount++;
      }
    });
  }

  const nextRegisteredCount =
    mode === "replace"
      ? nextStudents.length
      : offering.registeredStudents === offering.students.length ||
          nextStudents.length > offering.registeredStudents
        ? nextStudents.length
        : offering.registeredStudents;

  const interim: CourseOffering = {
    ...offering,
    dataEntryMode: "granular",
    registeredStudents: nextRegisteredCount,
    students: nextStudents,
    updatedAt: new Date().toISOString(),
  };

  const syncedQuestions = syncQuestionsWithGranularData(interim);
  const updatedOffering: CourseOffering = {
    ...interim,
    questions: syncedQuestions,
  };

  const scoreNote =
    parsed.matchedQuestionCodes.length > 0
      ? ` (${parsed.matchedQuestionCodes.length} soru puanı eşleştirildi)`
      : "";

  const message =
    mode === "replace"
      ? `Öğrenci listesi yenilendi: ${addedCount} öğrenci aktarıldı${scoreNote}.`
      : updatedCount > 0 && addedCount > 0
        ? `${addedCount} yeni öğrenci eklendi, ${updatedCount} mevcut öğrenci güncellendi${scoreNote}.`
        : addedCount > 0
          ? `${addedCount} yeni öğrenci toplu olarak eklendi${scoreNote}.`
          : `${updatedCount} mevcut öğrenci kaydı güncellendi${scoreNote}.`;

  return {
    updatedOffering,
    addedCount,
    updatedCount,
    totalCount: nextStudents.length,
    message,
  };
}

/**
 * Gerçek Excel (.xlsx) formatında Toplu Öğrenci Ekleme Şablonu indirir.
 * Mevcut dersin soru sütunlarını (isteğe bağlı doldurulmak üzere) otomatik ekler.
 */
export function downloadStudentBulkExcelTemplate(
  offering: CourseOffering,
  courseCode: string
) {
  const questionCodes = offering.questions.map((q) => q.code);
  const headers = ["OgrenciNo", "AdSoyad", ...questionCodes];

  const sampleRows: (string | number)[][] = [
    ["250101101", "Ahmet Yılmaz", ...offering.questions.map(() => "")],
    ["250101102", "Ayşe Demir", ...offering.questions.map(() => "")],
    ["250101103", "Mehmet Kaya", ...offering.questions.map(() => "")],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  worksheet["!cols"] = [
    { wch: 16 },
    { wch: 28 },
    ...questionCodes.map(() => ({ wch: 10 })),
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "OgrenciListesi");

  XLSX.writeFile(
    workbook,
    `${courseCode}_${offering.termId}_Toplu_Ogrenci_Sablonu.xlsx`
  );
}

// ============================================================================
// TOPLU DERS & YÜRÜTÜCÜ EXCEL YÜKLEME YARDIMCILARI
// ============================================================================

export interface ParsedBulkCourseRow {
  code: string;
  name: string;
  departmentId: string;
  departmentLabel: string;
  facultyId: string;
  ects: number;
  credit: number;
  instructorTitle: AcademicTitle;
  instructorFullName: string;
  instructorEmail: string;
  matchedInstructorId: string | null;
  matchedInstructorLabel: string | null;
  isExistingCourse: boolean;
  willCreateInstructor: boolean;
}

export interface BulkCourseParseResult {
  rows: ParsedBulkCourseRow[];
  skippedRows: number;
  hasHeader: boolean;
  newCoursesCount: number;
  existingCoursesCount: number;
  newInstructorsCount: number;
}

export interface BulkCourseApplyResult {
  updatedState: AruOdmStoreState;
  addedCoursesCount: number;
  updatedCoursesCount: number;
  createdInstructorsCount: number;
  message: string;
}

const COURSE_CODE_ALIASES = new Set([
  "derskodu",
  "derskod",
  "kodu",
  "kod",
  "coursecode",
  "code",
]);

const COURSE_NAME_ALIASES = new Set([
  "dersadi",
  "dersad",
  "ders",
  "dersismi",
  "coursename",
  "name",
]);

const DEPT_ALIASES = new Set([
  "bolumkodu",
  "bolum",
  "bolumadi",
  "program",
  "programadi",
  "department",
  "departmentcode",
]);

const INSTRUCTOR_NAME_ALIASES = new Set([
  "yurutucu",
  "yurutucuadsoyad",
  "yurutucuadisoyadi",
  "dersyurutucusu",
  "ogretimelemani",
  "ogretimuyesi",
  "akademisyen",
  "hoca",
  "instructor",
  "adsoyad",
]);

const INSTRUCTOR_TITLE_ALIASES = new Set([
  "yurutucuunvan",
  "unvan",
  "akademikunvan",
  "title",
]);

const INSTRUCTOR_EMAIL_ALIASES = new Set([
  "yurutucueposta",
  "eposta",
  "email",
  "mail",
  "kurumsaleposta",
]);

const ECTS_ALIASES = new Set(["akts", "ects"]);
const CREDIT_ALIASES = new Set(["kredi", "credit"]);

function toAsciiSlug(raw: string): string {
  return raw
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, ".");
}

function normalizePersonName(raw: string): string {
  return raw
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]/g, "");
}

function extractTitleAndName(
  rawName: string,
  explicitTitle?: string
): { title: AcademicTitle; fullName: string } {
  const cleanedExplicit = (explicitTitle ?? "").trim();
  let detectedTitle: AcademicTitle | null =
    ACADEMIC_TITLES.find(
      (t) => normalizeHeader(t) === normalizeHeader(cleanedExplicit)
    ) ?? null;

  let remainingName = rawName.trim();
  // Uzun unvanları önce dene (ör. "Öğr. Gör. Dr." önce, sonra "Öğr. Gör.")
  const sortedTitles = [...ACADEMIC_TITLES].sort((a, b) => b.length - a.length);
  for (const t of sortedTitles) {
    const escaped = t.replace(/\./g, "\\.?").replace(/\s+/g, "\\s+");
    const re = new RegExp(`^${escaped}\\s+`, "i");
    if (re.test(remainingName)) {
      if (!detectedTitle) detectedTitle = t;
      remainingName = remainingName.replace(re, "").trim();
      break;
    }
  }

  return {
    title: detectedTitle ?? "Dr. Öğr. Üyesi",
    fullName: remainingName,
  };
}

/**
 * Excel veya kopyala-yapıştır matrisinden Toplu Ders & Yürütücü listesini çözümler.
 */
export function parseBulkCourseMatrix(
  rawMatrix: unknown[][],
  state: Pick<AruOdmStoreState, "courses" | "users" | "departments">,
  allowedDepartments: Department[],
  defaultDepartmentId: string
): BulkCourseParseResult {
  const matrix: string[][] = rawMatrix
    .map((row) =>
      Array.isArray(row)
        ? row.map((cell) =>
            cell === null || cell === undefined ? "" : String(cell).trim()
          )
        : []
    )
    .filter((row) => row.some((cell) => cell.length > 0));

  if (matrix.length === 0) {
    throw new Error("İçe aktarılacak ders ve yürütücü verisi bulunamadı.");
  }

  let headerRowIndex = -1;
  let codeIdx = -1;
  let nameIdx = -1;
  let deptIdx = -1;
  let instNameIdx = -1;
  let instTitleIdx = -1;
  let instEmailIdx = -1;
  let ectsIdx = -1;
  let creditIdx = -1;

  const scanLimit = Math.min(matrix.length, 6);
  for (let r = 0; r < scanLimit; r++) {
    const normRow = matrix[r].map(normalizeHeader);
    const fCode = normRow.findIndex((h) => COURSE_CODE_ALIASES.has(h));
    const fName = normRow.findIndex((h) => COURSE_NAME_ALIASES.has(h));
    const fInst = normRow.findIndex((h) => INSTRUCTOR_NAME_ALIASES.has(h));

    if (fCode >= 0 && (fName >= 0 || fInst >= 0)) {
      headerRowIndex = r;
      codeIdx = fCode;
      nameIdx = fName;
      instNameIdx = fInst;
      deptIdx = normRow.findIndex((h) => DEPT_ALIASES.has(h));
      instTitleIdx = normRow.findIndex((h) => INSTRUCTOR_TITLE_ALIASES.has(h));
      instEmailIdx = normRow.findIndex((h) => INSTRUCTOR_EMAIL_ALIASES.has(h));
      ectsIdx = normRow.findIndex((h) => ECTS_ALIASES.has(h));
      creditIdx = normRow.findIndex((h) => CREDIT_ALIASES.has(h));
      break;
    }
  }

  const hasHeader = headerRowIndex >= 0;
  if (!hasHeader) {
    if (matrix[0].length < 3) {
      throw new Error(
        "Başlıksız yapıştırmada en az 3 sütun gereklidir: Ders Kodu, Ders Adı ve Yürütücü Ad Soyad."
      );
    }
    codeIdx = 0;
    nameIdx = 1;
    instNameIdx = 2;
    if (matrix[0].length >= 4 && matrix[0][3].includes("@")) {
      instEmailIdx = 3;
    }
  }

  const fallbackDept =
    allowedDepartments.find((d) => d.id === defaultDepartmentId) ??
    allowedDepartments[0] ??
    state.departments[0];

  if (!fallbackDept) {
    throw new Error("Ders eklenecek geçerli bölüm bulunamadı.");
  }

  const existingCourseCodes = new Set(
    state.courses.map((c) => c.code.toUpperCase())
  );

  const dedupedByCode = new Map<string, ParsedBulkCourseRow>();
  const newInstructorKeys = new Set<string>();
  let skippedRows = 0;
  const startRow = hasHeader ? headerRowIndex + 1 : 0;

  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r];
    const rawCode = codeIdx >= 0 ? (row[codeIdx] ?? "").trim() : "";
    const code = rawCode.toUpperCase().replace(/\s+/g, "");
    const name = nameIdx >= 0 ? (row[nameIdx] ?? "").trim() : "";
    const rawInstructor = instNameIdx >= 0 ? (row[instNameIdx] ?? "").trim() : "";
    const rawTitle = instTitleIdx >= 0 ? (row[instTitleIdx] ?? "").trim() : "";
    const rawEmail =
      instEmailIdx >= 0 ? (row[instEmailIdx] ?? "").trim().toLowerCase() : "";

    if (!code || !name || !rawInstructor) {
      skippedRows++;
      continue;
    }

    if (COURSE_CODE_ALIASES.has(normalizeHeader(code))) {
      skippedRows++;
      continue;
    }

    // Bölüm eşleştirme
    const rawDept = deptIdx >= 0 ? (row[deptIdx] ?? "").trim() : "";
    const normDept = normalizeHeader(rawDept);
    const matchedDept =
      (rawDept
        ? allowedDepartments.find(
            (d) =>
              normalizeHeader(d.code) === normDept ||
              normalizeHeader(d.name) === normDept
          )
        : undefined) ?? fallbackDept;

    const { title: instructorTitle, fullName: instructorFullName } =
      extractTitleAndName(rawInstructor, rawTitle);

    if (!instructorFullName) {
      skippedRows++;
      continue;
    }

    const normPerson = normalizePersonName(instructorFullName);
    const matchedUser = state.users.find(
      (u) =>
        (rawEmail && u.email.toLowerCase() === rawEmail) ||
        normalizePersonName(u.fullName) === normPerson ||
        u.username.toLowerCase() === rawInstructor.toLowerCase()
    );

    const parsedEcts =
      ectsIdx >= 0 ? Math.max(1, Math.min(30, Number(row[ectsIdx]) || 5)) : 5;
    const parsedCredit =
      creditIdx >= 0
        ? Math.max(1, Math.min(10, Number(row[creditIdx]) || 3))
        : 3;

    const willCreateInstructor = !matchedUser;
    if (willCreateInstructor) {
      newInstructorKeys.add(rawEmail || normPerson);
    }

    dedupedByCode.set(code, {
      code,
      name,
      departmentId: matchedDept.id,
      departmentLabel: matchedDept.name,
      facultyId: matchedDept.facultyId,
      ects: parsedEcts,
      credit: parsedCredit,
      instructorTitle: matchedUser ? matchedUser.title : instructorTitle,
      instructorFullName: matchedUser ? matchedUser.fullName : instructorFullName,
      instructorEmail: matchedUser
        ? matchedUser.email
        : rawEmail || `${toAsciiSlug(instructorFullName) || "akademisyen"}@ardahan.edu.tr`,
      matchedInstructorId: matchedUser?.id ?? null,
      matchedInstructorLabel: matchedUser
        ? `${matchedUser.title} ${matchedUser.fullName}`
        : null,
      isExistingCourse: existingCourseCodes.has(code),
      willCreateInstructor,
    });
  }

  const rows = Array.from(dedupedByCode.values());
  if (rows.length === 0) {
    throw new Error(
      "Geçerli ders ve yürütücü satırı bulunamadı. DersKodu, DersAdi ve Yurutucu sütunlarının dolu olduğundan emin olun."
    );
  }

  const existingCoursesCount = rows.filter((r) => r.isExistingCourse).length;
  return {
    rows,
    skippedRows,
    hasHeader,
    newCoursesCount: rows.length - existingCoursesCount,
    existingCoursesCount,
    newInstructorsCount: newInstructorKeys.size,
  };
}

export function parseBulkCoursesFromExcelBuffer(
  buffer: ArrayBuffer,
  state: Pick<AruOdmStoreState, "courses" | "users" | "departments">,
  allowedDepartments: Department[],
  defaultDepartmentId: string
): BulkCourseParseResult {
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("Excel dosyasında okunabilir çalışma sayfası bulunamadı.");
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });

  return parseBulkCourseMatrix(
    matrix,
    state,
    allowedDepartments,
    defaultDepartmentId
  );
}

export function parseBulkCoursesFromPastedText(
  rawText: string,
  state: Pick<AruOdmStoreState, "courses" | "users" | "departments">,
  allowedDepartments: Department[],
  defaultDepartmentId: string
): BulkCourseParseResult {
  const clean = rawText.replace(/^\uFEFF/, "").trim();
  if (!clean) {
    throw new Error("Yapıştırılan alan boş. Excel'den ders satırlarını yapıştırın.");
  }
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const firstLine = lines[0];
  const delimiter = firstLine.includes("\t")
    ? "\t"
    : firstLine.includes(";")
      ? ";"
      : ",";

  const matrix = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseBulkCourseMatrix(
    matrix,
    state,
    allowedDepartments,
    defaultDepartmentId
  );
}

/**
 * Ayrıştırılan ders ve yürütücü listesini sisteme uygular:
 * - Sistemde olmayan yürütücüler otomatik öğretim elemanı hesabı olarak eklenir (Şifre: Aru2026!)
 * - Mevcut derslerin yürütücüsü değiştiyse dönem kayıtları (offerings) da senkronize edilir.
 */
export function applyBulkCoursesToState(
  state: AruOdmStoreState,
  parsed: BulkCourseParseResult
): BulkCourseApplyResult {
  const now = Date.now();
  const nowIso = new Date().toISOString();

  const nextUsers: UserAccount[] = [...state.users];
  const nextCourses: CourseDefinition[] = [...state.courses];
  let nextOfferings = [...state.offerings];

  const createdUserByKey = new Map<string, UserAccount>();
  const usedUsernames = new Set(nextUsers.map((u) => u.username.toLowerCase()));
  let createdInstructorsCount = 0;
  let addedCoursesCount = 0;
  let updatedCoursesCount = 0;

  parsed.rows.forEach((row, idx) => {
    let instructorId = row.matchedInstructorId;

    if (!instructorId) {
      const personKey =
        row.instructorEmail.toLowerCase() ||
        normalizePersonName(row.instructorFullName);
      const alreadyCreated = createdUserByKey.get(personKey);
      if (alreadyCreated) {
        instructorId = alreadyCreated.id;
      } else {
        const baseUsername =
          toAsciiSlug(row.instructorFullName) || `akademisyen${idx + 1}`;
        let candidateUsername = baseUsername;
        let suffix = 2;
        while (usedUsernames.has(candidateUsername.toLowerCase())) {
          candidateUsername = `${baseUsername}${suffix++}`;
        }
        usedUsernames.add(candidateUsername.toLowerCase());

        const pseudoTc = String(
          60000000000 + ((now + idx * 97 + createdInstructorsCount) % 39999999999)
        ).slice(0, 11);

        const newUser: UserAccount = {
          id: `usr-xl-${now}-${createdInstructorsCount}`,
          tcNo: pseudoTc,
          username: candidateUsername,
          password: "Aru2026!",
          title: row.instructorTitle,
          fullName: row.instructorFullName,
          email: row.instructorEmail.endsWith("@ardahan.edu.tr")
            ? row.instructorEmail
            : `${candidateUsername}@ardahan.edu.tr`,
          facultyId: row.facultyId,
          departmentId: row.departmentId,
          roles: ["instructor"],
          defaultRole: "instructor",
          isActive: true,
        };
        nextUsers.push(newUser);
        createdUserByKey.set(personKey, newUser);
        createdInstructorsCount++;
        instructorId = newUser.id;
      }
    }

    const existingIdx = nextCourses.findIndex(
      (c) => c.code.toUpperCase() === row.code.toUpperCase()
    );
    if (existingIdx >= 0) {
      const targetCourse = nextCourses[existingIdx];
      nextCourses[existingIdx] = {
        ...targetCourse,
        name: row.name,
        departmentId: row.departmentId,
        facultyId: row.facultyId,
        ects: row.ects,
        credit: row.credit,
        defaultInstructorId: instructorId,
      };
      nextOfferings = nextOfferings.map((o) =>
        o.courseId === targetCourse.id
          ? { ...o, instructorId, updatedAt: nowIso }
          : o
      );
      updatedCoursesCount++;
    } else {
      nextCourses.push({
        id: `crs-xl-${now}-${idx}`,
        code: row.code,
        name: row.name,
        facultyId: row.facultyId,
        departmentId: row.departmentId,
        ects: row.ects,
        credit: row.credit,
        defaultInstructorId: instructorId,
      });
      addedCoursesCount++;
    }
  });

  const parts: string[] = [];
  if (addedCoursesCount > 0) parts.push(`${addedCoursesCount} yeni ders eklendi`);
  if (updatedCoursesCount > 0)
    parts.push(`${updatedCoursesCount} ders ve yürütücüsü güncellendi`);
  if (createdInstructorsCount > 0)
    parts.push(
      `${createdInstructorsCount} yeni öğretim elemanı hesabı oluşturuldu (Şifre: Aru2026!)`
    );

  return {
    updatedState: {
      ...state,
      users: nextUsers,
      courses: nextCourses,
      offerings: nextOfferings,
    },
    addedCoursesCount,
    updatedCoursesCount,
    createdInstructorsCount,
    message: `${parts.join(", ")}.`,
  };
}

/**
 * Gerçek Excel (.xlsx) formatında Toplu Ders & Yürütücü Atama Şablonu indirir.
 */
export function downloadCourseInstructorBulkExcelTemplate(
  allowedDepartments: Department[]
) {
  const sampleDeptCode = allowedDepartments[0]?.code ?? "ISL";
  const headers = [
    "DersKodu",
    "DersAdi",
    "BolumKodu",
    "YurutucuUnvan",
    "YurutucuAdSoyad",
    "YurutucuEposta",
    "AKTS",
    "Kredi",
  ];
  const sampleRows: (string | number)[][] = [
    [
      `${sampleDeptCode}204`,
      "Örnek Ders 1",
      sampleDeptCode,
      "Dr. Öğr. Üyesi",
      "Ahmet Yılmaz",
      "ahmetyilmaz@ardahan.edu.tr",
      5,
      3,
    ],
    [
      `${sampleDeptCode}305`,
      "Örnek Ders 2",
      sampleDeptCode,
      "Doç. Dr.",
      "Selin Karadağ",
      "selin.karadag@ardahan.edu.tr",
      6,
      3,
    ],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  worksheet["!cols"] = [
    { wch: 12 },
    { wch: 28 },
    { wch: 12 },
    { wch: 18 },
    { wch: 24 },
    { wch: 30 },
    { wch: 8 },
    { wch: 8 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "DersYurutuculeri");
  XLSX.writeFile(workbook, "ARU_AKAD_Toplu_Ders_Yurutucu_Sablonu.xlsx");
}
