import {addNode, createSite, deleteSite, enableModule, getNodeByPath} from '@jahia/cypress';
import {ContentEditor, JContent} from '../../../page-object';
import {SmallTextField} from '../../../page-object/fields';

// Reproduces https://github.com/Jahia/jcontent/issues/3126
describe('The default value of a password field in an option (jcontent#3126)', () => {
    const siteKey = 'passwordOptionDefaultSite';
    const option = 'cemix:passwordOption';
    const secretField = 'cemix:passwordOption_optionSecret';
    const plainField = 'cemix:passwordOption_optionPlain';

    const addHost = (name: string) => {
        addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'cent:passwordOptionHost',
            properties: [{name: 'label', value: 'first label'}]
        });
    };

    // Switches the option on, and checks that the text field of the option got its default value
    const switchOptionOn = (name: string): ContentEditor => {
        cy.login();
        const contentEditor = JContent.visit(siteKey, 'en', `content-folders/contents/${name}`).editContent();
        contentEditor.toggleOption(option);
        contentEditor.getField(SmallTextField, plainField, false).checkValue('abc');
        return contentEditor;
    };

    before(() => {
        createSite(siteKey);
        enableModule('jcontent-test-module', siteKey);
        addHost('password-in-form');
        addHost('password-saved');
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('fills the password field with the default value of its definition', () => {
        const contentEditor = switchOptionOn('password-in-form');
        contentEditor.getField(SmallTextField, secretField, false).get().find('input').should('have.value', 'abc');
    });

    it('stores the default value of the password field on save', () => {
        const contentEditor = switchOptionOn('password-saved');
        contentEditor.save();

        getNodeByPath(`/sites/${siteKey}/contents/password-saved`, ['optionPlain', 'optionSecret']).then(result => {
            const properties = result?.data?.jcr?.nodeByPath?.properties ?? [];
            const valueOf = (propertyName: string) => properties.find(property => property.name === propertyName)?.value;
            expect(valueOf('optionPlain'), 'the text field of the option is stored').to.equal('abc');
            expect(valueOf('optionSecret'), 'the password field of the option is stored').to.be.a('string').and.not.be.empty;
        });
    });
});
