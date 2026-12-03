import Link from 'next/link';

export function CabinaBrand() {
  return (
    <Link href="/" className="cb-brand" aria-label="Video Wizard · Cabina, inicio">
      <span className="cb-mark" aria-hidden="true" />
      <b>Video Wizard</b>
      <span className="cb-edition">Cabina</span>
    </Link>
  );
}
