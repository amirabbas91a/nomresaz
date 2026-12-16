"use client";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [dark, setDark] = useState<boolean>(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDark(document.documentElement.dataset.theme !== "light");
  }, []);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon"
      aria-label={dark ? "تغییر به حالت روشن" : "تغییر به حالت تاریک"}
      title={dark ? "حالت روشن" : "حالت تاریک"}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("nm-theme", next);
        } catch {
          // ignore storage failure
        }
        setDark(!dark);
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
