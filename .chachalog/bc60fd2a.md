---
# Allowed version bumps: patch, minor, major
"@jahia/jcontent": minor
---

Added `isExternal` to the node data of the Content Editor. A header tab can now read it in its `isDisplayable` function, to hide itself on a node of an external provider.
