import {addNode, Button, createSite, createUser, deleteNode, deleteSite, deleteUser, enableModule, getComponentByRole, getComponentBySelector, grantRoles, lockNode} from '@jahia/cypress';
import gql from 'graphql-tag';
import {JContent} from '../../page-object';
import {Picker} from '../../page-object/picker';

describe('Bulk actions: tag, categorize, replace a value', () => {
    const siteKey = 'bulkActionsSite';
    const categoriesPath = '/sites/systemsite/categories';
    const names = ['bulk-a', 'bulk-b', 'bulk-c'];
    const paths = names.map(name => `/sites/${siteKey}/contents/${name}`);
    const editor = {username: 'bulkActionsEditor', password: 'password'};
    const lockNames = ['bulk-lock-a', 'bulk-lock-b', 'bulk-locked'];

    const visitAndSelect = (selected: string[]) => {
        const jcontent = JContent.visit(siteKey, 'en', 'content-folders/contents').switchToListMode();
        selected.forEach(name => jcontent.getTable().selectRowByName(name));
        return jcontent;
    };

    const openBulkEntry = (key: string) => {
        cy.get('.moonstone-loader').should('not.exist');
        getComponentBySelector(Button, '.moonstone-header button[data-sel-role="bulkActionsMenu"]').click();
        cy.get(`li[data-sel-role="${key}"]`).should('be.visible').click();
    };

    // Asks only what the property holds: `value` on a multiple property, or `refNodes` on a
    // non-reference one, is an error for the server.
    const read = (property: string, kind: 'value' | 'values' | 'ref' | 'refs', at = paths) => {
        const selections = {value: 'value', values: 'values', ref: 'refNode { name }', refs: 'refNodes { name }'};
        return cy.apollo({
            query: gql(`query($paths: [String!]!, $property: String!) {
                jcr { nodesByPath(paths: $paths) { name property(name: $property, language: "en") { ${selections[kind]} } } }
            }`),
            variables: {paths: at, property},
            fetchPolicy: 'no-cache'
        }).its('data.jcr.nodesByPath').then(nodes => Object.fromEntries(nodes.map(node => {
            if (kind === 'refs') {
                return [node.name, (node.property?.refNodes || []).map(ref => ref.name)];
            }

            if (kind === 'ref') {
                return [node.name, node.property?.refNode?.name ?? null];
            }

            return [node.name, node.property?.[kind] ?? null];
        })));
    };

    const chooseMode = (fieldKey: string, mode: string) => {
        cy.get(`#bulk-values-mode-${fieldKey}-${mode}`).check({force: true});
    };

    // As a user does it: click the field, type, wait for the option that creates the tag to be
    // visible - not cut off by the body of the dialog - and press Enter.
    const addTag = (tag: string) => {
        cy.get('[data-sel-role="bulk-values-picker"]').contains('Type to add tag').click();
        cy.focused().type(tag, {delay: 100, force: true});
        cy.get('[id^="react-select-"][id*="-option-"]', {timeout: 10000}).contains(tag).should('be.visible');
        cy.focused().type('{enter}', {force: true});
        cy.get('[data-sel-role="bulk-values-picker"]').should('contain', tag);
    };

    // The row of a field in the Replace values dialog, counted from 0.
    const chooseField = (row: number, name: string) => {
        cy.get('[data-sel-role="bulk-replace-row"]').eq(row).find('[data-sel-role="bulk-replace-field"]').click();
        cy.get('.moonstone-menu:not(.moonstone-hidden) li').contains(name).click();
    };

    const applyReplace = () => {
        cy.get('[data-sel-role="bulk-replace-apply"]').should('not.be.disabled').click();
        cy.get('[data-sel-role="bulk-replace-dialog"]').should('not.exist');
    };

    const addNodes = (primaryNodeType: string, nodes: {[name: string]: object[]}) => {
        Object.entries(nodes).forEach(([name, properties]) => addNode({parentPathOrId: `/sites/${siteKey}/contents`, name, primaryNodeType, properties}));
        return Object.keys(nodes).map(name => `/sites/${siteKey}/contents/${name}`);
    };

    const apply = (fieldKey: string) => {
        cy.get('[data-sel-role="bulk-values-apply"]').should('not.be.disabled').click();
        cy.get(`[data-sel-role="bulk-values-dialog-${fieldKey}"]`).should('not.exist');
    };

    before(() => {
        createSite(siteKey, {templateSet: 'dx-base-demo-templates', serverName: 'localhost', locale: 'en'});
        enableModule('jcontent-test-module', siteKey);
        names.forEach(name => addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'jnt:bigText',
            properties: [{name: 'text', value: `<p>${name}</p>`, language: 'en'}]
        }));
        addNode({
            parentPathOrId: categoriesPath,
            name: 'bulkcatone',
            primaryNodeType: 'jnt:category',
            properties: [{name: 'jcr:title', language: 'en', value: 'bulkcatone'}]
        });
        createUser(editor.username, editor.password);
        grantRoles(`/sites/${siteKey}`, ['editor-in-chief'], editor.username, 'USER');
    });

    beforeEach(() => {
        cy.loginAndStoreSession();
    });

    after(() => {
        deleteSite(siteKey);
        deleteNode(`${categoriesPath}/bulkcatone`);
        deleteUser(editor.username);
        cy.logout();
    });

    it('adds a tag to every selected item', () => {
        visitAndSelect(names);
        openBulkEntry('bulkTag');
        chooseMode('tag', 'add');
        addTag('bulkadd');
        apply('tag');

        read('j:tagList', 'values').should('deep.equal', {'bulk-a': ['bulkadd'], 'bulk-b': ['bulkadd'], 'bulk-c': ['bulkadd']});
    });

    it('replaces the tags of two items and leaves the third one alone', () => {
        visitAndSelect(names.slice(0, 2));
        openBulkEntry('bulkTag');
        chooseMode('tag', 'replace');
        addTag('bulkreplaced');
        apply('tag');

        read('j:tagList', 'values').should('deep.equal', {'bulk-a': ['bulkreplaced'], 'bulk-b': ['bulkreplaced'], 'bulk-c': ['bulkadd']});
    });

    it('removes a tag', () => {
        visitAndSelect(names);
        openBulkEntry('bulkTag');
        chooseMode('tag', 'remove');
        addTag('bulkadd');
        apply('tag');

        read('j:tagList', 'values').should('deep.equal', {'bulk-a': ['bulkreplaced'], 'bulk-b': ['bulkreplaced'], 'bulk-c': null});
    });

    it('adds a category to every selected item', () => {
        visitAndSelect(names);
        openBulkEntry('bulkCategorize');
        chooseMode('categorize', 'add');
        cy.get('[data-sel-role="bulk-values-picker"] [data-sel-role="choice-tree"] [role="listbox"]').should('be.visible').click();
        cy.get('[data-sel-role="choice-tree"] menu').contains('li', 'bulkcatone').find('[role="checkbox"]').should('be.visible').click();
        // A click outside of the list closes it; Escape would close the dialog with it. The list
        // and the navigation cover parts of the overlay, so the click is sent to the overlay itself.
        cy.get('.moonstone-menu_overlay').click({force: true});
        apply('categorize');

        read('j:defaultCategory', 'refs').should('deep.equal', {'bulk-a': ['bulkcatone'], 'bulk-b': ['bulkcatone'], 'bulk-c': ['bulkcatone']});
    });

    it('replaces the value of a field on every selected item', () => {
        visitAndSelect(names);
        openBulkEntry('bulkReplaceValue');
        cy.get('[data-sel-role="bulk-replace-dialog"]').should('be.visible');
        cy.get('[data-sel-role="bulk-replace-field"]').click();
        cy.get('.moonstone-menu:not(.moonstone-hidden) li').contains('text').click();
        cy.get('#bulk-replace-value-0').type('replaced', {force: true});
        cy.get('[data-sel-role="bulk-replace-language"]').should('be.visible');
        cy.get('[data-sel-role="bulk-replace-apply"]').should('not.be.disabled').click();
        cy.get('[data-sel-role="bulk-replace-dialog"]').should('not.exist');

        read('text', 'value').should('deep.equal', {'bulk-a': 'replaced', 'bulk-b': 'replaced', 'bulk-c': 'replaced'});
    });

    it('ignores the locked item, lists it with the explanation, and saves the others', () => {
        lockNames.forEach(name => addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'jnt:bigText',
            properties: [{name: 'text', value: 'before', language: 'en'}]
        }));
        // Root holds the lock: the editor who runs the bulk action cannot write this item.
        lockNode(`/sites/${siteKey}/contents/bulk-locked`);

        cy.logout();
        cy.loginAndStoreSession(editor.username, editor.password);
        visitAndSelect(lockNames);
        openBulkEntry('bulkReplaceValue');
        cy.get('[data-sel-role="bulk-replace-field"]').click();
        cy.get('.moonstone-menu:not(.moonstone-hidden) li').contains('text').click();
        cy.get('#bulk-replace-value-0').type('after', {force: true});
        cy.get('[data-sel-role="bulk-replace-apply"]').should('not.be.disabled').click();

        cy.get('[data-sel-role="bulk-result-dialog"]').should('be.visible');
        cy.get('[data-sel-role="bulk-result-ignored-item"]').should('have.length', 1);
        cy.get('[data-sel-role="bulk-result-ignored-item-explanation"]').invoke('text').should('not.be.empty');
        cy.get('[data-sel-role="bulk-result-ignored-item-reason"]').invoke('text').should('not.be.empty');
        cy.get('[data-sel-role="bulk-result-failure"]').should('not.exist');
        cy.get('[data-sel-role="bulk-result-close"]').click();
        cy.get('[data-sel-role="bulk-result-dialog"]').should('not.exist');
        cy.logout();

        cy.apollo({
            query: gql(`query($paths: [String!]!) {
                jcr { nodesByPath(paths: $paths) { name property(name: "text", language: "en") { value } } }
            }`),
            variables: {paths: lockNames.map(name => `/sites/${siteKey}/contents/${name}`)},
            fetchPolicy: 'no-cache'
        }).its('data.jcr.nodesByPath')
            .then(nodes => Object.fromEntries(nodes.map(node => [node.name, node.property?.value])))
            .should('deep.equal', {'bulk-lock-a': 'after', 'bulk-lock-b': 'after', 'bulk-locked': 'before'});
    });

    it('sets two fields of every selected item in one run', () => {
        const at = addNodes('cent:testJsonOverrides', {
            'bulk-two-a': [{name: 'testField', value: 'before'}],
            'bulk-two-b': []
        });
        visitAndSelect(['bulk-two-a', 'bulk-two-b']);
        openBulkEntry('bulkReplaceValue');
        chooseField(0, 'testField');
        cy.get('#bulk-replace-value-0').type('one', {force: true});
        cy.get('[data-sel-role="bulk-replace-add-field"]').click();
        cy.get('[data-sel-role="bulk-replace-row"]').should('have.length', 2);
        chooseField(1, 'moveField');
        cy.get('#bulk-replace-value-1').type('two', {force: true});
        applyReplace();

        read('testField', 'value', at).should('deep.equal', {'bulk-two-a': 'one', 'bulk-two-b': 'one'});
        read('moveField', 'value', at).should('deep.equal', {'bulk-two-a': 'two', 'bulk-two-b': 'two'});
    });

    it('adds a value to a multiple field and keeps the values each item holds', () => {
        const at = addNodes('cent:checkboxChoiceList', {
            'bulk-append-a': [{name: 'checkboxes', values: ['choice3']}],
            'bulk-append-b': [{name: 'checkboxes', values: ['choice2', 'choice1']}]
        });
        visitAndSelect(['bulk-append-a', 'bulk-append-b']);
        openBulkEntry('bulkReplaceValue');
        chooseField(0, 'checkboxes');
        cy.get('#bulk-replace-mode-0-append').check({force: true});
        cy.get('[data-sel-role="bulk-replace-choice"]').click();
        cy.get('.moonstone-menu:not(.moonstone-hidden) li').contains('choice2').click();
        // The list of a multiple choice stays open.
        cy.get('.moonstone-menu_overlay').click();
        applyReplace();

        read('checkboxes', 'values', at).should('deep.equal', {'bulk-append-a': ['choice3', 'choice2'], 'bulk-append-b': ['choice2', 'choice1']});
    });

    it('sets a reference chosen in the picker on every selected item', () => {
        const at = addNodes('cent:testJsonOverrides', {'bulk-ref-a': [], 'bulk-ref-b': []});
        visitAndSelect(['bulk-ref-a', 'bulk-ref-b']);
        openBulkEntry('bulkReplaceValue');
        chooseField(0, 'pickerOverrideField');
        cy.get('[data-sel-role="bulk-replace-pick"]').click();

        const picker = getComponentByRole(Picker, 'picker-dialog');
        picker.getAccordionItem('picker-content-folders').click().getHeader().should('be.visible');
        picker.wait();
        picker.getTable().getRowByName('bulk-a').get().scrollIntoView().should('be.visible').click();
        picker.select();

        // The label is the display name of the picked item, which for a rich text is its text, not its name.
        cy.get('[data-sel-role="bulk-replace-reference"]').should('have.length', 1);
        applyReplace();

        read('pickerOverrideField', 'ref', at).should('deep.equal', {'bulk-ref-a': 'bulk-a', 'bulk-ref-b': 'bulk-a'});
    });

    it('does not offer the bulk actions for a content folder', () => {
        addNode({parentPathOrId: `/sites/${siteKey}/contents`, name: 'bulk-folder', primaryNodeType: 'jnt:contentFolder'});
        visitAndSelect(['bulk-folder']);
        cy.get('.moonstone-loader').should('not.exist');
        cy.get('.moonstone-header button[data-sel-role="bulkActionsMenu"]').should('not.exist');
    });
});
