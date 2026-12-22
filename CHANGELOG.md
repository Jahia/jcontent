# @jahia/jcontent Changelog

## 3.10.0

### New Features

* Modules can now build their own multi-language editing screens on top of Content Editor: the field renderer and the fieldset filter are exported to federation, and a field's description can be suppressed so the same field can be repeated down a list without repeating its help text.

* The preview of the content editor shows the values that you type before you save them, on Jahia 8.2.4 and later with graphql-dxm-provider 3.14 and later.

* Added a way for a Content Editor tab added by a module to hide itself on content from an external provider.

* Exposed `CloseConfirmationDialog`, so a module that adds an action to Content Editor can show the "Unsaved changes" dialog before the action runs. Its optional `title` and `message` props replace the default texts of the dialog.

* Added a place in the History tab of the side panel where modules can add buttons, such as View versions.

* Fixed the page builder so it no longer shows a create button for a part of the page that is hidden.

* Added a `leadingAction` prop to `FormBuilder`, so a module rendering its own Content Editor form can show an action before each field, and exposed `adaptSections`, `adaptPropertyValue` and `fieldValueHasChanged` for such forms.

* Added Page Builder editing for content without a page of its own, such as a Formidable form in a content folder, also on Jahia versions before 8.2.4.0. Such content opens in the Page Builder by default, a new form included once created, unless you last chose List or Structured for it. Content without a page also previews with the site's stylesheets (#2766)

### Bug Fixes

