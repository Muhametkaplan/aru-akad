import React from "react";

interface AruCrestProps {
  size?: number;
  className?: string;
}

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Ardahan Üniversitesi resmi logosunu tüm ekranlarda ve @media print raporlarda
 * yüksek netlikle gösteren marka bileşeni.
 */
export function AruCrest({ size = 40, className = "" }: AruCrestProps) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-full bg-white p-0.5 shadow-sm ring-1 ring-slate-200/80 flex items-center justify-center overflow-hidden ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${basePath}/images/aru-logo.png`}
        alt="Ardahan Üniversitesi Resmi Logosu"
        width={size}
        height={size}
        className="w-full h-full object-contain rounded-full"
      />
    </div>
  );
}
