const activeRoomCodes = new Set<string>();

/**
 * 4 haneli benzersiz sayısal oda kodu (1000-9999) üretir.
 * Mobil ekran içi rakam tuş takımı ile doğrudan uyumludur.
 */
export function allocateRoomCode(): string {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!activeRoomCodes.has(code)) {
      activeRoomCodes.add(code);
      return code;
    }
  }
  const fallback = String(1000 + (Date.now() % 9000));
  activeRoomCodes.add(fallback);
  return fallback;
}

export function releaseRoomCode(code: string): void {
  activeRoomCodes.delete(code);
}

