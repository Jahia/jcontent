/*
 * MIT License
 *
 * Copyright (c) 2002 - 2022 Jahia Solutions Group. All rights reserved.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
package org.jahia.modules.contenteditor.utils;

import org.apache.commons.lang.StringUtils;
import org.jahia.api.Constants;
import org.jahia.modules.graphql.provider.dxm.DataFetchingException;
import org.jahia.services.content.JCRContentUtils;
import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.JCRSessionFactory;
import org.jahia.services.content.JCRSessionWrapper;
import org.jahia.services.content.JCRTemplate;
import org.jahia.services.content.decorator.JCRSiteNode;
import org.jahia.services.content.nodetypes.ConstraintsHelper;
import org.jahia.services.content.nodetypes.ExtendedNodeType;
import org.jahia.services.content.nodetypes.NodeTypeRegistry;
import org.jahia.utils.LanguageCodeConverters;
import org.jahia.utils.NodeTypesUtils;
import org.osgi.framework.Bundle;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pl.touk.throwing.ThrowingConsumer;

import javax.jcr.ItemNotFoundException;
import javax.jcr.RepositoryException;
import javax.jcr.Value;
import java.util.*;
import java.util.stream.Stream;

/**
 * Utility class for Content Editor
 */
public class ContentEditorUtils {

    private static final Logger logger = LoggerFactory.getLogger(ContentEditorUtils.class);
    private static final String LOCK_TYPES = "j:lockTypes";

    private ContentEditorUtils() {
        // prevent new instance of this class
    }

    /**
     * For the given node, return the allowed node types as child node
     *
     * @param currentNode            given node
     * @param childNodeName          the child node name:
     *                               if not null: will check named constraints for this child name
     *                               if null: will check for not named constraints
     * @param useContributeNodeTypes if true, check the contribute property on the node
     * @param filterNodeType         returns nodetypes that match this value
     * @return a Set of nodeTypes name allowed to be set as child node of the given node
     */
    public static Set<String> getAllowedNodeTypesAsChildNode(JCRNodeWrapper currentNode, String childNodeName, boolean useContributeNodeTypes, boolean includeSubTypes, List<String> filterNodeType) {
        try {
            // look for definition
            Set<String> definitionAllowedTypes = getChildNodeTypes(currentNode, filterNodeType, childNodeName, includeSubTypes);

            // Filter contribute types
            if (useContributeNodeTypes) {
                Set<String> resolvedContributeTypes = getContributeTypes(currentNode, definitionAllowedTypes);
                if (resolvedContributeTypes != null && !resolvedContributeTypes.isEmpty()) {
                    return resolvedContributeTypes;
                }
            }

            return definitionAllowedTypes;
        } catch (RepositoryException e) {
            throw new DataFetchingException(e);
        }
    }

    private static final List<String> recursiveContributeTypes = Arrays.asList(Constants.JAHIANT_FOLDER, "jnt:contentFolder");

    private static boolean isRecursiveNodeType(JCRNodeWrapper node) {
        return recursiveContributeTypes.stream().anyMatch(s -> {
            try {
                return node.isNodeType(s);
            } catch (RepositoryException e) {
                return false;
            }
        });
    }

    private static Set<String> getContributeTypes(JCRNodeWrapper node, Set<String> definitionAllowedTypes) throws RepositoryException {
        if (node.isNodeType("jmix:contributeMode") && node.hasProperty("j:contributeTypes")) {
            Value[] contributeTypes = node.getProperty("j:contributeTypes").getValues();
            Set<String> resolvedContributeTypes = new HashSet<>();
            Arrays.stream(contributeTypes).forEach(type -> definitionAllowedTypes.forEach(allowedType -> {
                    try {
                        if (NodeTypeRegistry.getInstance().getNodeType(type.getString()).isNodeType(allowedType)) {
                            resolvedContributeTypes.add(type.getString());
                        }
                    } catch (RepositoryException e) {
                        throw new DataFetchingException(e);
                    }
                })
            );
            return resolvedContributeTypes;
        } else if (isRecursiveNodeType(node)) {
            // recurse on parent to check if contribute types exists
            JCRNodeWrapper parent;
            try {
                parent = node.getParent();
            } catch (ItemNotFoundException e) {
                // no parent anymore
                return Collections.emptySet();
            }
            return getContributeTypes(parent, definitionAllowedTypes);
        }
        return Collections.emptySet();
    }

