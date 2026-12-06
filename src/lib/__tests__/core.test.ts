import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as XLSX from "xlsx";
import { generateAiEvaluation } from "../aiEngine";
import {
  computeCourseAnalytics,
  evaluateThresholdStatus,
  syncQuestionsWithGranularData,
} from "../calculations";
import {
  getVisibleCoursesForUser,
  reassignCourseInstructor,
} from "../courseAccess";
import { parseAndApplyCsvImport } from "../csvUtils";
import {
  applyBulkCoursesToState,
  applyBulkStudentsToOffering,
  parseBulkCoursesFromExcelBuffer,
  parseBulkStudentsFromExcelBuffer,
  parseBulkStudentsFromPastedText,
} from "../excelUtils";
import { INITIAL_SEED_STATE } from "../seedData";

describe("ARÜ-ÖDM Core Calculations", () => {
  it("evaluates threshold colors accurately (Green > target, Red < target, Yellow == target, Gray = null)", () => {
    assert.equal(evaluateThresholdStatus(62.5, 55), "success");
    assert.equal(evaluateThresholdStatus(54.9, 55), "danger");
    assert.equal(evaluateThresholdStatus(55, 55), "warning");
    assert.equal(evaluateThresholdStatus(null, 55), "neutral");
  });

  it("computes DÖÇ, PÖÇ, Bloom, Exam and Student analytics for granular ISL101 seed", () => {
    const offering = INITIAL_SEED_STATE.offerings.find(
      (o) => o.id === "crs-isl101__2025-2026-bahar"
    );
    assert.ok(offering);
    const summary = computeCourseAnalytics(offering);

    assert.equal(summary.weightsValid, true);
    assert.equal(summary.weightsTotal, 100);
    assert.equal(summary.registeredStudents, 12);
    assert.equal(summary.docAnalytics.length, 4);
    assert.equal(summary.pocAnalytics.length, 4);
    assert.equal(summary.bloomAnalytics.length, 6);
    assert.ok(summary.overallSuccessRate !== null);
    // F2 has low scores -> DÖÇ4 should be danger (<55%)
    const doc4 = summary.docAnalytics.find((d) => d.code === "DÖÇ4");
    assert.ok(doc4);
    assert.equal(doc4.status, "danger");
    // DÖÇ1 should be success (>55%)
    const doc1 = summary.docAnalytics.find((d) => d.code === "DÖÇ1");
    assert.ok(doc1);
    assert.equal(doc1.status, "success");
  });

  it("synchronizes summary counts from granular student scores", () => {
    const offering = structuredClone(
      INITIAL_SEED_STATE.offerings.find((o) => o.id === "crs-isl101__2025-2026-bahar")!
    );
    // Set everyone's V1 score to full marks (40)
    for (const st of offering.students) {
      st.scores["q-isl101-v1"] = 40;
    }
    const synced = syncQuestionsWithGranularData(offering);
    const v1 = synced.find((q) => q.code === "V1");
    assert.ok(v1);
    assert.equal(v1.summarySuccessfulCount, 12);
    assert.equal(v1.summaryAverageScore, 40);
  });

  it("keeps terms strictly isolated across offerings of the same course", () => {
    const spring = INITIAL_SEED_STATE.offerings.find(
      (o) => o.id === "crs-isl101__2025-2026-bahar"
    )!;
    const fall = INITIAL_SEED_STATE.offerings.find(
      (o) => o.id === "crs-isl101__2026-2027-guz"
    )!;
    assert.notEqual(spring.id, fall.id);
    assert.equal(spring.targetSuccess, 55);
    assert.equal(fall.targetSuccess, 60);
    assert.equal(spring.students.length, 12);
    assert.equal(fall.students.length, 0);
  });

  it("parses summary CSV import accurately and updates offering", () => {
    const offering = structuredClone(
      INITIAL_SEED_STATE.offerings.find((o) => o.id === "crs-isl302__2025-2026-bahar")!
    );
    const csv = [
      "SoruKodu;SinavTuru;SoruPuani;BasariliOgrenciSayisi;OrtalamaPuan",
      "V1;Ara Sınav (Vize);50;40;41.2",
      "F1;Final;100;36;72.5",
    ].join("\n");

    const res = parseAndApplyCsvImport(csv, offering);
    assert.equal(res.mode, "summary");
    const f1 = res.updatedOffering.questions.find((q) => q.code === "F1");
    assert.equal(f1?.summarySuccessfulCount, 36);
    assert.equal(f1?.summaryAverageScore, 72.5);
  });

  it("generates actionable AI pedagogical alerts for courses with failing DÖÇs", () => {
    const offering = INITIAL_SEED_STATE.offerings.find(
      (o) => o.id === "crs-isl302__2025-2026-bahar"
    )!;
    const course = INITIAL_SEED_STATE.courses.find((c) => c.id === offering.courseId);
    const dept = INITIAL_SEED_STATE.departments.find((d) => d.id === course?.departmentId);
    const term = INITIAL_SEED_STATE.terms.find((t) => t.id === offering.termId);
    const analytics = computeCourseAnalytics(offering);
    const ai = generateAiEvaluation(offering, course, dept, term, analytics);

    assert.ok(ai.recommendations.length > 0);
    assert.ok(ai.criticalAlerts.length > 0);
    assert.ok(ai.nextTermChecklist.length > 0);
  });

  it("imports bulk students from native .xlsx buffer with separate Ad/Soyad and merges cleanly", () => {
    const offering = structuredClone(
      INITIAL_SEED_STATE.offerings.find((o) => o.id === "crs-isl101__2025-2026-bahar")!
    );
    const existingFirst = offering.students[0];
    const ws = XLSX.utils.aoa_to_sheet([
      ["Ardahan Üniversitesi OBS Sınıf Listesi"],
      ["Sıra No", "Öğrenci No", "Ad", "Soyad", "V1"],
      [1, existingFirst.studentNo, "Güncel", "Öğrenci", 38],
      [2, "250101901", "Selin", "Arslan", 32],
      [3, "250101902", "Burak", "Çelik", 28],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Liste");
    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const parsed = parseBulkStudentsFromExcelBuffer(buffer, offering);
    assert.equal(parsed.rows.length, 3);
    assert.equal(parsed.existingCount, 1);
    assert.equal(parsed.newCount, 2);
    assert.deepEqual(parsed.matchedQuestionCodes, ["V1"]);

    const applied = applyBulkStudentsToOffering(offering, parsed, "merge");
    assert.equal(applied.addedCount, 2);
    assert.equal(applied.updatedCount, 1);
    assert.equal(applied.updatedOffering.students.length, offering.students.length + 2);
    assert.equal(applied.updatedOffering.registeredStudents, offering.students.length + 2);

    const updatedFirst = applied.updatedOffering.students.find(
      (s) => s.studentNo === existingFirst.studentNo
    );
    assert.equal(updatedFirst?.fullName, "Güncel Öğrenci");
    assert.equal(updatedFirst?.scores["q-isl101-v1"], 38);
    // Unrelated question score must remain intact during merge
    assert.equal(
      updatedFirst?.scores["q-isl101-f1"],
      existingFirst.scores["q-isl101-f1"]
    );
  });

  it("parses headerless tab-separated Excel paste and supports replace mode", () => {
    const offering = structuredClone(
      INITIAL_SEED_STATE.offerings.find((o) => o.id === "crs-isl101__2026-2027-guz")!
    );
    const pasted = [
      "250101501\tElif Şahin",
      "250101502\tEmre Özdemir",
      "250101503\tZeynep Kurt",
    ].join("\n");

    const parsed = parseBulkStudentsFromPastedText(pasted, offering);
    assert.equal(parsed.hasHeader, false);
    assert.equal(parsed.rows.length, 3);
    assert.equal(parsed.rows[0].studentNo, "250101501");
    assert.equal(parsed.rows[0].fullName, "Elif Şahin");

    const applied = applyBulkStudentsToOffering(offering, parsed, "replace");
    assert.equal(applied.updatedOffering.students.length, 3);
    assert.equal(applied.updatedOffering.registeredStudents, 3);
    assert.equal(applied.updatedOffering.dataEntryMode, "granular");
  });

  it("strictly isolates instructor courses and syncs offerings on instructor reassignment", () => {
    const state = structuredClone(INITIAL_SEED_STATE);
    const ahmet = state.users.find((u) => u.id === "usr-ahmet")!;
    const murat = state.users.find((u) => u.id === "usr-murat")!;

    // Ahmet initially only sees ISL101 in instructor role
    const ahmetInitial = getVisibleCoursesForUser(
      state,
      ahmet,
      "instructor",
      "2025-2026-bahar"
    );
    assert.deepEqual(
      ahmetInitial.map((c) => c.code),
      ["ISL101"]
    );

    // Reassign ISL101 from Ahmet to Murat -> Ahmet should see 0 courses (NO fallback to department courses!)
    const reassigned = reassignCourseInstructor(state, "crs-isl101", murat.id);
    const ahmetAfter = getVisibleCoursesForUser(
      reassigned,
      ahmet,
      "instructor",
      "2025-2026-bahar"
    );
    const muratAfter = getVisibleCoursesForUser(
      reassigned,
      murat,
      "instructor",
      "2025-2026-bahar"
    );
    assert.deepEqual(ahmetAfter, []);
    assert.deepEqual(
      muratAfter.map((c) => c.code),
      ["ISL101", "ISL302"]
    );

    // In department_head role, Ahmet still sees all İşletme department courses
    const ahmetAsChair = getVisibleCoursesForUser(
      reassigned,
      ahmet,
      "department_head",
      "2025-2026-bahar"
    );
    assert.deepEqual(
      ahmetAsChair.map((c) => c.code),
      ["ISL101", "ISL302"]
    );
  });

  it("imports bulk courses and auto-creates missing instructors from Excel with strict visibility", () => {
    const state = structuredClone(INITIAL_SEED_STATE);
    const iibfDepts = state.departments.filter((d) => d.facultyId === "fac-iibf");

    const ws = XLSX.utils.aoa_to_sheet([
      ["DersKodu", "DersAdi", "BolumKodu", "YurutucuUnvan", "YurutucuAdSoyad", "YurutucuEposta", "AKTS", "Kredi"],
      ["ISL204", "Maliyet Muhasebesi", "ISL", "Doç. Dr.", "Selin Karadağ", "selin.karadag@ardahan.edu.tr", 5, 3],
      ["ISL308", "Örgütsel Davranış", "ISL", "Doç. Dr.", "Selin Karadağ", "selin.karadag@ardahan.edu.tr", 5, 3],
      ["ISL101", "İşletme Bilimine Giriş", "ISL", "", "Dr. Öğr. Üyesi Ahmet Yılmaz", "", 5, 3],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Dersler");
    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const parsed = parseBulkCoursesFromExcelBuffer(
      buffer,
      state,
      iibfDepts,
      "dept-isletme"
    );
    assert.equal(parsed.newCoursesCount, 2);
    assert.equal(parsed.existingCoursesCount, 1);
    assert.equal(parsed.newInstructorsCount, 1);

    const applied = applyBulkCoursesToState(state, parsed);
    assert.equal(applied.createdInstructorsCount, 1);
    assert.equal(applied.addedCoursesCount, 2);
    assert.equal(applied.updatedCoursesCount, 1);

    const selin = applied.updatedState.users.find(
      (u) => u.email === "selin.karadag@ardahan.edu.tr"
    );
    assert.ok(selin);
    const selinCourses = getVisibleCoursesForUser(
      applied.updatedState,
      selin,
      "instructor",
      "2025-2026-bahar"
    );
    assert.deepEqual(
      selinCourses.map((c) => c.code),
      ["ISL204", "ISL308"]
    );
  });
});
