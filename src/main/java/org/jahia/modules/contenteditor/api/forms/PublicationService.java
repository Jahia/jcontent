package org.jahia.modules.contenteditor.api.forms;

import org.jahia.api.Constants;
import org.jahia.services.content.*;
import org.jahia.services.scheduler.BackgroundJob;
import org.jahia.services.scheduler.SchedulerService;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.component.annotations.Reference;
import org.quartz.JobDataMap;
import org.quartz.JobDetail;
import org.quartz.SchedulerException;

import javax.jcr.RepositoryException;
import java.util.*;
import java.util.stream.Collectors;

import static org.jahia.modules.contenteditor.utils.ContentEditorUtils.resolveNodeFromPathorUUID;

@Component(immediate = true, service = PublicationService.class)
public class PublicationService {
    private static final List<String> PUBLISHED_TECHNICAL_NODES = Arrays.asList("vanityUrlMapping", "j:conditionalVisibility");

    private ComplexPublicationService publicationService;
    private SchedulerService schedulerService;

    @Reference
    public void setPublicationService(ComplexPublicationService publicationService) {
        this.publicationService = publicationService;
    }

    @Reference
    public void setSchedulerService(SchedulerService schedulerService) {
        this.schedulerService = schedulerService;
    }

    /**
     * Publish the edited node, it will publish the node only with the associated technical nodes
     * (vanity, visibilities, acls, etc ...)
     *
     * @param locale     The locale of the form when editing the node
     * @param uuidOrPath UUID or path of the node path of the node to be edited.
     * @return True in case publication have been scheduled successfully
     * @throws EditorFormException in case of any errors happening during this process
     */
    public boolean publish(Locale locale, String uuidOrPath) throws EditorFormException {
        String uuid;
        String path;
        JCRSessionWrapper session;
        try {
            JCRNodeWrapper nodeToPublish = resolveNodeFromPathorUUID(uuidOrPath, locale);
            uuid = nodeToPublish.getIdentifier();
            path = nodeToPublish.getPath();
            session = JCRSessionFactory.getInstance().getCurrentUserSession();
        } catch (RepositoryException e) {
            throw new EditorFormException("Cannot found node: " + uuidOrPath, e);
        }

        // Filter the publication infos to only keep current node and sub technical nodes associated to the current node
        Collection<ComplexPublicationService.FullPublicationInfo> filteredInfos = publicationService.getFullPublicationInfos(Collections.singleton(uuid), Collections.singletonList(locale.toString()), false, session).stream().filter(info -> info.getPublicationStatus() != PublicationInfo.DELETED) // keep only not deleted nodes
            .filter(ComplexPublicationService.FullPublicationInfo::isAllowedToPublishWithoutWorkflow) // keep only nodes allowed to bypass workflow
            .filter(info -> path.equals(info.getNodePath()) || PUBLISHED_TECHNICAL_NODES.stream().anyMatch(technicalNodeName -> {
                String technicalNodePath = path + "/" + technicalNodeName;
                String technicalNodeChildPath = technicalNodePath + "/";
                return technicalNodePath.equals(info.getNodePath()) || info.getNodePath().startsWith(technicalNodeChildPath);
            })) // keep the node itself and associated technical subnodes
            .collect(Collectors.toList());

        // Build the list of uuids to publish
        LinkedList<String> uuids = new LinkedList<>();
        for (ComplexPublicationService.FullPublicationInfo info : filteredInfos) {
            if (info.getNodeIdentifier() != null) {
                uuids.add(info.getNodeIdentifier());
            }
            if (info.getTranslationNodeIdentifier() != null) {
                uuids.add(info.getTranslationNodeIdentifier());
            }
            uuids.addAll(info.getDeletedTranslationNodeIdentifiers());
        }

        // Build the list of paths to publish
        String workspaceName = session.getWorkspace().getName();
        List<String> paths = new ArrayList<>();
        for (String uuidToPublish : uuids) {
            try {
                paths.add(session.getNodeByIdentifier(uuidToPublish).getPath());
            } catch (RepositoryException e) {
                throw new EditorFormException(e);
            }
        }

        // Schedule publication workflow
        JobDetail jobDetail = BackgroundJob.createJahiaJob("Publication", PublicationJob.class);
        JobDataMap jobDataMap = jobDetail.getJobDataMap();
        jobDataMap.put(PublicationJob.PUBLICATION_UUIDS, uuids);
        jobDataMap.put(PublicationJob.PUBLICATION_PATHS, paths);
        jobDataMap.put(PublicationJob.SOURCE, workspaceName);
        jobDataMap.put(PublicationJob.DESTINATION, Constants.LIVE_WORKSPACE);
        jobDataMap.put(PublicationJob.CHECK_PERMISSIONS, true);
        try {
            schedulerService.scheduleJobNow(jobDetail);
        } catch (SchedulerException e) {
            throw new EditorFormException(e);
        }

        return true;
    }

