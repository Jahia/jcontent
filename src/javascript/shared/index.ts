export {addContextMenuTargetToActions} from '../JContent.assignActionAndMenuTargets';
export {default as ContentTree} from '../JContent/ContentTree';
export {default as ContentNavigation} from '../JContent/ContentNavigation';
export {default as SiteSwitcher} from '../JContent/ContentNavigation/NavigationHeader/SwitchersLayout/SiteSwitcher';
export {ContentTypeSelector} from '../JContent/ContentRoute/ContentLayout/ContentTable/ContentTypeSelector';
export {default as ViewModeSelector} from '../JContent/ContentRoute/ToolBar/ViewModeSelector';
export {default as FileModeSelector} from '../JContent/ContentRoute/ToolBar/FileModeSelector';
export {default as UploadTransformComponent} from '../JContent/ContentRoute/ContentLayout/UploadTransformComponent';
export {ContentEmptyDropZone} from '../JContent/ContentRoute/ContentLayout/ContentTable/ContentEmptyDropZone';
export {default as FilesGridEmptyDropZone} from '../JContent/ContentRoute/ContentLayout/FilesGrid/FilesGridEmptyDropZone';
export {ContentNotFound} from '../JContent/ContentRoute/ContentLayout/ContentTable/ContentNotFound';
export {default as ContentStatuses} from '../JContent/ContentRoute/ContentStatuses';
export {EmptyTable} from '../JContent/ContentRoute/ContentLayout/ContentTable/EmptyTable';
export {ContentListHeader} from '../JContent/ContentRoute/ContentLayout/ContentTable/ContentListHeader';
export {ContentTableWrapper} from '../JContent/ContentRoute/ContentLayout/ContentTable/ContentTableWrapper';
export {useLayoutQuery} from '../JContent/ContentRoute/ContentLayout/useLayoutQuery';
export {NodeIcon} from '../utils/NodeIcon';
export * as jcontentUtils from '../JContent/JContent.utils';
export * as reactTable from '../JContent/ContentRoute/ContentLayout/ContentTable/reactTable';
export * as columnDefinitions from '../JContent/ContentRoute/ContentLayout/ContentTable/reactTable/columns';
export {FileCard, FileSize} from '../JContent/ContentRoute/ContentLayout/FilesGrid/FileCard';
export {BaseChildrenQuery, BaseDescendantsQuery, BaseQueryHandler, BaseTreeQueryHandler, ContentFoldersQueryHandler, FilesQueryHandler, PagesQueryHandler, QueryHandlersFragments, SearchQueryHandler, Sql2SearchQueryHandler} from '../JContent/ContentRoute/ContentLayout/queryHandlers';
export {DragLayer, useConnector, useFileDrop, useNodeDrag, useNodeDrop} from '../JContent/dnd';
export {headerButtonWrapper} from '../JContent/EditFrame/DefaultBar';

// The content side panel - preview, details, history, usages - for a module that supplies its own
// jContent route. Overriding `routeComponent` replaces ContentLayout, and the panel goes with it;
// this is what lets a module put it back rather than reimplement four tabs.
//
// Three things, and no assembly. ContentSidePanel owns the panel, the context it cannot work
// without, and its own container and width - so a consumer renders it unconditionally and it shows
// nothing when nothing is selected. It must sit in a flex ROW; the container is `flex: 0 0 600px`.
//
// `cmSetSidePanelSelection(path)` opens it and `cmSetSidePanelSelection(null)` closes it, which is
// also what the panel's own close button dispatches. One way in, one way out, one source of truth
// in `state.jcontent.sidePanelSelection`.
//
// ContentSidePanelNodeFragment is the contract for the node a consumer passes back. It is not
// guessable and failing it does not fail: a node missing `displayableNode` previews without the
// page's CSS, one missing `primaryNodeType` loses Details, and nothing says so.
export {ContentSidePanel} from '../JContent/ContentRoute/ContentLayout/ContentSidePanel';
export {ContentSidePanelNodeFragment} from '../JContent/ContentRoute/ContentLayout/ContentSidePanel.gql-fragments';
export {cmSetSidePanelSelection} from '../JContent/redux/preview.redux';

