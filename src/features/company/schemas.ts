import { z } from 'zod'

const optional = (max: number) =>
  z.string().trim().max(max, { error: 'validation.tooLong' })

export const onboardingSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .max(200, { error: 'validation.tooLong' }),
  fullName: z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .max(200, { error: 'validation.tooLong' }),
  // Same rules as the database checks (see companies migration).
  regCode: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[0-9]{8}$/.test(v), { error: 'validation.regCode' }),
  vatNumber: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/\s/g, ''))
    .refine((v) => v === '' || /^EE[0-9]{9}$/.test(v), { error: 'validation.vatNumber' }),
  phone: optional(30),
  email: z
    .string()
    .trim()
    .max(254, { error: 'validation.tooLong' })
    .refine((v) => v === '' || z.email().safeParse(v).success, { error: 'validation.email' }),
  address: optional(300),
})

export type OnboardingInput = z.input<typeof onboardingSchema>
export type OnboardingValues = z.output<typeof onboardingSchema>
