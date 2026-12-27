import { useState, type CSSProperties, type Ref } from 'react';

export type PlateState = 'idle' | 'chosen' | 'refused' | 'served' | 'loading';

/** Bigger plate, more kcal. 1 is a 650 kcal meal or more. */
export const plateScale = (kcal: number) => Math.min(1, Math.max(0.76, (kcal / 650) ** 0.6));

export interface PlateProps {
  /** Photo at ./meals/<slug>.webp. Omit for an empty plate. */
  slug?: string;
  name?: string;
  /** Sizes the plate and, with showKcal, prints on the rim. */
  kcal?: number;
  showKcal?: boolean;
  state?: PlateState;
  /** A px number, or leave out to fill the parent (the parent needs `container-type: size`). */
  size?: number;
  ref?: Ref<HTMLSpanElement>;
}

export function Plate({ slug, name, kcal, showKcal, state = 'idle', size, ref }: PlateProps) {
  const [missing, setMissing] = useState<string | null>(null);
  const scale = kcal && size === undefined ? plateScale(kcal) : 1;
  const style = { '--s': scale, ...(size === undefined ? null : { '--plate': `${size}px` }) } as CSSProperties;
  const kind = !slug ? 'plate-empty' : missing === slug ? 'plate-missing' : '';
  return (
    <span ref={ref} className={`plate ${kind} is-${state}`} style={style}>
      <span className="food">
        {slug && missing !== slug && <img src={`./meals/${slug}.webp`} alt="" draggable={false} onError={() => setMissing(slug)} />}
        {slug && missing === slug && <span className="initial" aria-hidden="true">{name?.[0]}</span>}
      </span>
      {showKcal && kcal !== undefined && <span className="kc">{kcal}<span className="sr"> kcal</span></span>}
      {state === 'served' && <span className="sr">, served</span>}
    </span>
  );
}
