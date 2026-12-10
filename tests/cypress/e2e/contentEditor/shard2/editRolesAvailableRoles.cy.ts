// Migrated from the legacy Selenium class RolesEditorTest (Jahia/selenium#1692), FT-004 to FT-006 and FT-008.
// FT-001 to FT-003, FT-007 and FT-009 to FT-011, the role editor of Roles and permissions, are in Jahia/jahia-ee.

import {
    addNode,
    context,
    createRole,
    createSite,
    createUser,
    deleteRole,
    deleteUser,
    getNodeByPath,
    jfaker,
    setNodeProperty
} from '@jahia/cypress';
import {ContentEditor} from '../../../page-object';
import {staleFixtures} from '../../../utils/staleFixtures';

const prefix = 'rolesFilter';
const {uniqueName, removeStaleFixtures} = staleFixtures(prefix);

// The roles of this spec start with its prefix too, so the next run removes what a failed run left behind
const removeStaleRoles = () => {
    getNodeByPath('/roles', [], '', ['jnt:role']).then(result => {
        result.data.jcr.nodeByPath.children.nodes
            .map(({name}) => name)
            .filter(name => name.startsWith(prefix))
            .forEach(name => deleteRole(name));
    });
};

describe('Edit roles tab: the roles a node offers', () => {
    const siteKey = uniqueName('site');
    const role = uniqueName('role');
    const roleLabel = `Label ${jfaker.lorem.words({min: 2, max: 2, safe: true})}`;
    const user = uniqueName('user');
    const contentsPath = `/sites/${siteKey}/contents`;
    const richText = `${contentsPath}/richtext`;
    const plainText = `${contentsPath}/plaintext`;

    const panel = '#JahiaGxtEditEnginePanel-editroles';
    // The panel titles each role with a span, two levels under the block that holds its users
    const roleSection = (title: string) =>
        cy.contains(`${panel} span`, new RegExp(`^${title}$`), {timeout: 30000}).parent().parent();

    const openEditRoles = (path: string) => {
        const contentEditor = ContentEditor.visit(path, siteKey, 'en', 'content-folders/contents');
        contentEditor.openEditRolesFromModesDropdown();
        cy.get(panel, {timeout: 30000}).should('be.visible');
        // A role every node offers, so that the panel is filled before a check on an absent role
        roleSection('Editor').should('be.visible');
    };

    const shouldNotOfferRole = () => {
        cy.get(panel).should('not.contain.text', roleLabel).and('not.contain.text', role);
    };

    before(() => {
        removeStaleFixtures();
        removeStaleRoles();
        createSite(siteKey, {templateSet: 'templates-system', serverName: 'localhost', locale: 'en', languages: 'en'});
        addNode({
            parentPathOrId: contentsPath,
            name: 'richtext',
            primaryNodeType: 'jnt:bigText',
            properties: [{name: 'text', value: jfaker.lorem.words({min: 3, max: 3, safe: true}), language: 'en'}]
        });
        addNode({
            parentPathOrId: contentsPath,
            name: 'plaintext',
            primaryNodeType: 'jnt:text',
            properties: [{name: 'text', value: jfaker.lorem.words({min: 3, max: 3, safe: true}), language: 'en'}]
        });
        createUser(user, jfaker.internet.password());
        createRole({name: role, roleGroup: 'edit-role', permissions: ['jcr:read_default']});
        setNodeProperty(`/roles/${role}`, 'jcr:title', roleLabel, 'en');
        setNodeProperty(`/roles/${role}`, 'j:nodeTypes', ['jnt:bigText', 'jnt:contentList'], 'en');
    });

    after(() => {
        cy.logout();
        cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: siteKey});
        deleteUser(user);
        removeStaleRoles();
    });

    beforeEach(() => {
        cy.loginAndStoreSession();
    });

    it('FT-004: a role limited to node types is offered on a node of these types', () => {
        context.tag('admin', 'roles-editor', 'nodetype-role-offered', 'testrail-case-2213944');
        openEditRoles(richText);
        roleSection(roleLabel).find('button').contains('Add new users').click();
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
        roleSection(roleLabel).contains('.x-grid3-row', user).should('be.visible');
        cy.get('button.x-btn-text').contains('Save').click();
        cy.get('#JahiaGxtEditEngineTabs', {timeout: 30000}).should('not.exist');

        openEditRoles(richText);
        roleSection(roleLabel).contains('.x-grid3-row', user).should('be.visible');
    });

    it('FT-005: a role limited to node types is not offered on a node of another type', () => {
        context.tag('admin', 'roles-editor', 'nodetype-role-not-offered', 'testrail-case-2213944');
        openEditRoles(plainText);
        shouldNotOfferRole();
    });

    it('FT-006: a hidden role is not listed in the Edit roles tab', () => {
        context.tag('admin', 'roles-editor', 'hidden-role-not-listed', 'testrail-case-2213944');
        setNodeProperty(`/roles/${role}`, 'j:hidden', 'true', 'en');
        openEditRoles(richText);
        shouldNotOfferRole();
    });

    it('FT-008: a deleted role is no longer listed in the Edit roles tab', () => {
        context.tag('admin', 'roles-editor', 'deleted-role-not-listed', 'testrail-case-2213944');
        // The role is shown again first, so that its absence below comes from the deletion
        setNodeProperty(`/roles/${role}`, 'j:hidden', 'false', 'en');
        openEditRoles(richText);
        roleSection(roleLabel).contains('.x-grid3-row', user).should('be.visible');

        deleteRole(role);
        // A visit of the same URL keeps the engine open, so the page reloads first
        cy.reload();
        openEditRoles(richText);
        shouldNotOfferRole();
    });
});
