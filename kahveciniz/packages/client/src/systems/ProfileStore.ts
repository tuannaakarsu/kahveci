import { PLAYER_IDENTITY_DATA, findPlayerColor } from "@kahveciniz/shared";

const PROFILE_STORAGE_KEY = "kahveciniz_profile_v1";

export interface LocalPlayerProfile {
  name: string;
  color: string;
  initialized: boolean;
}

/**
 * N1e: Oyuncu adı ve önlük rengini cihazda (localStorage) hatırlar.
 * Sunucuda isimler yalnızca oda süresince RAM'de tutulur.
 */
class ProfileStore {
  private current: LocalPlayerProfile;

  constructor() {
    this.current = this.load();
  }

  public get(): LocalPlayerProfile {
    return { ...this.current };
  }

  public hasInitialized(): boolean {
    return this.current.initialized;
  }

  public save(patch: Partial<LocalPlayerProfile>): LocalPlayerProfile {
    const validColor = findPlayerColor(patch.color ?? this.current.color);
    this.current = {
      name: patch.name !== undefined ? patch.name : this.current.name,
      color: validColor ? validColor.hex : PLAYER_IDENTITY_DATA.colors[0]!.hex,
      initialized: patch.initialized ?? true,
    };
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Depolama erişilemezse bellekte tut
    }
    return this.get();
  }

  private load(): LocalPlayerProfile {
    const defaultHex = PLAYER_IDENTITY_DATA.colors[0]!.hex;
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) {
        return { name: "", color: defaultHex, initialized: false };
      }
      const parsed = JSON.parse(raw) as Partial<LocalPlayerProfile>;
      const color = findPlayerColor(parsed.color)?.hex ?? defaultHex;
      return {
        name: typeof parsed.name === "string" ? parsed.name : "",
        color,
        initialized: Boolean(parsed.initialized),
      };
    } catch {
      return { name: "", color: defaultHex, initialized: false };
    }
  }
}

export const profileStore = new ProfileStore();

