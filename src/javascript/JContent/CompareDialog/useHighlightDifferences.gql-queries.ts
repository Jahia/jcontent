import {graphql} from 'gql';

// DiffHelper.getHighlighted swaps its two pages, so the query swaps them back
export const DiffHtml = graphql(`
    query DiffHtml($original: String!, $new: String!) {
        jcontent {
            diffHtml(newHtml: $original, originalHtml: $new)
        }
    }
`);
