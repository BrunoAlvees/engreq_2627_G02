import { useEffect, useState } from 'react'
import Accounts from './accounts/Accounts.tsx'
import Kpis from './kpis/Kpis.tsx'
import Payments from './payments/Payments.tsx'
import Admin from './admin/Admin.tsx'
import BasketCompositions from './basketCompositions/BasketCompositions.tsx'
import Catalogue from './catalogue/Catalogue.tsx'
import Deliveries from './deliveries/Deliveries.tsx'
import PeriodOffer from './periodOffers/PeriodOffer.tsx'
import Subscriptions from './subscriptions/Subscriptions.tsx'
import Farms from './subscriptionPeriods/Farms.tsx'
import FarmAmaps from './farm/FarmAmaps.tsx'
import FarmPeople from './farm/FarmPeople.tsx'
import Home from './home/Home.tsx'
import Join from './members/Join.tsx'
import Members from './members/Members.tsx'
import Notifications from './notifications/Notifications.tsx'
import { type Me, sessionApi } from './session/api.ts'
import { amapsOf, lastUsedAmapId, rememberAmap } from './session/currentAmap.ts'
import { PATHS, requested, screensOf, whatToShow } from './session/screens.ts'
import Login, { PasswordReset } from './session/Login.tsx'
import { SessionContext } from './session/SessionContext.ts'
import SubscriptionPeriods from './subscriptionPeriods/SubscriptionPeriods.tsx'
import { ShellSession } from './ui/shellSession.ts'
import { isVisitorPath } from './visitors/links.ts'
import VisitorOffers from './visitors/VisitorOffers.tsx'

// Task T6: nothing is shown before sign-in. Then the address picks the screen (session/screens.ts).
// Task T7: /password-reset?token=… works before sign-in (AC9).
// T8: /notifications for every signed-in person.
// US10: /amaps (the active AMAPs and their offer) is public: anyone sees it, signed in or not.
function App() {
  if (window.location.pathname.startsWith('/password-reset')) {
    return <PasswordReset />
  }
  if (isVisitorPath(window.location.pathname)) {
    return <VisitorOffers />
  }
  return <SignedInApp />
}

function SignedInApp() {
  // undefined: still asking the API; null: not signed in.
  const [me, setMe] = useState<Me | null>()

  useEffect(() => {
    sessionApi.me().then(setMe, () => setMe(null))
  }, [])

  if (me === undefined) return null
  if (me === null) return <Login onSignedIn={setMe} />

  const signOut = () => {
    sessionApi.signOut().finally(() => window.location.assign('/'))
  }
  // AC6: the AMAP in use (the last one chosen in this browser, or the one a link names with ?amap=); changing it
  // reloads the screen with that AMAP's data.
  const options = amapsOf(me)
  const { amap: current, me: inUse, screen, wanted } = whatToShow(me, window.location.pathname, window.location.search, lastUsedAmapId())
  if (current) rememberAmap(current.id)
  const changeAmap = (id: string) => {
    rememberAmap(id)
    window.location.assign(window.location.pathname)
  }
  if (screen !== wanted) window.history.replaceState(null, '', PATHS[screen])
  // The menu has every role the person has in the AMAP in use, and their farm's.
  const allowed = screensOf(inUse)
  const menu = {
    roles: [
      ...(inUse.managedAmaps.length > 0 ? (['manager'] as const) : []),
      ...(inUse.farms.length > 0 ? (['producer'] as const) : []),
      ...(inUse.coProducerOf.length > 0 || (inUse.formerCoProducerOf?.length ?? 0) > 0 ? (['coproducer'] as const) : []),
      ...(inUse.fairAdministrator ? (['admin'] as const) : []),
    ],
    canOpen: (path: string) => allowed.includes(requested(path)),
  }

  return (
    <SessionContext.Provider value={inUse}>
      <ShellSession.Provider value={{ signOut, menu, amap: current && { current, options, change: changeAmap } }}>
        {screen === 'home' && <Home />}
        {screen === 'admin' && <Admin />}
        {screen === 'periods' && <SubscriptionPeriods />}
        {screen === 'farms' && <Farms />}
        {screen === 'payments' && <Payments />}
        {screen === 'accounts' && <Accounts />}
        {screen === 'kpis' && <Kpis />}
        {screen === 'offer' && <PeriodOffer />}
        {screen === 'compositions' && <BasketCompositions />}
        {screen === 'deliveries' && <Deliveries />}
        {screen === 'farmAmaps' && <FarmAmaps />}
        {screen === 'farmPeople' && <FarmPeople />}
        {screen === 'catalogue' && <Catalogue />}
        {screen === 'members' && <Members />}
        {screen === 'coproducer' && <Subscriptions />}
        {screen === 'join' && <Join memberOf={me.coProducerOf} />}
        {screen === 'notifications' && <Notifications />}
      </ShellSession.Provider>
    </SessionContext.Provider>
  )
}

export default App