    /**
     * The key a publication review row is identified by, shared with the GraphQL layer.
     *
     * Both sides must compute it the same way: the client sends back the ids it kept ticked and
     * the server intersects them against its own freshly computed set, so a drift between the two
     * would silently publish nothing. Core keys its own result by language and node identifier,
     * and clears that identifier on items carried by a translation node, hence the fallback.
     *
     * @param info one item of a publication review
     * @return a key unique within one review
     */
    public static String itemId(ComplexPublicationService.FullPublicationInfo info) {
        String identifier = info.getNodeIdentifier();
        if (identifier == null) {
            identifier = "no-identifier:" + info.getNodePath();
        }

        return info.getLanguage() + "/" + identifier;
    }

    /**
     * Publishes the subset of a publication review the user kept selected.
     *
     * This reuses the publication service and the background job exactly as {@link #publish} does:
     * the same infos call, the same DELETED and bypass-workflow filters, the same rule for which
     * uuids travel with an item, and the same job. The one difference is which items survive the
     * filter — the ones whose id the caller sent.
     *
     * The review is recomputed here rather than trusted from the client: ids that are not in the
     * recomputed set are ignored, never published. CHECK_PERMISSIONS stays on, so the job applies
     * the caller's own publication rights on top.
     *
     * @param uuids the roots the review was computed for
     * @param languages languages to publish
     * @param allSubTree whether the review descended into independently publishing sub-nodes
     * @param selectedItemIds ids, as {@link #itemId} builds them, of the rows to publish
     * @param name optional label for the publication, recorded on the job
     * @return true once the job is scheduled
     * @throws EditorFormException if the repository or the scheduler refuses
     */
    /**
     * Removes from live the subset of an unpublication review the user kept selected.
     *
     * Unpublication is not publication in reverse. Core reads LIVE as both source and
     * destination - nothing is copied, the live node is simply removed - which is also what
     * lets a node moved in EDIT still be unpublished, and it collects no references, because
     * taking a page down must not take down content other pages still use.
     *
     * Two further differences from {@link #publishSelection}, both core's: isPublishable() is
     * not consulted, since it rejects anything at or below PUBLISHED and every row of an
     * unpublication review is PUBLISHED; and the work is synchronous, so unlike a publication
     * there is no background job and this returns once live has actually changed.
     *
     * @param uuids the roots the review was computed for
     * @param languages languages to unpublish
     * @param allSubTree whether the review descended into independently publishing sub-nodes
     * @param selectedItemIds ids, as {@link #itemId} builds them, of the rows to remove
     * @return true when at least one node was removed from live
     * @throws EditorFormException if the repository refuses
     */
    public boolean unpublishSelection(Collection<String> uuids, Collection<String> languages, boolean allSubTree,
                                      Collection<String> selectedItemIds) throws EditorFormException {
        if (selectedItemIds == null || selectedItemIds.isEmpty()) {
            return false;
        }

        Set<String> selected = new HashSet<>(selectedItemIds);
        JCRSessionWrapper session;
        try {
            session = JCRSessionFactory.getInstance().getCurrentUserSession();
        } catch (Exception e) {
            throw new EditorFormException("Cannot open a session to unpublish", e);
        }

        // Recomputed here, never trusted from the client: ids outside the recomputed set are
        // ignored. The unpublish call then applies the caller's own publish rights per node.
        Collection<ComplexPublicationService.FullPublicationInfo> filteredInfos =
            publicationService.getFullUnpublicationInfos(uuids, languages, allSubTree, session).stream()
                .filter(info -> info.getPublicationStatus() != PublicationInfo.DELETED)
                .filter(ComplexPublicationService.FullPublicationInfo::isAllowedToPublishWithoutWorkflow)
                .filter(info -> selected.contains(itemId(info)))
                .collect(Collectors.toList());

        if (filteredInfos.isEmpty()) {
            return false;
        }

        // Same rule as publishSelection(): an item travels with its translation node and any
        // deleted ones, so a language leaves live together with its content.
        LinkedList<String> uuidsToUnpublish = new LinkedList<>();
        for (ComplexPublicationService.FullPublicationInfo info : filteredInfos) {
            if (info.getNodeIdentifier() != null) {
                uuidsToUnpublish.add(info.getNodeIdentifier());
            }

            if (info.getTranslationNodeIdentifier() != null) {
                uuidsToUnpublish.add(info.getTranslationNodeIdentifier());
            }

            uuidsToUnpublish.addAll(info.getDeletedTranslationNodeIdentifiers());
        }

        try {
            return !JCRPublicationService.getInstance().unpublish(uuidsToUnpublish, true).isEmpty();
        } catch (RepositoryException e) {
            throw new EditorFormException(e);
        }
    }

