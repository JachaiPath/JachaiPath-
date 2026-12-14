// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { VerdictBadge } from "@/components/verdict/verdict-badge"
import { I18nProvider } from "@/lib/i18n/client"
import bn from "@/lib/i18n/dictionaries/bn"
import en from "@/lib/i18n/dictionaries/en"

afterEach(cleanup)

describe("<VerdictBadge>", () => {
  it("shows an icon and the label together, in the chosen language", () => {
    const { container } = render(
      <I18nProvider lang="en" dict={en}>
        <VerdictBadge state="could_not_verify" />
      </I18nProvider>
    )
    expect(screen.getByText("Could not verify")).toBeTruthy()
    const icon = container.querySelector("svg")
    expect(icon?.getAttribute("aria-hidden")).toBe("true")
  })
  it("renders Bangla labels", () => {
    render(
      <I18nProvider lang="bn" dict={bn}>
        <VerdictBadge state="high_risk" />
      </I18nProvider>
    )
    expect(screen.getByText(bn.verdict.high_risk.label)).toBeTruthy()
  })
})
