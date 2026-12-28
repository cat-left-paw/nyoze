/**
 * PIS-S10-ENTRY1a: 入力の方式の **正本**（pure）。
 *
 * mainだけが判定し、rendererへは同期IPC 1 channelで固定値を渡す。rendererだけでは偽装できない。
 * - `productStrategy`: 製品の入口が選ぶ方式。`input-surface`はPersistent Input Surface、
 *   `none`は製品の入口なし（利用できないplatform）。
 * - `forced`: 開発用の強制ON。設定によらずPISで動く。設定へ保存しない。
 *
 * これは「出してよいか」だけを決める。有効化はrendererのpureな決定関数
 * （`src/editor-core/features/inputPathDecision.ts`）が、この値と設定から決める。
 *
 * 開発用の強制ON（`NYOZE_INPUT_SURFACE=1`）は非packagedだけで効く。packagedでは無視する。
 * LOCAL-WINDOW-RETIRE1（2026-11）: Local Windowと作者Pilotを撤去した。旧`NYOZE_INPUT_STRATEGY` /
 * `NYOZE_LOCAL_IME_PILOT`は、非packagedでもどの判定にも使わない（mainが起動時に必ず消す）。
 * `productStrategy !== 'none'`は公式サポートを意味しない（Linuxは利用可能だがサポート対象外）。
 */
import { resolveInputPlatformPolicy } from "./inputPlatformPolicy";

/** rendererがpreload越しに読む同期channel。{@link InputStrategyCapability}だけを返す。 */
export const INPUT_STRATEGY_CHANNEL = "inputStrategy:get";
/** 開発用の強制ON（非packaged、exact `"1"`）。 */
export const INPUT_SURFACE_ENV = "NYOZE_INPUT_SURFACE";
/**
 * LOCAL-WINDOW-RETIRE1: 撤去した開発用の指定（旧Local Windowの製品の入口・作者Pilot）。
 * どの判定にも使わない。mainが起動時に必ず消し、rendererに見せない。
 */
export const RETIRED_INPUT_STRATEGY_ENVS = ["NYOZE_INPUT_STRATEGY", "NYOZE_LOCAL_IME_PILOT"] as const;
/** Legacy E2E launch option。どの判定にも使わない。mainが起動時に必ず落とす。 */
export const LOCAL_IME_EXPERIMENTAL_PREVIEW_TEST_CAPABILITY_ENV =
  "NYOZE_LOCAL_IME_EXPERIMENTAL_PREVIEW_TEST_CAPABILITY";

export type InputProductStrategy = "input-surface" | "none";
export type InputStrategyCapability = {
  productStrategy: InputProductStrategy;
  forced: boolean;
  /** PIS-DEFAULT-ON1: 起動時のprofileからmainだけが読む。 */
  startupClassicInputEnabled?: boolean;
};

export const INPUT_STRATEGY_NONE: InputStrategyCapability = Object.freeze({
  productStrategy: "none",
  forced: false,
});

export function resolveInputStrategyCapability(input: {
  /** `process.platform`。 */
  platform: string;
  /** `app.isPackaged`。 */
  isPackaged: boolean;
  /** `process.env[INPUT_SURFACE_ENV]`。 */
  forceFlagValue: string | undefined | null;
}): InputStrategyCapability {
  if (!resolveInputPlatformPolicy(input.platform).available) {
    return { productStrategy: "none", forced: false };
  }
  if (!input.isPackaged && input.forceFlagValue === "1") {
    return { productStrategy: "input-surface", forced: true };
  }
  return { productStrategy: "input-surface", forced: false };
}

/**
 * preload / rendererが受け取った値の形を確かめる。形が違えば安全側（製品の入口なし）。
 * LOCAL-WINDOW-RETIRE1: 旧`local-window`と旧`authorPilot: true`（作者Pilot）は受け取らない。
 */
export function normalizeInputStrategyCapability(value: unknown): InputStrategyCapability {
  if (!value || typeof value !== "object") return INPUT_STRATEGY_NONE;
  const v = value as Record<string, unknown>;
  const strategy = v.productStrategy;
  if (strategy !== "input-surface" && strategy !== "none") return INPUT_STRATEGY_NONE;
  if (typeof v.forced !== "boolean") return INPUT_STRATEGY_NONE;
  if (v.authorPilot === true) return INPUT_STRATEGY_NONE;
  // 矛盾する組は受け取らない（input-surface以外の強制ON）。
  if (v.forced && strategy !== "input-surface") return INPUT_STRATEGY_NONE;
  return { productStrategy: strategy, forced: v.forced, ...(typeof v.startupClassicInputEnabled === 'boolean' ? { startupClassicInputEnabled: v.startupClassicInputEnabled } : {}) };
}
