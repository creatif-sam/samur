// A connected app (Claude, ChatGPT) signs in with a token like the person's own, plus the app's id.
// Only to read the token; Supabase decides whether it is valid, and no one can edit a valid one.
export function readClaims(token: string): { exp: number; client_id?: string } | null {
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
    return typeof claims.exp === 'number' ? claims : null
  } catch {
    return null
  }
}

export const isConnectedApp = (token: string) => !!readClaims(token)?.client_id
