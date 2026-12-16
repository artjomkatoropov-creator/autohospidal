# Autohospidal — CRM для автосервисов

## О проекте
Autohospidal — CRM для автосервиса **Autohospidal OÜ** (Тарту, https://autohospidal.ee).
Цель: продать приложение этой компании. Оно должно уметь всё, что есть на их сайте, но удобнее, плюс то, чего на сайте нет.
Разбор сайта, их прайс и данные компании: `docs/autohospidal-analysis.md`.
Архитектура остаётся мультиарендной (`company_id` + RLS): это уже сделано и позволяет держать отдельные тестовые компании.
Это отдельный эксперимент по сравнению Claude Code и Lovable. Существующие проекты не трогаем.

Владелец: один разработчик (не программист по образованию), работает с помощью AI. Поэтому:
- объясняй решения коротко и простым языком;
- делай небольшие шаги, после каждого шага проверяемый результат;
- перед крупными изменениями (схема БД, структура папок, новые зависимости) сначала предложи план и дождись подтверждения.

## Стек
- Frontend: React + Vite + TypeScript + Tailwind CSS
- UI-компоненты: shadcn/ui
- Backend/БД/Auth: Supabase (Postgres, Auth, RLS, Edge Functions)
- Запросы к данным: TanStack Query
- Формы и валидация: React Hook Form + Zod
- Код: GitHub, ветка `main` защищена, работа через feature-ветки
- Платежи (позже): Stripe. Автоматизация (позже): Make

## Язык
- Интерфейс: эстонский и русский (i18n с первого дня, строки не хардкодим), позже английский.
- Валюта EUR, даты в формате DD.MM.YYYY, часовой пояс Europe/Tallinn.
- НДС в Эстонии 24% (с 01.07.2025). Цены в прайсе Autohospidal указаны с НДС.
- Код, имена таблиц и переменных, коммиты: английский.

## Роли
- `owner` — владелец сервиса: всё, включая сотрудников и статистику выручки
- `admin` — администратор: клиенты, заказы, записи, каталог услуг
- `mechanic` — мастер: видит и ведёт назначенные ему заказы, видит свободные (ни на кого не назначенные, не выданные) и берёт их себе (`take_work_order`), отмечает «клиент приехал» / «не пришёл» (`start_work_order_from_appointment`, `set_appointment_attendance`); без финансовой статистики

## MVP (первая версия)
1. Авторизация, создание компании, приглашение сотрудников
2. Клиенты и автомобили (марка, модель, год, VIN, госномер, пробег)
3. Заказ-наряды со статусами: `accepted` → `in_progress` → `waiting_parts` → `ready` → `delivered`
4. Услуги и запчасти в заказе, автоматический подсчёт суммы (с НДС и без)
5. Записи на обслуживание (календарь по мастерам или постам)
6. Каталог услуг компании
7. Статистика: выручка за период, число заказов, средний чек
8. Уведомление клиенту «машина готова» (email, SMS позже)
9. Адаптивный интерфейс, mobile-first (мастера работают с телефона)

Не делаем в MVP: склад, интеграции с поставщиками, бухгалтерия, личный кабинет клиента, платежи онлайн.

## После MVP (то, что есть на сайте Autohospidal)
10. Шинный отель: хранение комплектов шин, места хранения, сезонные напоминания
11. Аренда и подменный автомобиль: календарь занятости, залог, условия аренды
12. Эвакуатор и запуск двигателя: заказ, расчёт цены (по городу фиксированная, за городом по км)
13. Онлайн-запись для сайта клиента
14. Долги: неоплаченные заказы и напоминания только внутри приложения (не публично, GDPR)

## База данных (Supabase / Postgres)
Все таблицы бизнес-данных содержат `company_id uuid not null` и включённый RLS.

- `companies` — id, name, reg_code, vat_number, phone, email, address
- `profiles` — id (= auth.users.id), company_id, full_name, role, phone, is_active + deactivated_at (отключённый сотрудник ничего не видит: `current_company_id()` возвращает null)
- `staff_invitations` — приглашения сотрудников: email, full_name, role (`admin`|`mechanic`), token_hash (в базе только SHA-256 хэш секрета), expires_at (7 дней), accepted_at, revoked_at; приглашает, меняет должность и отключает доступ только owner (`invite_staff`, `accept_staff_invitation`, `company_staff`, `update_staff_member`)
- `platform_settings` — настройки платформы без company_id и без доступа из приложения; `company_signup_open` = false закрывает создание новых компаний (рабочая версия, см. `docs/launch-checklist.md`)
- `customers` — id, company_id, kind (`person`|`company`), name, reg_code, phone, email, language (`et`|`ru`|`en`), marketing_consent, consent_at, notes
- `vehicles` — id, company_id, customer_id, plate (нормализован: «123ABC», уникален в компании), make, model, year, vin, mileage_km, notes
- `service_catalog` — id, company_id, name, name_ru, description, description_ru, category, unit (`piece`|`hour`|`set`|`day`|`km`), price_cents (с НДС), vat_rate, price_is_from, min_charge_cents, duration_min, is_active, sort_order
- `work_orders` — id, company_id, number_year + number (2026-0001, ставит триггер), customer_id, vehicle_id (оба обнуляются при удалении клиента по GDPR), vehicle_label (марка/модель без номера), assigned_to, status, status_changed_at, delivered_at, mileage_km, complaint, notes, return_old_parts, total_net_cents / total_vat_cents / total_gross_cents (считает база из строк), paid_at + payment_method (`cash`|`card`|`transfer`), due_date (день выдачи, для фирм +14 дней), reminded_at, payment_note (оплату меняют только owner/admin), created_by
- `work_order_items` — id, company_id, work_order_id, type (`service` | `part`), catalog_item_id, name, unit, quantity, unit_price_cents (с НДС), vat_rate, sort_order
- `appointments` — id, company_id, customer_id или contact_name/contact_phone (новый звонящий), vehicle_id, assigned_to, service_id, title, starts_at, ends_at, status (`scheduled`|`arrived`|`no_show`|`cancelled`), work_order_id, notes; у одного мастера нет пересечений (exclusion constraint); `start_work_order_from_appointment()` превращает запись в заказ
- `company_stats(from, to)` — статистика только для owner: выручка по выданным заказам (с НДС и без), число заказов, средний чек, поступившие деньги, работы/запчасти, по мастерам, топ услуг, долги.
- `tire_sets` — id, company_id, customer_id, vehicle_id, season (`summer`|`winter_studded`|`winter_friction`|`all_season`), brand, size, quantity, with_rims, tread_mm, location (место хранения, одно место = один комплект), status (`stored`|`returned`), stored_at, returned_at, reminded_at, notes; смотрят и двигают все сотрудники, удаляют owner/admin
- `fleet_cars` — машины компании для аренды: plate, make, model, year, description, daily_price_cents (25 €), replacement_price_cents (30 €), deposit_cents (200 €), is_active
- `rentals` — car_id, customer_id (обнуляется при удалении клиента), work_order_id (подменная машина к ремонту), kind (`rental`|`replacement`), status (`booked`|`active`|`returned`|`cancelled`), starts_at/ends_at, handed_over_at/returned_at, daily_price_cents, days и total_cents (считает база, опоздание добавляет дни), deposit_cents + deposit_status, conditions_confirmed (21+, стаж 2+ — галочка, без личного кода), mileage_out/in; одна машина не бронируется дважды (exclusion constraint); только owner/admin
- `roadside_jobs` — эвакуатор/запуск: kind (`tow`|`jump_start`), zone (`city`|`outside`), status (`new`|`on_way`|`done`|`cancelled`), customer_id или contact_name/contact_phone, vehicle_id или car_text, pickup/dropoff_address, distance_km, unit_price_cents + min_charge_cents (копия прайса), price_cents (считает база: по городу фиксированная, за городом км × цена, но не меньше минимума), assigned_to (водитель видит свои вызовы и меняет только статус, км, заметки), work_order_id; `roadside_to_work_order()` выставляет вызов заказ-нарядом
- `booking_settings` — онлайн-запись: company_id (PK), enabled, slug (ссылка `/book/<slug>`), capacity (машин одновременно), days_ahead; в `service_catalog` флаг `bookable`; в `appointments` поля source (`staff`|`online`), contact_email, car_text. Посетитель сайта (anon) не видит таблиц: только функции `public_booking_info`, `public_booking_slots`, `public_book` (согласие обязательно, Пн–Пт 9–18, не раньше чем через час, до 3 записей с телефона в день, до 20 в час на компанию). `booking_settings.require_account` (по умолчанию выкл.; работает только при включённых кабинетах): гость получает `account_required`. Клиент из кабинета записывается через `book_as_customer` (имя и телефон из его карточки, его машина или текст, до 3 записей в день)
- `staff_results(user, from, to)` — результаты сотрудника без денег: часы на работе по таймеру (`shift_minutes`), выданные заказы, часы в счетах (строки с единицей «час»), выполненные работы, пришедшие клиенты, вызовы, заказы в работе; свои — каждый, чужие — только owner
- `work_shifts` — учёт рабочего времени: user_id, started_at, ended_at (null = таймер идёт, один открытый на человека, смена не длиннее 24 ч), note, edited_by/edited_at (исправил владелец). Пишут только функции: `start_shift`/`stop_shift` (свои; таймер старше 24 ч останавливает только владелец), `save_shift`/`delete_shift` (только owner). Видят свои смены, owner — все. Напоминание в 18:00 показывает приложение (пока открыто). Записи календаря (`appointments`) читают все сотрудники, меняют owner/admin
- `staff_pay_rates` — часовая ставка: user_id, valid_from (с какого дня), hourly_rate_cents; ставит только owner (`set_hourly_rate`), видят свою — сотрудник, все — owner (не в `profiles`: коллеги читают профили друг друга). Каждая смена оплачивается по ставке дня её начала. `staff_earnings(user, from, to)` — часы по таймеру × ставка, по дням, назначенные заказы и работы без цен (свои — каждый, чужие — owner); `company_payroll(from, to)` — к выплате по всем, только owner. Страница `/income` «Мой доход»
- `reviews` — отзывы: work_order_id (один отзыв на заказ, только выданный), customer_id (удаляется вместе с клиентом), mechanic_id, workshop_rating и mechanic_rating (1–5), comment, is_public + approved_at. Пишет только клиент через `submit_review`; кабинет: `my_order_review`, `my_unreviewed_orders` (60 дней). Видят: owner — все, мастер — отзывы о своей работе, admin — ничего; `review_ratings()` — средние (owner: мастерская и все мастера, мастер — только свой); `set_review_public` — owner. На сайте (`public_site_info.reviews`) средняя оценка от 3 отзывов и до 6 одобренных отзывов с именем без фамилии
- `customer_accounts` — вход клиента в личный кабинет: user_id (PK, = auth.users.id), company_id, customer_id (один аккаунт на клиента; при удалении клиента связь удаляется). У клиента НИКОГДА нет строки в `profiles` (триггер не даёт сделать аккаунт клиента сотрудником), поэтому все правила доступа сотрудников ему ничего не показывают. Самостоятельная регистрация (`register_customer`) всегда создаёт НОВОГО клиента: старую историю привязывают только по приглашению из карточки, не по совпадению email. `booking_settings.accounts_enabled` включает кабинеты; `public_portal_info`, `my_customer_account`, `current_customer_id`. Страницы: `/c/<slug>` — публичная главная страница сервиса без входа (услуги и цены, почему мы, эвакуатор, аренда, шинный отель, контакты, условия; данные из `public_site_info`), `/c/<slug>/me` — кабинет, `/c/<slug>/login`, `/c/<slug>/signup`, `/c/<slug>/orders/<id>`
- Кабинет клиента — только функции `my_*` (security definer, только свои данные, без внутренних заметок и места хранения шин): `my_vehicles`, `my_orders`, `my_order(id)`, `my_appointments`, `my_tire_sets`, `update_my_profile`, `save_my_vehicle`, `delete_my_vehicle` (только без истории), `cancel_my_appointment` (не позже чем за 2 часа), `delete_my_account` (GDPR: удаляет клиента и вход, заказы остаются без имени; нельзя при неоплаченных счетах или машине в сервисе)
- `customer_invitations` — приглашение СУЩЕСТВУЮЩЕГО клиента в кабинет из карточки (owner/admin): customer_id, email, token_hash (только SHA-256), expires_at (14 дней), accepted_at, revoked_at; `invite_customer`, `customer_invitation_info`, `accept_customer_invitation` (email входа должен совпасть, сотрудник не может принять). Страница `/c/<slug>/join/<token>`
- `company_customer_stats(from, to)` — owner/admin: всего клиентов, с кабинетом, новых, новых кабинетов, онлайн-записей (из них из кабинета)
- `notifications` — id, company_id, customer_id, work_order_id, template (`order_ready`|`tire_season`), channel (`email`|`sms`), language, recipient (только email/телефон самого клиента — проверяет триггер), subject, body, status (`manual`|`queued`|`sent`|`failed`), error, sent_at; статус `sent`/`failed` ставит только Edge Function `send-notification` (service role). Настройка почты: `docs/email-setup.md`

Демо-данные для показа (только dev): `scripts/demo-data.sql` загружает вымышленных клиентов, машины, заказы за 3 месяца, записи, шины, аренду, эвакуатор, смены, ставки и отзывы в Autohospidal OÜ; у всех строк id начинается с `deadbeef-`, `scripts/demo-data-remove.sql` удаляет только их. Демо-сотрудники (Marko Kask, Sergei Ivanov, Liisa Tamm) без пароля, войти не могут.

Правила схемы:
- Первичные ключи `uuid default gen_random_uuid()`, поля `created_at` и `updated_at` везде.
- Деньги храним в центах (`integer`), не во float.
- Все изменения схемы только через миграции в `supabase/migrations/`, руками в панели не правим.

### Шаблон RLS
```sql
-- Вспомогательные функции
create or replace function public.current_company_id()
returns uuid language sql stable security definer set search_path = public as $$
  select company_id from public.profiles where id = auth.uid()
$$;

-- Не current_role(): это встроенное слово Postgres, легко перепутать.
create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Пример политики
alter table public.customers enable row level security;

create policy "customers_select_own_company" on public.customers
  for select using (company_id = public.current_company_id());

create policy "customers_write_admin" on public.customers
  for all using (
    company_id = public.current_company_id()
    and public.current_user_role() in ('owner','admin')
  ) with check (
    -- Проверку роли повторяем и здесь: для INSERT работает только WITH CHECK.
    company_id = public.current_company_id()
    and public.current_user_role() in ('owner','admin')
  );
```
Для каждой новой таблицы: включить RLS, написать политики, добавить тест, что пользователь компании A не видит данные компании B.

## Безопасность (обязательные правила)
- Никаких секретов в коде и в Git. Ключи только в `.env` (в `.gitignore`) и в переменных окружения хостинга. Всегда держим актуальный `.env.example` без значений.
- `service_role` ключ Supabase никогда не попадает во фронтенд. Во фронтенде только `anon` ключ.
- RLS включён на каждой таблице, без исключений. Таблица без политик считается незавершённой.
- Валидируем весь ввод (Zod на клиенте, ограничения и проверки в БД).
- Персональные данные клиентов (имя, телефон, email, госномер) защищены по GDPR: минимум данных, возможность удалить клиента, не логируем персональные данные.
- Отдельные проекты Supabase для `dev` и `prod`.
- Перед релизом: проверка RLS, зависимостей (`npm audit`), прав ролей, бэкапов.

## Структура проекта
```
src/
  components/     # переиспользуемые UI-компоненты
  features/       # customers, vehicles, orders, appointments, stats, staff
  lib/            # supabase client, утилиты, i18n
  pages/
  routes/
supabase/
  migrations/
  seed.sql        # демо-данные Autohospidal
```

## Правила кода
- TypeScript strict, без `any` без причины.
- Типы БД генерируем из Supabase (`supabase gen types`), не пишем руками.
- Компоненты небольшие, логика данных в хуках внутри `features/*`.
- Повторно используемое выносим в `components/` — это база для будущих проектов агентства.
- Обработка ошибок и состояния загрузки на каждом экране.
- Коммиты небольшие, формат `feat:`, `fix:`, `chore:`, `docs:`.

## Порядок работы
1. План шага (что, какие файлы, какие риски) → подтверждение.
2. Реализация.
3. Проверка: сборка, типы, ручной тест, при изменении БД — проверка RLS.
4. Коммит и короткое резюме: что сделано, что проверено, что дальше.

## Журнал сравнения с Lovable
После каждого этапа дописывай в `docs/comparison.md`:
- затраченное время и число итераций (правок до рабочего результата);
- расход токенов или стоимость подписки;
- замечания по качеству кода, удобству правок, безопасности;
- что получилось лучше или хуже, чем в Lovable.

## Порядок шагов
1. ✅ Vite + React + TS + Tailwind + shadcn/ui, i18n.
2. ✅ Supabase: `companies`, `profiles`, RLS и вспомогательные функции.
3. ✅ Авторизация и онбординг (создание компании при регистрации).
4. ✅ Каталог услуг с прайсом Autohospidal + демо-данные компании.
5. ✅ `customers` и `vehicles` (поиск по госномеру).
6. ✅ `work_orders` и `work_order_items` (НДС 24%, условия на бланке, печать).
7. ✅ Календарь записей (Пн–Пт 9–18, по мастерам).
8. ✅ Уведомление «машина готова» (автоотправка писем после подключения Resend, см. `docs/email-setup.md`).
9. ✅ Статистика и долги.
10. ✅ Шинный отель. 11. ✅ Аренда и подменный авто. 12. ✅ Эвакуатор. 13. ✅ Онлайн-запись для сайта.
14. ✅ Сотрудники: приглашения, должности, отключение доступа, закрытие регистрации компаний.
15. ✅ Кабинет сотрудника (`/me`: мой день, мои результаты, профиль, пароль, выход на всех устройствах). 16. ✅ Аккаунты клиентов (регистрация и вход отдельно от сотрудников). 17. ✅ Кабинет клиента (машины, ремонт сейчас, история и печать заказов, записи с отменой, шины, неоплаченные счета, мои данные, удаление аккаунта). 18. ✅ Запись через кабинет (клиент записывается без ввода данных и с выбором машины, после гостевой записи — «Создать кабинет», настройка «только зарегистрированные»). 19. ✅ Клиенты для владельца (число клиентов и кабинетов в статистике и на главной, фильтр «с кабинетом», приглашение клиента в кабинет из карточки). 20. ✅ Главная страница сервиса для клиентов (`/c/<slug>`, кабинет переехал на `/me`). 21. ✅ Мастера видят весь календарь; таймер «Я на работе» / «Ухожу», напоминание в 18:00, владелец исправляет смены. 22. ✅ Часовая ставка (владелец, с даты) и «Мой доход»: часы × ставка, дни, заказы и работы; «К выплате» для владельца. 23. ✅ Отзывы: клиент оценивает мастерскую и мастера в кабинете, владелец видит всё и выбирает отзывы для сайта, мастер видит свой рейтинг. 24. ✅ Мастер сам отмечает приезд клиента (заказ создаётся на него) и берёт свободные заказ-наряды.
