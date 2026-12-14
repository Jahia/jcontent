import gql from 'graphql-tag';
import {QueryHandlersFragments} from '~/JContent/ContentRoute/ContentLayout/queryHandlers/BaseQueryHandler.gql-queries';

/*
 * `jcontent.publication` returns the flat, already-filtered list the publication service would
 * act on. It is a presentation of that service, not a second implementation: what is
 * publishable, which references come along and how items group are all decided there.
 *
 * The node is selected with the content table's own NodeFields fragment on purpose: the column
 * descriptors this dialog reuses (publicationStatus, name, status) were written against exactly
 * that shape, and it already carries lastPublished / lastModified / lastModifiedBy, which are
 * three more columns in the design.
 *
 * One selection, two reviews. Unpublication is not publication reversed - core reads LIVE as
 * both source and destination, and collects no references, so taking a page down never offers
 * to take down content other pages still use - but a row is the same shape either way. Keeping
 * it here means the two cannot drift, and both alias the list to `infos` so nothing downstream
 * has to know which one ran.
 */
const reviewRowFields = `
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
        # Whether this node renders as a page of its own. The row actions are jContent's
        # registered Preview and Compare, and this is the same test they apply - asking it
        # here only decides whether to draw the button.
        previewAvailable: isNodeType(type: {multi: ANY, types: ["jnt:page", "jmix:mainResource"]})
        # The levels between this item and the root it belongs to. Core returns a flat list
        # with no parent pointer, so this is what lets the dialog put an estate under its
        # agency instead of under the agencies folder. isList marks the structural containers
        # - a page main, a section - which are storage, not something the editor ever named.
        contentAncestors: ancestors {
            path
            displayName(language: $language)
            isList: isNodeType(type: {multi: ANY, types: ["jnt:contentList", "jmix:list"]})
            primaryNodeType {
                name
                icon
            }
        }
        # Who points at this item. Core does not record which node pulled a reference in, so
        # this is the only thing that can tell the publisher which content item calls an image
        # they never chose to publish.
        references {
            nodes {
                node {
                    path
                    displayName(language: $language)
                    # A caller that is not itself being published is drawn as a row of its
                    # own, so it needs its own icon - without this it fell back to a folder,
                    # and an agency looked like a directory next to agencies that did not.
                    primaryNodeType {
                        name
                        icon
                    }
                }
            }
        }
    }
`;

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
                    ${reviewRowFields}
                }
            }
        }
    }
    ${QueryHandlersFragments.nodeFields.gql}
`;

/*
 * What would leave live. Core keeps only rows that are PUBLISHED, which also means every one
 * of them fails its own isPublishable() - that predicate is about publishing, and says nothing
 * about whether a node can be taken down.
 */
export const UnpublicationInfoQuery = gql`
    query unpublicationInfos(
        $uuids: [String]!
        $languages: [String]
        $allSubTree: Boolean
        $language: String!
        $displayLanguage: String!
    ) {
        jcontent {
            publication {
                infos: unpublicationInfos(uuids: $uuids, languages: $languages, allSubTree: $allSubTree) {
                    ${reviewRowFields}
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

/*
 * Removing from live takes no name: there is no background job and no workflow to label, and
 * the work is done by the time this returns.
 */
export const UnpublishMutation = gql`
    mutation unpublishSelection(
        $uuids: [String]!
        $itemIds: [String]!
        $languages: [String]
        $allSubTree: Boolean
    ) {
        jcontent {
            unpublishSelection(
                uuids: $uuids
                itemIds: $itemIds
                languages: $languages
                allSubTree: $allSubTree
            )
        }
    }
`;
