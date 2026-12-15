import fs from 'node:fs';
import path from 'node:path';
import {useHighlightDifferences} from '~/JContent/CompareDialog/useHighlightDifferences';

/**
 * The highlight of "Compare staging vs live" that `shared/index.ts` re-exports. A module that shows
 * two pages side by side, such as a page and one of its versions, marks their differences with it.
 *
 * Nothing inside jContent imports the hook through the barrel, so no build and no other test reads
 * its export line. A consumer of a barrel without that line gets `undefined` at runtime.
 *
 * The first test imports the hook by the path that the barrel names. The second test reads the
 * barrel as text, because an import of the barrel costs about 100 s in Jest, as
 * `sidePanelExports.spec.js` states.
 */
describe('the highlight differences export', () => {
    it('exposes the hook', () => {
        expect(typeof useHighlightDifferences).toBe('function');
    });

    it('is exported by the barrel', () => {
        const barrel = fs.readFileSync(path.join(__dirname, 'index.ts'), 'utf8');

        expect(barrel).toMatch(/^export \{[^}]*\buseHighlightDifferences\b[^}]*\} from '~\/JContent\/CompareDialog\/useHighlightDifferences';$/m);
    });
});
