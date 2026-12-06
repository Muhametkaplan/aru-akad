"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleFileUpload = async (file: File) => {
    setUploadFeedback(null);
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith(".json")) {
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
                  CSV veya JSON Veri Yükle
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
                Dosya seçmek için tıklayın (.csv veya .json)
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Türkçe Excel noktalı virgül (;) ve virgül (,) ayraçları desteklenir.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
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
    </div>
  );
}
