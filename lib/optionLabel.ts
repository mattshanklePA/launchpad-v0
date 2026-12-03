// FIX-19: a stored option value is never shown as a code word. The record prints
// the label the tenant's setup gives the value; a value the setup does not know
// prints with underscores turned into spaces and the first letter capitalized.

import type { TenantConfig } from "@/lib/tenant"
import type { SelectOption } from "@/lib/tenant/types"

/** "training_developer" -> "Training developer". */
export function humanizeOptionValue(value: string): string {
  const text = value.replace(/_/g, " ").replace(/\s+/g, " ").trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ""
}

type OptionLists = Pick<TenantConfig, "submitterRoles" | "affectedSystems" | "targetAudiences" | "dataClassifications">

/** The setup's label for `value` (searching `lists`, default every select list), else the humanized value. */
export function optionLabel(tenant: Partial<OptionLists>, value: string, lists?: (keyof OptionLists)[]): string {
  const keys = lists ?? (["targetAudiences", "affectedSystems", "submitterRoles", "dataClassifications"] as (keyof OptionLists)[])
  for (const key of keys) {
    const found = (tenant[key] as SelectOption[] | undefined)?.find((o) => o.value === value)
    if (found?.label) return found.label
  }
  return humanizeOptionValue(value)
}
