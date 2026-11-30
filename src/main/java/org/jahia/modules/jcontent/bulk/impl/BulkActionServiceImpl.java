package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.api.Constants;
import org.jahia.modules.contenteditor.osgi.JContentConfig;
import org.jahia.modules.jcontent.bulk.BulkActionService;
import org.jahia.modules.jcontent.bulk.BulkErrorCode;
import org.jahia.modules.jcontent.bulk.BulkFailure;
import org.jahia.modules.jcontent.bulk.BulkInputException;
import org.jahia.modules.jcontent.bulk.BulkMultipleMode;
import org.jahia.modules.jcontent.bulk.BulkPropertyChange;
import org.jahia.modules.jcontent.bulk.BulkResult;
import org.jahia.modules.jcontent.bulk.BulkValuesMode;
import org.jahia.services.content.JCRContentUtils;
import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.JCRPropertyWrapper;
import org.jahia.services.content.JCRSessionFactory;
import org.jahia.services.content.JCRSessionWrapper;
import org.jahia.services.content.decorator.JCRSiteNode;
import org.jahia.services.content.nodetypes.ExtendedPropertyDefinition;
import org.jahia.services.tags.TaggingService;
import org.jahia.services.usermanager.JahiaUser;
import org.jahia.utils.LanguageCodeConverters;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.component.annotations.Reference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.jcr.PropertyType;
import javax.jcr.RepositoryException;
import javax.jcr.Value;
import javax.jcr.ValueFactory;
import javax.jcr.security.Privilege;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.IntSupplier;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;

/**
 * Runs the bulk actions on the session of the current user, never on a system session: the repository applies
 * the rights of the user to every read and to every write.
 */
@Component(service = BulkActionService.class)
public class BulkActionServiceImpl implements BulkActionService {

    private static final Logger logger = LoggerFactory.getLogger(BulkActionServiceImpl.class);

    private static final String CONTENT_TYPE = "jnt:content";
    private static final String PAGE_TYPE = "jnt:page";
    private static final String CATEGORY_TYPE = "jnt:category";
    private static final String TAGGED_MIXIN = "jmix:tagged";
    private static final String TAGS_PROPERTY = "j:tagList";
    private static final String CATEGORIZED_MIXIN = "jmix:categorized";
    private static final String CATEGORIES_PROPERTY = "j:defaultCategory";

    /** Opens the session of the current user in the edit workspace. */
    @FunctionalInterface
    interface SessionSource {
        JCRSessionWrapper get(Locale locale) throws RepositoryException;
    }

    /** What an operation does with one item. */
    @FunctionalInterface
    private interface ItemChange {
        /**
         * @param touched receives every session the change wrote in, before it writes
         * @return whether the item was written; {@code false} when it already was in the wanted state
         */
        boolean apply(JCRNodeWrapper node, Set<JCRSessionWrapper> touched) throws RepositoryException, BulkItemException;
    }

    /** One property to write on a node: {@code values} is {@code null} to remove the property. */
    private static final class Write {
        private final JCRNodeWrapper node;
        private final String name;
        private final int type;
        private final boolean multiple;
        private final List<BulkValue> values;

        private Write(JCRNodeWrapper node, String name, int type, boolean multiple, List<BulkValue> values) {
            this.node = node;
            this.name = name;
            this.type = type;
            this.multiple = multiple;
            this.values = values;
        }

        private void apply() throws RepositoryException {
            if (values == null) {
                node.getProperty(name).remove();
                return;
            }

            ValueFactory factory = node.getSession().getValueFactory();
            if (multiple) {
                Value[] written = new Value[values.size()];
                for (int i = 0; i < written.length; i++) {
                    written[i] = toValue(factory, type, values.get(i));
                }

                node.setProperty(name, written);
            } else {
                node.setProperty(name, toValue(factory, type, values.get(0)));
            }
        }
    }

    private IntSupplier maxItems = () -> BulkLimit.DEFAULT_MAX_ITEMS;
    private UnaryOperator<String> tagNormalizer = UnaryOperator.identity();
    private final SessionSource sessions;
    private final Supplier<String> userName;

