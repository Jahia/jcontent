import {addNode, createSite, deleteSite, enableModule} from '@jahia/cypress';
import {JContent} from '../../page-object';
import {SmallTextField} from '../../page-object/fields';

// Reproduces https://github.com/Jahia/jcontent/issues/3125
describe('An emptied row of a multiple number field (jcontent#3125)', () => {
    const siteKey = 'emptiedNumberRowSite';
    const name = 'one-range';
    const oneRangeField = 'cent:oneRangeMultiple_oneRange';

    before(() => {
        createSite(siteKey);
        enableModule('jcontent-test-module', siteKey);
        addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'cent:oneRangeMultiple',
            properties: [{name: 'oneRange', values: ['20']}]
        });
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('saves the content when the user empties a row that they typed in', () => {
        cy.login();
        const contentEditor = JContent.visit(siteKey, 'en', `content-folders/contents/${name}`).editContent();
        const field = contentEditor.getField(SmallTextField, oneRangeField, true);
        field.checkValues(['20']);
        field.addNewValue('5');
        field.get().find('input').last().clear();
        field.checkValues(['20', '']);

        contentEditor.save();
    });
});
