"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileJson,
  Lightbulb,
  Printer,
  Sparkles,
} from "lucide-react";
import { AruCrest } from "@/components/shared/AruBrand";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { generateAiEvaluation } from "@/lib/aiEngine";
import { getExamLabel, STATUS_META } from "@/lib/constants";
import { exportCourseOfferingJson, exportCourseReportCsv } from "@/lib/csvUtils";
import type {
  AcademicTerm,
  AiRecommendationPriority,
  CourseAnalyticsSummary,
  CourseDefinition,
  CourseOffering,
  Department,
  Faculty,
  UserAccount,
} from "@/types/domain";

interface CourseReportPanelProps {
  offering: CourseOffering;
  course: CourseDefinition;
  faculty?: Faculty;
  department?: Department;
  term?: AcademicTerm;
  instructor?: UserAccount;
  analytics: CourseAnalyticsSummary;
}

const PRIORITY_STYLES: Record<AiRecommendationPriority, string> = {
  Kritik: "bg-rose-50 text-rose-700 border-rose-200",
  Yüksek: "bg-amber-50 text-amber-800 border-amber-200",
  Orta: "bg-sky-50 text-sky-800 border-sky-200",
  Bilgi: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export function CourseReportPanel({
  offering,
  course,
  faculty,
  department,
  term,
  instructor,
  analytics,
}: CourseReportPanelProps) {
  const aiReport = useMemo(
    () => generateAiEvaluation(offering, course, department, term, analytics),
    [offering, course, department, term, analytics]
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Rapor Aksiyon Çubuğu */}
      <div className="no-print rounded-2xl bg-white border border-slate-200 shadow-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-aru-navy">
            Ders Ölçme, Değerlendirme & AI Öneri Raporu
          </h2>
          <p className="text-xs text-slate-500">
            Resmi ARÜ-AKAD formatında PDF yazdırma veya CSV/JSON dışa aktarma alabilirsiniz.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportCourseReportCsv(offering, course, analytics)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>CSV Rapor</span>
          </button>
          <button
            type="button"
            onClick={() => exportCourseOfferingJson(offering, course.code)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors"
          >
            <FileJson className="w-4 h-4 text-amber-600" />
            <span>JSON Yedek</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white px-4 py-2 text-xs font-semibold transition-colors shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>PDF / Yazdır</span>
          </button>
        </div>
      </div>

      {/* Resmi Kurumsal Rapor Başlığı (Ekranda şık, yazdırmada antetli kağıt) */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-card print-shadow-none p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-aru-navy pb-4">
          <div className="flex items-center gap-3.5">
            <AruCrest size={50} />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-aru-blue">
                T.C. Ardahan Üniversitesi · ARÜ-AKAD
              </p>
              <h3 className="text-lg font-extrabold text-aru-navy">
                Ders Öğrenme Çıktıları ve Başarı Değerlendirme Raporu
              </h3>
              <p className="text-xs text-slate-600">
                {faculty?.name} · {department?.name}
              </p>
            </div>
          </div>
          <div className="text-right text-xs space-y-1">
            <div className="font-mono font-bold text-aru-navy text-sm">
              {course.code} · {course.name}
            </div>
            <div className="text-slate-600">
              Dönem: <strong>{term?.label}</strong> · Dosya:{" "}
              <strong>{offering.status}</strong>
            </div>
            <div className="text-slate-500">
              Yürütücü: {instructor ? `${instructor.title} ${instructor.fullName}` : "-"}
            </div>
          </div>
        </div>

        {/* Üst KPI Kartları */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print-break-avoid">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Genel Ders Başarısı
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold font-mono text-aru-navy">
                {analytics.overallSuccessRate !== null
                  ? `%${analytics.overallSuccessRate}`
                  : "-"}
              </span>
              <StatusBadge status={analytics.overallStatus} compact />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Hedef Başarı & Öğrenci
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold font-mono text-slate-900">
                %{analytics.targetSuccess}
              </span>
              <span className="text-xs font-semibold text-slate-600">
                {analytics.registeredStudents} Kayıtlı
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              DÖÇ Hedef Uyumu
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-2xl font-extrabold font-mono text-emerald-700">
                {analytics.passedDocsCount}/{analytics.docAnalytics.length}
              </span>
              <span className="text-xs font-semibold text-rose-600">
                {analytics.failedDocsCount} Hedef Altı
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              PÖÇ Hedef Uyumu
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-2xl font-extrabold font-mono text-aru-blue">
                {analytics.passedPocsCount}/{analytics.pocAnalytics.length}
              </span>
              <span className="text-xs font-semibold text-rose-600">
                {analytics.failedPocsCount} Hedef Altı
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Yapay Zeka Destekli Değerlendirme & Öneri Motoru */}
      <section className="rounded-2xl bg-gradient-to-br from-aru-navy via-[#102E57] to-[#163E73] text-white shadow-elevated print-shadow-none print:bg-white print:text-slate-900 print:border print:border-slate-300 p-6 space-y-5 print-break-avoid">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 print:border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sky-400/20 border border-sky-300/30 text-sky-200 print:text-aru-navy flex items-center justify-center">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">
                  Yapay Zeka Destekli Değerlendirme & Pedagojik Öneri Motoru
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 print:text-amber-800">
                  <Sparkles className="w-3 h-3" />
                  ARÜ-AI Analiz
                </span>
              </div>
              <p className="text-xs text-sky-100/80 print:text-slate-600 mt-0.5">
                {aiReport.executiveSummary}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white/10 print:bg-slate-100 border border-white/15 print:border-slate-300 px-4 py-2 text-center">
            <div className="text-[10px] uppercase tracking-wider text-sky-200 print:text-slate-600 font-semibold">
              Ölçme Sağlığı Skoru
            </div>
            <div className="text-xl font-extrabold font-mono">
              {aiReport.healthScore}/100 ·{" "}
              <span className="text-sm font-bold text-amber-300 print:text-aru-navy">
                {aiReport.healthLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Kritik Uyarılar */}
        {aiReport.criticalAlerts.length > 0 && (
          <div className="rounded-xl bg-rose-500/20 print:bg-rose-50 border border-rose-300/30 print:border-rose-200 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-200 print:text-rose-800">
              <AlertTriangle className="w-4 h-4" />
              <span>Kritik Dikkat Uyarıları</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-xs text-rose-100 print:text-rose-900">
              {aiReport.criticalAlerts.map((alert, i) => (
                <li key={i}>{alert}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Somut Pedagojik Öneriler */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {aiReport.recommendations.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl bg-white text-slate-900 p-4 space-y-2 border border-slate-200 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-aru-blue">
                  {rec.category}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${PRIORITY_STYLES[rec.priority]}`}
                >
                  {rec.priority}
                </span>
              </div>
              <h4 className="text-sm font-bold text-aru-navy flex items-start gap-1.5">
                <Lightbulb className="w-4 h-4 text-aru-gold shrink-0 mt-0.5" />
                <span>{rec.title}</span>
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">{rec.detail}</p>
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 text-xs text-slate-800">
                <strong className="text-aru-navy">Önerilen Aksiyon:</strong>{" "}
                {rec.suggestedAction}
              </div>
            </div>
          ))}
        </div>

        {/* Gelecek Dönem Eylem Kontrol Listesi */}
        <div className="rounded-xl bg-white/10 print:bg-slate-50 border border-white/15 print:border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-200 print:text-aru-navy mb-2">
            <ClipboardCheck className="w-4 h-4" />
            <span>Sonraki Dönem İyileştirme Kontrol Listesi</span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-100 print:text-slate-700">
            {aiReport.nextTermChecklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 print:text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* DÖÇ ve PÖÇ Detay Grafikleri */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* DÖÇ Başarı Çubukları */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-card print-shadow-none p-5 sm:p-6 space-y-4 print-break-avoid">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-aru-navy">
              DÖÇ Başarı Dağılımı (Hedef: %{analytics.targetSuccess})
            </h3>
          </div>
          <div className="space-y-3.5">
            {analytics.docAnalytics.map((doc) => (
              <div key={doc.id} className="space-y-1.5">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-aru-navy mr-1.5">
                      {doc.code}
                    </span>
                    <span className="text-slate-600">{doc.description}</span>
                  </div>
                  <StatusBadge status={doc.status} rate={doc.successRate} compact />
                </div>
                <div className="relative h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${STATUS_META[doc.status].barClass}`}
                    style={{ width: `${Math.min(100, doc.successRate ?? 0)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-aru-navy/70"
                    style={{ left: `${analytics.targetSuccess}%` }}
                    title={`Hedef Eşik: %${analytics.targetSuccess}`}
                  />
                </div>
                <div className="text-[11px] text-slate-400">
                  İlişkili Sorular:{" "}
                  {doc.contributingQuestions.length > 0
                    ? doc.contributingQuestions.join(", ")
                    : "Henüz eşleştirilmemiş"}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* PÖÇ Başarı Çubukları */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-card print-shadow-none p-5 sm:p-6 space-y-4 print-break-avoid">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-aru-navy">
              PÖÇ Başarı Dağılımı (Hedef: %{analytics.targetSuccess})
            </h3>
          </div>
          <div className="space-y-3.5">
            {analytics.pocAnalytics.map((poc) => (
              <div key={poc.id} className="space-y-1.5">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-aru-blue mr-1.5">
                      {poc.code}
                    </span>
                    <span className="text-slate-600">{poc.description}</span>
                  </div>
                  <StatusBadge status={poc.status} rate={poc.successRate} compact />
                </div>
                <div className="relative h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${STATUS_META[poc.status].barClass}`}
                    style={{ width: `${Math.min(100, poc.successRate ?? 0)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-aru-navy/70"
                    style={{ left: `${analytics.targetSuccess}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-400">
                  İlişkili Sorular:{" "}
                  {poc.contributingQuestions.length > 0
                    ? poc.contributingQuestions.join(", ")
                    : "Henüz eşleştirilmemiş"}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bloom Taksonomisi ve Sınav Bileşenleri */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white border border-slate-200 shadow-card print-shadow-none p-5 sm:p-6 space-y-3 print-break-avoid">
          <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5">
            Bloom Taksonomisi (1–6) Dağılımı ve Başarısı
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[11px] text-slate-500 border-b border-slate-100">
                  <th className="py-2">Düzey</th>
                  <th className="py-2 text-center">Soru</th>
                  <th className="py-2 text-center">Puan Payı</th>
                  <th className="py-2 text-right">Başarı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.bloomAnalytics.map((b) => (
                  <tr key={b.level}>
                    <td className="py-2 font-semibold text-slate-800">{b.label}</td>
                    <td className="py-2 text-center font-mono">{b.questionCount}</td>
                    <td className="py-2 text-center font-mono">%{b.sharePercent}</td>
                    <td className="py-2 text-right">
                      <StatusBadge status={b.status} rate={b.successRate} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl bg-white border border-slate-200 shadow-card print-shadow-none p-5 sm:p-6 space-y-3 print-break-avoid">
          <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5">
            Sınav Türü Bazlı Performans Özeti
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[11px] text-slate-500 border-b border-slate-100">
                  <th className="py-2">Sınav Türü</th>
                  <th className="py-2 text-center">Ağırlık</th>
                  <th className="py-2 text-center">Soru</th>
                  <th className="py-2 text-right">Başarı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.examAnalytics.map((ea) => (
                  <tr key={ea.examType}>
                    <td className="py-2 font-semibold text-slate-800">{ea.label}</td>
                    <td className="py-2 text-center font-mono">%{ea.weight}</td>
                    <td className="py-2 text-center font-mono">{ea.questionCount}</td>
                    <td className="py-2 text-right">
                      <StatusBadge status={ea.status} rate={ea.successRate} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Soru Düzeyi Detaylı Matris Raporu */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-card print-shadow-none p-5 sm:p-6 space-y-3 print-break-avoid">
        <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5">
          Soru Bazlı Başarı ve DÖÇ/PÖÇ İzleme Tablosu
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="py-2.5 px-3">Soru</th>
                <th className="py-2.5 px-3">Sınav</th>
                <th className="py-2.5 px-3">Bloom</th>
                <th className="py-2.5 px-3 text-center">Başarılı / Kayıtlı</th>
                <th className="py-2.5 px-3 text-center">Ort. Puan</th>
                <th className="py-2.5 px-3">DÖÇ / PÖÇ</th>
                <th className="py-2.5 px-3 text-right">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.questionAnalytics.map((qa) => (
                <tr key={qa.questionId}>
                  <td className="py-2 px-3 font-mono font-bold text-aru-navy">
                    {qa.code}
                  </td>
                  <td className="py-2 px-3">{getExamLabel(qa.examType)}</td>
                  <td className="py-2 px-3 font-mono">Bloom-{qa.bloomLevel}</td>
                  <td className="py-2 px-3 text-center font-mono">
                    {qa.successfulCount} / {qa.registeredCount}
                  </td>
                  <td className="py-2 px-3 text-center font-mono">
                    {qa.averageScore !== null ? `${qa.averageScore} / ${qa.maxPoints}` : "-"}
                  </td>
                  <td className="py-2 px-3 text-[11px] text-slate-600">
                    {[...qa.linkedDocCodes, ...qa.linkedPocCodes].join(", ") || "-"}
                  </td>
                  <td className="py-2 px-3 text-right">
                    <StatusBadge status={qa.status} rate={qa.successRate} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
