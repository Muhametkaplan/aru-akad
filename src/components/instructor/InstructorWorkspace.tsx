"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  FolderPlus,
  Grid3X3,
  SlidersHorizontal,
} from "lucide-react";
import { CourseReportPanel } from "@/components/instructor/CourseReportPanel";
import { DataEntryPanel } from "@/components/instructor/DataEntryPanel";
import { GeneralAndWeightsPanel } from "@/components/instructor/GeneralAndWeightsPanel";
import { QuestionMatrixPanel } from "@/components/instructor/QuestionMatrixPanel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { computeCourseAnalytics } from "@/lib/calculations";
import { getVisibleCoursesForUser } from "@/lib/courseAccess";
import type {
  AruOdmStoreState,
  CourseOffering,
  RoleType,
  UserAccount,
} from "@/types/domain";

interface InstructorWorkspaceProps {
  state: AruOdmStoreState;
  currentUser: UserAccount;
  activeRole: RoleType;
  selectedTermId: string;
  selectedCourseId: string;
  onSelectCourse: (courseId: string) => void;
  onUpdateOffering: (
    offeringId: string,
    updater: (prev: CourseOffering) => CourseOffering
  ) => void;
  onCreateOfferingForTerm: (courseId: string, termId: string) => void;
}

type WorkspaceTab = "setup" | "matrix" | "data" | "report";

