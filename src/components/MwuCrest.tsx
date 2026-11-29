interface MwuCrestProps {
  size?: number;
  className?: string;
}

/**
 * Official Madda Walabu University circular crest seal.
 */
export function MwuCrest({ size = 40, className = '' }: MwuCrestProps) {
  return (
    <img
      src="/assets/aistudio/MWU_logo_new_fa09e595.jpg"
      alt="Madda Walabu University Official Crest"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`rounded-full object-cover bg-white ring-2 ring-[#E0A800] shrink-0 ${className}`}
    />
  );
}
