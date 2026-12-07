import Catalogue from './catalogue/Catalogue.tsx'
import SubscriptionPeriods from './subscriptionPeriods/SubscriptionPeriods.tsx'

// Each user story adds its own screens. Until authentication exists (task T6), the address picks the screen:
// /periods → US2, the AMAP Manager's subscription periods; any other path → US1, the producer's catalogue.
function App() {
  return window.location.pathname.startsWith('/periods') ? <SubscriptionPeriods /> : <Catalogue />
}

export default App
