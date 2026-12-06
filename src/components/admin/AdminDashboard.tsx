"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart2,
  Building2,
  CheckCircle2,
  Eye,
  Filter,
  Printer,
  Settings2,
  Users,
} from "lucide-react";
import { ManagementCrudPanel } from "@/components/admin/ManagementCrudPanel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { computeCourseAnalytics } from "@/lib/calculations";
import { ROLE_META, STATUS_META } from "@/lib/constants";
import type {
  AruOdmStoreState,
  RoleType,
  ThresholdStatus,
  UserAccount,
} from "@/types/domain";

interface AdminDashboardProps {
  state: AruOdmStoreState;
  currentUser: UserAccount;
  activeRole: RoleType;
  selectedTermId: string;
  onUpdateState: (updater: (prev: AruOdmStoreState) => AruOdmStoreState) => void;
  onInspectCourse: (courseId: string) => void;
}

export function AdminDashboard({
  state,
  currentUser,
  activeRole,
  selectedTermId,
  onUpdateState,
  onInspectCourse,
}: AdminDashboardProps) {
  const [subTab, setSubTab] = useState<"monitoring" | "management">("monitoring");
  const [deptFilter, setDeptFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ThresholdStatus>("all");

  const isFacultyScope = activeRole === "dean" || activeRole === "vice_dean";
  const userFaculty = state.faculties.find((f) => f.id === currentUser.facultyId);
  const userDept = state.departments.find((d) => d.id === currentUser.departmentId);
  const activeTerm = state.terms.find((t) => t.id === selectedTermId);

  const scopedDepartments = useMemo(() => {
    if (isFacultyScope) {
      return state.departments.filter((d) => d.facultyId === currentUser.facultyId);
    }
    return state.departments.filter((d) => d.id === currentUser.departmentId);
  }, [state.departments, isFacultyScope, currentUser]);

  const scopedCourses = useMemo(() => {
    const allowedDeptIds = new Set(scopedDepartments.map((d) => d.id));
    return state.courses.filter((c) => allowedDeptIds.has(c.departmentId));
  }, [state.courses, scopedDepartments]);

  const courseRows = useMemo(() => {
    return scopedCourses
      .filter((c) => deptFilter === "all" || c.departmentId === deptFilter)
      .map((course) => {
        const offering = state.offerings.find(
          (o) => o.courseId === course.id && o.termId === selectedTermId
        );
        const analytics = offering ? computeCourseAnalytics(offering) : null;
        const dept = state.departments.find((d) => d.id === course.departmentId);
        const instructor = state.users.find(
          (u) => u.id === (offering?.instructorId ?? course.defaultInstructorId)
        );
        return { course, offering, analytics, dept, instructor };
      })
      .filter((row) => {
        if (statusFilter === "all") return true;
        return (row.analytics?.overallStatus ?? "neutral") === statusFilter;
      });
  }, [scopedCourses, deptFilter, statusFilter, state.offerings, state.departments, state.users, selectedTermId]);

  // Toplu Dağılım İstatistikleri
  const aggregateStats = useMemo(() => {
    let greenCourses = 0;
    let redCourses = 0;
    let yellowCourses = 0;
    let neutralCourses = 0;
    let totalDocs = 0;
    let greenDocs = 0;
    let redDocs = 0;
    let yellowDocs = 0;

    for (const r of courseRows) {
      const st = r.analytics?.overallStatus ?? "neutral";
      if (st === "success") greenCourses++;
      else if (st === "danger") redCourses++;
      else if (st === "warning") yellowCourses++;
      else neutralCourses++;

      if (r.analytics) {
        totalDocs += r.analytics.docAnalytics.length;
        greenDocs += r.analytics.passedDocsCount;
        redDocs += r.analytics.failedDocsCount;
        yellowDocs += r.analytics.borderlineDocsCount;
      }
    }

    return {
      totalCourses: courseRows.length,
      greenCourses,
      redCourses,
      yellowCourses,
      neutralCourses,
      totalDocs,
      greenDocs,
      redDocs,
      yellowDocs,
    };
  }, [courseRows]);

  // Bölüm Bazlı Özet (Dekan/Dekan Yrd. için)
  const departmentSummary = useMemo(() => {
    return scopedDepartments.map((dept) => {
      const deptCourses = scopedCourses.filter((c) => c.departmentId === dept.id);
      const deptOfferings = deptCourses
        .map((c) =>
          state.offerings.find((o) => o.courseId === c.id && o.termId === selectedTermId)
        )
        .filter((o): o is NonNullable<typeof o> => Boolean(o));

      const summaries = deptOfferings.map((o) => computeCourseAnalytics(o));
      const rated = summaries
        .map((s) => s.overallSuccessRate)
        .filter((r): r is number => r !== null);
      const avgSuccess =
        rated.length > 0
          ? Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10
          : null;
      const greenDocs = summaries.reduce((acc, s) => acc + s.passedDocsCount, 0);
      const redDocs = summaries.reduce((acc, s) => acc + s.failedDocsCount, 0);

      return {
        dept,
        courseCount: deptCourses.length,
        activeOfferingCount: deptOfferings.length,
        avgSuccess,
        greenDocs,
        redDocs,
      };
    });
  }, [scopedDepartments, scopedCourses, state.offerings, selectedTermId]);

  return (
    <div className="space-y-6">
      {/* İdareci Üst Yetki Bannerı */}
      <section className="no-print rounded-2xl bg-gradient-to-r from-aru-navy to-[#163D73] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-card">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-0.5 text-[11px] font-semibold text-sky-200">
            <Building2 className="w-3.5 h-3.5" />
            <span>{ROLE_META[activeRole].label} Yetki Kapsamı</span>
          </div>
          <h2 className="text-xl font-extrabold tracking-tight">
            {isFacultyScope
              ? `${userFaculty?.name ?? "Fakülte"} Yönetim & Kalite İzleme Paneli`
              : `${userDept?.name ?? "Bölüm"} Başkanlığı İzleme & Yönetim Paneli`}
          </h2>
          <p className="text-xs text-sky-100/80">
            Dönem: <strong>{activeTerm?.label}</strong> · Kırmızı/Yeşil DÖÇ dağılımları,
            eşik uyumu ve kontrollü akademik veri yönetimi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("monitoring")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              subTab === "monitoring"
                ? "bg-white text-aru-navy shadow-sm"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <BarChart2 className="w-4 h-4" />
            <span>Başarı İzleme & Raporlar</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("management")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              subTab === "management"
                ? "bg-white text-aru-navy shadow-sm"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <Settings2 className="w-4 h-4" />
            <span>Kadro, Ders & Eşik Yönetimi</span>
          </button>
        </div>
      </section>

      {subTab === "monitoring" ? (
        <div className="space-y-6">
          {/* Özet KPI Kartları */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-card">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Kapsamdaki Dersler
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold font-mono text-aru-navy">
                  {aggregateStats.totalCourses}
                </span>
                <span className="text-xs text-slate-500">
                  {aggregateStats.neutralCourses} Veri Bekliyor
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-emerald-200 p-4 shadow-card">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Hedef Üstü Dersler (Yeşil)
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold font-mono text-emerald-700">
                  {aggregateStats.greenCourses}
                </span>
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-rose-200 p-4 shadow-card">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                Riskli Dersler (Kırmızı)
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-extrabold font-mono text-rose-600">
                  {aggregateStats.redCourses}
                </span>
                <AlertTriangle className="w-5 h-5 text-rose-500" />
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-card">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Toplam DÖÇ Dağılımı
              </div>
              <div className="mt-2 flex items-center gap-2 font-mono text-sm font-bold">
                <span className="text-emerald-700">{aggregateStats.greenDocs} Yeşil</span>
                <span className="text-slate-300">/</span>
                <span className="text-rose-600">{aggregateStats.redDocs} Kırmızı</span>
                <span className="text-slate-300">/</span>
                <span className="text-amber-700">{aggregateStats.yellowDocs} Sarı</span>
              </div>
            </div>
          </div>

          {/* Kırmızı / Yeşil / Sarı Görsel Dağılım Çubuğu */}
          {aggregateStats.totalDocs > 0 && (
            <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-aru-navy">
                  DÖÇ Başarı Dağılım Oranı ({aggregateStats.totalDocs} Toplam DÖÇ)
                </h3>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Yönetici Özeti Yazdır</span>
                </button>
              </div>
              <div className="h-4 w-full rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{
                    width: `${(aggregateStats.greenDocs / aggregateStats.totalDocs) * 100}%`,
                  }}
                  title={`Yeşil: ${aggregateStats.greenDocs}`}
                />
                <div
                  className="bg-amber-400 h-full transition-all"
                  style={{
                    width: `${(aggregateStats.yellowDocs / aggregateStats.totalDocs) * 100}%`,
                  }}
                  title={`Sarı: ${aggregateStats.yellowDocs}`}
                />
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{
                    width: `${(aggregateStats.redDocs / aggregateStats.totalDocs) * 100}%`,
                  }}
                  title={`Kırmızı: ${aggregateStats.redDocs}`}
                />
              </div>
            </section>
          )}

          {/* Fakülte Kapsamında Bölüm Özeti Tablosu */}
          {isFacultyScope && (
            <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-aru-navy flex items-center gap-2">
                <Users className="w-4 h-4 text-aru-blue" />
                <span>Bölüm Bazlı Kalite & Başarı Özeti</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                      <th className="py-2.5 px-3">Bölüm</th>
                      <th className="py-2.5 px-3 text-center">Tanımlı Ders</th>
                      <th className="py-2.5 px-3 text-center">Aktif Dönem Dosyası</th>
                      <th className="py-2.5 px-3 text-center">Yeşil / Kırmızı DÖÇ</th>
                      <th className="py-2.5 px-3 text-right">Ortalama Başarı</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {departmentSummary.map((ds) => (
                      <tr key={ds.dept.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-aru-navy">
                          {ds.dept.name}
                          {ds.dept.accredited && (
                            <span className="ml-2 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] text-emerald-700">
                              Akredite
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          {ds.courseCount}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          {ds.activeOfferingCount}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          <span className="text-emerald-700 font-bold">{ds.greenDocs}</span>{" "}
                          /{" "}
                          <span className="text-rose-600 font-bold">{ds.redDocs}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                          {ds.avgSuccess !== null ? `%${ds.avgSuccess}` : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Ders Bazlı İzleme Tablosu & Filtreler */}
          <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-aru-navy">
                Ders ve DÖÇ İzleme Listesi ({activeTerm?.label})
              </h3>
              <div className="no-print flex flex-wrap items-center gap-2">
                <Filter className="w-4 h-4 text-slate-400" />
                {isFacultyScope && (
                  <select
                    aria-label="Bölüm Filtresi"
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    <option value="all">Tüm Bölümler</option>
                    {scopedDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  aria-label="Başarı Durumu Filtresi"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "all" | ThresholdStatus)
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none"
                >
                  <option value="all">Tüm Durumlar</option>
                  <option value="success">Hedef Üstü (Yeşil)</option>
                  <option value="danger">Hedef Altı (Kırmızı)</option>
                  <option value="warning">Eşik Sınırında (Sarı)</option>
                  <option value="neutral">Veri Bekleyen (Gri)</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                    <th className="py-3 px-3">Ders</th>
                    <th className="py-3 px-3">Bölüm</th>
                    <th className="py-3 px-3">Öğretim Elemanı</th>
                    <th className="py-3 px-3 text-center">Öğrenci / Eşik</th>
                    <th className="py-3 px-3">DÖÇ Rozetleri</th>
                    <th className="py-3 px-3 text-center">Genel Başarı</th>
                    <th className="py-3 px-3 text-right no-print">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {courseRows.map(({ course, offering, analytics, dept, instructor }) => (
                    <tr key={course.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-aru-navy">
                          {course.code}
                        </div>
                        <div className="text-slate-700 font-medium">{course.name}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{dept?.name ?? "-"}</td>
                      <td className="py-3 px-3 text-slate-700">
                        {instructor
                          ? `${instructor.title} ${instructor.fullName}`
                          : "-"}
                      </td>
                      <td className="py-3 px-3 text-center font-mono">
                        {offering
                          ? `${offering.registeredStudents} öğr. / %${offering.targetSuccess}`
                          : "Dönem kaydı yok"}
                      </td>
                      <td className="py-3 px-3">
                        {analytics ? (
                          <div className="flex flex-wrap gap-1">
                            {analytics.docAnalytics.map((d) => (
                              <span
                                key={d.id}
                                title={`${d.code}: ${d.successRate ?? "-"}%`}
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${STATUS_META[d.status].badgeClass}`}
                              >
                                {d.code}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <StatusBadge
                          status={analytics?.overallStatus ?? "neutral"}
                          rate={analytics?.overallSuccessRate ?? null}
                          compact
                        />
                      </td>
                      <td className="py-3 px-3 text-right no-print">
                        <button
                          type="button"
                          onClick={() => onInspectCourse(course.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-aru-navy/5 hover:bg-aru-navy hover:text-white text-aru-navy px-2.5 py-1.5 text-xs font-semibold transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>İncele</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <ManagementCrudPanel
          state={state}
          currentUser={currentUser}
          activeRole={activeRole}
          onUpdateState={onUpdateState}
        />
      )}
    </div>
  );
}
