import { getExamLabel } from "./constants";
import { syncQuestionsWithGranularData } from "./calculations";
import type {
  CourseAnalyticsSummary,
  CourseDefinition,
  CourseOffering,
  StudentScoreRow,
} from "../types/domain";

const UTF8_BOM = "\uFEFF";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (str.includes(";") || str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Türkçe Excel ile doğrudan uyumlu (UTF-8 BOM + noktalı virgül ayırıcılı)
 * Granüler Öğrenci Not Şablonu üretir.
 */
export function downloadGranularTemplateCsv(
  offering: CourseOffering,
  courseCode: string
) {
  const questionCodes = offering.questions.map((q) => q.code);
  const headers = ["OgrenciNo", "AdSoyad", ...questionCodes];

  const rows: string[][] =
    offering.students.length > 0
      ? offering.students.map((st) => [
          st.studentNo,
          st.fullName,
          ...offering.questions.map((q) =>
            st.scores[q.id] !== null && st.scores[q.id] !== undefined
              ? String(st.scores[q.id])
              : ""
          ),
        ])
      : [
          ["250101001", "Örnek Öğrenci 1", ...offering.questions.map((q) => String(Math.round(q.maxPoints * 0.7)))],
          ["250101002", "Örnek Öğrenci 2", ...offering.questions.map((q) => String(Math.round(q.maxPoints * 0.5)))],
        ];

  const csvContent =
    UTF8_BOM +
    [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(cell)).join(";"))
      .join("\r\n");

  triggerFileDownload(
    `${courseCode}_${offering.termId}_Granuler_Not_Sablonu.csv`,
    csvContent,
    "text/csv;charset=utf-8;"
  );
}

/**
 * Özet Soru Başarı Şablonu CSV indirir.
 */
export function downloadSummaryTemplateCsv(
  offering: CourseOffering,
  courseCode: string
) {
  const headers = [
    "SoruKodu",
    "SinavTuru",
    "SoruPuani",
    "BasariliOgrenciSayisi",
    "OrtalamaPuan",
  ];
  const rows = offering.questions.map((q) => [
    q.code,
    getExamLabel(q.examType),
    String(q.maxPoints),
    String(q.summarySuccessfulCount),
    String(q.summaryAverageScore),
  ]);

  const csvContent =
    UTF8_BOM +
    [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(cell)).join(";"))
      .join("\r\n");

  triggerFileDownload(
    `${courseCode}_${offering.termId}_Ozet_Soru_Sablonu.csv`,
    csvContent,
    "text/csv;charset=utf-8;"
  );
}

/**
 * Tam Rapor CSV dışa aktarma (DÖÇ, PÖÇ, Soru ve Bloom özetleri tek dosyada)
 */
export function exportCourseReportCsv(
  offering: CourseOffering,
  course: CourseDefinition | undefined,
  analytics: CourseAnalyticsSummary
) {
  const code = course?.code ?? "DERS";
  const lines: string[] = [];

  lines.push(`ARÜ-AKAD Akademik Kazanım ve Değerlendirme Raporu;${code};${course?.name ?? ""};Dönem:${offering.termId}`);
  lines.push(`Kayıtlı Öğrenci;${analytics.registeredStudents};Hedef Başarı (%);${analytics.targetSuccess};Genel Başarı (%);${analytics.overallSuccessRate ?? "Veri Yok"}`);
  lines.push("");
  lines.push("DÖÇ ANALİZİ");
  lines.push("Kod;Açıklama;Eşleşen Soru;Başarı (%);Durum");
  for (const d of analytics.docAnalytics) {
    lines.push(
      [d.code, d.description, d.contributingQuestions.join(", "), d.successRate ?? "-", d.status]
        .map(escapeCsvCell)
        .join(";")
    );
  }
  lines.push("");
  lines.push("PÖÇ ANALİZİ");
  lines.push("Kod;Açıklama;Eşleşen Soru;Başarı (%);Durum");
  for (const p of analytics.pocAnalytics) {
    lines.push(
      [p.code, p.description, p.contributingQuestions.join(", "), p.successRate ?? "-", p.status]
        .map(escapeCsvCell)
        .join(";")
    );
  }
  lines.push("");
  lines.push("SORU MATRİSİ ANALİZİ");
  lines.push("Soru;Sınav Türü;Bloom;Max Puan;Başarılı Öğrenci;Başarı (%);Ortalama Puan;DÖÇ;PÖÇ");
  for (const q of analytics.questionAnalytics) {
    lines.push(
      [
        q.code,
        getExamLabel(q.examType),
        `Bloom-${q.bloomLevel}`,
        q.maxPoints,
        q.successfulCount,
        q.successRate ?? "-",
        q.averageScore ?? "-",
        q.linkedDocCodes.join(", "),
        q.linkedPocCodes.join(", "),
      ]
        .map(escapeCsvCell)
        .join(";")
    );
  }

  triggerFileDownload(
    `${code}_${offering.termId}_ARU_AKAD_Rapor.csv`,
    UTF8_BOM + lines.join("\r\n"),
    "text/csv;charset=utf-8;"
  );
}

export function exportCourseOfferingJson(
  offering: CourseOffering,
  courseCode: string
) {
  triggerFileDownload(
    `${courseCode}_${offering.termId}_ARU_AKAD_Yedek.json`,
    JSON.stringify(offering, null, 2),
    "application/json;charset=utf-8;"
  );
}

