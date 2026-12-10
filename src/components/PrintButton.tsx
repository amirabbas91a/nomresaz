"use client";
import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary">
      <Printer size={17} />
      چاپ / ذخیره PDF
    </button>
  );
}
