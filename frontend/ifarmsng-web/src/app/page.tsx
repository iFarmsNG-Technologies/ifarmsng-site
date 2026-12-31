import type { Metadata } from "next";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import GrainDrift from "@/components/GrainDrift";
import Intro from "@/components/Intro";
import Services from "@/components/Services";
import Approach from "@/components/Approach";
import Why from "@/components/Why";
import Impact from "@/components/Impact";
import Partnership from "@/components/Partnership";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import { companyName, siteUrl } from "@/data/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Tells search engines which company the site belongs to. */
const organization = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: companyName,
  alternateName: "iFarmsNG",
  url: siteUrl,
  logo: new URL("/images/logo.svg", siteUrl).href,
});

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: organization }} />
      <Header />
      <GrainDrift>
        <main id="main">
          <Hero />
          <Intro />
          <Services />
          <Approach />
          <Why />
          <Impact />
          <Partnership />
          <Contact />
        </main>
        <Footer />
      </GrainDrift>
    </>
  );
}
