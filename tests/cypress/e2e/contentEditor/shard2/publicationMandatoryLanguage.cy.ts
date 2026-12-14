// Migrated from the legacy Selenium class PublicationProcess (Jahia/selenium#1687), FT-001 to FT-003.
// FT-004 to FT-007, the live rule of a mandatory language, are migrated to Jahia/jahia-ee.

import {
    addNode,
    Button,
    context,
    createSite,
    createUser,
    deleteUser,
    getComponentByRole,
    grantRoles,
    jfaker,
    publishAndWaitJobEnding,
    setNodeProperty
} from '@jahia/cypress';
import gql from 'graphql-tag';
import {ContentEditor, JContent} from '../../../page-object';
import {staleFixtures} from '../../../utils/staleFixtures';

const prefix = 'mandatoryLanguage';
const {uniqueName, removeStaleFixtures} = staleFixtures(prefix);

const tooltips = {
    mandatoryLanguageValid: 'Content will be visible in live once published in all the mandatory languages.',
    mandatoryLanguageUnpublishable: 'Content cannot be published in the current language because of a missing mandatory property'
};

describe('Publication of a page with a mandatory language', () => {
    const siteKey = uniqueName('site');
    const homePath = `/sites/${siteKey}/home`;
    const password = jfaker.internet.password();
    const editor = uniqueName('editor');
    const editorInChief = uniqueName('chief');

    const addPage = (name: string, titles: Record<string, string>) => addNode({
        parentPathOrId: homePath,
        name,
        primaryNodeType: 'jnt:page',
        properties: [
            ...Object.entries(titles).map(([language, value]) => ({name: 'jcr:title', value, language})),
            {name: 'j:templateName', type: 'STRING', value: 'simple'}
        ]
    });

    const openInContentEditor = (path: string, language: string) => {
        // Over the page builder, the GWT dialogs of a workflow may open inside its iframe: open the
        // editor over a content folder instead.
        const contentEditor = ContentEditor.visit(path, siteKey, language, 'content-folders/contents');
        // The header badges render with the form, so wait for it before reading them
        cy.get('[data-sel-role="submitSave"]').should('be.visible');
        return contentEditor;
    };

    // The publication badge of the Content Editor header, not the one of jContent behind the editor
    const inContentEditor = (selector: string) => cy.get(ContentEditor.defaultSelector).find(selector);
    const headerStatus = (type: string) => inContentEditor(`[data-sel-role="content-status"][data-status-type="${type}"]`);

    const liveChildrenOfHome = (): Cypress.Chainable<string[]> => cy.apolloClient().apollo({
        fetchPolicy: 'no-cache',
        query: gql`query liveChildren($path: String!) {
            jcr(workspace: LIVE) {
                nodeByPath(path: $path) {
                    children(typesFilter: {types: ["jnt:page"]}) { nodes { name } }
                }
            }
        }`,
        variables: {path: homePath}
    }).then(result => {
        // A failed query must not read as "no child in live"
        expect(result.errors, 'the live workspace answers').to.be.undefined;
        expect(result.data.jcr.nodeByPath, 'the home page is live').not.to.be.null;
        return result.data.jcr.nodeByPath.children.nodes.map((node: {name: string}) => node.name);
    });

    const liveStatus = (language: string, pathInSite: string) => cy.request({
        url: `/cms/render/live/${language}/sites/${siteKey}${pathInSite}.html`,
        failOnStatusCode: false
    }).its('status');

    before(() => {
        removeStaleFixtures();
        createSite(siteKey, {
            languages: 'sv,fi,no',
            templateSet: 'jcontent-test-template',
            serverName: 'localhost',
            locale: 'sv'
        });
        setNodeProperty(`/sites/${siteKey}`, 'j:mandatoryLanguages', ['sv'], 'sv');
        // A home page with no sv title is not valid in the mandatory language, so live would hide it
        Object.entries({sv: 'Hem', fi: 'Koti', no: 'Hjem'}).forEach(([language, title]) => {
            setNodeProperty(homePath, 'jcr:title', title, language);
        });
        publishAndWaitJobEnding(`/sites/${siteKey}`, ['sv', 'fi', 'no']);

        createUser(editor, password);
        grantRoles(`/sites/${siteKey}`, ['editor'], editor, 'USER');
        createUser(editorInChief, password);
        grantRoles(`/sites/${siteKey}`, ['editor-in-chief'], editorInChief, 'USER');
    });

    after(() => {
        cy.logout();
        cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: siteKey});
        deleteUser(editor);
        deleteUser(editorInChief);
    });

    describe('A page translated in fi only', () => {
        const pageName = uniqueName('fionly');
        const pagePath = `${homePath}/${pageName}`;

        before(() => {
            addPage(pageName, {fi: 'Vain suomeksi'});
        });

        it('FT-001: waits for the mandatory language, and a publication in fi publishes nothing', () => {
            context.tag('publication', 'multilanguage', 'mandatory-language', 'status-waits-for-mandatory', 'testrail-case-1865513');
            cy.loginAndStoreSession(editor, password);
            openInContentEditor(pagePath, 'fi');
            headerStatus('warning').should('be.visible')
                .and('have.attr', 'title', tooltips.mandatoryLanguageValid);

            // Jahia/jcontent#3074: "Publish now - fi" is enabled and answers "Publication completed",
            // though core publishes nothing. The publication goes through the API, so a fix of the
            // button does not break this test.
            publishAndWaitJobEnding(pagePath, ['fi']);

            cy.log('Nothing was published: the page is not in the live workspace, and its live URL answers 404');
            liveChildrenOfHome().should('not.include', pageName);
            liveStatus('fi', '/home').should('eq', 200);
            liveStatus('fi', `/home/${pageName}`).should('eq', 404);
        });

        it('FT-002: shows the missing mandatory property in sv, where the page cannot be published', () => {
            context.tag('publication', 'multilanguage', 'mandatory-language', 'status-missing-property', 'testrail-case-1865513');
            cy.loginAndStoreSession(editor, password);
            openInContentEditor(pagePath, 'sv');
            headerStatus('warning').should('be.visible')
                .and('have.attr', 'title', tooltips.mandatoryLanguageUnpublishable);

            // An editor holds no publication permission, so Content Editor never offers "Publish now"
            // to them. A user who can publish gets the action, disabled.
            cy.visit('/cms/logout', {failOnStatusCode: false});
            cy.loginAndStoreSession(editorInChief, password);
            const chiefEditor = openInContentEditor(pagePath, 'sv');
            headerStatus('warning').should('have.attr', 'title', tooltips.mandatoryLanguageUnpublishable);
            chiefEditor.checkButtonStatus('publishAction', false);
        });
    });

    describe('A page with a pending publication in fi', () => {
        const pageName = uniqueName('locked');
        const pagePath = `${homePath}/${pageName}`;

        const lockTypes = (): Cypress.Chainable<string[]> => cy.apolloClient().apollo({
            fetchPolicy: 'no-cache',
            query: gql`query lockTypes($path: String!) {
                jcr { nodeByPath(path: $path) { property(name: "j:lockTypes") { values } } }
            }`,
            variables: {path: pagePath}
        }).then(result => {
            expect(result.errors, 'the lock query answers').to.be.undefined;
            return result.data.jcr.nodeByPath.property?.values ?? [];
        });

        before(() => {
            addPage(pageName, {fi: 'Odottaa julkaisua', sv: 'Väntar på publicering'});
        });

        it('FT-003: locks the page in the other language too', () => {
            context.tag('publication', 'multilanguage', 'mandatory-language', 'workflow-lock-other-language', 'testrail-case-1865513');
            cy.loginAndStoreSession(editor, password);

            // The workflow starts from Content Editor, as an editor starts it. The GraphQL mutation
            // startWorkflow locks the page only, and not its j:translation_fi node.
            openInContentEditor(pagePath, 'fi');
            getComponentByRole(Button, 'startWorkflowMainButton').should('contain', 'fi').click();
            // The publication dashboard of the workflow is a GWT dialog, slow to open on its first use
            cy.contains('.x-window', 'One step publication started by', {timeout: 60000}).should('be.visible');
            // The banner of the workflow and the footer both hold a "Request publication" button
            cy.get('.x-window button').filter((_, button) => button.textContent.trim() === 'Request publication')
                .last().click();
            cy.waitUntil(() => lockTypes().then(types => types.some(type => type.endsWith(':validation'))), {
                errorMsg: 'The publication workflow did not lock the page',
                timeout: 30000,
                interval: 1000
            });
            // The next visit of the same URL changes its hash only: reload, so the editor reads the lock
            cy.reload();

            ['fi', 'sv'].forEach(language => {
                cy.log(`In ${language}, Content Editor shows the page locked by the workflow`);
                openInContentEditor(pagePath, language);
                inContentEditor('[data-sel-role="read-only-badge"]').should('be.visible').and('contain', 'Read-only');
                headerStatus('notPublished').should('be.visible');
                inContentEditor('[data-sel-role="lock-info-badge"]').should('be.visible')
                    .and('contain', 'Locked by a publication workflow');
                cy.get('[data-sel-content-editor-field]').should('have.length.greaterThan', 0)
                    .each($field => expect($field.attr('data-sel-content-editor-field-readonly')).to.eq('true'));

                cy.log(`In ${language}, the sub-pages list shows a padlock on the page`);
                const jcontent = JContent.visit(siteKey, language, 'pages/home').switchToListMode();
                jcontent.getTable().getRowByName(pageName).get()
                    .find('[data-sel-role="locked-content"]').should('be.visible');
            });
        });
    });
});
