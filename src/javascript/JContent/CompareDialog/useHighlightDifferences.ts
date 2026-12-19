import {useEffect, useRef} from 'react';
import {useApolloClient} from '@apollo/client';
import {DiffHtml} from './useHighlightDifferences.gql-queries';

export type HighlightDifferencesOptions = {
    /** The page that shows the marks. A missing page, or a page without a body, is not marked. */
    newDocument?: Document | null;
    /** The page that the new page is compared with. It is not changed. */
    originalDocument?: Document | null;
    /** Marks the new page while true. Turning it off reloads the new page, if it holds marks. */
    enabled: boolean;
    /**
     * Changes the HTML of the original page before the comparison, such as to remove from its URLs
     * a parameter that the new page does not have. Pass a stable function, defined outside the
     * component or memoized: another function runs the comparison again.
     */
    normalizeOriginal?: (html: string) => string;
};

type MarkedPage = {
    document: Document;
    /** The body of the page before the marks replaced it */
    html: string;
};

/**
 * Marks in a page what differs from another page, as "Compare staging vs live" does. The server
 * compares the two bodies with DaisyDiff, and its answer replaces the body of the new page: added
 * text in green, removed text struck through in red, a change of format underlined in blue.
 *
 * It runs again when `newDocument` or `originalDocument` is another page, such as after a load of
 * either frame. The comparison then reads the new page as it was before the marks. The scripts of
 * the marked page stop working until its reload.
 */
export const useHighlightDifferences = ({
    newDocument,
    originalDocument,
    enabled,
    normalizeOriginal
}: HighlightDifferencesOptions): void => {
    const client = useApolloClient();
    const marked = useRef<MarkedPage | undefined>(undefined);

    useEffect(() => {
        if (!enabled) {
            // A page that another page replaced since has no location
            marked.current?.document.location?.reload();
            marked.current = undefined;
            return undefined;
        }

        if (!newDocument?.body || !originalDocument?.body) {
            return undefined;
        }

        const newHtml = marked.current?.document === newDocument ? marked.current.html : newDocument.body.outerHTML;
        const originalHtml = normalizeOriginal ?
            normalizeOriginal(originalDocument.body.outerHTML) :
            originalDocument.body.outerHTML;
        let isCurrent = true;
        client.query({
            query: DiffHtml,
            variables: {original: originalHtml, new: newHtml},
            fetchPolicy: 'network-only'
        }).then(({data}) => {
            const diffHtml = data?.jcontent?.diffHtml;
            if (isCurrent && diffHtml && newDocument.body) {
                newDocument.body.outerHTML = diffHtml;
                marked.current = {document: newDocument, html: newHtml};
            }
        }).catch(error => console.log('Could not diff html', error));

        return () => {
            isCurrent = false;
        };
    }, [client, enabled, newDocument, originalDocument, normalizeOriginal]);
};
