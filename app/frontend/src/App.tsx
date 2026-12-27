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
import FarmAmaps from './farm/FarmAmaps.tsx'
import FarmPeople from './farm/FarmPeople.tsx'
import Join from './members/Join.tsx'
import Members from './members/Members.tsx'
import Notifications from './notifications/Notifications.tsx'
import { type Me, sessionApi } from './session/api.ts'
import { amapsOf, lastUsedAmapId, rememberAmap } from './session/currentAmap.ts'
import { PATHS, whatToShow } from './session/screens.ts'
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

  return (
    <SessionContext.Provider value={inUse}>
      <ShellSession.Provider value={{ signOut, amap: current && { current, options, change: changeAmap } }}>
        {screen === 'admin' && <Admin />}
        {screen === 'periods' && <SubscriptionPeriods />}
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
