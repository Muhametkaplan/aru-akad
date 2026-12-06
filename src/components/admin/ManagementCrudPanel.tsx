"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  BookPlus,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { ACADEMIC_TITLES, ROLE_META } from "@/lib/constants";
import { reassignCourseInstructor } from "@/lib/courseAccess";
import {
  applyBulkCoursesToState,
  downloadCourseInstructorBulkExcelTemplate,
  parseBulkCoursesFromExcelBuffer,
  parseBulkCoursesFromPastedText,
  type BulkCourseParseResult,
} from "@/lib/excelUtils";
import type {
  AcademicTitle,
  AruOdmStoreState,
  CourseDefinition,
  RoleType,
  UserAccount,
} from "@/types/domain";

interface ManagementCrudPanelProps {
  state: AruOdmStoreState;
  currentUser: UserAccount;
  activeRole: RoleType;
  onUpdateState: (updater: (prev: AruOdmStoreState) => AruOdmStoreState) => void;
}

const COURSE_CODE_REGEX = /^[A-ZÇĞİÖŞÜ]{2,6}[0-9]{3}$/;
const TC_REGEX = /^[0-9]{11}$/;

export function ManagementCrudPanel({
  state,
  currentUser,
  activeRole,
  onUpdateState,
}: ManagementCrudPanelProps) {
  const [crudSection, setCrudSection] = useState<"users" | "courses" | "policies">("users");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isFacultyScope = activeRole === "dean" || activeRole === "vice_dean";
  const allowedDepartments = isFacultyScope
    ? state.departments.filter((d) => d.facultyId === currentUser.facultyId)
    : state.departments.filter((d) => d.id === currentUser.departmentId);

  // --- Öğretim Elemanı / Kullanıcı Form State ---
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState<{
    tcNo: string;
    username: string;
    title: AcademicTitle;
    fullName: string;
    email: string;
    departmentId: string;
    roles: RoleType[];
  }>({
    tcNo: "",
    username: "",
    title: "Dr. Öğr. Üyesi",
    fullName: "",
    email: "",
    departmentId: allowedDepartments[0]?.id ?? state.departments[0]?.id ?? "",
    roles: ["instructor"],
  });

  // --- Ders Form State ---
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseForm, setCourseForm] = useState({
    code: "",
    name: "",
    departmentId: allowedDepartments[0]?.id ?? state.departments[0]?.id ?? "",
    ects: 5,
    credit: 3,
    defaultInstructorId: state.users[0]?.id ?? "",
  });

  // --- Eşik & Dönem Form State ---
  const [newTermYear, setNewTermYear] = useState("2027-2028");
  const [newTermSem, setNewTermSem] = useState<"Güz" | "Bahar" | "Yaz">("Güz");

  // --- Excel ile Toplu Ders & Yürütücü Modal State ---
  const [bulkCourseModalOpen, setBulkCourseModalOpen] = useState(false);
  const [bulkCourseTab, setBulkCourseTab] = useState<"file" | "paste">("file");
  const [bulkCoursePaste, setBulkCoursePaste] = useState("");
  const [bulkCourseFileName, setBulkCourseFileName] = useState<string | null>(null);
  const [bulkCoursePreview, setBulkCoursePreview] =
    useState<BulkCourseParseResult | null>(null);
  const [bulkCourseError, setBulkCourseError] = useState<string | null>(null);
  const bulkCourseFileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const tc = userForm.tcNo.trim();
    const uname = userForm.username.trim().toLowerCase();
    const fullName = userForm.fullName.trim();
    const email = userForm.email.trim().toLowerCase();

    if (!TC_REGEX.test(tc)) {
      setFeedback({
        type: "error",
        text: "T.C. Kimlik No tam olarak 11 rakamdan oluşmalıdır.",
      });
      return;
    }
    if (!/^[a-z0-9.]{3,30}$/.test(uname)) {
      setFeedback({
        type: "error",
        text: "Kullanıcı adı yalnızca küçük harf, rakam ve nokta içerebilir (3-30 karakter).",
      });
      return;
    }
    if (fullName.length < 3 || !email.endsWith("@ardahan.edu.tr")) {
      setFeedback({
        type: "error",
        text: "Ad Soyad en az 3 karakter ve e-posta @ardahan.edu.tr uzantılı olmalıdır.",
      });
      return;
    }
    if (userForm.roles.length === 0) {
      setFeedback({
        type: "error",
        text: "Kullanıcı için en az bir yetki rolü seçilmelidir.",
      });
      return;
    }

    const duplicate = state.users.find(
      (u) =>
        u.id !== editingUserId &&
        (u.tcNo === tc || u.username.toLowerCase() === uname)
    );
    if (duplicate) {
      setFeedback({
        type: "error",
        text: "Bu T.C. Kimlik No veya kullanıcı adı sistemde zaten kayıtlı.",
      });
      return;
    }

    const dept = state.departments.find((d) => d.id === userForm.departmentId);
    const facultyId = dept?.facultyId ?? currentUser.facultyId;

    if (editingUserId) {
      onUpdateState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === editingUserId
            ? {
                ...u,
                tcNo: tc,
                username: uname,
                title: userForm.title,
                fullName,
                email,
                facultyId,
                departmentId: userForm.departmentId,
                roles: userForm.roles,
                defaultRole: userForm.roles.includes(u.defaultRole)
                  ? u.defaultRole
                  : userForm.roles[0],
              }
            : u
        ),
      }));
      setEditingUserId(null);
      setFeedback({
        type: "success",
        text: `${userForm.title} ${fullName} kaydı güncellendi.`,
      });
    } else {
      const newUser: UserAccount = {
        id: `usr-${Date.now()}`,
        tcNo: tc,
        username: uname,
        password: "Aru2026!",
        title: userForm.title,
        fullName,
        email,
        facultyId,
        departmentId: userForm.departmentId,
        roles: userForm.roles,
        defaultRole: userForm.roles[0],
        isActive: true,
      };
      onUpdateState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
      }));
      setFeedback({
        type: "success",
        text: `${newUser.title} ${newUser.fullName} kadroya eklendi (Varsayılan şifre: Aru2026!).`,
      });
    }

    setUserForm((prev) => ({
      ...prev,
      tcNo: "",
      username: "",
      fullName: "",
      email: "",
      roles: ["instructor"],
    }));
  };

  const handleEditUser = (u: UserAccount) => {
    setEditingUserId(u.id);
    setUserForm({
      tcNo: u.tcNo,
      username: u.username,
      title: u.title,
      fullName: u.fullName,
      email: u.email,
      departmentId: u.departmentId,
      roles: u.roles,
    });
    setFeedback(null);
  };

  const handleDeleteUser = (userId: string) => {
    if (userId === currentUser.id) {
      setFeedback({
        type: "error",
        text: "Aktif oturum açtığınız kendi hesabınızı silemezsiniz.",
      });
      return;
    }
    onUpdateState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== userId),
    }));
    setFeedback({ type: "success", text: "Akademik kullanıcı kaydı kaldırıldı." });
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const normalizedCode = courseForm.code.trim().toUpperCase().replace(/\s+/g, "");
    const cleanName = courseForm.name.trim();

    if (!COURSE_CODE_REGEX.test(normalizedCode)) {
      setFeedback({
        type: "error",
        text: "Ders kodu 2-6 büyük harf ve 3 rakam biçiminde olmalıdır (ör. ISL204, BLM301).",
      });
      return;
    }
    if (cleanName.length < 3) {
      setFeedback({
        type: "error",
        text: "Ders adı en az 3 karakter olmalıdır.",
      });
      return;
    }

    const dup = state.courses.find(
      (c) => c.id !== editingCourseId && c.code === normalizedCode
    );
    if (dup) {
      setFeedback({
        type: "error",
        text: `${normalizedCode} ders kodu sistemde zaten tanımlı.`,
      });
      return;
    }

    const dept = state.departments.find((d) => d.id === courseForm.departmentId);
    const facultyId = dept?.facultyId ?? currentUser.facultyId;

    if (editingCourseId) {
      const nowIso = new Date().toISOString();
      onUpdateState((prev) => ({
        ...prev,
        courses: prev.courses.map((c) =>
          c.id === editingCourseId
            ? {
                ...c,
                code: normalizedCode,
                name: cleanName,
                facultyId,
                departmentId: courseForm.departmentId,
                ects: courseForm.ects,
                credit: courseForm.credit,
                defaultInstructorId: courseForm.defaultInstructorId,
              }
            : c
        ),
        offerings: prev.offerings.map((o) =>
          o.courseId === editingCourseId
            ? {
                ...o,
                instructorId: courseForm.defaultInstructorId,
                updatedAt: nowIso,
              }
            : o
        ),
      }));
      setEditingCourseId(null);
      setFeedback({
        type: "success",
        text: `${normalizedCode} · ${cleanName} dersi ve yürütücü ataması tüm dönem kayıtlarıyla güncellendi.`,
      });
    } else {
      const newCourse: CourseDefinition = {
        id: `crs-${Date.now()}`,
        code: normalizedCode,
        name: cleanName,
        facultyId,
        departmentId: courseForm.departmentId,
        ects: courseForm.ects,
        credit: courseForm.credit,
        defaultInstructorId: courseForm.defaultInstructorId,
      };
      onUpdateState((prev) => ({
        ...prev,
        courses: [...prev.courses, newCourse],
      }));
      setFeedback({
        type: "success",
        text: `${normalizedCode} · ${cleanName} dersi kontrollü olarak eklendi.`,
      });
    }

    setCourseForm((prev) => ({ ...prev, code: "", name: "" }));
  };

  const handleDeleteCourse = (courseId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      offerings: prev.offerings.filter((o) => o.courseId !== courseId),
    }));
    setFeedback({
      type: "success",
      text: "Ders ve ilişkili dönem dosyaları kaldırıldı.",
    });
  };

  const handleQuickReassignInstructor = (
    course: CourseDefinition,
    newInstructorId: string
  ) => {
    if (course.defaultInstructorId === newInstructorId) return;
    const targetUser = state.users.find((u) => u.id === newInstructorId);
    onUpdateState((prev) =>
      reassignCourseInstructor(prev, course.id, newInstructorId)
    );
    setFeedback({
      type: "success",
      text: `${course.code} dersinin yürütücüsü ${
        targetUser ? `${targetUser.title} ${targetUser.fullName}` : "seçilen akademisyen"
      } olarak güncellendi. Artık yalnızca yeni yürütücünün panelinde listelenir.`,
    });
  };

  const openBulkCourseModal = () => {
    setBulkCourseTab("file");
    setBulkCoursePaste("");
    setBulkCourseFileName(null);
    setBulkCoursePreview(null);
    setBulkCourseError(null);
    setBulkCourseModalOpen(true);
  };

  const handleBulkCourseFileSelect = async (file: File) => {
    setBulkCourseError(null);
    setBulkCourseFileName(file.name);
    const defaultDeptId =
      allowedDepartments[0]?.id ?? state.departments[0]?.id ?? "";
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".csv") || lower.endsWith(".tsv") || lower.endsWith(".txt")) {
        const text = await file.text();
        setBulkCoursePreview(
          parseBulkCoursesFromPastedText(text, state, allowedDepartments, defaultDeptId)
        );
      } else {
        const buffer = await file.arrayBuffer();
        setBulkCoursePreview(
          parseBulkCoursesFromExcelBuffer(
            buffer,
            state,
            allowedDepartments,
            defaultDeptId
          )
        );
      }
    } catch (err) {
      setBulkCoursePreview(null);
      setBulkCourseError(
        err instanceof Error ? err.message : "Excel dosyası okunamadı."
      );
    }
  };

  const handleBulkCoursePasteChange = (value: string) => {
    setBulkCoursePaste(value);
    setBulkCourseError(null);
    if (!value.trim()) {
      setBulkCoursePreview(null);
      return;
    }
    const defaultDeptId =
      allowedDepartments[0]?.id ?? state.departments[0]?.id ?? "";
    try {
      setBulkCoursePreview(
        parseBulkCoursesFromPastedText(value, state, allowedDepartments, defaultDeptId)
      );
    } catch (err) {
      setBulkCoursePreview(null);
      setBulkCourseError(
        err instanceof Error ? err.message : "Yapıştırılan veri çözümlenemedi."
      );
    }
  };

  const handleConfirmBulkCourses = () => {
    if (!bulkCoursePreview) return;
    const applied = applyBulkCoursesToState(state, bulkCoursePreview);
    onUpdateState(() => applied.updatedState);
    setFeedback({ type: "success", text: applied.message });
    setBulkCourseModalOpen(false);
  };

  const handleUpdateFacultyThreshold = (facultyId: string, val: number) => {
    const threshold = Math.max(1, Math.min(100, val || 50));
    onUpdateState((prev) => ({
      ...prev,
      faculties: prev.faculties.map((f) =>
        f.id === facultyId ? { ...f, defaultThreshold: threshold } : f
      ),
    }));
    setFeedback({
      type: "success",
      text: `Fakülte varsayılan başarı eşiği %${threshold} olarak güncellendi.`,
    });
  };

  const handleAddTerm = () => {
    const cleanYear = newTermYear.trim();
    if (!/^[0-9]{4}-[0-9]{4}$/.test(cleanYear)) {
      setFeedback({
        type: "error",
        text: "Akademik yıl YYYY-YYYY biçiminde olmalıdır (ör. 2027-2028).",
      });
      return;
    }
    const id = `${cleanYear}-${newTermSem.toLowerCase().replace("ü", "u")}`;
    if (state.terms.some((t) => t.id === id)) {
      setFeedback({ type: "error", text: "Bu akademik dönem zaten tanımlı." });
      return;
    }
    onUpdateState((prev) => ({
      ...prev,
      terms: [
        ...prev.terms,
        {
          id,
          label: `${cleanYear} ${newTermSem}`,
          academicYear: cleanYear,
          semester: newTermSem,
          isActive: false,
        },
      ],
    }));
    setFeedback({
      type: "success",
      text: `${cleanYear} ${newTermSem} dönemi eklendi.`,
    });
  };

  const toggleRoleInForm = (role: RoleType) => {
    setUserForm((prev) => {
      const exists = prev.roles.includes(role);
      return {
        ...prev,
        roles: exists ? prev.roles.filter((r) => r !== role) : [...prev.roles, role],
      };
    });
  };

  const scopedUsers = state.users.filter((u) =>
    allowedDepartments.some((d) => d.id === u.departmentId)
  );
  const scopedCourses = state.courses.filter((c) =>
    allowedDepartments.some((d) => d.id === c.departmentId)
  );

  return (
    <div className="space-y-5">
      {/* Alt Yönetim Sekmeleri */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white border border-slate-200 p-2 shadow-card">
        <button
          type="button"
          onClick={() => {
            setCrudSection("users");
            setFeedback(null);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            crudSection === "users"
              ? "bg-aru-navy text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <UserPlus className="w-4 h-4" />
          <span>Öğretim Elemanı, Unvan & Yetkiler</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setCrudSection("courses");
            setFeedback(null);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            crudSection === "courses"
              ? "bg-aru-navy text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <BookPlus className="w-4 h-4" />
          <span>Ders Tanımları & Yürütücü Atama</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setCrudSection("policies");
            setFeedback(null);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            crudSection === "policies"
              ? "bg-aru-navy text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Eşik Politikaları & Akademik Dönemler</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Kullanıcı / Hoca / Unvan / Yetki CRUD */}
      {crudSection === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveUser}
            className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5">
              {editingUserId
                ? "Akademik Kullanıcı Düzenle"
                : "Yeni Öğretim Elemanı / Yönetici Ekle"}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Unvan (Kontrollü Liste)
                </label>
                <select
                  value={userForm.title}
                  onChange={(e) =>
                    setUserForm((p) => ({
                      ...p,
                      title: e.target.value as AcademicTitle,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold"
                >
                  {ACADEMIC_TITLES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  T.C. Kimlik No (11 Hane)
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={userForm.tcNo}
                  onChange={(e) =>
                    setUserForm((p) => ({
                      ...p,
                      tcNo: e.target.value.replace(/\D/g, ""),
                    }))
                  }
                  placeholder="12345678901"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Ad Soyad
              </label>
              <input
                type="text"
                value={userForm.fullName}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="ör. Selin Karadağ"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Kullanıcı Adı
                </label>
                <input
                  type="text"
                  value={userForm.username}
                  onChange={(e) =>
                    setUserForm((p) => ({
                      ...p,
                      username: e.target.value.toLowerCase().replace(/[^a-z0-9.]/g, ""),
                    }))
                  }
                  placeholder="selin.karadag"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Kurumsal E-Posta
                </label>
                <input
                  type="email"
                  value={userForm.email}
                  onChange={(e) =>
                    setUserForm((p) => ({ ...p, email: e.target.value }))
                  }
                  placeholder="adsoyad@ardahan.edu.tr"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Bölüm / Program
              </label>
              <select
                value={userForm.departmentId}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, departmentId: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                {allowedDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                Yetki Rolleri (Çoklu Seçim)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(ROLE_META) as RoleType[]).map((role) => {
                  // Bölüm başkanı dekan yetkisi veremez
                  if (
                    activeRole === "department_head" &&
                    (role === "dean" || role === "vice_dean")
                  ) {
                    return null;
                  }
                  const checked = userForm.roles.includes(role);
                  return (
                    <label
                      key={role}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer ${
                        checked
                          ? "border-aru-blue bg-blue-50 text-aru-navy font-bold"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRoleInForm(role)}
                      />
                      <span>{ROLE_META[role].shortLabel}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white py-2.5 px-4 text-xs font-bold transition-colors"
              >
                {editingUserId ? "Değişiklikleri Kaydet" : "Kadroya Ekle"}
              </button>
              {editingUserId && (
                <button
                  type="button"
                  onClick={() => setEditingUserId(null)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                >
                  İptal
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-aru-blue" />
              <span>Yetkili Akademik Kadro ({scopedUsers.length})</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[11px] uppercase text-slate-500 border-b border-slate-100">
                    <th className="py-2">Akademisyen</th>
                    <th className="py-2">Bölüm</th>
                    <th className="py-2">Roller</th>
                    <th className="py-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedUsers.map((u) => {
                    const dept = state.departments.find((d) => d.id === u.departmentId);
                    return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="py-2.5">
                          <div className="font-bold text-slate-900">
                            {u.title} {u.fullName}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {u.username} · {u.email}
                          </div>
                        </td>
                        <td className="py-2.5 text-slate-600">{dept?.name}</td>
                        <td className="py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {u.roles.map((r) => (
                              <span
                                key={r}
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ROLE_META[r].badgeClass}`}
                              >
                                {ROLE_META[r].shortLabel}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEditUser(u)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-aru-blue"
                            title="Düzenle"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Kaldır"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. Ders CRUD */}
      {crudSection === "courses" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveCourse}
            className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5">
              {editingCourseId ? "Ders Tanımını Güncelle" : "Yeni Ders Tanımla"}
            </h3>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Ders Kodu
                </label>
                <input
                  type="text"
                  value={courseForm.code}
                  onChange={(e) =>
                    setCourseForm((p) => ({
                      ...p,
                      code: e.target.value.toUpperCase().replace(/[^A-ZÇĞİÖŞÜ0-9]/g, ""),
                    }))
                  }
                  placeholder="ISL204"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs font-bold"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Ders Adı
                </label>
                <input
                  type="text"
                  value={courseForm.name}
                  onChange={(e) =>
                    setCourseForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="ör. Maliyet Muhasebesi"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Bölüm / Program
              </label>
              <select
                value={courseForm.departmentId}
                onChange={(e) =>
                  setCourseForm((p) => ({ ...p, departmentId: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                {allowedDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  AKTS
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={courseForm.ects}
                  onChange={(e) =>
                    setCourseForm((p) => ({
                      ...p,
                      ects: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Kredi
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={courseForm.credit}
                  onChange={(e) =>
                    setCourseForm((p) => ({
                      ...p,
                      credit: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Ders Yürütücüsü
              </label>
              <select
                value={courseForm.defaultInstructorId}
                onChange={(e) =>
                  setCourseForm((p) => ({
                    ...p,
                    defaultInstructorId: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                {state.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title} {u.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white py-2.5 px-4 text-xs font-bold transition-colors"
              >
                {editingCourseId ? "Dersi Güncelle" : "Dersi Ekle"}
              </button>
              {editingCourseId && (
                <button
                  type="button"
                  onClick={() => setEditingCourseId(null)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                >
                  İptal
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-aru-navy">
                  Tanımlı Dersler ({scopedCourses.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Öğretim elemanları giriş yaptığında yalnızca kendilerine atanan dersleri görür.
                </p>
              </div>
              <button
                type="button"
                onClick={openBulkCourseModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold transition-colors shadow-sm"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel ile Toplu Ders &amp; Yürütücü</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[11px] uppercase text-slate-500 border-b border-slate-100">
                    <th className="py-2">Kod & Ders</th>
                    <th className="py-2">Bölüm</th>
                    <th className="py-2">Ders Yürütücüsü (Hızlı Atama)</th>
                    <th className="py-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedCourses.map((c) => {
                    const dept = state.departments.find((d) => d.id === c.departmentId);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2.5">
                          <span className="font-mono font-bold text-aru-navy mr-1.5">
                            {c.code}
                          </span>
                          <span className="font-medium text-slate-800">{c.name}</span>
                        </td>
                        <td className="py-2.5 text-slate-600">{dept?.name}</td>
                        <td className="py-2.5">
                          <select
                            aria-label={`${c.code} ders yürütücüsü`}
                            value={c.defaultInstructorId}
                            onChange={(e) =>
                              handleQuickReassignInstructor(c, e.target.value)
                            }
                            className="max-w-[220px] rounded-lg border border-slate-200 bg-slate-50 hover:border-aru-blue focus:border-aru-blue focus:bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                          >
                            {state.users.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.title} {u.fullName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCourseId(c.id);
                              setCourseForm({
                                code: c.code,
                                name: c.name,
                                departmentId: c.departmentId,
                                ects: c.ects,
                                credit: c.credit,
                                defaultInstructorId: c.defaultInstructorId,
                              });
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-aru-blue"
                            title="Düzenle"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCourse(c.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Dersi Sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. Eşik Politikaları & Akademik Dönemler */}
      {crudSection === "policies" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5">
              Birim Bazlı Varsayılan Başarı Eşiği Politikaları (%)
            </h3>
            <div className="space-y-2.5">
              {state.faculties
                .filter((f) => isFacultyScope ? f.id === currentUser.facultyId : true)
                .map((fac) => (
                  <div
                    key={fac.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{fac.name}</div>
                      <div className="text-[11px] text-slate-500">{fac.unitType}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={fac.defaultThreshold}
                        onChange={(e) =>
                          handleUpdateFacultyThreshold(fac.id, Number(e.target.value))
                        }
                        aria-label={`${fac.name} varsayılan eşiği`}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-xs font-bold"
                      />
                      <span className="text-xs font-bold text-slate-500">%</span>
                    </div>
                  </div>
                ))}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-slate-200 shadow-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-aru-navy border-b border-slate-100 pb-2.5">
              Akademik Dönem Takvimi
            </h3>
            <div className="space-y-2">
              {state.terms.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-bold text-aru-navy">{t.label}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      t.isActive
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {t.isActive ? "Aktif Dönem" : "Arşiv / Planlı"}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
              <input
                type="text"
                value={newTermYear}
                onChange={(e) => setNewTermYear(e.target.value)}
                placeholder="2027-2028"
                className="w-32 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs"
              />
              <select
                value={newTermSem}
                onChange={(e) =>
                  setNewTermSem(e.target.value as "Güz" | "Bahar" | "Yaz")
                }
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value="Güz">Güz</option>
                <option value="Bahar">Bahar</option>
                <option value="Yaz">Yaz</option>
              </select>
              <button
                type="button"
                onClick={handleAddTerm}
                className="inline-flex items-center gap-1 rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white px-3.5 py-2 text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Dönem Ekle</span>
              </button>
            </div>
          </section>
        </div>
      )}
      {/* Excel ile Toplu Ders & Yürütücü Modalı */}
      {bulkCourseModalOpen && (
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
                    Excel ile Toplu Ders &amp; Yürütücü Atama
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Ders-yürütücü listesini tek seferde yükleyin; sistemde olmayan hocalar otomatik hesap olarak oluşturulur.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBulkCourseModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setBulkCourseTab("file");
                    setBulkCourseError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    bulkCourseTab === "file"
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
                    setBulkCourseTab("paste");
                    setBulkCourseError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    bulkCourseTab === "paste"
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
                onClick={() =>
                  downloadCourseInstructorBulkExcelTemplate(allowedDepartments)
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Örnek Şablon (.xlsx)</span>
              </button>
            </div>

            {bulkCourseTab === "file" ? (
              <div
                onClick={() => bulkCourseFileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void handleBulkCourseFileSelect(dropped);
                }}
                className="cursor-pointer rounded-xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/80 p-7 text-center transition-colors"
              >
                <FileSpreadsheet className="w-9 h-9 text-emerald-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-800">
                  {bulkCourseFileName
                    ? `Seçilen dosya: ${bulkCourseFileName} (değiştirmek için tıklayın)`
                    : "Ders & Yürütücü Excel dosyasını sürükleyin veya seçmek için tıklayın"}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  <strong>.xlsx, .xls, .csv</strong> — <code>DersKodu</code>,{" "}
                  <code>DersAdi</code>, <code>YurutucuAdSoyad</code> (isteğe bağlı{" "}
                  <code>BolumKodu</code>, <code>YurutucuUnvan</code>, <code>YurutucuEposta</code>) sütunları otomatik eşleştirilir.
                </p>
                <input
                  ref={bulkCourseFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleBulkCourseFileSelect(file);
                    e.target.value = "";
                  }}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Excel&apos;den <code>Ders Kodu | Ders Adı | Yürütücü</code> satırlarını kopyalayıp yapıştırın:
                </label>
                <textarea
                  rows={6}
                  value={bulkCoursePaste}
                  onChange={(e) => handleBulkCoursePasteChange(e.target.value)}
                  placeholder={
                    "ISL204\tMaliyet Muhasebesi\tDr. Öğr. Üyesi Ahmet Yılmaz\nISL308\tÖrgütsel Davranış\tDoç. Dr. Selin Karadağ"
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-500 p-3 font-mono text-xs text-slate-800 focus:outline-none"
                />
              </div>
            )}

            {bulkCourseError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{bulkCourseError}</span>
              </div>
            )}

            {bulkCoursePreview && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {bulkCoursePreview.rows.length} Ders Algılandı
                  </span>
                  <span className="rounded-full bg-sky-100 text-sky-800 font-semibold px-2.5 py-0.5">
                    {bulkCoursePreview.newCoursesCount} Yeni Ders
                  </span>
                  {bulkCoursePreview.existingCoursesCount > 0 && (
                    <span className="rounded-full bg-amber-100 text-amber-800 font-semibold px-2.5 py-0.5">
                      {bulkCoursePreview.existingCoursesCount} Güncellenecek
                    </span>
                  )}
                  {bulkCoursePreview.newInstructorsCount > 0 && (
                    <span className="rounded-full bg-indigo-100 text-indigo-800 font-semibold px-2.5 py-0.5">
                      {bulkCoursePreview.newInstructorsCount} Yeni Hoca Hesabı Açılacak
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                        <th className="py-2 px-3">Ders</th>
                        <th className="py-2 px-3">Bölüm</th>
                        <th className="py-2 px-3">Yürütücü</th>
                        <th className="py-2 px-3 text-right">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bulkCoursePreview.rows.slice(0, 8).map((row) => (
                        <tr key={row.code}>
                          <td className="py-1.5 px-3">
                            <span className="font-mono font-bold text-aru-navy mr-1.5">
                              {row.code}
                            </span>
                            <span className="text-slate-800">{row.name}</span>
                          </td>
                          <td className="py-1.5 px-3 text-slate-600">
                            {row.departmentLabel}
                          </td>
                          <td className="py-1.5 px-3">
                            <span className="font-medium text-slate-800">
                              {row.instructorTitle} {row.instructorFullName}
                            </span>
                            {row.willCreateInstructor && (
                              <span className="ml-1.5 rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                Yeni Hesap
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-3 text-right">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                row.isExistingCourse
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              }`}
                            >
                              {row.isExistingCourse ? "Güncelle" : "Yeni"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {bulkCoursePreview.rows.length > 8 && (
                    <div className="px-3 py-1.5 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-100 text-center">
                      ... ve {bulkCoursePreview.rows.length - 8} ders daha
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBulkCourseModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={!bulkCoursePreview}
                onClick={handleConfirmBulkCourses}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-4 py-2 text-xs font-semibold transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {bulkCoursePreview
                    ? `${bulkCoursePreview.rows.length} Dersi ve Yürütücüyü Uygula`
                    : "Uygula"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
