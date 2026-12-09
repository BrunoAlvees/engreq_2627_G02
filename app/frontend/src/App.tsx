import { useEffect, useState } from 'react'
import Accounts from './accounts/Accounts.tsx'
import Kpis from './kpis/Kpis.tsx'
import Admin from './admin/Admin.tsx'
import Catalogue from './catalogue/Catalogue.tsx'
import { useT } from './i18n/language.ts'
import LanguageSwitch from './i18n/LanguageSwitch.tsx'
import PeriodOffer from './periodOffers/PeriodOffer.tsx'
import { farmsWith, type Me, sessionApi } from './session/api.ts'
import Login from './session/Login.tsx'
import { messages } from './session/messages.ts'
import { SessionContext } from './session/SessionContext.ts'
import SubscriptionPeriods from './subscriptionPeriods/SubscriptionPeriods.tsx'
import { AppShell, Card, PageHeader } from './ui'
import { ShellSession } from './ui/shellSession.ts'

// Task T6: nothing is shown before sign-in. Then the address picks the screen, if the person's roles allow it:
// /admin → FAIR administrator (AMAPs and farms), /periods → US2, /accounts → US5 and /kpis → US7 (AMAP Manager), /offer → US3 (a
// farm's people with OFFER), / → US1 (a farm's people with CATALOGUE). Otherwise the person's first screen.
type Screen = 'admin' | 'periods' | 'accounts' | 'kpis' | 'offer' | 'catalogue' | 'coproducer'

function screensOf(me: Me): Screen[] {
  const screens: Screen[] = []
  if (me.fairAdministrator) screens.push('admin')
  if (me.managedAmaps.length > 0) screens.push('periods', 'accounts', 'kpis')
  if (farmsWith(me, 'CATALOGUE').length > 0) screens.push('catalogue')
  if (farmsWith(me, 'OFFER').length > 0) screens.push('offer')
  if (me.coProducerOf.length > 0) screens.push('coproducer')
  return screens
}

const PATHS: Record<Screen, string> = { admin: '/admin', periods: '/periods', accounts: '/accounts', kpis: '/kpis', offer: '/offer', catalogue: '/', coproducer: '/coproducer' }
const requested = (path: string): Screen =>
  path.startsWith('/admin') ? 'admin' : path.startsWith('/periods') ? 'periods' : path.startsWith('/accounts') ? 'accounts' : path.startsWith('/kpis') ? 'kpis' : path.startsWith('/offer') ? 'offer' : path.startsWith('/coproducer') ? 'coproducer' : 'catalogue'

function App() {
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
  const allowed = screensOf(me)
  const wanted = requested(window.location.pathname)
  const screen = allowed.includes(wanted) ? wanted : allowed[0]
  if (screen && screen !== wanted) window.history.replaceState(null, '', PATHS[screen])

  return (
    <SessionContext.Provider value={me}>
      <ShellSession.Provider value={{ signOut }}>
        {screen === 'admin' && <Admin />}
        {screen === 'periods' && <SubscriptionPeriods />}
        {screen === 'accounts' && <Accounts />}
        {screen === 'kpis' && <Kpis />}
        {screen === 'offer' && <PeriodOffer />}
        {screen === 'catalogue' && <Catalogue />}
        {(screen === 'coproducer' || !screen) && <CoProducerHome me={me} />}
      </ShellSession.Provider>
    </SessionContext.Provider>
  )
}

// Until US4 is built, a co-producer (or a person with no role yet) only sees where they belong.
function CoProducerHome(props: { me: Me }) {
  const t = useT(messages)
  const amaps = props.me.coProducerOf.map((a) => a.name).join(', ')
  return (
    <AppShell role="coproducer" active="my-subscriptions" user={{ name: props.me.person.name, detail: amaps || '—' }}>
      <PageHeader eyebrow={t('coProducerArea')} title={amaps ? t('coProducerTitle') : t('noRoleTitle')} actions={<LanguageSwitch />} />
      <Card>
        <p>{amaps ? t('coProducerText', { amaps }) : t('noRoleText')}</p>
      </Card>
    </AppShell>
  )
}

export default App
