// Migrated from the legacy Selenium class ShowUntranslatedContentsTest (Jahia/selenium#1679), FT-001, FT-003 and FT-004.
// FT-002 is covered by the test 'should display no visibility (language), untranslated badges' of contentStatus.cy.ts.

import {addNode, context, createSite, createUser, deleteUser, grantRoles, jfaker} from '@jahia/cypress';
import gql from 'graphql-tag';
import {ContentEditor, JContent} from '../../page-object';

// Every site and user of this spec starts with this prefix, so a run removes what an earlier run left.
const prefix = 'untranslatedStatus';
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
            users: `SELECT * FROM [jnt:user] WHERE LOCALNAME() LIKE '${prefix}%'`
        }
    }).then(result => {
        result.data.jcr.sites.nodes.forEach(({name}) => cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: name}));
        result.data.jcr.users.nodes.forEach(({name}) => deleteUser(name));
    });
};

// One journey, as in the legacy class: each test starts from the state the previous one left.
describe('Page builder - untranslated content status', {testIsolation: false}, () => {
    const siteKey = uniqueName('site');
    const editor = uniqueName('editor');
    const password = jfaker.internet.password({safe: true});
    const areaPath = `/sites/${siteKey}/home/area-main`;
    const eventPath = `${areaPath}/event`;
    const textPath = `${areaPath}/text`;
    // The assertions read the titles and the texts in the rendered page, so they keep their faker form.
    const english = {
        title: jfaker.lorem.words({min: 3, max: 3, safe: true}),
        location: jfaker.location.city(),
        text: jfaker.lorem.sentence({safe: true})
    };
    const french = {
        title: jfaker.lorem.words({min: 3, max: 3, safe: true}),
        location: jfaker.location.city({safe: true}),
        text: jfaker.lorem.sentence({safe: true})
    };
    // A save swaps the two frames of Page Builder, so each query starts again from the active one.
    const activeFrame = () => cy.get('[data-sel-role="page-builder-frame-active"]').its('0.contentDocument.body');
    const moduleOf = (path: string) => activeFrame().find(`[jahiatype="module"][path="${path}"]`);
    const boxOf = (path: string) => activeFrame().find(`[data-sel-role="page-builder-box"][data-jahia-path="${path}"]`);
    const statusSelector = (status: string) => `[data-sel-role="content-status"][data-status-type="${status}"]`;
    const noTranslationBadgeOf = (path: string) => boxOf(path).find(statusSelector('noTranslation'));

    // One query loads the statuses of the whole frame, and the box of the area proves it returned.
    const assertNoTranslationBadge = (path: string) => {
        boxOf(areaPath).should('exist');
        activeFrame().find(`[data-jahia-path="${path}"] ${statusSelector('noTranslation')}`).should('not.exist');
    };

    const editInContentEditor = (path: string) => {
        moduleOf(path).scrollIntoView();
        moduleOf(path).dblclick();
        return new ContentEditor();
    };

    before(() => {
        removeStaleFixtures();
        createSite(siteKey, {
            languages: 'en,fr',
            templateSet: 'dx-base-demo-templates',
            serverName: 'localhost',
            locale: 'en'
        });
        addNode({
            parentPathOrId: `/sites/${siteKey}/home`,
            name: 'area-main',
            primaryNodeType: 'jnt:contentList',
            children: [
                {
                    name: 'event',
                    primaryNodeType: 'jnt:event',
                    properties: [
                        {name: 'jcr:title', language: 'en', value: english.title},
                        {name: 'location', language: 'en', value: english.location},
                        {name: 'eventsType', value: 'consumerShow'}
                    ]
                },
                {
                    name: 'text',
                    primaryNodeType: 'jnt:bigText',
                    properties: [{name: 'text', language: 'en', value: `<p>${english.text}</p>`}]
                }
            ]
        });
        createUser(editor, password);
        grantRoles(`/sites/${siteKey}`, ['editor-in-chief'], editor, 'USER');
        cy.login(editor, password);
    });

    after(() => {
        cy.visit('/cms/logout', {failOnStatusCode: false});
        cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: siteKey});
        deleteUser(editor);
    });

    it('FT-001: shows no untranslated badge in the language of creation', () => {
        context.tag('multilanguage', 'show-untranslated', 'language-of-creation', 'testrail-case-727684');
        JContent.visit(siteKey, 'en', 'pages/home').switchToPageBuilder();

        moduleOf(eventPath).should('contain', english.title);
        moduleOf(textPath).should('contain', english.text);
        assertNoTranslationBadge(eventPath);
        assertNoTranslationBadge(textPath);
    });

    it('FT-003: translating a content with several fields removes its untranslated badge', () => {
        context.tag('multilanguage', 'show-untranslated', 'translate-event', 'testrail-case-727684');
        JContent.visit(siteKey, 'fr', 'pages/home').switchToPageBuilder();
        // The GIVEN of FT-003 is the state that FT-002 describes: both contents carry the badge in French.
        noTranslationBadgeOf(eventPath).should('be.visible').and('contain', 'FR');
        noTranslationBadgeOf(textPath).should('be.visible').and('contain', 'FR');

        const contentEditor = editInContentEditor(eventPath);
        contentEditor.getSmallTextField('jnt:event_jcr:title', false).addNewValue(french.title);
        contentEditor.getSmallTextField('jnt:event_location', false).addNewValue(french.location);
        contentEditor.save();

        moduleOf(eventPath).should('contain', french.title);
        assertNoTranslationBadge(eventPath);
        noTranslationBadgeOf(textPath).should('be.visible').and('contain', 'FR');
    });

    it('FT-004: translating a rich text removes the last untranslated badge of the page', () => {
        context.tag('multilanguage', 'show-untranslated', 'translate-rich-text', 'testrail-case-727684');
        boxOf(textPath).should('contain', 'Nothing to display');

        const contentEditor = editInContentEditor(textPath);
        contentEditor.getRichTextField('jnt:bigText_text').type(french.text);
        contentEditor.save();

        moduleOf(textPath).should('contain', french.text);
        assertNoTranslationBadge(textPath);
        assertNoTranslationBadge(eventPath);
        activeFrame().find(statusSelector('noTranslation')).should('not.exist');
        activeFrame().should('not.contain', 'Nothing to display');
    });
});
