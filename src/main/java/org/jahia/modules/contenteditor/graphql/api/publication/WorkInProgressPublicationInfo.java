package org.jahia.modules.contenteditor.graphql.api.publication;

import org.jahia.api.Constants;
import org.jahia.services.content.ComplexPublicationService;
import org.jahia.services.content.nodetypes.ExtendedNodeType;

import java.util.Collection;
import java.util.Collections;

/**
 * A work-in-progress node the publication service left out of a review, shaped like one of its
 * own items so it renders as an ordinary row. It is never publishable: the publish mutation
 * recomputes its set from the publication service, which does not contain it.
 */
final class WorkInProgressPublicationInfo implements ComplexPublicationService.FullPublicationInfo {

    private final String nodeIdentifier;
    private final String nodePath;
    private final String nodeTitle;
    private final ExtendedNodeType nodeType;
    private final String language;
    private final int publicationStatus;
    private final String publicationRootNodeIdentifier;
    private final String publicationRootNodePath;
    private final int publicationRootNodePathIndex;
    private final String workflowGroup;
    private final String workflowTitle;

    @SuppressWarnings("squid:S00107")
    WorkInProgressPublicationInfo(String nodeIdentifier, String nodePath, String nodeTitle, ExtendedNodeType nodeType,
                                  String language, int publicationStatus,
                                  String publicationRootNodeIdentifier, String publicationRootNodePath, int publicationRootNodePathIndex,
                                  String workflowGroup, String workflowTitle) {
        this.nodeIdentifier = nodeIdentifier;
        this.nodePath = nodePath;
        this.nodeTitle = nodeTitle;
        this.nodeType = nodeType;
        this.language = language;
        this.publicationStatus = publicationStatus;
        this.publicationRootNodeIdentifier = publicationRootNodeIdentifier;
        this.publicationRootNodePath = publicationRootNodePath;
        this.publicationRootNodePathIndex = publicationRootNodePathIndex;
        this.workflowGroup = workflowGroup;
        this.workflowTitle = workflowTitle;
    }

    /**
     * Whether a node carrying these work-in-progress values is held back in a language: all of
     * its content, or that language among the ones flagged.
     *
     * @param status value of j:workInProgressStatus, may be null
     * @param languages values of j:workInProgressLanguages, may be null
     * @param language the language being published
     * @return true when a publication in that language skips the node
     */
    static boolean isWorkInProgressIn(String status, Collection<String> languages, String language) {
        if (Constants.WORKINPROGRESS_STATUS_ALLCONTENT.equals(status)) {
            return true;
        }

        return Constants.WORKINPROGRESS_STATUS_LANG.equals(status) && languages != null && languages.contains(language);
    }

    @Override
    public String getNodeIdentifier() {
        return nodeIdentifier;
    }

    @Override
    public String getNodePath() {
        return nodePath;
    }

    @Override
    public String getNodeTitle() {
        return nodeTitle;
    }

    @Override
    public ExtendedNodeType getNodeType() {
        return nodeType;
    }

    @Override
    public String getPublicationRootNodeIdentifier() {
        return publicationRootNodeIdentifier;
    }

    @Override
    public String getPublicationRootNodePath() {
        return publicationRootNodePath;
    }

    @Override
    public int getPublicationRootNodePathIndex() {
        return publicationRootNodePathIndex;
    }

    @Override
    public int getPublicationStatus() {
        return publicationStatus;
    }

    @Override
    public boolean isLocked() {
        return false;
    }

    @Override
    public boolean isWorkInProgress() {
        return true;
    }

    @Override
    public String getWorkflowTitle() {
        return workflowTitle;
    }

    @Override
    public String getWorkflowDefinition() {
        return null;
    }

    @Override
    public String getWorkflowGroup() {
        return workflowGroup;
    }

    @Override
    public boolean isAllowedToPublishWithoutWorkflow() {
        return false;
    }

    @Override
    public String getLanguage() {
        return language;
    }

    @Override
    public String getTranslationNodeIdentifier() {
        return null;
    }

    @Override
    public Collection<String> getDeletedTranslationNodeIdentifiers() {
        return Collections.emptyList();
    }

    @Override
    public boolean isNonRootMarkedForDeletion() {
        return false;
    }

    @Override
    public boolean isPublishable() {
        return false;
    }
}
