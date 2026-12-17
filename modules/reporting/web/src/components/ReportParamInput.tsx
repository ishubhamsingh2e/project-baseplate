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

function SqlSelectParamControl({
  param,
  value,
  onChange,
  reportId,
  disabled,
}: ReportParamInputProps) {
  const [lookupOptions, setLookupOptions] = React.useState<LookupOption[]>([]);

  React.useEffect(() => {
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
  }, [param.key, param.lookupSql, reportId]);

  return (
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
      onChange={onChange}
    />
  );
}

function UserParamControl({
  param,
  value,
  onChange,
  disabled,
}: Omit<ReportParamInputProps, "reportId">) {
  const [userOptions, setUserOptions] = React.useState<
    { value: string; label: string }[]
  >([]);

  React.useEffect(() => {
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
  }, [param.userValueField]);

  return (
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
      onChange={onChange}
    />
  );
}

function ReportParamControl(props: ReportParamInputProps) {
  const { param, value, onChange, reportId, disabled } = props;
  switch (param.type) {
    case "boolean":
      return null;
    case "number":
      return (
        <Input
          type="number"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          className="h-8 text-xs font-mono"
        />
      );
    case "date":
      return (
        <DateTimePickerField
          value={value || undefined}
          onChange={onChange}
          enableTime={false}
          disabled={disabled}
          placeholder="Select date..."
        />
      );
    case "date_range":
      return (
        <DateRangePickerField
          value={parseDateRangeValue(value)}
          onChange={(next) => {
            onChange(
              typeof next === "string"
                ? next
                : JSON.stringify({ from: next.from, to: next.to ?? "" }),
            );
          }}
          enableTime={false}
          disabled={disabled}
          placeholder="Select date range..."
        />
      );
    case "select":
      return (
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
      );
    case "sql_select":
      return (
        <SqlSelectParamControl
          param={param}
          value={value}
          onChange={onChange}
          reportId={reportId}
          disabled={disabled}
        />
      );
    case "user":
      return (
        <UserParamControl
          param={param}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      );
    default:
      return (
        <Input
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Enter ${param.label || param.key}...`}
          className="h-8 text-xs"
        />
      );
  }
}

export function ReportParamInput({
  param,
  value,
  onChange,
  reportId,
  disabled,
}: ReportParamInputProps) {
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

      <ReportParamControl
        param={param}
        value={value}
        onChange={onChange}
        reportId={reportId}
        disabled={disabled}
      />
    </div>
  );
}
