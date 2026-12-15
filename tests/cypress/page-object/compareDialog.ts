import {BaseComponent} from '@jahia/cypress';

// The first render of a page after Jahia starts can take longer than the default command timeout
const FRAME_LOAD_TIMEOUT = 60000;

export class CompareDialog extends BaseComponent {
    static defaultSelector = 'div[data-sel-role="compare-dialog"]';

    getStagingFrame() {
        return this.get()
            .get('iframe[data-sel-role="staging-frame"]')
            .its('0.contentDocument.body', {timeout: FRAME_LOAD_TIMEOUT}).should('not.be.empty')
            .then(cy.wrap);
    }

    getLiveFrame() {
        return this.get()
            .get('iframe[data-sel-role="live-frame"]')
            .its('0.contentDocument.body', {timeout: FRAME_LOAD_TIMEOUT}).should('not.be.empty')
            .then(cy.wrap);
    }

    highlightToggle() {
        // eslint-disable-next-line cypress/no-unnecessary-waiting
        cy.wait(2000);
        this.get().get('button[data-sel-role="highlight"]').should('be.visible').click();
        // eslint-disable-next-line cypress/no-unnecessary-waiting
        cy.wait(2000);
    }

    // Reloads the staging frame as a publication does, and waits until it shows another page
    reloadStagingFrame() {
        this.get().get('iframe[data-sel-role="staging-frame"]').then($frame => {
            const shownPage = $frame[0].contentDocument;
            $frame[0].contentWindow.location.reload();
            cy.wrap($frame).its('0.contentDocument', {timeout: FRAME_LOAD_TIMEOUT}).should('not.equal', shownPage);
        });
    }

    refresh() {
        // eslint-disable-next-line cypress/no-unnecessary-waiting
        cy.wait(2000);
        this.get().get('button[data-sel-role="compare-refresh"]').should('be.visible').click();
        // eslint-disable-next-line cypress/no-unnecessary-waiting
        cy.wait(2000);
    }

    publish() {
        this.get().find('[data-sel-role="publish"]').click();
        cy.get('#publishNowButton').should('be.visible').find('button').contains('Publish now').click();
        cy.get('div[id="notistack-snackbar"]', {timeout: 5000}).contains('Publication completed', {timeout: 5000}).should('exist');
        // eslint-disable-next-line cypress/no-unnecessary-waiting
        cy.wait(3000);
    }
}