* Fix the Content Editor GraphQL API failing to register on Jahia 8.2.3 and earlier (content history adapter) (#2880)

* Fixed Content Editor so that saving keeps a stored password the form cannot display, unless a new value is typed.

* The image picker now only offers images a browser can actually display. Formats such as TIFF or PSD, which the repository counts as images but no browser renders, are no longer listed or searchable there, so an image field cannot be pointed at one and end up as a broken image on the page.

* Fixed Content Editor so a rich text field keeps its unsaved text after switching to another language and back.

* Fixed template mixin fields not showing when a choicelist of an optional fieldset or an added mixin selects them (#2308)

* A menu title now carries the same icon in breadcrumbs, content type chips and headers as it does in the navigation, at the right size instead of overflowing the chip. Pages, categories, users, groups and links are drawn consistently across those places too.

* Fixed the preview so it renders the `cm` view of a content that has a content template again, in Content Folders, in pages mode and in Content Editor.

* A file uploaded from inside a picker is only selected if the picker accepts it: uploading a PDF from an image picker no longer leaves it selected with the select button enabled. Uploading an image still selects it, as before. Only uploads made while the picker is open count, so one the upload panel was still showing from earlier work in jContent is no longer picked up as if it had been chosen there.

* Fixed the position of the publication status in the content list on pages that render in standards mode, such as the dashboard of app-shell 4.0.0.

* Fixed a Page Builder crash when the page reloads in place while an area or a list is selected.

* Fixed the Edit action of the picker context menu so the Content Editor opens in front of the picker.

* Fixed the Visibility dialog so it lists only the conditions of the edited content and opens fast on large sites.

* Fixed the publication of the jContent TypeScript types to npm, so each release is now available under its own version.

* Fixed the page builder so the create button of an empty list or area is visible when the page layout gives it no width, for example in a flex container.

* Added a full-page preview link in the Details panel, so content with its own page can be opened or shared for review.

* Fix whitespace in the Content Editor validation messages, and make the label separator localizable so each language controls its own colon spacing (#2512)

## 3.8.0

### New Features

* Fixed page edits so they no longer fail, or reorder sub-pages, when the editor lacks write access to one of the sub-pages. The ordering list now locks a sub-page that the editor cannot move, and counts the sub-pages that the editor cannot see. (#2795)

* The content side panel is now exported, so a module with its own accordion route can show the same preview, details, history and usages tabs jContent's content list shows. (#2842)

* Fixed the content editor deleting a shared field's value in the other languages, and in hidden or read-only fields, when switching between two template mixins that share it.

* Changed the user and group search of the pickers so it is available to users with jContent access to the site being edited.

  Custom code that calls the `userSearch` or `groupSearch` fields of the jContent GraphQL API is affected. Pass the key of the site in `siteKey`; without one, the search runs for the system site. Each result is a user or group summary with its name, display name, first and last name, site and provider. A user matches when every word of the search term appears in its name, display name, or a first or last name the caller can read. To read anything else about a user or group, query its node by path or identifier.

* Added a Tag Manager to jContent (Manage > Tags) to list, rename and delete the tags used across a site, and to see and edit the content each tag is applied to. It is available to users holding the "Access to tag manager" permission on the site. The "Tags" entry provided by the legacy tags module is hidden from the jContent menu so only one Tag Manager appears; the tags module itself, its components and its actions are unchanged. (#2265, #2545)

* Fixed the content editor so every mixin in a chain of mixins that extend one another shows its fields when chosen.

  Where several such mixins are each offered as a separate choice, only the most derived one showed any fields: picking any of the others showed nothing to fill in, and the choice was lost on save.

* Fixed the History tab of the content editor so it loads for users whose roles are granted on a site.

* Fixed content folders so named child items defined by a content type can be created there, as they already could in Page Builder.

### Bug Fixes

* Preview now renders a record inside its hosting page from any accordion, not only the page tree, so nested content keeps the page's CSS and scripts.

* Fixed the editorial link picker crashing when the selected link target sits in a large content list. The picker now reads fewer items, and points to the search when the list is still too large to show.

* Dialogs no longer stay on screen after the page behind them has changed: navigating away while one is open closes it, the browser's own back and forward buttons included.

* Fixed the *Live* button menu so it offers the current domain when the site server name is localhost (#2792)

* Fixed the Additional section of jContent so it opens the first available app directly, instead of showing "App not found" when you first open it.

* The breadcrumbs let you back onto the page again after browsing into something the content tree does not show, such as an area: the page used to be the only entry left and was greyed out, leaving no way back to it.

* Fixed the creation of a named child content for editors who cannot see the system name field.

* Fixed content permissions so users without the permission to use a content type can no longer edit, delete, copy or move content of that type (#2809)

* Fix the French label on the reference card preview action

* Added maven.jahia.com to the Maven repositories jcontent uses to download its dependencies.

* Fixed mixin fields so that every mixin shows all fields it carries, including inherited fields. When multiple mixins inherit the same field, the field remains editable in a single place without one value overwriting another. GraphQL now always returns the list of values available for an editor form field, using an empty list when there are no values instead of null. (#2746)

* Fixed field constraint error messages being displayed with HTML-encoded punctuation instead of their original text. Also fixed encoding issues in constraint violation and broken-link messages (#2748).

* Fixed Open in Live for shared content: a node from a localhost-only site now opens on the currently selected site's hostname instead of the browsing/server domain. (#2828)

* Preview content that has a content template - a node carrying jmix:mainResource, typically stored in the Content branch - through that template instead of rendering only its view, so the preview pane shows the content the way a visitor would see it. A j:view on such a node is no longer forwarded as the template name, which used to leave the preview empty (#2753)

* Fix a template mixin switch showing and saving an outdated value of a property the mixins share (#2746)

## 3.7.1

### New Features

* Add auto-scroll indicators when dragging content in page builder (#2658)

* Fixed Visibility condition start/end datetime property so they no longer change when viewing saved values (#2653). All date/time fields are now saved in UTC and also now display datetime based on browser timezone. Clearing a visibility date property also now removes it instead of silently keeping the old value.

* Fix insertion points inserting content at the end of the list instead of at their own position

* Changed the visibility conditions upgrade: jContent now owns the date, time and day-of-week conditions, and removes the modules that provided them on every cluster node. If your environment has the `visibility` or `advanced-visibility` module installed, upgrading jContent uninstalls it, and no separate migration module is needed. Your existing visibility conditions keep working and need no edit. After the upgrade, check that neither module is listed in Administration, Modules. Do not reinstall either one: it would take ownership of the condition types back from jContent. If one of your own modules declares a dependency on `visibility`, remove that dependency before upgrading, or the module will stop loading. (#2724, #2726)

### Bug Fixes

* Keep the page builder on the same content when it reloads after a save, instead of coming back somewhere else and losing sight of the content being edited (#2664)

* Fix checkbox choice list selection not registering when clicked (#2643)

* Changed file upload so files are no longer versioned at upload time. Files are still versioned when they are published, so only the extra version taken during the upload is affected. Upload-time versioning was already removed in the GraphQL provider 3.9.0, so nothing changes for installations running that version or later.

* Fixed switching languages while creating content so it no longer copies unsaved text into the new language. (#2738)

* Fixed file upload so a refused upload shows its validation messages again instead of a generic error.

* Sort the content type selector by display name instead of system name (#2747)

* Open the publication manager from the publication dropdown again: the action read the node primary node type without asking the node checks for it, so the click threw instead of opening the dashboard. It also read the mixins from the wrong place, so the manager was always handed an empty mixin list (#2715)

## 3.7.0

### New Features

* Update permission scripts to ensure jContentAccordions is added to right nodes (#2291)

* Fixed an issue that prevented jmix:nolive content from being deleted (#2567)

* Keep accordion panel scrollbar visible on hover in Chrome (#2563)

* Exclude read-only fields from saved content during edits to prevent permission issues when saving. (#2322)

* Add a button group dropdown for the *Live* button that lets users select which domain to open the live URL in, based on the domains configured on the site (j:serverName and j:serverNameAliases). The selected domain is saved in localStorage and used by default when clicking the *Live* button. (#2522)

* Make document search on file name case-insensitive (#2558)

* Prevent NPE when reordering hav menu items (#2419)

* Exclude ";" from system name (#2552)

* Exposed `<EditPanelContent>` and date formatting primitives to UI extensions. (#2527)

  These objects are avaible through `import { EditPanelContent, dateFormatter } from "@jahia/jcontent"` in the module federation.

* Translate panels are now part of advanced editor (#2372)

* Add visibility conditions UI using react and moonstone (#2287)

* Apply the height set in a textarea field definition (textarea\[height='...']) instead of ignoring it (#2437)

* Use content type name to indicate inserted content in page builder when area is not a content list (#2321)

* Optimize page builder (#2183)

* Added a GraphQL API for content history (#2269)

* The translation interface now shows all sections and makes all fields editable. (#2594)

* Update labels for some Content Editor header actions (#2605)

* Preview refactor: unified context builder and preview components in JContent and Content Editor, side panel consolidation, enhanced preview zoom functionality (#2402)

* Added new `tableConfig` options for accordion items - `contextualMenu` to override the right-click menu, `header.showStatus` to hide the publication-status badge, and `columns` to control which table columns are shown. (#2491)

* Show insertion points for all children, adjust position to show above headers (#2349)

* Fixed `addMixin` choicelist property so it correctly applies mixins that have no visible fields when saving content. (#2281)

* Prevent invisible create buttons from becoming visible (#2352)

* Added a table showing usages to the sidebar of jContent and Content Editor.

* Fix issue where Content Editor fields are missing intermittently when using template mixins with inherited mixins (#2467)

* Update sanitizer policy to allow links in tooltips (#2288)

* Copy language dialog now always displays available source languages  (#2606)

* Show error if no item is found in the picker field when node is edited. (#2418)

* Add export/import actions to content tree menu (#2553)

* Fix redirection issue in page builder when system name contains . (#2279)

* Adjust warning label position on save button in content editor (#2454)

* Allow to create named children in list and structured views, take into consideration restrictions of placeholders set at the jsp level when generating create actions (#2417)

* Isolated JContent styles in Page Builder (the EditFrame) from client page styles. (#2259)

* Remove the Advanced Options tab from the Content Editor

  * Technical information and usages are now available in the CE side panel
  * GWT Workflow and role engine tabs are now available from the advanced section in Content Editor modes dropdown
  * Legacy GWT versioning also available from the advanced section in Content Editor modes dropdown for Jahia versions < 8.2.4.0

* Fixed an issue where the New Folder dialog was hidden behind other modal dialogs (#2453)

* Update z-index on dialog to prevent collision with ck editor (#2264)

* Added support for custom node-type resolution in form generation via the new `NodeTypeResolver` interface. This allows external modules to control which mixins are considered active and how type membership is evaluated, decoupling form structure from the current state of a JCR node. Enables use cases like generating forms for historical node snapshots without modifying the live node data. The `org.jahia.modules.contenteditor.api.forms` and `org.jahia.modules.contenteditor.api.forms.model` packages are exported so external modules can consume the interface and the form model.

* Improve and update Advanced Search helper texts and documentation links (#2508)

* Show empty content overlay in Page Builder when a bound component has no content to display (#2517)

* Add missing i18n label for j:bindedComponent in Content Editor (#2275)

* Allow overriding Page Builder editable roots via registry. (#2616)

* Improve file upload, fix issue with replace functionality (#2431)

* Update how nodetypes are calculated for insertion points to prevent conflicting button types (#2389)

* Correctly resolve insertion point buttons. Make sure that all available types are taken into account. (#2313)

* Add secured options for yarn commands in CI (#2348)

* Fixed an issue where special characters in display name were not displayed correctly in the Mark for Deletion dialog. (#2531)

* Fix content creation when no selector options are available (#2470)

* Calculate insertion point only for elements with visible children (#2588)

* Created a new GQL endpoint to handle effective search of users/groups for jContent pickers. Replaces the inefficient SQL2 query.

* Improve checkbox choicelist selector and make sure it can be used with a choicelist field (#2422)

* Adds a collapsible side panel to the Content Editor with two new tabs: **Content Details** and **Content History**.

  * **Content Details** shows publication status, metadata, content links, and technical information. The full content type is now split into three sections: content type, inherited mixins, and applied mixins.
  * **Content History** lists all changes made to a node (create, edit, publish, move, delete) with author, date, and target property. Supports filtering by action type and pagination. Access requires the `viewHistoryTab` permission.

* Add workflows shortcut to modes dropdown in CE (under advanced options).

* Improved context menus so they open immediately with a loading indicator and display available actions faster. (#2363)

### Bug Fixes

* Added url encoding of links coming from link and image picker, to resolve issues with symbols like `+`. Backport of a fix from CK5.

* Fix rendering of absolute areas so they can be edited (#2300)

* Prevent NPE when selected marked for deletion content is removed (#2305)

* Fixed validation of numbers when their range is open-ended.

* Prevent context menu from showing on page target in Page Builder (#2445)

* fix visibilityScreen test by returning false on PublishAndWait if jobs are undefined; Upgrade cypress and jahia/cypress (#2397)

* Fixed custom validation messages for fields with no default value.

* Visibility tab is now correctly gated by `viewVisibilityTab` instead of `viewSeoTab`; existing roles that had `viewSeoTab` are auto-granted `viewVisibilityTab` via a startup patch so they keep their access (#2289)

* Validate node types against the registry before using them in the sub-contents count query

* Exposed a new `ContentEditorFragment` GraphQL fragment for UI extensions to display a Content Editor form. (#2574)

* Ensure visibility purge job correctly stops/restarts on Tomcat restart (#2568)

* Fixed choicelists to use labels in UI language instead of content language.

* Remove assets static resource usage.

* Remove lowercase conversion from uploaded files. (#2564)

* Disabled create another checkbox in CE if child node limit is reached.

* Render previewed content as a static document: embedded scripts no longer run in the preview frame (#2621)

* Switching the editing language no longer reloads the content editor

* Dependent fields driven by unsaved changes (internal link page picker, dependent constraints) are kept when switching the editing language

* Allow import of jmix:droppable content.

* Bundle/Package resolution for display template (#2371)

* Addressed a scroll rollback bug when Content Editor is in two-column layout, e.g., translate layout. (#2583)

* Restored technical details in the sidebar (#2519)
