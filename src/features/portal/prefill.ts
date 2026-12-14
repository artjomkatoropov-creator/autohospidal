// Data a guest typed when booking, offered to the sign-up form of the same
// company. Kept in this browser tab only (sessionStorage), never in the URL.

export type SignupPrefill = { name: string; phone: string; email: string }

const key = (slug: string) => `portal-prefill:${slug}`

export function saveSignupPrefill(slug: string, p: SignupPrefill) {
  sessionStorage.setItem(key(slug), JSON.stringify(p))
}

export function clearSignupPrefill(slug: string) {
  sessionStorage.removeItem(key(slug))
}

export function readSignupPrefill(slug: string): SignupPrefill | null {
  const raw = sessionStorage.getItem(key(slug))
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as Partial<SignupPrefill>
    return { name: String(p.name ?? ''), phone: String(p.phone ?? ''), email: String(p.email ?? '') }
  } catch {
    return null
  }
}
