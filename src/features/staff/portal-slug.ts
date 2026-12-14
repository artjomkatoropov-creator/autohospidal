/** The company's customer cabinet link (/c/<slug>) from the environment, if set. */
export const PORTAL_SLUG = ((import.meta.env.VITE_PORTAL_SLUG as string | undefined) ?? '').trim() || null
