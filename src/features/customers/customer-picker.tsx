import { SearchIcon, UserPlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { LicensePlate } from '@/components/license-plate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { useCustomers } from './use-customers'

/** Search a customer by name, phone or plate and pick one. */
export function CustomerPicker({ onPick }: { onPick: (id: string) => void }) {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSearch(input), 300)
    return () => clearTimeout(timer)
  }, [input])
  const customers = useCustomers(search)

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('orders.searchCustomer')}
          className="pl-9"
          autoComplete="off"
          aria-label={t('orders.searchCustomer')}
        />
      </div>
      {search && (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
          {customers.data?.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onPick(c.id)}
                className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="font-medium">{c.name}</span>
                {c.phone && <span className="text-muted-foreground">{c.phone}</span>}
                {c.vehicles.map((v) => (
                  <LicensePlate key={v.id} plate={v.plate} />
                ))}
              </button>
            </li>
          ))}
          {customers.data?.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted-foreground">{t('customers.noResults')}</li>
          )}
        </ul>
      )}
      <Button asChild variant="outline" size="sm" className="self-start">
        <Link to="/customers/new">
          <UserPlusIcon />
          {t('orders.newCustomer')}
        </Link>
      </Button>
    </div>
  )
}
