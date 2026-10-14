import React, {useContext, useEffect} from 'react';
import {useNodeChecks} from '@jahia/data-helper';
import PropTypes from 'prop-types';
import {ellipsizeText, getLanguageLabel, isMarkedForDeletion, uppercaseFirst} from '../../JContent.utils';
import * as _ from 'lodash';
import {useSelector} from 'react-redux';
import {useTranslation} from 'react-i18next';
import {setRefetcher, unsetRefetcher} from '../../JContent.refetches';
import {CloudCheck} from '@jahia/moonstone';
import {isDefinitelyHidden} from '../utils/nodeVisibilityUtils';
import {ComponentRendererContext} from '@jahia/ui-extender';
import {PublicationDialog} from './PublicationDialog';

function checkAction(res, node, publishType, isPublishingAllLanguages) {
    let enabled = true;
    let isVisible = res.checksResult && node.operationsSupport.publication;

    if (publishType === 'unpublish') {
        isVisible = isVisible &&
            !isMarkedForDeletion(node);
        enabled = enabled &&
            node.aggregatedPublicationInfo.publicationStatus !== 'NOT_PUBLISHED' &&
            node.aggregatedPublicationInfo.publicationStatus !== 'MANDATORY_LANGUAGE_UNPUBLISHABLE' &&
            node.aggregatedPublicationInfo.publicationStatus !== 'UNPUBLISHED';
    } else {
        isVisible = isVisible &&
            !isMarkedForDeletion(node);
        enabled = enabled &&
            (publishType === 'publishAll' || node.aggregatedPublicationInfo.publicationStatus !== 'PUBLISHED');
    }

    if (isPublishingAllLanguages) {
        // Always enable all languages operations.
        enabled = true;
        isVisible = isVisible && node.site.languages.length > 1;
    }

    if (enabled && !node.publish && !node['publication-start']) {
        enabled = false;
    }

    return {enabled, isVisible};
}

function checkActionOnNodes(res, publishType, isPublishingAllLanguages) {
    const defaults = {
        enabled: true,
        isVisible: true
    };

    return res.nodes ? res.nodes.reduce((acc, node) => mergeChecks(acc, checkAction(res, node, publishType, isPublishingAllLanguages)), defaults) : defaults;
}

const mergeChecks = (v1, v2) => {
    const res = {};
    Object.keys(v1).forEach(key => {
        res[key] = v1[key] && v2[key];
    });
    return res;
};

function getButtonLabelParams(paths, language, res, t) {
    if (!res.nodes || res.nodes.length === 0 || !paths?.length) {
        return {
            displayName: t('jcontent:label.contentManager.selection.items', {count: 0}),
            language
        };
    }

    return {
        displayName: t('jcontent:label.contentManager.selection.items', {count: paths.length}),
        language: res.nodes[0]?.site ? _.escape(uppercaseFirst(getLanguageLabel(res.nodes[0].site.languages, language).displayName)) : null
    };
}

const constraintsByType = {
    publish: {
        hideOnNodeTypes: ['jnt:virtualsite', 'jnt:contentFolder', 'nt:folder', 'jmix:autoPublish', 'jmix:nolive']
    },
    publishAll: {
        showOnNodeTypes: ['jnt:folder', 'jnt:contentFolder', 'jnt:page', 'jnt:navMenuText'],
        hideOnNodeTypes: ['jmix:autoPublish', 'jmix:nolive']
    },
    unpublish: {
        hideOnNodeTypes: ['jnt:virtualsite', 'jmix:autoPublish', 'jmix:nolive']
    }
};

function getLabels({res, languageToUse, paths, t, props, publishType, isPublishingAllLanguages}) {
    const buttonLabelParams = res.node ? {
        displayName: _.escape(ellipsizeText(res.node.displayName, 40)),
        language: res.node.site ? _.escape(uppercaseFirst(getLanguageLabel(res.node.site.languages, languageToUse).displayName)) : null
    } : getButtonLabelParams(paths, languageToUse, res, t);

    let {buttonLabel, buttonLabelShort, buttonIcon, isMediumLabel} = props;

    if (isMediumLabel) {
        buttonLabel += 'Medium';
        buttonLabelParams.language = _.escape(languageToUse).toUpperCase();
        const siteLanguages = res?.nodes && res?.nodes.length > 0 ? res.nodes[0].site?.languages : res?.node?.site?.languages;
        if ((siteLanguages || []).length > 1) {
            // Display language in publish button by disabling short label
            buttonLabelShort = '';
        }
    }

    if (publishType === 'publish' && !isPublishingAllLanguages && res.node && res.node.aggregatedPublicationInfo.publicationStatus === 'PUBLISHED') {
        buttonLabel += 'Published';
        if (buttonLabelShort) {
            buttonLabelShort += 'Published';
        }

        if (buttonIcon) {
            buttonIcon = <CloudCheck/>;
        }
    }

    return {buttonLabelParams, buttonLabel, buttonLabelShort, buttonIcon};
}

