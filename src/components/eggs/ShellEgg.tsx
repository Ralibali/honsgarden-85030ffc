import { Egg } from 'lucide-react';
import { shellColors, type ShellTrait } from '@/lib/eggColors';

interface Props {
  shade: string;
  trait?: ShellTrait;
  size?: number;
}

// Each use has an adjacent text label. The egg is decorative for screen readers.
export function ShellEgg({ shade, trait, size = 28 }: Props) {
  const color = shellColors.find(([key]) => key === shade);
  const unknown = shade === 'unknown' || !color;
  return (
    <Egg
      size={size} fill={color?.[2] ?? '#ddd'} strokeWidth={1.1}
      strokeDasharray={unknown ? '2 2' : undefined}
      className="inline-block shrink-0 align-middle text-stone-700 dark:text-stone-200"
      aria-hidden="true" focusable="false"
    >
      {shade === 'other' && (
        <path d="M6 15c3-5 9-2 12-6 .9 2.3 1 4.6.5 6.7-3 4-8 2-11.6 3.1A9 9 0 0 1 6 15Z"
          fill="#e3c4a0" stroke="none" />
      )}
      {(trait === 'bloom' || trait === 'both') && (
        <path d="M6.7 12.4C7.2 9 9.6 4.3 12 4.2c1.8 0 3.5 2 4.7 4.1-2.4-.6-3.8.9-5.2 2.3-1.5 1.5-3 2.3-4.8 1.8Z"
          fill="#f4e7f0" fillOpacity=".93" stroke="#816e83" strokeWidth=".7" strokeDasharray="none" />
      )}
      {(trait === 'speckled' || trait === 'both') && (
        <g fill="#493122" stroke="#f3dfc5" strokeWidth=".45" strokeDasharray="none">
          <circle cx="8.2" cy="14.9" r="1.15" />
          <circle cx="13.1" cy="13.5" r=".95" />
          <circle cx="16.9" cy="11.5" r=".85" />
          <circle cx="16.1" cy="16.6" r="1.2" />
          <circle cx="11" cy="18.6" r="1" />
        </g>
      )}
    </Egg>
  );
}
