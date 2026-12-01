import {context, createRole, createSite, createUser, deleteRole, deleteSite, deleteUser, enableModule, grantRoles, jfaker} from '@jahia/cypress';
import gql from 'graphql-tag';
import {JContent} from '../../../page-object';

// The apps of the Additional accordion that the site-admin permissions of a site role list, for a user whose only
// role on the site is that role. Migrated from the Selenium class SiteRoleTest (Jahia/selenium#1685), FT-005.
describe('Site role - apps of the Additional accordion', () => {
    const prefix = 'siteroleapps';
    const uniq = jfaker.string.alphanumeric({length: 8, casing: 'lower'});
    const siteKey = prefix + uniq;
    const roleName = prefix + 'role' + uniq;
    const userName = prefix + 'user' + uniq;
    const noAppsRoleName = prefix + 'noappsrole' + uniq;
    const noAppsUserName = prefix + 'noappsuser' + uniq;
    const password = 'password';

    // The jContent access and site administration access, as the role of FT-003
    const accessPermissions = ['jcr:read_default', 'jContent', 'siteAdministrationAccess'];
    const appPermissions = ['siteAdminLinkChecker', 'siteAdminUrlmapping'];

    const deleteStaleFixtures = () => {
        cy.apollo({
            query: gql`
                query staleFixtures($siteQuery: String!, $roleQuery: String!, $userQuery: String!) {
                    jcr {
                        sites: nodesByQuery(query: $siteQuery) { nodes { name } }
                        roles: nodesByQuery(query: $roleQuery) { nodes { name } }
                        users: nodesByQuery(query: $userQuery) { nodes { name } }
                    }
                }
            `,
            variables: {
                siteQuery: `select * from [jnt:virtualsite] where ischildnode('/sites') and localname() like '${prefix}%'`,
                roleQuery: `select * from [jnt:role] where ischildnode('/roles') and localname() like '${prefix}%'`,
                userQuery: `select * from [jnt:user] where localname() like '${prefix}%'`
            }
        }).then(result => {
            const names = (nodes: {name: string}[]) => nodes.map(node => node.name);
            names(result.data.jcr.sites.nodes).forEach(name => deleteSite(name));
            names(result.data.jcr.roles.nodes).forEach(name => deleteRole(name));
            names(result.data.jcr.users.nodes).forEach(name => deleteUser(name));
        });
    };

    before(() => {
        deleteStaleFixtures();
        createSite(siteKey, {templateSet: 'templates-system', serverName: 'localhost', locale: 'en'});
        // The Link checker app is listed only on a site where its module is installed
        enableModule('linkchecker', siteKey);
        createRole({name: roleName, roleGroup: 'site-role', permissions: [...accessPermissions, ...appPermissions], privilegedAccess: true});
        createUser(userName, password);
        grantRoles(`/sites/${siteKey}`, [roleName], userName, 'USER');
        createRole({name: noAppsRoleName, roleGroup: 'site-role', permissions: accessPermissions, privilegedAccess: true});
        createUser(noAppsUserName, password);
        grantRoles(`/sites/${siteKey}`, [noAppsRoleName], noAppsUserName, 'USER');
    });

    after(() => {
        cy.visit('/cms/logout', {failOnStatusCode: false});
        deleteStaleFixtures();
    });

    it('FT-005: The link checker and SEO permissions list their apps in Additional', () => {
        context.tag('admin', 'site-role', 'additional-apps-permissions', 'testrail-case-2486947');
        cy.visit('/cms/logout', {failOnStatusCode: false});
        cy.login(userName, password);
        const apps = JContent.visit(siteKey, 'en', 'apps').getAccordionItem('apps');
        apps.getTreeItem('linkchecker').get().should('be.visible').and('contain', 'Link checker');
        // SEO groups the Vanity URLs app, which only siteAdminUrlmapping lists. Without it, SEO shows with no child.
        apps.getTreeItem('siteSettingsSeo').get().should('contain', 'SEO');
        apps.expandTreeItem('siteSettingsSeo');
        apps.getTreeItem('siteSettingsSeo/VanityUrls').get().should('be.visible');
    });

    it('FT-005: Without the link checker and SEO permissions, their apps are not listed in Additional', () => {
        context.tag('admin', 'site-role', 'additional-apps-permissions', 'testrail-case-2486947');
        cy.visit('/cms/logout', {failOnStatusCode: false});
        cy.login(noAppsUserName, password);
        const apps = JContent.visit(siteKey, 'en', 'apps').getAccordionItem('apps');

        // SEO still shows, so it proves that the tree is loaded before the checks of what it lacks
        apps.getTreeItem('siteSettingsSeo').get().should('contain', 'SEO');
        apps.shouldNotHaveTreeItem('linkchecker');
        apps.getTreeItem('siteSettingsSeo').get().find('.moonstone-treeView_itemToggle').should('not.exist');
    });
});
