import {PredefinedFragments} from '@jahia/data-helper';
import {graphql} from 'gql';

export const RenderUrl = graphql(`
    query RenderUrl($path: String!, $language: String!) {
        jcr {
            result: nodeByPath(path: $path) {
                ...NodeCacheRequiredFields
                renderUrlLive: renderUrl(workspace: LIVE, language: $language)
                renderUrlEdit: renderUrl(workspace: EDIT, language: $language)
                site {
                    ...NodeCacheRequiredFields
                    serverName
                }
            }
        }
    }
`, [PredefinedFragments.nodeCacheRequiredFields.gql]);
