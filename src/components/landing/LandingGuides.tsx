import { ArrowRight } from 'lucide-react';

const guides = [
  {
    href: '/blogg/kopa-hons',
    title: 'Köpa dina första höns',
    description: 'Vad du kan fråga säljaren och titta efter när du väljer din flock.',
    image: '/blog-images/kopa-hons.jpg',
  },
  {
    href: '/blogg/bygga-honshus',
    title: 'Bygga hönshus själv',
    description: 'Mått, ventilation och isolering när du planerar hönornas hem.',
    image: '/blog-images/bygga-honshus.jpg',
  },
  {
    href: '/blogg/bast-honsras-sverige',
    title: 'Vilken hönsras passar dig?',
    description: 'Jämför tolv raser för dig som vill börja med höns i Sverige.',
    image: '/blog-images/chicken-breeds.jpg',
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
                <img src={guide.image} width="640" height="420" alt="" loading="lazy" decoding="async" />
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
