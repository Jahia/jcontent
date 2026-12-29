package org.jahia.modules.contenteditor.graphql.api.publication;

import org.jahia.api.Constants;
import org.jahia.modules.contenteditor.api.forms.PublicationService;
import org.jahia.services.content.ComplexPublicationService;
import org.jahia.services.content.ComplexPublicationService.FullPublicationInfo;
import org.jahia.services.content.JCRContentUtils;
import org.jahia.services.content.JCRNodeIteratorWrapper;
import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.JCRSessionWrapper;
import org.jahia.services.content.PublicationInfo;

import javax.jcr.ItemNotFoundException;
import javax.jcr.RepositoryException;
import javax.jcr.Value;
import javax.jcr.query.Query;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Finds the work-in-progress nodes a publication would skip without saying so.
 *
 * The publication service drops them before they reach the review, so a publisher sees counts
 * with no hint that some content in scope is held back. The scope is the one the service walks:
 * each requested root and its descendants, stopping at nodes that publish independently
 * (jmix:publication, a sub-page) unless the whole subtree was asked for. Only the flagged node is
 * reported - its children are dropped with it, and listing them would bury the one that matters.
 */
final class HeldBackWorkInProgress {

    private final ComplexPublicationService publicationService;
    private final JCRSessionWrapper session;
    private final boolean allSubTree;
    private final Set<String> reportedIds;
    private final Map<String, FullPublicationInfo> firstItemByRootPath = new HashMap<>();
    private final Map<String, Integer> indexByRootPath = new HashMap<>();
    private int nextRootIndex;

    private HeldBackWorkInProgress(ComplexPublicationService publicationService, JCRSessionWrapper session, boolean allSubTree,
                                   Collection<FullPublicationInfo> reported) {
        this.publicationService = publicationService;
        this.session = session;
        this.allSubTree = allSubTree;
        this.reportedIds = reported.stream().map(PublicationService::itemId).collect(Collectors.toSet());
        for (FullPublicationInfo info : reported) {
            firstItemByRootPath.putIfAbsent(info.getPublicationRootNodePath(), info);
            indexByRootPath.putIfAbsent(info.getPublicationRootNodePath(), info.getPublicationRootNodePathIndex());
            nextRootIndex = Math.max(nextRootIndex, info.getPublicationRootNodePathIndex() + 1);
        }
    }

    /**
     * @param uuids the roots the review was computed for
     * @param languages the languages it was computed in
     * @param allSubTree whether it descended into nodes that publish independently
     * @param reported what the publication service returned for the same arguments
     * @return the held-back nodes the service did not report, one per node and language
     */
    static List<FullPublicationInfo> find(Collection<String> uuids, Collection<String> languages, boolean allSubTree,
                                          Collection<FullPublicationInfo> reported,
                                          ComplexPublicationService publicationService, JCRSessionWrapper session) throws RepositoryException {
        return new HeldBackWorkInProgress(publicationService, session, allSubTree, reported).find(uuids, languages);
    }

    private List<FullPublicationInfo> find(Collection<String> uuids, Collection<String> languages) throws RepositoryException {
        List<FullPublicationInfo> result = new ArrayList<>();

        for (String uuid : uuids) {
            JCRNodeWrapper root;
            try {
                root = session.getNodeByIdentifier(uuid);
            } catch (ItemNotFoundException e) {
                continue;
            }

            List<JCRNodeWrapper> candidates = flaggedUnder(root);
            for (String language : languages) {
                // Parents sort before their children, so a flagged node nested in another one is
                // recognised as already covered by it.
                List<String> heldBackPaths = new ArrayList<>();
                for (JCRNodeWrapper node : candidates) {
                    if (!isWorkInProgressIn(node, language) || isInsideAny(node.getPath(), heldBackPaths)) {
                        continue;
                    }

                    heldBackPaths.add(node.getPath());
                    FullPublicationInfo info = toInfo(node, root, language);
                    if (info != null && reportedIds.add(PublicationService.itemId(info))) {
                        result.add(info);
                    }
                }
            }
        }

        return result;
    }

