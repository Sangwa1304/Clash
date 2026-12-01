import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const ui = readFileSync(new URL('../src/ui/UIManager.ts', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');

describe('UI scroll containers', () => {
  it('keeps the full fighter roster inside a dedicated vertical scroll area', () => {
    expect(ui).toContain('<div class="fighter-list-scroll">');
    expect(ui).toContain('<div class="fighter-grid">${tilesHtml}</div>');
    expect(styles).toMatch(/\.fighter-list-scroll\s*\{[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.fighter-list-scroll\s*\{[^}]*-webkit-overflow-scrolling:\s*touch/s);
  });

  it('allows settings panels to scroll while the tab bar stays outside the scroll area', () => {
    expect(ui).toContain('<div class="settings-tabs">');
    expect(ui).toContain('<div class="settings-scroll">');
    expect(ui).toContain('${bodyHtml}');
    expect(styles).toMatch(/\.settings-scroll\s*\{[^}]*overflow-y:\s*auto/s);
  });

  it('preserves scroll support in compact and forced-landscape layouts', () => {
    expect(styles).toContain('.fighter-list-scroll {');
    expect(styles).toContain('#app.mobile-locked .fighter-list-scroll');
    expect(styles).toContain('#app.mobile-locked .settings-scroll');
  });
});
