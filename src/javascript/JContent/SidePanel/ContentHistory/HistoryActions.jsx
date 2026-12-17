import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {DisplayActions} from '@jahia/ui-extender';
import {getButtonRenderer} from '~/utils/getButtonRenderer';
import styles from './ContentHistory.scss';

const buttonProps = {defaultButtonProps: {variant: 'outlined'}};
const LabelRenderer = getButtonRenderer(buttonProps);
const LabelTooltipRenderer = getButtonRenderer({...buttonProps, showTooltip: true});
const IconRenderer = getButtonRenderer({...buttonProps, labelStyle: 'none', showTooltip: true});

// The tooltip shows only when the action gives one, such as the reason it is disabled
const HistoryActionRenderer = props => (props.tooltipLabel ? <LabelTooltipRenderer {...props}/> : <LabelRenderer {...props}/>);

HistoryActionRenderer.propTypes = {
    tooltipLabel: PropTypes.string
};

// By default i18next escapes an interpolated value, and React already escapes the text of the tooltip
export const getActionTooltip = (t, label, reason) => t('jcontent:label.contentEditor.history.actionTooltip', {label, reason, interpolation: {escapeValue: false}});

const HistoryActionIconRenderer = props => {
    const {buttonLabelNamespace, buttonLabel, buttonLabelParams, tooltipLabel, tooltipParams, tooltipProps} = props;
    const {t} = useTranslation(buttonLabelNamespace);
    if (!tooltipLabel || !buttonLabel) {
        return <IconRenderer {...props}/>;
    }

    // A label in tooltipProps replaces the tooltip that getButtonRenderer builds, so the icon keeps its name beside the reason
    const label = getActionTooltip(t, t(buttonLabel, buttonLabelParams), t(tooltipLabel, tooltipParams));
    return <IconRenderer {...props} tooltipProps={{...tooltipProps, label}}/>;
};

HistoryActionIconRenderer.propTypes = {
    buttonLabelNamespace: PropTypes.string,
    buttonLabel: PropTypes.string,
    buttonLabelParams: PropTypes.object,
    tooltipLabel: PropTypes.string,
    tooltipParams: PropTypes.object,
    tooltipProps: PropTypes.object
};

/** The actions that other modules register on the `sidePanelHistoryActions` target, at the end of the filter row. */
export const HistoryActions = ({isNarrow, ...context}) => (
    <div className={styles.actions} data-sel-role="history-actions">
        {/* DisplayAction keeps the renderer it mounted with, so the key remounts it on a new width */}
        <DisplayActions key={isNarrow ? 'narrow' : 'wide'}
                        target="sidePanelHistoryActions"
                        render={isNarrow ? HistoryActionIconRenderer : HistoryActionRenderer}
                        {...context}/>
    </div>
);

HistoryActions.propTypes = {
    isNarrow: PropTypes.bool.isRequired
};
