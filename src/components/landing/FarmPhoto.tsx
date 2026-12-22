export default function FarmPhoto({ placement }: { placement: 'hero' | 'footer' }) {
  const isHero = placement === 'hero';
  return (
    <picture>
      <source media="(max-width: 600px)" type="image/avif" srcSet="/hero-farm-portrait-v3.avif" width={992} height={1586} />
      <source media="(max-width: 600px)" type="image/webp" srcSet="/hero-farm-portrait-v3.webp" width={992} height={1586} />
      <source type="image/avif" srcSet="/hero-farm-v3.avif" />
      <img
        className={isHero ? 'hero-farm-photo' : 'hg-home-footer__image'}
        src="/hero-farm-v3.webp"
        width={1836}
        height={857}
        alt={isHero ? 'Rött gårdshus med hönsgård i kvällsljus.' : ''}
        {...(isHero ? { fetchpriority: 'high' } : { loading: 'lazy' as const })}
        decoding="async"
      />
    </picture>
  );
}
