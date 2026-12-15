import { zodResolver } from "@hookform/resolvers/zod";
import { SearchIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormAlert } from "@/components/form-alert";
import { SelectField } from "@/components/select-field";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  CATEGORIES,
  DEFAULT_VAT_RATE,
  UNITS,
  type Category,
  type Unit,
} from "@/features/catalog/constants";
import { localized } from "@/features/catalog/pricing";
import { useCatalog } from "@/features/catalog/use-catalog";
import { errorToKey } from "@/lib/errors";
import { formatMoney } from "@/lib/format";

import type { ItemType } from "./constants";
import {
  centsToInput,
  itemSchema,
  previewLineCents,
  toItemValues,
  type ItemValues,
  type WorkOrderItem,
} from "./schemas";
import { useSaveItem } from "./use-orders";

type ItemEditorProps = {
  orderId: string;
  item?: WorkOrderItem;
  type: ItemType;
  onDone: () => void;
};

/** Add or change one line: a service from the price list or a part. */
export function ItemEditor({ orderId, item, type, onDone }: ItemEditorProps) {
  const { t, i18n } = useTranslation();
  const save = useSaveItem(orderId, item?.id);
  const { register, handleSubmit, control, setValue, formState } =
    useForm<ItemValues>({
      resolver: zodResolver(itemSchema),
      defaultValues: item
        ? toItemValues(item)
        : {
            type,
            catalogItemId: "",
            name: "",
            unit: type === "service" ? "hour" : "piece",
            quantity: "1",
            unitPrice: "",
            vatRate: String(DEFAULT_VAT_RATE),
          },
    });
  const { errors } = formState;
  const [quantity, unitPrice, catalogItemId] = useWatch({
    control,
    name: ["quantity", "unitPrice", "catalogItemId"],
  });
  const preview = previewLineCents(quantity, unitPrice);
  const showCatalog = type === "service" && !item && !catalogItemId;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) =>
        save.mutate(values, { onSuccess: onDone }),
      )}
      className="rounded-md border-2 border-primary/30 bg-muted/30 p-4"
    >
      <FieldGroup>
        {save.error && (
          <FormAlert variant="error" messageKey={errorToKey(save.error)} />
        )}

        {showCatalog && (
          <CatalogPicker
            language={i18n.language}
            onPick={(c) => {
              setValue("catalogItemId", c.id);
              setValue("name", localized(c, "et").name);
              setValue("unit", c.unit as Unit);
              setValue("unitPrice", centsToInput(c.price_cents));
              setValue("vatRate", String(c.vat_rate));
            }}
          />
        )}

        <TextField
          id="item-name"
          label={t("orders.itemFields.name")}
          autoComplete="off"
          errorKey={errors.name?.message}
          {...register("name")}
        />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <TextField
            id="item-quantity"
            inputMode="decimal"
            label={t("orders.itemFields.quantity")}
            errorKey={errors.quantity?.message}
            {...register("quantity")}
          />
          <SelectField
            id="item-unit"
            label={t("orders.itemFields.unit")}
            options={UNITS.map((u) => ({ value: u, label: t(`units.${u}`) }))}
            {...register("unit")}
          />
          <TextField
            id="item-price"
            inputMode="decimal"
            label={t("orders.itemFields.unitPrice")}
            placeholder="0,00"
            errorKey={errors.unitPrice?.message}
            {...register("unitPrice")}
          />
          <TextField
            id="item-vat"
            inputMode="decimal"
            label={t("orders.itemFields.vatRate")}
            errorKey={errors.vatRate?.message}
            {...register("vatRate")}
          />
        </div>
        <div className="flex flex-col-reverse items-stretch justify-between gap-2 sm:flex-row sm:items-center">
          <p className="text-sm font-medium">
            {preview !== null &&
              t("orders.lineTotal", {
                amount: formatMoney(preview, i18n.language),
              })}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={onDone}>
              {t("common.cancel")}
            </Button>
            <SubmitButton isPending={save.isPending} className="sm:w-auto">
              {t("common.save")}
            </SubmitButton>
          </div>
        </div>
      </FieldGroup>
    </form>
  );
}

type CatalogEntry = NonNullable<ReturnType<typeof useCatalog>["data"]>[number];

function CatalogPicker({
  language,
  onPick,
}: {
  language: string;
  onPick: (item: CatalogEntry) => void;
}) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const [query, setQuery] = useState("");

  // The whole price list, grouped like the catalog page; typing narrows it.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = (catalog.data ?? [])
      .filter((c) => c.is_active)
      .filter(
        (c) =>
          !q || [c.name, c.name_ru].some((v) => v?.toLowerCase().includes(q)),
      );
    return CATEGORIES.map((category) => ({
      category,
      items: visible.filter((c) => c.category === category),
    })).filter((g) => g.items.length > 0);
  }, [catalog.data, query]);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="catalog-search" className="text-sm font-medium">
        {t("orders.itemFields.catalog")}
      </label>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="catalog-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("orders.itemFields.catalogSearch")}
          className="bg-background pl-9"
          autoComplete="off"
        />
      </div>
      <ul className="max-h-80 overflow-y-auto rounded-md border bg-background">
        {groups.length === 0 && (
          <li className="px-3 py-2 text-sm text-muted-foreground">
            {t("catalog.noResults")}
          </li>
        )}
        {groups.map((g) => (
          <li key={g.category}>
            <p className="sticky top-0 border-b bg-muted px-3 py-1 text-xs font-medium tracking-wide text-primary uppercase">
              {t(`categories.${g.category as Category}`)}
            </p>
            <ul className="divide-y">
              {g.items.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onPick(c)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    <span>{localized(c, language).name}</span>
                    <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                      {formatMoney(c.price_cents, language)} /{" "}
                      {t(`units.${c.unit as Unit}`)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
