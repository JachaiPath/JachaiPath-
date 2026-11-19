"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { SectionDict, SectionName } from "./sections"

const SectionContext = createContext<Partial<Record<SectionName, unknown>>>({})

/** Provides one area's strings (current language only) to its client components. */
export function SectionProvider<K extends SectionName>({
  name,
  dict,
  children,
}: {
  name: K
  dict: SectionDict<K>
  children: ReactNode
}) {
  const parent = useContext(SectionContext)
  return <SectionContext.Provider value={{ ...parent, [name]: dict }}>{children}</SectionContext.Provider>
}

export function useSection<K extends SectionName>(name: K): SectionDict<K> {
  const dict = useContext(SectionContext)[name]
  if (!dict) throw new Error(`useSection("${name}") used outside its <SectionProvider>`)
  return dict as SectionDict<K>
}
