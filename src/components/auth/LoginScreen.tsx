"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { AruCrest } from "@/components/shared/AruBrand";
import { ROLE_META } from "@/lib/constants";
import type { RoleType, UserAccount } from "@/types/domain";

interface LoginScreenProps {
  users: UserAccount[];
  onLogin: (userId: string, activeRole: RoleType) => void;
  storageLabel: string;
}

export function LoginScreen({ users, onLogin, storageLabel }: LoginScreenProps) {
  const [identifier, setIdentifier] = useState("ahmet.yilmaz");
  const [password, setPassword] = useState("Aru2026!");
  const [selectedRole, setSelectedRole] = useState<RoleType>("instructor");
  const [error, setError] = useState<string | null>(null);

  const matchedUser = users.find(
    (u) =>
      u.isActive &&
      (u.username.toLowerCase() === identifier.trim().toLowerCase() ||
        u.tcNo === identifier.trim())
  );

  const effectiveRoles: RoleType[] = matchedUser ? matchedUser.roles : [];
  const resolvedRole: RoleType =
    matchedUser && effectiveRoles.includes(selectedRole)
      ? selectedRole
      : matchedUser?.defaultRole ?? "instructor";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError("Lütfen kullanıcı adı / T.C. Kimlik No ve şifre alanlarını doldurun.");
      return;
    }

    if (!matchedUser) {
      setError("Kullanıcı adı veya T.C. Kimlik No sistemde bulunamadı ya da hesap pasif.");
      return;
    }

    if (matchedUser.password !== password) {
      setError("Girdiğiniz şifre hatalı. Demo hesaplar için şifre: Aru2026!");
      return;
    }

    onLogin(matchedUser.id, resolvedRole);
  };

  const handleQuickFill = (user: UserAccount, role?: RoleType) => {
    setIdentifier(user.username);
    setPassword(user.password);
    setSelectedRole(role ?? user.defaultRole);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-aru-navy-dark via-aru-navy to-[#12386B] text-white flex flex-col justify-between p-4 sm:p-8">
      {/* Üst Kurumsal Şerit */}
      <header className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3.5">
          <AruCrest size={48} />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-300">
              T.C. Ardahan Üniversitesi
            </p>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              ARÜ-AKAD · Akademik Kazanım ve Değerlendirme Platformu
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs text-sky-100 backdrop-blur-sm border border-white/15">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span>{storageLabel}</span>
        </div>
      </header>

      {/* Ana Giriş Alanı */}
      <main className="max-w-6xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Sol Tanıtım & Özgün Değer Önerisi */}
        <section className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-aru-gold/20 border border-aru-gold/40 px-3.5 py-1 text-xs font-semibold text-amber-200">
            <Sparkles className="w-3.5 h-3.5" />
            Bologna & Akreditasyon Odaklı Akademik Analitik
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight">
            Ders ve Program Öğrenme Çıktılarında{" "}
            <span className="text-sky-300">Veriye Dayalı Kalite Güvencesi</span>
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-xl">
            DÖÇ ve PÖÇ matrislerini Bloom Taksonomisi (1–6) ile eşleştirin; granüler
            öğrenci notları veya özet soru başarıları üzerinden dönem bazlı başarı
            eşiklerini izleyin ve yapay zeka destekli pedagojik öneriler üretin.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-sky-300 font-semibold text-sm mb-1">
                <BadgeCheck className="w-4 h-4" />
                Çoklu Rol & Yetki Geçişi
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Öğretim Elemanı, Bölüm Başkanı, Dekan Yardımcısı ve Dekan rolleri
                arasında tek tıkla aktif yetki değişimi.
              </p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm mb-1">
                <Building2 className="w-4 h-4" />
                Dönem İzolasyonlu Mimari
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                2025-2026 Bahar, 2026-2027 Güz ve Bahar verileri birbirini etkilemeden
                bağımsız arşivlenir.
              </p>
            </div>
          </div>

          {/* Hızlı Demo Hesap Kartları */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
                Hızlı Test İçin Örnek Akademik Hesaplar (Şifre: Aru2026!)
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {users.filter((u) => u.isActive).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleQuickFill(u)}
                  className={`text-left rounded-xl border p-2.5 transition-all ${
                    matchedUser?.id === u.id
                      ? "bg-sky-500/20 border-sky-400 shadow-sm"
                      : "bg-white/5 border-white/10 hover:bg-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">
                      {u.title} {u.fullName}
                    </span>
                    <span className="font-mono text-[10px] text-sky-200">
                      {u.username}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <span
                        key={r}
                        className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200"
                      >
                        {ROLE_META[r].shortLabel}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Sağ Giriş Formu */}
        <section className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-white text-slate-900 shadow-2xl p-6 sm:p-8 space-y-5 border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-xl font-bold text-aru-navy">Sisteme Giriş</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kurumsal kullanıcı adınız veya 11 haneli T.C. Kimlik Numaranız ile oturum açın.
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-aru-navy/5 text-aru-navy flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-identifier"
                className="block text-xs font-semibold text-slate-700"
              >
                Kullanıcı Adı veya T.C. Kimlik No
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="ör. ahmet.yilmaz veya 12345678901"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-aru-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-aru-blue/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Şifre
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-aru-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-aru-blue/20"
                />
              </div>
            </div>

            {/* Kullanıcının birden fazla yetkisi varsa aktif rol seçimi */}
            <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-aru-blue" />
                  Aktif Oturum Rolü
                </span>
                {matchedUser && (
                  <span className="text-[11px] font-medium text-emerald-700">
                    {matchedUser.title} {matchedUser.fullName}
                  </span>
                )}
              </div>

              {matchedUser ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {matchedUser.roles.map((role) => {
                    const active = resolvedRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setSelectedRole(role)}
                        className={`rounded-lg border px-3 py-2 text-left transition-all ${
                          active
                            ? "border-aru-blue bg-blue-50/80 ring-2 ring-aru-blue/20"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="text-xs font-bold text-aru-navy">
                          {ROLE_META[role].shortLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">
                          {ROLE_META[role].scopeText}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Geçerli bir kullanıcı adı veya T.C. Kimlik No girdiğinizde atanmış
                  rolleriniz burada listelenir.
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-aru-navy hover:bg-aru-navy-light text-white font-semibold py-3 px-4 text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <span>ARÜ-AKAD Çalışma Alanına Gir</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-slate-400">
        <span>© 2026 Ardahan Üniversitesi · Kalite Koordinatörlüğü & Bilgi İşlem</span>
        <span>ARÜ-AKAD v1.0 · Bologna / TYYÇ Uyumlu</span>
      </footer>
    </div>
  );
}
