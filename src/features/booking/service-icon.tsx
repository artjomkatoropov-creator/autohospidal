import {
  BatteryChargingIcon,
  CarFrontIcon,
  CarIcon,
  CrosshairIcon,
  Disc3Icon,
  DropletIcon,
  FlameIcon,
  GaugeIcon,
  MonitorCogIcon,
  PlugZapIcon,
  ScanSearchIcon,
  SnowflakeIcon,
  TruckIcon,
  WarehouseIcon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react'
import { createElement } from 'react'

// Picked by the (Estonian) catalog name; first match wins, so the more
// specific words come first ("rehvide hoiustamine" is storage, not a tire change).
const BY_NAME: [string, LucideIcon][] = [
  ['hoiust', WarehouseIcon],
  ['käivitus', PlugZapIcon],
  ['puksiir', TruckIcon],
  ['asendusauto', CarIcon],
  ['ostueelne', CarFrontIcon],
  ['veermik', ScanSearchIcon],
  ['diagnost', MonitorCogIcon],
  ['reguleeri', CrosshairIcon],
  ['service', GaugeIcon],
  ['õli', DropletIcon],
  ['aku', BatteryChargingIcon],
  ['kliima', SnowflakeIcon],
  ['rehv', Disc3Icon],
  ['keevit', FlameIcon],
  ['elektri', ZapIcon],
  ['lukksep', WrenchIcon],
]

/** Picture for a service tile, chosen from its name. */
export function ServiceIcon({ name, ...props }: { name: string } & LucideProps) {
  const n = name.toLowerCase()
  const icon = BY_NAME.find(([word]) => n.includes(word))?.[1] ?? WrenchIcon
  return createElement(icon, props)
}
