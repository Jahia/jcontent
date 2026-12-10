---
# Allowed version bumps: patch, minor, major
"@jahia/jcontent": minor
---

Exposed `CloseConfirmationDialog`, so a module that adds an action to Content Editor can show the "Unsaved changes" dialog before the action runs. Its optional `title` and `message` props replace the default texts of the dialog.
