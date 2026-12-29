import Link from "next/link";
import RiceField from "./RiceField";
import { season } from "@/data/content";

export default function Hero() {
  return (
    <section className="field">
      <RiceField steps={season.length + 1} />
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
              <Link className="button button-gold" href="/#services">Explore Our Operations <span>↗</span></Link>
              <Link className="text-link light-link" href="/#contact">Partner with iFarmsNG <span>→</span></Link>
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
