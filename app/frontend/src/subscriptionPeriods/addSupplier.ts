// Invites a farm to the AMAP (task T7, FR-08: it supplies only after accepting), with its contact email if the AMAP
// Manager typed one (proposal P6, US2).
// Order matters (Sprint 1 Review, finding F1): the farm is linked to the AMAP first, because the backend lets an
// AMAP Manager change a farm's contact email only once the farm is linked to that manager's AMAP (access/policy.ts).
export interface SupplierApi {
  setSupplier: (amapId: string, producerId: string, status: 'INVITED') => Promise<unknown>
  setProducerEmail: (producerId: string, email: string | null) => Promise<unknown>
}

export async function addSupplier(api: SupplierApi, amapId: string, producerId: string, contact: string | null) {
  await api.setSupplier(amapId, producerId, 'INVITED')
  if (contact !== null) await api.setProducerEmail(producerId, contact)
}
