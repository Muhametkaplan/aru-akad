"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  FileUp,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  evaluateThresholdStatus,
  round1,
  syncQuestionsWithGranularData,
} from "@/lib/calculations";
import { getBloomMeta, getExamLabel } from "@/lib/constants";
import {
  downloadGranularTemplateCsv,
  downloadSummaryTemplateCsv,
  exportCourseOfferingJson,
  parseAndApplyCsvImport,
} from "@/lib/csvUtils";
import {
  applyBulkStudentsToOffering,
  downloadStudentBulkExcelTemplate,
  parseBulkStudentsFromExcelBuffer,
  parseBulkStudentsFromPastedText,
  type BulkImportMode,
  type BulkStudentParseResult,
} from "@/lib/excelUtils";
import type {
  CourseAnalyticsSummary,
  CourseOffering,
  DataEntryMode,
  StudentScoreRow,
} from "@/types/domain";

interface DataEntryPanelProps {
  offering: CourseOffering;
  courseCode: string;
  analytics: CourseAnalyticsSummary;
  onUpdateOffering: (updater: (prev: CourseOffering) => CourseOffering) => void;
}

export function DataEntryPanel({
  offering,
  courseCode,
  analytics,
  onUpdateOffering,
}: DataEntryPanelProps) {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [newStudentNo, setNewStudentNo] = useState("");
  const [newStudentName, setNewStudentName] = useState("");
  const [bulkExcelModalOpen, setBulkExcelModalOpen] = useState(false);
  const [bulkTab, setBulkTab] = useState<"file" | "paste">("file");
  const [bulkImportMode, setBulkImportMode] = useState<BulkImportMode>("merge");
  const [bulkPasteText, setBulkPasteText] = useState("");
  const [bulkPreview, setBulkPreview] = useState<BulkStudentParseResult | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkFileName, setBulkFileName] = useState<string | null>(null);
  const [bulkSuccessBanner, setBulkSuccessBanner] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bulkExcelFileInputRef = useRef<HTMLInputElement>(null);

  const handleModeSwitch = (targetMode: DataEntryMode) => {
    if (targetMode === offering.dataEntryMode) return;
    onUpdateOffering((prev) => {
      if (targetMode === "summary") {
        // Granüler veriden özet sayıları senkronize ederek geç
        const synced = syncQuestionsWithGranularData(prev);
        return {
          ...prev,
          dataEntryMode: "summary",
          questions: synced,
          updatedAt: new Date().toISOString(),
        };
      }
      return {
        ...prev,
        dataEntryMode: "granular",
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleSyncRegisteredCount = () => {
    onUpdateOffering((prev) => ({
      ...prev,
      registeredStudents: prev.students.length,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleStudentScoreChange = (
    studentId: string,
    questionId: string,
    rawVal: string,
    maxPoints: number
  ) => {
    const parsed =
      rawVal.trim() === ""
        ? null
        : Math.max(0, Math.min(maxPoints, Number(rawVal) || 0));

    onUpdateOffering((prev) => {
      const nextStudents = prev.students.map((st) =>
        st.id === studentId
          ? { ...st, scores: { ...st.scores, [questionId]: parsed } }
          : st
      );
      const interim: CourseOffering = { ...prev, students: nextStudents };
      return {
        ...interim,
        questions: syncQuestionsWithGranularData(interim),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleAddStudent = () => {
    const no = newStudentNo.trim() || `2501010${offering.students.length + 11}`;
    const name = newStudentName.trim() || `Yeni Öğrenci ${offering.students.length + 1}`;
    const newRow: StudentScoreRow = {
      id: `st-${Date.now()}`,
      studentNo: no,
      fullName: name,
      scores: {},
    };
    onUpdateOffering((prev) => {
      const nextStudents = [...prev.students, newRow];
      const interim: CourseOffering = {
        ...prev,
        students: nextStudents,
        registeredStudents:
          prev.registeredStudents === prev.students.length
            ? nextStudents.length
            : prev.registeredStudents,
      };
      return {
        ...interim,
        questions: syncQuestionsWithGranularData(interim),
        updatedAt: new Date().toISOString(),
      };
    });
    setNewStudentNo("");
    setNewStudentName("");
  };

  const handleRemoveStudent = (studentId: string) => {
    onUpdateOffering((prev) => {
      const nextStudents = prev.students.filter((st) => st.id !== studentId);
      const interim: CourseOffering = { ...prev, students: nextStudents };
      return {
        ...interim,
        questions: syncQuestionsWithGranularData(interim),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleSummaryCountChange = (questionId: string, rawVal: string) => {
    const count = Math.max(
      0,
      Math.min(
        offering.registeredStudents > 0 ? offering.registeredStudents : 500,
        Number(rawVal) || 0
      )
    );
    onUpdateOffering((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === questionId ? { ...q, summarySuccessfulCount: count } : q
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSummaryAvgChange = (
    questionId: string,
    rawVal: string,
    maxPoints: number
  ) => {
    const avg = Math.max(0, Math.min(maxPoints, Number(rawVal) || 0));
    onUpdateOffering((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === questionId ? { ...q, summaryAverageScore: avg } : q
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const openBulkExcelModal = () => {
    setBulkError(null);
    setBulkPreview(null);
    setBulkFileName(null);
    setBulkPasteText("");
    setBulkTab("file");
    setBulkImportMode("merge");
    setBulkExcelModalOpen(true);
  };

  const handleBulkExcelFileSelect = async (file: File) => {
    setBulkError(null);
    setBulkFileName(file.name);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".csv") || lower.endsWith(".tsv") || lower.endsWith(".txt")) {
        const text = await file.text();
        const parsed = parseBulkStudentsFromPastedText(text, offering);
        setBulkPreview(parsed);
      } else {
        const buffer = await file.arrayBuffer();
        const parsed = parseBulkStudentsFromExcelBuffer(buffer, offering);
        setBulkPreview(parsed);
      }
    } catch (err) {
      setBulkPreview(null);
      setBulkError(
        err instanceof Error ? err.message : "Excel dosyası okunamadı."
      );
    }
  };

  const handleBulkPasteChange = (value: string) => {
    setBulkPasteText(value);
    setBulkError(null);
    if (!value.trim()) {
      setBulkPreview(null);
      return;
    }
    try {
      const parsed = parseBulkStudentsFromPastedText(value, offering);
      setBulkPreview(parsed);
    } catch (err) {
      setBulkPreview(null);
      setBulkError(
        err instanceof Error ? err.message : "Yapıştırılan veri çözümlenemedi."
      );
    }
  };

  const handleConfirmBulkImport = () => {
    if (!bulkPreview) return;
    const result = applyBulkStudentsToOffering(offering, bulkPreview, bulkImportMode);
    onUpdateOffering(() => result.updatedOffering);
    setBulkSuccessBanner(result.message);
    setBulkExcelModalOpen(false);
  };

  const handleFileUpload = async (file: File) => {
    setUploadFeedback(null);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const buffer = await file.arrayBuffer();
        const parsed = parseBulkStudentsFromExcelBuffer(buffer, offering);
        const applied = applyBulkStudentsToOffering(offering, parsed, "merge");
        onUpdateOffering(() => applied.updatedOffering);
        setUploadFeedback({ type: "success", text: applied.message });
      } else if (lower.endsWith(".json")) {
        const text = await file.text();
        const parsed = JSON.parse(text) as CourseOffering;
        if (!parsed || !Array.isArray(parsed.questions) || !Array.isArray(parsed.docs)) {
          throw new Error("Geçersiz ARÜ-AKAD JSON yedek dosyası.");
        }
        onUpdateOffering((prev) => ({
          ...parsed,
          id: prev.id,
          courseId: prev.courseId,
          termId: prev.termId,
          updatedAt: new Date().toISOString(),
        }));
        setUploadFeedback({
          type: "success",
          text: "JSON ders verisi başarıyla içe aktarıldı ve dönem kaydıyla senkronize edildi.",
        });
      } else {
        const text = await file.text();
        const result = parseAndApplyCsvImport(text, offering);
        onUpdateOffering(() => result.updatedOffering);
        setUploadFeedback({ type: "success", text: result.message });
      }
    } catch (err) {
      setUploadFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Dosya okunamadı.",
      });
    }
  };

  const studentAnalyticsMap = new Map(
    analytics.studentAnalytics.map((sa) => [sa.studentId, sa])
  );

  return (
    <div className="space-y-5">
      {/* Üst Kontrol Çubuğu: Mod Seçici, Şablon İndirme, Veri Yükleme */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-2">
            Veri Giriş Yöntemi:
          </span>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => handleModeSwitch("granular")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                offering.dataEntryMode === "granular"
                  ? "bg-aru-navy text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Granüler Öğrenci Notları</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("summary")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                offering.dataEntryMode === "summary"
                  ? "bg-aru-navy text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Özet Sayısal Giriş</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadGranularTemplateCsv(offering, courseCode)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-aru-blue" />
            <span>Granüler Şablon (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => downloadSummaryTemplateCsv(offering, courseCode)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Özet Şablon (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => exportCourseOfferingJson(offering, courseCode)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-amber-600" />
            <span>JSON Yedek</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setUploadFeedback(null);
              setUploadModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-aru-blue hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold transition-colors shadow-sm"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Veri Yükle</span>
          </button>
        </div>
      </section>

      {/* Senkronizasyon Uyarısı */}
      {offering.dataEntryMode === "granular" &&
        offering.students.length !== offering.registeredStudents && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Genel bilgilerdeki kayıtlı öğrenci sayısı (
                <strong>{offering.registeredStudents}</strong>) ile öğrenci listesindeki
                kayıt sayısı (<strong>{offering.students.length}</strong>) farklı.
              </span>
            </div>
            <button
              type="button"
              onClick={handleSyncRegisteredCount}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Kayıtlı Sayıyı {offering.students.length} Yap</span>
            </button>
          </div>
        )}

      {/* Mod 1: Granüler Öğrenci Not Girişi */}
      {offering.dataEntryMode === "granular" ? (
        <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-aru-navy">
                Öğrenci Not Girişi (Granüler Veri)
              </h3>
              <p className="text-xs text-slate-500">
                Öğrencilerin soru bazlı puanları girildikçe, %{offering.targetSuccess} başarı
                eşiğini geçen öğrenci sayıları otomatik olarak özet modla senkronize edilir.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {offering.students.length} Öğrenci Kaydı
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-3 w-10">#</th>
                  <th className="py-3 px-3">Öğrenci No</th>
                  <th className="py-3 px-3">Ad Soyad</th>
                  {offering.questions.map((q) => (
                    <th key={q.id} className="py-3 px-2 text-center border-l border-slate-200">
                      <div className="font-mono text-aru-navy">{q.code}</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        Max {q.maxPoints}
                      </div>
                    </th>
                  ))}
                  <th className="py-3 px-3 text-center border-l border-slate-200">
                    Ağırlıklı Ort.
                  </th>
                  <th className="py-3 px-3 text-center">Sil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {offering.students.length === 0 ? (
                  <tr>
                    <td
                      colSpan={offering.questions.length + 5}
                      className="py-8 text-center text-slate-500"
                    >
                      Bu dönem için henüz öğrenci not kaydı eklenmemiş. Aşağıdan yeni
                      öğrenci ekleyebilir veya CSV şablonu ile toplu yükleme yapabilirsiniz.
                    </td>
                  </tr>
                ) : (
                  offering.students.map((st, idx) => {
                    const sa = studentAnalyticsMap.get(st.id);
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                          {st.studentNo}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">
                          {st.fullName}
                        </td>
                        {offering.questions.map((q) => {
                          const val = st.scores[q.id];
                          const passScore = q.maxPoints * (offering.targetSuccess / 100);
                          const isPass =
                            val !== null && val !== undefined && val >= passScore;
                          return (
                            <td
                              key={q.id}
                              className="py-1.5 px-2 text-center border-l border-slate-100"
                            >
                              <input
                                type="number"
                                min={0}
                                max={q.maxPoints}
                                step="0.5"
                                value={val === null || val === undefined ? "" : val}
                                onChange={(e) =>
                                  handleStudentScoreChange(
                                    st.id,
                                    q.id,
                                    e.target.value,
                                    q.maxPoints
                                  )
                                }
                                aria-label={`${st.fullName} ${q.code} puanı`}
                                className={`w-16 rounded-lg border px-2 py-1 text-center font-mono text-xs font-semibold focus:outline-none ${
                                  val === null || val === undefined
                                    ? "border-slate-200 bg-slate-50 text-slate-400"
                                    : isPass
                                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-800"
                                      : "border-rose-200 bg-rose-50/60 text-rose-800"
                                }`}
                              />
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-center border-l border-slate-100">
                          <StatusBadge
                            status={sa?.status ?? "neutral"}
                            rate={sa?.weightedAverage ?? null}
                            compact
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveStudent(st.id)}
                            title={`${st.fullName} sil`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Toplu Excel Aktarım Bildirimi */}
          {bulkSuccessBanner && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-emerald-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{bulkSuccessBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setBulkSuccessBanner(null)}
                className="rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
                aria-label="Bildirimi kapat"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Yeni Öğrenci Ekleme Satırı */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={newStudentNo}
              onChange={(e) => setNewStudentNo(e.target.value)}
              placeholder="Öğrenci No (ör. 250101013)"
              className="w-48 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs focus:border-aru-blue focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              value={newStudentName}
              onChange={(e) => setNewStudentName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddStudent()}
              placeholder="Öğrenci Adı Soyadı"
              className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-aru-blue focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddStudent}
              className="inline-flex items-center gap-1.5 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white px-4 py-2 text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Öğrenci Ekle</span>
            </button>
            <button
              type="button"
              onClick={openBulkExcelModal}
              title="Excel (.xlsx, .xls, .csv) dosyası veya kopyala-yapıştır ile toplu öğrenci ekle"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold transition-colors shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel ile Toplu Ekle</span>
            </button>
          </div>
        </section>
      ) : (
        /* Mod 2: Özet Sayısal Veri Girişi */
        <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-aru-navy">
              Özet Sayısal Veri Girişi (Soru Bazlı Başarılı Öğrenci Sayısı)
            </h3>
            <p className="text-xs text-slate-500">
              Toplam {offering.registeredStudents} kayıtlı öğrenci üzerinden her soruda
              başarılı/doğru yanıtlayan öğrenci sayısını girin. Yüzde ve eşik renkleri anlık güncellenir.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-3">Soru</th>
                  <th className="py-3 px-3">Sınav Türü</th>
                  <th className="py-3 px-3">Bloom</th>
                  <th className="py-3 px-3 text-right">Max Puan</th>
                  <th className="py-3 px-3 text-center">Başarılı Öğrenci Sayısı</th>
                  <th className="py-3 px-3 text-center">Ortalama Puan</th>
                  <th className="py-3 px-3 text-center">Başarı (%) & Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {offering.questions.map((q) => {
                  const bloom = getBloomMeta(q.bloomLevel);
                  const rate =
                    offering.registeredStudents > 0
                      ? round1(
                          (q.summarySuccessfulCount / offering.registeredStudents) * 100
                        )
                      : null;
                  const status = evaluateThresholdStatus(rate, offering.targetSuccess);
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-aru-navy">
                        {q.code}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {getExamLabel(q.examType)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${bloom.colorClass}`}
                        >
                          {bloom.shortLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">
                        {q.maxPoints}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={offering.registeredStudents || 500}
                            value={q.summarySuccessfulCount}
                            onChange={(e) =>
                              handleSummaryCountChange(q.id, e.target.value)
                            }
                            aria-label={`${q.code} başarılı öğrenci sayısı`}
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono font-bold text-slate-900 focus:border-aru-blue focus:outline-none"
                          />
                          <span className="text-slate-400">
                            / {offering.registeredStudents}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={q.maxPoints}
                          step="0.5"
                          value={q.summaryAverageScore}
                          onChange={(e) =>
                            handleSummaryAvgChange(q.id, e.target.value, q.maxPoints)
                          }
                          aria-label={`${q.code} ortalama puan`}
                          className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono font-semibold text-slate-800 focus:border-aru-blue focus:outline-none"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <StatusBadge status={status} rate={rate} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Veri Yükleme Modalı */}
      {uploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileUp className="w-5 h-5 text-aru-blue" />
                <h3 className="text-base font-bold text-aru-navy">
                  Excel, CSV veya JSON Veri Yükle
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              &ldquo;Granüler Şablon (CSV)&rdquo;, &ldquo;Özet Şablon (CSV)&rdquo; veya
              daha önce dışa aktardığınız &ldquo;JSON Yedek&rdquo; dosyasını yükleyebilirsiniz.
              Sistem formatı otomatik algılar ve tüm DÖÇ/PÖÇ hesaplamalarını senkronize eder.
            </p>

            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 hover:border-aru-blue bg-slate-50 hover:bg-sky-50/40 p-8 text-center transition-colors"
            >
              <Upload className="w-8 h-8 text-aru-blue mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-800">
                Dosya seçmek için tıklayın (.xlsx, .xls, .csv veya .json)
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Excel çalışma kitapları ile Türkçe noktalı virgül (;) ve virgül (,) ayraçlı CSV dosyaları desteklenir.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                  e.target.value = "";
                }}
              />
            </div>

            {uploadFeedback && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-start gap-2 ${
                  uploadFeedback.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                {uploadFeedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{uploadFeedback.text}</span>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel ile Toplu Öğrenci Ekleme Modalı */}
      {bulkExcelModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-aru-navy">
                    Excel ile Toplu Öğrenci Ekle
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    OBS / Excel listesini (.xlsx, .xls, .csv) yükleyin veya doğrudan kopyalayıp yapıştırın.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBulkExcelModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Yöntem Sekmeleri + Şablon İndirme Kısayolu */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setBulkTab("file");
                    setBulkError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    bulkTab === "file"
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Excel Dosyası Yükle</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkTab("paste");
                    setBulkError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    bulkTab === "paste"
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Excel&apos;den Yapıştır</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => downloadStudentBulkExcelTemplate(offering, courseCode)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Örnek Excel Şablonu (.xlsx)</span>
              </button>
            </div>

            {/* Sekme 1: Excel Dosyası Yükle */}
            {bulkTab === "file" ? (
              <div
                onClick={() => bulkExcelFileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void handleBulkExcelFileSelect(dropped);
                }}
                className="cursor-pointer rounded-xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/80 p-7 text-center transition-colors"
              >
                <FileSpreadsheet className="w-9 h-9 text-emerald-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-800">
                  {bulkFileName
                    ? `Seçilen dosya: ${bulkFileName} (değiştirmek için tıklayın)`
                    : "Excel dosyasını buraya sürükleyin veya seçmek için tıklayın"}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Desteklenen biçimler: <strong>.xlsx, .xls, .csv</strong> — &ldquo;Öğrenci No&rdquo;, &ldquo;Ad Soyad&rdquo; (veya ayrı &ldquo;Ad&rdquo; / &ldquo;Soyad&rdquo;) ve isteğe bağlı soru puan sütunları otomatik eşleştirilir.
                </p>
                <input
                  ref={bulkExcelFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleBulkExcelFileSelect(file);
                    e.target.value = "";
                  }}
                />
              </div>
            ) : (
              /* Sekme 2: Excel'den Kopyala-Yapıştır */
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Excel veya OBS tablosundan öğrenci satırlarını kopyalayıp (Ctrl+C) aşağıya yapıştırın (Ctrl+V):
                </label>
                <textarea
                  rows={6}
                  value={bulkPasteText}
                  onChange={(e) => handleBulkPasteChange(e.target.value)}
                  placeholder={"250101101\tAhmet Yılmaz\n250101102\tAyşe Demir\n250101103\tMehmet Kaya"}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-500 p-3 font-mono text-xs text-slate-800 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Başlıklı (<code>OgrenciNo / AdSoyad / V1 / F1...</code>) veya başlıksız 2–3 sütunlu (<code>No + Ad Soyad</code> veya <code>No + Ad + Soyad</code>) Excel seçimleri otomatik algılanır.
                </p>
              </div>
            )}

            {/* Hata Mesajı */}
            {bulkError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{bulkError}</span>
              </div>
            )}

            {/* Canlı Önizleme ve Aktarım Seçeneği */}
            {bulkPreview && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {bulkPreview.rows.length} Öğrenci Algılandı
                    </span>
                    <span className="rounded-full bg-sky-100 text-sky-800 font-semibold px-2.5 py-0.5">
                      {bulkPreview.newCount} Yeni
                    </span>
                    {bulkPreview.existingCount > 0 && (
                      <span className="rounded-full bg-amber-100 text-amber-800 font-semibold px-2.5 py-0.5">
                        {bulkPreview.existingCount} Mevcut
                      </span>
                    )}
                    {bulkPreview.matchedQuestionCodes.length > 0 && (
                      <span className="rounded-full bg-indigo-100 text-indigo-800 font-semibold px-2.5 py-0.5">
                        Not Sütunları: {bulkPreview.matchedQuestionCodes.join(", ")}
                      </span>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                        <th className="py-2 px-3 w-10">#</th>
                        <th className="py-2 px-3">Öğrenci No</th>
                        <th className="py-2 px-3">Ad Soyad</th>
                        <th className="py-2 px-3 text-right">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bulkPreview.rows.slice(0, 8).map((row, idx) => (
                        <tr key={`${row.studentNo}-${idx}`}>
                          <td className="py-1.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-1.5 px-3 font-mono font-semibold text-slate-800">
                            {row.studentNo}
                          </td>
                          <td className="py-1.5 px-3 text-slate-800">{row.fullName}</td>
                          <td className="py-1.5 px-3 text-right">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                row.isExisting
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              }`}
                            >
                              {row.isExisting ? "Güncellenecek" : "Yeni"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {bulkPreview.rows.length > 8 && (
                    <div className="px-3 py-1.5 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-100 text-center">
                      ... ve {bulkPreview.rows.length - 8} öğrenci daha
                    </div>
                  )}
                </div>

                {/* Mevcut Listeye Ekle vs Değiştir */}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="radio"
                      name="bulkImportMode"
                      checked={bulkImportMode === "merge"}
                      onChange={() => setBulkImportMode("merge")}
                      className="accent-emerald-600"
                    />
                    <span>Mevcut listeye ekle (eşleşen numaraları güncelle)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="radio"
                      name="bulkImportMode"
                      checked={bulkImportMode === "replace"}
                      onChange={() => setBulkImportMode("replace")}
                      className="accent-rose-600"
                    />
                    <span>Mevcut listeyi tamamen değiştir</span>
                  </label>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBulkExcelModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={!bulkPreview}
                onClick={handleConfirmBulkImport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-4 py-2 text-xs font-semibold transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {bulkPreview
                    ? `${bulkPreview.rows.length} Öğrenciyi Aktar`
                    : "Öğrencileri Aktar"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
