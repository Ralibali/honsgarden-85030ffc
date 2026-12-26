import { ArrowRight } from 'lucide-react';

const guides = [
  {
    href: '/blogg/kopa-hons',
    title: 'Köpa dina första höns',
    description: 'Vad du kan fråga säljaren och titta efter när du väljer din flock.',
    image: 'kopa-hons',
    largeWidth: 740,
  },
  {
    href: '/blogg/bygga-honshus',
    title: 'Bygga hönshus själv',
    description: 'Mått, ventilation och isolering när du planerar hönornas hem.',
    image: 'bygga-honshus',
    largeWidth: 740,
  },
  {
    href: '/blogg/bast-honsras-sverige',
    title: 'Vilken hönsras passar dig?',
    description: 'Jämför tolv raser för dig som vill börja med höns i Sverige.',
    image: 'chicken-breeds',
    largeWidth: 707,
  },
];

export default function LandingGuides() {
  return (
    <section className="yard-guides" aria-labelledby="yard-guides-title">
      <div className="yard-wrap">
        <div className="yard-section-head">
          <h2 id="yard-guides-title">Guider för hönsägare</h2>
          <a href="/blogg">Alla guider <ArrowRight aria-hidden="true" size={17} /></a>
        </div>
        <ul className="yard-guide-list">
          {guides.map((guide) => (
            <li key={guide.href}>
              <a href={guide.href}>
                <img
                  src={`/images/guides/${guide.image}-740.webp`}
                  srcSet={`/images/guides/${guide.image}-400.webp 400w, /images/guides/${guide.image}-740.webp ${guide.largeWidth}w`}
                  sizes="(max-width: 900px) 32vw, 370px"
                  width="740"
                  height="555"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <div>
                  <h3>{guide.title}</h3>
                  <p>{guide.description}</p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
