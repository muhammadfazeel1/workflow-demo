import { cn } from "@/lib/utils";

export function SelectField({
  label,
  id,
  value,
  onChange,
  options = [],
  placeholder = "-- Select --",
  required,
  disabled,
  className,
  "data-testid": dataTestId,
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {label && (
        <label
          htmlFor={id}
          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
        >
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}
      <select
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        disabled={disabled}
        data-testid={dataTestId}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
      >
        <option value="">{placeholder}</option>
        {options.map((opt, i) => {
          const val = typeof opt === "object" ? (opt.value ?? opt._id ?? opt.id ?? i) : opt;
          const label = typeof opt === "object" ? (opt.label ?? opt.name ?? opt.email ?? String(val)) : String(opt);
          return (
            <option key={val} value={String(val)}>
              {label}
            </option>
          );
        })}
      </select>
    </div>
  );
}