export const PublishActionComponent = props => {
    const {id, path, paths, node: prefetchedNode, language, publishType, isPublishingAllLanguages, enabled, isVisible, render: Render, loading: Loading} = props;
    const languageToUse = useSelector(state => language ? language : state.language);
    const componentRenderer = useContext(ComponentRendererContext);
    const {t} = useTranslation('jcontent');

    const skip = !paths && (
        isDefinitelyHidden(prefetchedNode, constraintsByType[publishType]) ||
        prefetchedNode?.operationsSupport?.publication === false
    );

    // Publication info needs to be refreshed in case subNodes have changed
    const queryOptions = {fetchPolicy: 'no-cache'};
    const res = useNodeChecks({path, paths, language: languageToUse}, {
        skip,
        getDisplayName: true,
        getProperties: ['jcr:mixinTypes'],
        getSiteLanguages: true,
        getAggregatedPublicationInfo: {subNodes: true},
        getOperationSupport: true,
        getPermissions: ['publish', 'publication-start'],
        ...constraintsByType[publishType]
    }, queryOptions);

    useEffect(() => {
        setRefetcher(id, {
            refetch: res.refetch
        });

        return () => unsetRefetcher(id);
    }, [res.refetch, id]);

    if (res.loading) {
        return (Loading && <Loading {...props}/>) || false;
    }

    if (skip) {
        return false;
    }

    let actionChecks = res.node ? checkAction(res, res.node, publishType, isPublishingAllLanguages) : checkActionOnNodes(res, publishType, isPublishingAllLanguages);
    const actionEnabled = enabled === undefined ? actionChecks.enabled : (enabled && actionChecks.enabled);
    const actionVisible = isVisible === undefined ? actionChecks.isVisible : (isVisible && actionChecks.isVisible);

    let {
        buttonLabelParams,
        buttonLabel,
        buttonLabelShort,
        buttonIcon
    } = getLabels({res, languageToUse, paths, t, props, publishType, isPublishingAllLanguages});

    return (
        <Render
            {...props}
            buttonIcon={buttonIcon}
            buttonLabel={buttonLabel}
            buttonLabelShort={buttonLabelShort}
            buttonLabelParams={buttonLabelParams}
            isVisible={actionVisible}
            enabled={actionEnabled}
            onClick={() => {
                const uuids = path ? [res.node.uuid] : (res.nodes || []).map(n => n.uuid);
                if (uuids.length === 0) {
                    return;
                }

                // Unpublish and publish-in-all-languages still go through the GWT engine;
                // the React dialog covers publish / publishAll in the current language.
                if (publishType === 'unpublish' || isPublishingAllLanguages) {
                    window.authoringApi.openPublicationWorkflow(uuids, publishType === 'publishAll', isPublishingAllLanguages, publishType === 'unpublish');
                    return;
                }

                componentRenderer.render('publicationDialog', PublicationDialog, {
                    isOpen: true,
                    uuids: uuids,
                    isPublishingSubTree: publishType === 'publishAll',
                    onClose: () => {
                        componentRenderer.setProperties('publicationDialog', {isOpen: false});
                    },
                    onExited: () => {
                        componentRenderer.destroy('publicationDialog');
                    }
                });
            }}
        />
    );
};

PublishActionComponent.propTypes = {
    id: PropTypes.string,
    path: PropTypes.string,
    paths: PropTypes.arrayOf(PropTypes.string),
    language: PropTypes.string,
    node: PropTypes.object,
    // eslint-disable-next-line react/boolean-prop-naming
    enabled: PropTypes.bool,
    isVisible: PropTypes.bool,
    publishType: PropTypes.oneOf(['publish', 'publishAll', 'unpublish']),
    isPublishingAllLanguages: PropTypes.bool,
    render: PropTypes.func.isRequired,
    loading: PropTypes.func,
    buttonLabelShort: PropTypes.string,
    buttonLabel: PropTypes.string.isRequired,
    buttonIcon: PropTypes.node,
    isMediumLabel: PropTypes.bool
};
