import * as XLSX from "xlsx";
import { syncQuestionsWithGranularData } from "./calculations";
import type { CourseOffering, StudentScoreRow } from "../types/domain";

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
