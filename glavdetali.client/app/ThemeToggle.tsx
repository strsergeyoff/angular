"use client";

import * as React from "react";
import { useTheme } from "@/app/ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button type="button" className="tui-theme-toggle" onClick={toggleTheme}>
      {theme === "dark" ? "Dark" : "Light"}
    </button>
  );
}

