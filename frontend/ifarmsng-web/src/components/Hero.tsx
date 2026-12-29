import SectionLink from "./SectionLink";
import RiceField from "./RiceField";
import { season } from "@/data/content";

export default function Hero() {
  return (
    <section className="field">
      <RiceField />
      <div className="field-steps">
        <div className="field-step">
          <div className="container">
            <p className="eyebrow eyebrow-light"><span></span> AGRICULTURE, REIMAGINED</p>
            <h1>Growing Africa&apos;s future,<br /><em>from the ground up.</em></h1>
            <p className="field-copy">
              We combine agricultural expertise, innovation, and technology to create sustainable value
              across the agricultural value chain — connecting farms, markets, and opportunities.
            </p>
            <div className="hero-actions">
              <SectionLink className="button button-gold" href="/#services">Explore Our Operations <span>↗</span></SectionLink>
              <SectionLink className="text-link light-link" href="/#contact">Partner with iFarmsNG <span>→</span></SectionLink>
            </div>
          </div>
        </div>
        {season.map((s) => (
          <div className="field-step" key={s.title}>
            <div className="container">
              <p className="eyebrow eyebrow-light"><span></span> {s.tag}</p>
              <h2>{s.title}</h2>
              <p className="field-copy">{s.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
