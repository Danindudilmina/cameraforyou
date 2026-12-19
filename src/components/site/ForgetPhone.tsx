"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { forgetPhone } from "@/app/(site)/account/actions";

/** For a shared phone: forget the saved bookings. Asks once more before doing it. */
export function ForgetPhone() {
  const a = useMessages().account;
  const [sure, setSure] = useState(false);
  return (
    <section className="flex flex-col gap-2 border-t border-line pt-4">
      <p className="text-sm text-muted">{a.forgetHelp}</p>
      {sure ? (
        <form
          action={forgetPhone}
          onSubmit={() => {
            // A shared phone: forget the saved name and number too.
            try {
              localStorage.removeItem("cfy_details");
            } catch {}
          }}
        >
          <Button type="submit" variant="danger">
            {a.forgetConfirm}
          </Button>
        </form>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setSure(true)}>
          {a.forget}
        </Button>
      )}
    </section>
  );
}