    public BulkActionServiceImpl() {
        this.sessions = locale -> JCRSessionFactory.getInstance().getCurrentUserSession(Constants.EDIT_WORKSPACE, locale);
        this.userName = () -> {
            JahiaUser user = JCRSessionFactory.getInstance().getCurrentUser();
            return user == null ? "unknown" : user.getUsername();
        };
    }

    BulkActionServiceImpl(IntSupplier maxItems, UnaryOperator<String> tagNormalizer, SessionSource sessions, Supplier<String> userName) {
        this.maxItems = maxItems;
        this.tagNormalizer = tagNormalizer;
        this.sessions = sessions;
        this.userName = userName;
    }

    @Reference
    public void setConfig(JContentConfig config) {
        this.maxItems = config::getBulkActionsMaxItems;
    }

    @Reference
    public void setTaggingService(TaggingService taggingService) {
        this.tagNormalizer = tag -> taggingService.getTagHandler().execute(tag);
    }

    @Override
    public int getMaxItems() {
        return maxItems.getAsInt();
    }

    @Override
    public BulkResult tag(List<String> items, BulkValuesMode mode, List<String> tags, Locale locale) {
        final String operation = "tag";
        List<String> references = items(operation, items);
        List<BulkValue> chosen = new ArrayList<>();
        BulkRequests.values(mode, tags, tagNormalizer).forEach(tag -> chosen.add(new BulkValue(tag, tag)));
        return run(operation, session(locale), references,
                (node, touched) -> applyList(node, TAGGED_MIXIN, TAGS_PROPERTY, PropertyType.STRING, mode, chosen, touched));
    }

    @Override
    public BulkResult categorize(List<String> items, BulkValuesMode mode, List<String> categories, Locale locale) {
        final String operation = "categorize";
        List<String> references = items(operation, items);
        List<String> categoryReferences = BulkRequests.values(mode, categories, UnaryOperator.identity());
        JCRSessionWrapper session = session(locale);
        List<BulkValue> chosen = categories(session, categoryReferences);
        return run(operation, session, references,
                (node, touched) -> applyList(node, CATEGORIZED_MIXIN, CATEGORIES_PROPERTY, PropertyType.WEAKREFERENCE, mode, chosen, touched));
    }

    @Override
    public BulkResult setProperties(List<String> items, List<BulkPropertyChange> changes, Locale locale) {
        final String operation = "setProperties";
        List<String> references = items(operation, items);
        List<BulkPropertyChange> checked = BulkRequests.changes(changes);
        // The items a reference points to are the same for every item of the call: each is read once.
        Map<String, JCRNodeWrapper> targets = new HashMap<>();
        return run(operation, session(locale), references,
                (node, touched) -> applyChanges(node, checked, locale, targets, touched));
    }

    // The limit is checked first: a call over the limit is refused before anything is read.
    private List<String> items(String operation, List<String> items) {
        try {
            return BulkRequests.items(items, getMaxItems());
        } catch (BulkInputException e) {
            logger.info("Bulk {} by {} refused: {} item(s), limit {}", operation, userName.get(), items == null ? 0 : items.size(), getMaxItems());
            throw e;
        }
    }

    private JCRSessionWrapper session(Locale locale) {
        try {
            return sessions.get(locale);
        } catch (RepositoryException e) {
            throw new IllegalStateException("Cannot open the session of the current user", e);
        }
    }

    private BulkResult run(String operation, JCRSessionWrapper session, List<String> items, ItemChange change) {
        List<String> saved = new ArrayList<>();
        List<String> unchanged = new ArrayList<>();
        List<BulkFailure> failed = new ArrayList<>();
        for (String item : items) {
            BulkFailure failure = process(operation, session, item, change, saved, unchanged);
            if (failure != null) {
                failed.add(failure);
            }
        }

        // One line per call, with counts only: never a path or a value.
        logger.info("Bulk {} by {}: {} item(s), {} saved, {} unchanged, {} failed",
                operation, session.getUserID(), items.size(), saved.size(), unchanged.size(), failed.size());
        return new BulkResult(saved, unchanged, failed);
    }

