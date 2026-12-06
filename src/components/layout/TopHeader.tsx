"use client";

import React from "react";
import {
  Calendar,
  Database,
  LogOut,
  RotateCcw,
  Shield,
  UserCircle2,
} from "lucide-react";
import { AruCrest } from "@/components/shared/AruBrand";
import { ROLE_META } from "@/lib/constants";
import type {
  AcademicTerm,
  Faculty,
  Department,
  RoleType,
  UserAccount,
} from "@/types/domain";

interface TopHeaderProps {
  user: UserAccount;
  activeRole: RoleType;
  onSwitchRole: (role: RoleType) => void;
  terms: AcademicTerm[];
  selectedTermId: string;
  onChangeTerm: (termId: string) => void;
  faculty?: Faculty;
  department?: Department;
  storageLabel: string;
  onResetSeed: () => void;
  onLogout: () => void;
}

export function TopHeader({
  user,
  activeRole,
  onSwitchRole,
  terms,
  selectedTermId,
  onChangeTerm,
  faculty,
  department,
  storageLabel,
  onResetSeed,
  onLogout,
}: TopHeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md shadow-sm">
      {/* Üst Kurumsal Lacivert Şerit */}
      <div className="bg-aru-navy text-white px-4 sm:px-6 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold tracking-wider uppercase text-sky-300">
            Ardahan Üniversitesi
          </span>
          <span className="text-white/30">|</span>
          <span className="text-slate-200 truncate">
            {faculty?.name ?? "Üniversite Geneli"}
            {department ? ` · ${department.name}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-sky-200">
            <Database className="w-3 h-3" />
            {storageLabel}
          </span>
          <button
            type="button"
            onClick={onResetSeed}
            title="Örnek verileri sıfırla"
            className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Demo Verisini Sıfırla</span>
          </button>
        </div>
      </div>

      {/* Ana Başlık ve Kontroller */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AruCrest size={40} />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-aru-navy tracking-tight">
                ARÜ-AKAD
              </h1>
              <span className="hidden md:inline-flex items-center rounded-md bg-aru-navy/5 px-2 py-0.5 text-[11px] font-semibold text-aru-navy">
                Akademik Kazanım ve Değerlendirme Platformu
              </span>
            </div>
            <p className="text-xs text-slate-500">
              DÖÇ / PÖÇ · Bloom (1–6) · Yapay Zeka Destekli Başarı İzleme
            </p>
          </div>
        </div>

        {/* Sağ Kontroller: Dönem, Aktif Rol Seçimi, Kullanıcı & Çıkış */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Dönem Seçici */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <Calendar className="w-4 h-4 text-aru-blue shrink-0" />
            <label htmlFor="global-term-select" className="sr-only">
              Akademik Dönem
            </label>
            <select
              id="global-term-select"
              value={selectedTermId}
              onChange={(e) => onChangeTerm(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
            >
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} {t.isActive ? "(Aktif)" : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Aktif Rol Değiştirici (Birden fazla rolü olan kullanıcılar için vurgulu) */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <Shield className="w-4 h-4 text-aru-gold shrink-0" />
            {user.roles.length > 1 ? (
              <select
                aria-label="Aktif Rol Seçimi"
                value={activeRole}
                onChange={(e) => onSwitchRole(e.target.value as RoleType)}
                className="bg-transparent text-xs font-bold text-aru-navy focus:outline-none cursor-pointer"
              >
                {user.roles.map((r) => (
                  <option key={r} value={r}>
                    Rol: {ROLE_META[r].shortLabel}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-bold text-aru-navy">
                {ROLE_META[activeRole].shortLabel}
              </span>
            )}
          </div>

          {/* Kullanıcı Bilgisi */}
          <div className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
            <UserCircle2 className="w-4 h-4 text-slate-500" />
            <div className="leading-tight">
              <div className="text-xs font-bold text-slate-800">
                {user.title} {user.fullName}
              </div>
              <div className="text-[10px] text-slate-500">{user.email}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Çıkış</span>
          </button>
        </div>
      </div>
    </header>
  );
}
