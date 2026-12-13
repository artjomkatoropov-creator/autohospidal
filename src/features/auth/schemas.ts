import { z } from 'zod'

// Messages are translation keys; forms translate them when displaying.
const email = z
  .string()
  .trim()
  .min(1, { error: 'validation.required' })
  .pipe(z.email({ error: 'validation.email' }))

// Must match the Supabase Auth settings (min 8, letters + digits).
const newPassword = z
  .string()
  .min(8, { error: 'validation.passwordMin' })
  .regex(/[a-zA-Z]/, { error: 'validation.passwordLettersDigits' })
  .regex(/[0-9]/, { error: 'validation.passwordLettersDigits' })

export const loginSchema = z.object({
  email,
  password: z.string().min(1, { error: 'validation.required' }),
})
export type LoginValues = z.infer<typeof loginSchema>

export const signupSchema = z
  .object({ email, password: newPassword, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    error: 'validation.passwordMismatch',
  })
export type SignupValues = z.infer<typeof signupSchema>

export const forgotPasswordSchema = z.object({ email })
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>

export const resetPasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    error: 'validation.passwordMismatch',
  })
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>
