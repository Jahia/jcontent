import {CloseConfirmationDialog} from '~/ContentEditor/CloseConfirmationDialog';

/**
 * The "Unsaved changes" dialog that `shared/index.ts` re-exports. A module that adds an action to
 * Content Editor opens it before the action discards or overwrites the edits of the form.
 *
 * Imports the module by its path and not through the barrel, as `contentEditorFieldExports.spec.js`
 * does. Nothing inside jContent imports through the barrel, so a move or a rename still builds
 * here, and the consumer gets `undefined` at runtime.
 */
describe('the close confirmation dialog export', () => {
    it('exposes the dialog', () => {
        // The dialog is wrapped in React.memo, so it is an object and not a function.
        expect(CloseConfirmationDialog).toBeDefined();
    });
});
