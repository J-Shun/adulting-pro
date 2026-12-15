import { useId, type Ref } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

import {
  STATUS_FILTER_LABELS,
  type CategoryFilter,
  type ReminderFilters,
  type StatusFilter,
} from "../filters";

export function ReminderFilterBar({
  filters,
  categories,
  onChange,
  statusRef,
}: {
  filters: ReminderFilters;
  categories: string[];
  onChange: (filters: ReminderFilters) => void;
  /** The status <select>, for moving the focus to it. */
  statusRef?: Ref<HTMLSelectElement>;
}) {
  const id = useId();

  // Keep the chosen category listed even after its last item moved away;
  // a <select> whose value has no option would show up blank.
  const selected = filters.category.startsWith("name:")
    ? filters.category.slice("name:".length)
    : null;
  const names =
    selected === null || categories.includes(selected)
      ? categories
      : [...categories, selected];

  return (
    <search className="grid grid-cols-2 gap-3 md:grid-cols-[auto_auto_1fr]">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-status`}>狀態</Label>
        <NativeSelect
          ref={statusRef}
          id={`${id}-status`}
          className="w-full"
          value={filters.status}
          onChange={(event) =>
            onChange({ ...filters, status: event.target.value as StatusFilter })
          }
        >
          {Object.entries(STATUS_FILTER_LABELS).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${id}-category`}>分類</Label>
        <NativeSelect
          id={`${id}-category`}
          className="w-full md:max-w-48"
          value={filters.category}
          onChange={(event) =>
            onChange({
              ...filters,
              category: event.target.value as CategoryFilter,
            })
          }
        >
          <NativeSelectOption value="all">全部分類</NativeSelectOption>
          {names.map((name) => (
            <NativeSelectOption key={name} value={`name:${name}`}>
              {name}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="none">未分類</NativeSelectOption>
        </NativeSelect>
      </div>
      <div className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
        <Label htmlFor={`${id}-keyword`}>搜尋</Label>
        <Input
          id={`${id}-keyword`}
          type="search"
          autoComplete="off"
          placeholder="名稱、分類或備註"
          value={filters.keyword}
          onChange={(event) =>
            onChange({ ...filters, keyword: event.target.value })
          }
        />
      </div>
    </search>
  );
}
