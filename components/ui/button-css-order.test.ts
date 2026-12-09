/** @jest-environment node */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

// Gedrückt = Schatten weg: das funktioniert nur, wenn die erzeugte CSS-Regel für active:shadow-none NACH
// hover:shadow-md steht (gleiche Spezifität, spätere Regel gewinnt). Tailwind wird in einem eigenen Node-Prozess
// kompiliert, weil das native lightningcss-Modul in der Jest-Umgebung nicht lädt.
describe('Button: Reihenfolge der Schatten-Regeln im erzeugten Tailwind-CSS', () => {
  it('active:shadow-none steht nach hover:shadow-md', () => {
    const root = path.resolve(__dirname, '../..');
    const script = `
      import { compile } from '@tailwindcss/node';
      const c = await compile('@import "tailwindcss/theme"; @import "tailwindcss/utilities";', { base: ${JSON.stringify(root)}, onDependency() {} });
      process.stdout.write(c.build(['active:shadow-none', 'hover:shadow-md']));
    `;
    const css = execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, encoding: 'utf8' });
    const hover = css.indexOf('hover\\:shadow-md');
    const active = css.indexOf('active\\:shadow-none');
    expect(hover).toBeGreaterThan(-1);
    expect(active).toBeGreaterThan(-1);
    expect(active).toBeGreaterThan(hover);
  });
});
