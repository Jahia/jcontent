import {
    addNode,
    addUserToGroup,
    context,
    createGroup,
    createSite,
    createUser,
    deleteSite,
    deleteUser,
    grantRoles,
    jfaker,
    revokeRoles
} from '@jahia/cypress';
import gql from 'graphql-tag';
import {ContentEditor, CreateContent, JContent, JContentPageBuilder} from '../../page-object';

// The editor role given to two site groups on a page, and removed for one group on an area or a content,
// from the Selenium class editEngine/PermissionsTest (Jahia/selenium#1709).
describe('Editor role of a group on a page, an area and a content', () => {
    const prefix = 'grouproles';
    const siteKey = prefix + jfaker.internet.domainWord({safe: true}).replace(/[^a-z0-9]/gi, '');
    const sitePath = `/sites/${siteKey}`;
    const pagePath = `${sitePath}/home/three-areas`;
    const area = (n: number) => `${pagePath}/area-${n}`;
    const richTextPath = `${area(1)}/rich-text`;
    const groupA = `${prefix}_a_${jfaker.internet.username({safe: true})}`;
    const groupB = `${prefix}_b_${jfaker.internet.username({safe: true})}`;
    const newUser = (label: string) => ({
        username: `${prefix}_${label}_${jfaker.internet.username({safe: true})}`,
        password: jfaker.internet.password()
    });
    // A member of group A only, of group B only, and of both groups
    const memberA = newUser('a');
    const memberB = newUser('b');
    const memberAB = newUser('ab');
    const users = [memberA, memberB, memberAB];

    const deleteStaleFixtures = () => {
        cy.apollo({
            fetchPolicy: 'no-cache',
            query: gql`
                query staleFixtures($userQuery: String!) {
                    jcr {
                        sites: nodeByPath(path: "/sites") { children { nodes { name } } }
                        users: nodesByQuery(query: $userQuery) { nodes { name } }
                    }
                }
            `,
            variables: {userQuery: `select * from [jnt:user] where localname() like '${prefix}%'`}
        }).then(result => {
            const names = (nodes: {name: string}[]) => nodes.map(node => node.name).filter(name => name.startsWith(prefix));
            names(result.data.jcr.sites.children.nodes).forEach(name => deleteSite(name));
            names(result.data.jcr.users.nodes).forEach(name => deleteUser(name));
        });
    };

    // Leaves jContent by navigating to the logout URL, so that no late request of the app sets a guest session
    // cookie over the one of the next login.
    const leaveJContent = () => cy.visit('/cms/logout', {failOnStatusCode: false});

    const openPageBuilder = (user: {username: string, password: string}): JContentPageBuilder => {
        cy.login(user.username, user.password);
        return JContent.visit(siteKey, 'en', 'pages/home/three-areas').switchToPageBuilder();
    };

    // An area shows a create button only when the user may add a child node to it
    const shouldHaveCreateButton = (jcontent: JContentPageBuilder, path: string) => {
        const module = jcontent.getModule(path);
        module.getCreateButtons().getButton('New content').should('be.visible');
        // The selector that shouldHaveNoCreateButton finds empty, found here
        module.get().invoke('attr', 'id').then(id => {
            jcontent.iframe().get().find(`[jahiatype="createbuttons"][data-jahia-parent="${id}"]`).should('exist');
        });
    };

    // Call it after shouldHaveCreateButton on another area of the same page, so that the page has drawn its create
    // buttons. Without jcr:addChildNodes on the area, the render leaves out its placeholder, and no create button
    // of the page belongs to the area.
    const shouldHaveNoCreateButton = (jcontent: JContentPageBuilder, path: string) => {
        const module = jcontent.getModule(path);
        module.get().find('[jahiatype="module"][type="placeholder"]').should('not.exist');
        module.get().invoke('attr', 'id').then(id => {
            jcontent.iframe().get().find(`[jahiatype="createbuttons"][data-jahia-parent="${id}"]`).should('not.exist');
        });
    };

    const createRichText = (jcontent: JContentPageBuilder, path: string, text: string) => {
        jcontent.getModule(path).getCreateButtons().getButton('New content').click();
        const contentEditor = new CreateContent(jcontent).getContentTypeSelector()
            .searchForContentType('jnt:bigText').selectContentType('jnt:bigText').create();
        contentEditor.getRichTextField('jnt:bigText_text').type(text);
        contentEditor.create();
    };

    const shouldShowText = (user: {username: string, password: string}, path: string, text: string) => {
        leaveJContent();
        openPageBuilder(user).getModule(path).get().should('contain', text);
    };

    const editRichText = (user: {username: string, password: string}, text: string) => {
        const jcontent = openPageBuilder(user);
        jcontent.getModule(richTextPath, false).doubleClick();
        const contentEditor = new ContentEditor();
        contentEditor.getRichTextField('jnt:bigText_text').clear();
        contentEditor.getRichTextField('jnt:bigText_text').type(text);
        contentEditor.save();
        shouldShowText(user, area(1), text);
    };

    before(() => {
        deleteStaleFixtures();
        createSite(siteKey, {languages: 'en', templateSet: 'jcontent-test-template', serverName: 'localhost', locale: 'en'});
        addNode({
            parentPathOrId: `${sitePath}/home`,
            name: 'three-areas',
            primaryNodeType: 'jnt:page',
            properties: [
                {name: 'jcr:title', value: 'Three areas', language: 'en'},
                {name: 'j:templateName', value: 'threeAreas'}
            ],
            children: [1, 2, 3].map(n => ({name: `area-${n}`, primaryNodeType: 'jnt:contentList'}))
        });
        addNode({
            parentPathOrId: area(1),
            name: 'rich-text',
            primaryNodeType: 'jnt:bigText',
            properties: [{name: 'text', value: jfaker.lorem.sentence({safe: true}), language: 'en'}]
        });
        createGroup(groupA, false, siteKey);
        createGroup(groupB, false, siteKey);
        users.forEach(user => createUser(user.username, user.password, [{name: 'preferredLanguage', value: 'en'}]));
        addUserToGroup(memberA.username, groupA, siteKey);
        addUserToGroup(memberB.username, groupB, siteKey);
        addUserToGroup(memberAB.username, groupA, siteKey);
        addUserToGroup(memberAB.username, groupB, siteKey);

        // On the page, both groups are editors. On area 2, group A loses the role, and on area 1 group B does.
        grantRoles(pagePath, ['editor'], groupA, 'GROUP');
        grantRoles(pagePath, ['editor'], groupB, 'GROUP');
        revokeRoles(area(2), ['editor'], groupA, 'GROUP');
        revokeRoles(area(1), ['editor'], groupB, 'GROUP');
        // On the rich text of area 1, group A loses the role, and the members of one group only get it back
        revokeRoles(richTextPath, ['editor'], groupA, 'GROUP');
        grantRoles(richTextPath, ['editor'], memberA.username, 'USER');
        grantRoles(richTextPath, ['editor'], memberB.username, 'USER');
    });

    afterEach(() => {
        leaveJContent();
    });

    after(() => {
        cy.apolloClient();
        deleteSite(siteKey);
        users.forEach(user => deleteUser(user.username));
    });

    it('lets a member of a group with the editor role on a page create content in its areas', () => {
        context.tag('jcontent', 'edit-mode', 'content-creation', 'permissions', 'editor');
        const texts = [jfaker.lorem.sentence({safe: true}), jfaker.lorem.sentence({safe: true})];

        createRichText(openPageBuilder(memberA), area(1), texts[0]);
        leaveJContent();
        createRichText(openPageBuilder(memberA), area(3), texts[1]);

        shouldShowText(memberA, area(1), texts[0]);
        shouldShowText(memberA, area(3), texts[1]);
    });

    it('hides the create button of an area where the group of the user lost the editor role', () => {
        context.tag('jcontent', 'edit-mode', 'permissions', 'editor');
        let jcontent = openPageBuilder(memberA);
        shouldHaveCreateButton(jcontent, area(1));
        shouldHaveCreateButton(jcontent, area(3));
        shouldHaveNoCreateButton(jcontent, area(2));
        leaveJContent();

        jcontent = openPageBuilder(memberB);
        shouldHaveCreateButton(jcontent, area(2));
        shouldHaveCreateButton(jcontent, area(3));
        shouldHaveNoCreateButton(jcontent, area(1));
    });

    it('keeps an area for a user in two groups when only one of the groups lost the editor role there', () => {
        context.tag('edit-mode', 'content-creation', 'permissions', 'editor');
        const texts = [1, 2, 3].map(() => jfaker.lorem.sentence({safe: true}));

        [1, 2, 3].forEach(n => {
            createRichText(openPageBuilder(memberAB), area(n), texts[n - 1]);
            leaveJContent();
        });

        [1, 2, 3].forEach(n => shouldShowText(memberAB, area(n), texts[n - 1]));
    });

    it('lets a user given the editor role on a content edit it after their group lost the role there', () => {
        context.tag('jcontent', 'edit-mode', 'content-editor', 'permissions', 'editor');
        editRichText(memberA, jfaker.lorem.sentence({safe: true}));
    });

    it('opens read-only a content where both groups of the user lost the editor role', () => {
        context.tag('edit-mode', 'content-editor', 'permissions', 'editor');
        const jcontent = openPageBuilder(memberAB);
        jcontent.getModule(richTextPath, false).doubleClick();
        const contentEditor = new ContentEditor();
        cy.get('div[data-sel-role="read-only-badge"]').should('be.visible');
        contentEditor.getRichTextField('jnt:bigText_text').getEditor().its('readOnly').should('eq', true);
        contentEditor.checkButtonStatus('submitSave', false);
    });

    it('lets a member of a group that lost the editor role on an area edit a content of that area given to them', () => {
        context.tag('edit-mode', 'content-editor', 'permissions');
        editRichText(memberB, jfaker.lorem.sentence({safe: true}));
    });
});
