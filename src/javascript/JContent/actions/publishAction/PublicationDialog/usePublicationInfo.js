import {useQuery} from '@apollo/client';
import {PublicationInfoQuery} from './publication.gql-queries';

// Shared, so an absent result keeps the same identity across renders. A fresh `[]` here
// would change identity every render, re-running the caller's useMemo and the effects
// that depend on it — an infinite render loop.
const NO_ITEMS = [];

/**
 * The single point the dialog reads publication items through.
 *
 * Written against the real query document from day one, so switching from the mock to the
 * deployed `publication` extension changes nothing in here.
 */
export const usePublicationInfo = ({uuids, languages, language, displayLanguage, allSubTree = false}) => {
    const {data, loading, error, refetch} = useQuery(PublicationInfoQuery, {
        variables: {uuids, languages, allSubTree, language, displayLanguage},
        fetchPolicy: 'network-only'
    });

    return {
        items: data?.jcontent?.publication?.infos || NO_ITEMS,
        loading,
        error,
        refetch
    };
};
