/**
 * 入力の方式（Persistent Input Surface）の製品の入口を出してよい platform の正本。
 *
 * LOCAL-WINDOW-RETIRE1（2026-11）で Local Window と作者 Pilot を撤去した後も、この方針は
 * `electron/inputStrategyGate.ts` が使う共有の部品として残す（名前は Local Window 時代のまま。
 * 付け替えは別のスライス）。
 */

/**
 * LOCAL-WINDOW-LINUX-OPTIN1: runtime で製品の入口を出してよい platform。
 * 公式サポート対象ではない。support tier は
 * {@link resolveInputPlatformPolicy} が正本。
 */
export const INPUT_SURFACE_AVAILABLE_PLATFORMS = [
  "darwin",
  "win32",
  "linux",
] as const;

export type InputPlatformSupportTier = "supported" | "unsupported";

export type InputPlatformPolicyReason =
  | "available-supported-darwin"
  | "available-supported-win32"
  | "available-unsupported-linux"
  | "unavailable";

export type InputPlatformPolicy = {
  /** runtime capability。公式サポートではない。 */
  available: boolean;
  /** 公式サポート対象か。Linux は available でも unsupported。 */
  supportTier: InputPlatformSupportTier;
  reason: InputPlatformPolicyReason;
};

/**
 * 製品の入口の platform policy。main の `process.platform` だけを入力にする。
 *
 * `available` は設定 / toolbar を出してよいか（runtime capability）。
 * `supportTier` は公式サポート対象か。Linux を supported とは呼ばない。
 */
export function resolveInputPlatformPolicy(
  platform: string,
): InputPlatformPolicy {
  if (platform === "darwin") {
    return {
      available: true,
      supportTier: "supported",
      reason: "available-supported-darwin",
    };
  }
  if (platform === "win32") {
    return {
      available: true,
      supportTier: "supported",
      reason: "available-supported-win32",
    };
  }
  if (platform === "linux") {
    return {
      available: true,
      supportTier: "unsupported",
      reason: "available-unsupported-linux",
    };
  }
  return {
    available: false,
    supportTier: "unsupported",
    reason: "unavailable",
  };
}
