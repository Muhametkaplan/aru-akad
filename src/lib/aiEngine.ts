import type {
  AcademicTerm,
  AiEvaluationReport,
  AiRecommendationItem,
  CourseAnalyticsSummary,
  CourseDefinition,
  CourseOffering,
  Department,
} from "../types/domain";

/**
 * Eşik altında kalan DÖÇ/PÖÇ çıktılarını, düşük başarılı soruları,
 * Bloom taksonomisi dağılımını ve sınav ağırlığı sapmalarını analiz ederek
 * öğretim elemanına somut pedagojik ve ölçme-değerlendirme önerileri üretir.
 */
export function generateAiEvaluation(
  offering: CourseOffering,
  course: CourseDefinition | undefined,
  department: Department | undefined,
  term: AcademicTerm | undefined,
  analytics: CourseAnalyticsSummary
): AiEvaluationReport {
  const recommendations: AiRecommendationItem[] = [];
  const criticalAlerts: string[] = [];
  const nextTermChecklist: string[] = [];

  const target = analytics.targetSuccess;
  const courseTitle = course ? `${course.code} ${course.name}` : "Seçili Ders";
  const termLabel = term?.label ?? offering.termId;

  // 1. Ağırlık ve Veri Tutarlılığı Kontrolleri
  if (!analytics.weightsValid) {
    criticalAlerts.push(
      `Sınav ağırlıkları toplamı %${analytics.weightsTotal} olarak görünüyor. Standart değerlendirme için Vize + Kısa Sınav + Ödev + Final toplamı %100 olmalıdır.`
    );
  }

  if (offering.registeredStudents <= 0) {
    criticalAlerts.push(
      "Kayıtlı öğrenci sayısı 0 girilmiş; başarı yüzdeleri hesaplanamıyor."
    );
  } else if (
    offering.dataEntryMode === "granular" &&
    offering.students.length !== offering.registeredStudents
  ) {
    criticalAlerts.push(
      `Kayıtlı öğrenci sayısı (${offering.registeredStudents}) ile granüler not listesindeki öğrenci sayısı (${offering.students.length}) eşleşmiyor.`
    );
  }

  // 2. Eşik Altında Kalan DÖÇ'ler
  const failedDocs = analytics.docAnalytics
    .filter((d) => d.status === "danger")
    .sort((a, b) => (a.successRate ?? 0) - (b.successRate ?? 0));

  for (const doc of failedDocs) {
    const gap = roundDiff(target, doc.successRate ?? 0);
    const severity = gap >= 12 ? "Kritik" : "Yüksek";
    if (gap >= 8) {
      criticalAlerts.push(
        `${doc.code} çıktısı %${doc.successRate} başarı ile hedefin (%${target}) ${gap} puan altında kaldı.`
      );
    }
    recommendations.push({
      id: `ai-doc-${doc.id}`,
      category: "DÖÇ İyileştirme",
      priority: severity,
      title: `${doc.code} Öğrenme Çıktısında Hedef Altı Başarı (%${doc.successRate})`,
      detail: `"${doc.description}" çıktısı ${doc.contributingQuestions.join(", ")} soruları üzerinden ölçüldü ve %${target} hedefinin ${gap} puan gerisinde kaldı.`,
      targetItems: [doc.code, ...doc.contributingQuestions],
      suggestedAction:
        gap >= 15
          ? "İlgili haftalardaki ders materyallerini yeniden yapılandırın; ara sınav öncesinde çözümlü örnek/vaka atölyesi ekleyin ve konu sonu kısa sınav (quiz) ile erken geri bildirim sağlayın."
          : "Konu anlatımına uygulamalı problem çözümü ekleyin ve düşük performanslı alt başlıkları ders saatinde pekiştirin.",
    });
  }

  // Eşleştirilmemiş DÖÇ kontrolü
  const unmappedDocs = analytics.docAnalytics.filter((d) => d.mappedQuestionCount === 0);
  if (unmappedDocs.length > 0) {
    criticalAlerts.push(
      `${unmappedDocs.map((d) => d.code).join(", ")} henüz hiçbir sınav sorusuyla eşleştirilmemiş.`
    );
    recommendations.push({
      id: "ai-unmapped-docs",
      category: "Soru & Ölçme Kalitesi",
      priority: "Yüksek",
      title: "Ölçülmeyen DÖÇ Çıktıları Tespit Edildi",
      detail: `${unmappedDocs.map((d) => d.code).join(", ")} için soru matrisinde herhangi bir ilişki tanımlanmamıştır. Akreditasyon ve Bologna ölçütleri gereği her DÖÇ en az bir soruyla ölçülmelidir.`,
      targetItems: unmappedDocs.map((d) => d.code),
      suggestedAction:
        "Soru matrisinden mevcut soruların DÖÇ ilişkilerini güncelleyin veya eksik çıktıyı ölçen yeni bir soru/ödev ekleyin.",
    });
  }

  // 3. Eşik Altında Kalan PÖÇ'ler
  const failedPocs = analytics.pocAnalytics
    .filter((p) => p.status === "danger")
    .sort((a, b) => (a.successRate ?? 0) - (b.successRate ?? 0));

  if (failedPocs.length > 0) {
    recommendations.push({
      id: "ai-poc-impact",
      category: "PÖÇ Uyum",
      priority: "Yüksek",
      title: `${failedPocs.length} Program Öğrenme Çıktısında (PÖÇ) Sapma`,
      detail: `${failedPocs.map((p) => `${p.code} (%${p.successRate})`).join(", ")} çıktıları ${department?.name ?? "Bölüm"} program hedefinin altında seyrediyor.`,
      targetItems: failedPocs.map((p) => p.code),
      suggestedAction:
        "Bölüm başkanlığı ve program kurulu ile yatay/dikey önkoşul derslerin içeriklerini gözden geçirin; düşük kalan PÖÇ'ü destekleyen ödev/proje bileşeni ekleyin.",
    });
  }

  // 4. Düşük Başarılı Sorular ve Sınav Türü Sapmaları
  const failedQuestions = analytics.questionAnalytics
    .filter((q) => q.status === "danger")
    .sort((a, b) => (a.successRate ?? 0) - (b.successRate ?? 0));

  if (failedQuestions.length > 0) {
    const worst = failedQuestions.slice(0, 3);
    const topDrop = roundDiff(target, worst[0].successRate ?? 0);
    if (topDrop >= 15) {
      criticalAlerts.push(
        `${worst[0].code} sorusunda %${worst[0].successRate} başarı oranı ile hedeften (${target}%) ${topDrop} puanlık kritik sapma gözlendi.`
      );
    }
    const higherBloomWorst = worst.filter((q) => q.bloomLevel >= 4);
    recommendations.push({
      id: "ai-low-questions",
      category: "Soru & Ölçme Kalitesi",
      priority: (worst[0].successRate ?? 100) < target - 18 ? "Kritik" : "Orta",
      title: `Düşük Başarılı Soru Kümesi: ${worst.map((q) => q.code).join(", ")}`,
      detail: `${worst
        .map((q) => `${q.code} (%${q.successRate}, Bloom-${q.bloomLevel}, ${q.questionType})`)
        .join("; ")} soruları hedef başarı oranının altında kaldı.`,
      targetItems: worst.map((q) => q.code),
      suggestedAction:
        higherBloomWorst.length > 0
          ? "Üst düzey Bloom (Analiz/Değerlendirme/Yaratma) sorularında yönerge netliğini ve rubrik puanlamasını gözden geçirin; dönem içi benzer düzeyde örnek sorular paylaşın."
          : "Soru kökündeki ifade açıklığını, puanlama anahtarını ve sınav süresi yeterliliğini inceleyin.",
    });
  }

  // 5. Bloom Taksonomisi Dengesi Analizi
  const totalQuestions = offering.questions.length;
  const lowerBloomShare = analytics.bloomAnalytics
    .filter((b) => b.level <= 2)
    .reduce((acc, b) => acc + b.sharePercent, 0);
  const higherBloomShare = analytics.bloomAnalytics
    .filter((b) => b.level >= 4)
    .reduce((acc, b) => acc + b.sharePercent, 0);

  if (totalQuestions > 0 && lowerBloomShare > 65) {
    recommendations.push({
      id: "ai-bloom-low-heavy",
      category: "Bloom Dengesi",
      priority: "Orta",
      title: `Ölçme Araçları Alt Düzey Bloom'da Yoğunlaşmış (%${Math.round(lowerBloomShare)})`,
      detail:
        "Soru puanlarının büyük bölümü 1-Hatırla ve 2-Anla düzeylerinde toplanıyor. Yükseköğretim Yeterlilikler Çerçevesi (TYYÇ) ile uyum için analiz ve değerlendirme basamaklarının da ölçülmesi önerilir.",
      targetItems: ["Bloom 1-2", "Bloom 4-6"],
      suggestedAction:
        "Final sınavına veya ödev bileşenine en az %25-30 ağırlıkta 4-Analiz Et / 5-Değerlendir düzeyinde vaka veya sentez sorusu ekleyin.",
    });
  } else if (totalQuestions > 0 && higherBloomShare === 0) {
    recommendations.push({
      id: "ai-bloom-no-higher",
      category: "Bloom Dengesi",
      priority: "Orta",
      title: "Üst Düzey Bilişsel Basamaklar (Bloom 4-6) Ölçülmemiş",
      detail:
        "Mevcut soru matrisinde Analiz Et, Değerlendir veya Yarat/Oluştur basamağında soru bulunmamaktadır.",
      targetItems: ["Bloom 4-6"],
      suggestedAction:
        "Gelecek sınav planlamasında üst düzey bilişsel becerileri yoklayan en az 1-2 analitik soru ekleyin.",
    });
  }

  // 6. Öğrenci Risk Analizi (Granüler Mod)
  if (offering.dataEntryMode === "granular" && analytics.studentAnalytics.length > 0) {
    const atRiskStudents = analytics.studentAnalytics.filter(
      (s) => s.weightedAverage !== null && s.weightedAverage < target
    );
    const riskRatio = Math.round(
      (atRiskStudents.length / analytics.studentAnalytics.length) * 100
    );
    if (riskRatio >= 35) {
      criticalAlerts.push(
        `Granüler kayıtlardaki öğrencilerin %${riskRatio}'i (${atRiskStudents.length}/${analytics.studentAnalytics.length}) genel ağırlıklı ortalamada %${target} hedefinin altında.`
      );
      recommendations.push({
        id: "ai-student-risk",
        category: "Öğrenci Risk Analizi",
        priority: "Yüksek",
        title: `Yüksek Riskli Öğrenci Oranı (%${riskRatio})`,
        detail: `${atRiskStudents.length} öğrencinin ağırlıklı not ortalaması %${target} eşiğinin altında seyretmektedir.`,
        targetItems: atRiskStudents.slice(0, 5).map((s) => s.studentNo),
        suggestedAction:
          "Bütünleme öncesi telafi/ofis saatleri düzenleyin ve en zayıf 2 DÖÇ konusu için odaklanmış tekrar materyali yayınlayın.",
      });
    }
  }

  // Olumlu durum geri bildirimi (eğer hiçbir kritik sorun yoksa)
  if (recommendations.length === 0 && analytics.overallSuccessRate !== null) {
    recommendations.push({
      id: "ai-optimal",
      category: "DÖÇ İyileştirme",
      priority: "Bilgi",
      title: "Tüm Ölçme Göstergeleri Hedef Başarı Eşiğini Karşılıyor",
      detail: `${courseTitle} dersi ${termLabel} döneminde %${analytics.overallSuccessRate} genel başarı ile %${target} hedefinin üzerinde performans göstermiştir.`,
      targetItems: analytics.docAnalytics.map((d) => d.code),
      suggestedAction:
        "Mevcut rubrik ve ders işleyiş pratiğini iyi uygulama örneği olarak bölüm akreditasyon dosyasına ekleyin; gelecek dönem Bloom 5-6 payını kademeli artırabilirsiniz.",
    });
  }

  // Sonraki Dönem Eylem Listesi
  if (failedDocs.length > 0) {
    nextTermChecklist.push(
      `Eşik altı kalan ${failedDocs.map((d) => d.code).join(", ")} çıktıları için haftalık ders planında ek uygulama saati ayır.`
    );
  }
  if (unmappedDocs.length > 0) {
    nextTermChecklist.push(
      `Eşleşmeyen ${unmappedDocs.map((d) => d.code).join(", ")} çıktıları için sınav matrisi bağlarını tamamla.`
    );
  }
  if (failedQuestions.length > 0) {
    nextTermChecklist.push(
      `Düşük performanslı ${failedQuestions.slice(0, 3).map((q) => q.code).join(", ")} sorularının zorluk indeksini ve rubriğini revize et.`
    );
  }
  nextTermChecklist.push(
    `${termLabel} dönemi sonuçlarını PDF rapor olarak arşivle ve bölüm kurulu değerlendirmesine sun.`
  );

  // Sağlık Puanı Hesaplama (0-100)
  let healthScore = analytics.overallSuccessRate ?? 60;
  healthScore -= failedDocs.length * 6;
  healthScore -= unmappedDocs.length * 7;
  if (!analytics.weightsValid) healthScore -= 10;
  healthScore = Math.max(15, Math.min(98, Math.round(healthScore)));

  const healthLabel: AiEvaluationReport["healthLabel"] =
    healthScore >= 78
      ? "Mükemmel"
      : healthScore >= 60
        ? "Yeterli"
        : healthScore >= 45
          ? "İyileştirme Gerekli"
          : "Kritik Müdahale";

  const executiveSummary =
    analytics.overallSuccessRate === null
      ? `${courseTitle} (${termLabel}) için henüz yeterli ölçme verisi girilmemiştir. Sınav puanları veya özet başarı sayıları girildiğinde otomatik DÖÇ/PÖÇ analizi devreye girecektir.`
      : `${courseTitle} dersi ${termLabel} döneminde ${analytics.registeredStudents} kayıtlı öğrenci üzerinden %${analytics.overallSuccessRate} genel başarı elde etmiştir (Hedef: %${target}). Toplam ${analytics.docAnalytics.length} DÖÇ'ün ${analytics.passedDocsCount} tanesi hedef üstünde, ${analytics.failedDocsCount} tanesi hedef altında kalmıştır.`;

  return {
    generatedAt: new Date().toISOString(),
    source: "local-heuristic",
    healthScore,
    healthLabel,
    executiveSummary,
    criticalAlerts,
    recommendations,
    nextTermChecklist,
  };
}

