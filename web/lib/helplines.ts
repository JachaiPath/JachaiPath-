/**
 * Help numbers shown on every worker page. Mirrors data/rules/complaint_channels.json (a unit test
 * fails if they drift). Only numbers that are in the project data appear: the BMET phone line and the
 * Protibadi helpline are not in the data yet and are listed in docs/FRONTEND_GAPS.md, never guessed.
 */
export interface Helpline {
  key: string
  tel: string
  verified: boolean
}

export const HELPLINES: Helpline[] = [{ key: "CH-HOTLINE", tel: "16135", verified: false }]
