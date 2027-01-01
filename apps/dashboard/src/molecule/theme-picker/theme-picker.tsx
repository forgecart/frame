"use client";

import { useTheme } from "@frame/ui/service/theme.service.ts";
import {
  SYSTEM_DARK_THEME,
  SYSTEM_LIGHT_THEME,
  THEME_FAMILIES,
  THEMES,
  type ThemeFamilyOption,
  type ThemeOption,
} from "@frame/ui/type/theme.types.ts";

import { ThemePicture } from "../../atom/theme-picture/theme-picture.tsx";

/** A family with the themes that are in it. */
interface ThemeFamilyGroup extends ThemeFamilyOption {
  readonly themes: readonly ThemeOption[];
}

/** The families that have a theme. */
const FAMILIES: readonly ThemeFamilyGroup[] = THEME_FAMILIES.map((family) => ({
  ...family,
  themes: THEMES.filter((theme) => theme.family === family.id),
})).filter((family) => family.themes.length > 0);

/**
 * The themes, family by family, each as a small picture of the dashboard in it with its name
 * below; System is half its light theme and half its dark one. As many pictures stand in a row
 * as there is room for, never fewer than two, all of one size. Pressing one changes the
 * dashboard at once.
 */
export function ThemePicker() {
  const { theme: current, setTheme } = useTheme();
  return (
    <div className="flex flex-col gap-5">
      {FAMILIES.map((family) => (
        <div
          key={family.id}
          className="flex flex-col gap-2.5"
          role="group"
          aria-label={family.label}
        >
          <p className="text-base-content/60 text-xs" aria-hidden="true">
            {family.label}
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(9.5rem,calc(50%-0.375rem)),1fr))] gap-x-3 gap-y-4">
            {family.themes.map((theme) => (
              <button
                key={theme.id}
                type="button"
                className="group/theme rounded-field flex min-w-0 flex-col gap-2 text-start"
                aria-pressed={current === theme.id}
                data-testid={`theme-option-${theme.id}`}
                onClick={() => setTheme(theme.id)}
              >
                <span className="rounded-field outline-base-content/15 @container relative block aspect-[8/5] w-full overflow-hidden outline transition-[outline-color] group-aria-pressed/theme:outline-primary group-aria-pressed/theme:outline-2 group-aria-pressed/theme:outline-offset-2 group-hover/theme:not-group-aria-pressed/theme:outline-base-content/40">
                  {theme.mode === "auto" ? (
                    <>
                      <ThemePicture
                        className="size-full"
                        theme={SYSTEM_LIGHT_THEME}
                      />
                      <ThemePicture
                        className="absolute! inset-0 [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]"
                        theme={SYSTEM_DARK_THEME}
                      />
                    </>
                  ) : (
                    <ThemePicture className="size-full" theme={theme.id} />
                  )}
                </span>
                <span className="flex w-full items-center gap-1.5 px-0.5 text-sm">
                  <span
                    className={
                      current === theme.id
                        ? "min-w-0 truncate font-medium"
                        : "min-w-0 truncate"
                    }
                  >
                    {theme.label}
                  </span>
                  {current === theme.id && (
                    <span
                      className="bg-primary text-primary-content grid size-4 shrink-0 place-items-center rounded-full"
                      aria-hidden="true"
                    >
                      <span className="iconify lucide--check size-3" />
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
