import { useId, type ComponentProps, type ReactNode } from "react";
import type { Rating } from "../domain/types";
import { StarIcon } from "./icons";

/** A visible label, an optional hint, and an input wired to both. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: (props: { id: string; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">
        {label}
      </label>
      {children({ id, "aria-describedby": hint ? hintId : undefined })}
      {hint && (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

type InputProps = Omit<ComponentProps<"input">, "onChange" | "value"> & {
  value: string;
  onChange: (value: string) => void;
};

export function TextInput({ onChange, className = "", ...props }: InputProps) {
  return (
    <input
      type="text"
      autoComplete="off"
      {...props}
      className={`field ${className}`}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** Whole numbers with the phone's numeric keyboard, and none of the quirks of type="number". */
export function NumberInput(props: InputProps) {
  return <TextInput inputMode="numeric" pattern="[0-9]*" maxLength={9} {...props} />;
}

export function DateInput(props: InputProps) {
  return <TextInput type="date" {...props} />;
}

export function TextArea({
  onChange,
  ...props
}: Omit<ComponentProps<"textarea">, "onChange"> & { onChange: (value: string) => void }) {
  return (
    <textarea {...props} className="field" onChange={(event) => onChange(event.target.value)} />
  );
}

/** A row of radio buttons drawn as one segmented control. */
export function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{legend}</legend>
      <div className="flex rounded-lg border border-control bg-surface p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-11 flex-1 items-center justify-center rounded-md px-1 text-center has-checked:bg-accent has-checked:font-medium has-checked:text-on-accent has-disabled:cursor-not-allowed has-disabled:text-muted has-disabled:line-through has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              className="absolute inset-0 appearance-none outline-none"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            <span className="relative pointer-events-none">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const RATINGS: readonly Rating[] = [1, 2, 3, 4, 5];

export function RatingInput({
  value,
  onChange,
}: {
  value: Rating | undefined;
  onChange: (value: Rating | undefined) => void;
}) {
  return (
    <div role="group" aria-label="Rating">
      <div className="-ml-2 flex">
        {RATINGS.map((rating) => (
          <button
            key={rating}
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-lg text-accent"
            aria-label={`${rating} out of 5`}
            aria-pressed={rating === value}
            onClick={() => onChange(rating === value ? undefined : rating)}
          >
            <StarIcon filled={rating <= (value ?? 0)} />
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">
        {value ? `${value} out of 5. Tap the same star to clear it.` : "Not rated"}
      </p>
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  return (
    <div role="alert">
      {message && (
        <p className="rounded-lg border border-danger px-3 py-2 text-danger">{message}</p>
      )}
    </div>
  );
}
