import {useEffect, useState} from 'react';
import {useFormikContext} from 'formik';
import {useApolloClient, useQuery} from '@apollo/client';
import {isEqual} from 'lodash';
import {registry} from '@jahia/ui-extender';
import {useContentEditorContext, useContentEditorSectionContext} from '~/ContentEditor/contexts';
import {getChildrenOrder, getDataToMutate} from '~/ContentEditor/utils';
import {hasLanguageChanges} from '~/ContentEditor/utils/i18nContext.utils';
import {adaptUpdateRequest} from '~/ContentEditor/ContentEditor/updateNode/adaptUpdateRequest';
import {Constants} from '~/ContentEditor/ContentEditor.constants';
import {useUnsavedValuesContext} from '~/JContent/preview/useContentPreview';
import {isUnsavedValuesRefusal} from '~/JContent/preview/unsavedValues.utils';
import {UnsavedValuesSupportQuery} from './useUnsavedValues.gql-queries';

const DEBOUNCE_DELAY = 500;
const NO_UNSAVED_VALUES = {unsavedValues: null, isPartial: false};
// The nodes whose unsaved values the server of each Apollo client shows.
const supportedNodes = new WeakMap();

const supportedNodesOf = client => {
    if (!supportedNodes.has(client)) {
        supportedNodes.set(client, new Set());
    }

    return supportedNodes.get(client);
};

/**
 * Asks the server whether it shows unsaved values of a node. A server that shows them is not asked again, and a server
 * that refuses is asked again by the next mount of the preview.
 * @returns {boolean|undefined} the answer, or undefined while the server has not answered
 */
const useUnsavedValuesSupport = node => {
    const supported = supportedNodesOf(useApolloClient());
    const [refusedNode, setRefusedNode] = useState(null);
    let known;
    if (supported.has(node)) {
        known = true;
    } else if (refusedNode === node) {
        known = false;
    }

    const supportContext = useUnsavedValuesContext('support');
    // The cache of app-shell answers every jcr root with the entity of its workspace, so the probe skips the cache.
    const {data, error} = useQuery(UnsavedValuesSupportQuery, {
        variables: {node},
        fetchPolicy: 'no-cache',
        errorPolicy: 'all',
        context: supportContext,
        skip: known !== undefined
    });
    // An older server refuses the probe with a GraphQL error, and so does a server that shows no unsaved values of this
    // node, such as a node under /modules. A network error says nothing about the server.
    const isRefused = isUnsavedValuesRefusal(error);
    let answer;
    if (error) {
        answer = false;
    } else if (data?.jcr?.workspace) {
        answer = true;
    }

    useEffect(() => {
        if (answer === true) {
            supported.add(node);
        } else if (isRefused) {
            setRefusedNode(node);
        }
    }, [supported, node, answer, isRefused]);

    useEffect(() => {
        if (isRefused) {
            console.info(`The preview shows the unsaved values of the node ${node} on save only:`, error.graphQLErrors.map(e => e.message).join('; '));
        } else if (error) {
            console.error(`The preview could not ask the server about unsaved values of the node ${node}`, error);
        }
    }, [error, isRefused, node]);

    return known ?? answer;
};

/**
 * Reads the form for the preview. The unsaved values take the shape of the save: the properties that the form sets and
 * removes, and the mixins that it adds and removes. A removal of a property that the node does not store changes
 * nothing, so it stays out. The preview shows the form in part when the form renames the node, as the save decides it,
 * or gives its children a new order, and when a contentEditor.onEdit hook of a module can change the save.
 * @returns {{unsavedValues: object|null, isPartial: boolean}} the values to show, or null when the form changes nothing
 * that the preview shows, and whether the form holds a change that the preview cannot show
 */
export const readUnsavedValues = ({nodeData, values, i18nContext, sections, lang}) => {
    const {propsToSave, propsToDelete, mixinsToAdd = [], mixinsToDelete = []} = getDataToMutate({
        nodeData,
        formValues: values,
        i18nContext,
        sections,
        lang
    });
    // The save request removes the system name from the list that it receives, so it gets a copy.
    const isPartial = adaptUpdateRequest(nodeData, {propertiesToSave: [...propsToSave]}).shouldRename ||
        getChildrenOrder(values, nodeData, sections).shouldModifyChildren ||
        registry.find({type: 'contentEditor.onEdit'}).length > 0;
    // The system name renames the node on save, and the preview reads the node at its current path.
    const properties = propsToSave.filter(property => property.name !== Constants.systemName.propertyName);
    const propertiesToDelete = propsToDelete.filter(property => nodeData.properties?.some(stored => stored.name === property.name));
    const isEmpty = properties.length === 0 && propertiesToDelete.length === 0 && mixinsToAdd.length === 0 && mixinsToDelete.length === 0;
    return {
        unsavedValues: isEmpty ? null : {node: nodeData.uuid, properties, propertiesToDelete, mixinsToAdd, mixinsToDelete},
        isPartial
    };
};

/**
 * Follows the unsaved values of the form for the preview, once the editor stops typing.
 * @returns {{isSupported: boolean, isWaiting: boolean, unsavedValues: object|null, isPartial: boolean}} whether the
 * server shows unsaved values, whether the values of a form with changes are not read yet, the values to show, and
 * whether the form holds a change that the preview cannot show
 */
export const useUnsavedValues = () => {
    const {dirty, values} = useFormikContext();
    const {nodeData, lang, i18nContext} = useContentEditorContext();
    const {sections} = useContentEditorSectionContext();
    const support = useUnsavedValuesSupport(nodeData.uuid);
    const [state, setState] = useState(NO_UNSAVED_VALUES);
    // The form of a node in a language takes the changes that the editor made before a language switch only after its
    // first render. Until the first read of that form, the values of the hook are not the values of the form.
    const form = `${nodeData.uuid}|${lang}`;
    const [readForm, setReadForm] = useState(null);
    const hasChanges = dirty || hasLanguageChanges(i18nContext, lang);

    useEffect(() => {
        if (!support) {
            setState(NO_UNSAVED_VALUES);
            return undefined;
        }

        if (!hasChanges) {
            setState(NO_UNSAVED_VALUES);
            setReadForm(form);
            return undefined;
        }

        const timeout = setTimeout(() => {
            const next = dirty ? readUnsavedValues({nodeData, values, i18nContext, sections, lang}) : NO_UNSAVED_VALUES;
            // The same values keep the same object, so the preview does not render them again.
            setState(previous => (isEqual(previous, next) ? previous : next));
            setReadForm(form);
        }, DEBOUNCE_DELAY);
        return () => clearTimeout(timeout);
    }, [support, dirty, values, nodeData, lang, i18nContext, sections, form, hasChanges]);

    const isRefused = support === false;
    return {
        isSupported: support === true,
        isWaiting: !isRefused && hasChanges && readForm !== form,
        unsavedValues: state.unsavedValues,
        isPartial: state.isPartial
    };
};
