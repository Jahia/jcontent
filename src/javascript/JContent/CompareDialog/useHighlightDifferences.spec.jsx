import React from 'react';
import {mount} from 'enzyme';
import {act} from 'react-dom/test-utils';
import {useApolloClient} from '@apollo/client';
import {useHighlightDifferences} from './useHighlightDifferences';
import {DiffHtml} from './useHighlightDifferences.gql-queries';

jest.mock('@apollo/client', () => ({useApolloClient: jest.fn()}));

const Probe = props => {
    useHighlightDifferences(props);
    return null;
};

/*
 * The two members of a page that the hook reads. A page of jsdom has no location to reload, and its
 * location cannot be replaced, so the page stands for a document.
 */
const page = text => {
    const document = globalThis.document.implementation.createHTMLDocument('');
    if (text === null) {
        document.body.remove();
    } else {
        document.body.innerHTML = `<p>${text}</p>`;
    }

    return {
        get body() {
            return document.body;
        },
        location: {reload: jest.fn()}
    };
};

const marks = text => `<body><span class="diff-html-added">${text}</span></body>`;

const answer = diffHtml => Promise.resolve({data: {jcontent: {diffHtml}}});

// Runs the effects and the answer of the server
const settle = () => act(() => Promise.resolve());

describe('useHighlightDifferences', () => {
    let client;

    beforeEach(() => {
        client = {query: jest.fn(() => answer(marks('new')))};
        useApolloClient.mockReturnValue(client);
    });

    it('replaces the body of the new page with the answer of the server', async () => {
        const newPage = page('new');
        const originalPage = page('original');

        mount(<Probe enabled newDocument={newPage} originalDocument={originalPage}/>);
        await settle();

        expect(client.query).toHaveBeenCalledWith({
            query: DiffHtml,
            variables: {original: '<body><p>original</p></body>', new: '<body><p>new</p></body>'},
            fetchPolicy: 'network-only'
        });
        expect(newPage.body.outerHTML).toBe(marks('new'));
        expect(originalPage.body.outerHTML).toBe('<body><p>original</p></body>');
    });

    it('changes the original page before the comparison', async () => {
        const normalizeOriginal = html => html.replace('original', 'normalized');

        mount(<Probe enabled newDocument={page('new')} originalDocument={page('original')} normalizeOriginal={normalizeOriginal}/>);
        await settle();

        expect(client.query.mock.calls[0][0].variables.original).toBe('<body><p>normalized</p></body>');
    });

    it('does not compare while off', async () => {
        mount(<Probe newDocument={page('new')} originalDocument={page('original')} enabled={false}/>);
        await settle();

        expect(client.query).not.toHaveBeenCalled();
    });

    it('waits for both pages, and does not throw without a page or a body', async () => {
        const noBody = page(null);
        const cmp = mount(<Probe enabled newDocument={null} originalDocument={page('original')}/>);
        cmp.setProps({newDocument: page('new'), originalDocument: undefined});
        cmp.setProps({newDocument: noBody, originalDocument: page('original')});
        await settle();

        expect(client.query).not.toHaveBeenCalled();
    });

    it('compares again when the original page changes, from the new page as it was before the marks', async () => {
        const newPage = page('new');
        const cmp = mount(<Probe enabled newDocument={newPage} originalDocument={page('first')}/>);
        await settle();

        client.query.mockReturnValue(answer(marks('again')));
        cmp.setProps({originalDocument: page('second')});
        await settle();

        expect(client.query).toHaveBeenCalledTimes(2);
        expect(client.query.mock.calls[1][0].variables).toEqual({original: '<body><p>second</p></body>', new: '<body><p>new</p></body>'});
        expect(newPage.body.outerHTML).toBe(marks('again'));
    });

    it('compares again when the new page loads again', async () => {
        const originalPage = page('original');
        const cmp = mount(<Probe enabled newDocument={page('first')} originalDocument={originalPage}/>);
        await settle();

        const reloaded = page('reloaded');
        cmp.setProps({newDocument: reloaded});
        await settle();

        expect(client.query.mock.calls[1][0].variables.new).toBe('<body><p>reloaded</p></body>');
        expect(reloaded.body.outerHTML).toBe(marks('new'));
    });

    it('reloads the new page when it turns off', async () => {
        const newPage = page('new');
        const cmp = mount(<Probe enabled newDocument={newPage} originalDocument={page('original')}/>);
        await settle();

        cmp.setProps({enabled: false});

        expect(newPage.location.reload).toHaveBeenCalledTimes(1);
    });

    it('does not reload a page that holds no marks', async () => {
        const newPage = page('new');
        client.query.mockReturnValue(answer(null));
        const cmp = mount(<Probe enabled newDocument={newPage} originalDocument={page('original')}/>);
        await settle();

        cmp.setProps({enabled: false});

        expect(newPage.body.outerHTML).toBe('<body><p>new</p></body>');
        expect(newPage.location.reload).not.toHaveBeenCalled();
    });

    it('drops an answer that comes after it turned off', async () => {
        const newPage = page('new');
        let respond;
        client.query.mockReturnValue(new Promise(resolve => {
            respond = resolve;
        }));
        const cmp = mount(<Probe enabled newDocument={newPage} originalDocument={page('original')}/>);

        cmp.setProps({enabled: false});
        respond({data: {jcontent: {diffHtml: marks('late')}}});
        await settle();

        expect(newPage.body.outerHTML).toBe('<body><p>new</p></body>');
        expect(newPage.location.reload).not.toHaveBeenCalled();
    });

    it('logs a failed comparison and leaves the page', async () => {
        const newPage = page('new');
        const log = jest.spyOn(console, 'log').mockImplementation(() => {});
        client.query.mockReturnValue(Promise.reject(new Error('down')));

        mount(<Probe enabled newDocument={newPage} originalDocument={page('original')}/>);
        await settle();

        expect(log).toHaveBeenCalledWith('Could not diff html', expect.any(Error));
        expect(newPage.body.outerHTML).toBe('<body><p>new</p></body>');
        log.mockRestore();
    });
});
