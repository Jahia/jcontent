import {context, createSite, deleteSite, jfaker} from '@jahia/cypress';
import {JContent} from '../../../page-object';

const NAV = '.moonstone-secondaryNav';
const HANDLE = `${NAV} .moonstone-resizable_handle`;
const TOGGLE = 'button[aria-label="Toggle secondary navigation"]';
const MIN_WIDTH = 300;
const MAX_WIDTH = 900;

const navWidth = () => cy.get(NAV).then($nav => Math.round($nav[0].getBoundingClientRect().width));

const shouldHaveWidth = (width: number) => {
    cy.get(NAV).should($nav => {
        expect(Math.round($nav[0].getBoundingClientRect().width)).to.eq(width);
    });
};

// Re-resizable starts on a mousedown on the handle and follows the mouse on the window
const dragHandle = (offset: number) => {
    cy.get(HANDLE).then($handle => {
        const rect = $handle[0].getBoundingClientRect();
        const x = rect.left + (rect.width / 2);
        const y = rect.top + (rect.height / 2);
        cy.wrap($handle).trigger('mousedown', {button: 0, which: 1, clientX: x, clientY: y});
        cy.window().trigger('mousemove', {clientX: x + offset, clientY: y});
        cy.window().trigger('mouseup', {clientX: x + offset, clientY: y});
    });
};

describe('Content tree resizing', () => {
    const siteKey = jfaker.internet.domainWord({safe: true});
    let jcontent: JContent;

    before(() => {
        createSite(siteKey, {templateSet: 'jcontent-test-template', serverName: 'localhost', locale: 'en'});
    });

    after(() => {
        deleteSite(siteKey);
    });

    beforeEach(() => {
        cy.login();
        jcontent = JContent.visit(siteKey, 'en', 'content-folders/contents');
        cy.get(HANDLE).should('be.visible');
    });

    afterEach(() => {
        cy.logout();
    });

    it('widens, then narrows, the content tree by the distance of each drag', () => {
        context.tag('jcontent', 'lefttree-resizing');
        navWidth().then(defaultWidth => {
            dragHandle(100);
            shouldHaveWidth(defaultWidth + 100);
            dragHandle(-50);
            shouldHaveWidth(defaultWidth + 50);
        });
    });

    it('does not grow the content tree past its maximum width', () => {
        context.tag('jcontent', 'lefttree-resizing');
        navWidth().then(defaultWidth => {
            dragHandle(MAX_WIDTH - defaultWidth + 1);
            shouldHaveWidth(MAX_WIDTH);
        });
    });

    it('does not shrink the content tree below its minimum width', () => {
        context.tag('jcontent', 'lefttree-resizing');
        navWidth().then(defaultWidth => {
            // The default width is the minimum, so widen first: a drag that does nothing then fails
            dragHandle(100);
            shouldHaveWidth(defaultWidth + 100);
            dragHandle(MIN_WIDTH - (defaultWidth + 100) - 1);
            shouldHaveWidth(MIN_WIDTH);
        });
    });

    it('restores the default width on a page reload', () => {
        context.tag('jcontent', 'lefttree-resizing');
        navWidth().then(defaultWidth => {
            dragHandle(10);
            shouldHaveWidth(defaultWidth + 10);
            cy.reload();
            cy.get(HANDLE).should('be.visible');
            shouldHaveWidth(defaultWidth);
        });
    });

    it('keeps the custom width when the tree is hidden and shown again', () => {
        context.tag('jcontent', 'lefttree-resizing');
        navWidth().then(defaultWidth => {
            dragHandle(10);
            shouldHaveWidth(defaultWidth + 10);
            const customWidth = defaultWidth + 10;
            cy.get(TOGGLE).click();
            cy.get(NAV).should('have.class', 'moonstone-secondaryNav_hidden');
            cy.get(TOGGLE).click();
            cy.get(NAV).should('not.have.class', 'moonstone-secondaryNav_hidden');
            shouldHaveWidth(customWidth);
        });
    });

    it('keeps the custom width when switching to the Media accordion', () => {
        context.tag('jcontent', 'lefttree-resizing');
        navWidth().then(defaultWidth => {
            dragHandle(10);
            shouldHaveWidth(defaultWidth + 10);
            const customWidth = defaultWidth + 10;
            jcontent.selectAccordion('media');
            cy.get('section.moonstone-accordionItem header[aria-controls="media"]').should('have.attr', 'aria-expanded', 'true');
            shouldHaveWidth(customWidth);
        });
    });
});
