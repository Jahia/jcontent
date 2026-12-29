package org.jahia.modules.contenteditor.graphql.api.publication;

import org.jahia.api.Constants;
import org.jahia.modules.contenteditor.api.forms.PublicationService;
import org.jahia.services.content.ComplexPublicationService;
import org.jahia.services.content.ComplexPublicationService.AggregatedPublicationInfo;
import org.jahia.services.content.ComplexPublicationService.FullPublicationInfo;
import org.jahia.services.content.JCRContentUtils;
import org.jahia.services.content.JCRNodeIteratorWrapper;
import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.JCRSessionWrapper;
import org.jahia.services.content.PublicationInfo;
import org.jahia.services.content.decorator.JCRSiteNode;
import org.jahia.services.content.nodetypes.ExtendedNodeType;
import org.jahia.services.content.nodetypes.NodeTypeRegistry;
import org.jahia.utils.LanguageCodeConverters;

import javax.jcr.ItemNotFoundException;
import javax.jcr.RepositoryException;
import javax.jcr.Value;
import javax.jcr.query.Query;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;

/**
 * Finds the nodes a publication would skip without saying so.
 *
 * The publication service drops them before they reach the review, so a publisher sees counts
 * with no hint that some content in scope is held back. Three kinds are dropped that way: work
 * in progress, content locked by a running workflow, and content that is valid in the language
 * being published but misses another mandatory one. The scope is the one the service walks:
 * each requested root and its descendants, stopping at nodes that publish independently
 * (jmix:publication, a sub-page) unless the whole subtree was asked for. Under work in progress
 * only the flagged node is reported - its children are dropped with it, and listing them would
 * bury the one that matters.
 */
final class HeldBackContent {

    private static final String LOCK_TYPES = "j:lockTypes";

    private final ComplexPublicationService publicationService;
    private final JCRSessionWrapper session;
    private final boolean allSubTree;
    private final Set<String> reportedIds;
    private final Map<String, FullPublicationInfo> firstItemByRootPath = new HashMap<>();
    private final Map<String, Integer> indexByRootPath = new HashMap<>();
    private int nextRootIndex;

    private HeldBackContent(ComplexPublicationService publicationService, JCRSessionWrapper session, boolean allSubTree,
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
        return new HeldBackContent(publicationService, session, allSubTree, reported).find(uuids, languages);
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

            List<JCRNodeWrapper> candidates = candidatesUnder(root);
            for (String language : languages) {
                // Parents sort before their children, so a node nested in work in progress is
                // recognised as already covered by it.
                List<String> workInProgressPaths = new ArrayList<>();
                for (JCRNodeWrapper node : candidates) {
                    if (isInsideAny(node.getPath(), workInProgressPaths)) {
                        continue;
                    }

                    boolean workInProgress = isWorkInProgressIn(node, language);
                    if (workInProgress) {
                        workInProgressPaths.add(node.getPath());
                    }

                    FullPublicationInfo info = toInfo(node, root, language, workInProgress);
                    if (info != null && reportedIds.add(PublicationService.itemId(info))) {
                        result.add(info);
                    }
                }
            }
        }