    /**
     * The root itself and every descendant carrying a work-in-progress status, in scope, parents
     * first.
     */
    private List<JCRNodeWrapper> flaggedUnder(JCRNodeWrapper root) throws RepositoryException {
        List<JCRNodeWrapper> nodes = new ArrayList<>();
        if (root.hasProperty(Constants.WORKINPROGRESS_STATUS)) {
            nodes.add(root);
        }

        String statement = "SELECT * FROM [" + Constants.JAHIAMIX_LASTPUBLISHED + "] AS n" +
            " WHERE ISDESCENDANTNODE(n, '" + JCRContentUtils.sqlEncode(root.getPath()) + "')" +
            " AND (n.[" + Constants.WORKINPROGRESS_STATUS + "] = '" + Constants.WORKINPROGRESS_STATUS_ALLCONTENT + "'" +
            " OR n.[" + Constants.WORKINPROGRESS_STATUS + "] = '" + Constants.WORKINPROGRESS_STATUS_LANG + "')";
        JCRNodeIteratorWrapper it = session.getWorkspace().getQueryManager().createQuery(statement, Query.JCR_SQL2).execute().getNodes();
        while (it.hasNext()) {
            JCRNodeWrapper node = (JCRNodeWrapper) it.nextNode();
            if (inScope(node, root)) {
                nodes.add(node);
            }
        }

        nodes.sort(Comparator.comparing(JCRNodeWrapper::getPath));
        return nodes;
    }

    /**
     * Without the whole subtree, the service stops at the first node below the root that
     * publishes on its own, and that node is not part of the publication either.
     */
    private boolean inScope(JCRNodeWrapper node, JCRNodeWrapper root) throws RepositoryException {
        if (allSubTree) {
            return true;
        }

        for (JCRNodeWrapper current = node; !current.getPath().equals(root.getPath()); current = current.getParent()) {
            if (current.isNodeType(Constants.JAHIAMIX_PUBLICATION)) {
                return false;
            }
        }

        return true;
    }

    /**
     * The publication root the service would file this node under: the requested root, or with
     * the whole subtree the nearest node in between that publishes on its own.
     */
    private JCRNodeWrapper publicationRootOf(JCRNodeWrapper node, JCRNodeWrapper root) throws RepositoryException {
        if (allSubTree) {
            for (JCRNodeWrapper current = node; !current.getPath().equals(root.getPath()); current = current.getParent()) {
                if (current.isNodeType(Constants.JAHIAMIX_PUBLICATION)) {
                    return current;
                }
            }
        }

        return root;
    }

    /**
     * @return the row, or null when nothing in this language would be pushed anyway
     */
    private FullPublicationInfo toInfo(JCRNodeWrapper node, JCRNodeWrapper root, String language) throws RepositoryException {
        int status = publicationService.getAggregatedPublicationInfo(node.getIdentifier(), language, false, false, session)
            .getPublicationStatus();
        if (status <= PublicationInfo.PUBLISHED) {
            return null;
        }

        JCRNodeWrapper publicationRoot = publicationRootOf(node, root);
        FullPublicationInfo sibling = firstItemByRootPath.get(publicationRoot.getPath());
        int rootIndex = indexByRootPath.computeIfAbsent(publicationRoot.getPath(), path -> nextRootIndex++);

        return new WorkInProgressPublicationInfo(
            node.getIdentifier(),
            node.getPath(),
            node.getDisplayableName(),
            node.getPrimaryNodeType(),
            language,
            status,
            publicationRoot.getIdentifier(),
            publicationRoot.getPath(),
            rootIndex,
            sibling == null ? null : sibling.getWorkflowGroup(),
            sibling == null ? null : sibling.getWorkflowTitle()
        );
    }

    private static boolean isWorkInProgressIn(JCRNodeWrapper node, String language) throws RepositoryException {
        String status = node.hasProperty(Constants.WORKINPROGRESS_STATUS) ?
            node.getProperty(Constants.WORKINPROGRESS_STATUS).getString() : null;
        Set<String> languages = new HashSet<>();
        if (node.hasProperty(Constants.WORKINPROGRESS_LANGUAGES)) {
            for (Value value : node.getProperty(Constants.WORKINPROGRESS_LANGUAGES).getValues()) {
                languages.add(value.getString());
            }
        }

        return WorkInProgressPublicationInfo.isWorkInProgressIn(status, languages, language);
    }

    private static boolean isInsideAny(String path, List<String> ancestorPaths) {
        return ancestorPaths.stream().anyMatch(ancestor -> path.startsWith(ancestor + "/"));
    }
}
