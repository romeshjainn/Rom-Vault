"use client";

import { useState } from "react";
import { PasswordInput } from "@/components/auth/password-input";

type NoAutofillPasswordInputProps = Omit<
  React.ComponentProps<typeof PasswordInput>,
  "value" | "defaultValue" | "onChange" | "autoComplete" | "readOnly"
>;

function isTypedInput(event: React.ChangeEvent<HTMLInputElement>) {
  const native = event.nativeEvent;
  if (!(native instanceof InputEvent)) return false;
  return Boolean(native.inputType) && native.inputType !== "insertReplacementText";
}

export function NoAutofillPasswordInput({ onFocus, ...props }: NoAutofillPasswordInputProps) {
  const [value, setValue] = useState("");
  const [armed, setArmed] = useState(false);

  return (
    <PasswordInput
      {...props}
      value={value}
      readOnly={!armed}
      autoComplete="new-password"
      data-1p-ignore=""
      data-lpignore="true"
      data-bwignore=""
      data-form-type="other"
      onFocus={(event) => {
        setArmed(true);
        onFocus?.(event);
      }}
      onChange={(event) => {
        if (isTypedInput(event)) setValue(event.target.value);
        else setValue("");
      }}
    />
  );
}
