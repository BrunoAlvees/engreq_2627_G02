import Accounts from './accounts/Accounts.tsx'
import Catalogue from './catalogue/Catalogue.tsx'
import SubscriptionPeriods from './subscriptionPeriods/SubscriptionPeriods.tsx'

// Each user story adds its own screens. Until authentication exists (task T6), the address picks the screen:
// /periods → US2, the AMAP Manager's subscription periods; /accounts → US5, the AMAP Manager's accounts and
// payments; any other path → US1, the producer's catalogue.
function App() {
  const path = window.location.pathname
  if (path.startsWith('/periods')) return <SubscriptionPeriods />
  if (path.startsWith('/accounts')) return <Accounts />
  return <Catalogue />
}

export default App