    /**
     * Deals with one item: it is saved on its own, so that its failure does not lose the items before it.
     *
     * @return the failure of the item, {@code null} when it was saved or left unchanged
     */
    private BulkFailure process(String operation, JCRSessionWrapper session, String item, ItemChange change, List<String> saved, List<String> unchanged) {
        JCRNodeWrapper node = null;
        Set<JCRSessionWrapper> touched = new LinkedHashSet<>();
        try {
            node = item(session, item);
            checkItem(node);
            if (change.apply(node, touched)) {
                for (JCRSessionWrapper written : touched) {
                    written.save();
                }

                saved.add(item);
            } else {
                unchanged.add(item);
            }

            return null;
        } catch (BulkItemException | RepositoryException | RuntimeException e) {
            // What the failed item left pending must not be saved with the next item.
            touched.add(session);
            touched.forEach(BulkActionServiceImpl::discard);
            BulkErrorCode code = BulkErrors.codeOf(e);
            if (code == BulkErrorCode.ERROR) {
                logger.warn("Bulk {} could not change an item", operation, e);
            } else {
                logger.debug("Bulk {} did not change {}: {}", operation, item, code, e);
            }

            return new BulkFailure(item, pathOf(node, item), nameOf(node), code, BulkErrors.messageOf(e));
        }
    }

    // An item the user cannot read is reported as an item that does not exist.
    private static JCRNodeWrapper item(JCRSessionWrapper session, String reference) throws BulkItemException {
        try {
            return resolve(session, reference);
        } catch (RepositoryException | RuntimeException e) {
            throw new BulkItemException(BulkErrorCode.NOT_FOUND, BulkErrors.NOT_FOUND_MESSAGE);
        }
    }

    private static JCRNodeWrapper resolve(JCRSessionWrapper session, String reference) throws RepositoryException {
        return reference.startsWith("/") ? session.getNode(reference) : session.getNodeByIdentifier(reference);
    }

    private static void checkItem(JCRNodeWrapper node) throws RepositoryException, BulkItemException {
        if (!node.isNodeType(CONTENT_TYPE) && !node.isNodeType(PAGE_TYPE)) {
            throw new BulkItemException(BulkErrorCode.INVALID_TYPE, "The item is not a content item or a page.");
        }

        if (!node.hasPermission(Privilege.JCR_MODIFY_PROPERTIES)) {
            throw new BulkItemException(BulkErrorCode.ACCESS_DENIED, BulkErrors.ACCESS_DENIED_MESSAGE);
        }

        // The lock of an item does not cover its translations: without this check a translated property would be written.
        if (JCRContentUtils.isLockedAndCannotBeEdited(node)) {
            throw new BulkItemException(BulkErrorCode.LOCKED, BulkErrors.LOCKED_MESSAGE);
        }
    }

    private static void discard(JCRSessionWrapper session) {
        try {
            session.refresh(false);
        } catch (RepositoryException | RuntimeException e) {
            logger.warn("Cannot discard the pending changes of a failed item", e);
        }
    }

    private static String pathOf(JCRNodeWrapper node, String item) {
        return node == null ? item : node.getPath();
    }

    private static String nameOf(JCRNodeWrapper node) {
        try {
            return node == null ? null : node.getDisplayableName();
        } catch (RuntimeException e) {
            return node.getName();
        }
    }

    private List<BulkValue> categories(JCRSessionWrapper session, List<String> references) {
        List<BulkValue> categories = new ArrayList<>();
        for (String reference : references) {
            try {
                JCRNodeWrapper category = resolve(session, reference);
                if (!category.isNodeType(CATEGORY_TYPE)) {
                    throw new BulkInputException(reference + " is not a category.");
                }

                categories.add(new BulkValue(category.getIdentifier(), category.getIdentifier()));
            } catch (RepositoryException | IllegalArgumentException e) {
                throw new BulkInputException("The category " + reference + " was not found.");
            }
        }

        return categories;
    }