export function InstructorWorkspace({
  state,
  currentUser,
  activeRole,
  selectedTermId,
  selectedCourseId,
  onSelectCourse,
  onUpdateOffering,
  onCreateOfferingForTerm,
}: InstructorWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("setup");

  // Yetki ve dönem kapsamına göre sıkı ders listesi
  const visibleCourses = useMemo(
    () =>
      getVisibleCoursesForUser(state, currentUser, activeRole, selectedTermId),
    [state, currentUser, activeRole, selectedTermId]
  );

  const activeCourse =
    visibleCourses.find((c) => c.id === selectedCourseId) ?? visibleCourses[0];

  const activeOffering = useMemo(() => {
    if (!activeCourse) return undefined;
    return state.offerings.find(
      (o) => o.courseId === activeCourse.id && o.termId === selectedTermId
    );
  }, [state.offerings, activeCourse, selectedTermId]);

  const activeTerm = state.terms.find((t) => t.id === selectedTermId);
  const faculty = state.faculties.find((f) => f.id === activeCourse?.facultyId);
  const department = state.departments.find((d) => d.id === activeCourse?.departmentId);
  const instructor = state.users.find(
    (u) => u.id === (activeOffering?.instructorId ?? activeCourse?.defaultInstructorId)
  );

  const analytics = useMemo(
    () => (activeOffering ? computeCourseAnalytics(activeOffering) : null),
    [activeOffering]
  );

  if (!activeCourse) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 shadow-card p-8 text-center space-y-2">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
          <BookOpen className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-aru-navy">
          Bu Dönem İçin Size Atanmış Ders Bulunmuyor
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
          Öğretim elemanı hesabında güvenlik ve gizlilik gereği yalnızca yürütücüsü
          olduğunuz dersler görüntülenir. Bölüm Başkanı veya Dekanlık üzerinden ders
          ataması yapıldığında dersleriniz otomatik olarak burada listelenir.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Üst Ders Seçici ve Canlı Özet Şeridi */}
      <section className="no-print rounded-2xl bg-white border border-slate-200 shadow-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-aru-navy text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <label
              htmlFor="instructor-course-select"
              className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500"
            >
              <span>Çalışılan Ders ({activeTerm?.label})</span>
              {activeRole === "instructor" && (
                <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-aru-blue">
                  Yalnızca kendi dersleriniz ({visibleCourses.length})
                </span>
              )}
            </label>
            <select
              id="instructor-course-select"
              value={activeCourse.id}
              onChange={(e) => onSelectCourse(e.target.value)}
              className="mt-0.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-aru-navy focus:border-aru-blue focus:outline-none cursor-pointer"
            >
              {visibleCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {analytics && activeOffering && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs">
              <span className="text-slate-500 mr-2">Genel Başarı:</span>
              <StatusBadge
                status={analytics.overallStatus}
                rate={analytics.overallSuccessRate}
                compact
              />
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs font-semibold flex items-center gap-2">
              <span className="text-slate-500">DÖÇ:</span>
              <span className="text-emerald-700">{analytics.passedDocsCount} Yeşil</span>
              <span className="text-slate-300">·</span>
              <span className="text-rose-600">{analytics.failedDocsCount} Kırmızı</span>
              {analytics.borderlineDocsCount > 0 && (
                <>
                  <span className="text-slate-300">·</span>
                  <span className="text-amber-700">
                    {analytics.borderlineDocsCount} Sarı
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Seçili Dönemde Bu Dersin Kaydı Yoksa İzole Dönem Oluşturma Kartı */}
      {!activeOffering ? (
        <section className="rounded-2xl bg-white border border-dashed border-slate-300 p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-sky-50 text-aru-blue flex items-center justify-center">
            <FolderPlus className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-bold text-aru-navy">
              {activeCourse.code} için {activeTerm?.label} Dönem Kaydı Henüz Oluşturulmamış
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Dönemler arası veriler izole saklanır. Bu dönem için yeni bir ölçme
              çalışma dosyası açarak (varsayılan bölüm PÖÇ havuzuyla) hemen başlayabilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onCreateOfferingForTerm(activeCourse.id, selectedTermId)}
            className="inline-flex items-center gap-2 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white px-5 py-2.5 text-xs font-semibold transition-colors shadow-sm"
          >
            <FolderPlus className="w-4 h-4" />
            <span>{activeTerm?.label} İçin Çalışma Dosyası Oluştur</span>
          </button>
        </section>
      ) : (
        <>
          {/* Çalışma Alanı Alt Sekmeleri */}
          <nav
            aria-label="Ders Çalışma Alanı Sekmeleri"
            className="no-print flex flex-wrap gap-2 rounded-2xl bg-white border border-slate-200 p-2 shadow-card"
          >
            {(
              [
                {
                  id: "setup",
                  label: "1. Genel Bilgiler, Ağırlıklar & DÖÇ/PÖÇ",
                  icon: SlidersHorizontal,
                },
                {
                  id: "matrix",
                  label: "2. Soru Matrisi & Bloom (1–6)",
                  icon: Grid3X3,
                },
                {
                  id: "data",
                  label: "3. Not Girişi & Şablon/Veri Yükleme",
                  icon: FileSpreadsheet,
                },
                {
                  id: "report",
                  label: "4. Rapor, PDF & AI Öneri Motoru",
                  icon: BarChart3,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                    isActive
                      ? "bg-aru-navy text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Aktif Sekme İçeriği */}
          {activeTab === "setup" && (
            <GeneralAndWeightsPanel
              offering={activeOffering}
              course={activeCourse}
              faculty={faculty}
              department={department}
              term={activeTerm}
              instructor={instructor}
              onUpdateOffering={(updater) =>
                onUpdateOffering(activeOffering.id, updater)
              }
            />
          )}

          {activeTab === "matrix" && (
            <QuestionMatrixPanel
              offering={activeOffering}
              onUpdateOffering={(updater) =>
                onUpdateOffering(activeOffering.id, updater)
              }
            />
          )}

          {activeTab === "data" && analytics && (
            <DataEntryPanel
              offering={activeOffering}
              courseCode={activeCourse.code}
              analytics={analytics}
              onUpdateOffering={(updater) =>
                onUpdateOffering(activeOffering.id, updater)
              }
            />
          )}

          {activeTab === "report" && analytics && (
            <CourseReportPanel
              offering={activeOffering}
              course={activeCourse}
              faculty={faculty}
              department={department}
              term={activeTerm}
              instructor={instructor}
              analytics={analytics}
            />
          )}
        </>
      )}
    </div>
  );
}
