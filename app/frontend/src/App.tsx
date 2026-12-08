import Catalogue from './catalogue/Catalogue.tsx'
import PeriodOffer from './periodOffers/PeriodOffer.tsx'
import SubscriptionPeriods from './subscriptionPeriods/SubscriptionPeriods.tsx'

// Each user story adds its own screens. Until authentication exists (task T6), the address picks the screen:
// /periods → US2 (the AMAP Manager's subscription periods), /offer → US3 (the producer's offer for a period);
// any other path → US1, the producer's catalogue.
function App() {
  const path = window.location.pathname
  if (path.startsWith('/periods')) return <SubscriptionPeriods />
  if (path.startsWith('/offer')) return <PeriodOffer />
  return <Catalogue />
}

export default App
