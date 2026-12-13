-- Autohospidal OÜ price list (autohospidal.ee/hinnakiri, valid from 01.07.2025).
-- Prices include 24% VAT, in cents.
--
-- Loads the catalog into the company with reg code 11696358.
-- Safe to run more than once: does nothing if the company already has services.
-- Run: supabase db query --remote --yes -f supabase/data/autohospidal_catalog.sql

insert into public.service_catalog (
  company_id, sort_order, category, unit, price_cents, price_is_from, min_charge_cents,
  name, name_ru, description, description_ru
)
select c.id, v.*
from public.companies c
cross join (values
  -- Repair work (hourly)
  (10, 'repair', 'hour', 5200, false, null::integer,
   'Lukksepatööd', 'Слесарные работы', null, null),
  (20, 'repair', 'hour', 5200, false, null,
   'Autoelektriku töö', 'Работа автоэлектрика', null, null),
  (30, 'repair', 'hour', 5200, false, null,
   'Keevitustööd', 'Сварочные работы', null, null),

  -- Diagnostics and inspections
  (100, 'diagnostics', 'piece', 3000, false, null,
   'Diagnostika', 'Компьютерная диагностика',
   'Arvutipõhine reaalaja parameetrite jälgimine ja veaotsing (vajadusel lisandub autoelektriku töö)',
   'Контроль параметров в реальном времени и поиск неисправностей (при необходимости добавляется работа автоэлектрика)'),
  (110, 'diagnostics', 'piece', 3000, false, null,
   'Veermiku kontroll', 'Проверка ходовой части',
   'Sisaldab auto veermiku detailide kulumise taseme kontrolli, vajadusel remondikalkulatsiooni',
   'Проверка износа деталей ходовой части, при необходимости — расчёт стоимости ремонта'),
  (120, 'diagnostics', 'piece', 5000, false, null,
   'Auto ostueelne kontroll', 'Проверка автомобиля перед покупкой',
   'Sisaldab auto üldist kontrolli, elektroonika veakoodide lugemist ja vajadusel remondikalkulatsiooni',
   'Общая проверка автомобиля, чтение кодов ошибок, при необходимости — расчёт стоимости ремонта'),

  -- Maintenance and adjustments
  (200, 'repair', 'piece', 5000, false, null,
   'Esisilla reguleerimine sõiduautol', 'Регулировка схождения передней оси (легковой)',
   'Vajadusel lisandub tunnitasu lisatööle kulunud aja eest (roostes sõlmed)',
   'При необходимости добавляется почасовая оплата за дополнительную работу (заржавевшие узлы)'),
  (210, 'repair', 'piece', 7000, false, null,
   'Esi- ja tagasilla reguleerimine sõiduautol', 'Регулировка схождения передней и задней оси (легковой)',
   'Vajadusel lisandub tunnitasu lisatööle kulunud aja eest (roostes sõlmed)',
   'При необходимости добавляется почасовая оплата за дополнительную работу (заржавевшие узлы)'),
  (220, 'repair', 'piece', 7000, false, null,
   'Silla reguleerimine kaubikul ja maasturil', 'Регулировка схождения (фургон, внедорожник)',
   'Vajadusel lisandub tunnitasu lisatööle kulunud aja eest (roostes sõlmed)',
   'При необходимости добавляется почасовая оплата за дополнительную работу (заржавевшие узлы)'),
  (230, 'repair', 'piece', 5200, false, null,
   'Mootori õli- ja õlifiltri vahetus kliendi materjaliga', 'Замена масла и масляного фильтра (материалы клиента)',
   'Sisaldab õlivahetust ja „Service“ märgutule nullimist',
   'Включает замену масла и сброс индикатора «Service»'),
  (240, 'repair', 'piece', 2500, false, null,
   '„Service“ märgutule nullimine', 'Сброс сервисного индикатора «Service»', null, null),
  (250, 'repair', 'piece', 2000, false, null,
   'Aku hoolduslaadimine', 'Зарядка аккумулятора',
   'Sisaldab aku laadimist, kontrolli ja koormustesti',
   'Зарядка, проверка и нагрузочный тест аккумулятора'),
  (260, 'repair', 'piece', 4500, true, null,
   'Kliimaseadme täitmine', 'Заправка кондиционера', null, null),

  -- Tires
  (300, 'tires', 'set', 4900, false, null,
   'Rehvi täisvahetus 13″ (4 tk)', 'Шиномонтаж 13″ (4 шт.)', null, null),
  (310, 'tires', 'set', 6000, false, null,
   'Rehvi täisvahetus 14″–15″ (4 tk)', 'Шиномонтаж 14″–15″ (4 шт.)', null, null),
  (320, 'tires', 'set', 6500, false, null,
   'Rehvi täisvahetus 16″–17″ (4 tk)', 'Шиномонтаж 16″–17″ (4 шт.)', null, null),
  (330, 'tires', 'set', 8000, false, null,
   'Rehvi täisvahetus 18″–19″ (4 tk)', 'Шиномонтаж 18″–19″ (4 шт.)', null, null),
  (340, 'tires', 'set', 9000, false, null,
   'Rehvi täisvahetus 20″–21″ (4 tk)', 'Шиномонтаж 20″–21″ (4 шт.)', null, null),
  (350, 'tires', 'set', 7000, false, null,
   'Kaubiku või maasturi rehvi täisvahetus 17″ (4 tk)', 'Шиномонтаж фургона или внедорожника 17″ (4 шт.)', null, null),

  -- Storage
  (400, 'storage', 'set', 3000, false, null,
   'Rehvide hooajaline hoiustamine (4 tk)', 'Сезонное хранение шин (4 шт.)', null, null),

  -- Roadside help and towing
  (500, 'roadside', 'piece', 3000, false, null,
   'Käivitusabi Tartu linna piires', 'Помощь с запуском двигателя (в пределах Тарту)',
   'Hinnale lisandub vajadusel abivahendite maksumus (nt kütus)',
   'При необходимости добавляется стоимость расходников (например, топливо)'),
  (510, 'roadside', 'km', 80, false, null,
   'Käivitusabi väljaspool Tartut', 'Помощь с запуском двигателя (за пределами Тарту)',
   'Hinnale lisandub vajadusel abivahendite maksumus (nt kütus)',
   'При необходимости добавляется стоимость расходников (например, топливо)'),
  (520, 'roadside', 'piece', 3500, false, null,
   'Puksiir Tartu linna piires', 'Эвакуатор (в пределах Тарту)',
   'Ford Cargo 0813, kandevõime 4000 kg', 'Ford Cargo 0813, грузоподъёмность 4000 кг'),
  (530, 'roadside', 'km', 90, false, 3500,
   'Puksiir väljaspool Tartut', 'Эвакуатор (за пределами Тарту)',
   'Ford Cargo 0813, kandevõime 4000 kg. Miinimumarve 35 €',
   'Ford Cargo 0813, грузоподъёмность 4000 кг. Минимальный счёт 35 €'),

  -- Rental
  (600, 'rental', 'day', 3000, false, null,
   'Asendusauto (ööpäev)', 'Подменный автомобиль (сутки)', null, null),

  -- Materials
  (700, 'materials', 'piece', 600, false, null,
   'Abimaterjalid', 'Расходные материалы', null, null),
  (710, 'materials', 'piece', 150, false, null,
   'Rehvikott (tk)', 'Мешок для шин (шт.)', null, null)
) as v (sort_order, category, unit, price_cents, price_is_from, min_charge_cents,
        name, name_ru, description, description_ru)
where c.reg_code = '11696358'
  and not exists (select 1 from public.service_catalog s where s.company_id = c.id);
