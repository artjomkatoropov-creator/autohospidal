-- Online booking shows what a service means (the "?" on a service card).
-- 1) public_booking_info also returns the catalog descriptions.
-- 2) Autohospidal's catalog gets short explanations where it had none
--    (only empty descriptions are filled; the owner can edit them in "Teenused").
create or replace function public.public_booking_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address),
    'days_ahead', s.days_ahead,
    'accounts_enabled', s.accounts_enabled,
    'require_account', s.require_account and s.accounts_enabled,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sc.id, 'name', sc.name, 'name_ru', sc.name_ru,
        'description', sc.description, 'description_ru', sc.description_ru,
        'duration_min', coalesce(sc.duration_min, 60),
        'price_cents', sc.price_cents, 'price_is_from', sc.price_is_from, 'unit', sc.unit
      ) order by sc.sort_order, sc.name)
      from public.service_catalog sc
      where sc.company_id = c.id and sc.is_active and sc.bookable
    ), '[]'::jsonb)
  )
  from public.booking_settings s
  join public.companies c on c.id = s.company_id
  where s.slug = lower(p_slug) and s.enabled
$$;

with d(pattern, et, ru) as (values
  ('Lukksepatööd',
   'Mehaanilised remonditööd: pidurid, vedrustus, summuti, rihmad, laagrid jms. Hind tunni järgi.',
   'Механический ремонт: тормоза, подвеска, глушитель, ремни, подшипники и т. п. Оплата по часам.'),
  ('Autoelektriku töö',
   'Elektririkete otsimine ja parandus: tuled, starter, generaator, juhtmestik, veateated armatuurlaual. Hind tunni järgi.',
   'Поиск и ремонт неисправностей электрики: фары, стартер, генератор, проводка, ошибки на приборной панели. Оплата по часам.'),
  ('Keevitustööd',
   'Metallosade keevitamine: roostes põhi ja lävepakud, summuti, kinnitused. Hind tunni järgi.',
   'Сварка металлических деталей: ржавое днище и пороги, глушитель, крепления. Оплата по часам.'),
  ('„Service“ märgutule nullimine',
   'Hooldusmeeldetuletuse kustutamine armatuurlaualt pärast hooldust.',
   'Сброс напоминания о техобслуживании на приборной панели после обслуживания.'),
  ('Kliimaseadme täitmine',
   'Kliimaseadme täitmine külmaainega, et konditsioneer jahutaks taas korralikult. Hind sõltub autost.',
   'Заправка кондиционера хладагентом, чтобы он снова хорошо охлаждал. Цена зависит от автомобиля.'),
  ('%rehvi täisvahetus%',
   'Rehvide vahetus velgedel kõigil neljal rattal: vana rehv maha, teine peale.',
   'Перемонтаж шин на дисках всех четырёх колёс: старая шина снимается, другая ставится.'),
  ('Rehvide hooajaline hoiustamine%',
   'Hoiame Teie rehve hooaja vältel meie rehvihotellis.',
   'Храним ваши шины в течение сезона в нашем шинном отеле.'),
  ('Asendusauto%',
   'Auto kasutamiseks ajal, mil Teie auto on meil remondis.',
   'Автомобиль на время, пока ваша машина у нас в ремонте.')
)
update public.service_catalog sc
set description = d.et, description_ru = d.ru
from d, public.companies c
where c.id = sc.company_id and c.reg_code = '11696358'
  and sc.name ilike d.pattern
  and sc.description is null and sc.description_ru is null;
