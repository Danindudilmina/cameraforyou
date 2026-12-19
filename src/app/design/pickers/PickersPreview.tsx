"use client";

import { useState } from "react";
import { SearchList } from "@/components/ui/DatePickers";

const units = ["Canon EOS R6 (DEMO) · #1 (Moratuwa)", "Canon RF 70-200mm f/2.8L (DEMO) · #1 (Moratuwa)", "Fujifilm X-T4 (DEMO) · #1 (Moratuwa)", "Godox SL60W LED Light (DEMO) · #1 (Moratuwa)", "Godox V860III Flash (DEMO) · #1 (Moratuwa)", "Sony A7 III (DEMO) · #1 (Galle)", "Sony FE 24-70mm f/2.8 GM (DEMO) · #1 (Bambalapitiya)"].map((label, i) => ({ id: String(i + 1), label }));

export function PickersPreview() {
  const [unit, setUnit] = useState("1");
  return (
    <>
      <SearchList label="Unit" options={units} value={unit} onChange={setUnit} />
      <p className="text-muted">Chosen id: {unit || "none"}</p>
    </>
  );
}
