import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/index.css', 'utf8');

describe('mobile layout rules', () => {
  it('stacks the game, inputs, and cabinet at phone widths', () => {
    expect(css).toContain('@media(max-width:680px)');
    expect(css).toContain('.main-layout{width:calc(100% - 24px);margin:18px auto 30px;grid-template-columns:1fr');
    expect(css).toContain('.guess-form fieldset{grid-template-columns:1fr');
    expect(css).toContain('.cabinet-column{position:static');
    expect(css).toContain('min-width:320px');
  });
});
