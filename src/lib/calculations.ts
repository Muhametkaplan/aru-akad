import { BLOOM_LEVELS, EXAM_TYPES } from "./constants";
import type {
  BloomAnalytics,
  CourseAnalyticsSummary,
  CourseOffering,
  ExamAnalytics,
  ExamType,
  OutcomeAnalytics,
  QuestionAnalytics,
  QuestionItem,
  StudentAnalyticsRow,
  ThresholdStatus,
} from "../types/domain";

/**
 * Yüzdelik başarı oranını dersin Hedef Başarı (%) eşiği ile kıyaslayarak
 * standart renk kodu durumunu döndürür:
 * - Eşik üstü -> success (Yeşil)
 * - Eşik altı -> danger (Kırmızı)
 * - Eşikle eşit -> warning (Sarı)
 * - Veri yok / hesaplanamıyor -> neutral (Gri)
 */
export function evaluateThresholdStatus(
  rate: number | null,
  targetSuccess: number
): ThresholdStatus {
  if (rate === null || Number.isNaN(rate)) {
    return "neutral";
  }
  const roundedRate = Math.round(rate * 10) / 10;
  const roundedTarget = Math.round(targetSuccess * 10) / 10;
  if (roundedRate > roundedTarget) return "success";
  if (roundedRate < roundedTarget) return "danger";
  return "warning";
}

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Granüler öğrenci notları üzerinden her soru için başarılı öğrenci sayısını ve
 * soru ortalama puanını hesaplayarak soru nesnelerini özet alanlarla senkronize eder.
 */
export function syncQuestionsWithGranularData(offering: CourseOffering): QuestionItem[] {
  const passThresholdRatio = Math.max(0, Math.min(1, offering.targetSuccess / 100));

  return offering.questions.map((q) => {
    const validScores: number[] = [];
    let passedCount = 0;

    for (const student of offering.students) {
      const raw = student.scores[q.id];
      if (raw !== null && raw !== undefined && !Number.isNaN(raw)) {
        const clamped = Math.max(0, Math.min(q.maxPoints, raw));
        validScores.push(clamped);
        if (q.maxPoints > 0 && clamped >= q.maxPoints * passThresholdRatio) {
          passedCount += 1;
        }
      }
    }

    const avgScore =
      validScores.length > 0
        ? round1(validScores.reduce((acc, s) => acc + s, 0) / validScores.length)
        : 0;

    return {
      ...q,
      summarySuccessfulCount: passedCount,
      summaryAverageScore: avgScore,
    };
  });
}

/**
 * Tek bir sorunun aktif veri giriş moduna göre başarı metriklerini hesaplar.
 */
function calculateQuestionAnalytics(
  q: QuestionItem,
  offering: CourseOffering
): QuestionAnalytics {
  const registered = Math.max(0, offering.registeredStudents);
  let successfulCount = Math.max(0, q.summarySuccessfulCount);
  let averageScore: number | null = q.summaryAverageScore > 0 ? q.summaryAverageScore : null;

  if (offering.dataEntryMode === "granular") {
    const passRatio = Math.max(0, Math.min(1, offering.targetSuccess / 100));
    let passed = 0;
    const scores: number[] = [];
    for (const st of offering.students) {
      const val = st.scores[q.id];
      if (val !== null && val !== undefined && !Number.isNaN(val)) {
        const clamped = Math.max(0, Math.min(q.maxPoints, val));
        scores.push(clamped);
        if (q.maxPoints > 0 && clamped >= q.maxPoints * passRatio) {
          passed += 1;
        }
      }
    }
    successfulCount = passed;
    averageScore =
      scores.length > 0
        ? round1(scores.reduce((sum, s) => sum + s, 0) / scores.length)
        : null;
  } else {
    successfulCount = Math.min(successfulCount, registered > 0 ? registered : successfulCount);
  }

  const hasGranularScores =
    offering.dataEntryMode === "granular"
      ? offering.students.some((s) => s.scores[q.id] !== null && s.scores[q.id] !== undefined)
      : true;

  const successRate =
    registered > 0 && (offering.dataEntryMode === "summary" || hasGranularScores)
      ? round1((successfulCount / registered) * 100)
      : null;

  const averageScoreRate =
    averageScore !== null && q.maxPoints > 0
      ? round1((averageScore / q.maxPoints) * 100)
      : null;

  const linkedDocCodes = offering.docs
    .filter((d) => (q.docMappings[d.id] ?? 0) > 0)
    .map((d) => d.code);

  const linkedPocCodes = offering.pocs
    .filter((p) => (q.pocMappings[p.id] ?? 0) > 0)
    .map((p) => p.code);

  return {
    questionId: q.id,
    code: q.code,
    examType: q.examType,
    questionType: q.questionType,
    bloomLevel: q.bloomLevel,
    maxPoints: q.maxPoints,
    successfulCount,
    registeredCount: registered,
    successRate,
    averageScore,
    averageScoreRate,
    status: evaluateThresholdStatus(successRate, offering.targetSuccess),
    linkedDocCodes,
    linkedPocCodes,
  };
}

