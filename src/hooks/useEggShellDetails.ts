import { useState } from 'react';
import {
  colorTotal, combineShellTraits, shellTraitError,
  type EggShellDetails, type ShellCounts, type ShellTraits,
} from '@/lib/eggColors';

export function useEggShellDetails(initial?: EggShellDetails & { count: number }, henColor?: string | null) {
  const [plainCount, setPlainCount] = useState(initial?.count ?? 0);
  const [colors, setColors] = useState<ShellCounts | null>(
    initial?.shell_colors && Object.keys(initial.shell_colors).length ? initial.shell_colors : null
  );
  const [draftTraits, setTraits] = useState<ShellTraits>(initial?.shell_traits ?? {});
  const count = colors === null ? plainCount : colorTotal(colors);
  const shade = henColor || 'unknown';
  const countsByColor = colors ?? (count > 0 ? { [shade]: count } : {});
  const traits = colors === null ? combineShellTraits(draftTraits, shade) : draftTraits;

  function toggleColors() {
    if (colors === null) {
      setColors(countsByColor);
      setTraits(traits);
    } else {
      setPlainCount(count);
      setColors(null);
    }
  }

  // A collection without an identified hen or shade can still have observations.
  // Persist its explicit "unknown" group so offline retries use the same color.
  function fieldsForSave(): EggShellDetails {
    const fields: EggShellDetails = {};
    if (colors !== null || (henColor && count > 0) || Object.keys(traits).length) {
      fields.shell_colors = countsByColor;
    } else if (initial?.shell_colors) {
      fields.shell_colors = {};
    }
    if (Object.keys(traits).length) fields.shell_traits = traits;
    else if (initial?.shell_traits) fields.shell_traits = null;
    return fields;
  }

  return {
    count, plainCount, setPlainCount, colors, setColors, toggleColors,
    countsByColor, traits, setTraits, fieldsForSave,
    error: shellTraitError(countsByColor, traits),
  };
}