    private static Set<String> getChildNodeTypes(JCRNodeWrapper node, List<String> filterNodeType, String childNodeName, boolean includeSubTypes) throws RepositoryException {
        Set<String> allowedTypes = new HashSet<>();
        Set<String> availableTypes = new HashSet<>(ConstraintsHelper.getConstraintSet(node, childNodeName));
        if (availableTypes.isEmpty()) {
            availableTypes.addAll(ConstraintsHelper.getConstraintSet(node));
        }
        availableTypes.forEach(type -> {
            try {
                ExtendedNodeType nodeType = NodeTypeRegistry.getInstance().getNodeType(type);
                Stream<ExtendedNodeType> typesToCheck = Stream.concat(nodeType.getSubtypesAsList().stream(), Stream.of(nodeType));
                typesToCheck.forEach(subType -> getAllowedTypes(allowedTypes, filterNodeType, subType, includeSubTypes));
            } catch (RepositoryException e) {
                // ignore unknown type
            }
        });
        return allowedTypes;
    }

    private static void getAllowedTypes(Set<String> allowedTypes, List<String> filterNodeType, ExtendedNodeType subType, boolean includeSubTypes) {
        if (filterNodeType != null) {
            filterNodeType.forEach(filterType -> {
                try {
                    if (NodeTypeRegistry.getInstance().getNodeType(filterType).isMixin() || includeSubTypes) {
                        if (subType.isNodeType(filterType)) {
                            allowedTypes.add(subType.getName());
                        }
                    } else {
                        if (subType.getName().equals(filterType)) {
                            allowedTypes.add(subType.getName());
                        }
                    }
                } catch (RepositoryException e) {
                    logger.warn("Unknown node type '{}', skipping", filterType);
                }
            });
        } else {
            allowedTypes.add(subType.getName());
        }
    }

    public static JCRNodeWrapper resolveNodeFromPathorUUID(String uuidOrPath, Locale locale) throws RepositoryException {
        Locale fallbackLocale = JCRTemplate.getInstance().doExecuteWithSystemSession(jcrSessionWrapper -> {
            JCRNodeWrapper node;
            if (org.apache.commons.lang.StringUtils.startsWith(uuidOrPath, "/")) {
                node = jcrSessionWrapper.getNode(uuidOrPath);
            } else {
                node = jcrSessionWrapper.getNodeByIdentifier(uuidOrPath);
            }

            JCRSiteNode site = node.getResolveSite();
            if (site != null && site.isMixLanguagesActive()) {
                return LanguageCodeConverters.getLocaleFromCode(site.getDefaultLanguage());
            }

            return null;
        });

        JCRSessionWrapper session = JCRSessionFactory.getInstance().getCurrentUserSession(Constants.EDIT_WORKSPACE, locale, fallbackLocale);
        if (StringUtils.startsWith(uuidOrPath, "/")) {
            return session.getNode(uuidOrPath);
        } else {
            return session.getNodeByIdentifier(uuidOrPath);
        }
    }

    public static String getLabelKey(String key, Bundle originBundle) {
        if (!StringUtils.isEmpty(key) && !key.contains(":") && originBundle != null) {
            return originBundle.getSymbolicName() + ":" + key;
        }

        return key;
    }

    /**
     * Check that the current user may use the node's type, with the same component permission
     * on the site that is required to create content of this type.
     *
     * @param node the node to check
     * @return true if the user has the component permission of the node's type, or if the type requires none
     */
    public static boolean hasComponentPermission(JCRNodeWrapper node) throws RepositoryException {
        JCRSiteNode site = node.getResolveSite();
        return site == null || NodeTypesUtils.checkPermissionForType(node.getPrimaryNodeTypeName(), site);
    }

    /**
     * Check whether a lock keeps the current user from editing the node, as
     * {@link JCRContentUtils#isLockedAndCannotBeEdited(JCRNodeWrapper)} does, except for the user's own lock
     * while core is still writing it.
     *
     * @param node the node to check
     * @return true if the node is locked by someone other than the current user
     */
    public static boolean isLockedAndCannotBeEdited(JCRNodeWrapper node) throws RepositoryException {
        return JCRContentUtils.isLockedAndCannotBeEdited(node) && !isOwnLockBeingWritten(node, node.getSession().getUser().getName());
    }

    // Core saves the JCR lock before j:lockTypes, so in between the lock reads as owned by nobody.
    static boolean isOwnLockBeingWritten(JCRNodeWrapper node, String username) throws RepositoryException {
        return !node.hasProperty(LOCK_TYPES) && node.hasProperty(Constants.JCR_LOCKOWNER)
            && username.equals(node.getProperty(Constants.JCR_LOCKOWNER).getString());
    }
}
