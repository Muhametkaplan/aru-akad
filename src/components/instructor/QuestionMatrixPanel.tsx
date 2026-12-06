"use client";

import React from "react";
import { Grid3X3, Info, Plus, Trash2 } from "lucide-react";
import { BLOOM_LEVELS, EXAM_TYPES, QUESTION_TYPES } from "@/lib/constants";
import type {
  BloomLevel,
  CourseOffering,
  ExamType,
  MappingWeight,
  QuestionItem,
  QuestionType,
} from "@/types/domain";

interface QuestionMatrixPanelProps {
  offering: CourseOffering;
  onUpdateOffering: (updater: (prev: CourseOffering) => CourseOffering) => void;
}

const WEIGHT_LABELS: Record<MappingWeight, string> = {
  0: "0",
  1: "1",
  2: "2",
  3: "3",
};

const WEIGHT_STYLES: Record<MappingWeight, string> = {
  0: "bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200",
  1: "bg-sky-100 text-sky-800 border-sky-300 hover:bg-sky-200 font-bold",
  2: "bg-blue-600 text-white border-blue-700 hover:bg-blue-700 font-bold",
  3: "bg-aru-navy text-white border-aru-navy-dark hover:bg-aru-navy-light font-bold",
};

export function QuestionMatrixPanel({
  offering,
  onUpdateOffering,
}: QuestionMatrixPanelProps) {
  const handleAddQuestion = () => {
    const existingMidtermCount = offering.questions.filter(
      (q) => q.examType === "midterm"
    ).length;
    const newQ: QuestionItem = {
      id: `q-${Date.now()}`,
      code: `V${existingMidtermCount + 1}`,
      examType: "midterm",
      questionType: "Klasik (Yazılı)",
      bloomLevel: 3,
      maxPoints: 20,
      docMappings: {},
      pocMappings: {},
      summarySuccessfulCount: 0,
      summaryAverageScore: 0,
    };

    onUpdateOffering((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleUpdateQuestion = (
    qId: string,
    patch: Partial<QuestionItem>
  ) => {
    onUpdateOffering((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleRemoveQuestion = (qId: string) => {
    onUpdateOffering((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== qId),
      students: prev.students.map((st) => {
        const nextScores = { ...st.scores };
        delete nextScores[qId];
        return { ...st, scores: nextScores };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  const cycleMapping = (
    qId: string,
    kind: "doc" | "poc",
    targetId: string
  ) => {
    onUpdateOffering((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== qId) return q;
        const map = kind === "doc" ? { ...q.docMappings } : { ...q.pocMappings };
        const current = (map[targetId] ?? 0) as MappingWeight;
        const next = ((current + 1) % 4) as MappingWeight;
        if (next === 0) {
          delete map[targetId];
        } else {
          map[targetId] = next;
        }
        return kind === "doc"
          ? { ...q, docMappings: map }
          : { ...q, pocMappings: map };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  // Sınav türü bazlı toplam puan kontrolü
  const pointsByExam = EXAM_TYPES.map((exam) => ({
    ...exam,
    total: offering.questions
      .filter((q) => q.examType === exam.type)
      .reduce((sum, q) => sum + (Number(q.maxPoints) || 0), 0),
    count: offering.questions.filter((q) => q.examType === exam.type).length,
  })).filter((e) => e.count > 0);

  return (
    <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-aru-navy/5 text-aru-navy flex items-center justify-center">
            <Grid3X3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-aru-navy">
              Soru Matrisi, Bloom (1–6) ve DÖÇ / PÖÇ İlişkileri
            </h2>
            <p className="text-xs text-slate-500">
              Her soruyu tek veya birden fazla DÖÇ/PÖÇ ile eşleştirin. Hücreye tıklayarak katkı düzeyini (0: Yok, 1: Temel, 2: Orta, 3: Güçlü) değiştirin.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddQuestion}
          className="inline-flex items-center gap-1.5 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white px-4 py-2 text-xs font-semibold transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Soru Ekle</span>
        </button>
      </div>

      {/* Sınav Puan Toplam Özeti */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 mr-1">
          <Info className="w-3.5 h-3.5 text-aru-blue" />
          Sınav Puan Toplamları:
        </span>
        {pointsByExam.map((pe) => (
          <span
            key={pe.type}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              pe.total === 100
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            {pe.label}: {pe.total} puan
          </span>
        ))}
        <span className="ml-auto text-[11px] text-slate-500">
          Katkı Düzeyleri: <strong className="text-slate-700">0</strong> İlişkisiz ·{" "}
          <strong className="text-sky-700">1</strong> Temel ·{" "}
          <strong className="text-blue-700">2</strong> Orta ·{" "}
          <strong className="text-aru-navy">3</strong> Güçlü
        </span>
      </div>

      {/* Matris Tablosu */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <th className="py-3 px-3">Soru</th>
              <th className="py-3 px-3">Sınav Türü</th>
              <th className="py-3 px-3">Soru Tipi</th>
              <th className="py-3 px-3">Bloom (1–6)</th>
              <th className="py-3 px-3 text-right">Puan</th>
              {offering.docs.map((doc) => (
                <th
                  key={doc.id}
                  title={doc.description}
                  className="py-3 px-2 text-center bg-blue-50/50 text-aru-navy border-l border-slate-200"
                >
                  {doc.code}
                </th>
              ))}
              {offering.pocs.map((poc) => (
                <th
                  key={poc.id}
                  title={poc.description}
                  className="py-3 px-2 text-center bg-amber-50/50 text-amber-900 border-l border-slate-200"
                >
                  {poc.code}
                </th>
              ))}
              <th className="py-3 px-3 text-center border-l border-slate-200">Sil</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {offering.questions.map((q) => (
              <tr key={q.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-2.5 px-3">
                  <input
                    type="text"
                    value={q.code}
                    onChange={(e) =>
                      handleUpdateQuestion(q.id, { code: e.target.value.toUpperCase() })
                    }
                    aria-label="Soru Kodu"
                    className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold text-aru-navy focus:border-aru-blue focus:outline-none"
                  />
                </td>
                <td className="py-2.5 px-3">
                  <select
                    value={q.examType}
                    onChange={(e) =>
                      handleUpdateQuestion(q.id, {
                        examType: e.target.value as ExamType,
                      })
                    }
                    aria-label={`${q.code} Sınav Türü`}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-aru-blue focus:outline-none"
                  >
                    {EXAM_TYPES.map((ex) => (
                      <option key={ex.type} value={ex.type}>
                        {ex.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2.5 px-3">
                  <select
                    value={q.questionType}
                    onChange={(e) =>
                      handleUpdateQuestion(q.id, {
                        questionType: e.target.value as QuestionType,
                      })
                    }
                    aria-label={`${q.code} Soru Tipi`}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-aru-blue focus:outline-none"
                  >
                    {QUESTION_TYPES.map((qt) => (
                      <option key={qt} value={qt}>
                        {qt}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2.5 px-3">
                  <select
                    value={q.bloomLevel}
                    onChange={(e) =>
                      handleUpdateQuestion(q.id, {
                        bloomLevel: Number(e.target.value) as BloomLevel,
                      })
                    }
                    aria-label={`${q.code} Bloom Düzeyi`}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 focus:border-aru-blue focus:outline-none"
                  >
                    {BLOOM_LEVELS.map((b) => (
                      <option key={b.level} value={b.level}>
                        {b.shortLabel}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={q.maxPoints}
                    onChange={(e) =>
                      handleUpdateQuestion(q.id, {
                        maxPoints: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    aria-label={`${q.code} Soru Puanı`}
                    className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right font-mono text-xs font-bold text-slate-900 focus:border-aru-blue focus:outline-none"
                  />
                </td>

                {/* DÖÇ Hücreleri */}
                {offering.docs.map((doc) => {
                  const weight = (q.docMappings[doc.id] ?? 0) as MappingWeight;
                  return (
                    <td
                      key={doc.id}
                      className="py-2 px-1.5 text-center border-l border-slate-100"
                    >
                      <button
                        type="button"
                        onClick={() => cycleMapping(q.id, "doc", doc.id)}
                        title={`${q.code} ↔ ${doc.code} katkı düzeyi: ${weight} (Değiştirmek için tıklayın)`}
                        className={`w-8 h-8 rounded-lg border text-xs transition-all ${WEIGHT_STYLES[weight]}`}
                      >
                        {WEIGHT_LABELS[weight]}
                      </button>
                    </td>
                  );
                })}

                {/* PÖÇ Hücreleri */}
                {offering.pocs.map((poc) => {
                  const weight = (q.pocMappings[poc.id] ?? 0) as MappingWeight;
                  return (
                    <td
                      key={poc.id}
                      className="py-2 px-1.5 text-center border-l border-slate-100"
                    >
                      <button
                        type="button"
                        onClick={() => cycleMapping(q.id, "poc", poc.id)}
                        title={`${q.code} ↔ ${poc.code} katkı düzeyi: ${weight} (Değiştirmek için tıklayın)`}
                        className={`w-8 h-8 rounded-lg border text-xs transition-all ${WEIGHT_STYLES[weight]}`}
                      >
                        {WEIGHT_LABELS[weight]}
                      </button>
                    </td>
                  );
                })}

                <td className="py-2.5 px-3 text-center border-l border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(q.id)}
                    title={`${q.code} sorusunu sil`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
