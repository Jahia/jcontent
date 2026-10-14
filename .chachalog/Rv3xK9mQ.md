---
# Allowed version bumps: patch, minor, major
"@jahia/jcontent": minor
---

Publishing a page or a content item now opens a React publication review screen instead of the legacy GWT one. It lists what will go live as a tree that says why each item is there: an item sits under the nearest ancestor also being published, and anything core pulled in by a reference sits under the content that calls it, marked as a reference. Each row carries its publication status, last publication and last modification, with per-row checkboxes so an editor can leave part of the selection behind, and an editable publication name. Unpublish and publish-in-all-languages still use the previous screen.
