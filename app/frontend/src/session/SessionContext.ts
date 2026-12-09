import { createContext, useContext } from 'react'
import type { Me } from './api.ts'

// Who is signed in (task T6), for the screens to show only that person's farms and AMAPs.
// Every screen is rendered inside App after sign-in, so `me` is always there.
export const SessionContext = createContext<Me | undefined>(undefined)

export function useSession(): Me {
  const me = useContext(SessionContext)
  if (!me) throw new Error('useSession outside a signed-in page')
  return me
}
