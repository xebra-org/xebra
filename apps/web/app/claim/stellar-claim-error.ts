import { t } from "../../lib/i18n";
import { type UserError, describeError } from "../../lib/user-error";

/**
 * A failed Stellar finish, written the site's way (`lib/user-error.ts`) but for a claim: the
 * person is not sending their own USDC, so "send again" and "your USDC hasn't moved" would mislead.
 * The burned USDC waits for whoever finishes it, which is said instead, except when the mint may
 * already have gone out.
 */
export function stellarFinishError(err: unknown, wallet?: string): UserError {
  const e = describeError(err, { wallet, chain: "Stellar", feeToken: "XLM" });
  const stillWaiting = t("stellarFinish.stillWaiting");
  if (e.funds === "uncertain") return e;
  if (e.tone === "info") {
    return {
      ...e,
      body: `${e.body} ${stillWaiting}`,
      steps: [t("stellarFinish.step")],
      funds: null,
    };
  }
  return {
    ...e,
    title: e.title === t("userError.default.title") ? t("stellarFinish.title") : e.title,
    body: `${e.body} ${stillWaiting}`,
    steps: e.steps.map((s) => (s === t("userError.sendAgain") ? t("userError.tryAgain") : s)),
    funds: null,
  };
}
