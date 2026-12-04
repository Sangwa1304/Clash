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
    expect(styles).toContain('#app.mobile-locked .menu-scroll');
  });

  it('provides vertical scroll areas across all menus, stage select, detail panel, and pause modal', () => {
    expect(ui).toContain("this.root.querySelector('#screen-tournament')!");
    expect(ui.match(/<div class="menu-scroll">/g)?.length).toBeGreaterThanOrEqual(4);
    expect(ui).toContain('<div id="pause-hero-info" class="pause-scroll"></div>');
    expect(styles).toMatch(/\.menu-body\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.stage-grid\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.detail-panel\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.pause-scroll\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.title-hero\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s);
    expect(ui).toContain("el.scrollIntoView({ block: 'nearest', inline: 'nearest' })");
  });

  it('includes universe tabs, J1/J2 slot switcher, random pick, and combo preview in the character hub', () => {
    expect(ui).toContain('data-uni-tab=');
    expect(ui).toContain('data-slot-pick="p1"');
    expect(ui).toContain('data-slot-pick="p2"');
    expect(ui).toContain('id="char-random-btn"');
    expect(ui).toContain('class="detail-combos"');
    expect(ui).toContain('UNIVERSE_GROUPS');
  });

  it('renders active hero attacks and button combinations on the combat pause modal', () => {
    expect(ui).toContain('private renderPauseHeroInfo(heroId: FighterId)');
    expect(ui).toContain('this.renderPauseHeroInfo(this.activeCombatP1Id)');
    expect(ui).toContain('<h4>Attaques du héros</h4>');
    expect(ui).toContain('<h4>Combinaisons de touches</h4>');
    expect(ui).toContain('<h4>Enchaînements recommandés</h4>');
    expect(ui).toContain('this.formatComboSequence(c.sequence)');
  });
});

