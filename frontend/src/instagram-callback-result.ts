const requestIdPattern = /^[0-9a-f-]{1,64}$/i

export function getInstagramCallbackError(search: string): string | null {
  const params = new URLSearchParams(search)
  if (params.get('instagram') !== 'failed') return null

  if (params.get('reason') === 'access_denied') {
    return 'Instagram access was not approved. You can try again.'
  }

  const requestId = params.get('requestId')
  const reference = requestId && requestIdPattern.test(requestId) ? ` Reference: ${requestId}` : ''
  return `Instagram could not be connected. Please try again.${reference}`
}
