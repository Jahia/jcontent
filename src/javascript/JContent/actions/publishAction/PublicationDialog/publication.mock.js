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
                    itemIds: publicationInfosFixture.filter(i => i.publishable).map(i => i.id),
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