function splitCsvRow(line: string, delimiter: string): string[] {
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

export interface CsvImportResult {
  mode: "granular" | "summary";
  updatedOffering: CourseOffering;
  message: string;
}

/**
 * Yüklenen CSV içeriğini başlık yapısına göre Granüler Öğrenci veya Özet Soru verisi olarak ayrıştırır
 * ve ders offering nesnesini hesaplama tutarlılığını koruyarak günceller.
 */
export function parseAndApplyCsvImport(
  rawText: string,
  offering: CourseOffering
): CsvImportResult {
  const clean = rawText.replace(/^\uFEFF/, "").trim();
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error("CSV dosyasında başlık ve en az bir veri satırı bulunmalıdır.");
  }

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = splitCsvRow(lines[0], delimiter).map((h) => h.trim());
  const normalizedHeaders = headers.map((h) => h.toLocaleLowerCase("tr-TR"));

  // Özet şablon mu?
  if (
    normalizedHeaders.includes("sorukodu") &&
    normalizedHeaders.includes("basariliogrencisayisi")
  ) {
    const codeIdx = normalizedHeaders.indexOf("sorukodu");
    const countIdx = normalizedHeaders.indexOf("basariliogrencisayisi");
    const avgIdx = normalizedHeaders.indexOf("ortalamapuan");

    const qByCode = new Map(
      offering.questions.map((q) => [q.code.toUpperCase(), q])
    );
    let updatedCount = 0;
    const nextQuestions = offering.questions.map((q) => ({ ...q }));

    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsvRow(lines[i], delimiter);
      const qCode = (cells[codeIdx] ?? "").toUpperCase();
      const targetQ = qByCode.get(qCode);
      if (!targetQ) continue;

      const parsedSuccess = Number((cells[countIdx] ?? "").replace(",", "."));
      const parsedAvg =
        avgIdx >= 0 ? Number((cells[avgIdx] ?? "").replace(",", ".")) : NaN;

      const idxInArray = nextQuestions.findIndex((item) => item.id === targetQ.id);
      if (idxInArray >= 0 && !Number.isNaN(parsedSuccess)) {
        nextQuestions[idxInArray] = {
          ...nextQuestions[idxInArray],
          summarySuccessfulCount: Math.max(0, Math.round(parsedSuccess)),
          summaryAverageScore: !Number.isNaN(parsedAvg)
            ? Math.max(0, Math.min(targetQ.maxPoints, parsedAvg))
            : nextQuestions[idxInArray].summaryAverageScore,
        };
        updatedCount++;
      }
    }

    if (updatedCount === 0) {
      throw new Error(
        "CSV içindeki SoruKodu değerleri mevcut soru matrisiyle eşleşmedi."
      );
    }

    return {
      mode: "summary",
      updatedOffering: {
        ...offering,
        dataEntryMode: "summary",
        questions: nextQuestions,
        updatedAt: new Date().toISOString(),
      },
      message: `${updatedCount} sorunun özet başarı verisi CSV'den aktarıldı.`,
    };
  }

  // Granüler şablon mu?
  if (
    normalizedHeaders.includes("ogrencino") ||
    normalizedHeaders.includes("öğrenci no") ||
    normalizedHeaders.includes("adsoyad")
  ) {
    const noIdx = Math.max(
      normalizedHeaders.indexOf("ogrencino"),
      normalizedHeaders.indexOf("öğrenci no")
    );
    const nameIdx = Math.max(
      normalizedHeaders.indexOf("adsoyad"),
      normalizedHeaders.indexOf("ad soyad")
    );

    if (noIdx < 0 || nameIdx < 0) {
      throw new Error("Granüler CSV şablonunda 'OgrenciNo' ve 'AdSoyad' sütunları zorunludur.");
    }

    const questionColMap: { colIdx: number; questionId: string; maxPoints: number }[] = [];
    for (let c = 0; c < headers.length; c++) {
      if (c === noIdx || c === nameIdx) continue;
      const qMatch = offering.questions.find(
        (q) => q.code.toUpperCase() === headers[c].toUpperCase()
      );
      if (qMatch) {
        questionColMap.push({
          colIdx: c,
          questionId: qMatch.id,
          maxPoints: qMatch.maxPoints,
        });
      }
    }

    const importedStudents: StudentScoreRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsvRow(lines[i], delimiter);
      const studentNo = cells[noIdx]?.trim();
      const fullName = cells[nameIdx]?.trim();
      if (!studentNo || !fullName) continue;

      const scores: Record<string, number | null> = {};
      for (const qCol of questionColMap) {
        const rawVal = (cells[qCol.colIdx] ?? "").replace(",", ".").trim();
        if (rawVal === "") {
          scores[qCol.questionId] = null;
        } else {
          const num = Number(rawVal);
          scores[qCol.questionId] = Number.isNaN(num)
            ? null
            : Math.max(0, Math.min(qCol.maxPoints, num));
        }
      }

      importedStudents.push({
        id: `st-imp-${Date.now()}-${i}`,
        studentNo,
        fullName,
        scores,
      });
    }

    if (importedStudents.length === 0) {
      throw new Error("CSV dosyasında geçerli öğrenci satırı bulunamadı.");
    }

    const interim: CourseOffering = {
      ...offering,
      dataEntryMode: "granular",
      registeredStudents: importedStudents.length,
      students: importedStudents,
      updatedAt: new Date().toISOString(),
    };

    const syncedQuestions = syncQuestionsWithGranularData(interim);

    return {
      mode: "granular",
      updatedOffering: {
        ...interim,
        questions: syncedQuestions,
      },
      message: `${importedStudents.length} öğrencinin granüler notları içe aktarıldı ve soru özetleriyle senkronize edildi.`,
    };
  }

  throw new Error(
    "Tanınmayan CSV formatı. Lütfen 'Şablon İndir' menüsündeki granüler veya özet şablonları kullanın."
  );
}
