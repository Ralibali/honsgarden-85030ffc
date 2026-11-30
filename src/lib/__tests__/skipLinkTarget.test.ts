import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { longformPages } from '@/data/honsraserContent';
import { renderBreedGuide } from '../../../scripts/render-breed-guides';
import { renderDemoTopicBody, renderHomeTopicBody } from '@/lib/prerenderTopicPages';

const indexHtml = readFileSync('index.html', 'utf8');

describe('skip-to-content target', () => {
  it('index.html har skip-länk till #main-content', () => {
    expect(indexHtml).toContain('href="#main-content"');
    expect(indexHtml).toContain('Hoppa till innehåll');
  });

  it('renderHomeTopicBody gör #main-content fokuserbar med tabindex="-1"', () => {
    const html = renderHomeTopicBody();
    expect(html).toContain('id="main-content"');
    expect(html).toContain('tabindex="-1"');
  });

  it('renderDemoTopicBody gör #main-content fokuserbar med tabindex="-1"', () => {
    const html = renderDemoTopicBody();
    expect(html).toContain('id="main-content"');
    expect(html).toContain('tabindex="-1"');
  });

  it('renderBreedTopicBody gör #main-content fokuserbar med tabindex="-1"', () => {
    const html = renderBreedGuide(longformPages.orpington);
    expect(html).toContain('id="main-content"');
    expect(html).toContain('tabindex="-1"');
  });
});
