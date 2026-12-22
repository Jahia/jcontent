import {
    abortAllWorkflows,
    addNode,
    createSite,
    createUser,
    deleteSite,
    deleteUser,
    grantRoles,
    jfaker,
    publishAndWaitJobEnding,
    setNodeProperty,
    startWorkflow
} from '@jahia/cypress';
import {JContent} from '../../page-object';
import {GraphqlUtils} from '../../utils/graphqlUtils';

// Reproduces https://github.com/Jahia/jcontent/issues/3095: a content locked by a publication workflow can be cut
// and pasted on another page, and accepting the publication then publishes the move.

const PASSWORD = 'password';
// The area that the template 'simple' draws on this site.
const AREA = 'my-area';
const WORKFLOW = 'jBPM:1-step-publication';

const id = jfaker.string.alphanumeric({length: 8, casing: 'lower', safe: true});
const site = `repro3095${id}`;
const editor = `editor${id}`;
const editorInChief = `chief${id}`;
const pageA = 'repro-a';
const pageB = 'repro-b';
const pagePath = (page: string) => `/sites/${site}/home/${page}`;
const areaPath = (page: string) => `${pagePath(page)}/${AREA}`;
const richText = `${areaPath(pageA)}/rich-text`;

const addPage = (name: string, title: string) => {
    addNode({
        parentPathOrId: `/sites/${site}/home`,
        name,
        primaryNodeType: 'jnt:page',
        properties: [
            {name: 'jcr:title', value: title, language: 'en'},
            {name: 'j:templateName', value: 'simple'}
        ],
        children: [{name: AREA, primaryNodeType: 'jnt:contentList'}]
    });
};

describe('Page builder - cut of a content locked by a publication workflow', () => {
    before(() => {
        createSite(site);
        createUser(editor, PASSWORD);
        createUser(editorInChief, PASSWORD);
        grantRoles(`/sites/${site}`, ['editor'], editor, 'USER');
        grantRoles(`/sites/${site}`, ['editor-in-chief'], editorInChief, 'USER');
        addPage(pageA, 'Repro A');
        addPage(pageB, 'Repro B');
        addNode({
            parentPathOrId: areaPath(pageA),
            name: 'rich-text',
            primaryNodeType: 'jnt:bigText',
            properties: [{name: 'text', value: '<p>v1</p>', language: 'en'}]
        });
        publishAndWaitJobEnding(`/sites/${site}`, ['en']);

        // The editor changes the text and requests its publication, which locks the rich text alone.
        cy.apolloClient({username: editor, password: PASSWORD});
        setNodeProperty(richText, 'text', '<p>v2</p>', 'en');
        startWorkflow(richText, WORKFLOW, 'en');
        cy.apolloClient();
        cy.apollo({queryFile: 'jcontent/cutLockedByWorkflow/lockTypes.graphql', variables: {path: richText}})
            .its('data.jcr.nodeByPath.lockInfo.details')
            .should(details => {
                expect([].concat(details).map(detail => detail.type), 'the workflow locks the rich text').to.include('validation');
            });
    });

    after(() => {
        cy.logout();
        cy.apolloClient();
        abortAllWorkflows();
        deleteSite(site);
        deleteUser(editor);
        deleteUser(editorInChief);
    });

    it('does not offer Cut on a content locked by a publication workflow', () => {
        cy.login(editorInChief, PASSWORD);
        const pageBuilder = JContent.visit(site, 'en', `pages/home/${pageA}`).switchToPageBuilder();
        const menu = pageBuilder.getModule(richText, false).contextMenu(true, false);
        // The lock reaches the menu: Delete is already withheld from a locked content.
        menu.shouldHaveRoleItem('edit');
        menu.get().find('[data-sel-role="menu-item-skeleton"]').should('not.exist');
        menu.shouldNotHaveRoleItem('delete');
        // Expected: Cut is withheld too, or offered disabled.
        menu.get().find('[data-sel-role="cut"]').should($cut => {
            if ($cut.length > 0) {
                expect($cut, 'Cut is disabled').to.have.attr('aria-disabled', 'true');
            }
        });
        menu.close();
    });

    it('refuses to move a content locked by a publication workflow to another page', () => {
        cy.apolloClient({username: editorInChief, password: PASSWORD})
            .apollo({
                mutationFile: 'jcontent/cutLockedByWorkflow/moveNode.graphql',
                variables: {pathOrId: richText, destParentPathOrId: areaPath(pageB)},
                errorPolicy: 'all'
            })
            .should(result => {
                expect(result.errors, 'the move is refused').to.exist.and.not.be.empty;
            });
        cy.apolloClient();
        GraphqlUtils.getNode(richText).should('exist');
        GraphqlUtils.getNode(`${areaPath(pageB)}/rich-text`).should('not.exist');
    });
});