    public boolean publishSelection(Collection<String> uuids, Collection<String> languages, boolean allSubTree,
                                    Collection<String> selectedItemIds, String name) throws EditorFormException {
        if (selectedItemIds == null || selectedItemIds.isEmpty()) {
            return false;
        }

        Set<String> selected = new HashSet<>(selectedItemIds);
        JCRSessionWrapper session;
        try {
            session = JCRSessionFactory.getInstance().getCurrentUserSession();
        } catch (Exception e) {
            throw new EditorFormException("Cannot open a session to publish", e);
        }

        Collection<ComplexPublicationService.FullPublicationInfo> filteredInfos =
            publicationService.getFullPublicationInfos(uuids, languages, allSubTree, session).stream()
                .filter(info -> info.getPublicationStatus() != PublicationInfo.DELETED)
                .filter(ComplexPublicationService.FullPublicationInfo::isAllowedToPublishWithoutWorkflow)
                .filter(info -> selected.contains(itemId(info)))
                .collect(Collectors.toList());

        if (filteredInfos.isEmpty()) {
            return false;
        }

        // Same rule as publish(): an item travels with its translation node and any deleted ones.
        LinkedList<String> uuidsToPublish = new LinkedList<>();
        for (ComplexPublicationService.FullPublicationInfo info : filteredInfos) {
            if (info.getNodeIdentifier() != null) {
                uuidsToPublish.add(info.getNodeIdentifier());
            }

            if (info.getTranslationNodeIdentifier() != null) {
                uuidsToPublish.add(info.getTranslationNodeIdentifier());
            }

            uuidsToPublish.addAll(info.getDeletedTranslationNodeIdentifiers());
        }

        String workspaceName = session.getWorkspace().getName();
        List<String> paths = new ArrayList<>();
        for (String uuidToPublish : uuidsToPublish) {
            try {
                paths.add(session.getNodeByIdentifier(uuidToPublish).getPath());
            } catch (RepositoryException e) {
                throw new EditorFormException(e);
            }
        }

        JobDetail jobDetail = BackgroundJob.createJahiaJob("Publication", PublicationJob.class);
        JobDataMap jobDataMap = jobDetail.getJobDataMap();
        jobDataMap.put(PublicationJob.PUBLICATION_UUIDS, uuidsToPublish);
        jobDataMap.put(PublicationJob.PUBLICATION_PATHS, paths);
        jobDataMap.put(PublicationJob.SOURCE, workspaceName);
        jobDataMap.put(PublicationJob.DESTINATION, Constants.LIVE_WORKSPACE);
        jobDataMap.put(PublicationJob.CHECK_PERMISSIONS, true);
        if (name != null && !name.trim().isEmpty()) {
            jobDataMap.put(PublicationJob.PUBLICATION_TITLE, name);
        }

        try {
            schedulerService.scheduleJobNow(jobDetail);
        } catch (SchedulerException e) {
            throw new EditorFormException(e);
        }

        return true;
    }
}
