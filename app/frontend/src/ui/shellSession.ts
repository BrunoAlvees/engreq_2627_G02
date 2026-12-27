import { createContext } from 'react'

// Set by App after sign-in (task T6): AppShell shows a "Sair" / "Sign out" button when it is there.
// The /ui style guide has none, so it shows no button.
// Task T7 (AC6): `amap` is the AMAP in use; with more than one, the menu lets the person change it.
export const ShellSession = createContext<
  | {
      signOut: () => void
      amap?: { current: { id: string; name: string }; options: { id: string; name: string }[]; change: (id: string) => void }
    }
  | undefined
>(undefined)
