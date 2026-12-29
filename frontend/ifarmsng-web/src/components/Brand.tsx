import Link from "next/link";

/** The official logo, with white lettering for dark backgrounds. For light ones use logo.svg. */
export default function Brand({ footer = false }: { footer?: boolean }) {
  return (
    <Link className={footer ? "brand brand-footer" : "brand"} href="/#top" aria-label="iFarmsNG home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo-on-dark.svg" alt="" width={110} height={64} />
    </Link>
  );
}
