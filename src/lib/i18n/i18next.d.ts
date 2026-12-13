// Makes t('some.key') type-checked: a typo in a key becomes a TypeScript error.
import 'i18next'

import type et from './locales/et.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: typeof et }
  }
}
