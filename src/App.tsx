import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router/dom'

import { AuthProvider } from '@/features/auth/auth-provider'
import { queryClient } from '@/lib/query-client'
import { supabaseConfigError } from '@/lib/supabase'
import { ConfigErrorPage } from '@/pages/config-error-page'
import { router } from '@/routes/router'

export default function App() {
  if (supabaseConfigError) return <ConfigErrorPage problem={supabaseConfigError} />

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  )
}