// The highlight of "Compare staging vs live", for a module that shows two pages side by side, such
// as a page and one of its versions. It marks in the new page what differs from the original page:
// the server compares them with DaisyDiff, and its answer replaces the body of the new page.
export {useHighlightDifferences, type HighlightDifferencesOptions} from '~/JContent/CompareDialog/useHighlightDifferences';

// Content-editor shared/index.js
export {ContentEditorContext, ContentEditorContextProvider, useContentEditorContext} from '~/ContentEditor/contexts/ContentEditor';
export {ContentEditorConfigContext, ContentEditorConfigContextProvider, useContentEditorConfigContext} from '~/ContentEditor/contexts/ContentEditorConfig';
export {ContentEditorApiContext, ContentEditorApiContextProvider, useContentEditorApiContext} from '~/ContentEditor/contexts/ContentEditorApi';
export {ContentEditorSectionContext, ContentEditorSectionContextProvider, useContentEditorSectionContext} from '~/ContentEditor/contexts/ContentEditorSection';
export {ButtonRenderer, ButtonRendererNoLabel, ButtonRendererShortLabel, checkIfValuesAreDifferent, decodeSystemName, encodeJCRPath, encodeSystemName, extractRangeConstraints, fieldValueHasChanged, getButtonRenderer, getCapitalized, getChildrenOrder, getDataToMutate, getDynamicFieldSetNameOfField, getDynamicFieldSets, getFields, getNodeTypeIcon, getValuePropName, isDirty, onDirectionalReorder, onListIndexReorder, propertyHasChanged, useKeydownListener, useReorderDrag, useReorderDrop, useReorderList, useSwitchLanguage} from '~/ContentEditor/utils';
export {FormBuilder} from '~/ContentEditor/editorTabs/EditPanelContent/FormBuilder/FormBuilder';
export {FieldContainer} from '~/ContentEditor/editorTabs/EditPanelContent/FormBuilder/Field/Field.container';
export {filterFieldSets} from '~/ContentEditor/editorTabs/EditPanelContent/FormBuilder/Sections/filterFieldSets';
export {resolveSelectorType} from '~/ContentEditor/SelectorTypes/resolveSelectorType';
export {EditPanelLanguageSwitcher} from '~/ContentEditor/ContentEditor/EditPanel/EditPanelLanguageSwitcher';
// The "Unsaved changes" dialog, for a module whose Content Editor action discards or overwrites
// the edits of the form. Render it inside the edit form: its Save button reads the Formik context
// and the Content Editor context. Open it only when `isDirty(formik, i18nContext)` is true, and
// call `formik.validateForm()` first: the form does not validate on change, and Save stays
// enabled on stale errors, then fails without calling `actionCallback`. `actionCallback` gets
// `{discard: true}` after Discard, and the saved data after Save. `title` and `message` replace
// the texts of a close, for an action that does not close the editor.
export {CloseConfirmationDialog} from '~/ContentEditor/CloseConfirmationDialog';
export {adaptPropertyValue, useEditFormDefinition} from '~/ContentEditor/ContentEditor/useEditFormDefinition';
export {useCreateFormDefinition} from '~/ContentEditor/ContentEditor/useCreateFormDefinition';
export {EditPanelContent} from '~/ContentEditor/editorTabs/EditPanelContent/EditPanelContent';
export {ContentEditorFragment} from '~/ContentEditor/ContentEditor/fragments';
export {adaptSections, type EditorField, type EditorFieldSet, type EditorSection} from '~/ContentEditor/ContentEditor/adaptSections';

// New date-formatter package to improve consistency
export * as dateFormatter from 'date-formatter';
