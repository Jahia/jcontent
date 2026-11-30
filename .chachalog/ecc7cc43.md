---
"@jahia/jcontent": minor
---

Tag, Categorize and Replace a value: bulk actions that change several items at once, from the Bulk menu. Each run shows its progress, can be stopped, and reports the items it could not change with the reason; a selection over 1000 items (`bulkActionsMaxItems`) is refused. Replace a value changes several fields in one run, including the fields of the mixins that every selected item carries and the reference fields, with a content picker; it replaces or adds to the values of a multiple field, writes a translated field in the chosen languages, and can open the publication of the changed items (#3009)
