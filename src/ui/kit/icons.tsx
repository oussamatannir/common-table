/* One stroke weight, 20px grid. Decorative: the control around each one carries the name. */
const Icon = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
export const Left = () => <Icon d="M12.5 4.5 7 10l5.5 5.5" />;
export const Right = () => <Icon d="M7.5 4.5 13 10l-5.5 5.5" />;
export const Close = () => <Icon d="M5 5l10 10M15 5 5 15" />;
export const More = () => <Icon d="M4 10h.01M10 10h.01M16 10h.01" />;

/** The logo: a plate with a yolk in it. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="13.5" fill="var(--enamel)" stroke="var(--rim)" strokeWidth="4" />
    <circle cx="16" cy="16" r="6.5" fill="var(--yolk)" />
  </svg>
);

export const Fork = () => (
  <svg className="cutlery" viewBox="0 0 24 120" aria-hidden="true">
    <path d="M5 6v26c0 7 3 10 7 10s7-3 7-10V6M12 6v30M12 42v70" />
  </svg>
);
export const Knife = () => (
  <svg className="cutlery" viewBox="0 0 24 120" aria-hidden="true">
    <path d="M10 112V6c7 6 9 20 8 46l-8 6" />
  </svg>
);
