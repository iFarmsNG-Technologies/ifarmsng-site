"use client";

import SectionLink from "./SectionLink";

export const INQUIRY_EVENT = "choose-inquiry";

/** Covers its card. Leads to the contact form and chooses the inquiry type there. */
export default function InquiryLink({ type, label }: { type: string; label: string }) {
  const choose = () => window.dispatchEvent(new CustomEvent(INQUIRY_EVENT, { detail: type }));
  return (
    <SectionLink href="/#contact" aria-label={label} onClick={choose}>
      <span aria-hidden="true">↗</span>
    </SectionLink>
  );
}
