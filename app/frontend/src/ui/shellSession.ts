import { createContext } from 'react'

// Set by App after sign-in (task T6): AppShell shows a "Sair" / "Sign out" button when it is there.
// The /ui style guide has none, so it shows no button.
export const ShellSession = createContext<{ signOut: () => void } | undefined>(undefined)
