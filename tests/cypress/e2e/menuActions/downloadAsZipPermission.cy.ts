import {addNode, createRole, createSite, createUser, deleteRole, deleteSite, deleteUser, grantRoles, jfaker} from '@jahia/cypress';
import gql from 'graphql-tag';
import {JContent} from '../../page-object';

// Download as zip goes through /cms/export, which the server allows only with exportAction on the site.
// Two site roles differ only by exportAction, so the user with it is the control for the user without it.
describe('Download as zip permission', () => {
    const prefix = 'dlzipperm';
    const uniq = jfaker.string.alphanumeric({length: 8, casing: 'lower'});
    const siteKey = prefix + uniq;
    const sitePath = `/sites/${siteKey}`;
    const folderName = 'folder' + uniq;
    const password = 'password';
    const basePermissions = ['jcr:all_default', 'jContentAccordions'];
    const withoutExport = {role: prefix + 'noexport' + uniq, user: prefix + 'noexport' + uniq};
    const withExport = {role: prefix + 'export' + uniq, user: prefix + 'export' + uniq};

    const verifyUserPermission = (userName: string, expected: boolean) => {
        cy.apolloClient({username: userName, password}).apollo({
            fetchPolicy: 'no-cache',
            query: gql`
                query userPermission($path: String!) {
                    jcr { nodeByPath(path: $path) { hasPermission(permissionName: "exportAction") } }
                }
            `,
            variables: {path: sitePath}
        }).its('data.jcr.nodeByPath.hasPermission').should('eq', expected);
    };

    const openFolderMenu = (userName: string) => {
        cy.login(userName, password);
        const menu = JContent.visit(siteKey, 'en', 'media/files').switchToListMode()
            .getTable().getRowByName(folderName).contextMenu();
        // The menu shows skeleton items until all its actions have checked their permissions
        menu.get().find('[data-sel-role="menu-item-skeleton"]').should('not.exist');
        return menu;
    };

    before(() => {
        createSite(siteKey, {languages: 'en', templateSet: 'dx-base-demo-templates', serverName: 'localhost', locale: 'en'});
        addNode({parentPathOrId: `${sitePath}/files`, name: folderName, primaryNodeType: 'jnt:folder'});
        createRole({name: withoutExport.role, roleGroup: 'site-role', permissions: basePermissions, privilegedAccess: true});
        createRole({name: withExport.role, roleGroup: 'site-role', permissions: [...basePermissions, 'exportAction'], privilegedAccess: true});
        [withoutExport, withExport].forEach(({role, user}) => {
            createUser(user, password, [{name: 'preferredLanguage', value: 'en'}]);
            grantRoles(sitePath, [role], user, 'USER');
        });
    });

    after(() => {
        cy.logout();
        deleteSite(siteKey);
        [withoutExport, withExport].forEach(({role, user}) => {
            deleteUser(user);
            deleteRole(role);
        });
    });

    it('hides Download as zip from a user without exportAction', () => {
        verifyUserPermission(withoutExport.user, false);
        const menu = openFolderMenu(withoutExport.user);
        menu.shouldNotHaveItem('Download as zip');
    });

    it('shows Download as zip to a user with exportAction', () => {
        verifyUserPermission(withExport.user, true);
        const menu = openFolderMenu(withExport.user);
        menu.shouldHaveItem('Download as zip');
    });
});