/**
 * Dersin tüm DÖÇ, PÖÇ, Bloom, Sınav Türü, Öğrenci ve Genel Başarı metriklerini hesaplar.
 */
export function computeCourseAnalytics(offering: CourseOffering): CourseAnalyticsSummary {
  const target = offering.targetSuccess;
  const weightsTotal =
    offering.weights.midterm +
    offering.weights.quiz +
    offering.weights.homework +
    offering.weights.final;
  const weightsValid = weightsTotal === 100;

  const questionAnalytics = offering.questions.map((q) =>
    calculateQuestionAnalytics(q, offering)
  );
  const qaById = new Map(questionAnalytics.map((qa) => [qa.questionId, qa]));

  // DÖÇ Başarı Analizi (Ağırlıklı Ortalama)
  const docAnalytics: OutcomeAnalytics[] = offering.docs.map((doc) => {
    let weightedSum = 0;
    let totalWeight = 0;
    let mappedCount = 0;
    const contributingQuestions: string[] = [];

    for (const q of offering.questions) {
      const weight = q.docMappings[doc.id] ?? 0;
      if (weight > 0) {
        mappedCount += 1;
        contributingQuestions.push(q.code);
        const qa = qaById.get(q.id);
        if (qa && qa.successRate !== null) {
          weightedSum += qa.successRate * weight;
          totalWeight += weight;
        }
      }
    }

    const successRate = totalWeight > 0 ? round1(weightedSum / totalWeight) : null;
    return {
      id: doc.id,
      code: doc.code,
      description: doc.description,
      mappedQuestionCount: mappedCount,
      totalWeight,
      successRate,
      status: evaluateThresholdStatus(successRate, target),
      contributingQuestions,
    };
  });

  // PÖÇ Başarı Analizi (Ağırlıklı Ortalama)
  const pocAnalytics: OutcomeAnalytics[] = offering.pocs.map((poc) => {
    let weightedSum = 0;
    let totalWeight = 0;
    let mappedCount = 0;
    const contributingQuestions: string[] = [];

    for (const q of offering.questions) {
      const weight = q.pocMappings[poc.id] ?? 0;
      if (weight > 0) {
        mappedCount += 1;
        contributingQuestions.push(q.code);
        const qa = qaById.get(q.id);
        if (qa && qa.successRate !== null) {
          weightedSum += qa.successRate * weight;
          totalWeight += weight;
        }
      }
    }

    const successRate = totalWeight > 0 ? round1(weightedSum / totalWeight) : null;
    return {
      id: poc.id,
      code: poc.code,
      description: poc.description,
      mappedQuestionCount: mappedCount,
      totalWeight,
      successRate,
      status: evaluateThresholdStatus(successRate, target),
      contributingQuestions,
    };
  });

  // Bloom Taksonomisi (1-6) Analizi
  const totalPointsAll = offering.questions.reduce((acc, q) => acc + Math.max(0, q.maxPoints), 0);
  const bloomAnalytics: BloomAnalytics[] = BLOOM_LEVELS.map((bloom) => {
    const matched = offering.questions.filter((q) => q.bloomLevel === bloom.level);
    const totalPoints = matched.reduce((acc, q) => acc + Math.max(0, q.maxPoints), 0);
    const rated = matched
      .map((q) => qaById.get(q.id)?.successRate)
      .filter((r): r is number => r !== null && r !== undefined);

    const successRate =
      rated.length > 0 ? round1(rated.reduce((sum, r) => sum + r, 0) / rated.length) : null;

    return {
      level: bloom.level,
      label: bloom.shortLabel,
      questionCount: matched.length,
      totalPoints,
      sharePercent: totalPointsAll > 0 ? round1((totalPoints / totalPointsAll) * 100) : 0,
      successRate,
      status: evaluateThresholdStatus(successRate, target),
    };
  });

  // Sınav Türü Analizi
  const examWeightMap: Record<ExamType, number> = {
    midterm: offering.weights.midterm,
    quiz: offering.weights.quiz,
    homework: offering.weights.homework,
    final: offering.weights.final,
    makeup: offering.weights.makeupAuto,
  };

  const examAnalytics: ExamAnalytics[] = EXAM_TYPES.map((exam) => {
    const matched = offering.questions.filter((q) => q.examType === exam.type);
    const totalMaxPoints = matched.reduce((acc, q) => acc + Math.max(0, q.maxPoints), 0);
    // Soru puanına göre ağırlıklı başarı oranı
    let weightedRate = 0;
    let pointsWithRate = 0;
    for (const q of matched) {
      const qa = qaById.get(q.id);
      if (qa && qa.successRate !== null && q.maxPoints > 0) {
        weightedRate += qa.successRate * q.maxPoints;
        pointsWithRate += q.maxPoints;
      }
    }
    const successRate = pointsWithRate > 0 ? round1(weightedRate / pointsWithRate) : null;

    return {
      examType: exam.type,
      label: exam.label,
      weight: examWeightMap[exam.type],
      questionCount: matched.length,
      totalMaxPoints,
      successRate,
      status: evaluateThresholdStatus(successRate, target),
    };
  });

  // Öğrenci Düzeyinde Ağırlıklı Başarı Analizi (Granüler mod verisi varsa)
  const questionsByExam = new Map<ExamType, QuestionItem[]>();
  for (const exam of EXAM_TYPES) {
    questionsByExam.set(
      exam.type,
      offering.questions.filter((q) => q.examType === exam.type)
    );
  }

  const studentAnalytics: StudentAnalyticsRow[] = offering.students.map((st) => {
    const examTotals: Record<ExamType, number | null> = {
      midterm: null,
      quiz: null,
      homework: null,
      final: null,
      makeup: null,
    };

    for (const exam of EXAM_TYPES) {
      const qs = questionsByExam.get(exam.type) ?? [];
      if (qs.length === 0) continue;
      let earned = 0;
      let maxPts = 0;
      let hasAnyScore = false;
      for (const q of qs) {
        const sc = st.scores[q.id];
        if (sc !== null && sc !== undefined && !Number.isNaN(sc)) {
          hasAnyScore = true;
          earned += Math.max(0, Math.min(q.maxPoints, sc));
        }
        maxPts += Math.max(0, q.maxPoints);
      }
      if (hasAnyScore && maxPts > 0) {
        examTotals[exam.type] = round1((earned / maxPts) * 100);
      }
    }

    // Bütünleme girilmişse Final yerine Bütünleme geçerli sayılır
    const finalOrMakeup =
      examTotals.makeup !== null ? examTotals.makeup : examTotals.final;

    const components: { weight: number; score: number | null }[] = [
      { weight: offering.weights.midterm, score: examTotals.midterm },
      { weight: offering.weights.quiz, score: examTotals.quiz },
      { weight: offering.weights.homework, score: examTotals.homework },
      { weight: offering.weights.final, score: finalOrMakeup },
    ];

    let activeWeightSum = 0;
    let activeWeightedScore = 0;
    for (const c of components) {
      if (c.weight > 0 && c.score !== null) {
        activeWeightSum += c.weight;
        activeWeightedScore += (c.score * c.weight) / 100;
      }
    }

    const weightedAverage =
      activeWeightSum > 0 ? round1((activeWeightedScore / activeWeightSum) * 100) : null;
    const passedTarget = weightedAverage !== null && weightedAverage >= target;

    return {
      studentId: st.id,
      studentNo: st.studentNo,
      fullName: st.fullName,
      weightedAverage,
      passedTarget,
      status: evaluateThresholdStatus(weightedAverage, target),
      examTotals,
    };
  });

  // Genel Ders Başarı Oranı: Aktif sınav ağırlıklarına göre (Bütünleme hariç ana dağılım)
  let examWeightedSum = 0;
  let examWeightUsed = 0;
  for (const ea of examAnalytics) {
    if (ea.examType !== "makeup" && ea.weight > 0 && ea.successRate !== null) {
      examWeightedSum += ea.successRate * ea.weight;
      examWeightUsed += ea.weight;
    }
  }

  let overallSuccessRate: number | null = null;
  if (examWeightUsed > 0) {
    overallSuccessRate = round1(examWeightedSum / examWeightUsed);
  } else {
    const validQuestions = questionAnalytics.filter((qa) => qa.successRate !== null);
    if (validQuestions.length > 0) {
      overallSuccessRate = round1(
        validQuestions.reduce((acc, q) => acc + (q.successRate ?? 0), 0) /
          validQuestions.length
      );
    }
  }

  return {
    offeringId: offering.id,
    registeredStudents: offering.registeredStudents,
    granularStudentCount: offering.students.length,
    targetSuccess: target,
    weightsValid,
    weightsTotal,
    overallSuccessRate,
    overallStatus: evaluateThresholdStatus(overallSuccessRate, target),
    questionAnalytics,
    docAnalytics,
    pocAnalytics,
    bloomAnalytics,
    examAnalytics,
    studentAnalytics,
    passedDocsCount: docAnalytics.filter((d) => d.status === "success").length,
    failedDocsCount: docAnalytics.filter((d) => d.status === "danger").length,
    borderlineDocsCount: docAnalytics.filter((d) => d.status === "warning").length,
    neutralDocsCount: docAnalytics.filter((d) => d.status === "neutral").length,
    passedPocsCount: pocAnalytics.filter((p) => p.status === "success").length,
    failedPocsCount: pocAnalytics.filter((p) => p.status === "danger").length,
  };
}
