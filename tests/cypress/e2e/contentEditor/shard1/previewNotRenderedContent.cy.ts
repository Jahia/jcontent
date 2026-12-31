import {addNode, createSite, deleteSite, enableModule} from '@jahia/cypress';
import {ContentEditor} from '../../../page-object';
import gql from 'graphql-tag';

// Reproduces https://github.com/Jahia/jcontent/issues/3127
describe('The preview of a content that its page does not render (jcontent#3127)', () => {
    const siteKey = 'previewNotRenderedSite';
    const pagePath = `/sites/${siteKey}/home/preview-page`;
    const probePath = `${pagePath}/not-rendered/probe`;
    const controlText = 'rendered control text';
    const iframeSelector = 'iframe[data-sel-role="edit-preview-frame"]';

    const renderAloneQuery = gql`
        query renderAlone($path: String!) {
            jcr(workspace: EDIT) {
                nodeByPath(path: $path) {
                    renderedContent(templateType: "html", view: "default", contextConfiguration: "module", language: "en") {
                        output
                    }
                }
            }
        }
    `;

    before(() => {
        createSite(siteKey, {languages: 'en', templateSet: 'dx-base-demo-templates', serverName: 'localhost', locale: 'en'});
        enableModule('jcontent-test-module', siteKey);
        addNode({
            parentPathOrId: `/sites/${siteKey}/home`,
            name: 'preview-page',
            primaryNodeType: 'jnt:page',
            properties: [
                {name: 'jcr:title', value: 'Preview page', language: 'en'},
                {name: 'j:templateName', type: 'STRING', value: 'simple'}
            ],
            children: [
                {
                    name: 'landing',
                    primaryNodeType: 'jnt:contentList',
                    children: [{name: 'control', primaryNodeType: 'jnt:text', properties: [{name: 'text', value: controlText, language: 'en'}]}]
                },
                {
                    // No area of the template has this name, so the page never renders this list
                    name: 'not-rendered',
                    primaryNodeType: 'jnt:contentList',
                    children: [{name: 'probe', primaryNodeType: 'cent:cePreviewProbe'}]
                }
            ]
        });
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('renders the content with ce_preview in its preview', () => {
        cy.login();
        // The state of the ticket: the page renders, but not the content, and the content renders alone
        cy.request(`/cms/render/default/en${pagePath}.html`).its('body').then(body => {
            expect(body, 'the page render').to.contain(controlText).and.not.contain('data-ce-preview-probe');
        });
        cy.apollo({query: renderAloneQuery, variables: {path: probePath}, fetchPolicy: 'no-cache'})
            .its('data.jcr.nodeByPath.renderedContent.output').should('contain', 'data-ce-preview-probe="missing"');

        const contentEditor = ContentEditor.visit(probePath, siteKey, 'en', 'pages/home/preview-page');
        contentEditor.switchToSidePanelPreviewTab();
        cy.get(iframeSelector, {timeout: 90000}).should($iframe => {
            const classList = ($iframe.attr('class') || '').split(' ');
            expect(classList.some(cls => cls.includes('_iframeLoading')), 'the preview is loading').to.equal(false);
        });

        // The expected behaviour: the render of the preview carries ce_preview, so a view that checks it shows the content
        cy.get(iframeSelector, {timeout: 60000}).should($iframe => {
            const probe = $iframe[0].contentDocument?.querySelector('[data-ce-preview-probe]');
            expect(probe?.getAttribute('data-ce-preview-probe'), 'the probe in the preview').to.equal('set');
        });
    });
});
