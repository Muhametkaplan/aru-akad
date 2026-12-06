"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, LayoutDashboard, BookOpenCheck } from "lucide-react";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { InstructorWorkspace } from "@/components/instructor/InstructorWorkspace";
import { TopHeader } from "@/components/layout/TopHeader";
import { getVisibleCoursesForUser } from "@/lib/courseAccess";
import {
  createDataService,
  getStorageBackendInfo,
} from "@/lib/services/storageService";
import type {
  AruOdmStoreState,
  CourseOffering,
  RoleType,
} from "@/types/domain";

export default function HomePage() {
  const dataService = useMemo(() => createDataService(), []);
  const storageInfo = useMemo(() => getStorageBackendInfo(), []);

  const [storeState, setStoreState] = useState<AruOdmStoreState | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [activeRole, setActiveRole] = useState<RoleType>("instructor");
  const [selectedTermId, setSelectedTermId] = useState<string>("2025-2026-bahar");
  const [selectedCourseId, setSelectedCourseId] = useState<string>("crs-isl101");
  const [adminInspectingCourse, setAdminInspectingCourse] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    dataService.loadState().then((loaded) => {
      if (!mounted) return;
      setStoreState(loaded);
      const activeTerm = loaded.terms.find((t) => t.isActive) ?? loaded.terms[0];
      if (activeTerm) setSelectedTermId(activeTerm.id);
    });
    return () => {
      mounted = false;
    };
  }, [dataService]);

  const updateStoreState = (
    updater: (prev: AruOdmStoreState) => AruOdmStoreState
  ) => {
    setStoreState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      void dataService.saveState(next);
      return next;
    });
  };

  const handleUpdateOffering = (
    offeringId: string,
    updater: (prev: CourseOffering) => CourseOffering
  ) => {
    updateStoreState((prev) => ({
      ...prev,
      offerings: prev.offerings.map((o) =>
        o.id === offeringId ? updater(o) : o
      ),
    }));
  };

  const handleCreateOfferingForTerm = (courseId: string, termId: string) => {
    if (!storeState) return;
    const course = storeState.courses.find((c) => c.id === courseId);
    if (!course) return;
    const faculty = storeState.faculties.find((f) => f.id === course.facultyId);
    const dept = storeState.departments.find((d) => d.id === course.departmentId);

    const newOffering: CourseOffering = {
      id: `${courseId}__${termId}`,
      courseId,
      termId,
      instructorId: course.defaultInstructorId,
      registeredStudents: 40,
      targetSuccess: faculty?.defaultThreshold ?? 55,
      dataEntryMode: "summary",
      weights: {
        midterm: 40,
        quiz: 0,
        homework: 0,
        final: 60,
        makeupAuto: 60,
      },
      docs: [
        {
          id: `doc-${Date.now()}-1`,
          code: "DÖÇ1",
          description: `${course.name} temel kavram ve kuramlarını tanımlar.`,
        },
        {
          id: `doc-${Date.now()}-2`,
          code: "DÖÇ2",
          description: `${course.name} kapsamındaki problemleri analiz eder ve çözer.`,
        },
      ],
      pocs:
        dept?.defaultPocs.map((p, idx) => ({
          id: `poc-${Date.now()}-${idx}`,
          code: p.code,
          description: p.description,
          source: "department" as const,
        })) ?? [],
      questions: [
        {
          id: `q-${Date.now()}-1`,
          code: "V1",
          examType: "midterm",
          questionType: "Klasik (Yazılı)",
          bloomLevel: 2,
          maxPoints: 100,
          docMappings: {},
          pocMappings: {},
          summarySuccessfulCount: 0,
          summaryAverageScore: 0,
        },
        {
          id: `q-${Date.now()}-2`,
          code: "F1",
          examType: "final",
          questionType: "Klasik (Yazılı)",
          bloomLevel: 4,
          maxPoints: 100,
          docMappings: {},
          pocMappings: {},
          summarySuccessfulCount: 0,
          summaryAverageScore: 0,
        },
      ],
      students: [],
      status: "Taslak",
      updatedAt: new Date().toISOString(),
    };

    updateStoreState((prev) => ({
      ...prev,
      offerings: [...prev.offerings, newOffering],
    }));
  };

  const handleResetSeed = async () => {
    const fresh = await dataService.resetToSeed();
    setStoreState(fresh);
    setAdminInspectingCourse(false);
  };

  const handleLogin = (loggedUserId: string, role: RoleType) => {
    setUserId(loggedUserId);
    setActiveRole(role);
    setAdminInspectingCourse(false);

    if (storeState) {
      const loggedUser = storeState.users.find((u) => u.id === loggedUserId);
      if (loggedUser) {
        const visible = getVisibleCoursesForUser(
          storeState,
          loggedUser,
          role,
          selectedTermId
        );
        setSelectedCourseId(visible[0]?.id ?? "");
      }
    }
  };

  const handleSwitchRole = (role: RoleType) => {
    setActiveRole(role);
    setAdminInspectingCourse(false);

    if (storeState && userId) {
      const user = storeState.users.find((u) => u.id === userId);
      if (user) {
        const visible = getVisibleCoursesForUser(
          storeState,
          user,
          role,
          selectedTermId
        );
        if (!visible.some((c) => c.id === selectedCourseId)) {
          setSelectedCourseId(visible[0]?.id ?? "");
        }
      }
    }
  };

  if (!storeState) {
    return (
      <div className="min-h-screen bg-aru-navy text-white flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 rounded-full border-2 border-sky-300 border-t-transparent animate-spin mx-auto" />
          <p className="text-xs font-semibold tracking-wider uppercase text-sky-200">
            ARÜ-AKAD Başlatılıyor...
          </p>
        </div>
      </div>
    );
  }

  const currentUser = userId
    ? storeState.users.find((u) => u.id === userId) ?? null
    : null;

  if (!currentUser) {
    return (
      <LoginScreen
        users={storeState.users}
        onLogin={handleLogin}
        storageLabel={storageInfo.label}
      />
    );
  }

  const userFaculty = storeState.faculties.find(
    (f) => f.id === currentUser.facultyId
  );
  const userDepartment = storeState.departments.find(
    (d) => d.id === currentUser.departmentId
  );

  const isAdminRole = activeRole !== "instructor";

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
      <TopHeader
        user={currentUser}
        activeRole={activeRole}
        onSwitchRole={handleSwitchRole}
        terms={storeState.terms}
        selectedTermId={selectedTermId}
        onChangeTerm={setSelectedTermId}
        faculty={userFaculty}
        department={userDepartment}
        storageLabel={storageInfo.label}
        onResetSeed={handleResetSeed}
        onLogout={() => {
          setUserId(null);
          setAdminInspectingCourse(false);
        }}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* İdareci rolündeyken ders inceleme geçiş çubuğu */}
        {isAdminRole && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            {adminInspectingCourse ? (
              <button
                type="button"
                onClick={() => setAdminInspectingCourse(false)}
                className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-bold text-aru-navy shadow-card transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Yönetim İzleme Paneline Dön</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <LayoutDashboard className="w-4 h-4 text-aru-blue" />
                <span>
                  Yönetim görünümündesiniz. Bir dersin satırından &ldquo;İncele&rdquo;
                  butonuna basarak ders çalışma ve AI rapor ekranına geçebilirsiniz.
                </span>
              </div>
            )}

            {!adminInspectingCourse && (
              <button
                type="button"
                onClick={() => setAdminInspectingCourse(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-card"
              >
                <BookOpenCheck className="w-4 h-4 text-aru-blue" />
                <span>Ders Çalışma Alanını Aç</span>
              </button>
            )}
          </div>
        )}

        {isAdminRole && !adminInspectingCourse ? (
          <AdminDashboard
            state={storeState}
            currentUser={currentUser}
            activeRole={activeRole}
            selectedTermId={selectedTermId}
            onUpdateState={updateStoreState}
            onInspectCourse={(courseId) => {
              setSelectedCourseId(courseId);
              setAdminInspectingCourse(true);
            }}
          />
        ) : (
          <InstructorWorkspace
            state={storeState}
            currentUser={currentUser}
            activeRole={activeRole}
            selectedTermId={selectedTermId}
            selectedCourseId={selectedCourseId}
            onSelectCourse={setSelectedCourseId}
            onUpdateOffering={handleUpdateOffering}
            onCreateOfferingForTerm={handleCreateOfferingForTerm}
          />
        )}
      </main>
    </div>
  );
}
