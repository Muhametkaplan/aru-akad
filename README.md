# ARÜ-AKAD | Ardahan Üniversitesi Akademik Kazanım ve Değerlendirme Platformu

Ardahan Üniversitesi için özgün kurumsal kimlik ve modüler mimariyle geliştirilmiş; Ders Öğrenme Çıktıları (**DÖÇ**), Program Öğrenme Çıktıları (**PÖÇ**), **Bloom Taksonomisi (1–6)** ve **Yapay Zeka Destekli Değerlendirme & Öneri Motoru** içeren yeni nesil web uygulaması.

## Özellikler
- **Kurumsal Kimlik:** Ardahan Üniversitesi lacivert/buz mavisi/altın paleti, resmi Ardahan Üniversitesi logosu ve `@media print` uyumlu resmi PDF rapor çıktısı.
- **Dönem İzolasyonu:** `2025-2026 Bahar`, `2026-2027 Güz`, `2026-2027 Bahar` dönemleri birbirinden tamamen izole olarak `${courseId}__${termId}` anahtarıyla saklanır.
- **Çoklu Rol ve Aktif Rol Geçişi:** `Öğretim Elemanı`, `Bölüm Başkanı`, `Dekan Yardımcısı` ve `Dekan` rolleri. Birden fazla yetkiye sahip kullanıcılar girişte veya üst menüden aktif rolünü değiştirebilir.
- **Soru Matrisi & Çıktı İlişkileri:** Her soru tek veya birden fazla DÖÇ/PÖÇ ile `0–3` katkı düzeyinde eşleştirilebilir.
- **Senkronize Veri Girişi:** Granüler öğrenci notları ile özet sayısal soru verileri birbirini bozmadan senkronize edilir; Türkçe Excel uyumlu CSV şablonları ve JSON yedekleme desteklenir.
- **Yapay Zeka Öneri Motoru:** Hedef altı kalan DÖÇ/PÖÇ'leri, düşük başarılı soruları, Bloom dağılım dengesizliğini ve öğrenci risk oranlarını analiz ederek pedagojik iyileştirme aksiyonları üretir.

## Kurulum ve Çalıştırma
```bash
npm install
npm run dev
```

## Doğrulama ve Testler
```bash
npm run typecheck
npm run test:core
npm run build
```

## Gerçek Veritabanına (Supabase / REST) Bağlama
`.env.example` dosyasını `.env.local` olarak kopyalayıp `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` (veya `NEXT_PUBLIC_API_BASE_URL`) değişkenlerini tanımladığınızda `src/lib/services/storageService.ts` otomatik olarak uzak servis adaptörüne geçer.
