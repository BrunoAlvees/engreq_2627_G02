import type { JoiningRequestStatus } from './api.ts'

// T7 (AC5, AC7): an approved request of an AMAP the person is no longer a co-producer of reads as "left",
// not as "approved".
export function requestStatus(
  request: { status: JoiningRequestStatus; amap: { id: string } },
  memberOf: { id: string }[],
): JoiningRequestStatus | 'LEFT' {
  return request.status === 'APPROVED' && !memberOf.some((a) => a.id === request.amap.id) ? 'LEFT' : request.status
}
