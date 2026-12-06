import type {
  AruOdmStoreState,
  CourseDefinition,
  RoleType,
  UserAccount,
} from "../types/domain";

/**
 * Bir dersin seçili dönemdeki etkin yürütücü kimliğini döndürür.
 * Seçili dönem için kayıt (offering) varsa onun yürütücüsü, yoksa dersin varsayılan yürütücüsü esas alınır.
 */
export function getEffectiveCourseInstructorId(
  state: Pick<AruOdmStoreState, "offerings">,
  course: CourseDefinition,
  selectedTermId?: string
): string {
  if (selectedTermId) {
    const termOffering = state.offerings.find(
      (o) => o.courseId === course.id && o.termId === selectedTermId
    );
    if (termOffering) {
      return termOffering.instructorId;
    }
  }
  return course.defaultInstructorId;
}

/**
 * Aktif rol ve dönem kapsamına göre kullanıcının görebileceği dersleri sıkı biçimde filtreler:
 * - Dekan / Dekan Yardımcısı: fakültesindeki tüm dersler
 * - Bölüm Başkanı: bölümündeki tüm dersler
 * - Öğretim Elemanı: YALNIZCA yürütücüsü olduğu kendi dersleri (atanmış dersi yoksa boş liste döner)
 */
export function getVisibleCoursesForUser(
  state: Pick<AruOdmStoreState, "courses" | "offerings">,
  currentUser: UserAccount,
  activeRole: RoleType,
  selectedTermId?: string
): CourseDefinition[] {
  if (activeRole === "dean" || activeRole === "vice_dean") {
    return state.courses.filter((c) => c.facultyId === currentUser.facultyId);
  }
  if (activeRole === "department_head") {
    return state.courses.filter((c) => c.departmentId === currentUser.departmentId);
  }

  return state.courses.filter(
    (course) =>
      getEffectiveCourseInstructorId(state, course, selectedTermId) ===
      currentUser.id
  );
}

/**
 * Bir dersin yürütücüsü değiştirildiğinde hem ders tanımındaki varsayılan yürütücüyü
 * hem de o derse ait dönem kayıtlarının (offerings) yürütücüsünü senkronize eder.
 */
export function reassignCourseInstructor(
  state: AruOdmStoreState,
  courseId: string,
  newInstructorId: string
): AruOdmStoreState {
  const nowIso = new Date().toISOString();
  return {
    ...state,
    courses: state.courses.map((c) =>
      c.id === courseId ? { ...c, defaultInstructorId: newInstructorId } : c
    ),
    offerings: state.offerings.map((o) =>
      o.courseId === courseId
        ? { ...o, instructorId: newInstructorId, updatedAt: nowIso }
        : o
    ),
  };
}
