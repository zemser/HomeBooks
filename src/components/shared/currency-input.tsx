import { useId } from "react";

import { Input } from "@/components/ui/input";
import { getSuggestedCurrencyOptions } from "@/features/currency/constants";

type CurrencyInputProps = {
  id: string;
  value: string;
  workspaceCurrency: string;
  onChange: (currency: string) => void;
};

export function CurrencyInput({ id, value, workspaceCurrency, onChange }: CurrencyInputProps) {
  const suggestionsId = useId();

  return (
    <>
      <Input
        id={id}
        dir="ltr"
        autoCapitalize="characters"
        className="uppercase"
        list={suggestionsId}
        maxLength={3}
        pattern="[A-Z]{3}"
        title="Enter a three-letter currency code"
        value={value}
        onChange={(event) => onChange(event.target.value.toUpperCase())}
      />
      <datalist id={suggestionsId}>
        {getSuggestedCurrencyOptions(workspaceCurrency, value).map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </datalist>
    </>
  );
}
