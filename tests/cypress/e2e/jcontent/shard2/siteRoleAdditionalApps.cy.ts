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
    const password = 'password';

    // The jContent access and site administration access, as the role of FT-003, plus the permissions of the two apps
    const permissions = ['jcr:read_default', 'jContent', 'siteAdministrationAccess', 'siteAdminLinkChecker', 'siteAdminUrlmapping'];

    const deleteStaleFixtures = () => {
        cy.apollo({
            query: gql`
                query staleFixtures($userQuery: String!) {
                    jcr {
                        sites: nodeByPath(path: "/sites") { children { nodes { name } } }
                        roles: nodeByPath(path: "/roles") { children { nodes { name } } }
                        users: nodesByQuery(query: $userQuery) { nodes { name } }
                    }
                }
            `,
            variables: {userQuery: `select * from [jnt:user] where localname() like '${prefix}%'`}
        }).then(result => {
            const names = (nodes: {name: string}[]) => nodes.map(node => node.name).filter(name => name.startsWith(prefix));
            names(result.data.jcr.sites.children.nodes).forEach(name => deleteSite(name));
            names(result.data.jcr.roles.children.nodes).forEach(name => deleteRole(name));
            names(result.data.jcr.users.nodes).forEach(name => deleteUser(name));
        });
    };

    before(() => {
        deleteStaleFixtures();
        createSite(siteKey, {templateSet: 'templates-system', serverName: 'localhost', locale: 'en'});
        // The Link checker app is listed only on a site where its module is installed
        enableModule('linkchecker', siteKey);
        createRole({name: roleName, roleGroup: 'site-role', permissions, privilegedAccess: true});
        createUser(userName, password);
        grantRoles(`/sites/${siteKey}`, [roleName], userName, 'USER');
    });

    after(() => {
        cy.visit('/cms/logout', {failOnStatusCode: false});
        deleteStaleFixtures();
    });

    it('FT-005: The link checker and SEO permissions list their apps in Additional', () => {
        context.tag('admin', 'site-role', 'additional-apps-permissions', 'testrail-case-2486947');
        cy.visit('/cms/logout', {failOnStatusCode: false});
        cy.login(userName, password);
        const jcontent = JContent.visit(siteKey, 'en', 'pages');

        const apps = jcontent.getAccordionItem('apps');
        apps.click();
        apps.getTreeItem('linkchecker').get().should('be.visible').and('contain', 'Link checker');
        // SEO groups the Vanity URLs app, which only siteAdminUrlmapping lists. Without it, SEO shows with no child.
        apps.getTreeItem('siteSettingsSeo').get().should('contain', 'SEO');
        apps.expandTreeItem('siteSettingsSeo');
        apps.getTreeItem('siteSettingsSeo/VanityUrls').get().should('be.visible');
    });
});
