"use client";

import { NumericFormat } from "react-number-format";
import { Input } from "@/components/ui/input";
import { cn } from "cn";

export function CurrencyInput({
  value,
  onValueChange,
  className,
  placeholder = "0",
  disabled,
  id,
}: {
  value: number;
  onValueChange: (value: number) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <NumericFormat
      id={id}
      customInput={Input}
      value={value === 0 ? "" : value}
      onValueChange={(values) => onValueChange(values.floatValue ?? 0)}
      thousandSeparator="."
      decimalSeparator=","
      decimalScale={0}
      allowNegative={false}
      inputMode="numeric"
      placeholder={placeholder}
      className={cn("money font-semibold", className)}
      disabled={disabled}
    />
  );
}
