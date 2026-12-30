import {addNode, createSite, deleteSite, enableModule} from '@jahia/cypress';
import {JContent} from '../../page-object';
import {SmallTextField} from '../../page-object/fields';

// Reproduces https://github.com/Jahia/jcontent/issues/3128
describe('A multiple number field with two ranges (jcontent#3128)', () => {
    const siteKey = 'twoRangesSite';
    const twoRangesField = 'cent:twoRangesMultiple_twoRanges';
    const labelField = 'cent:twoRangesMultiple_label';

    const addTwoRanges = (name: string, values?: string[]) => {
        const properties: {name: string, value?: string, values?: string[]}[] = [{name: 'label', value: 'first label'}];
        if (values) {
            properties.push({name: 'twoRanges', values});
        }

        addNode({parentPathOrId: `/sites/${siteKey}/contents`, name, primaryNodeType: 'cent:twoRangesMultiple', properties});
    };

    const edit = (name: string) => {
        cy.login();
        return JContent.visit(siteKey, 'en', `content-folders/contents/${name}`).editContent();
    };

    before(() => {
        createSite(siteKey);
        enableModule('jcontent-test-module', siteKey);
        addTwoRanges('typed-values');
        // The server accepts the two values together
        addTwoRanges('stored-values', ['-5', '0']);
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('saves two values that fall in two different ranges', () => {
        const contentEditor = edit('typed-values');
        const field = contentEditor.getField(SmallTextField, twoRangesField, true);
        field.addNewValue('-5');
        field.addNewValue('0');
        field.checkValues(['-5', '0']);

        contentEditor.save();
    });

    it('saves a change of another field when the stored values fall in two different ranges', () => {
        const contentEditor = edit('stored-values');
        contentEditor.getField(SmallTextField, twoRangesField, true).checkValues(['-5', '0']);
        contentEditor.getField(SmallTextField, labelField, false).addNewValue('second label');

        contentEditor.save();
    });
});
