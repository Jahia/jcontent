import React from 'react';
import PropTypes from 'prop-types';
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

/** The actions that other modules register on the `sidePanelHistoryActions` target, at the end of the filter row. */
export const HistoryActions = ({isNarrow, ...context}) => (
    <div className={styles.actions} data-sel-role="history-actions">
        {/* DisplayAction keeps the renderer it mounted with, so the key remounts it on a new width */}
        <DisplayActions key={isNarrow ? 'narrow' : 'wide'}
                        target="sidePanelHistoryActions"
                        render={isNarrow ? IconRenderer : HistoryActionRenderer}
                        {...context}/>
    </div>
);

HistoryActions.propTypes = {
    isNarrow: PropTypes.bool.isRequired
};
