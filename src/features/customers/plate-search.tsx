import { SearchIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'

import { findCustomerIdByPlate } from './use-customers'

/**
 * Type a plate → opens the car owner's card at once.
 * No exact match → opens the customer list filtered by what was typed.
 */
export function PlateSearch() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [plate, setPlate] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const value = plate.trim()
    if (!value) return
    setBusy(true)
    try {
      const customerId = await findCustomerIdByPlate(value)
      void navigate(customerId ? `/customers/${customerId}` : `/customers?q=${encodeURIComponent(value)}`)
    } catch {
      void navigate(`/customers?q=${encodeURIComponent(value)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2" role="search">
      <label htmlFor="plate-search" className="text-sm font-medium">
        {t('dashboard.plateSearch')}
      </label>
      <div className="flex gap-2">
        <div className="flex flex-1 items-stretch overflow-hidden rounded-md border-2 border-foreground/80 bg-white focus-within:ring-2 focus-within:ring-ring/50">
          <span className="flex w-6 items-end justify-center bg-[#003399] pb-1 text-[8px] font-bold text-white">EST</span>
          <Input
            id="plate-search"
            value={plate}
            onChange={(e) => setPlate(e.target.value.toUpperCase())}
            placeholder={t('dashboard.plateSearchPlaceholder')}
            autoComplete="off"
            autoCapitalize="characters"
            className="h-11 rounded-none border-0 font-mono text-lg tracking-widest shadow-none focus-visible:ring-0"
          />
        </div>
        <Button type="submit" className="h-12" disabled={busy}>
          {busy ? <Spinner /> : <SearchIcon />}
          <span className="hidden sm:inline">{t('dashboard.plateSearchButton')}</span>
        </Button>
      </div>
    </form>
  )
}
