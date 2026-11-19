import about from "./about"
import check from "./check"
import coach from "./coach"
import passport from "./passport"
import staff from "./staff"

/**
 * Strings for each area, both languages side by side. Server code picks the
 * current language with getSection(); only that language reaches the browser.
 */
export const sections = { about, check, coach, passport, staff }
export type SectionName = keyof typeof sections
export type SectionDict<K extends SectionName> = (typeof sections)[K]["bn"]
