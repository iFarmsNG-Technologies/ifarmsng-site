"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * A link to a section of the home page, such as "/#contact". Next.js does not
 * scroll when the address already ends in that section, so do it here: visitors
 * click the same link again after scrolling away.
 */
export default function SectionLink({ href, onClick, ...props }: Props) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    const id = href.split("#")[1];
    if (!id || window.location.hash !== `#${id}`) return;
    if (id === "top") window.scrollTo({ top: 0 });
    else document.getElementById(id)?.scrollIntoView();
  }
  return <Link href={href} onClick={handleClick} {...props} />;
}
