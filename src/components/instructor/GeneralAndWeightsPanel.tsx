"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  DownloadCloud,
  Plus,
  Scale,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import type {
  AcademicTerm,
  CourseDefinition,
  CourseOffering,
  Department,
  DocItem,
  Faculty,
  PocItem,
  UserAccount,
} from "@/types/domain";

interface GeneralAndWeightsPanelProps {
  offering: CourseOffering;
  course: CourseDefinition;
  faculty?: Faculty;
  department?: Department;
  term?: AcademicTerm;
  instructor?: UserAccount;
  onUpdateOffering: (updater: (prev: CourseOffering) => CourseOffering) => void;
}

export function GeneralAndWeightsPanel({
  offering,
  course,
  faculty,
  department,
  term,
  instructor,
  onUpdateOffering,
}: GeneralAndWeightsPanelProps) {
  const [newDocDesc, setNewDocDesc] = useState("");
  const [newPocDesc, setNewPocDesc] = useState("");

  const weightsTotal =
    offering.weights.midterm +
    offering.weights.quiz +
    offering.weights.homework +
    offering.weights.final;
  const weightsValid = weightsTotal === 100;

  const updateWeight = (
    field: "midterm" | "quiz" | "homework" | "final",
    raw: string
  ) => {
    const val = Math.max(0, Math.min(100, Number(raw) || 0));
    onUpdateOffering((prev) => ({
      ...prev,
      weights: {
        ...prev.weights,
        [field]: val,
        makeupAuto: field === "final" ? val : prev.weights.final,
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddDoc = () => {
    const trimmed = newDocDesc.trim();
    if (!trimmed) return;
    const nextNum = offering.docs.length + 1;
    const newDoc: DocItem = {
      id: `doc-${Date.now()}`,
      code: `DÖÇ${nextNum}`,
      description: trimmed,
    };
    onUpdateOffering((prev) => ({
      ...prev,
      docs: [...prev.docs, newDoc],
      updatedAt: new Date().toISOString(),
    }));
    setNewDocDesc("");
  };

  const handleUpdateDocDesc = (id: string, description: string) => {
    onUpdateOffering((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (d.id === id ? { ...d, description } : d)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleRemoveDoc = (id: string) => {
    onUpdateOffering((prev) => ({
      ...prev,
      docs: prev.docs.filter((d) => d.id !== id),
      questions: prev.questions.map((q) => {
        const nextMap = { ...q.docMappings };
        delete nextMap[id];
        return { ...q, docMappings: nextMap };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddManualPoc = () => {
    const trimmed = newPocDesc.trim();
    if (!trimmed) return;
    const nextNum = offering.pocs.length + 1;
    const newPoc: PocItem = {
      id: `poc-${Date.now()}`,
      code: `PÖÇ${nextNum}`,
      description: trimmed,
      source: "manual",
    };
    onUpdateOffering((prev) => ({
      ...prev,
      pocs: [...prev.pocs, newPoc],
      updatedAt: new Date().toISOString(),
    }));
    setNewPocDesc("");
  };

  const handleSyncDeptPocs = () => {
    if (!department?.defaultPocs.length) return;
    onUpdateOffering((prev) => {
      const existingCodes = new Set(prev.pocs.map((p) => p.code));
      const additions: PocItem[] = department.defaultPocs
        .filter((tp) => !existingCodes.has(tp.code))
        .map((tp, idx) => ({
          id: `poc-dept-${Date.now()}-${idx}`,
          code: tp.code,
          description: tp.description,
          source: "department",
        }));
      if (additions.length === 0) return prev;
      return {
        ...prev,
        pocs: [...prev.pocs, ...additions],
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleUpdatePocDesc = (id: string, description: string) => {
    onUpdateOffering((prev) => ({
      ...prev,
      pocs: prev.pocs.map((p) => (p.id === id ? { ...p, description } : p)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleRemovePoc = (id: string) => {
    onUpdateOffering((prev) => ({
      ...prev,
      pocs: prev.pocs.filter((p) => p.id !== id),
      questions: prev.questions.map((q) => {
        const nextMap = { ...q.pocMappings };
        delete nextMap[id];
        return { ...q, pocMappings: nextMap };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  return (
    <div className="space-y-6">
      {/* 1. Genel Ders Bilgileri ve Parametreler */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-aru-navy/5 text-aru-navy flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-aru-navy">
                Genel Ders Bilgileri & Başarı Eşiği
              </h2>
              <p className="text-xs text-slate-500">
                Bu dönem ({term?.label}) için kayıtlı öğrenci sayısı ve hedef başarı eşiği bağımsız saklanır.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="offering-status" className="text-xs font-semibold text-slate-600">
              Dosya Durumu:
            </label>
            <select
              id="offering-status"
              value={offering.status}
              onChange={(e) =>
                onUpdateOffering((prev) => ({
                  ...prev,
                  status: e.target.value as CourseOffering["status"],
                  updatedAt: new Date().toISOString(),
                }))
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-aru-blue focus:outline-none"
            >
              <option value="Taslak">Taslak</option>
              <option value="Tamamlandı">Tamamlandı</option>
              <option value="Onaylandı">Onaylandı</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Fakülte / Yüksekokul
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1">
              {faculty?.name ?? "-"}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Bölüm / Program
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-2">
              <span>{department?.name ?? "-"}</span>
              {department?.accredited && (
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Akredite
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Ders Kodu & Adı
            </div>
            <div className="text-sm font-bold text-aru-navy mt-1">
              <span className="font-mono text-aru-blue">{course.code}</span> · {course.name}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Öğretim Elemanı
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1">
              {instructor ? `${instructor.title} ${instructor.fullName}` : "-"}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-sky-50 text-aru-blue flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <label
                  htmlFor="registered-students"
                  className="block text-xs font-bold text-slate-800"
                >
                  Kayıtlı Öğrenci Sayısı
                </label>
                <p className="text-[11px] text-slate-500">
                  Başarı yüzdesi bu sayı üzerinden hesaplanır
                </p>
              </div>
            </div>
            <input
              id="registered-students"
              type="number"
              min={0}
              max={500}
              value={offering.registeredStudents}
              onChange={(e) =>
                onUpdateOffering((prev) => ({
                  ...prev,
                  registeredStudents: Math.max(0, Number(e.target.value) || 0),
                  updatedAt: new Date().toISOString(),
                }))
              }
              className="w-24 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-right font-mono text-base font-bold text-aru-navy focus:border-aru-blue focus:bg-white focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <label
                  htmlFor="target-success"
                  className="block text-xs font-bold text-slate-800"
                >
                  Hedef Başarı Eşiği (%)
                </label>
                <p className="text-[11px] text-slate-500">
                  Üstü Yeşil, altı Kırmızı, eşit Sarı gösterilir
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                id="target-success"
                type="number"
                min={1}
                max={100}
                value={offering.targetSuccess}
                onChange={(e) =>
                  onUpdateOffering((prev) => ({
                    ...prev,
                    targetSuccess: Math.max(1, Math.min(100, Number(e.target.value) || 50)),
                    updatedAt: new Date().toISOString(),
                  }))
                }
                className="w-24 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-right font-mono text-base font-bold text-aru-navy focus:border-aru-blue focus:bg-white focus:outline-none"
              />
              <span className="text-sm font-bold text-slate-500">%</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Sınav Ağırlıkları */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-aru-navy/5 text-aru-navy flex items-center justify-center">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-aru-navy">Sınav Ağırlıkları</h2>
              <p className="text-xs text-slate-500">
                Vize, Kısa Sınav, Ödev ve Final toplamı %100 olmalıdır. Bütünleme otomatik olarak Final yerine geçer.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
              weightsValid
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            {weightsValid ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            Toplam: %{weightsTotal}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {(
            [
              { key: "midterm", label: "Ara Sınav (Vize)" },
              { key: "quiz", label: "Kısa Sınav" },
              { key: "homework", label: "Ödev / Proje" },
              { key: "final", label: "Final" },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <label
                htmlFor={`weight-${item.key}`}
                className="block text-xs font-semibold text-slate-600 mb-2"
              >
                {item.label}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id={`weight-${item.key}`}
                  type="number"
                  min={0}
                  max={100}
                  value={offering.weights[item.key]}
                  onChange={(e) => updateWeight(item.key, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-bold text-slate-900 focus:border-aru-blue focus:outline-none"
                />
                <span className="text-xs font-bold text-slate-500">%</span>
              </div>
            </div>
          ))}

          <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50/60 p-3.5">
            <div className="text-xs font-semibold text-sky-800 mb-2">
              Bütünleme (Oto)
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                readOnly
                value={offering.weights.makeupAuto}
                aria-label="Bütünleme Otomatik Ağırlık"
                className="w-full rounded-lg border border-sky-200 bg-white/80 px-3 py-1.5 font-mono text-sm font-bold text-sky-900 cursor-not-allowed"
              />
              <span className="text-xs font-bold text-sky-700">%</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. DÖÇ ve PÖÇ Listeleri */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* DÖÇ Listesi */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-aru-navy">
                Ders Öğrenme Çıktıları (DÖÇ)
              </h3>
              <p className="text-xs text-slate-500">
                Ders kapsamındaki kazanımları tanımlayın ve düzenleyin.
              </p>
            </div>
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs font-bold text-aru-blue">
              {offering.docs.length} DÖÇ
            </span>
          </div>

          <div className="space-y-2.5 flex-1">
            {offering.docs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
              >
                <span className="shrink-0 rounded-lg bg-aru-navy px-2.5 py-1.5 font-mono text-xs font-bold text-white">
                  {doc.code}
                </span>
                <input
                  type="text"
                  value={doc.description}
                  onChange={(e) => handleUpdateDocDesc(doc.id, e.target.value)}
                  aria-label={`${doc.code} açıklaması`}
                  className="flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs sm:text-sm text-slate-800 focus:border-aru-blue focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveDoc(doc.id)}
                  title={`${doc.code} sil`}
                  className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
            <input
              type="text"
              value={newDocDesc}
              onChange={(e) => setNewDocDesc(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddDoc()}
              placeholder="Yeni DÖÇ açıklaması yazın..."
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm focus:border-aru-blue focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddDoc}
              className="inline-flex items-center gap-1.5 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white px-3.5 py-2 text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>DÖÇ Ekle</span>
            </button>
          </div>
        </section>

        {/* PÖÇ Listesi */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-aru-navy">
                Program Öğrenme Çıktıları (PÖÇ)
              </h3>
              <p className="text-xs text-slate-500">
                Bölüm PÖÇ havuzundan aktarabilir veya manuel PÖÇ ekleyebilirsiniz.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSyncDeptPocs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-2.5 py-1.5 text-xs font-semibold text-sky-800 transition-colors"
            >
              <DownloadCloud className="w-3.5 h-3.5" />
              <span>Bölüm Havuzunu Aktar</span>
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {offering.pocs.map((poc) => (
              <div
                key={poc.id}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
              >
                <span className="shrink-0 rounded-lg bg-aru-blue px-2.5 py-1.5 font-mono text-xs font-bold text-white">
                  {poc.code}
                </span>
                <input
                  type="text"
                  value={poc.description}
                  onChange={(e) => handleUpdatePocDesc(poc.id, e.target.value)}
                  aria-label={`${poc.code} açıklaması`}
                  className="flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs sm:text-sm text-slate-800 focus:border-aru-blue focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemovePoc(poc.id)}
                  title={`${poc.code} sil`}
                  className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
            <input
              type="text"
              value={newPocDesc}
              onChange={(e) => setNewPocDesc(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddManualPoc()}
              placeholder="Manuel PÖÇ açıklaması yazın..."
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm focus:border-aru-blue focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddManualPoc}
              className="inline-flex items-center gap-1.5 rounded-xl bg-aru-blue hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Manuel Ekle</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
