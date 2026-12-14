/*
 * Apollo mocks for the tests.
 *
 * The dialog itself talks to the real `jcontent.publication` API; this exists so the specs can
 * mount it without a server. It is keyed by the REAL query documents and the REAL variables, so
 * it goes through Apollo's own parse / validate / normalize path — a mismatch between the query
 * and this fixture therefore fails in the tests rather than at integration.
 */

import {PublicationInfoQuery, PublishMutation} from './publication.gql-queries';
import {publicationInfosFixture} from './publication.fixture';
import {buildPublicationTree, getDefaultSelection, getPublishableSelection} from './publicationTree';

const publishableIds = uuids => {
    const {flat} = buildPublicationTree(publicationInfosFixture, uuids);
    return getPublishableSelection(flat, getDefaultSelection(flat)).map(item => item.id);
};

export const buildPublicationMocks = ({uuids, languages, allSubTree, language, displayLanguage}) => {
    const infoVariables = {uuids, languages, allSubTree, language, displayLanguage};
    const result = {data: {jcontent: {publication: {infos: publicationInfosFixture}}}};

    return [
        {request: {query: PublicationInfoQuery, variables: infoVariables}, result},
        // A refetch after publishing hits the same request a second time
        {request: {query: PublicationInfoQuery, variables: infoVariables}, result},
        {
            request: {
                query: PublishMutation,
                variables: {
                    uuids,
                    // Derived the same way the dialog derives it, so the mock cannot drift:
                    // the tree narrows what core calls publishable (a CONFLICT row never goes).
                    itemIds: publishableIds(uuids),
                    languages,
                    allSubTree,
                    name: null
                }
            },
            result: {data: {jcontent: {publishSelection: true}}}
        }
    ];
};

/**
 * The variables the specs render with, matching what the container derives from redux.
 */
export const mockVariables = {
    uuids: ['uuid-1'],
    languages: ['en'],
    allSubTree: false,
    language: 'en',
    displayLanguage: 'en'
};
