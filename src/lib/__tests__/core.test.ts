import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateAiEvaluation } from "../aiEngine";
import {
  computeCourseAnalytics,
  evaluateThresholdStatus,
  syncQuestionsWithGranularData,
} from "../calculations";
import { parseAndApplyCsvImport } from "../csvUtils";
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
});
