import {addNode, createSite, deleteSite} from '@jahia/cypress';
import {JContent} from '../../../page-object';

describe('Content Editor header actions', () => {
    const siteKey = 'headerActionsSite';
    const target = 'content-editor/header/3dots';
    // Six hidden actions come first, more than the default of 5 button places
    const hiddenByProp = ['headerHiddenByProp1', 'headerHiddenByProp2', 'headerHiddenByProp3'];
    const hiddenByAbsence = ['headerHiddenByAbsence1', 'headerHiddenByAbsence2', 'headerHiddenByAbsence3'];
    const visibleAction = 'headerVisibleAction';

    before(() => {
        createSite(siteKey);
        addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name: 'headerText',
            primaryNodeType: 'jnt:bigText',
            properties: [{name: 'text', language: 'en', value: 'Header actions'}]
        });
    });

    after(() => {
        cy.logout();
        deleteSite(siteKey);
    });

    it('gives the button places to the visible actions', () => {
        cy.loginAndStoreSession();
        const jcontent = JContent.visit(siteKey, 'en', 'content-folders/contents/headerText');
        cy.window().its('jahia.uiExtender.registry').then(registry => {
            hiddenByProp.forEach((key, index) => registry.add('action', key, {targets: [`${target}:${index - 20}`], buttonLabel: key, isVisible: false}));
            hiddenByAbsence.forEach((key, index) => registry.add('action', key, {targets: [`${target}:${index - 10}`], buttonLabel: key, component: () => null}));
            registry.add('action', visibleAction, {targets: [`${target}:-1`], buttonLabel: visibleAction});
        });
        jcontent.editContent();

        cy.get(`button[data-sel-role="${visibleAction}"]`).should('be.visible');
        [...hiddenByProp, ...hiddenByAbsence].forEach(key => cy.get(`[data-sel-role="${key}"]`).should('not.exist'));
    });
});
