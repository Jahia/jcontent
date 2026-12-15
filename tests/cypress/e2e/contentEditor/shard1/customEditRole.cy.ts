import {
    addNode,
    context,
    createRole,
    createSite,
    createUser,
    deleteRole,
    deleteSite,
    deleteUser,
    enableModule,
    getComponentBySelector,
    getNodeByPath,
    grantRoles,
    jfaker,
    publishAndWaitJobEnding
} from '@jahia/cypress';
import {ContentEditor, CreateContent, JContent, SidePanel} from '../../../page-object';
import {ContentTypeSelector} from '../../../page-object/createContent';
import {JContentMenu} from '../../../page-object/jcontentMenu';
import {ChoiceListField, SmallTextField} from '../../../page-object/fields';
import {staleFixtures} from '../../../utils/staleFixtures';

// The Selenium class admin/PermissionsTest of Jahia/selenium#1695; its roles are fixtures, and the RolesEditorTest and RolesTabTest splits cover their screens
const {uniqueName, removeStaleFixtures} = staleFixtures('customeditrole');

describe('Custom edit role', () => {
    const siteKey = uniqueName('site');
    const homePath = `/sites/${siteKey}/home`;
    const pageName = jfaker.internet.domainWord({safe: true});
    const pagePath = `${homePath}/${pageName}`;
    const areaPath = `${pagePath}/my-area`;
    // A page of its own for the creation tests, so the area stays below the limit of 3 items of the template
    const creationPageName = jfaker.internet.domainWord({safe: true});
    const creationAreaPath = `${homePath}/${creationPageName}/my-area`;
    const pageTitle = jfaker.lorem.words(2);
    const eventName = jfaker.internet.domainWord({safe: true});
    const eventTitle = jfaker.lorem.words(2);
    const unpublishedEventName = jfaker.internet.domainWord({safe: true});
    const unpublishedEventTitle = jfaker.lorem.words(2);

    // The engine tabs of the legacy role, without viewHistoryTab, viewMetadataTab, viewLiveRolesTab and viewVisibilityTab
    // viewRolesTab would also grant viewLiveRolesTab, so the role takes its other children one by one
    const engineTabs = [
        'viewContentTab',
        'viewCategoriesTab',
        'viewLayoutTab',
        'viewOptionsTab',
        'viewSeoTab',
        'viewEditRolesTab',
        'viewComponentRightsTab',
        'viewContentTypeRestrictionTab',
        'viewWorkflowTab',
        'viewVersioningTab',
        'viewUsagesTab'
    ];
    const sitePermissions = [
        'jContentAccess',
        'pagesAccordionAccess',
        'pageComposerAccess',
        'editAction',
        'editPageAction',
        'canSeeAdvancedOptionsTab',
        ...engineTabs
    ];
    // With the SEO section shown, a save adds jmix:seoHtmlHead, which needs jcr:nodeTypeManagement
    const nodePermissions = ['jcr:read_default', 'jcr:write_default', 'jcr:nodeTypeManagement_default'];

    // The role of FT-001, FT-002 and FT-005
    const baseRole = uniqueName('base');
    // The same role once root gave it a template, a component permission and publication, and took the Usages tab
    const extendedRole = uniqueName('extended');
    const secondTemplate = 'home';
    // A sub-role of the extended role that gives the Usages tab back
    const subRole = uniqueName('sub');

    const password = jfaker.internet.password();
    const baseEditor = {username: uniqueName('base'), password};
    const extendedEditor = {username: uniqueName('extended'), password};
    const subRoleEditor = {username: uniqueName('sub'), password};

    // Leaves jContent by navigating to the logout URL, so the next login does not race the late requests of the app
    const leaveJContent = () => cy.visit('/cms/logout', {failOnStatusCode: false});

    const openPageInContentEditor = () => {
        const contentEditor = ContentEditor.visit(pagePath, siteKey, 'en', `pages/home/${pageName}`);
        cy.get('[data-sel-role="submitSave"]').should('be.visible');
        return contentEditor;
    };

    const shouldShowSectionsAndAdvancedEntriesOfTheRole = () => {
        // Positive control first: the form rendered its sections
        cy.get('[data-sel-content-editor-fields-group="options"]').scrollIntoView();
        cy.get('[data-sel-content-editor-fields-group="options"]').should('be.visible');
        cy.get('[data-sel-content-editor-fields-group="metadata"]').should('not.exist');
        cy.get('[data-sel-role-dynamic-fieldset="jmix:categorized"]').should('not.exist');

        cy.get('[data-sel-role="sel-view-mode-dropdown"][data-sel-tab]').click();
        cy.get('[data-option-type="group"]').contains('Advanced options').should('be.visible');
        cy.get('[data-sel-role="tab-editroles"]').should('be.visible');
        cy.get('[data-sel-role="tab-workflow"]').should('be.visible');
        cy.get('[data-sel-role="tab-liveroles"]').should('not.exist');
        cy.get('[data-sel-role="sel-view-mode-dropdown"][data-sel-tab]').click();
    };

    // JContent never selects a page for its side panel, so the Usages tab of a page is the one of Content Editor
    const pageSidePanel = () => {
        const sidePanel = new SidePanel().inCE();
        sidePanel.getByRole('tab-details').should('be.visible');
        return sidePanel;
    };

    before(() => {
        removeStaleFixtures();
        createSite(siteKey, {languages: 'en', templateSet: 'jcontent-test-template', serverName: 'localhost', locale: 'en'});
        enableModule('event', siteKey);
        addNode({
            parentPathOrId: homePath,
            name: pageName,
            primaryNodeType: 'jnt:page',
            properties: [
                {name: 'jcr:title', value: pageTitle, language: 'en'},
                {name: 'j:templateName', value: 'simple'}
            ],
            children: [{name: 'my-area', primaryNodeType: 'jnt:contentList', children: [{
                name: eventName,
                primaryNodeType: 'jnt:event',
                properties: [
                    {name: 'jcr:title', value: eventTitle, language: 'en'},
                    {name: 'startDate', type: 'DATE', value: '2026-06-11T00:00:00.000Z'}
                ]
            }]}]
        });
        addNode({
            parentPathOrId: homePath,
            name: creationPageName,
            primaryNodeType: 'jnt:page',
            properties: [
                {name: 'jcr:title', value: jfaker.lorem.words(2), language: 'en'},
                {name: 'j:templateName', value: 'simple'}
            ],
            children: [{name: 'my-area', primaryNodeType: 'jnt:contentList'}]
        });
        // The live page exists before the editor publishes an event into it
        publishAndWaitJobEnding(homePath, ['en']);
        addNode({
            parentPathOrId: areaPath,
            name: unpublishedEventName,
            primaryNodeType: 'jnt:event',
            properties: [
                {name: 'jcr:title', value: unpublishedEventTitle, language: 'en'},
                {name: 'startDate', type: 'DATE', value: '2026-06-11T00:00:00.000Z'}
            ]
        });

        createRole({name: baseRole, roleGroup: 'edit-role', permissions: nodePermissions, sitePermissions, privilegedAccess: true});
        createRole({
            name: extendedRole,
            roleGroup: 'edit-role',
            permissions: [...nodePermissions, 'publish', 'workflow-tasks'],
            sitePermissions: [...sitePermissions.filter(permission => permission !== 'viewUsagesTab'),
                // The create buttons of the Page Builder show only with pasteAction (Jahia/jahia-private#6307)
                `template-${secondTemplate}`,
                'component-jmix_structuredContent',
                'pasteAction'],
            privilegedAccess: true
        });
        addNode({
            parentPathOrId: `/roles/${extendedRole}`,
            name: subRole,
            primaryNodeType: 'jnt:role',
            properties: [
                {name: 'j:roleGroup', value: 'edit-role'},
                {name: 'j:privilegedAccess', type: 'BOOLEAN', value: 'true'}
            ],
            children: [{
                name: 'currentSite-access',
                primaryNodeType: 'jnt:externalPermissions',
                properties: [
                    {name: 'j:path', value: 'currentSite'},
                    {name: 'j:permissionNames', values: ['viewUsagesTab']}
                ]
            }]
        });

        createUser(baseEditor.username, baseEditor.password, [{name: 'preferredLanguage', value: 'en'}]);
        createUser(extendedEditor.username, extendedEditor.password, [{name: 'preferredLanguage', value: 'en'}]);
        createUser(subRoleEditor.username, subRoleEditor.password, [{name: 'preferredLanguage', value: 'en'}]);
        // On the site, so the page tree of jContent shows its root to the user
        grantRoles(`/sites/${siteKey}`, [baseRole], baseEditor.username, 'USER');
        grantRoles(`/sites/${siteKey}`, [extendedRole], extendedEditor.username, 'USER');
        grantRoles(`/sites/${siteKey}`, [subRole], subRoleEditor.username, 'USER');
    });

    afterEach(() => {
        leaveJContent();
    });

    after(() => {
        cy.logout();
        deleteSite(siteKey);
        deleteUser(baseEditor.username);
        deleteUser(extendedEditor.username);
        deleteUser(subRoleEditor.username);
        // Deletes the sub-role with it
        deleteRole(extendedRole);
        deleteRole(baseRole);
    });

    it('FT-001: shows only the sections and advanced entries the role grants', () => {
        context.tag('content-editor', 'permissions', 'metadata', 'editor');
        // Control: root sees the Metadata section and its Categories field set on the same page
        cy.login();
        openPageInContentEditor();
        cy.get('[data-sel-content-editor-fields-group="metadata"]').should('exist');
        cy.get('[data-sel-role-dynamic-fieldset="jmix:categorized"]').should('exist');
        leaveJContent();

        cy.login(baseEditor.username, baseEditor.password);
        openPageInContentEditor();
        shouldShowSectionsAndAdvancedEntriesOfTheRole();
        pageSidePanel().getByRole('tab-usages').should('be.visible');
    });

    it('FT-002: offers only the current template without template permissions', () => {
        context.tag('content-editor', 'permissions', 'editor');
        cy.login(baseEditor.username, baseEditor.password);
        const contentEditor = openPageInContentEditor();
        contentEditor.getField(ChoiceListField, 'jmix:hasTemplateNode_j:templateName').shouldHaveValues(['simple']);
    });

    it('FT-003: offers the template that a template permission grants', () => {
        context.tag('jcontent', 'content-editor', 'permissions', 'editor');
        cy.login(extendedEditor.username, extendedEditor.password);
        const contentEditor = openPageInContentEditor();
        contentEditor.getField(ChoiceListField, 'jmix:hasTemplateNode_j:templateName').shouldHaveValues(['simple', secondTemplate]);
    });

    it('FT-005: saves a new page title with Write', () => {
        context.tag('jcontent', 'jcontent-pages', 'content-editor', 'editor');
        const newTitle = jfaker.lorem.words(3);
        cy.login(baseEditor.username, baseEditor.password);
        const contentEditor = openPageInContentEditor();
        contentEditor.getField(SmallTextField, 'jnt:page_jcr:title').addNewValue(newTitle);
        contentEditor.save();

        const jcontent = JContent.visit(siteKey, 'en', `pages/home/${pageName}`);
        jcontent.getAccordionItem('pages').getTreeItem(pageName).should('contain', newTitle);
        getNodeByPath(pagePath, ['jcr:title'], 'en').then(result => {
            const title = result.data.jcr.nodeByPath.properties.find((property: {name: string}) => property.name === 'jcr:title');
            expect(title.value).to.eq(newTitle);
        });
    });

    it('FT-006: saves a new title of a content and shows it in the Page Builder', () => {
        context.tag('jcontent', 'content-editor', 'edit-mode', 'editor');
        const newTitle = jfaker.lorem.words(3);
        cy.login(extendedEditor.username, extendedEditor.password);
        const contentEditor = ContentEditor.visit(`${areaPath}/${eventName}`, siteKey, 'en', `pages/home/${pageName}`);
        contentEditor.getField(SmallTextField, 'jnt:event_jcr:title').addNewValue(newTitle);
        contentEditor.save();

        const pageBuilder = JContent.visit(siteKey, 'en', `pages/home/${pageName}`).switchToPageBuilder();
        pageBuilder.getModule(`${areaPath}/${eventName}`, false).get().should('contain', newTitle);
    });

    it('FT-007: creates a content of a type its component permission grants', () => {
        context.tag('jcontent', 'edit-mode', 'content-creation', 'permissions', 'editor');
        const newEventTitle = jfaker.lorem.words(3);
        cy.login(extendedEditor.username, extendedEditor.password);
        const pageBuilder = JContent.visit(siteKey, 'en', `pages/home/${creationPageName}`).switchToPageBuilder();
        pageBuilder.getModule(creationAreaPath).getCreateButtons().getButton('New content').click();
        // Event is the one type the role may create, so Content Editor opens on it with no type selector
        const eventEditor = new ContentEditor();
        eventEditor.getTitle().should('contain', 'Event');
        eventEditor.getField(SmallTextField, 'jnt:event_jcr:title').addNewValue(newEventTitle);
        eventEditor.create();

        pageBuilder.refresh().getModule(creationAreaPath).get().should('contain', newEventTitle);
    });

    it('FT-008: does not offer a type whose component permission the role lacks', () => {
        context.tag('edit-mode', 'content-creation', 'permissions', 'editor');
        // Control: root is offered Rich text in the same area
        cy.login();
        let jcontent = JContent.visit(siteKey, 'en', `pages/home/${creationPageName}`);
        jcontent.switchToPageBuilder().getModule(creationAreaPath).getCreateButtons().getButton('New content').click();
        const typeSelector = new CreateContent(jcontent).getContentTypeSelector().searchForContentType('jnt:bigText');
        typeSelector.get().find('[data-sel-role="content-type-tree"] li[data-sel-content-type="jnt:bigText"]').should('exist');
        typeSelector.cancel();
        leaveJContent();

        cy.login(extendedEditor.username, extendedEditor.password);
        jcontent = JContent.visit(siteKey, 'en', `pages/home/${creationPageName}`);
        jcontent.switchToPageBuilder().getModule(creationAreaPath).getCreateButtons().getButton('New content').click();
        // The create button goes straight to the only type the role grants: no type selector, so no Rich text
        new ContentEditor().getTitle().should('contain', 'Event');
        cy.get(ContentTypeSelector.defaultSelector).should('not.exist');
    });

    it('FT-009: publishes a content to live with Publish and Workflow tasks', () => {
        context.tag('jcontent', 'live-mode', 'publication', 'workflow', 'permissions', 'editor');
        cy.login(extendedEditor.username, extendedEditor.password);
        const jcontent = JContent.visit(siteKey, 'en', `pages/home/${pageName}`);
        jcontent.switchToPageBuilder().getModule(`${areaPath}/${unpublishedEventName}`, false).contextMenu();
        getComponentBySelector(JContentMenu, '#menuHolder .moonstone-menu:not(.moonstone-hidden)')
            .submenu('Publish', 'jcontent-publishMenu')
            .selectByRole('publish');
        jcontent.clickPublishNow();
        cy.get('div[id="notistack-snackbar"]').contains('Publication completed').should('be.visible');
        leaveJContent();

        cy.visit(`/cms/render/live/en${pagePath}.html`);
        cy.contains(unpublishedEventTitle).should('be.visible');
    });

    it('FT-010: a sub-role grants the permissions of its parent role and its own', () => {
        context.tag('jcontent', 'jcontent-pages', 'content-editor', 'permissions', 'metadata', 'editor');
        // Control: the parent role alone shows no Usages tab
        cy.login(extendedEditor.username, extendedEditor.password);
        openPageInContentEditor();
        pageSidePanel().getByRole('tab-usages').should('not.exist');
        leaveJContent();

        cy.login(subRoleEditor.username, subRoleEditor.password);
        openPageInContentEditor();
        shouldShowSectionsAndAdvancedEntriesOfTheRole();
        pageSidePanel().getByRole('tab-usages').should('be.visible');
    });
});
