import type { Iso2 } from "../core/types.ts";

/** The Gulf Cooperation Council's six states. Their citizens fall under a pension scheme the Gulf models do not work out. */
export const GCC_STATES = ["AE", "BH", "KW", "OM", "QA", "SA"] as const satisfies readonly Iso2[];

/** Whether any of a person's citizenships is a GCC state: the person's pension contribution is then not in the Gulf models' zero. */
export function holdsGccPassport(citizenships: readonly Iso2[] | undefined): boolean {
  return !!citizenships?.some((c) => (GCC_STATES as readonly string[]).includes(c));
}
