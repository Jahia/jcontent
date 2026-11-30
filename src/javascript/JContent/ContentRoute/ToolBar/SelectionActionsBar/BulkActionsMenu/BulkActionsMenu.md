# Bulk menu

The Bulk menu is one button in the selection toolbar. It opens the actions that change several items at once.

A module can do three things:

- show the menu in its own accordion or in its own interface;
- choose which entries the menu lists;
- add its own entries.

## Names exported by `@jahia/jcontent`

| Name | Value | Use |
|---|---|---|
| `BulkActionsMenu` | React component | Renders the button and its menu. |
| `BULK_ACTIONS_MENU` | `'bulkActionsMenu'` | Key of the registered menu action. Also the `data-sel-role` of the button. |
| `BULK_ACTIONS_TARGET` | `'bulkActions'` | Default target the entries are read from. Built-in entries are registered on this target. |

```jsx
import {BulkActionsMenu, BULK_ACTIONS_MENU, BULK_ACTIONS_TARGET} from '@jahia/jcontent';
```

## Show the menu

### In an accordion

jContent shows the menu in the selection toolbar of every accordion that uses the jContent content header. You do not need to add anything.

The menu appears when all of these are true:

- at least one item is selected;
- the view is the list view or the structured view, or the page shows search results;
- the header is not in its narrow layout;
- at least one entry is visible for the selection.

Two optional keys of `tableConfig` control the entries:

| Key | Type | Default | Effect |
|---|---|---|---|
| `bulkActionKeys` | `string[]` | `undefined` | Keys of the actions to list. `undefined` lists every action of the target. `[]` removes the menu. |
| `bulkActionsTarget` | `string` or `string[]` | `'bulkActions'` | Target, or targets, the entries are read from. |

```jsx
registry.add('accordionItem', 'my-accordion', registry.get('accordionItem', 'content-folders'), {
    targets: ['jcontent:80'],
    label: 'My accordion',
    tableConfig: {
        ...registry.get('accordionItem', 'content-folders').tableConfig,
        bulkActionKeys: ['myBulkAction']
    }
});
```

### In your own interface

Render the component and give it the selected paths.

```jsx
<BulkActionsMenu paths={selectedPaths} actionKeys={['myBulkAction']}/>
```

| Prop | Type | Default | Effect |
|---|---|---|---|
| `paths` | `string[]` | `[]` | Paths of the selected nodes. The component renders nothing when the array is empty. |
| `menuTarget` | `string` or `string[]` | `'bulkActions'` | Target, or targets, the entries are read from. |
| `actionKeys` | `string[]` | `undefined` | Keys of the actions to list. `undefined` lists every action of the target. `[]` renders nothing. |
| `menuFilter` | `(action) => boolean` | `undefined` | Keeps only the actions it returns `true` for. It applies after `actionKeys`. |
| `buttonProps` | `object` | `{size: 'default', variant: 'ghost'}` | Props of the button. They are merged with the default. |
| any other prop | | | Passed to every entry of the menu, with `path` or `paths`. |

Each entry receives `path` when one item is selected, and `paths` when several items are selected.

## Restrict the entries

Use `bulkActionKeys` (accordion) or `actionKeys` (component). Only the listed actions stay. A key that matches no registered action is ignored.

The list is a filter. It does not set the order of the entries.

## Add an entry

Register an action on the `bulkActions` target. Every Bulk menu that reads the default target and has no list of keys then shows it.

```jsx
registry.add('action', 'myBulkAction', {
    buttonLabel: 'my-module:label.myBulkAction',
    targets: ['bulkActions:10'],
    component: MyBulkActionComponent
});
```

To keep an entry out of the other menus, register it on a private target and read that target.

```jsx
registry.add('action', 'myPrivateBulkAction', {
    buttonLabel: 'my-module:label.myPrivateBulkAction',
    targets: ['myModuleBulkActions:10'],
    component: MyBulkActionComponent
});

// Accordion: private entries only
tableConfig: {bulkActionsTarget: 'myModuleBulkActions'}

// Accordion: shared entries and private entries
tableConfig: {bulkActionsTarget: ['bulkActions', 'myModuleBulkActions']}
```

The component of an entry decides if the entry is visible for the selection, as for any other jContent action. The button of the menu is hidden when no entry is visible.

## Order of the entries

The priority in `targets` sets the order: `'bulkActions:10'` comes before `'bulkActions:20'`.

| You want to | Do this |
|---|---|
| Move your entry | Change the priority in its `targets`. |
| Remove entries | Use `bulkActionKeys` or `actionKeys`. |
| Reorder entries you do not own | Not possible with `bulkActionKeys` or `actionKeys`. Their order in the array has no effect. |

## Remove the menu

Set an empty list.

```jsx
tableConfig: {bulkActionKeys: []}
```

| Value of `bulkActionKeys` / `actionKeys` | Result |
|---|---|
| `undefined` (key absent) | Every entry of the target. |
| `['a', 'b']` | Entries `a` and `b` only. |
| `[]` | No menu. The button is not rendered. |

## Search results

The search results use the choice of the accordion the search was started from. If `my-accordion` sets `bulkActionKeys` or `bulkActionsTarget`, a search started from `my-accordion` shows the same entries, and `[]` removes the menu there too.

jContent does not know the originating accordion when the search page is opened directly, for example from a bookmark or after a page reload. In that case the menu lists every entry of the `bulkActions` target.
