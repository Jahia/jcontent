package org.jahia.modules.contenteditor.utils;

import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.JCRPropertyWrapper;
import org.junit.Test;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class ContentEditorUtilsLockTest {

    @Test
    public void readsTheJcrLockOfTheUserWithNoLockTypeYetAsTheUsersOwnLock() throws Exception {
        assertTrue(ContentEditorUtils.isOwnLockBeingWritten(node(lockOwner("root")), "root"));
    }

    @Test
    public void readsTheJcrLockOfAnotherUserAsNotTheUsersOwnLock() throws Exception {
        assertFalse(ContentEditorUtils.isOwnLockBeingWritten(node(lockOwner("mathias")), "root"));
    }

    @Test
    public void leavesAWrittenLockToTheLockTypes() throws Exception {
        Map<String, String> properties = lockOwner("root");
        properties.put("j:lockTypes", "mathias:user");
        assertFalse(ContentEditorUtils.isOwnLockBeingWritten(node(properties), "root"));
    }

    @Test
    public void readsANodeWithNoJcrLockAsNotTheUsersOwnLock() throws Exception {
        assertFalse(ContentEditorUtils.isOwnLockBeingWritten(node(new HashMap<>()), "root"));
    }

    private static Map<String, String> lockOwner(String owner) {
        Map<String, String> properties = new HashMap<>();
        properties.put("jcr:lockOwner", owner);
        return properties;
    }

    private static JCRNodeWrapper node(Map<String, String> properties) {
        return (JCRNodeWrapper) Proxy.newProxyInstance(ContentEditorUtilsLockTest.class.getClassLoader(),
            new Class<?>[]{JCRNodeWrapper.class}, (proxy, method, args) -> {
                if ("hasProperty".equals(method.getName())) {
                    return properties.containsKey((String) args[0]);
                }
                if ("getProperty".equals(method.getName()) && properties.containsKey((String) args[0])) {
                    return property(properties.get((String) args[0]));
                }
                throw new UnsupportedOperationException(method.getName());
            });
    }

    private static JCRPropertyWrapper property(String value) {
        return (JCRPropertyWrapper) Proxy.newProxyInstance(ContentEditorUtilsLockTest.class.getClassLoader(),
            new Class<?>[]{JCRPropertyWrapper.class}, (proxy, method, args) -> {
                if ("getString".equals(method.getName())) {
                    return value;
                }
                throw new UnsupportedOperationException(method.getName());
            });
    }
}