    private static boolean applyList(JCRNodeWrapper node, String mixin, String property, int type, BulkValuesMode mode, List<BulkValue> chosen,
            Set<JCRSessionWrapper> touched) throws RepositoryException {
        Write write = plan(node, property, type, true, mode, chosen);
        if (write == null) {
            return false;
        }

        touched.add(node.getSession());
        if (write.values != null && !node.isNodeType(mixin)) {
            node.addMixin(mixin);
        }

        write.apply();
        return true;
    }

    private boolean applyChanges(JCRNodeWrapper node, List<BulkPropertyChange> changes, Locale locale, Map<String, JCRNodeWrapper> targets,
            Set<JCRSessionWrapper> touched) throws RepositoryException, BulkItemException {
        // Every change is checked before the first one is written.
        List<Write> writes = new ArrayList<>();
        for (BulkPropertyChange change : changes) {
            plan(node, change, locale, targets, writes);
        }

        for (Write write : writes) {
            touched.add(write.node.getSession());
            write.apply();
        }

        return !writes.isEmpty();
    }

    private void plan(JCRNodeWrapper node, BulkPropertyChange change, Locale locale, Map<String, JCRNodeWrapper> targets, List<Write> writes)
            throws RepositoryException, BulkItemException {
        String name = change.getName();
        ExtendedPropertyDefinition definition = node.getApplicablePropertyDefinition(name);
        if (definition == null
                || !BulkEligibility.isBulkEditable(definition.getName(), definition.getRequiredType(), definition.isHidden(), definition.isProtected())) {
            throw invalid("The property " + name + " cannot be changed in bulk on this item.");
        }

        if (change.isClear() && definition.isMandatory()) {
            throw invalid("The property " + name + " is mandatory: it cannot be cleared.");
        }

        if (!change.isClear() && !definition.isMultiple() && change.getValues().size() != 1) {
            throw invalid("The property " + name + " takes one value.");
        }

        List<BulkValue> entered = change.isClear() ? Collections.emptyList() : entered(node.getSession(), definition, change.getValues(), targets);
        boolean isAppending = !change.isClear() && definition.isMultiple() && change.getMode() == BulkMultipleMode.APPEND;
        BulkValuesMode mode = isAppending ? BulkValuesMode.ADD : BulkValuesMode.REPLACE;
        for (Locale language : languages(node, definition, change, locale)) {
            Write write = plan(localized(node, language), name, definition.getRequiredType(), definition.isMultiple(), mode, entered);
            if (write != null) {
                writes.add(write);
            }
        }
    }

    /**
     * @return what to write for the property to hold the wanted values, {@code null} when it already does
     */
    private static Write plan(JCRNodeWrapper node, String name, int type, boolean multiple, BulkValuesMode mode, List<BulkValue> entered)
            throws RepositoryException {
        List<BulkValue> held = held(node, name, type);
        List<BulkValue> wanted = BulkValueLists.merge(mode, held, entered);
        if (BulkValueLists.sameValues(held, wanted)) {
            return null;
        }

        return new Write(node, name, type, multiple, wanted.isEmpty() ? null : wanted);
    }

    private static List<BulkValue> held(JCRNodeWrapper node, String name, int type) throws RepositoryException {
        if (!node.hasProperty(name)) {
            return Collections.emptyList();
        }

        JCRPropertyWrapper property = node.getProperty(name);
        Value[] values = property.isMultiple() ? property.getValues() : new Value[]{property.getValue()};
        List<BulkValue> held = new ArrayList<>();
        for (Value value : values) {
            held.add(new BulkValue(BulkValueCoercer.keyOf(type, value.getString()), value));
        }

        return held;
    }

    private static List<BulkValue> entered(JCRSessionWrapper session, ExtendedPropertyDefinition definition, List<String> texts,
            Map<String, JCRNodeWrapper> targets) throws RepositoryException, BulkItemException {
        List<BulkValue> entered = new ArrayList<>();
        for (String text : texts) {
            entered.add(BulkEligibility.isReference(definition.getRequiredType())
                    ? reference(session, definition, text, targets)
                    : BulkValueCoercer.coerce(definition.getRequiredType(), text));
        }

        return entered;
    }

