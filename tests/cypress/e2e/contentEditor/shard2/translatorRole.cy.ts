// Migrated from the legacy Selenium class TranslationRoleTest (Jahia/selenium#1684), FT-001 to FT-004.
// FT-005, the live rendering after a publication in all languages, is in Jahia/jahia-ee.

import {
    addNode,
    BaseComponent,
    Button,
    context,
    createSite,
    createUser,
    deleteUser,
    enableModule,
    getComponentByRole,
    getNodeByPath,
    grantRoles,
    jfaker,
    uploadFile
} from '@jahia/cypress';
import gql from 'graphql-tag';
import {ContentEditor, JContent} from '../../../page-object';
import {TranslateEditor} from '../../../page-object/translateEditor';
import {Field, SmallTextField} from '../../../page-object/fields';

const prefix = 'translatorRole';
const uniqueName = (kind: string) => `${prefix}${kind}${jfaker.string.alphanumeric({length: 8, casing: 'lower'})}`;

const removeStaleFixtures = () => {
    cy.apollo({
        fetchPolicy: 'no-cache',
        query: gql`query staleFixtures($sites: String!, $users: String!) {
            jcr {
                sites: nodesByQuery(query: $sites) { nodes { name } }
                users: nodesByQuery(query: $users) { nodes { name } }
            }
        }`,
        variables: {
            sites: `SELECT * FROM [jnt:virtualsite] WHERE ISDESCENDANTNODE('/sites') AND LOCALNAME() LIKE '${prefix}%'`,
            users: `SELECT * FROM [jnt:user] WHERE ISDESCENDANTNODE('/users') AND LOCALNAME() LIKE '${prefix}%'`
        }
    }).then(result => {
        result.data.jcr.sites.nodes.forEach(({name}) => cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: name}));
        result.data.jcr.users.nodes.forEach(({name}) => deleteUser(name));
    });
};

const propertyValue = (path: string, property: string, language: string): Cypress.Chainable<string> =>
    getNodeByPath(path, [property], language).then(result => {
        const found = result.data.jcr.nodeByPath.properties.find((prop: {name: string}) => prop.name === property);
        return found?.value;
    });

// The fields whose value holds a reference to another node, such as a file of an image
const fileReferencesOf = (path: string): Cypress.Chainable<string[]> =>
    cy.apollo({
        fetchPolicy: 'no-cache',
        query: gql`query fileReferences($path: String!) {
            jcr {
                nodeByPath(path: $path) {
                    children(typesFilter: {types: ["jnt:referenceInField"]}) {
                        nodes { property(name: "j:fieldName") { value } }
                    }
                }
            }
        }`,
        variables: {path}
    }).then(result => result.data.jcr.nodeByPath.children.nodes.map(node => node.property.value));

