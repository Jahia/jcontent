import fs from 'node:fs';
import path from 'node:path';
import {CloseConfirmationDialog} from '~/ContentEditor/CloseConfirmationDialog';

/**
 * The "Unsaved changes" dialog that `shared/index.ts` re-exports. A module that adds an action to
 * Content Editor opens it before the action discards or overwrites the edits of the form.
 *
 * Nothing inside jContent imports the dialog through the barrel, so no build and no other test
 * reads its export line. A consumer of a barrel without that line gets `undefined` at runtime.
 *
 * The first test imports the module by the path that the barrel names, as
 * `contentEditorFieldExports.spec.js` does. The second test reads the barrel as text, because an
 * import of the barrel costs about 100 s in Jest, as `sidePanelExports.spec.js` states.
 */
describe('the close confirmation dialog export', () => {
    it('exposes the dialog', () => {
        // The dialog is wrapped in React.memo, so it is an object and not a function.
        expect(CloseConfirmationDialog).toBeDefined();
    });

    it('is exported by the barrel', () => {
        const barrel = fs.readFileSync(path.join(__dirname, 'index.ts'), 'utf8');

        expect(barrel).toMatch(/^export \{[^}]*\bCloseConfirmationDialog\b[^}]*\} from '~\/ContentEditor\/CloseConfirmationDialog';$/m);
    });
});
