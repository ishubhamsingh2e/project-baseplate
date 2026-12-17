import * as React from "react";
import {
  ComboboxAsync,
  DateRangePickerField,
  DateTimePickerField,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@platform/ui";
import {
  fetchDirectoryUsers,
  parseDateRangeValue,
  previewParamLookup,
  type LookupOption,
  type ReportParamDef,
} from "../api";

interface ReportParamInputProps {
  param: ReportParamDef;
  value: string;
  onChange: (value: string) => void;
  reportId?: string;
  disabled?: boolean;
}

const EMPTY_SELECT_SENTINEL = "__empty__";

export function ReportParamInput({
  param,
  value,
  onChange,
  reportId,
  disabled,
}: ReportParamInputProps) {
  const [userOptions, setUserOptions] = React.useState<
    { value: string; label: string }[]
  >([]);
  const [lookupOptions, setLookupOptions] = React.useState<LookupOption[]>([]);

  React.useEffect(() => {
    if (param.type !== "sql_select") return;
    if (!reportId && !param.lookupSql?.trim()) return;
    let cancelled = false;
    previewParamLookup({
      reportId,
      paramKey: param.key,
      sqlText: reportId ? undefined : param.lookupSql,
      search: "",
    })
      .then((opts) => {
        if (!cancelled) setLookupOptions(opts);
      })
      .catch(() => {
        // Handled cleanly on combobox search
      });
    return () => {
      cancelled = true;
    };
  }, [param.key, param.lookupSql, param.type, reportId]);

  React.useEffect(() => {
    if (param.type !== "user") return;
    let cancelled = false;
    fetchDirectoryUsers("")
      .then((users) => {
        if (cancelled) return;
        setUserOptions(
          users.map((u) => ({
            value: param.userValueField === "email" ? u.email : u.id,
            label: u.email,
          })),
        );
      })
      .catch(() => {
        // Handled gracefully when user opens combobox
      });
    return () => {
      cancelled = true;
    };
  }, [param.type, param.userValueField]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-medium">
          {param.label || param.key}
          {param.required && <span className="ml-0.5 text-destructive">*</span>}
        </Label>
        {param.type === "boolean" && (
          <Switch
            checked={value === "true"}
            disabled={disabled}
            onCheckedChange={(checked) => onChange(checked ? "true" : "false")}
          />
        )}
      </div>

      {param.type === "boolean" ? null : param.type === "number" ? (
        <Input
          type="number"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          className="h-8 text-xs font-mono"
        />
      ) : param.type === "date" ? (
        <DateTimePickerField
          value={value || undefined}
          onChange={(v) => onChange(v)}
          enableTime={false}
          disabled={disabled}
          placeholder="Select date..."
        />
      ) : param.type === "date_range" ? (
        <DateRangePickerField
          value={parseDateRangeValue(value)}
          onChange={(next) => {
            if (typeof next === "string") {
              onChange(next);
            } else {
              onChange(JSON.stringify({ from: next.from, to: next.to ?? "" }));
            }
          }}
          enableTime={false}
          disabled={disabled}
          placeholder="Select date range..."
        />
      ) : param.type === "select" ? (
        <Select
          value={value || EMPTY_SELECT_SENTINEL}
          disabled={disabled}
          onValueChange={(next) =>
            onChange(!next || next === EMPTY_SELECT_SENTINEL ? "" : next)
          }
        >
          <SelectTrigger className="h-8 w-full text-xs">
            <SelectValue placeholder="Select option..." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EMPTY_SELECT_SENTINEL}>-- Any --</SelectItem>
            {(param.options ?? []).map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : param.type === "sql_select" ? (
        <ComboboxAsync
          value={value || undefined}
          options={lookupOptions}
          disabled={disabled}
          placeholder={`Select ${param.label || param.key}...`}
          searchPlaceholder="Type to filter..."
          emptyText="No matching options."
          onSearch={async (q) =>
            previewParamLookup({
              reportId,
              paramKey: param.key,
              sqlText: reportId ? undefined : param.lookupSql,
              search: q,
            })
          }
          onChange={(val) => onChange(val)}
        />
      ) : param.type === "user" ? (
        <ComboboxAsync
          value={value || undefined}
          options={userOptions}
          disabled={disabled}
          placeholder="Select user..."
          searchPlaceholder="Search user email..."
          emptyText="No active users found."
          onSearch={async (q) => {
            const users = await fetchDirectoryUsers(q);
            return users.map((u) => ({
              value: param.userValueField === "email" ? u.email : u.id,
              label: u.email,
            }));
          }}
          onChange={(val) => onChange(val)}
        />
      ) : (
        <Input
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Enter ${param.label || param.key}...`}
          className="h-8 text-xs"
        />
      )}
    </div>
  );
}