describe('Translator role', () => {
    const siteKey = uniqueName('site');
    const password = jfaker.internet.password();
    const finnishTranslator = uniqueName('fi');
    const norwegianTranslator = uniqueName('no');
    const contentsPath = `/sites/${siteKey}/contents`;
    const areaPath = `/sites/${siteKey}/home/pagecontent`;
    const imageName = `${prefix}.png`;

    const i18nFields = () => cy.get('[data-sel-content-editor-field][data-sel-i18n="true"]');
    const fieldOf = (name: string) => new ContentEditor().getField(Field, `qant:allFields_${name}`);

    const openInContentEditor = (path: string, language: string, jContentPath: string) => {
        const contentEditor = ContentEditor.visit(path, siteKey, language, jContentPath);
        // The fields render with the form, so wait for it before reading their state
        cy.get('[data-sel-role="submitSave"]').should('be.visible');
        return contentEditor;
    };

    const copyFromFinnish = () => {
        getComponentByRole(Button, 'copyLanguageAction').click();
        const dialog = getComponentByRole(BaseComponent, 'copy-language-dialog');
        // Finnish is the only translated language, so the dialog shows it as a label
        getComponentByRole(BaseComponent, 'from-language-label', dialog).should('contain', 'Finnish');
        getComponentByRole(Button, 'apply-button', dialog).click();
    };

    before(() => {
        removeStaleFixtures();
        createSite(siteKey, {
            languages: 'sv,fi,no',
            templateSet: 'jcontent-test-template',
            serverName: 'localhost',
            locale: 'sv'
        });
        enableModule('qa-module', siteKey);
        uploadFile('/assets/uploadMedia/myfile.png', `/sites/${siteKey}/files`, imageName, 'image/png');
        addNode({parentPathOrId: `/sites/${siteKey}/home`, name: 'pagecontent', primaryNodeType: 'jnt:contentList'});

        createUser(finnishTranslator, password);
        grantRoles(`/sites/${siteKey}`, ['translator-fi'], finnishTranslator, 'USER');
        createUser(norwegianTranslator, password);
        grantRoles(`/sites/${siteKey}`, ['translator-no'], norwegianTranslator, 'USER');
    });

    after(() => {
        cy.logout();
        cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: siteKey});
        deleteUser(finnishTranslator);
        deleteUser(norwegianTranslator);
    });

    it('FT-001: a translator cannot change a language that is not theirs', () => {
        context.tag('multilanguage', 'translator-role', 'other-language-read-only', 'testrail-case-1709030');
        const name = uniqueName('allFields');
        addNode({
            parentPathOrId: contentsPath,
            primaryNodeType: 'qant:allFields',
            name,
            properties: [
                {name: 'smallText', value: jfaker.lorem.words({min: 3, max: 3, safe: true}), language: 'sv'},
                {name: 'textarea', value: jfaker.lorem.sentence({safe: true}), language: 'sv'}
            ]
        });
        cy.loginAndStoreSession(finnishTranslator, password);

        ['sv', 'no'].forEach(language => {
            cy.log(`In ${language}, every i18n field is read-only`);
            openInContentEditor(`${contentsPath}/${name}`, language, 'content-folders/contents');
            i18nFields().should('have.length.greaterThan', 1)
                .each($field => new Field(cy.wrap($field)).isReadOnly());
        });

        cy.log('In fi, the i18n fields are writable');
        openInContentEditor(`${contentsPath}/${name}`, 'fi', 'content-folders/contents');
        fieldOf('smallText').isNotReadOnly();
        fieldOf('textarea').isNotReadOnly();
    });

    it('FT-002: a translator translates a content into their language with "Translate to"', () => {
        context.tag('multilanguage', 'translator-role', 'translate-to', 'testrail-case-1709030');
        const name = uniqueName('allFields');
        const path = `${contentsPath}/${name}`;
        const swedish = {smallText: jfaker.lorem.words({min: 3, max: 3, safe: true}), textarea: jfaker.lorem.sentence({safe: true})};
        const finnish = {smallText: jfaker.lorem.words({min: 3, max: 3, safe: true}), textarea: jfaker.lorem.sentence({safe: true})};
        addNode({
            parentPathOrId: contentsPath,
            primaryNodeType: 'qant:allFields',
            name,
            properties: [
                {name: 'smallText', value: swedish.smallText, language: 'sv'},
                {name: 'textarea', value: swedish.textarea, language: 'sv'}
            ]
        });
        cy.loginAndStoreSession(finnishTranslator, password);

        const translateEditor = TranslateEditor.visitContent(siteKey, 'sv', 'content-folders/contents', name);
        translateEditor.getTranslateLanguageSwitcher().selectLangByValue('fi');
        translateEditor.getTranslateColumn().get().find('.moonstone-loader', {timeout: 10000}).should('not.exist');
        translateEditor.getTranslateField(SmallTextField, 'qant:allFields_smallText').addNewValue(finnish.smallText);
        translateEditor.getTranslateField(Field, 'qant:allFields_textarea').get().find('textarea')
            .clear()
            .type(finnish.textarea);
        translateEditor.save();

        propertyValue(path, 'smallText', 'fi').should('eq', finnish.smallText);
        propertyValue(path, 'textarea', 'fi').should('eq', finnish.textarea);
        propertyValue(path, 'smallText', 'sv').should('eq', swedish.smallText);
        propertyValue(path, 'textarea', 'sv').should('eq', swedish.textarea);
    });

    it('FT-003: a translator copies another language into their language', () => {
        context.tag('multilanguage', 'translator-role', 'copy-language', 'testrail-case-1709030');
        const name = uniqueName('richText');
        const path = `${contentsPath}/${name}`;
        const finnishText = `<p>${jfaker.lorem.sentence({safe: true})}</p>`;
        addNode({
            parentPathOrId: contentsPath,
            primaryNodeType: 'jnt:bigText',
            name,
            properties: [{name: 'text', value: finnishText, language: 'fi'}]
        });
        cy.loginAndStoreSession(norwegianTranslator, password);

        const contentEditor = openInContentEditor(path, 'no', 'content-folders/contents');
        copyFromFinnish();
        contentEditor.save();

        propertyValue(path, 'text', 'no').should('eq', finnishText);
        propertyValue(path, 'text', 'fi').should('eq', finnishText);
    });

    it('FT-004: a rich text copied to another language keeps its image reference', () => {
        context.tag('multilanguage', 'translator-role', 'copy-language-file-reference', 'testrail-case-1709030');
        const name = uniqueName('richText');
        const path = `${areaPath}/${name}`;
        const image = `<img alt="" src="/files/{workspace}/sites/${siteKey}/files/${imageName}" width="168" />`;
        addNode({
            parentPathOrId: areaPath,
            primaryNodeType: 'jnt:bigText',
            name,
            properties: [{name: 'text', value: `<p>${jfaker.lorem.sentence({safe: true})}</p><p>${image}</p>`, language: 'fi'}]
        });
        // The case of QA-6815 needs a stored file reference. A read returns it as a URL, so check the reference node
        fileReferencesOf(path).should('deep.eq', ['text_fi']);
        cy.loginAndStoreSession(norwegianTranslator, password);

        const contentEditor = openInContentEditor(path, 'no', 'pages/home');
        copyFromFinnish();
        contentEditor.save();
        fileReferencesOf(path).should('include', 'text_no');

        JContent.visit(siteKey, 'no', 'pages/home').switchToPageBuilder();
        cy.get('[data-sel-role="page-builder-frame-active"]').its('0.contentDocument.body')
            .find(`[jahiatype="module"][path="${path}"] img`)
            .should('have.attr', 'width', '168')
            .and('have.attr', 'src').and('contain', imageName);
        cy.get('[data-sel-role="page-builder-frame-active"]').its('0.contentDocument.body')
            .find(`[jahiatype="module"][path="${path}"] img`)
            .should($img => {
                // A reference that no longer resolves renders a broken image
                expect(($img[0] as HTMLImageElement).naturalWidth, 'loaded image width').to.be.greaterThan(0);
            });
    });
});
