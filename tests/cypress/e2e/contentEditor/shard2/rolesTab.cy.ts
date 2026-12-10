// Migrated from the legacy Selenium class RolesTabTest (Jahia/selenium#1688), FT-001 to FT-010.

import {
    addNode,
    addUserToGroup,
    breakAclInheritance,
    context,
    createRole,
    createSite,
    createUser,
    deleteRole,
    deleteUser,
    grantRoles,
    jfaker
} from '@jahia/cypress';
import {ContentEditor, JContent} from '../../../page-object';
import {staleFixtures} from '../../../utils/staleFixtures';

const prefix = 'rolesTab';
const {uniqueName, removeStaleFixtures} = staleFixtures(prefix);

type RolesTab = 'editroles' | 'liveroles';

describe('Roles tabs', () => {
    const siteKey = uniqueName('site');
    const customRole = uniqueName('role');
    const password = jfaker.internet.password();
    const admin = uniqueName('admin');
    const chief = uniqueName('chief');
    const writer = uniqueName('editor');
    const reviewer = uniqueName('reviewer');
    const newcomer = uniqueName('new');
    const chiefOnly = uniqueName('chiefonly');
    const sitePath = `/sites/${siteKey}`;

    const panelOf = (tab: RolesTab) => `#JahiaGxtEditEnginePanel-${tab}`;
    // The panel titles each role with a span, two levels under the block that holds its users
    const roleSection = (tab: RolesTab, role: string) =>
        cy.contains(`${panelOf(tab)} span`, new RegExp(`^${role}$`), {timeout: 30000}).parent().parent();
    const rowsOf = (tab: RolesTab, role: string) => roleSection(tab, role).find('.x-grid3-row');
    // A removed inherited role stays in the list, struck through, beside a restore button
    const isStruck = ($el: JQuery) => $el.add($el.parentsUntil('.x-grid3-row')).toArray()
        .some(element => getComputedStyle(element).textDecorationLine.includes('line-through'));

    const shouldList = (tab: RolesTab, role: string, principal: string) =>
        roleSection(tab, role).contains('.x-grid3-row', principal).contains(principal)
            .should($el => expect(isStruck($el), `${principal} under ${role} is struck through`).to.eq(false));
    const shouldNotList = (tab: RolesTab, role: string, principal: string) =>
        roleSection(tab, role).should($section => {
            expect($section.find(`.x-grid3-row:contains("${principal}")`), `${principal} under ${role}`).to.have.length(0);
        });
    const addButtonsOf = (tab: RolesTab) => cy.get(panelOf(tab))
        .then($panel => $panel.find('button:visible').filter((_, button) => /add new/i.test(button.innerText)));
    const rowButton = (role: string, principal: string) =>
        roleSection('editroles', role).contains('.x-grid3-row', principal).find('button').first();

    const openRolesTab = (contentEditor: ContentEditor, tab: RolesTab) => {
        if (!contentEditor.advancedMode) {
            contentEditor.switchToAdvancedMode();
        }

        if (tab === 'editroles') {
            contentEditor.openEditRolesFromModesDropdown();
        } else {
            contentEditor.openLiveRolesFromModesDropdown();
        }

        cy.get(panelOf(tab), {timeout: 30000}).should('be.visible');
    };

    const openPage = (pagePath: string, tab: RolesTab) =>
        openRolesTab(JContent.visit(siteKey, 'en', `pages/home${pagePath}`).editPage(), tab);

    const addUser = (tab: RolesTab, role: string, user: string) => {
        roleSection(tab, role).find('button').contains('Add new users').click();
        cy.get('#JahiaGxtUserGroupSelect .indigo-search-input', {timeout: 30000}).type(user, {force: true});
        cy.get('#JahiaGxtUserGroupSelect .indigo-search-button button').click({force: true});
        // The picker opens on every user, and the search reloads the grid, which drops a selection made before
        cy.get('#JahiaGxtUserGroupSelect .x-grid3-row', {timeout: 30000}).should($rows => {
            expect($rows, `rows of the search for ${user}`).to.have.length.greaterThan(0);
            expect($rows.toArray().every(row => row.innerText.includes(user)), `rows of the search for ${user}`).to.eq(true);
        });
        cy.contains('#JahiaGxtUserGroupSelect .x-grid3-row', user).find('td').first().click({force: true});
        cy.contains('#JahiaGxtUserGroupSelect .x-grid3-row', user).should('have.class', 'x-grid3-row-selected');
        cy.contains('#JahiaGxtUserGroupSelect button', /^Add$/).click();
        shouldList(tab, role, user);
    };

    const save = () => {
        cy.get('button.x-btn-text').contains('Save').click();
        cy.get('#JahiaGxtEditEngineTabs', {timeout: 30000}).should('not.exist');
    };

    const addPage = (parentPath: string, name: string) => addNode({
        parentPathOrId: parentPath,
        name,
        primaryNodeType: 'jnt:page',
        properties: [
            {name: 'jcr:title', value: name, language: 'en'},
            {name: 'j:templateName', type: 'STRING', value: 'home'}
        ]
    });

    before(() => {
        removeStaleFixtures();
        createSite(siteKey, {templateSet: 'templates-system', serverName: 'localhost', locale: 'en', languages: 'en'});
        addPage(`${sitePath}/home`, 'page');
        addPage(`${sitePath}/home/page`, 'subpage');
        addNode({parentPathOrId: `${sitePath}/home/page/subpage`, name: 'area', primaryNodeType: 'jnt:contentList'});
        addNode({
            parentPathOrId: `${sitePath}/home/page/subpage/area`,
            name: 'item',
            primaryNodeType: 'jnt:text',
            properties: [{name: 'text', value: jfaker.lorem.words({min: 3, max: 3, safe: true}), language: 'en'}]
        });
        addPage(`${sitePath}/home`, 'hidden');
        addPage(`${sitePath}/home/hidden`, 'child');
        createRole({name: customRole, roleGroup: 'edit-role', permissions: ['jcr:read_default']});

        [admin, chief, writer, reviewer, newcomer, chiefOnly].forEach(user => createUser(user, password));
        addUserToGroup(admin, 'site-administrators', siteKey);
        grantRoles(sitePath, ['editor-in-chief', 'jahiapp-user'], chief, 'USER');
        grantRoles(sitePath, ['editor'], writer, 'USER');
        grantRoles(sitePath, ['reviewer'], reviewer, 'USER');
        grantRoles(sitePath, ['reader'], 'users', 'GROUP');
        grantRoles(sitePath, ['reader'], 'guest', 'USER');
        grantRoles(sitePath, ['editor-in-chief'], chiefOnly, 'USER');
        breakAclInheritance(`${sitePath}/home/hidden`);
    });

    after(() => {
        cy.logout();
        cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: siteKey});
        [admin, chief, writer, reviewer, newcomer, chiefOnly].forEach(user => deleteUser(user));
        deleteRole(customRole);
    });

    it('FT-001: the Edit roles tab lists the edit roles granted on the site', () => {
        context.tag('admin', 'roles-tab', 'site-edit-roles', 'testrail-case-2211766');
        cy.login(admin, password);
        openRolesTab(JContent.visit(siteKey, 'en', 'pages/home').editPage(), 'editroles');
        shouldList('editroles', 'Editor in chief', chief);
        shouldList('editroles', 'Editor', writer);
        shouldList('editroles', 'Reviewer', reviewer);
    });

    it('FT-002: a subpage inherits the live roles of the site', () => {
        context.tag('admin', 'roles-tab', 'inherited-live-roles', 'testrail-case-2211766');
        const checkLiveRoles = () => {
            shouldList('liveroles', 'jahiapp-user', chief);
            shouldList('liveroles', 'reader', 'users');
            shouldList('liveroles', 'reader', 'Guest user');
        };

        cy.login(admin, password);
        openPage('/page/subpage', 'liveroles');
        checkLiveRoles();
        addButtonsOf('liveroles').should('have.length.greaterThan', 0);

        cy.log('The editor in chief reads the same list, and cannot change it');
        cy.visit('/cms/logout', {failOnStatusCode: false});
        cy.login(chief, password);
        openPage('/page/subpage', 'liveroles');
        checkLiveRoles();
        addButtonsOf('liveroles').should('have.length', 0);
    });

    it('FT-003: a role added to a user on the site is inherited by its subpages', () => {
        context.tag('admin', 'roles-tab', 'add-role-inherited', 'testrail-case-2211766');
        cy.login(admin, password);
        openPage('', 'editroles');
        addUser('editroles', customRole, newcomer);
        save();

        openPage('/page/subpage', 'editroles');
        shouldList('editroles', customRole, newcomer);
        shouldList('editroles', 'Editor in chief', chief);
        shouldList('editroles', 'Editor', writer);
        shouldList('editroles', 'Reviewer', reviewer);
    });

    it('FT-004: a role removed and a role added on a page apply to its subpages', () => {
        context.tag('admin', 'roles-tab', 'override-inherited-role', 'testrail-case-2211766');
        cy.login(admin, password);
        openPage('/page', 'editroles');
        rowButton('Reviewer', reviewer).click();
        addUser('editroles', 'Editor', reviewer);
        save();

        openPage('/page/subpage', 'editroles');
        shouldList('editroles', 'Editor', reviewer);
        shouldNotList('editroles', 'Reviewer', reviewer);
        shouldList('editroles', 'Editor in chief', chief);
        shouldList('editroles', 'Editor', writer);
        shouldList('editroles', customRole, newcomer);
    });

    it('FT-005: a role added on a page can be removed', () => {
        context.tag('admin', 'roles-tab', 'remove-local-role', 'testrail-case-2211766');
        cy.login(admin, password);
        openPage('/page/subpage', 'editroles');
        addUser('editroles', 'Editor in chief', newcomer);
        save();
        openPage('/page/subpage', 'editroles');
        shouldList('editroles', 'Editor in chief', newcomer);

        rowButton('Editor in chief', newcomer).click();
        save();
        openPage('/page/subpage', 'editroles');
        shouldNotList('editroles', 'Editor in chief', newcomer);
    });

    it('FT-006: an inherited role removed on a page can be restored', () => {
        context.tag('admin', 'roles-tab', 'restore-inherited-role', 'testrail-case-2211766');
        cy.login(admin, password);
        openPage('/page/subpage', 'editroles');
        rowButton('Editor in chief', chief).click();
        save();
        openPage('/page/subpage', 'editroles');
        roleSection('editroles', 'Editor in chief').contains('.x-grid3-row', chief).contains(chief)
            .should($el => expect(isStruck($el), 'removed inherited role is struck through').to.eq(true));

        rowButton('Editor in chief', chief).click();
        save();
        openPage('/page/subpage', 'editroles');
        shouldList('editroles', 'Editor in chief', chief);
    });

    it('FT-007: Break all inheritance drops the inherited roles and keeps the current user', () => {
        context.tag('admin', 'roles-tab', 'break-all-inheritance', 'testrail-case-2211766');
        cy.login(admin, password);
        openPage('/page/subpage', 'editroles');
        cy.get('#JahiaGxtEditEngineTabs button', {timeout: 30000}).contains('Break all inheritance').click();
        save();

        openPage('/page/subpage', 'editroles');
        cy.get(panelOf('editroles')).find('.x-grid3-row').should('have.length', 1);
        shouldList('editroles', 'Editor in chief', admin);

        openPage('/page/subpage', 'liveroles');
        rowsOf('liveroles', 'jahiapp-user').should('have.length', 0);
        rowsOf('liveroles', 'reader').should('have.length', 0);
    });

    // FT-008 and FT-009 run as root: after the break of FT-007, the site administrator can no longer change
    // the roles of the page (Jahia/jahia-private#6268)
    it('FT-008: roles given after a break of inheritance are inherited by the content below', () => {
        context.tag('admin', 'roles-tab', 'roles-after-break', 'testrail-case-2211766');
        cy.login();
        openPage('/page/subpage', 'editroles');
        addUser('editroles', 'Editor in chief', reviewer);
        addUser('editroles', 'Editor', newcomer);
        save();
        openPage('/page/subpage', 'liveroles');
        addUser('liveroles', 'owner', newcomer);
        save();

        const itemPath = `${sitePath}/home/page/subpage/area/item`;
        const itemEditor = ContentEditor.visit(itemPath, siteKey, 'en', 'pages/home/page/subpage');
        openRolesTab(itemEditor, 'editroles');
        shouldList('editroles', 'Editor in chief', reviewer);
        shouldList('editroles', 'Editor', newcomer);
        cy.get('button.x-btn-text').contains('Cancel').click();
        cy.get('#JahiaGxtEditEngineTabs', {timeout: 30000}).should('not.exist');
        openRolesTab(itemEditor, 'liveroles');
        shouldList('liveroles', 'owner', newcomer);
        shouldNotList('liveroles', 'reader', 'users');
        shouldNotList('liveroles', 'reader', 'Guest user');
    });

    it('FT-009: Restore all inheritance brings back the inherited roles and keeps the local ones', () => {
        context.tag('admin', 'roles-tab', 'restore-all-inheritance', 'testrail-case-2211766');
        cy.login();
        openPage('/page/subpage', 'editroles');
        cy.get('#JahiaGxtEditEngineTabs button', {timeout: 30000}).contains('Restore all inheritance').click();
        save();

        openPage('/page/subpage', 'editroles');
        shouldList('editroles', 'Editor in chief', chief);
        shouldList('editroles', 'Editor', writer);
        shouldList('editroles', 'Editor', reviewer);
        shouldList('editroles', customRole, newcomer);
        shouldList('editroles', 'Editor in chief', reviewer);
        shouldList('editroles', 'Editor', newcomer);

        openPage('/page/subpage', 'liveroles');
        shouldList('liveroles', 'jahiapp-user', chief);
        shouldList('liveroles', 'reader', 'users');
        shouldList('liveroles', 'reader', 'Guest user');
        shouldList('liveroles', 'owner', newcomer);
    });

    it('FT-010: a page with broken inheritance is hidden from an editor who had only inherited roles', () => {
        context.tag('admin', 'roles-tab', 'broken-page-hidden-in-jcontent', 'testrail-case-2211766');
        cy.login(chiefOnly, password);
        const pages = JContent.visit(siteKey, 'en', 'pages/home').getAccordionItem('pages');
        pages.expandTreeItem('home');
        // A sibling page that the user reads, so the absence below is not an empty tree
        pages.getTreeItem('page').get().should('be.visible');
        // The tree shows the subpage only under its parent, so this check covers the subpage too
        pages.shouldNotHaveTreeItem('hidden');
    });
});