        return result;
    }

    /**
     * The root itself and every descendant in scope that may be held back, parents first.
     */
    private List<JCRNodeWrapper> candidatesUnder(JCRNodeWrapper root) throws RepositoryException {
        Map<String, JCRNodeWrapper> found = new TreeMap<>();
        found.put(root.getPath(), root);

        addMatches(found, root, Constants.JAHIAMIX_LASTPUBLISHED,
            "(n.[" + Constants.WORKINPROGRESS_STATUS + "] = '" + Constants.WORKINPROGRESS_STATUS_ALLCONTENT + "'" +
            " OR n.[" + Constants.WORKINPROGRESS_STATUS + "] = '" + Constants.WORKINPROGRESS_STATUS_LANG + "')");
        addMatches(found, root, Constants.JAHIAMIX_LASTPUBLISHED, "n.[" + LOCK_TYPES + "] IS NOT NULL");

        Set<String> mandatoryLanguages = mandatoryLanguagesOf(root);
        if (!mandatoryLanguages.isEmpty()) {
            Map<String, JCRNodeWrapper> translatable = new TreeMap<>();
            for (String type : typesWithMandatoryTranslations()) {
                addMatches(translatable, root, type, null);
            }

            for (Map.Entry<String, JCRNodeWrapper> entry : translatable.entrySet()) {
                if (missesAny(entry.getValue(), mandatoryLanguages)) {
                    found.putIfAbsent(entry.getKey(), entry.getValue());
                }
            }
        }

        return new ArrayList<>(found.values());
    }

    private void addMatches(Map<String, JCRNodeWrapper> found, JCRNodeWrapper root, String type, String constraint) throws RepositoryException {
        String statement = "SELECT * FROM [" + type + "] AS n" +
            " WHERE ISDESCENDANTNODE(n, '" + JCRContentUtils.sqlEncode(root.getPath()) + "')" +
            (constraint == null ? "" : " AND " + constraint);
        JCRNodeIteratorWrapper it = session.getWorkspace().getQueryManager().createQuery(statement, Query.JCR_SQL2).execute().getNodes();
        while (it.hasNext()) {
            JCRNodeWrapper match = (JCRNodeWrapper) it.nextNode();
            // A workflow locks the translation along with its node; the review lists the node.
            JCRNodeWrapper node = match.isNodeType(Constants.JAHIANT_TRANSLATION) ? match.getParent() : match;
            if (!found.containsKey(node.getPath()) && inScope(node, root)) {
                found.put(node.getPath(), node);
            }
        }
    }

    private static Set<String> mandatoryLanguagesOf(JCRNodeWrapper root) throws RepositoryException {
        JCRSiteNode site = root.getResolveSite();
        Set<String> languages = site == null ? null : site.getMandatoryLanguages();
        return languages == null ? Collections.emptySet() : languages;
    }

    /** Only these types can miss a language: the service checks no other property. */
    private static List<String> typesWithMandatoryTranslations() {
        List<String> names = new ArrayList<>();
        for (ExtendedNodeType type : NodeTypeRegistry.getInstance().getAllNodeTypes()) {
            if (!type.isMixin() && !type.isAbstract() && type.getPropertyDefinitionsAsMap().values().stream()
                .anyMatch(definition -> definition.isInternationalized() && definition.isMandatory())) {
                names.add(type.getName());
            }
        }

        return names;
    }

    private static boolean missesAny(JCRNodeWrapper node, Set<String> languages) throws RepositoryException {
        for (String language : languages) {
            if (!node.checkI18nAndMandatoryPropertiesForLocale(LanguageCodeConverters.getLocaleFromCode(language))) {
                return true;
            }
        }

        return false;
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
     * @return the row, or null when nothing holds the node back or nothing in this language would
     * be pushed anyway
     */
    private FullPublicationInfo toInfo(JCRNodeWrapper node, JCRNodeWrapper root, String language, boolean workInProgress) throws RepositoryException {
        AggregatedPublicationInfo aggregated = publicationService.getAggregatedPublicationInfo(node.getIdentifier(), language, false, false, session);
        int status = aggregated.getPublicationStatus();
        boolean locked = aggregated.isLocked();
        // The service keeps the children of a deleted node out because their parent speaks for them.
        if (status <= PublicationInfo.PUBLISHED || aggregated.isNonRootMarkedForDeletion() ||
            !HeldBackPublicationInfo.isHeldBack(status, locked, workInProgress)) {
            return null;
        }

        JCRNodeWrapper publicationRoot = publicationRootOf(node, root);
        FullPublicationInfo sibling = firstItemByRootPath.get(publicationRoot.getPath());
        int rootIndex = indexByRootPath.computeIfAbsent(publicationRoot.getPath(), path -> nextRootIndex++);

        return new HeldBackPublicationInfo(
            node.getIdentifier(),
            node.getPath(),
            node.getDisplayableName(),
            node.getPrimaryNodeType(),
            language,
            status,
            locked,
            workInProgress,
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

        return HeldBackPublicationInfo.isWorkInProgressIn(status, languages, language);
    }

    private static boolean isInsideAny(String path, List<String> ancestorPaths) {
        return ancestorPaths.stream().anyMatch(ancestor -> path.startsWith(ancestor + "/"));
    }
}
