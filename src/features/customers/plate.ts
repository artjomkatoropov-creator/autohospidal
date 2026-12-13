/** "123 abc" / "123-ABC" → "123ABC" (same rule as the database trigger). */
export function normalizePlate(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase()
}

/** "123ABC" → "123 ABC" for display (standard Estonian plate). */
export function formatPlate(plate: string): string {
  const m = /^(\d+)([A-Z]+)$/.exec(plate)
  return m ? `${m[1]} ${m[2]}` : plate
}
