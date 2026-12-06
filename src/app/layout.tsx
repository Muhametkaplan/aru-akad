import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ARÜ-AKAD | Ardahan Üniversitesi Akademik Kazanım ve Değerlendirme Platformu",
  description:
    "Ardahan Üniversitesi Ders ve Program Öğrenme Çıktıları (DÖÇ/PÖÇ), Bloom Taksonomisi ve Yapay Zeka Destekli Akademik Kazanım ve Değerlendirme Platformu",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen font-sans antialiased selection:bg-aru-blue/20 selection:text-aru-navy">
        {children}
      </body>
    </html>
  );
}