function roundDiff(target: number, actual: number): number {
  return Math.round((target - actual) * 10) / 10;
}

/**
 * Opsiyonel harici AI API (NEXT_PUBLIC_AI_ENDPOINT tanımlıysa) desteği;
 * tanımlı değilse veya ağ hatası oluşursa yerel pedagojik motor sonucunu döndürür.
 */
export async function evaluateWithOptionalExternalAi(
  offering: CourseOffering,
  course: CourseDefinition | undefined,
  department: Department | undefined,
  term: AcademicTerm | undefined,
  analytics: CourseAnalyticsSummary
): Promise<AiEvaluationReport> {
  const localReport = generateAiEvaluation(offering, course, department, term, analytics);
  const endpoint = process.env.NEXT_PUBLIC_AI_ENDPOINT;
  if (!endpoint) return localReport;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseCode: course?.code,
        courseName: course?.name,
        departmentName: department?.name,
        termLabel: term?.label,
        analytics,
      }),
    });
    if (!res.ok) return localReport;
    const data = (await res.json()) as Partial<AiEvaluationReport>;
    if (data.executiveSummary && Array.isArray(data.recommendations)) {
      return {
        ...localReport,
        ...data,
        source: "external-llm",
      };
    }
    return localReport;
  } catch {
    return localReport;
  }
}
