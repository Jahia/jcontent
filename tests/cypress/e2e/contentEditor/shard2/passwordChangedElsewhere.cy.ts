import {addNode, createSite, deleteSite, enableModule} from '@jahia/cypress';
import {ContentEditor, JContent} from '../../../page-object';
import gql from 'graphql-tag';

// Reproduces https://github.com/Jahia/jcontent/issues/3129
describe('A save after the password changed outside the open form (jcontent#3129)', () => {
    const siteKey = 'passwordChangedElsewhereSite';
    const labelField = 'cent:passwordFields_label';

    const setSecretMutation = gql`
        mutation setSecret($path: String!, $value: String!) {
            jcr {
                mutateNode(pathOrId: $path) {
                    mutateProperty(name: "secret") {
                        setValue(value: $value, option: ENCRYPTED)
                    }
                }
            }
        }
    `;

    const storedValuesQuery = gql`
        query storedValues($path: String!) {
            jcr {
                nodeByPath(path: $path) {
                    label: property(name: "label") {
                        value
                    }
                    secret: property(name: "secret") {
                        value
                    }
                }
            }
        }
    `;

    const pathOf = (name: string) => `/sites/${siteKey}/contents/${name}`;

    const setSecret = (name: string, value: string) => cy.apollo({mutation: setSecretMutation, variables: {path: pathOf(name), value}});

    const storedValues = (name: string) => cy.apollo({query: storedValuesQuery, variables: {path: pathOf(name)}, fetchPolicy: 'no-cache'})
        .then(result => result?.data?.jcr?.nodeByPath);

    const addContent = (name: string) => {
        addNode({
            parentPathOrId: `/sites/${siteKey}/contents`,
            name,
            primaryNodeType: 'cent:passwordFields',
            properties: [{name: 'label', value: 'first label'}]
        });
        setSecret(name, 'old-value');
    };

    // Opens the form, changes the password outside it, then changes the label only and saves.
    // Yields the stored password right after the change outside the form.
    const saveLabelAfterChangeElsewhere = (name: string) => {
        cy.login();
        const contentEditor: ContentEditor = JContent.visit(siteKey, 'en', `content-folders/contents/${name}`).editContent();
        contentEditor.getSmallTextField(labelField).get().should('be.visible');

        storedValues(name).its('secret.value').as('valueBeforeChange');
        setSecret(name, 'new-value');
        storedValues(name).then(node => {
            cy.get('@valueBeforeChange').then(valueBeforeChange => {
                // The state of the ticket: the stored password changed while the form is open
                expect(node.secret.value, 'the stored password after the change outside the form').to.not.equal(valueBeforeChange);
            });
            cy.wrap(node.secret.value).as('changedValue');
        });

        contentEditor.getSmallTextField(labelField).addNewValue('second label');
        contentEditor.save();
        // The save reached the server
        storedValues(name).its('label.value').should('equal', 'second label');
    };

    before(() => {
        createSite(siteKey);
        enableModule('jcontent-test-module', siteKey);
        addContent('keep-password');
        addContent('send-label-only');
    });

    after(() => {
        deleteSite(siteKey);
    });

    it('keeps the password that changed outside the form when the editor changes the label only', () => {
        saveLabelAfterChangeElsewhere('keep-password');
        cy.get('@changedValue').then(changedValue => {
            storedValues('keep-password').its('secret.value').should('equal', changedValue);
        });
    });

    it('does not send the password when the editor changes the label only', () => {
        const savedNames: string[][] = [];
        cy.intercept('POST', '**/modules/graphql', request => {
            const operations = Array.isArray(request.body) ? request.body : [request.body];
            operations
                .filter(operation => operation?.query?.includes('saveNodeProperties'))
                .forEach(operation => savedNames.push((operation.variables?.propertiesToSave ?? []).map(property => property.name)));
        });

        saveLabelAfterChangeElsewhere('send-label-only');
        cy.wrap(savedNames).should(saves => {
            expect(saves, 'the saves of the form').to.have.length(1);
            expect(saves[0], 'the properties of the save').to.include('label').and.not.include('secret');
        });
    });
});
