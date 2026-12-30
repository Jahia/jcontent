import {addNode, createSite, deleteSite, enableModule} from '@jahia/cypress';
import {ContentEditor, JContent} from '../../page-object';
import {SmallTextField} from '../../page-object/fields';

// Reproduces https://github.com/Jahia/jcontent/issues/3124
describe('A DOUBLE field that holds a text that is not a number (jcontent#3124)', () => {
    const siteKey = 'doubleNotANumberSite';
    const doubleField = 'cent:numbers_double';

    const addNumbers = (name: string) => {
        addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'cent:numbers',
            properties: [{name: 'longReq', value: '1'}]
        });
    };

    // Types a minus sign alone in the DOUBLE field, then presses Ctrl+S with the cursor still in the field.
    const typeMinusAndSave = (name: string): ContentEditor => {
        cy.login();
        const contentEditor = JContent.visit(siteKey, 'en', `content-folders/contents/${name}`).editContent();
        const field = contentEditor.getField(SmallTextField, doubleField, false);
        field.addNewValue('-');
        field.get().find('input').should('have.value', '-').type('{ctrl}s', {force: true, scrollBehavior: false});
        return contentEditor;
    };

    before(() => {
        createSite(siteKey);
        enableModule('jcontent-test-module', siteKey);
        addNumbers('numbers-field-error');
        addNumbers('numbers-no-request');
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('shows "Please provide a valid number" on the DOUBLE field', () => {
        const contentEditor = typeMinusAndSave('numbers-field-error');
        contentEditor.getField(SmallTextField, doubleField, false).getErrorMessage('invalidNumber').should('be.visible');
    });

    it('does not send the value to the server', () => {
        const savedValues: string[] = [];
        cy.intercept('POST', '**/modules/graphql', request => {
            const operations = Array.isArray(request.body) ? request.body : [request.body];
            operations
                .filter(operation => operation?.query?.includes('saveNodeProperties'))
                .forEach(operation => savedValues.push(JSON.stringify(operation.variables)));
        });

        typeMinusAndSave('numbers-no-request');

        // The save ran: the form shows either its own error or the error of the server
        cy.get('#dialog-errorBeforeSave, [role="alertdialog"]').should('be.visible');
        cy.wrap(savedValues).should(values => {
            expect(values.filter(value => value.includes('"-"')), 'saves that carry the value -').to.have.length(0);
        });
    });
});
