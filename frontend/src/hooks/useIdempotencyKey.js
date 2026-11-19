import { useCallback, useRef } from 'react'
import { generateIdempotencyKey, payloadSignature } from '../utils/idempotency'

export function useIdempotencyKey() {
  const stateRef = useRef({ key: null, signature: null, retryable: false })

  const getKeyForPayload = useCallback((payload) => {
    const signature = payloadSignature(payload)
    const current = stateRef.current

    if (current.key !== null && current.signature === signature && current.retryable) {
      return current.key
    }

    const key = generateIdempotencyKey()
    stateRef.current = { key, signature, retryable: true }

    return key
  }, [])

  const reset = useCallback(() => {
    stateRef.current = { key: null, signature: null, retryable: false }
  }, [])

  return { getKeyForPayload, reset }
}
