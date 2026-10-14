import gql from 'graphql-tag';
import {QueryHandlersFragments} from '~/JContent/ContentRoute/ContentLayout/queryHandlers/BaseQueryHandler.gql-queries';

/*
 * `jcontent.publication.infos` returns the flat, already-filtered list the publication service
 * would publish. It is a presentation of that service, not a second implementation: what is
 * publishable, which references come along and how items group are all decided there.
 *
 * The node is selected with the content table's own NodeFields fragment on purpose: the column
 * descriptors this dialog reuses (publicationStatus, name, status) were written against exactly
 * that shape, and it already carries lastPublished / lastModified / lastModifiedBy, which are
 * three more columns in the design.
 */
export const PublicationInfoQuery = gql`
    query publicationInfos(
        $uuids: [String]!
        $languages: [String]
        $allSubTree: Boolean
        $language: String!
        $displayLanguage: String!
    ) {
        jcontent {
            publication {
                infos(uuids: $uuids, languages: $languages, allSubTree: $allSubTree) {
                    id
                    nodeIdentifier
                    nodePath
                    nodeTitle
                    nodeTypeName
                    publicationStatus
                    locked
                    workInProgress
                    publishable
                    nonRootMarkedForDeletion
                    allowedToPublishWithoutWorkflow
                    language
                    translationNodeIdentifier
                    deletedTranslationNodeIdentifiers
                    publicationRootNodeIdentifier
                    publicationRootNodePath
                    publicationRootNode {
                        displayName(language: $language)
                        primaryNodeType {
                            name
                            icon
                        }
                    }
                    publicationRootNodePathIndex
                    workflowGroup
                    workflowDefinition
                    workflowTitle
                    node {
                        ...NodeFields
                        # Who points at this item. Core does not record which node pulled
                        # a reference in, so this is the only thing that can tell the publisher
                        # which content item calls an image they never chose to publish.
                        references {
                            nodes {
                                node {
                                    path
                                    displayName(language: $language)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    ${QueryHandlersFragments.nodeFields.gql}
`;

/*
 * The server recomputes the review from `uuids` and keeps only the items whose id is in
 * `itemIds`. Client ids are intersected, never trusted, and publication rights are still
 * checked per node when the background job runs.
 */
export const PublishMutation = gql`
    mutation publishSelection(
        $uuids: [String]!
        $itemIds: [String]!
        $languages: [String]
        $allSubTree: Boolean
        $name: String
    ) {
        jcontent {
            publishSelection(
                uuids: $uuids
                itemIds: $itemIds
                languages: $languages
                allSubTree: $allSubTree
                name: $name
            )
        }
    }
`;
