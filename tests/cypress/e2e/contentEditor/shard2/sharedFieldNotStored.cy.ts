import {addNode, createSite, deleteSite, enableModule, publishAndWaitJobEnding} from '@jahia/cypress';
import {JContent} from '../../../page-object';

// Reproduces https://github.com/Jahia/jcontent/issues/3132
describe('An edit of one language when a shared checkbox list is not stored (jcontent#3132)', () => {
    const siteKey = 'sharedFieldNotStoredSite';
    const name = 'shared-checkbox-item';
    const path = `/sites/${siteKey}/contents/${name}`;
    const labelField = 'cent:sharedCheckboxItem_label';

    const publicationStatus = (language: string) => cy.apollo({
        fetchPolicy: 'no-cache',
        variables: {path, language},
        queryFile: 'contentEditor/graphql/jcrPublicationStatus.graphql'
    }).then(result => result?.data?.jcr?.nodeByPath?.aggregatedPublicationInfo?.publicationStatus);

    before(() => {
        createSite(siteKey, {languages: 'en,fr,de', templateSet: 'dx-base-demo-templates', serverName: 'localhost', locale: 'en'});
        enableModule('jcontent-test-module', siteKey);
        // The shared property opts is not set
        addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'cent:sharedCheckboxItem',
            properties: [
                {name: 'label', value: 'label EN', language: 'en'},
                {name: 'label', value: 'label FR', language: 'fr'},
                {name: 'label', value: 'label DE', language: 'de'}
            ]
        });
        publishAndWaitJobEnding(path, ['en', 'fr', 'de']);
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('keeps English and German published when the editor changes the French label only', () => {
        publicationStatus('en').should('equal', 'PUBLISHED');
        publicationStatus('fr').should('equal', 'PUBLISHED');
        publicationStatus('de').should('equal', 'PUBLISHED');

        cy.login();
        const contentEditor = JContent.visit(siteKey, 'fr', `content-folders/contents/${name}`).editContent();
        contentEditor.getSmallTextField(labelField).addNewValue('modif FR');
        contentEditor.save();

        // The state of the ticket: the French edit reached the server
        publicationStatus('fr').should('equal', 'MODIFIED');

        publicationStatus('en').then(en => {
            publicationStatus('de').then(de => {
                expect({en, de}, 'the status of the languages that the editor did not change').to.deep.equal({en: 'PUBLISHED', de: 'PUBLISHED'});
            });
        });
    });
});
