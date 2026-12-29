import { describe, expect, it } from 'vitest'
import { requestStatus } from './requestStatus.ts'

const braga = { id: 'braga', name: 'AMAP Braga' }

describe('T7: status of my joining request', () => {
  it('stays approved while the person is a co-producer of that AMAP', () => {
    expect(requestStatus({ status: 'APPROVED', amap: braga }, [braga])).toBe('APPROVED')
  })
  it('reads as left once the person is no longer a co-producer of that AMAP', () => {
    expect(requestStatus({ status: 'APPROVED', amap: braga }, [{ id: 'porto' }])).toBe('LEFT')
  })
  it('keeps pending and rejected requests as they are', () => {
    expect(requestStatus({ status: 'PENDING', amap: braga }, [])).toBe('PENDING')
    expect(requestStatus({ status: 'REJECTED', amap: braga }, [])).toBe('REJECTED')
  })
})
