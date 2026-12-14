/** Same rule as staff passwords: 8+ characters, letters and digits. */
export function validPassword(p: string) {
  return p.length >= 8 && /[a-zA-Z]/.test(p) && /\d/.test(p)
}
