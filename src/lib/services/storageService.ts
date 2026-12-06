import { INITIAL_SEED_STATE } from "../seedData";
import type { AruOdmStoreState } from "../../types/domain";

const STORAGE_KEY = "aru_odm_store_v1";

export type StorageBackendKind = "localStorage" | "supabase" | "rest";

export interface StorageBackendInfo {
  kind: StorageBackendKind;
  label: string;
  configured: boolean;
}

export function getStorageBackendInfo(): StorageBackendInfo {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL;

  if (supabaseUrl && supabaseKey) {
    return {
      kind: "supabase",
      label: "Supabase Bulut Veritabanı",
      configured: true,
    };
  }
  if (apiBase) {
    return {
      kind: "rest",
      label: "Kurumsal REST API",
      configured: true,
    };
  }
  return {
    kind: "localStorage",
    label: "Yerel Depolama (ARÜ Demo Seed)",
    configured: false,
  };
}

export interface IDataService {
  loadState(): Promise<AruOdmStoreState>;
  saveState(state: AruOdmStoreState): Promise<void>;
  resetToSeed(): Promise<AruOdmStoreState>;
}

class LocalStorageDataService implements IDataService {
  async loadState(): Promise<AruOdmStoreState> {
    if (typeof window === "undefined") {
      return structuredClone(INITIAL_SEED_STATE);
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = structuredClone(INITIAL_SEED_STATE);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw) as AruOdmStoreState;
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.offerings)) {
        throw new Error("Bozuk yerel depo formatı");
      }
      return parsed;
    } catch {
      const seed = structuredClone(INITIAL_SEED_STATE);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
  }

  async saveState(state: AruOdmStoreState): Promise<void> {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  async resetToSeed(): Promise<AruOdmStoreState> {
    const seed = structuredClone(INITIAL_SEED_STATE);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    }
    return seed;
  }
}

/**
 * Ortam değişkenleri (NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY veya
 * NEXT_PUBLIC_API_BASE_URL) tanımlıysa uzak REST/Supabase tablosu (`aru_odm_snapshots`)
 * ile senkronize çalışır; ağ veya tablo erişim hatası durumunda yerel depolamaya düşer.
 */
class RemoteHybridDataService implements IDataService {
  private localFallback = new LocalStorageDataService();

  async loadState(): Promise<AruOdmStoreState> {
    const info = getStorageBackendInfo();
    try {
      if (info.kind === "supabase") {
        const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/aru_odm_snapshots?id=eq.main&select=payload`;
        const res = await fetch(url, {
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
            Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""}`,
          },
        });
        if (res.ok) {
          const rows = (await res.json()) as { payload?: AruOdmStoreState }[];
          if (rows[0]?.payload) {
            await this.localFallback.saveState(rows[0].payload);
            return rows[0].payload;
          }
        }
      } else if (info.kind === "rest") {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/odm/state`);
        if (res.ok) {
          const data = (await res.json()) as AruOdmStoreState;
          if (data && Array.isArray(data.offerings)) {
            await this.localFallback.saveState(data);
            return data;
          }
        }
      }
    } catch {
      // Ağ hatasında yerel kopyadan kesintisiz devam et
    }
    return this.localFallback.loadState();
  }

  async saveState(state: AruOdmStoreState): Promise<void> {
    await this.localFallback.saveState(state);
    const info = getStorageBackendInfo();
    try {
      if (info.kind === "supabase") {
        const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/aru_odm_snapshots`;
        await fetch(url, {
          method: "POST",
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
            Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""}`,
            "Content-Type": "application/json",
            Prefer: "resolution=merge-duplicates",
          },
          body: JSON.stringify({ id: "main", payload: state }),
        });
      } else if (info.kind === "rest") {
        await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/odm/state`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(state),
        });
      }
    } catch {
      // Yerel önbellek güncel kalır
    }
  }

  async resetToSeed(): Promise<AruOdmStoreState> {
    const seed = await this.localFallback.resetToSeed();
    await this.saveState(seed);
    return seed;
  }
}

export function createDataService(): IDataService {
  const info = getStorageBackendInfo();
  if (info.configured) {
    return new RemoteHybridDataService();
  }
  return new LocalStorageDataService();
}
