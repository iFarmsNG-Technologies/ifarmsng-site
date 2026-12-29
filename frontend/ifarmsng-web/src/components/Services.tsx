import InquiryLink from "./InquiryLink";
import SectionTop from "./SectionTop";
import { services } from "@/data/content";

export default function Services() {
  return (
    <section className="services section-pad" id="services">
      <div className="container">
        <SectionTop eyebrow="WHAT WE DO" kicker="OUR CAPABILITIES" />
        <div className="section-heading-row">
          <h2>Building value across<br />the <em>agricultural value chain.</em></h2>
          <p>From the first seed to the final destination, we work across connected activities that move agriculture forward.</p>
        </div>
        <div className="service-grid">
          {services.map((s) => (
            <article className="service-card" key={s.title}>
              <div className="service-icon" aria-hidden="true">{s.icon}</div>
              <span className="card-tag">{s.tag}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <InquiryLink type={s.inquiry} label={`Enquire about ${s.label}`} />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