    // A reference is the identifier or the path of an item the user can read, of a type the property accepts.
    private static BulkValue reference(JCRSessionWrapper session, ExtendedPropertyDefinition definition, String text,
            Map<String, JCRNodeWrapper> targets) throws RepositoryException, BulkItemException {
        JCRNodeWrapper target = targets.get(text);
        if (target == null) {
            try {
                target = resolve(session, text);
            } catch (RepositoryException | RuntimeException e) {
                throw invalid("The referenced item " + text + " was not found.");
            }

            targets.put(text, target);
        }

        String[] accepted = definition.getValueConstraints();
        if (accepted != null && accepted.length > 0 && !isOneOf(target, accepted)) {
            throw invalid("The referenced item " + text + " is not of a type the property " + definition.getName() + " accepts.");
        }

        return new BulkValue(target.getIdentifier(), target.getIdentifier());
    }

    private static boolean isOneOf(JCRNodeWrapper node, String[] types) throws RepositoryException {
        for (String type : types) {
            if (node.isNodeType(type)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return the languages the change is written in, each checked against the site and the rights of the user;
     *         one {@code null} for a property that is not translated
     */
    private static List<Locale> languages(JCRNodeWrapper node, ExtendedPropertyDefinition definition, BulkPropertyChange change, Locale locale)
            throws RepositoryException, BulkItemException {
        if (!definition.isInternationalized()) {
            return Collections.singletonList(null);
        }

        Set<Locale> languages = new LinkedHashSet<>();
        change.getLanguages().forEach(code -> languages.add(LanguageCodeConverters.languageCodeToLocale(code)));
        if (languages.isEmpty()) {
            if (locale == null) {
                throw invalid("The property " + definition.getName() + " is translated: a language is needed.");
            }

            languages.add(locale);
        }

        JCRSiteNode site = node.getResolveSite();
        Set<String> siteLanguages = site == null ? Collections.emptySet() : site.getLanguages();
        String workspace = node.getSession().getWorkspace().getName();
        for (Locale language : languages) {
            if (siteLanguages != null && !siteLanguages.isEmpty() && !siteLanguages.contains(language.toString())) {
                throw invalid("The language " + language + " is not a language of the site.");
            }

            if (!node.hasPermission("jcr:modifyProperties_" + workspace + "_" + language)) {
                throw new BulkItemException(BulkErrorCode.ACCESS_DENIED, "You are not allowed to change this item in the language " + language + ".");
            }
        }

        return new ArrayList<>(languages);
    }

    // A translated property is written through a session of its language, as the repository expects it.
    private JCRNodeWrapper localized(JCRNodeWrapper node, Locale language) throws RepositoryException {
        if (language == null || language.equals(node.getSession().getLocale())) {
            return node;
        }

        return sessions.get(language).getNodeByIdentifier(node.getIdentifier());
    }

    private static Value toValue(ValueFactory factory, int type, BulkValue value) throws RepositoryException {
        Object payload = value.getPayload();
        if (payload instanceof Value) {
            return (Value) payload;
        }

        switch (type) {
            case PropertyType.BOOLEAN:
                return factory.createValue(((Boolean) payload).booleanValue());
            case PropertyType.LONG:
                return factory.createValue(((Long) payload).longValue());
            case PropertyType.DOUBLE:
                return factory.createValue(((Double) payload).doubleValue());
            case PropertyType.DECIMAL:
                return factory.createValue((BigDecimal) payload);
            case PropertyType.DATE:
                return factory.createValue((Calendar) payload);
            case PropertyType.REFERENCE:
            case PropertyType.WEAKREFERENCE:
                return factory.createValue((String) payload, type);
            default:
                return factory.createValue((String) payload);
        }
    }

    private static BulkItemException invalid(String message) {
        return new BulkItemException(BulkErrorCode.INVALID_INPUT, message);
    }
}
