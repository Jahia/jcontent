import {addNode, createSite, deleteSite, enableModule} from '@jahia/cypress';
import {JContent} from '../../page-object';
import {SmallTextField} from '../../page-object/fields';

// Reproduces https://github.com/Jahia/jcontent/issues/3123
describe('The error of the server on a property that two options share (jcontent#3123)', () => {
    const siteKey = 'sharedPropertyErrorSite';
    const firstOption = 'cemix:sharedCodeFirstOption';
    const secondOption = 'cemix:sharedCodeSecondOption';
    const message = 'code accepts digits only';

    // Switches one option on, leaves the other off, types a value that the validator of the server refuses, and saves
    const saveWithOption = (name: string, optionOn: string, optionOff: string) => {
        addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'cent:sharedCodeHost',
            properties: [{name: 'label', value: 'first label'}]
        });
        cy.login();
        const contentEditor = JContent.visit(siteKey, 'en', `content-folders/contents/${name}`).editContent();
        contentEditor.toggleOption(optionOn);
        const field = contentEditor.getField(SmallTextField, `${optionOn}_code`, false);
        field.addNewValue('abc');
        cy.get(`[data-sel-content-editor-field="${optionOff}_code"]`).should('not.exist');
        contentEditor.saveUnchecked();
        // The server refused the value: the banner of the form lists an error
        contentEditor.assertValidationErrorsExists();
        return field;
    };

    before(() => {
        createSite(siteKey);
        enableModule('jcontent-test-module', siteKey);
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('shows the error on the field code when the first option is on', () => {
        saveWithOption('first-option-on', firstOption, secondOption).getErrorMessage().should('contain', message);
    });

    it('shows the error on the field code when the second option is on', () => {
        saveWithOption('second-option-on', secondOption, firstOption).getErrorMessage().should('contain', message);
    });
});
